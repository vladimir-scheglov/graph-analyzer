import { useEffect, useMemo, useRef, useState, type DragEvent, type FC } from "react";
import { useEditorStore } from "../../../store/editor-store";
import { cx, EmptyState } from "../../entities/ui";
import { AddTypeMenu, RefPicker } from "../../../ui/picker";
import { useFoldedSet, useScrollRegistry, CollapseButton } from "../../../ui/collapse";
import { GROUP_TYPES, groupMeta, CARD_TYPES, cardMeta, cardTitle } from "../view-model";
import { addCard } from "../views-handlers";
import {
    arr, str, low, domainIdOf, resolveView, expandComponents, widgetUsage, entityAttrs,
    type CompItem,
} from "./structure-model";
import {
    addComponent, removeComponent, moveComponent,
    attachTab, removeTab, moveTab, setCardForm, setPageBlock,
    createGroup, createAttributeWidget, materialize,
} from "./structure-handlers";

type Drag =
    | { t: "widget"; id: string }
    | { t: "group"; id: string; gtype: string }
    | { t: "comp"; from: string; index: number; kind: "widget" | "block" | "tab"; ref: string }
    | { t: "tab"; cardId: string; index: number; ref: string };

interface Props { viewId: string; onSelect?: (key: string) => void; modelIndex?: any; tick?: number; }

const WGLYPH: Record<string, string> = {
    attribute: "▦", action: "▸", linkage: "⇄", linkage_list: "≣",
    linked_objects_groups: "⊞", join: "⋈", conversation: "💬",
    visualization: "◔", card: "▩", comments: "💭", history: "🕘", runs_history: "↻",
};

export const StructureCanvas: FC<Props> = ({ viewId, onSelect, modelIndex }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const revision = useEditorStore((s) => (s as any).revision ?? 0);
    const commit = useEditorStore((s) => s.commit);

    const [drag, setDrag] = useState<Drag | null>(null);
    const [over, setOver] = useState<string | null>(null);
    const [filter, setFilter] = useState("");
    const [newAttr, setNewAttr] = useState("");
    const [status, setStatus] = useState<{ msg: string; tone: "ok" | "warn" } | null>(null);
    const [widgetsW, setWidgetsW] = useState(250);
    const [cardsW, setCardsW] = useState(300);
    const [widgetsCollapsed, setWidgetsCollapsed] = useState(false);
    const [cardsCollapsed, setCardsCollapsed] = useState(false);
    const timer = useRef<number | null>(null);

    const startResize = (e: { clientX: number; preventDefault: () => void }, current: number, dir: 1 | -1, setter: (n: number) => void) => {
        e.preventDefault();
        const startX = e.clientX; const startW = current;
        const move = (ev: MouseEvent) => setter(Math.max(170, Math.min(560, startW + (ev.clientX - startX) * dir)));
        const up = () => { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); };
        document.addEventListener("mousemove", move);
        document.addEventListener("mouseup", up);
    };

    const { folded, toggle, unfold, foldAll, unfoldAll } = useFoldedSet(`canvas.${viewId}`);
    const { register, scrollTo } = useScrollRegistry<HTMLDivElement>();

    const say = (msg: string, tone: "ok" | "warn" = "ok") => {
        setStatus({ msg, tone });
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setStatus(null), 2600);
    };
    useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

    const domain = doc ? domainIdOf(doc, schema) : "";

    // schema/revision в deps — иначе после мутации doc (тот же объект) мемо не пересчитается
    // и холст «оживает» только при смене вкладки. Это и был баг перетаскивания.
    const rv = useMemo(
        () => (doc ? resolveView(doc, viewId, domain, modelIndex) : null),
        [doc, schema, revision, viewId, domain, modelIndex],
    );
    const usage = useMemo(() => (rv ? widgetUsage(rv, domain) : new Map<string, number>()), [rv, domain, revision]);
    const attrs = useMemo(
        () => (doc && rv?.view ? entityAttrs(doc, str(rv.view.entity), modelIndex).attrs.filter((a) => !a.system) : []),
        [doc, rv, modelIndex, revision],
    );

    if (!doc || !rv?.view) {
        return <EmptyState icon="⌘" title="Представление не найдено" hint="Выберите форму сущности слева." />;
    }

    const groups = [...rv.groups.values()];
    const cards = [...rv.cards.values()];
    const widgets = [...rv.widgets.values()].filter((w) =>
        !filter || low(w.id).includes(low(filter)) || low(w.attribute).includes(low(filter)));

    const start = (e: DragEvent, p: Drag) => {
        e.dataTransfer.setData("text/plain", JSON.stringify(p));
        e.dataTransfer.effectAllowed = "move";
        setDrag(p);
    };
    const end = () => { setDrag(null); setOver(null); };
    const read = (e: DragEvent): Drag | null => {
        try { return JSON.parse(e.dataTransfer.getData("text/plain")) as Drag; } catch { return drag; }
    };
    const zone = (key: string, accepts: (d: Drag) => boolean, drop: (d: Drag) => void) => ({
        onDragOver: (e: DragEvent) => { if (drag && accepts(drag)) { e.preventDefault(); e.stopPropagation(); setOver(key); } },
        onDragLeave: () => setOver((o) => (o === key ? null : o)),
        onDrop: (e: DragEvent) => {
            e.preventDefault(); e.stopPropagation();
            const d = read(e);
            if (d && accepts(d)) drop(d);
            end();
        },
        "data-over": over === key || undefined,
    });

    const groupAccepts = (g: any) => (d: Drag): boolean => {
        if (!rv.ownGroups.has(str(g.id))) return false;
        const meta = groupMeta(str(g.type));
        const allowed = meta.components as string[];
        const fixed = (meta as any).fixed as number | undefined;
        if (fixed && arr(g.components).length >= fixed && d.t !== "comp") return false;
        if (d.t === "widget") return allowed.includes("widget");
        if (d.t === "group") return d.gtype === "tab" ? allowed.includes("tab") : d.gtype === "block" && allowed.includes("block");
        if (d.t === "comp") return allowed.includes(d.kind) && d.ref !== str(g.id);
        return false;
    };

    const dropInto = (g: any, d: Drag, index?: number) => {
        const gid = str(g.id);
        commit((draft) => {
            if (d.t === "widget") addComponent(draft, viewId, gid, "widget", d.id, index);
            else if (d.t === "group") addComponent(draft, viewId, gid, d.gtype === "tab" ? "tab" : "block", d.id, index);
            else if (d.t === "comp") moveComponent(draft, viewId, d.from, d.index, gid, index ?? arr(g.components).length);
        });
        unfold(gid);
        scrollTo(`g:${gid}`);
        say(d.t === "comp" ? `Компонент перемещён в «${gid}»` : `Добавлено в «${gid}»`);
    };

    const addGroup = (type: string) => {
        let id: string | null = null;
        commit((d) => { id = createGroup(d, viewId, type); });
        if (id) { unfold(id); scrollTo(`g:${id}`); say(`Создана группа «${id}»`); onSelect?.(`view:${viewId}/group:${id}`); }
    };
    const addCardOfType = (type: string) => {
        let id: string | null = null;
        commit((d) => { id = addCard(d, viewId, type as never); });
        if (id) { unfold(`c:${id}`); scrollTo(`c:${id}`); say(`Создана карточка «${id}»`); onSelect?.(`view:${viewId}/card:${id}`); }
    };

    const ownCompGroups = groups.filter((g) =>
        rv.ownGroups.has(str(g.id)) && (groupMeta(str(g.type)).components as string[]).includes("widget"));

    return (
        <div className="st-canvas-wrap">
            <div className="st-canvas-toolbar">
                <span className="st-canvas-title">Холст структуры</span>
                <span className="st-canvas-hint">Перетащите виджет в группу, вкладку — в панель. YAML обновится сам.</span>
                {rv.chain.length > 1 && <span className="st-badge">цепочка: {rv.chain.join(" ← ")}</span>}
                {rv.externalInherits && <span className="st-badge st-badge--warn">↳ внешнее наследование</span>}
                <div style={{ flex: 1 }} />
                <CollapseButton
                    collapsed={false} axis="vertical" size="sm" variant="solid" label="Свернуть все"
                    onToggle={() => foldAll([...groups.map((g) => str(g.id)), ...cards.map((c) => `c:${c.id}`)])}
                    title="Свернуть все группы и карточки"
                />
                <CollapseButton
                    collapsed axis="vertical" size="sm" variant="solid" label="Развернуть все"
                    onToggle={unfoldAll}
                    title="Развернуть все группы и карточки"
                />
            </div>

            <div className="st-canvas" style={{ gridTemplateColumns: `${widgetsCollapsed ? 40 : widgetsW}px minmax(0, 1fr) ${cardsCollapsed ? 40 : cardsW}px` }}>
                {/* ═══ Виджеты ═══ */}
                <div className={cx("st-lane", "st-lane--widgets", widgetsCollapsed && "st-lane--collapsed")}>
                    {!widgetsCollapsed && <div className="st-lane__resizer st-lane__resizer--right" title="Ширина панели виджетов" onMouseDown={(e) => startResize(e, widgetsW, 1, setWidgetsW)} />}
                    <div className="st-lane__head">
                        {!widgetsCollapsed && <span className="st-lane__title" style={{ color: "var(--ent-blue, #6366f1)" }}>▦ Виджеты</span>}
                        {!widgetsCollapsed && <span className="st-lane__count">{widgets.length}</span>}
                        <button className="st-lane__collapse" title={widgetsCollapsed ? "Развернуть виджеты" : "Свернуть виджеты"} onClick={() => setWidgetsCollapsed((v) => !v)}>
                            {widgetsCollapsed ? "▦" : "⟨"}
                        </button>
                    </div>
                    {!widgetsCollapsed && (
                    <>
                    <input className="st-search" placeholder="Поиск виджета…" value={filter} onChange={(e) => setFilter(e.target.value)} />
                    <div className="st-lane__scroll">
                        {widgets.map((w) => {
                            const wid = str(w.id);
                            const own = rv.ownWidgets.has(wid);
                            const used = usage.get(wid) ?? 0;
                            return (
                                <div
                                    key={wid}
                                    ref={register(`w:${wid}`)}
                                    className={cx("st-chip", "st-chip--widget", !own && "st-chip--locked", !used && "st-chip--unused")}
                                    draggable={own}
                                    onDragStart={(e) => start(e, { t: "widget", id: wid })}
                                    onDragEnd={end}
                                    title={own ? "Перетащите в группу" : "Унаследован — правится в родительской форме"}
                                >
                                    <span className="st-chip__glyph">{WGLYPH[str(w.type)] ?? "▫"}</span>
                                    <button className="st-chip__id" onClick={() => onSelect?.(`view:${viewId}/widget:${wid}`)}>{wid}</button>
                                    {w.attribute && <span className="st-chip__sub">{str(w.attribute)}</span>}
                                    {!own && <span className="st-badge st-badge--inh">↳</span>}
                                    {!used && own && <span className="st-dot st-dot--warn" title="Не размещён" />}
                                    {own && ownCompGroups.length > 0 && (
                                        <select
                                            className="st-quickadd" value="" title="Добавить в группу"
                                            onChange={(e) => {
                                                const gid = e.target.value;
                                                if (!gid) return;
                                                commit((d) => { addComponent(d, viewId, gid, "widget", wid); });
                                                unfold(gid); scrollTo(`g:${gid}`); say(`«${wid}» → «${gid}»`);
                                            }}
                                        >
                                            <option value="">＋</option>
                                            {ownCompGroups.map((g) => <option key={str(g.id)} value={str(g.id)}>{str(g.id)}</option>)}
                                        </select>
                                    )}
                                </div>
                            );
                        })}
                        {!widgets.length && <div className="st-empty">Нет виджетов</div>}
                    </div>
                    <div className="st-lane__foot">
                        <RefPicker
                            value={newAttr} glyph="▦" placeholder="Атрибут нового виджета"
                            title="Атрибут сущности"
                            options={attrs.map((a) => ({ value: a.id, label: a.name || a.id, hint: `${a.id} · ${a.dataType}`, group: "Атрибуты", badge: a.dataType }))}
                            onChange={setNewAttr} allowClear={false}
                        />
                        <button
                            className="st-btn st-btn--primary" disabled={!newAttr}
                            onClick={() => {
                                let id: string | null = null;
                                commit((d) => { id = createAttributeWidget(d, viewId, newAttr); });
                                if (id) { scrollTo(`w:${id}`); say(`Создан виджет «${id}»`); setNewAttr(""); }
                            }}
                        >＋ Виджет</button>
                    </div>
                    </>
                    )}
                </div>

                {/* ═══ Группы ═══ */}
                <div className="st-lane st-lane--groups">
                    <div className="st-lane__head">
                        <span className="st-lane__title" style={{ color: "var(--ent-teal, #14b8a6)" }}>⊞ Группы</span>
                        <span className="st-lane__count">{groups.length}</span>
                        <div className="st-lane__actions">
                            <AddTypeMenu types={GROUP_TYPES as never} title="Новая группа" onPick={addGroup} label="Группа" />
                        </div>
                    </div>
                    <div className="st-lane__scroll">
                        {groups.map((g) => {
                            const gid = str(g.id);
                            const meta = groupMeta(str(g.type));
                            const own = rv.ownGroups.has(gid);
                            const comps = expandComponents(g, rv, domain);
                            const isFolded = folded.has(gid);
                            const accepts = groupAccepts(g);
                            const addable = (meta.components as string[]).includes("widget")
                                ? [...rv.widgets.values()].filter((w) => rv.ownWidgets.has(str(w.id)))
                                    .map((w) => ({ value: str(w.id), label: str(w.id), glyph: WGLYPH[str(w.type)] ?? "▫", hint: str(w.attribute) || str(w.type) }))
                                : [];
                            const addableBlocks = (meta.components as string[]).includes("block")
                                ? groups.filter((x) => str(x.type) === "block" && rv.ownGroups.has(str(x.id)) && str(x.id) !== gid)
                                    .map((x) => ({ value: str(x.id), label: str(x.id), glyph: "▭", hint: "Вложенный блок" }))
                                : [];
                            return (
                                <div
                                    key={gid}
                                    ref={register(`g:${gid}`)}
                                    className={cx("st-group", !comps.length && "st-group--empty", isFolded && "st-group--folded")}
                                    style={{ ["--g-hue" as never]: `var(${meta.hue}, #14b8a6)` }}
                                    {...zone(`g:${gid}`, accepts, (d) => dropInto(g, d))}
                                >
                                    <div
                                        className="st-group__head"
                                        draggable={own && ["block", "tab", "form"].includes(str(g.type))}
                                        onDragStart={(e) => start(e, { t: "group", id: gid, gtype: str(g.type) })}
                                        onDragEnd={end}
                                    >
                                        <CollapseButton
                                            collapsed={isFolded}
                                            onToggle={() => toggle(gid)}
                                            axis="vertical"
                                            size="sm"
                                            variant="ghost"
                                            title={isFolded ? `Развернуть «${gid}»` : `Свернуть «${gid}»`}
                                        />
                                        <span className="st-group__glyph">{meta.glyph}</span>
                                        <button className="st-group__id" onClick={() => onSelect?.(`view:${viewId}/group:${gid}`)}>{gid}</button>
                                        <span className="st-group__type">{meta.label} · {comps.length}</span>
                                        {!own && (
                                            <>
                                                <span className="st-badge st-badge--inh">↳</span>
                                                <button className="st-btn st-btn--xs" title="Скопировать в свою форму"
                                                    onClick={() => { commit((d) => materialize(d, viewId, "groups", g)); scrollTo(`g:${gid}`); say(`«${gid}» скопирована в свою форму`); }}>⤓</button>
                                            </>
                                        )}
                                    </div>

                                    {!isFolded && (
                                        <>
                                            <div className="st-group__body">
                                                {comps.map((c) => (
                                                    <CompChip
                                                        key={`${gid}:${c.rawIndex}:${c.ref}`}
                                                        comp={c} groupId={gid} own={own && !c.inherited}
                                                        zone={zone} start={start} end={end} accepts={accepts}
                                                        onDropBefore={(d) => dropInto(g, d, c.rawIndex)}
                                                        onRemove={() => { commit((d) => removeComponent(d, viewId, gid, c.rawIndex)); say(`Удалено из «${gid}»`, "warn"); }}
                                                        onOpen={() => onSelect?.(`view:${viewId}/${c.kind === "widget" ? "widget" : "group"}:${c.ref}`)}
                                                    />
                                                ))}
                                                {!comps.length && (
                                                    <div className="st-dropzone">
                                                        Пусто — перетащите {str(g.type) === "tabs" ? "вкладку" : str(g.type) === "resizable_block_pair" ? "два блока" : "виджет или блок"}
                                                    </div>
                                                )}
                                            </div>
                                            {own && (addable.length > 0 || addableBlocks.length > 0) && (
                                                <div className="st-group__foot">
                                                    {addable.length > 0 && (
                                                        <RefPicker
                                                            value="" glyph="▦" placeholder="＋ виджет в группу" title={`Виджет → ${gid}`}
                                                            options={addable} allowClear={false}
                                                            onChange={(v) => { if (v) { commit((d) => { addComponent(d, viewId, gid, "widget", v); }); scrollTo(`g:${gid}`); say(`«${v}» → «${gid}»`); } }}
                                                        />
                                                    )}
                                                    {addableBlocks.length > 0 && (
                                                        <RefPicker
                                                            value="" glyph="▭" placeholder="＋ блок" title={`Блок → ${gid}`}
                                                            options={addableBlocks} allowClear={false}
                                                            onChange={(v) => { if (v) { commit((d) => { addComponent(d, viewId, gid, "block", v); }); scrollTo(`g:${gid}`); say(`Блок «${v}» → «${gid}»`); } }}
                                                        />
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            );
                        })}
                        {!groups.length && <div className="st-empty">Создайте блок, вкладку или форму</div>}
                    </div>
                </div>

                {/* ═══ Карточки ═══ */}
                <div className={cx("st-lane", "st-lane--cards", cardsCollapsed && "st-lane--collapsed")}>
                    {!cardsCollapsed && <div className="st-lane__resizer st-lane__resizer--left" title="Ширина панели карточек" onMouseDown={(e) => startResize(e, cardsW, -1, setCardsW)} />}
                    <div className="st-lane__head">
                        <button style={{ marginLeft: 0 }} className="st-lane__collapse" title={cardsCollapsed ? "Развернуть карточки" : "Свернуть карточки"} onClick={() => setCardsCollapsed((v) => !v)}>
                            {cardsCollapsed ? "▤" : "⟩"}
                        </button>
                        {!cardsCollapsed && <span className="st-lane__title" style={{ color: "var(--ent-amber, #f59e0b)" }}>▤ Карточки</span>}
                        {!cardsCollapsed && <span className="st-lane__count">{cards.length}</span>}
                        {!cardsCollapsed && (
                        <div className="st-lane__actions">
                            <AddTypeMenu types={CARD_TYPES as never} title="Новая карточка" onPick={addCardOfType} label="Карточка" />
                        </div>
                        )}
                    </div>
                    {!cardsCollapsed && (
                    <div className="st-lane__scroll">
                        {cards.map((c) => {
                            const cid = str(c.id);
                            const type = str(c.type);
                            const meta = cardMeta(type as never);
                            const own = rv.ownCards.has(cid);
                            const tabs = arr(c.tabs);
                            const foldKey = `c:${cid}`;
                            const isFolded = folded.has(foldKey);
                            const tabAccepts = (d: Drag) => own && ((d.t === "group" && d.gtype === "tab") || (d.t === "tab" && d.cardId === cid));
                            const tabOptions = groups.filter((g) => str(g.type) === "tab" && rv.ownGroups.has(str(g.id)))
                                .map((g) => ({ value: str(g.id), label: str(g.label) || str(g.id), glyph: "⊟", hint: str(g.id) }));
                            return (
                                <div key={cid} ref={register(foldKey)} className={cx("st-card", isFolded && "st-card--folded")}
                                    style={{ ["--g-hue" as never]: `var(${meta.hue}, #f59e0b)` }}>
                                    <div className="st-card__head">
                                        <CollapseButton
                                            collapsed={isFolded}
                                            onToggle={() => toggle(foldKey)}
                                            axis="vertical"
                                            size="sm"
                                            variant="ghost"
                                            title={isFolded ? `Развернуть «${cid}»` : `Свернуть «${cid}»`}
                                        />
                                        <span className="st-group__glyph">{meta.glyph}</span>
                                        <button className="st-group__id" onClick={() => onSelect?.(`view:${viewId}/card:${cid}`)}>{cardTitle(c)}</button>
                                        <span className="st-group__type">{meta.label}</span>
                                        {!own && <span className="st-badge st-badge--inh">↳</span>}
                                    </div>

                                    {!isFolded && (
                                        <>
                                            {(type === "panel" || type === "page") && (
                                                <div className="st-card__tabs"
                                                    {...zone(`tabs:${cid}`, tabAccepts, (d) => {
                                                        commit((draft) => {
                                                            if (d.t === "group") attachTab(draft, viewId, cid, d.id);
                                                            else if (d.t === "tab") moveTab(draft, viewId, cid, d.index, tabs.length);
                                                        });
                                                        scrollTo(foldKey); say(`Вкладка добавлена в «${cid}»`);
                                                    })}>
                                                    <div className="st-card__label">Вкладки (tabs)</div>
                                                    {tabs.map((t: any, i: number) => {
                                                        const ref = str(t?.tab);
                                                        const node = rv.groups.get(ref);
                                                        return (
                                                            <div key={`${cid}:tab:${i}`}
                                                                className={cx("st-chip", "st-chip--tab", !node && "st-chip--missing")}
                                                                draggable={own}
                                                                onDragStart={(e) => start(e, { t: "tab", cardId: cid, index: i, ref })}
                                                                onDragEnd={end}
                                                                {...zone(`tabchip:${cid}:${i}`, tabAccepts, (d) => {
                                                                    commit((draft) => {
                                                                        if (d.t === "group") attachTab(draft, viewId, cid, d.id, i);
                                                                        else if (d.t === "tab") moveTab(draft, viewId, cid, d.index, i);
                                                                    });
                                                                    scrollTo(foldKey);
                                                                })}>
                                                                <span className="st-chip__glyph">⊟</span>
                                                                <span className="st-chip__id">{ref || "—"}</span>
                                                                {!node && <span className="st-badge st-badge--err">не найдена</span>}
                                                                {own && <button className="st-chip__x" onClick={() => { commit((d) => removeTab(d, viewId, cid, i)); say("Вкладка убрана", "warn"); }}>×</button>}
                                                            </div>
                                                        );
                                                    })}
                                                    {!tabs.length && <div className="st-dropzone">Перетащите группу-вкладку</div>}
                                                    {own && tabOptions.length > 0 && (
                                                        <RefPicker
                                                            value="" glyph="⊟" placeholder="＋ вкладка" title={`Вкладка → ${cid}`}
                                                            options={tabOptions} allowClear={false}
                                                            onChange={(v) => { if (v) { commit((d) => { attachTab(d, viewId, cid, v); }); scrollTo(foldKey); say(`Вкладка «${v}» → «${cid}»`); } }}
                                                        />
                                                    )}
                                                </div>
                                            )}

                                            {type === "modal" && (
                                                <div className="st-card__form"
                                                    {...zone(`form:${cid}`, (d) => own && d.t === "group" && d.gtype === "form", (d) => {
                                                        if (d.t === "group") { commit((draft) => setCardForm(draft, viewId, cid, d.id)); scrollTo(foldKey); say(`Форма «${d.id}» → «${cid}»`); }
                                                    })}>
                                                    <div className="st-card__label">Форма (form)</div>
                                                    {!own && (c.form
                                                        ? <span className={cx("st-chip", !rv.groups.get(str(c.form)) && "st-chip--missing")}>
                                                            <span className="st-chip__glyph">▣</span><span className="st-chip__id">{str(c.form)}</span>
                                                        </span>
                                                        : <div className="st-dropzone">Форма не задана</div>)}
                                                    {own && !c.form && <div className="st-dropzone">Перетащите группу-форму</div>}
                                                    {own && (
                                                        <RefPicker
                                                            value={str(c.form ?? "")} glyph="▣" placeholder="Выбрать форму"
                                                            title={`Форма окна ${cid}`} allowClear={false}
                                                            options={groups.filter((g) => str(g.type) === "form" && rv.ownGroups.has(str(g.id)))
                                                                .map((g) => ({ value: str(g.id), label: str(g.label) || str(g.id), glyph: "▣", hint: str(g.id) }))}
                                                            onChange={(v) => { commit((d) => setCardForm(d, viewId, cid, v)); scrollTo(foldKey); }}
                                                        />
                                                    )}
                                                </div>
                                            )}

                                            {type === "page" && (
                                                <div className="st-card__form"
                                                    {...zone(`block:${cid}`, (d) => own && d.t === "group" && d.gtype === "block" && !tabs.length, (d) => {
                                                        if (d.t === "group") { commit((draft) => setPageBlock(draft, viewId, cid, d.id)); scrollTo(foldKey); say(`Блок «${d.id}» → «${cid}»`); }
                                                    })}>
                                                    <div className="st-card__label">Блок контента (вместо tabs)</div>
                                                    {typeof c.block === "string" && c.block
                                                        ? <span className="st-chip"><span className="st-chip__glyph">▭</span><span className="st-chip__id">{c.block}</span></span>
                                                        : <div className="st-dropzone st-dropzone--dim">{tabs.length ? "Занято вкладками" : "Или перетащите блок"}</div>}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            );
                        })}
                        {!cards.length && <div className="st-empty">Создайте панель, окно или страницу</div>}
                    </div>
                    )}
                </div>
            </div>

            {(drag?.t === "comp" || drag?.t === "tab") && (
                <div className="st-trash"
                    {...zone("trash", (d) => d.t === "comp" || d.t === "tab", (d) => {
                        commit((draft) => {
                            if (d.t === "comp") removeComponent(draft, viewId, d.from, d.index);
                            else if (d.t === "tab") removeTab(draft, viewId, d.cardId, d.index);
                        });
                        say("Удалено с холста", "warn");
                    })}>🗑 Отпустите здесь, чтобы удалить</div>
            )}

            {status && <div className={cx("st-status", status.tone === "warn" && "st-status--warn")}>{status.msg}</div>}
        </div>
    );
};

const CompChip: FC<{
    comp: CompItem; groupId: string; own: boolean;
    zone: (k: string, a: (d: Drag) => boolean, drop: (d: Drag) => void) => any;
    start: (e: DragEvent, p: Drag) => void; end: () => void;
    accepts: (d: Drag) => boolean;
    onDropBefore: (d: Drag) => void; onRemove: () => void; onOpen: () => void;
}> = ({ comp, groupId, own, zone, start, end, accepts, onDropBefore, onRemove, onOpen }) => {
    const kind = comp.kind === "external" ? "widget" : comp.kind;
    return (
        <div
            className={cx("st-chip", "st-chip--comp", comp.missing && "st-chip--missing", comp.inherited && "st-chip--locked")}
            draggable={own}
            tabIndex={own ? 0 : undefined}
            onKeyDown={(e) => { if (own && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); onRemove(); } }}
            onDragStart={(e) => start(e, { t: "comp", from: groupId, index: comp.rawIndex, kind: kind as never, ref: comp.ref })}
            onDragEnd={end}
            {...zone(`comp:${groupId}:${comp.rawIndex}`, accepts, onDropBefore)}
            title={own ? "Перетащите для переноса; Delete — удалить" : comp.rawRef}
        >
            <span className="st-chip__glyph">{comp.kind === "block" ? "▭" : comp.kind === "tab" ? "⊟" : "▦"}</span>
            <button className="st-chip__id" onClick={onOpen}>{comp.rawRef ?? comp.ref}</button>
            {comp.kind === "external" && <span className="st-badge">external</span>}
            {comp.scope === "cross-domain" && <span className="st-badge">домен</span>}
            {comp.missing && <span className="st-badge st-badge--err">не найден</span>}
            {comp.inherited && <span className="st-badge st-badge--inh">↳</span>}
            {own && <button className="st-chip__x" onClick={onRemove}>×</button>}
        </div>
    );
};
import { useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { cx, EmptyState, InlineText, Segmented, useRowDrag } from "../entities/ui";
import { RefPicker } from "../../ui/picker";
import { CollapseButton, useFoldedSet, useScrollRegistry } from "../../ui/collapse";
import { toast } from "../../ui/toast";
import { copyText } from "../../ui/text-io";
import { allLinkages, entityInfo, fqidOf, shortRef } from "../transitiveLinkages/transitive-model";
import {
    arr, str, descendantFqids, joinCatalog, readSourceJoins, resolveSourceJoin,
    rootEntityOfView, treeRefOfView, type JoinChoice,
    entityWriteRef,
} from "./view-joins-model";
import {
    addJoinAggregateColumn, addSourceJoin, convertSourceJoinForm, joinsYaml,
    removeSourceJoin, renameSourceJoin, reorderSourceJoin, setSourceJoinField, setSourceJoinLinkage,
} from "./view-joins-handlers";
import { fixSourceJoinEntityRef, setSourceJoinSide } from "./view-joins-handlers";

type Filter = "all" | "used" | "issues";
type Sort = "order" | "id" | "target";

interface Props { viewId: string; raw: Record<string, unknown>; }

export const ViewJoinsEditor: FC<Props> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [sort, setSort] = useState<Sort>("order");
    const [dense, setDense] = useState(false);
    const [showTransitive, setShowTransitive] = useState(true);
    const [defaultForm, setDefaultForm] = useState<"string" | "object">("string");
    const { folded, toggle, unfold, foldAll, unfoldAll } = useFoldedSet(`joins.${viewId}`);
    const { register, scrollTo } = useScrollRegistry<HTMLDivElement>();

    const type = str(raw.type);
    const rootEntity = rootEntityOfView(schema, raw);
    const rootFqid = rootEntity ? fqidOf(schema, rootEntity) : "";
    const rootName = rootFqid ? entityInfo(schema, modelIndex, rootFqid).name : "";
    const treeRef = treeRefOfView(raw);
    const joins = useMemo(() => readSourceJoins(raw), [raw]);
    const catalog = useMemo(() => joinCatalog(schema, modelIndex, raw), [schema, modelIndex, raw]);
    const transitive = useMemo(() => catalog.filter((c) => c.origin === "transitive"), [catalog]);

    const linkageOptions = useMemo(() => {
        const seen = new Set<string>();
        const out: Array<{ value: string; label: string; hint: string; group: string; badge: string; glyph: string; hue: string }> = [];
        for (const l of allLinkages(schema, modelIndex) as any[]) {
            const ref = String(l?.writeRef ?? l?.id ?? "");
            if (!ref || seen.has(ref.toLowerCase())) continue;
            seen.add(ref.toLowerCase());
            out.push({
                value: ref,
                label: l?.name || l?.id || ref,
                hint: `${shortRef(l?.side1Fqid)} → ${shortRef(l?.side2Fqid)} · ${l?.type ?? ""}`,
                group: l?.external ? `Внешние · ${l?.domainId}` : l?.inDraft ? "Связи домена" : "Связи модели инсталляции",
                badge: String(l?.type ?? ""),
                glyph: l?.external ? "↗" : "⇄",
                hue: l?.external ? "--ent-violet" : "--ent-blue",
            });
        }
        return out;
    }, [schema, modelIndex]);

    const entityOptionsFor = (linkageRef: string) => {
        const l = (allLinkages(schema, modelIndex) as any[]).find(
            (x) => String(x?.writeRef ?? x?.id ?? "").toLowerCase() === linkageRef.toLowerCase()
                || String(x?.id ?? "").toLowerCase() === linkageRef.toLowerCase(),
        );
        if (!l) return [];
        const sides = [String(l.side1Fqid ?? ""), String(l.side2Fqid ?? "")]
            .filter(Boolean).map((s) => s.toLowerCase());
        const all = new Set<string>(sides);
        for (const s of sides) for (const d of descendantFqids(modelIndex, s)) all.add(d);
        const currentDomain = String((schema as any)?.metadata?.id ?? "").toLowerCase();
        return [...all].map((f) => {
            const info = entityInfo(schema, modelIndex, f);
            const isSide = sides.includes(f);
            const foreign = f.split("/")[0] !== currentDomain;
            return {
                // КЛЮЧЕВОЕ: полный FQID для чужого домена, оригинальный регистр для своего
                value: entityWriteRef(schema, modelIndex, f),
                label: info.name || shortRef(f),
                hint: f,
                group: foreign
                    ? `Внешние домены · ${f.split("/")[0]}`
                    : isSide ? "Стороны связи" : "Потомки сторон (полиморфная цель)",
                badge: foreign ? "↗ FQID" : isSide ? "side" : "↳",
                glyph: foreign ? "↗" : isSide ? "◈" : "⤷",
                hue: foreign ? "--ent-violet" : isSide ? "--ent-teal" : "--ent-cyan",
            };
        });
    };

    const rows = useMemo(() => {
        let list = joins.map((j) => ({ join: j, res: resolveSourceJoin(schema, modelIndex, rootFqid, j) }));
        const q = query.trim().toLowerCase();
        if (q) list = list.filter(({ join, res }) =>
            join.id.toLowerCase().includes(q) || join.linkageRef.toLowerCase().includes(q)
            || join.entity.toLowerCase().includes(q) || res.targetName.toLowerCase().includes(q));
        if (filter === "used") {
            const used = new Set(arr((raw.table as any)?.columns).map((c: any) => str(c?.join).toLowerCase()));
            list = list.filter(({ join }) => used.has(join.id.toLowerCase()));
        }
        if (filter === "issues") list = list.filter(({ res }) => !!res.problem);
        if (sort === "id") list = [...list].sort((a, b) => a.join.id.localeCompare(b.join.id, "ru"));
        if (sort === "target") list = [...list].sort((a, b) => a.res.targetName.localeCompare(b.res.targetName, "ru"));
        return list;
    }, [joins, schema, modelIndex, rootFqid, query, filter, sort, raw]);

    const drag = useRowDrag(
        (f, t) => commit((d) => { reorderSourceJoin(d, viewId, rows[f].join.index, rows[t].join.index); }),
        rows.length > 1 && sort === "order" && !query && filter === "all",
    );

    const usageOf = (id: string) => catalog.find((c) => c.value.toLowerCase() === id.toLowerCase())?.usedBy ?? 0;
    const issueCount = rows.filter((r) => r.res.problem).length;

    const addJoin = () => {
        let id: string | null = null;
        commit((d) => { id = addSourceJoin(d, viewId, { linkage: "", form: defaultForm }); });
        if (id) { unfold(id); scrollTo(`join:${id}`); toast.success(`Звено «${id}» добавлено`, "Выберите связь и целевую сущность."); }
    };

    return (
        <div className={cx("vj", dense && "vj--dense")}>
            <div className="vj-head">
                <div className="vj-head__title">
                    <span className="vj-head__glyph">⇄</span>
                    <span className="vj-head__text">Звенья представления</span>
                    <span className="vj-head__count">{joins.length}</span>
                    {issueCount > 0 && <span className="vj-pill vj-pill--err">✕ {issueCount}</span>}
                </div>
                <div className="vj-head__root">
                    {type === "tree" && treeRef && (
                        <button className="vj-chip vj-chip--tree" onClick={() => select(`tree:${treeRef}`)} title="Открыть дерево связей">
                            ⌸ {treeRef}
                        </button>
                    )}
                    <span className="vj-chip vj-chip--root" title={rootFqid}>◈ {rootName || shortRef(rootEntity) || "сущность не задана"}</span>
                    {transitive.length > 0 && (
                        <span className="vj-chip vj-chip--tr" title="Звенья транзитивных связей, доступные этому представлению">
                            ↳ {transitive.length} транзитивных
                        </span>
                    )}
                </div>
            </div>

            {/* Постоянная панель настройки */}
            <div className="vj-controls">
                <input
                    className="vj-search" value={query} onChange={(e) => setQuery(e.target.value)}
                    placeholder="Поиск: id звена, связь, сущность…"
                />
                <Segmented
                    active={filter} onChange={(k) => setFilter(k as Filter)}
                    tabs={[{ key: "all", label: "Все" }, { key: "used", label: "Используемые" }, { key: "issues", label: "Проблемные" }]}
                />
                <Segmented
                    active={sort} onChange={(k) => setSort(k as Sort)}
                    tabs={[{ key: "order", label: "Порядок" }, { key: "id", label: "ID" }, { key: "target", label: "Цель" }]}
                />
                <Segmented
                    active={defaultForm} onChange={(k) => setDefaultForm(k as "string" | "object")}
                    tabs={[{ key: "string", label: "linkage: строка" }, { key: "object", label: "linkage: {id}" }]}
                />
                <button className={cx("vj-toggle", dense && "on")} onClick={() => setDense(!dense)}><i />Компактно</button>
                <button className={cx("vj-toggle", showTransitive && "on")} onClick={() => setShowTransitive(!showTransitive)}><i />Транзитивные</button>
                <button className="vj-btn" onClick={() => foldAll(joins.map((j) => j.id))}>⊟ Свернуть</button>
                <button className="vj-btn" onClick={unfoldAll}>⊞ Развернуть</button>
                <button
                    className="vj-btn"
                    onClick={async () => {
                        const ok = await copyText(joinsYaml(doc, viewId));
                        toast[ok ? "success" : "error"](ok ? "YAML звеньев скопирован" : "Не удалось скопировать");
                    }}
                >⧉ YAML</button>
                <div className="vj-spacer" />
                <button className="vj-btn vj-btn--primary" onClick={addJoin}>＋ Звено</button>
            </div>

            <div className="vj-list ent-scroll">
                {joins.length === 0 && (
                    <EmptyState
                        icon="⇄"
                        title="Звеньев пока нет"
                        hint="Звенья (source.joins) открывают атрибуты связанных сущностей в столбцах, фильтрах и виджетах. Работают и для списка, и для дерева."
                    />
                )}
                {joins.length > 0 && rows.length === 0 && (
                    <div className="vj-noresult">
                        Ничего не найдено · <button className="vj-link" onClick={() => { setQuery(""); setFilter("all"); }}>сбросить</button>
                    </div>
                )}

                {rows.map(({ join, res }, i) => {
                    const isFolded = folded.has(join.id);
                    const used = usageOf(join.id);
                    const tone = res.problem ? (res.ambiguous ? "warn" : "err") : "ok";
                    return (
                        <div
                            key={join.id || `idx${join.index}`}
                            ref={register(`join:${join.id}`)}
                            className={cx("vj-row", `vj-row--${tone}`, isFolded && "vj-row--folded", drag.rowClass(i))}
                            {...drag.row(i)}
                        >
                            <div className="vj-row__head">
                                <span className="vj-drag" {...(drag.handle(i) as any)} title="Перетащите для порядка">⋮⋮</span>
                                <CollapseButton
                                    collapsed={isFolded} onToggle={() => toggle(join.id)}
                                    axis="vertical" size="sm" variant="ghost"
                                    title={isFolded ? "Развернуть звено" : "Свернуть звено"}
                                />
                                <span className="vj-row__index">{join.index + 1}</span>
                                <div className="vj-row__id">
                                    <InlineText
                                        mono value={join.id}
                                        validate={(v) => {
                                            if (!v) return "ID обязателен";
                                            if (!/^[A-Za-z][A-Za-z0-9_]{0,29}$/.test(v)) return "Латиница, цифры, _, до 30 символов";
                                            if (joins.some((j) => j.id === v && j.index !== join.index)) return "Такое звено уже есть";
                                            return null;
                                        }}
                                        onCommit={(v) => {
                                            if (v === join.id) return;
                                            let refs = 0;
                                            commit((d) => { refs = renameSourceJoin(d, viewId, join.id, v); });
                                            unfold(v); scrollTo(`join:${v}`);
                                            toast.success(`Звено переименовано в «${v}»`, refs ? `Обновлено ссылок: ${refs}` : undefined);
                                        }}
                                    />
                                </div>
                                <span className={cx("vj-state", `vj-state--${tone}`)}>
                                    {tone === "ok" ? "✓ разрешено" : tone === "warn" ? "⚠ сторона" : "✕ не разрешено"}
                                </span>
                                {used > 0 && <span className="vj-pill" title={`${used} столбцов используют звено`}>{used} кол.</span>}
                                <span className={cx("vj-form", join.linkageForm === "object" && "vj-form--obj")}>
                                    {join.linkageForm === "object" ? "linkage: {id}" : "linkage: строка"}
                                </span>
                                <button
                                    className="vj-icon vj-icon--danger" title="Удалить звено и очистить ссылки в столбцах"
                                    onClick={() => {
                                        let cleaned = 0;
                                        commit((d) => { cleaned = removeSourceJoin(d, viewId, join.id); });
                                        toast.success(`Звено «${join.id}» удалено`, cleaned ? `Очищено ссылок в столбцах: ${cleaned}` : "Отмена — Ctrl+Z");
                                    }}
                                >×</button>
                            </div>

                            {!isFolded && (
                                <div className="vj-row__body">
                                    <div className="vj-field">
                                        <label className="vj-label">Связь</label>
                                        <RefPicker
                                            value={join.linkageRef} options={linkageOptions} glyph="⇄"
                                            placeholder="Выберите связь" title={`Связь звена ${join.id}`}
                                            invalid={!res.resolved && !res.ambiguous}
                                            onChange={(v) => commit((d) => { setSourceJoinLinkage(d, viewId, join.index, v); })}
                                        />
                                    </div>
                                    <div className="vj-field">
                                        <label className="vj-label">Целевая сущность</label>
                                        <RefPicker
                                            value={join.entity} options={entityOptionsFor(join.linkageRef)} glyph="◈"
                                            placeholder="Определяется автоматически" title="Полиморфная цель звена"
                                            onChange={(v) => commit((d) => { setSourceJoinField(d, viewId, join.index, "entity", v || undefined); })}
                                        />
                                    </div>
                                    <div className="vj-field">
                                        <label className="vj-label">Сторона исходной сущности</label>
                                        <Segmented
                                            active={join.side ? String(join.side) : "auto"}
                                            onChange={(k) => commit((d) => {
                                                setSourceJoinSide(d, viewId, join.index, k === "auto" ? undefined : (Number(k) as 1 | 2));
                                            })}
                                            tabs={[
                                                { key: "auto", label: "Авто", title: res.sideUsed ? `Определена: ${res.sideUsed}` : "Не определена" },
                                                { key: "1", label: "Сторона 1", title: res.linkageRef ? shortRef(String((allLinkages(schema, modelIndex) as any[]).find((x) => String(x?.id ?? "").toLowerCase() === join.linkageRef.toLowerCase())?.side1Fqid ?? "")) : "Сторона 1" },
                                                { key: "2", label: "Сторона 2", title: "Сторона 2" },
                                            ]}
                                        />
                                    </div>

                                    {res.suggestedRef && (
                                        <div className="vj-field vj-field--wide">
                                            <div className="vj-note vj-note--warn">
                                                entity записан локально, а сторона связи — в другом домене.
                                                <button
                                                    className="vj-btn vj-btn--xs"
                                                    style={{ marginLeft: 8 }}
                                                    onClick={() => {
                                                        commit((d) => { fixSourceJoinEntityRef(d, viewId, join.index, res.suggestedRef!); });
                                                        toast.success(`entity → «${res.suggestedRef}»`);
                                                    }}
                                                >⚖ Записать {res.suggestedRef}</button>
                                            </div>
                                        </div>
                                    )}
                                    <div className="vj-field vj-field--wide">
                                        <label className="vj-label">Цепочка</label>
                                        <div className={cx("vj-chain", `vj-chain--${tone}`)}>
                                            <span className="vj-chain__node">{rootName || shortRef(rootEntity) || "?"}</span>
                                            <span className="vj-chain__link">
                                                <i className="vj-chain__line" />
                                                <span className="vj-chain__via">{res.linkageName || join.linkageRef || "связь не выбрана"}</span>
                                                <i className="vj-chain__arrow">▶</i>
                                            </span>
                                            <span className="vj-chain__node vj-chain__node--target" title={res.targetWriteRef}>
                                                {res.targetName || "—"}
                                            </span>
                                            {res.sideUsed && <span className="vj-pill">side {res.sideUsed}</span>}
                                            {res.external && <span className="vj-pill vj-pill--ext">↗ внешний домен</span>}
                                        </div>
                                        {res.problem && <div className={cx("vj-note", `vj-note--${tone}`)}>{res.problem}</div>}
                                    </div>
                                    <div className="vj-row__actions">
                                        <button
                                            className="vj-btn vj-btn--xs"
                                            onClick={() => commit((d) => { convertSourceJoinForm(d, viewId, join.index, join.linkageForm === "object" ? "string" : "object"); })}
                                        >⇄ В {join.linkageForm === "object" ? "строку" : "{ id }"}</button>
                                        <button
                                            className="vj-btn vj-btn--xs"
                                            disabled={!res.resolved}
                                            onClick={() => {
                                                let id: string | null = null;
                                                commit((d) => { id = addJoinAggregateColumn(d, viewId, join.id); });
                                                if (id) toast.success(`Столбец-счётчик «${id}» добавлен`);
                                            }}
                                        >∑ Столбец-счётчик</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {showTransitive && (
                <div className="vj-transitive">
                    <div className="vj-transitive__head">
                        <span className="vj-transitive__title">↳ Транзитивные связи домена</span>
                        <span className="vj-transitive__hint">
                            Эти join-id доступны в столбцах напрямую — заводить их в source.joins не нужно.
                        </span>
                        <button className="vj-btn vj-btn--xs" onClick={() => setActiveTab("transitiveLinkages")}>Открыть раздел</button>
                    </div>
                    <div className="vj-transitive__grid ent-scroll">
                        {transitive.length === 0 && <div className="vj-noresult">Для этой сущности нет транзитивных деревьев</div>}
                        {transitive.map((c) => <TransitiveCard key={`${c.treeId}:${c.value}`} choice={c} onOpen={() => c.treeId && select(`transitive:${c.treeId}`)} />)}
                    </div>
                </div>
            )}
        </div>
    );
};

const TransitiveCard: FC<{ choice: JoinChoice; onOpen: () => void }> = ({ choice, onOpen }) => (
    <button
        className={cx("vj-tr", choice.resolved ? "vj-tr--ok" : "vj-tr--bad")}
        style={{ ["--tr-hue" as never]: `var(${choice.hue})` }}
        onClick={onOpen}
        title={choice.problem ?? `${choice.treeId} · ${choice.value}`}
    >
        <span className="vj-tr__top">
            <span className="vj-tr__id">{choice.value}</span>
            <span className="vj-tr__depth">↳{choice.depth}</span>
            {choice.usedBy > 0 && <span className="vj-pill">{choice.usedBy} кол.</span>}
        </span>
        <span className="vj-tr__chain">
            {choice.chain.map((h, i) => (
                <span key={i} className="vj-tr__hop">
                    {i > 0 && <i className="vj-tr__arrow">→</i>}
                    <span className="vj-tr__name">{h.name || "—"}</span>
                </span>
            ))}
        </span>
        <span className="vj-tr__meta">{choice.linkageName || choice.linkageRef}</span>
    </button>
);
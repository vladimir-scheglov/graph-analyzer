import { useMemo, useRef, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { copyText, downloadText, safeFileName } from "../../ui/text-io";
import { cx, EmptyState, Segmented } from "../entities/ui";
import { IconButton } from "../../ui/icon-button";
import { Icon } from "../../ui/icons";
import { RefPicker } from "../../ui/picker";
import { RuiIcon } from "./menu-icons";
import {
    buildDomainMap, mapToCsv, mapToMarkdown, routeChangeImpact,
    type DomainMap, type RouteNode,
} from "./menu-map-model";
import {
    attachViews, bulkDeleteItems, bulkMoveItems, bulkSetPriority,
    moveItemAcrossMenus, normalizeItemPriorities, normalizeRootPriorities, setPlacement,
} from "./menu-map-handlers";
import { str, low, placementMeta, rootTypeMeta } from "./menu-model";
import { REACH_META, type ViewReach } from "./menu-reachability";

type Scope = "all" | "top" | "settings";
type Sort = "menu" | "route" | "alpha";
type Lens = "all" | "problems" | "collisions" | "orphans";

interface Prefs {
    scope: Scope; sort: Sort; lens: Lens; indent: number; dense: boolean;
    routes: boolean; icons: boolean; priority: boolean; coverage: boolean;
}
const DEFAULTS: Prefs = {
    scope: "all", sort: "menu", lens: "all", indent: 22, dense: false,
    routes: true, icons: true, priority: true, coverage: true,
};
const PK = "dc.menus.map.prefs";
const readPrefs = (): Prefs => {
    try {
        const p = JSON.parse(localStorage.getItem(PK) || "{}");
        return {
            scope: ["all", "top", "settings"].includes(p.scope) ? p.scope : "all",
            sort: ["menu", "route", "alpha"].includes(p.sort) ? p.sort : "menu",
            lens: ["all", "problems", "collisions", "orphans"].includes(p.lens) ? p.lens : "all",
            indent: Math.min(40, Math.max(12, Number(p.indent) || 22)),
            dense: !!p.dense,
            routes: p.routes !== false, icons: p.icons !== false,
            priority: p.priority !== false, coverage: p.coverage !== false,
        };
    } catch { return DEFAULTS; }
};

type ReachLens = "all" | "menu" | "reachable" | "implicit" | "orphan";

export const MenuMapPanel: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [prefs, setPrefs] = useState<Prefs>(readPrefs);
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<string | null>(null);
    const [checked, setChecked] = useState<Set<string>>(() => new Set());
    const [folded, setFolded] = useState<Set<string>>(() => new Set());
    const [dragKey, setDragKey] = useState<string | null>(null);
    const [dropKey, setDropKey] = useState<string | null>(null);
    const [bulkTarget, setBulkTarget] = useState("");
    const [bulkPriority, setBulkPriority] = useState("1010");
    const [attachTarget, setAttachTarget] = useState("");
    const [pendingBulkDelete, setPendingBulkDelete] = useState(false);
    const [impact, setImpact] = useState<{ menuId: string; route: string } | null>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const [reachLens, setReachLens] = useState<ReachLens>("orphan");

    const patch = (p: Partial<Prefs>) => setPrefs((prev) => {
        const next = { ...prev, ...p };
        try { localStorage.setItem(PK, JSON.stringify(next)); } catch { /* noop */ }
        return next;
    });

    const map: DomainMap = useMemo(() => buildDomainMap(schema, modelIndex), [schema, modelIndex]);
    const groupRoots = useMemo(
        () => map.roots.filter((r) => r.kind === "root_group").map((r) => ({
            value: r.menuId, label: r.label, hint: `${r.route} · ${r.children.length} пунктов`,
            group: r.placement === "top" ? "Главное меню" : "Настройки",
            badge: `${r.children.length}`,
        })),
        [map],
    );

    const reachViews = useMemo(() => {
        const list = reachLens === "all" ? map.reach.views : map.reach.views.filter((v) => v.status === reachLens);
        return list.slice(0, 60);
    }, [map.reach, reachLens]);

    const nodeByKey = useMemo(() => new Map(map.flat.map((n) => [n.key, n])), [map]);
    const selectedNode = selected ? nodeByKey.get(selected) ?? null : null;

    const matches = (n: RouteNode): boolean => {
        const q = low(query);
        if (q && !low(n.label).includes(q) && !low(n.route).includes(q)
            && !low(n.view).includes(q) && !low(n.menuId).includes(q)) return false;
        if (prefs.scope !== "all" && n.placement !== prefs.scope) return false;
        if (prefs.lens === "problems" && !n.issues.length) return false;
        if (prefs.lens === "collisions" && !n.issues.some((i) => i.code === "collision")) return false;
        if (prefs.lens === "orphans" && !n.issues.some((i) => i.code === "orphan")) return false;
        return true;
    };

    const visibleRoots = useMemo(() => {
        const roots = map.roots.filter((r) => prefs.scope === "all" || r.placement === prefs.scope);
        const out: Array<{ root: RouteNode; kids: RouteNode[] }> = [];
        for (const root of roots) {
            let kids = root.children.filter(matches);
            const rootHit = matches(root);
            if (!rootHit && !kids.length) continue;
            if (prefs.sort === "route") kids = [...kids].sort((a, b) => a.route.localeCompare(b.route, "en"));
            if (prefs.sort === "alpha") kids = [...kids].sort((a, b) => a.label.localeCompare(b.label, "ru"));
            out.push({ root, kids: folded.has(root.key) ? [] : kids });
        }
        if (prefs.sort === "route") out.sort((a, b) => a.root.route.localeCompare(b.root.route, "en"));
        if (prefs.sort === "alpha") out.sort((a, b) => a.root.label.localeCompare(b.root.label, "ru"));
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, query, prefs.scope, prefs.lens, prefs.sort, folded]);

    const checkedList = useMemo(() => [...checked].map((k) => nodeByKey.get(k)).filter(Boolean) as RouteNode[], [checked, nodeByKey]);
    const checkedByMenu = useMemo(() => {
        const m = new Map<string, number[]>();
        for (const n of checkedList) {
            if (n.itemIndex === null) continue;
            m.set(n.menuId, [...(m.get(n.menuId) ?? []), n.itemIndex]);
        }
        return m;
    }, [checkedList]);

    const toggleCheck = (key: string) => setChecked((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });
    const toggleFold = (key: string) => setFolded((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    const openNode = (n: RouteNode) => {
        setSelected(n.key);
    };
    const jumpMenu = (menuId: string) => { select(`menu:${menuId}`); setActiveTab("menus"); };
    const jumpView = (ref: string) => {
        const local = ref.includes("/") ? ref.slice(ref.indexOf("/") + 1) : ref;
        if (!local) return;
        select(`view:${local}`); setActiveTab("views");
    };

    const doMove = (from: RouteNode, toRootKey: string) => {
        const target = nodeByKey.get(toRootKey);
        if (!target || from.itemIndex === null) return;
        if (target.kind !== "root_group") { toast.error("Цель — не группа разделов"); return; }
        let res = { ok: false, reason: "" } as { ok: boolean; newId?: string; newRoute?: string; reason?: string };
        commit((d) => { res = moveItemAcrossMenus(d, from.menuId, from.itemIndex!, target.menuId); });
        if (res.ok) {
            setChecked(new Set());
            setSelected(`${target.menuId}::${res.newId}`);
            toast.success(`«${from.label}» → ${target.label}`, res.newRoute);
        } else toast.error(res.reason ?? "Перенос не выполнен");
    };

    const doBulkMove = () => {
        if (!bulkTarget) { toast.error("Выберите целевой раздел"); return; }
        let total = 0;
        commit((d) => { for (const [menuId, idxs] of checkedByMenu) total += bulkMoveItems(d, menuId, idxs, bulkTarget); });
        setChecked(new Set());
        toast[total ? "success" : "error"](total ? `Перенесено пунктов: ${total}` : "Нечего переносить");
    };
    const doBulkPriority = () => {
        const value = Number(bulkPriority);
        if (!Number.isFinite(value) || value < 1000) { toast.error("Приоритет должен быть ≥ 1000"); return; }
        let total = 0;
        commit((d) => { for (const [menuId, idxs] of checkedByMenu) total += bulkSetPriority(d, menuId, idxs, value); });
        toast[total ? "success" : "error"](total ? `Приоритет ${value} применён к ${total}` : "Выберите пункты");
    };
    const doBulkDelete = () => {
        let total = 0;
        commit((d) => { for (const [menuId, idxs] of checkedByMenu) total += bulkDeleteItems(d, menuId, idxs); });
        setChecked(new Set()); setPendingBulkDelete(false);
        toast.success(`Удалено пунктов: ${total}`, "Отмена — Ctrl+Z");
    };
    const doNormalize = (menuId?: string) => {
        let n = 0;
        commit((d) => { n = menuId ? normalizeItemPriorities(d, menuId) : normalizeRootPriorities(d); });
        toast[n ? "success" : "error"](n ? `Обновлено приоритетов: ${n}` : "Порядок уже совпадает");
    };
    const doAttach = (viewId: string) => {
        if (!attachTarget) { toast.error("Выберите раздел для добавления"); return; }
        let n = 0;
        commit((d) => { n = attachViews(d, attachTarget, [viewId]); });
        toast[n ? "success" : "error"](n ? `«${viewId}» добавлен в меню` : "Пункт уже есть или цель не группа");
    };
    const doExport = async (kind: "csv" | "md", mode: "copy" | "file") => {
        const text = kind === "csv" ? mapToCsv(map) : mapToMarkdown(map);
        const name = `${safeFileName(str((schema as any)?.metadata?.id) || "domain")}-navigation.${kind}`;
        if (mode === "copy") {
            const ok = await copyText(text);
            toast[ok ? "success" : "error"](ok ? `${kind.toUpperCase()} скопирован` : "Не удалось скопировать");
        } else downloadText(name, text, kind === "csv" ? "text/csv" : "text/markdown");
    };

    const impactData = impact ? routeChangeImpact(schema, impact.menuId, impact.route) : null;
    const domainId = str((schema as any)?.metadata?.id) || "domain";

    const row = (n: RouteNode, isRoot: boolean) => {
        const errs = n.issues.filter((i) => i.severity === "error").length;
        const warns = n.issues.length - errs;
        const tm = isRoot ? rootTypeMeta(n.kind) : null;
        const hue = isRoot ? (tm?.hue ?? "--ent-violet") : (n.viewFound ? n.viewHue : "--danger");
        const isChecked = checked.has(n.key);
        return (
            <div key={n.key}
                className={cx("map-row", isRoot && "map-row--root", selected === n.key && "map-row--sel",
                    isChecked && "map-row--checked", dragKey === n.key && "map-row--drag",
                    dropKey === n.key && "map-row--drop", n.isDefault && "map-row--default")}
                style={{
                    ["--k" as never]: `var(${hue})`,
                    paddingLeft: isRoot ? 10 : 10 + prefs.indent,
                }}
                data-problem={errs ? "error" : warns ? "warning" : undefined}
                draggable={!isRoot}
                onDragStart={() => setDragKey(n.key)}
                onDragEnd={() => { setDragKey(null); setDropKey(null); }}
                onDragOver={(e) => {
                    if (!dragKey || !isRoot || n.kind !== "root_group") return;
                    const from = nodeByKey.get(dragKey);
                    if (!from || from.menuId === n.menuId) return;
                    e.preventDefault(); setDropKey(n.key);
                }}
                onDragLeave={() => setDropKey((d) => (d === n.key ? null : d))}
                onDrop={(e) => {
                    e.preventDefault();
                    const from = dragKey ? nodeByKey.get(dragKey) : null;
                    if (from) doMove(from, n.key);
                    setDragKey(null); setDropKey(null);
                }}
                onClick={() => openNode(n)}>
                {!isRoot && <span className="map-guide" style={{ left: 16 }} aria-hidden="true" />}
                <input type="checkbox" className="map-check" checked={isChecked}
                    onClick={(e) => e.stopPropagation()} onChange={() => toggleCheck(n.key)}
                    aria-label={`Выбрать ${n.label}`} />
                {isRoot ? (
                    <button className="map-twist" data-folded={folded.has(n.key) || undefined}
                        onClick={(e) => { e.stopPropagation(); toggleFold(n.key); }}
                        aria-label={folded.has(n.key) ? "Развернуть" : "Свернуть"}
                        disabled={n.kind !== "root_group"}>
                        {n.kind === "root_group" ? <Icon name="chevronRight" /> : <span className="map-twist__dot" />}
                    </button>
                ) : <span className="map-twist map-twist--leaf" />}

                {prefs.icons && (
                    <span className="map-ico">
                        {n.iconName ? <RuiIcon name={n.iconName} size={16} />
                            : <Icon name={(isRoot ? (n.kind === "root_menu" ? "listView" : "folder") : "listView") as never} />}
                    </span>
                )}

                <span className="map-label">
                    <b>{n.label}</b>
                    {n.isDefault && <span className="map-def" title="Пункт по умолчанию">⌂</span>}
                    {isRoot && <span className="map-kind">{tm?.short}</span>}
                </span>

                {prefs.routes && (
                    <code className={cx("map-route", n.issues.some((i) => i.code === "orphan") && "map-route--orphan")}>
                        {n.route || "—"}
                    </code>
                )}

                {!isRoot && (
                    n.viewFound
                        ? <span className="map-view" style={{ ["--v" as never]: `var(${n.viewHue})` }} title={`${n.view} · ${n.viewType}`}>
                            {n.viewGlyph} {n.viewLabel}
                        </span>
                        : <span className="map-view map-view--bad">{n.view || "view не выбран"}</span>
                )}
                {isRoot && n.kind === "root_group" && <span className="map-count">{n.children.length}</span>}

                {prefs.priority && <span className="map-prio">↑{n.priority}</span>}
                {(errs > 0 || warns > 0) && (
                    <span className={cx("map-badge", errs ? "map-badge--err" : "map-badge--warn")}
                        title={n.issues.map((i) => i.message).join("\n")}>
                        <Icon name="alert" />{n.issues.length}
                    </span>
                )}
                <span className="map-row__actions" onClick={(e) => e.stopPropagation()}>
                    <IconButton icon="external" size="sm" intent="accent" label="Открыть раздел в редакторе"
                        onClick={() => jumpMenu(n.menuId)} />
                    {!isRoot && n.view && (
                        <IconButton icon="target" size="sm" intent="cyan" label="Открыть представление"
                            onClick={() => jumpView(n.view)} />
                    )}
                </span>
            </div>
        );
    };

    return (
        <div className={cx("map", prefs.dense && "map--dense")}>
            <div className="map-hero">
                <div className="map-hero__score" data-grade={map.health.grade}>
                    <svg viewBox="0 0 84 84" className="map-dial" aria-hidden="true">
                        <circle cx="42" cy="42" r="35" className="map-dial__track" />
                        <circle cx="42" cy="42" r="35" className="map-dial__value"
                            strokeDasharray={`${(map.health.score / 100) * 220} 220`} />
                    </svg>
                    <div className="map-hero__scoretext">
                        <b>{map.health.score}</b><span>/100</span>
                    </div>
                </div>
                <div className="map-hero__titles">
                    <h2>Карта навигации домена</h2>
                    <p>{map.health.label} · <code>{domainId}</code></p>
                </div>
                <div className="map-hero__stats">
                    {[
                        ["Разделов", map.counts.menus, "--ent-violet"],
                        ["Пунктов", map.counts.items, "--accent"],
                        ["Маршрутов", map.counts.routes, "--ent-cyan"],
                        ["Глубина", map.counts.maxDepth, "--ent-teal"],
                        ["Ошибок", map.counts.errors, "--danger"],
                        ["Замечаний", map.counts.warnings, "--ent-amber"],
                        ["Коллизий", map.collisions.length, "--danger"],
                        ["Сирот", map.counts.orphans, "--ent-amber"],
                    ].map(([l, v, h]) => (
                        <div key={String(l)} className="map-stat" style={{ ["--k" as never]: `var(${h})` }}>
                            <b>{v}</b><span>{l}</span>
                        </div>
                    ))}
                </div>
                <div className="map-hero__coverage">
                    <div className="map-coverage__head">
                        <span>Покрытие представлениями</span>
                        <b>{map.coverage.reachable}/{map.coverage.navigable}</b>
                    </div>
                    <div className="map-coverage__bar">
                        <i style={{ width: `${map.coverage.percent}%` }} data-full={map.coverage.percent === 100 || undefined} />
                    </div>
                    <p>{map.coverage.percent}% списков, деревьев и дашбордов открываются из меню или переходами · {map.reach.counts.orphan} сирот</p>
                </div>
            </div>

            {checkedList.length > 0 && (
                <div className="map-bulk">
                    <span className="map-bulk__count">{checkedList.length} выбрано</span>
                    <div className="map-bulk__field">
                        <RefPicker value={bulkTarget} options={groupRoots} glyph="⊞"
                            placeholder="Перенести в раздел…" title="Целевой раздел"
                            onChange={setBulkTarget} allowClear={false} />
                    </div>
                    <button className="map-btn map-btn--primary" onClick={doBulkMove} disabled={!bulkTarget}>⇉ Перенести</button>
                    <div className="map-bulk__prio">
                        <input type="number" min={1000} step={10} value={bulkPriority}
                            onChange={(e) => setBulkPriority(e.target.value)} aria-label="Приоритет" />
                        <button className="map-btn" onClick={doBulkPriority}>↑ Применить</button>
                    </div>
                    <button className="map-btn map-btn--danger" onClick={() => setPendingBulkDelete(true)}>× Удалить</button>
                    <div className="map-controls__spacer" />
                    <button className="map-btn map-btn--ghost" onClick={() => setChecked(new Set())}>Снять выделение</button>
                </div>
            )}

            <div className="map-body">
                <div className="map-tree ent-scroll" ref={listRef}>
                    {map.roots.length === 0 && (
                        <EmptyState icon="☰" title="Разделов меню нет"
                            hint="Без menus[] домен не появится в навигации. Создайте раздел на вкладке «Разделы»." />
                    )}
                    {map.roots.length > 0 && visibleRoots.length === 0 && (
                        <div className="map-noresult">
                            Ничего не найдено · <button className="map-link" onClick={() => { setQuery(""); patch({ scope: "all", lens: "all" }); }}>сбросить фильтры</button>
                        </div>
                    )}
                    {visibleRoots.map(({ root, kids }, i) => (
                        <div key={root.key} className="map-group">
                            {(i === 0 || visibleRoots[i - 1].root.placement !== root.placement) && (
                                <div className="map-placement" data-p={root.placement}>
                                    <span>{placementMeta(root.placement).glyph}</span>
                                    {placementMeta(root.placement).label}
                                    <b>{visibleRoots.filter((r) => r.root.placement === root.placement).length}</b>
                                </div>
                            )}
                            {row(root, true)}
                            {kids.map((c) => row(c, false))}
                            {root.kind === "root_group" && !folded.has(root.key) && root.children.length > 0 && (
                                <div className="map-ladder">
                                    <button className="map-btn map-btn--xs" onClick={() => doNormalize(root.menuId)}
                                        title="Выставить priority пунктов по порядку строк">↕ Лестница приоритетов</button>
                                    <button className="map-btn map-btn--xs"
                                        onClick={() => { setImpact({ menuId: root.menuId, route: `${root.route}-v2` }); }}
                                        title="Посмотреть, как смена маршрута корня повлияет на пункты">⌁ Влияние маршрута</button>
                                    <button className="map-btn map-btn--xs"
                                        onClick={() => { commit((d) => { setPlacement(d, root.menuId, root.placement === "top" ? "settings" : "top"); }); toast.success(`«${root.label}» → ${root.placement === "top" ? "Настройки" : "Главное меню"}`); }}>
                                        {root.placement === "top" ? "⚙ В настройки" : "☰ В главное"}
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                    {dragKey && <div className="map-drophint">Отпустите пункт на другом корневом разделе — маршрут пересоберётся автоматически</div>}
                </div>

                <aside className="map-side ent-scroll">
                    {selectedNode ? (
                        <div className="map-inspect">
                            <div className="map-inspect__head" style={{ ["--k" as never]: `var(${selectedNode.viewFound ? selectedNode.viewHue : "--ent-violet"})` }}>
                                <span className="map-inspect__glyph">
                                    {selectedNode.iconName ? <RuiIcon name={selectedNode.iconName} size={22} /> : selectedNode.viewGlyph}
                                </span>
                                <div>
                                    <b>{selectedNode.label}</b>
                                    <code>{selectedNode.route || "маршрут не задан"}</code>
                                </div>
                            </div>
                            <div className="map-inspect__rows">
                                <div><span>Раздел</span><button className="map-link" onClick={() => jumpMenu(selectedNode.menuId)}>{selectedNode.menuId}</button></div>
                                {selectedNode.itemId && <div><span>Пункт</span><code>{selectedNode.itemId}</code></div>}
                                <div><span>Область</span><b>{placementMeta(selectedNode.placement).label}</b></div>
                                <div><span>Приоритет</span><b>↑{selectedNode.priority}</b></div>
                                <div><span>Глубина</span><b>{selectedNode.depth}</b></div>
                                {selectedNode.view && <div><span>Представление</span><button className="map-link" onClick={() => jumpView(selectedNode.view)}>{selectedNode.view}</button></div>}
                                {selectedNode.viewType && <div><span>Тип</span><b>{selectedNode.viewType}</b></div>}
                                {selectedNode.entity && <div><span>Сущность</span><b>{selectedNode.entity}</b></div>}
                                {selectedNode.isDefault && <div><span>По умолчанию</span><b>да</b></div>}
                            </div>
                            {selectedNode.issues.length > 0 && (
                                <div className="map-inspect__issues">
                                    {selectedNode.issues.map((iss, k) => (
                                        <div key={k} className={cx("map-issue", `map-issue--${iss.severity}`)}>
                                            <span>{iss.severity === "error" ? "✕" : "⚠"}</span><span>{iss.message}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="map-inspect__actions">
                                <button className="map-btn map-btn--primary" onClick={() => jumpMenu(selectedNode.menuId)}>Открыть в редакторе</button>
                                {selectedNode.view && <button className="map-btn" onClick={() => jumpView(selectedNode.view)}>Открыть представление</button>}
                                <button className="map-btn" onClick={async () => { const ok = await copyText(selectedNode.route); toast[ok ? "success" : "error"](ok ? "Маршрут скопирован" : "Не удалось скопировать"); }}>⧉ Маршрут</button>
                            </div>
                        </div>
                    ) : (
                        <div className="map-inspect__hint">
                            <Icon name="target" />
                            Выберите узел карты — увидите маршрут, представление, приоритет и все замечания. Пункты можно перетаскивать на другие корневые разделы.
                        </div>
                    )}

                    {map.collisions.length > 0 && (
                        <div className="map-block">
                            <div className="map-block__head map-block__head--bad">Коллизии маршрутов · {map.collisions.length}</div>
                            {map.collisions.map((c) => (
                                <div key={c.route} className="map-collision">
                                    <code>{c.route}</code>
                                    <div>
                                        {c.owners.map((o) => (
                                            <button key={o.key} className="map-chip" onClick={() => setSelected(o.key)}>{o.label}</button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {prefs.coverage && (
                        <div className="map-block">
                            <div className="map-block__head">
                                Достижимость представлений · {map.reach.views.length}
                            </div>
                            <div className="map-reachstats">
                                {([
                                    ["menu", "В меню", map.reach.counts.menu, "--ent-violet"],
                                    ["reachable", "Переходами", map.reach.counts.reachable, "--ent-cyan"],
                                    ["implicit", "Системный вход", map.reach.counts.implicit, "--text-400"],
                                    ["orphan", "Сироты", map.reach.counts.orphan, "--danger"],
                                ] as Array<[string, string, number, string]>).map(([k, l, n, h]) => (
                                    <button key={k}
                                        className={cx("map-reachstat", reachLens === k && "on")}
                                        style={{ ["--k" as never]: `var(${h})` }}
                                        onClick={() => setReachLens(reachLens === k ? "all" : k as ReachLens)}>
                                        <b>{n}</b><span>{l}</span>
                                    </button>
                                ))}
                            </div>

                            <div className="map-attach">
                                <RefPicker value={attachTarget} options={groupRoots} glyph="⊞"
                                    placeholder="Куда добавлять пункт меню…" title="Раздел для новых пунктов"
                                    onChange={setAttachTarget} allowClear={false} />
                            </div>

                            {reachViews.length === 0 && (
                                <div className="map-block__ok">
                                    {reachLens === "orphan"
                                        ? "✓ Сирот нет — каждое представление откуда-то открывается"
                                        : "Нет представлений в этой категории"}
                                </div>
                            )}

                            {reachViews.map((v) => (
                                <div key={v.id} className="map-unreach" style={{ ["--k" as never]: `var(${v.hue})` }}>
                                    <span className="map-unreach__glyph">{v.glyph}</span>
                                    <span className="map-unreach__main">
                                        <b>{v.label}</b>
                                        <code>{v.id} · {v.typeLabel}</code>
                                        <span className="map-reachways">
                                            {v.entries.length === 0
                                                ? <em>нет ни одного входа</em>
                                                : v.entries.slice(0, 3).map((e, i) => (
                                                    <button key={i} className="map-reachway"
                                                        style={{ ["--w" as never]: `var(${REACH_META[e.kind].hue})` }}
                                                        title={`${REACH_META[e.kind].label}: ${e.label}`}
                                                        onClick={() => { if (e.selectKey) { select(e.selectKey); if (e.tab) setActiveTab(e.tab); } }}
                                                        disabled={!e.selectKey}>
                                                        {REACH_META[e.kind].glyph} {e.label}
                                                    </button>
                                                ))}
                                            {v.entries.length > 3 && <em>+{v.entries.length - 3}</em>}
                                        </span>
                                    </span>
                                    {v.navigable && v.status !== "menu" && (
                                        <IconButton icon="plus" size="sm" intent="cyan"
                                            label={attachTarget ? `Добавить пункт в ${attachTarget}` : "Сначала выберите раздел"}
                                            disabled={!attachTarget} onClick={() => doAttach(v.id)} />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </aside>
            </div>

            <ConfirmDialog
                open={pendingBulkDelete}
                title={`Удалить ${checkedList.length} пунктов меню?`}
                confirmLabel="Удалить пункты"
                description={<div className="ent">
                    <p style={{ marginTop: 8 }}>Пункты исчезнут из навигации. Представления и данные не затрагиваются.</p>
                    <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                        Затронуты разделы: {[...checkedByMenu.keys()].join(", ")}. Поле <code>default</code> будет переведено на первый оставшийся пункт.
                    </div>
                    <p className="ent-hint" style={{ marginTop: 10 }}>Отменить — ↶ (Ctrl+Z).</p>
                </div>}
                onCancel={() => setPendingBulkDelete(false)}
                onConfirm={doBulkDelete}
            />

            {impact && impactData && (
                <div className="dc-modal-backdrop" onClick={() => setImpact(null)}>
                    <div className="dc-modal map-impact" onClick={(e) => e.stopPropagation()}>
                        <h3 className="dc-modal__title">Влияние смены маршрута</h3>
                        <div className="dc-modal__body">
                            <label className="map-field"><span>Новый маршрут корня</span>
                                <input className="map-input" value={impact.route}
                                    onChange={(e) => setImpact({ ...impact, route: e.target.value })} />
                            </label>
                            <div className="map-impact__root">
                                <code>{impactData.root.from || "—"}</code><span>→</span><code>{impactData.root.to || "—"}</code>
                            </div>
                            {impactData.collisions.length > 0 && (
                                <div className="ent-banner ent-banner--error">
                                    Коллизии: {impactData.collisions.join(", ")}
                                </div>
                            )}
                            {impactData.items.length === 0
                                ? <p className="ent-hint">Ни один пункт не попадает под текущий маршрут корня — каскад не требуется.</p>
                                : (
                                    <div className="map-impact__list ent-scroll">
                                        {impactData.items.map((r) => (
                                            <div key={r.itemId} className="map-impact__row">
                                                <b>{r.label}</b>
                                                <code className="from">{r.from}</code>
                                                <span>→</span>
                                                <code className="to">{r.to}</code>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            <p className="ent-hint">Затронуто пунктов: {impactData.items.length}</p>
                        </div>
                        <div className="dc-modal__actions">
                            <button className="ent-btn" onClick={() => setImpact(null)}>Закрыть</button>
                            <button className="ent-btn ent-btn--primary"
                                disabled={!impactData.root.to || impactData.collisions.length > 0}
                                onClick={async () => {
                                    const ok = await copyText(impactData.items.map((r) => `${r.from} → ${r.to}`).join("\n"));
                                    toast[ok ? "success" : "error"](ok ? "План маршрутов скопирован" : "Не удалось скопировать");
                                }}>⧉ Скопировать план</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
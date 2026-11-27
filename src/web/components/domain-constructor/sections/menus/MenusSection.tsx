import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { toast } from "../../ui/toast";
import { Highlight, matchesQuery, parseSearchQuery } from "../../ui/search";
import { readDensity, writeDensity, DensityToggle, type Density } from "../../ui/density";
import { cx, IssueBadge, Kbd, SearchField, Segmented } from "../entities/ui";
import { useCollapsed, CollapseButton } from "../../ui/collapse";
import { MenuDetail } from "./MenuDetail";
import { MenuMapPanel } from "./MenuMapPanel";
import { RuiIcon } from "./menu-icons";
import { addMenu, removeMenu } from "./menus-handlers";
import { buildDomainMap } from "./menu-map-model";
import {
    arr, str, readMenus, menuStats, validateMenu, findMenuUsages, navOrder,
    resolveIcon, placementMeta, rootTypeMeta, type MenuPlacement, type MenuRootType,
} from "./menu-model";

export const MENU_DELETE_EVENT = "menu:request-delete";
const DENSITY_KEY = "dc.menus.density";
const MODE_KEY = "dc.menus.mode";
type Filter = "all" | "root_group" | "root_menu" | "top" | "settings" | "issues";
type Mode = "sections" | "map";

export const MenusSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [mode, setMode] = useState<Mode>(() => {
        try { return localStorage.getItem(MODE_KEY) === "map" ? "map" : "sections"; } catch { return "sections"; }
    });
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [order, setOrder] = useState<"file" | "priority">("priority");
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const [draft, setDraft] = useState<{ label: string; type: MenuRootType; placement: MenuPlacement }>({ label: "", type: "root_group", placement: "top" });
    const { collapsed, setCollapsed } = useCollapsed("menus.list");
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const menus = useMemo(() => readMenus(schema), [schema]);
    const total = menus.length;
    const sq = useMemo(() => parseSearchQuery(query), [query]);
    const compact = density === "compact";
    const domainMap = useMemo(() => buildDomainMap(schema, modelIndex), [schema, modelIndex]);

    const selectedId = useMemo(() => {
        const k = typeof selectionKey === "string" ? selectionKey : "";
        return k.startsWith("menu:") ? k.slice(5).split("/")[0] || null : null;
    }, [selectionKey]);

    const info = useMemo(() => {
        const map = new Map<string, { errors: number; warnings: number; items: number }>();
        for (const m of menus) {
            const v = validateMenu(schema, modelIndex, m);
            map.set(m.id, { errors: v.errors, warnings: v.warnings, items: menuStats(m).items });
        }
        return map;
    }, [menus, schema, modelIndex]);

    const totals = useMemo(() => {
        let errors = 0, items = 0;
        for (const v of info.values()) { errors += v.errors; items += v.items; }
        return { errors, items };
    }, [info]);

    const counts = useMemo(() => ({
        all: total,
        root_group: menus.filter((m) => m.type === "root_group").length,
        root_menu: menus.filter((m) => m.type === "root_menu").length,
        top: menus.filter((m) => m.placement === "top").length,
        settings: menus.filter((m) => m.placement === "settings").length,
        issues: menus.filter((m) => (info.get(m.id)?.errors ?? 0) + (info.get(m.id)?.warnings ?? 0) > 0).length,
    }), [menus, total, info]);

    const visible = useMemo(() => {
        const list = menus.filter((m) => {
            if (filter === "root_group" || filter === "root_menu") { if (m.type !== filter) return false; }
            if (filter === "top" || filter === "settings") { if (m.placement !== filter) return false; }
            if (filter === "issues" && (info.get(m.id)?.errors ?? 0) + (info.get(m.id)?.warnings ?? 0) === 0) return false;
            return matchesQuery(sq, { id: m.id, names: [m.label, m.route, m.description] });
        });
        return order === "priority" ? navOrder(list) : list;
    }, [menus, filter, sq, order, info]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);
    useEffect(() => { try { localStorage.setItem(MODE_KEY, mode); } catch { /* noop */ } }, [mode]);
    useEffect(() => {
        const h = (e: Event) => setPendingDelete(str((e as CustomEvent<string>).detail) || null);
        window.addEventListener(MENU_DELETE_EVENT, h);
        return () => window.removeEventListener(MENU_DELETE_EVENT, h);
    }, []);
    useEffect(() => {
        if (!selectedId || collapsed || mode !== "sections") return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, [selectedId, collapsed, density, total, mode]);

    const usages = useMemo(() => (pendingDelete ? findMenuUsages(schema, pendingDelete) : []), [schema, pendingDelete]);

    const create = () => {
        let id = "";
        commit((d) => { id = addMenu(d, { label: draft.label || undefined, type: draft.type, placement: draft.placement }); });
        setCreating(false);
        setDraft({ label: "", type: "root_group", placement: "top" });
        if (id) { setMode("sections"); select(`menu:${id}`); toast.success(`Раздел «${id}» создан`, "Настройте маршрут, иконку и пункты."); }
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const ids = visible.map((m) => m.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
        if (next) select(`menu:${next}`);
    };

    return (
        <div className={cx("dc-section", "ent", "mn", compact && "ent--compact")}>
            <div className="mn-modebar">
                <Segmented active={mode} onChange={(k) => setMode(k as Mode)}
                    tabs={[
                        { key: "sections", label: "☰ Разделы", count: total },
                        { key: "map", label: "◈ Карта домена", count: domainMap.counts.routes },
                    ]} />
                <div className="mn-modebar__health" data-grade={domainMap.health.grade}>
                    <span className="mn-modebar__dot" />
                    {domainMap.health.label} · {domainMap.health.score}/100
                </div>
                <span className="mn-modebar__cov">
                    покрытие {domainMap.coverage.reachable}/{domainMap.coverage.navigable}
                </span>
                {domainMap.collisions.length > 0 && (
                    <button className="mn-modebar__alarm" onClick={() => setMode("map")}>
                        ✕ коллизий: {domainMap.collisions.length}
                    </button>
                )}
                {domainMap.orphans.length > 0 && (
                    <button className="mn-modebar__warn" onClick={() => setMode("map")}>
                        ⚠ недостижимо: {domainMap.orphans.length}
                    </button>
                )}
                <div className="mn-modebar__spacer" />
                <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => setCreating(true)}>+ Раздел</button>
            </div>

            {mode === "map" ? <MenuMapPanel /> : (
                <div className="ent-layout">
                    <aside className={cx("ent-list", collapsed && "ent-list--collapsed")} onKeyDown={onKeyDown}>
                        {collapsed ? (
                            <div className="ent-list__rail">
                                <CollapseButton collapsed axis="horizontal" double variant="rail" onToggle={() => setCollapsed(false)} title="Развернуть список" />
                                <span className="ent-list__rail-count">{total}</span>
                                <span className="ent-list__rail-glyph" aria-hidden="true">☰</span>
                            </div>
                        ) : (
                            <>
                                <div className="ent-list__head">
                                    <div className="ent-list__title-row">
                                        <span className="ent-list__title">Разделы меню</span>
                                        <span className="ent-list__count">{total}</span>
                                        <span className="ent-list__spacer" />
                                        {totals.errors > 0 && <span className="ent-list__alarm">✕ {totals.errors}</span>}
                                        <CollapseButton collapsed={false} axis="horizontal" size="sm" variant="ghost" double onToggle={() => setCollapsed(true)} title="Свернуть панель" />
                                    </div>
                                    <div className="ent-list__search-row">
                                        <SearchField className="ent-list__search" value={query} onChange={setQuery}
                                            placeholder="Поиск: раздел, маршрут…" idOnlyPlaceholder="Поиск только по ID…" allowIdOnly />
                                        <button className="ent-btn ent-btn--primary ent-btn--square" title="Новый раздел" onClick={() => setCreating(true)}>+</button>
                                    </div>
                                    <div className="mn-filterbar">
                                        <Segmented active={filter} onChange={(k) => setFilter(k as Filter)}
                                            tabs={[
                                                { key: "all", label: "Все", count: counts.all },
                                                { key: "root_group", label: "⊞", count: counts.root_group, title: "Группы разделов" },
                                                { key: "root_menu", label: "▤", count: counts.root_menu, title: "Одиночные пункты" },
                                                { key: "top", label: "☰", count: counts.top, title: "Главное меню" },
                                                { key: "settings", label: "⚙", count: counts.settings, title: "Настройки" },
                                                { key: "issues", label: "⚠", count: counts.issues, title: "С проблемами" },
                                            ]} />
                                    </div>
                                    <div className="ent-list__viewbar">
                                        <span className="dc-resultcount"><b>{visible.length}</b><span>/ {total}</span></span>
                                        <span className="ent-list__spacer" />
                                        <button className={cx("mn-orderbtn", order === "priority" && "on")}
                                            onClick={() => setOrder(order === "priority" ? "file" : "priority")}
                                            title="Порядок отображения">
                                            {order === "priority" ? "↑ как в меню" : "≡ порядок файла"}
                                        </button>
                                        <DensityToggle value={density} onChange={setDensity} />
                                    </div>
                                    {sq.idOnly && <div className="dc-searchmode"><span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам</div>}
                                </div>

                                <div className="ent-list__items ent-scroll">
                                    {total === 0 && (
                                        <div className="ent-empty" style={{ padding: "30px 14px" }}>
                                            <div className="ent-empty__icon">☰</div>
                                            <div className="ent-empty__title" style={{ fontSize: 13 }}>Разделов меню нет</div>
                                            <div className="ent-empty__hint">Без menus[] домен не появится в навигации. Создайте root_group с подразделами или root_menu с одним представлением.</div>
                                            <button className="ent-btn ent-btn--primary" onClick={() => setCreating(true)}>+ Создать раздел</button>
                                        </div>
                                    )}
                                    {total > 0 && visible.length === 0 && (
                                        <div className="ent-empty" style={{ padding: "28px 12px" }}>
                                            <div className="ent-empty__icon">⌕</div>
                                            <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                            <button className="ent-btn ent-btn--sm" onClick={() => { setQuery(""); setFilter("all"); }}>↺ Сбросить</button>
                                        </div>
                                    )}
                                    {visible.map((m, i) => {
                                        const meta = info.get(m.id);
                                        const tm = rootTypeMeta(m.type);
                                        const pm = placementMeta(m.placement);
                                        const ic = resolveIcon(schema, m.icon);
                                        return (
                                            <button key={m.id}
                                                ref={(el) => { if (el) itemRefs.current.set(m.id, el); else itemRefs.current.delete(m.id); }}
                                                type="button"
                                                className={cx("ent-entity-item", m.id === selectedId && "ent-entity-item--active")}
                                                style={{ ["--item-accent" as never]: `var(${tm.hue})`, animationDelay: `${Math.min(i * 18, 200)}ms` }}
                                                onClick={() => select(`menu:${m.id}`)}
                                                title={`${m.label || m.id}\n${m.route}\n${tm.label} · ${pm.label}`}>
                                                <span className="ent-entity-item__strip" aria-hidden="true" />
                                                <span className="ent-entity-item__main">
                                                    <span className="ent-entity-item__row">
                                                        <span className="mn-listicon">{ic.iconName ? <RuiIcon name={ic.iconName} size={16} /> : <span>{tm.glyph}</span>}</span>
                                                        <span className="ent-entity-item__name"><Highlight text={m.label || m.id} query={sq.text} /></span>
                                                        <IssueBadge errors={meta?.errors ?? 0} warnings={meta?.warnings ?? 0} />
                                                    </span>
                                                    <span className="ent-entity-item__id"><Highlight text={m.route || m.id} query={sq.text} /></span>
                                                    <span className="ent-entity-item__badges">
                                                        <span className="ent-pill" style={{ color: `var(${tm.hue})`, borderColor: `color-mix(in srgb, var(${tm.hue}) 45%, transparent)` }}>{tm.glyph} {tm.short}</span>
                                                        <span className="ent-pill" style={{ color: `var(${pm.hue})`, borderColor: `color-mix(in srgb, var(${pm.hue}) 45%, transparent)` }}>{pm.glyph} {pm.short}</span>
                                                        {m.type === "root_group" && <span className="ent-pill ent-pill--accent">{meta?.items ?? 0} пунктов</span>}
                                                        {m.priority !== undefined && <span className="ent-pill">↑{m.priority}</span>}
                                                    </span>
                                                </span>
                                                <span className="ent-item__delete" role="button" title="Удалить"
                                                    onClick={(e) => { e.stopPropagation(); setPendingDelete(m.id); }}>×</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="ent-list__foot">
                                    <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID
                                    <span className="mn-totalitems">{totals.items} пунктов</span>
                                </div>
                            </>
                        )}
                    </aside>
                    <main className="ent-main"><MenuDetail /></main>
                </div>
            )}

            {creating && (
                <div className="dc-modal-backdrop" onClick={() => setCreating(false)}>
                    <div className="dc-modal mn-newmodal" onClick={(e) => e.stopPropagation()}>
                        <h3 className="dc-modal__title">Новый раздел меню</h3>
                        <div className="dc-modal__body">
                            <label className="mn-field"><span>Название</span>
                                <input autoFocus className="mn-input" value={draft.label} placeholder="Аудиты и контроль"
                                    onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
                            </label>
                            <div className="mn-field"><span>Тип</span>
                                <Segmented active={draft.type} onChange={(k) => setDraft({ ...draft, type: k as MenuRootType })}
                                    tabs={[{ key: "root_group", label: "⊞ Группа" }, { key: "root_menu", label: "▤ Пункт" }]} />
                            </div>
                            <div className="mn-field"><span>Область</span>
                                <Segmented active={draft.placement} onChange={(k) => setDraft({ ...draft, placement: k as MenuPlacement })}
                                    tabs={[{ key: "top", label: "☰ Главное" }, { key: "settings", label: "⚙ Настройки" }]} />
                            </div>
                            <div className="mn-hint">ID и маршрут сгенерируются автоматически: <code>menus.…</code> · <code>/…</code></div>
                        </div>
                        <div className="dc-modal__actions">
                            <button className="ent-btn" onClick={() => setCreating(false)}>Отмена</button>
                            <button className="ent-btn ent-btn--primary" onClick={create}>Создать раздел</button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить раздел «${pendingDelete}»?`}
                confirmLabel="Удалить раздел"
                description={<div className="ent">
                    {usages.length > 0
                        ? <>
                            <div className="ent-banner ent-banner--error">На раздел ссылаются {usages.length} элементов схемы — ссылки станут битыми.</div>
                            <div className="ent-usage-scroll ent-scroll" style={{ marginTop: 8 }}>
                                {usages.slice(0, 8).map((u, i) => <div key={i} className="ent-usage"><span className="ent-usage__title">{u.path}</span></div>)}
                            </div>
                        </>
                        : <p className="ent-hint" style={{ marginTop: 8 }}>Ссылок не найдено — удаление безопасно. Пункты раздела удалятся вместе с ним.</p>}
                    <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                </div>}
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    commit((d) => { removeMenu(d, id); });
                    if (selectedId === id) select(null);
                    setPendingDelete(null);
                    toast.success(`Раздел «${id}» удалён`, "Отмена — Ctrl+Z");
                }} />
        </div>
    );
};
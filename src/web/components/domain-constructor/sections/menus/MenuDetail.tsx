import { useEffect, useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { YamlView } from "../../ui/YamlView";
import { copyText, downloadText, safeFileName } from "../../ui/text-io";
import { cx, EmptyState, Field, InlineText, IssueList, Segmented } from "../entities/ui";
import { IconButton, IconGrip } from "../../ui/icon-button";
import { Icon } from "../../ui/icons";
import { RefPicker, TypePicker } from "../../ui/picker";
import { useClickOutside } from "../../ui/use-click-outside";
import { CollapseButton, useCollapsed, useScrollRegistry } from "../../ui/collapse";
import { MenuIconPicker } from "./MenuIconPicker";
import { MenuPreview } from "./MenuPreview";
import { MenuRoutesTab } from "./MenuRoutesTab";
import { RuiIcon } from "./menu-icons";
import {
    arr, str, low, joinRoute, slugify, readMenus, menuStats, validateMenu,
    resolveView, resolveIcon, viewOptions, findMenuUsages, navOrder, defaultItemIndex,
    ROOT_TYPES, PLACEMENTS, placementMeta, rootTypeMeta, MENU_VIEW_TYPES,
    type MenuPlacement, type MenuRootType, type MenuSelection, type MenuIssue,
} from "./menu-model";
import { auditRoutes, groupIssuesByTab, issueTab } from "./menu-routes-model";
import {
    addItem, duplicateItem, duplicateMenu, menuYaml, moveItem, rebaseItemRoutes,
    removeItem, renameMenu, seedFromViews, setDefaultItem, setItemField, setMenuField,
    setMenuRoute, setMenuType, sortItems,
} from "./menus-handlers";

type Tab = "root" | "items" | "routes" | "preview" | "yaml";

interface Prefs {
    dense: boolean; width: number; theme: "dark" | "light";
    icons: boolean; routes: boolean; priority: boolean;
    scope: "all" | "top" | "settings"; order: "file" | "priority";
}
const DEFAULTS: Prefs = { dense: false, width: 292, theme: "dark", icons: true, routes: true, priority: false, scope: "all", order: "file" };
const PK = "dc.menus.prefs3";
const readPrefs = (): Prefs => {
    try {
        const p = JSON.parse(localStorage.getItem(PK) || "{}");
        return {
            dense: !!p.dense,
            width: Math.min(400, Math.max(220, Number(p.width) || DEFAULTS.width)),
            theme: p.theme === "light" ? "light" : "dark",
            icons: p.icons !== false, routes: p.routes !== false, priority: !!p.priority,
            scope: ["all", "top", "settings"].includes(p.scope) ? p.scope : "all",
            order: p.order === "priority" ? "priority" : "file",
        };
    } catch { return DEFAULTS; }
};

export const MenuDetail: FC = () => {
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const menuId = useMemo(() => {
        const k = typeof selectionKey === "string" ? selectionKey : "";
        return k.startsWith("menu:") ? k.slice(5).split("/")[0] || null : null;
    }, [selectionKey]);
    if (!menuId) {
        return <div className="ent-main__scroll ent-scroll">
            <EmptyState icon="☰" title="Выберите раздел меню слева"
                hint="menus[] задаёт навигацию домена: root_group с подразделами или root_menu с одним представлением." />
        </div>;
    }
    return <Body key={menuId} menuId={menuId} />;
};

const Body: FC<{ menuId: string }> = ({ menuId }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>("root");
    const [prefs, setPrefs] = useState<Prefs>(readPrefs);
    const [query, setQuery] = useState("");
    const [openIdx, setOpenIdx] = useState<number | null>(null);
    const [selection, setSelection] = useState<MenuSelection>({ kind: "root" });
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.menu`);
    const [exportOpen, setExportOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<{ index: number; label: string } | null>(null);
    const [drag, setDrag] = useState<number | null>(null);
    const [dropAt, setDropAt] = useState<number | null>(null);
    const exportRef = useClickOutside<HTMLDivElement>(exportOpen, () => setExportOpen(false));
    const { register, scrollTo } = useScrollRegistry<HTMLDivElement>();

    const menu = useMemo(() => readMenus(schema).find((m) => m.id === menuId) ?? null, [schema, menuId]);
    const validation = useMemo(() => validateMenu(schema, modelIndex, menu), [schema, modelIndex, menu]);
    const routeAudit = useMemo(() => auditRoutes(schema, modelIndex, menuId), [schema, modelIndex, menuId]);
    const usages = useMemo(() => findMenuUsages(schema, menuId), [schema, menuId]);
    const vOptions = useMemo(() => viewOptions(schema, modelIndex), [schema, modelIndex]);
    const takenIds = useMemo(
        () => new Set(arr((schema as any)?.menus).filter((m: any) => str(m?.id) !== menuId).map((m: any) => str(m?.id))),
        [schema, menuId],
    );
    const yaml = useMemo(() => (tab === "yaml" ? menuYaml(doc, menuId) : ""), [doc, schema, menuId, tab]);
    const defIdx = useMemo(() => defaultItemIndex(menu), [menu]);

    /** Проблемы разложены по вкладкам: баннер показывает только актуальные. */
    const byTab = useMemo(() => groupIssuesByTab(validation.issues), [validation]);
    const routeIssues = useMemo<MenuIssue[]>(() => {
        const local = byTab.routes;
        const model: MenuIssue[] = routeAudit.rows
            .filter((r) => r.severity === "error" || r.severity === "warning")
            .map((r) => ({
                severity: r.severity === "error" ? "error" : "warning",
                message: `${r.label}: ${r.message}`,
                scope: r.isRoot ? "root" : "item",
                itemIndex: r.itemIndex ?? undefined,
                field: "route",
            }));
        const removed: MenuIssue[] = routeAudit.removed.map((r) => ({
            severity: "warning",
            message: `Маршрут «${r.raw}» (${r.label}) был опубликован и исчезнет из навигации`,
            scope: "root", field: "route",
        }));
        const seen = new Set<string>();
        return [...local, ...model, ...removed].filter((i) => {
            const k = `${i.severity}|${i.message}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });
    }, [byTab.routes, routeAudit]);

    const tabIssues: Record<Tab, MenuIssue[]> = {
        root: byTab.root,
        items: byTab.items,
        routes: routeIssues,
        preview: [],
        yaml: [],
    };
    const activeIssues = tabIssues[tab];

    const patch = (p: Partial<Prefs>) => setPrefs((prev) => {
        const next = { ...prev, ...p };
        try { localStorage.setItem(PK, JSON.stringify(next)); } catch { /* noop */ }
        return next;
    });

    useEffect(() => { setOpenIdx(null); setSelection({ kind: "root" }); }, [menuId]);
    useEffect(() => { if (menu?.type === "root_menu" && tab === "items") setTab("root"); }, [menu?.type, tab]);

    /* ── все хуки выше ── */

    if (!menu) {
        return <div className="ent-main__scroll ent-scroll">
            <EmptyState icon="☰" title={`Раздел «${menuId}» не найден`} hint="Узел удалён или ещё не записан. Отмена — Ctrl+Z." />
        </div>;
    }

    const stats = menuStats(menu);
    const tm = rootTypeMeta(menu.type);
    const pm = placementMeta(menu.placement);
    const rootTarget = resolveView(schema, modelIndex, menu.view);
    const rootIcon = resolveIcon(schema, menu.icon);
    const items = prefs.order === "priority" ? navOrder(menu.items) : menu.items;
    const shown = items.filter((it) => {
        const q = low(query);
        return !q || low(it.label).includes(q) || low(it.id).includes(q) || low(it.route).includes(q) || low(it.view).includes(q);
    });

    const addAndFocus = (data: { view?: string; label?: string } = {}) => {
        let at = -1;
        commit((d) => { at = addItem(d, menuId, data); });
        if (at >= 0) {
            setOpenIdx(at); setSelection({ kind: "item", index: at }); scrollTo(`it:${at}`);
            toast.success("Пункт добавлен", "Задайте label, route и представление.");
        }
    };

    const seed = () => {
        const views = arr((schema as any)?.views)
            .filter((v: any) => MENU_VIEW_TYPES.has(str(v?.type)))
            .map((v: any) => ({ id: str(v.id), label: str(v.label) || str(v.id) }));
        let n = 0;
        commit((d) => { n = seedFromViews(d, menuId, views); });
        toast[n ? "success" : "error"](n ? `Добавлено пунктов: ${n}` : "Все допустимые представления уже в меню");
    };

    const doExport = async (kind: "copy" | "file") => {
        setExportOpen(false);
        const text = menuYaml(doc, menuId);
        if (kind === "copy") {
            const ok = await copyText(text);
            toast[ok ? "success" : "error"](ok ? "YAML раздела скопирован" : "Не удалось скопировать");
        } else downloadText(`${safeFileName(menuId)}.yaml`, text, "application/yaml");
    };

    const TABS: Array<{ key: Tab; label: string; count?: number; issues: number }> = [
        { key: "root", label: "Корневой узел", issues: tabIssues.root.length },
        ...(menu.type === "root_group" ? [{ key: "items" as Tab, label: "Пункты", count: stats.items, issues: tabIssues.items.length }] : []),
        { key: "routes", label: "Маршруты", count: routeAudit.rows.length, issues: tabIssues.routes.length },
        { key: "preview", label: "Предпросмотр", issues: 0 },
        { key: "yaml", label: "YAML", issues: 0 },
    ];

    return (
        <>
            <header className={cx("ent-header", headCollapsed && "ent-header--collapsed")}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar" style={{ background: `linear-gradient(135deg, var(${tm.hue}), var(--accent), var(${pm.hue}))` }}>
                        {rootIcon.valid && rootIcon.iconName ? <RuiIcon name={rootIcon.iconName} size={22} /> : "☰"}
                    </div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {menu.label || menuId}
                            <span className="ent-pill" style={{ color: `var(${tm.hue})`, borderColor: `color-mix(in srgb, var(${tm.hue}) 45%, transparent)` }}>{tm.glyph} {tm.label}</span>
                            <span className="ent-pill" style={{ color: `var(${pm.hue})`, borderColor: `color-mix(in srgb, var(${pm.hue}) 45%, transparent)` }}>{pm.glyph} {pm.label}</span>
                            {menu.priority !== undefined && <span className="ent-pill">↑ {menu.priority}</span>}
                            {menu.type === "root_group" && <span className="ent-pill ent-pill--accent">{stats.items} пунктов</span>}
                            {routeAudit.blocking && (
                                <button className="ent-pill ent-pill--danger" style={{ cursor: "pointer" }}
                                    onClick={() => setTab("routes")} title="Маршрут занят в опубликованной модели — публикация будет отклонена">
                                    ✕ маршруты: {routeAudit.errors}
                                </button>
                            )}
                            {!routeAudit.ready && (
                                <button className="ent-pill ent-pill--warn" style={{ cursor: "pointer" }}
                                    onClick={() => setTab("routes")} title="Модель инсталляции не загружена — уникальность маршрутов не проверена">
                                    ? не проверено
                                </button>
                            )}
                        </h2>
                        <div className="ent-header__sub">
                            <button type="button" className="ent-header__fqid" title="Скопировать маршрут"
                                onClick={async () => { const ok = await copyText(menu.route); toast[ok ? "success" : "error"](ok ? "Маршрут скопирован" : "Не удалось скопировать"); }}>
                                {menu.route || "route не задан"} ⧉
                            </button>
                            <span> · id: {menuId}</span>
                            {menu.type === "root_group" && defIdx !== null && (
                                <span> · по умолчанию: {menu.items[defIdx]?.label || menu.items[defIdx]?.id}</span>
                            )}
                            {usages.length > 0 && <span> · использований: {usages.length}</span>}
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button className="ent-btn ent-btn--sm" onClick={() => {
                            let id: string | null = null;
                            commit((d) => { id = duplicateMenu(d, menuId); });
                            if (id) { select(`menu:${id}`); toast.success(`Создана копия «${id}»`); }
                        }}>⧉ Дублировать</button>
                        <div className="dt-pop-wrap" ref={exportRef}>
                            <button className="ent-btn ent-btn--sm" onClick={() => setExportOpen((v) => !v)}>⇩ Экспорт ▾</button>
                            {exportOpen && <div className="dt-pop" role="menu">
                                <button onClick={() => doExport("copy")}>Скопировать YAML</button>
                                <button onClick={() => doExport("file")}>Скачать .yaml</button>
                            </div>}
                        </div>
                        <button className="ent-btn ent-btn--danger ent-btn--sm"
                            onClick={() => window.dispatchEvent(new CustomEvent("menu:request-delete", { detail: menuId }))}>× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку — больше места контенту'}
                        />
                    </div>
                </div>

                <nav className="ent-tabs">
                    {TABS.map((t) => (
                        <button key={t.key} className={cx("ent-tab", tab === t.key && "ent-tab--active")} onClick={() => setTab(t.key)}>
                            {t.label}
                            {t.count !== undefined && <span className="ent-tab__count">{t.count}</span>}
                            {t.issues > 0 && <span className="ent-tab__dot" title={`${t.issues} проблем на этой вкладке`} />}
                        </button>
                    ))}
                </nav>
            </header>

            {activeIssues.length > 0 && (
                <div className="vw-issues">
                    <IssueList
                        issues={activeIssues.map((i) => ({ severity: i.severity, message: i.message }))}
                        onJump={(i) => {
                            const iss = activeIssues[i];
                            if (!iss) return;
                            if (issueTab(iss) === "routes") { setTab("routes"); return; }
                            if (iss.scope === "root") { setTab("root"); return; }
                            setTab("items");
                            setOpenIdx(iss.itemIndex ?? null);
                            if (iss.itemIndex !== undefined) setSelection({ kind: "item", index: iss.itemIndex });
                            scrollTo(`it:${iss.itemIndex}`);
                        }} />
                </div>
            )}

            {tab === "routes" ? (
                <div className="ent-main__fill"><MenuRoutesTab menuId={menuId} audit={routeAudit} /></div>
            ) : tab === "yaml" ? (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView fill code={yaml} title={`Раздел меню ${menuId}`} filename={`${safeFileName(menuId)}.yaml`}
                        emptyHint="Раздел ещё не записан в документ схемы."
                        onCopied={(ok) => toast[ok ? "success" : "error"](ok ? "YAML скопирован" : "Не удалось скопировать")} />
                </div>
            ) : (
                <div className="ent-main__scroll ent-scroll" key={`${menuId}:${tab}`}>
                    {tab === "root" && (
                        <div className="mn-card">
                            <div className="mn-card__head">Идентификация и маршрут</div>
                            <div className="mn-grid">
                                <Field label="ID раздела" help="Уникален в домене. При переименовании обновятся ссылки в views.menuItem и правилах.">
                                    <InlineText mono value={menuId}
                                        validate={(v) => !v ? "ID обязателен" : !/^[A-Za-z_][A-Za-z0-9_.:#@$-]{0,62}$/.test(v) ? "Латиница, цифры, _ . : # @ $ -" : takenIds.has(v) ? "Раздел с таким ID уже есть" : null}
                                        onCommit={(v) => {
                                            if (v === menuId) return;
                                            let refs = 0;
                                            commit((d) => { refs = renameMenu(d, menuId, v); });
                                            select(`menu:${v}`);
                                            toast.success(`ID изменён на «${v}»`, refs ? `Обновлено ссылок: ${refs}` : undefined);
                                        }} />
                                </Field>
                                <Field label="Тип раздела" help={tm.hint}>
                                    <TypePicker value={menu.type} types={ROOT_TYPES as never} title="Тип корневого узла"
                                        onChange={(v) => commit((d) => { setMenuType(d, menuId, v as MenuRootType, menu.items[0]?.view); })} />
                                </Field>
                                <Field label="Маршрут (route)" help="Уникален в системе. Проверка по опубликованной модели — на вкладке «Маршруты».">
                                    <div className="mn-routefield">
                                        <InlineText mono value={menu.route} placeholder="/audits-and-controls"
                                            validate={(v) => !v ? "route обязателен" : !/^\/(?!-)[a-z0-9-]+(?<!-)(\/(?!-)[a-z0-9-]+(?<!-))*$/.test(v) ? "Формат /segment/segment" : null}
                                            onCommit={(v) => {
                                                if (v === menu.route) return;
                                                let n = 0;
                                                commit((d) => { n = setMenuRoute(d, menuId, v, true); });
                                                toast.success(`Маршрут: ${v}`, n ? `Обновлено путей пунктов: ${n}` : undefined);
                                            }} />
                                        <button className="mn-btn mn-btn--xs" title="Сгенерировать из названия"
                                            onClick={() => {
                                                const r = `/${slugify(menu.label || menuId)}`;
                                                commit((d) => { setMenuRoute(d, menuId, r, true); });
                                                toast.success(`Маршрут: ${r}`);
                                            }}>⚡</button>
                                        <button className="mn-btn mn-btn--xs" title="Проверить по опубликованной модели"
                                            onClick={() => setTab("routes")}>⌁</button>
                                    </div>
                                </Field>
                                <Field label="Название (label)" help="Заголовок в левой панели навигации.">
                                    <InlineText value={menu.label} placeholder="Аудиты и контроль"
                                        onCommit={(v) => commit((d) => { setMenuField(d, menuId, "label", v || undefined); })} />
                                </Field>
                            </div>

                            <div className="mn-card__head">Размещение и оформление</div>
                            <div className="mn-grid">
                                <Field label="Область меню (placement)" help={pm.hint}>
                                    <TypePicker value={menu.placement} types={PLACEMENTS as never} title="Область размещения"
                                        onChange={(v) => commit((d) => { setMenuField(d, menuId, "placement", v as MenuPlacement); })} />
                                </Field>
                                <Field label="Иконка" help="Ссылка на medias[] с type: icon_name. Символ выбирается из реестра rui-icons.">
                                    <MenuIconPicker value={menu.icon} onChange={(v) => commit((d) => { setMenuField(d, menuId, "icon", v || undefined); })} />
                                </Field>
                                <Field label="Приоритет" help="≥1000. Чем больше — тем выше раздел в списке.">
                                    <div className="mn-priofield">
                                        <input type="number" className="mn-input mn-input--num" min={1000} step={10}
                                            defaultValue={menu.priority ?? ""} placeholder="1000"
                                            onKeyDown={(e) => e.stopPropagation()}
                                            onBlur={(e) => commit((d) => { setMenuField(d, menuId, "priority", e.target.value === "" ? undefined : Number(e.target.value)); })} />
                                        <button className="mn-btn mn-btn--xs" onClick={() => commit((d) => { setMenuField(d, menuId, "priority", 1000); })}>1000</button>
                                        <button className="mn-btn mn-btn--xs" onClick={() => {
                                            const max = arr((schema as any)?.menus).reduce((m: number, x: any) => Math.max(m, Number(x?.priority) || 0), 1000);
                                            commit((d) => { setMenuField(d, menuId, "priority", max + 10); });
                                        }}>↑ Выше всех</button>
                                    </div>
                                </Field>
                                <Field label="Описание" help="Пояснение для редактора схемы.">
                                    <InlineText value={menu.description} placeholder="Что объединяет этот раздел"
                                        onCommit={(v) => commit((d) => { setMenuField(d, menuId, "description", v || undefined); })} />
                                </Field>
                            </div>

                            {menu.type === "root_menu" ? (
                                <>
                                    <div className="mn-card__head">Представление раздела</div>
                                    <Field label="view" help="root_menu открывает одно представление: list, tabs_list, tree, dashboard или dashboard_tree.">
                                        <RefPicker value={menu.view} options={vOptions} glyph="▤" placeholder="Выберите представление"
                                            title="Представление root_menu" invalid={!!menu.view && (!rootTarget.found || !rootTarget.allowed)}
                                            onChange={(v) => commit((d) => { setMenuField(d, menuId, "view", v || undefined); })} />
                                    </Field>
                                    {menu.view && rootTarget.found && (
                                        <div className={cx("mn-target", !rootTarget.allowed && "mn-target--bad")}>
                                            <span style={{ color: `var(${rootTarget.hue})` }}>{rootTarget.glyph}</span>
                                            <b>{rootTarget.label}</b><code>{rootTarget.typeLabel}</code>
                                            {rootTarget.entity && <em>{rootTarget.entity}</em>}
                                            {!rootTarget.allowed && <span className="mn-target__warn">недопустимый тип для меню</span>}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <>
                                    <div className="mn-card__head">Поведение группы</div>
                                    <Field label="Пункт по умолчанию (default)" help="Открывается при переходе на маршрут корня. Пусто — первый по приоритету.">
                                        <div className="mn-routefield">
                                            <RefPicker value={menu.defaultItem} glyph="⌂" placeholder="Первый по приоритету"
                                                title="Пункт по умолчанию"
                                                invalid={!!menu.defaultItem && !menu.items.some((i) => i.id === menu.defaultItem)}
                                                options={menu.items.map((i) => ({
                                                    value: i.id, label: i.label || i.id,
                                                    hint: `${i.route} · ${i.view || "view не выбран"}`,
                                                    group: "Пункты раздела", badge: i.priority !== undefined ? `↑${i.priority}` : "menu",
                                                }))}
                                                onChange={(v) => commit((d) => { setDefaultItem(d, menuId, v || undefined); })} />
                                            {defIdx !== null && (
                                                <button className="mn-btn mn-btn--xs" title="Открыть в предпросмотре"
                                                    onClick={() => { setSelection({ kind: "item", index: defIdx }); setTab("preview"); }}>↗</button>
                                            )}
                                        </div>
                                    </Field>
                                    {defIdx !== null && (
                                        <div className="mn-target">
                                            <span style={{ color: "var(--ent-violet)" }}>⌂</span>
                                            <b>{menu.items[defIdx]?.label || menu.items[defIdx]?.id}</b>
                                            <code>{menu.items[defIdx]?.route}</code>
                                            <em>{menu.defaultItem ? "задан явно в default" : "первый по приоритету"}</em>
                                        </div>
                                    )}
                                    <div className="mn-quick">
                                        <button className="mn-btn" onClick={() => { setTab("items"); addAndFocus(); }}>＋ Добавить пункт</button>
                                        <button className="mn-btn" onClick={seed}>⚡ Из представлений домена</button>
                                        <button className="mn-btn" onClick={() => {
                                            let n = 0; commit((d) => { n = rebaseItemRoutes(d, menuId); });
                                            toast[n ? "success" : "error"](n ? `Приведено маршрутов: ${n}` : "Все маршруты уже корректны");
                                        }}>⌁ Привести маршруты к {menu.route || "/…"}</button>
                                    </div>
                                </>
                            )}

                            {usages.length > 0 && (
                                <>
                                    <div className="mn-card__head">Ссылки на раздел</div>
                                    {usages.map((u, i) => <div key={i} className="mn-usage"><code>{u.path}</code></div>)}
                                </>
                            )}
                        </div>
                    )}

                    {tab === "items" && (
                        <div className="mn-card">
                            <div className="mn-itemsbar">
                                <input className="mn-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск пункта: название, ID, маршрут, view…" />
                                <div className="mn-itemsbar__spacer" />
                                <button className="mn-btn mn-btn--xs" onClick={() => commit((d) => { sortItems(d, menuId, "label"); })}>↕ А–Я</button>
                                <button className="mn-btn mn-btn--xs" onClick={() => commit((d) => { sortItems(d, menuId, "priority"); })}>↕ По приоритету</button>
                                <button className="mn-btn" onClick={seed}>⚡ Из представлений</button>
                                <button className="mn-btn mn-btn--primary" onClick={() => addAndFocus()}>＋ Пункт</button>
                            </div>

                            {menu.items.length === 0 && <EmptyState icon="☰" title="Пунктов нет" hint="Добавьте пункт вручную или нажмите «Из представлений» — соберутся все списки, деревья и дашборды домена." />}
                            {menu.items.length > 0 && shown.length === 0 && <div className="mn-hint">Ничего не найдено</div>}

                            <div className="mn-items">
                                {shown.map((it) => {
                                    const t = resolveView(schema, modelIndex, it.view);
                                    const ic = resolveIcon(schema, it.icon);
                                    const rowIssues = validation.byItem.get(it.index) ?? [];
                                    const configIssues = rowIssues.filter((x) => issueTab(x) !== "routes");
                                    const routeRow = routeAudit.rows.find((r) => r.itemId === it.id);
                                    const routeBad = routeRow && (routeRow.severity === "error" || routeRow.severity === "warning");
                                    const badgeCount = configIssues.length + (routeBad ? 1 : 0);
                                    const errs = configIssues.filter((x) => x.severity === "error").length + (routeRow?.severity === "error" ? 1 : 0);
                                    const open = openIdx === it.index;
                                    const isDefault = defIdx === it.index;
                                    return (
                                        <div key={`${it.id}:${it.index}`} ref={register(`it:${it.index}`)} className="mn-item">
                                            <div className={cx("mn-row", open && "mn-row--open",
                                                selection.kind === "item" && selection.index === it.index && "mn-row--sel",
                                                drag === it.index && "mn-row--drag", dropAt === it.index && "mn-row--drop")}
                                                data-problem={badgeCount ? (errs ? "error" : "warning") : undefined}
                                                onClick={() => { setSelection({ kind: "item", index: it.index }); setOpenIdx(open ? null : it.index); }}
                                                onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setDropAt(it.index); } }}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    if (drag !== null && drag !== it.index) { const f = drag; commit((d) => { moveItem(d, menuId, f, it.index); }); toast.success("Пункт перемещён"); }
                                                    setDrag(null); setDropAt(null);
                                                }}>
                                                <span className="mn-ord">{it.index + 1}</span>
                                                <span className="mn-row__icon" style={{ color: `var(${t.found ? t.hue : "--text-500"})` }}>
                                                    {ic.valid && ic.iconName ? <RuiIcon name={ic.iconName} size={18} /> : <Icon name={(t.found ? t.icon : "listView") as never} />}
                                                </span>
                                                <span className="mn-row__main">
                                                    <span className="mn-row__top">
                                                        <b>{it.label || it.id || "без названия"}</b>
                                                        <code className="mn-row__id">{it.id}</code>
                                                        {isDefault && <span className="mn-defpill" title="Открывается при переходе на маршрут корня">⌂ default</span>}
                                                        {it.priority !== undefined && <span className="mn-prio">↑{it.priority}</span>}
                                                        {routeRow && routeRow.verdict !== "ok" && routeRow.verdict !== "new" && (
                                                            <button className="mn-routepill" data-v={routeRow.verdict}
                                                                title={routeRow.message}
                                                                onClick={(e) => { e.stopPropagation(); setTab("routes"); }}>
                                                                {routeRow.verdict === "foreign" ? "✕ чужой путь" : routeRow.verdict === "moved" ? "⇄ изменён" : routeRow.verdict === "reassigned" ? "⇉ занят" : routeRow.verdict === "invalid" ? "! формат" : "? не проверено"}
                                                            </button>
                                                        )}
                                                    </span>
                                                    <span className="mn-row__meta">
                                                        <code className="mn-row__route">{it.route || "route не задан"}</code>
                                                        {t.found
                                                            ? <span className="mn-viewchip" style={{ ["--t" as never]: `var(${t.hue})` }}>{t.glyph} {t.label}{!t.allowed && " ✕"}</span>
                                                            : <span className="mn-viewchip mn-viewchip--bad">{it.view || "view не выбран"}</span>}
                                                    </span>
                                                </span>
                                                {badgeCount > 0 && (
                                                    <span className={cx("mn-row__issue", errs ? "mn-row__issue--err" : "mn-row__issue--warn")}
                                                        title={[...configIssues.map((x) => x.message), ...(routeBad ? [routeRow!.message] : [])].join("\n")}>
                                                        <Icon name="alert" />{badgeCount}
                                                    </span>
                                                )}
                                                <div className="mn-row__actions" onClick={(e) => e.stopPropagation()}>
                                                    <IconButton icon="home" size="sm" intent="violet" active={isDefault}
                                                        label={isDefault ? "Пункт по умолчанию" : "Сделать пунктом по умолчанию"}
                                                        onClick={() => commit((d) => { setDefaultItem(d, menuId, isDefault ? undefined : it.id); })} />
                                                    <IconButton icon={open ? "collapse" : "settings"} size="sm" intent="accent" active={open}
                                                        label={open ? "Свернуть" : "ID, маршрут, название, иконка, view"}
                                                        onClick={() => { setSelection({ kind: "item", index: it.index }); setOpenIdx(open ? null : it.index); }} />
                                                    <IconButton icon="copy" size="sm" intent="success" label="Дублировать пункт"
                                                        onClick={() => { let n = -1; commit((d) => { n = duplicateItem(d, menuId, it.index); }); if (n >= 0) { setOpenIdx(n); scrollTo(`it:${n}`); } }} />
                                                    <IconButton icon="trash" size="sm" intent="danger" label="Удалить пункт"
                                                        onClick={() => setPendingDelete({ index: it.index, label: it.label || it.id })} />
                                                    <span onDragStart={() => setDrag(it.index)} onDragEnd={() => { setDrag(null); setDropAt(null); }}>
                                                        <IconGrip handleProps={{ draggable: true } as Record<string, unknown>} />
                                                    </span>
                                                </div>
                                            </div>

                                            {open && (
                                                <div className="mn-panel">
                                                    {configIssues.length > 0 && (
                                                        <div className="mn-issues">
                                                            {configIssues.map((x, k) => (
                                                                <div key={k} className={cx("mn-issue", `mn-issue--${x.severity}`)}>
                                                                    <span>{x.severity === "error" ? "✕" : "⚠"}</span><span>{x.message}</span>
                                                                    {x.fix === "priority" && (
                                                                        <button className="mn-btn mn-btn--xs" onClick={() => commit((d) => { setItemField(d, menuId, it.index, "priority", 1000); })}>→ 1000</button>
                                                                    )}
                                                                    {x.fix === "item-type" && (
                                                                        <button className="mn-btn mn-btn--xs" onClick={() => commit((d) => { setItemField(d, menuId, it.index, "type", "menu"); })}>→ menu</button>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {routeBad && (
                                                        <div className={cx("mn-issue", `mn-issue--${routeRow!.severity === "error" ? "error" : "warning"}`)}>
                                                            <span>{routeRow!.severity === "error" ? "✕" : "⚠"}</span>
                                                            <span>{routeRow!.message}</span>
                                                            <button className="mn-btn mn-btn--xs" onClick={() => setTab("routes")}>Маршруты</button>
                                                        </div>
                                                    )}
                                                    <div className="mn-grid">
                                                        <Field label="ID пункта">
                                                            <InlineText mono value={it.id}
                                                                validate={(v) => !v ? "ID обязателен" : menu.items.some((x) => x.index !== it.index && x.id === v) ? "Такой ID уже есть" : v === menu.id ? "Совпадает с ID раздела" : null}
                                                                onCommit={(v) => {
                                                                    if (v === it.id) return;
                                                                    commit((d) => {
                                                                        const wasDefault = menu.defaultItem === it.id;
                                                                        setItemField(d, menuId, it.index, "id", v);
                                                                        if (wasDefault) setDefaultItem(d, menuId, v);
                                                                    });
                                                                }} />
                                                        </Field>
                                                        <Field label="Название (label)">
                                                            <InlineText value={it.label} placeholder="Аудиты"
                                                                onCommit={(v) => commit((d) => { setItemField(d, menuId, it.index, "label", v || undefined); })} />
                                                        </Field>
                                                        <Field label="Маршрут (route)" help={`Должен начинаться с ${menu.route || "/…"}. Уникальность в системе — вкладка «Маршруты».`}>
                                                            <div className="mn-routefield">
                                                                <InlineText mono value={it.route} placeholder={joinRoute(menu.route, it.label || it.id)}
                                                                    onCommit={(v) => commit((d) => { setItemField(d, menuId, it.index, "route", v || undefined); })} />
                                                                <button className="mn-btn mn-btn--xs" title="Собрать из маршрута раздела и названия"
                                                                    onClick={() => commit((d) => { setItemField(d, menuId, it.index, "route", joinRoute(menu.route, it.label || it.id)); })}>⚡</button>
                                                            </div>
                                                        </Field>
                                                        <Field label="Приоритет">
                                                            <input type="number" className="mn-input mn-input--num" min={1000} step={10}
                                                                defaultValue={it.priority ?? ""} placeholder="1000"
                                                                onKeyDown={(e) => e.stopPropagation()}
                                                                onBlur={(e) => commit((d) => { setItemField(d, menuId, it.index, "priority", e.target.value === "" ? undefined : Number(e.target.value)); })} />
                                                        </Field>
                                                        <Field label="Представление (view)" help="list, tabs_list, tree, dashboard, dashboard_tree">
                                                            <RefPicker value={it.view} options={vOptions} glyph="▤" placeholder="Выберите представление"
                                                                title={`Представление пункта ${it.id}`} invalid={!!it.view && (!t.found || !t.allowed)}
                                                                onChange={(v) => commit((d) => { setItemField(d, menuId, it.index, "view", v || undefined); })} />
                                                        </Field>
                                                        <Field label="Иконка пункта" help="Необязательна. Без неё используется иконка типа представления.">
                                                            <MenuIconPicker value={it.icon} onChange={(v) => commit((d) => { setItemField(d, menuId, it.index, "icon", v || undefined); })} />
                                                        </Field>
                                                        <Field label="Описание">
                                                            <InlineText value={it.description} placeholder="Подсказка при наведении"
                                                                onCommit={(v) => commit((d) => { setItemField(d, menuId, it.index, "description", v || undefined); })} />
                                                        </Field>
                                                    </div>
                                                    {t.found && (
                                                        <div className={cx("mn-target", !t.allowed && "mn-target--bad")}>
                                                            <span style={{ color: `var(${t.hue})` }}>{t.glyph}</span>
                                                            <b>{t.label}</b><code>{t.typeLabel}</code>
                                                            {t.entity && <em>{t.entity}</em>}
                                                            {t.external && <em>домен {t.domain}</em>}
                                                            {!t.allowed && <span className="mn-target__warn">недопустимый тип для меню</span>}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {tab === "preview" && (
                        <div className="mn-previewwrap">
                            <MenuPreview
                                menuId={menuId}
                                selection={selection}
                                onSelect={(sel) => { setSelection(sel); if (sel.kind === "item") setOpenIdx(sel.index); }}
                                onOpenMenu={(id) => select(`menu:${id}`)}
                                width={prefs.width} theme={prefs.theme} dense={prefs.dense}
                                showIcons={prefs.icons} showRoutes={prefs.routes} showPriority={prefs.priority} scope={prefs.scope}
                            />
                        </div>
                    )}
                </div>
            )}

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить пункт «${pendingDelete?.label ?? ""}»?`}
                confirmLabel="Удалить пункт"
                description={<div className="ent">
                    <p style={{ marginTop: 8 }}>Пункт исчезнет из навигации домена. Представление и данные не затрагиваются.</p>
                    {pendingDelete && defIdx === pendingDelete.index && (
                        <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                            Это пункт по умолчанию — поле <code>default</code> будет переведено на первый оставшийся пункт.
                        </div>
                    )}
                    <p className="ent-hint" style={{ marginTop: 10 }}>Отменить — ↶ (Ctrl+Z).</p>
                </div>}
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    commit((d) => { removeItem(d, menuId, pendingDelete.index); });
                    setOpenIdx(null); setSelection({ kind: "root" }); setPendingDelete(null);
                    toast.success("Пункт удалён", "Отмена — Ctrl+Z");
                }} />
        </>
    );
};
/**
 * Комплексный генератор «Комплект UI сущности».
 *
 * Одним шагом собирает полноценный интерфейс сущности по образцу реальных
 * доменов (docs/audit.sgrc.rvision.ru.ro):
 *   - действия: создание/редактирование/просмотр (panel и page)/удаление/массовое;
 *   - форма сущности: виджеты атрибутов, связей (table/multi_select), действий;
 *   - группы: block (общие сведения), form (создание/редактирование), tab (связи);
 *   - карточки: panel (menu + tabs), modal (form), page (полноэкранная);
 *   - список: колонки, sortingBy (из sorting сущности), filter, paging, refresh,
 *     selection, row_click → открытие карточки, actionPanel;
 *   - подключение виджетов действий в панели формы/списка/карточки.
 *
 * Архитектура: draft → planUiKit → uiKitToYaml / applyUiKit (как генератор дерева).
 * Существующие элементы переиспользуются, дубликаты не создаются.
 */
import { Document } from "yaml";
import type { YamlDocument } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import { entityInfo, fqidOf, shortRef, cardTitle } from "./action-model";
import { entityFormAttrs, pickFormAttrs, findEntityView, findListView } from "./action-kit";
import { normalizeModelIndex, safeSchema } from "../../resolver/model-index-safe";
import { slugify } from "../menus/menu-model";

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function uid(base: string, used: Set<string>, max = 63): string {
    const clean = base.replace(/[^A-Za-z0-9_.]/g, "_").slice(0, max) || "item";
    if (!used.has(clean)) { used.add(clean); return clean; }
    for (let i = 2; i < 999; i++) {
        const s = String(i);
        const candidate = clean.slice(0, max - s.length) + s;
        if (!used.has(candidate)) { used.add(candidate); return candidate; }
    }
    const fallback = `${clean.slice(0, max - 5)}_${Date.now().toString(36).slice(-4)}`;
    used.add(fallback);
    return fallback;
}

export interface LinkageTabDraft {
    linkage: string;
    side: 1 | 2;
    label: string;
    control: "table" | "multi_select";
    enabled: boolean;
    otherEntity: string;
}

export interface EntityKitDraft {
    entity: string;
    prefix: string;
    // действия
    create: boolean;
    edit: boolean;
    open: boolean;
    openPage: boolean;
    remove: boolean;
    bulkRemove: boolean;
    // карточки
    createCards: boolean;
    createPanel: boolean;
    createModal: boolean;
    createPage: boolean;
    cardMenu: boolean;
    panelTabs: boolean;
    // атрибуты
    formAttrs: string[];
    viewAttrs: string[];
    // связи-вкладки
    linkageTabs: LinkageTabDraft[];
    // список
    createListView: boolean;
    listViewId: string;
    listColumns: string[];
    listFilters: string[];
    listSorting: boolean;
    listPaging: boolean;
    pagingSizes: number[];
    pagingDefault: number;
    listRefresh: boolean;
    listSelection: boolean;
    rowClick: boolean;
    // подключение
    createWidgets: boolean;
    wireEntity: boolean;
    wireList: boolean;
    wireCard: boolean;
    // представления
    entityViewId: string;
    createEntityView: boolean;
}

export interface UiKitAction {
    key: string; id: string; type: string; name: string;
    extra: Record<string, unknown>; exists: boolean;
    role: "create" | "edit" | "open" | "openPage" | "remove" | "bulkRemove";
}
export interface UiKitAttrWidget { id: string; attribute: string; exists: boolean; }
export interface UiKitLinkageWidget {
    id: string; linkage: string; side: 1 | 2; label: string;
    control: "table" | "multi_select"; exists: boolean; tabId: string | null;
}
export interface UiKitActionWidget { id: string; actionId: string; label: string; exists: boolean; }
export interface UiKitGroup {
    id: string; type: "block" | "tab" | "form"; label: string;
    components: Array<{ widget?: string; block?: string }>;
    layout?: Record<string, unknown>; exists: boolean; purpose: string;
}
export interface UiKitCard {
    id: string; type: "panel" | "modal" | "page"; label: string; exists: boolean;
    tabs: string[]; menu: string[]; form: string | null; components: string[];
    // page: block-группа (не tabs!), обязательный actionPanel и menuItem из menus[].
    block: string | null; menuItem: string | null; actionPanel: string[];
}
/** Меню для page.menuItem: переиспользуем существующий пункт либо создаём раздел. */
export interface UiKitMenu {
    menuItemId: string;            // id пункта меню → page.menuItem
    createRoot: boolean;           // создавать новый root_group
    rootId: string;
    route: string;
    label: string;
    placement: "top" | "settings";
    priority: number;
    itemId: string;
    itemRoute: string;
    itemLabel: string;
    listViewId: string;            // view пункта меню (список сущности)
    addToRootId: string | null;    // добавить пункт в существующий раздел
}
export interface UiKitWire { key: string; target: string; targetLabel: string; widgetId: string; exists: boolean; }
export interface UiKitList {
    id: string; exists: boolean; create: boolean;
    columns: string[]; sortingBy: boolean; filters: string[];
    paging: boolean; pagingSizes: number[]; pagingDefault: number;
    refresh: boolean; selection: boolean; rowClickAction: string | null;
}
export interface UiKitPlan {
    actions: UiKitAction[];
    attrWidgets: UiKitAttrWidget[];
    linkageWidgets: UiKitLinkageWidget[];
    actionWidgets: UiKitActionWidget[];
    groups: UiKitGroup[];
    cards: UiKitCard[];
    wires: UiKitWire[];
    entityView: { id: string; exists: boolean; create: boolean };
    list: UiKitList | null;
    menu: UiKitMenu | null;
    issues: Array<{ severity: "error" | "warning" | "info"; message: string }>;
    counts: { actions: number; widgets: number; groups: number; cards: number; wires: number };
}

const NAME_HINTS = ["name", "commonName", "title", "label", "displayName", "fullName", "shortName", "value", "code"];

/** Кандидаты связей сущности для вкладок (с стороной и целевой сущностью). */
export function entityLinkageCandidates(
    schema: DomainSchema, modelIndex: ModelIndexLike, entity: string,
): LinkageTabDraft[] {
    const s = safeSchema(schema);
    const idx = normalizeModelIndex(modelIndex);
    if (!entity) return [];
    const target = fqidOf(s, entity);
    const out: LinkageTabDraft[] = [];
    const seen = new Set<string>();
    for (const l of arr(s.linkages)) {
        const rawS1 = str(l?.side1), rawS2 = str(l?.side2);
        const s1 = fqidOf(s, rawS1);
        const s2 = fqidOf(s, rawS2);
        let side: 1 | 2 | null = null;
        let other = "";
        let otherRaw = "";
        if (s1 === target) { side = 2; other = s2; otherRaw = rawS2; }
        else if (s2 === target) { side = 1; other = s1; otherRaw = rawS1; }
        if (!side) continue;
        const key = `${str(l?.id)}:${side}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const otherName = entityInfo(s, idx, other).name || shortRef(otherRaw);
        out.push({
            linkage: str(l?.id), side, label: str(l?.name) || otherName,
            control: "table", enabled: true, otherEntity: shortRef(otherRaw),
        });
    }
    return out;
}

export function defaultUiKitDraft(
    schema: DomainSchema, modelIndex: ModelIndexLike, entity: string,
): EntityKitDraft {
    const s = safeSchema(schema);
    const idx = normalizeModelIndex(modelIndex);
    const ev = findEntityView(s, entity);
    const lv = findListView(s, entity);
    const attrs = entityFormAttrs(s, idx, entity);
    const picked = pickFormAttrs(attrs);
    const prefix = shortRef(entity).replace(/[^A-Za-z0-9_]/g, "");
    const camel = prefix.charAt(0).toLowerCase() + prefix.slice(1);
    const viewAttrs = attrs.filter((a) => !["Counter"].includes(a.dataType)).map((a) => a.id).slice(0, 12);
    const filterAttrs = attrs.filter((a) =>
        NAME_HINTS.includes(a.id) || ["String", "Timestamp", "Date", "Integer", "Float", "Bool"].includes(a.dataType) || a.required,
    ).map((a) => a.id).slice(0, 8);
    return {
        entity, prefix: camel || "entity",
        create: true, edit: true, open: true, openPage: false, remove: true, bulkRemove: true,
        createCards: true, createPanel: true, createModal: true, createPage: false,
        cardMenu: true, panelTabs: true,
        formAttrs: picked, viewAttrs,
        linkageTabs: entityLinkageCandidates(s, idx, entity),
        createListView: !lv, listViewId: str(lv?.id),
        listColumns: picked.slice(0, 6), listFilters: filterAttrs,
        listSorting: true, listPaging: true, pagingSizes: [10, 50, 100], pagingDefault: 10,
        listRefresh: false, listSelection: true, rowClick: true,
        createWidgets: true, wireEntity: true, wireList: true, wireCard: true,
        entityViewId: str(ev?.id), createEntityView: !ev,
    };
}

const panelRef = (item: unknown): string => {
    if (typeof item === "string") return item;
    const w = (item as any)?.widget ?? (item as any)?.block ?? (item as any)?.tab;
    return typeof w === "string" ? w : str(w?.id);
};

/** Сырой узел сущности (sorting/searching/projection) из схемы. */
function rawEntity(s: DomainSchema, entity: string): any {
    const target = fqidOf(s, entity);
    return arr(s.entities).find((e) => fqidOf(s, str(e?.id)) === target) ?? null;
}

export function planUiKit(
    schema: DomainSchema, modelIndex: ModelIndexLike, doc: YamlDocument, draft: EntityKitDraft,
): UiKitPlan {
    const s = safeSchema(schema);
    const idx = normalizeModelIndex(modelIndex);
    const issues: UiKitPlan["issues"] = [];
    const entity = draft.entity;
    const info = entity ? entityInfo(s, idx, fqidOf(s, entity)) : null;
    const entityRef = shortRef(entity);
    const label = info?.name || entityRef;
    const pascal = draft.prefix.charAt(0).toUpperCase() + draft.prefix.slice(1);

    if (!entity) issues.push({ severity: "error", message: "Выберите сущность" });
    else if (!info?.exists) issues.push({ severity: "error", message: `Сущность «${entity}» не найдена` });
    if (!draft.prefix.trim()) issues.push({ severity: "error", message: "Задайте префикс идентификаторов" });
    if (!draft.create && !draft.edit && !draft.open && !draft.openPage && !draft.remove && !draft.bulkRemove)
        issues.push({ severity: "error", message: "Выберите хотя бы одно действие" });

    const rawViews = arr(doc.get(["views"]));
    const ev = draft.entityViewId ? rawViews.find((v) => v?.id === draft.entityViewId) : null;
    const lv = draft.listViewId ? rawViews.find((v) => v?.id === draft.listViewId) : null;

    const usedActionIds = new Set(arr(doc.get(["actions"])).map((a) => str(a?.id)).filter(Boolean));
    const usedViewIds = new Set(rawViews.map((v) => str(v?.id)).filter(Boolean));
    const usedWidgetIds = new Set(arr(ev?.widgets).map((w: any) => str(w?.id)).filter(Boolean));
    const usedGroupIds = new Set(arr(ev?.groups).map((g: any) => str(g?.id)).filter(Boolean));
    const usedCardIds = new Set(arr(ev?.views).map((c: any) => str(c?.id)).filter(Boolean));

    // ---------- Действия ----------
    const actions: UiKitAction[] = [];
    const mk = (role: UiKitAction["role"], suffix: string, type: string, name: string, extra: Record<string, unknown>) => {
        const wanted = `${draft.prefix}_${suffix}`;
        const existing = arr(doc.get(["actions"])).find((a: any) =>
            a?.type === type && str(a?.entity) === entityRef && str(a?.id) === wanted);
        if (existing?.id) {
            actions.push({ key: role, id: existing.id, type, name: str(existing.name) || name, extra, exists: true, role });
            usedActionIds.add(existing.id);
            return;
        }
        const id = uid(wanted, usedActionIds);
        actions.push({ key: role, id, type, name, extra, exists: false, role });
    };

    // Карточки определяем до действий, чтобы действия ссылались на них.
    const existingPanel = arr(ev?.views).find((c: any) => c?.type === "panel");
    const existingModal = arr(ev?.views).find((c: any) => c?.type === "modal");
    const existingPage = arr(ev?.views).find((c: any) => c?.type === "page");

    const cards: UiKitCard[] = [];
    const groups: UiKitGroup[] = [];
    const attrWidgets: UiKitAttrWidget[] = [];
    const linkageWidgets: UiKitLinkageWidget[] = [];

    const needPanel = draft.open && draft.createPanel;
    // Действие open_page обязано ссылаться на page-карточку: если действие
    // запрошено, карточка нужна всегда (переиспользуем существующую или создаём),
    // иначе действие останется без view и будет невалидным.
    const needPage = draft.createPage || draft.openPage;
    const needModal = (draft.create || draft.edit) && draft.createModal;

    // ---------- Виджеты атрибутов ----------
    const attrNeed = new Set<string>([
        ...(needModal || (draft.create && !existingModal) ? draft.formAttrs : []),
        ...(needPanel || needPage ? draft.viewAttrs : []),
    ]);
    if (draft.createCards) {
        for (const a of attrNeed) {
            const existing = arr(ev?.widgets).find((w: any) => w?.type === "attribute" && w?.attribute === a);
            if (existing?.id) attrWidgets.push({ id: existing.id, attribute: a, exists: true });
            else attrWidgets.push({ id: uid(`editors_${a}`, usedWidgetIds), attribute: a, exists: false });
        }
    }
    const attrWidgetId = (a: string) => attrWidgets.find((w) => w.attribute === a)?.id ?? `editors_${a}`;

    // ---------- Виджеты связей + вкладки ----------
    const enabledTabs = draft.linkageTabs.filter((t) => t.enabled);
    if (draft.createCards && draft.panelTabs) {
        for (const t of enabledTabs) {
            const existing = arr(ev?.widgets).find((w: any) => w?.type === "linkage" && w?.linkage === t.linkage && w?.side === t.side);
            const wid = existing?.id ?? uid(`link_${t.linkage}`, usedWidgetIds);
            const tabId = uid(`tabs_${draft.prefix}_${t.linkage}`, usedGroupIds);
            linkageWidgets.push({
                id: wid, linkage: t.linkage, side: t.side, label: t.label,
                control: t.control, exists: !!existing?.id, tabId,
            });
            groups.push({
                id: tabId, type: "tab", label: t.label,
                components: [{ widget: wid }], exists: false, purpose: `Вкладка связи ${t.linkage}`,
            });
        }
    }

    // ---------- Группы: блоки и формы ----------
    // panel.tabs требует группы type: tab, page.block — type: block. Это разные
    // группы с одним содержимым (общие сведения), иначе ссылка невалидна.
    const infoTabId = uid(`tabs_info_${draft.prefix}`, usedGroupIds);
    const infoBlockId = uid(`blocks_info_${draft.prefix}`, usedGroupIds);
    const viewBlockComponents = draft.viewAttrs.slice(0, 8).map((a) => ({ widget: attrWidgetId(a) }));
    if (draft.createCards && viewBlockComponents.length) {
        if (needPanel) {
            groups.push({
                id: infoTabId, type: "tab", label: "Общие сведения",
                components: viewBlockComponents, exists: false, purpose: "Вкладка общих сведений (панель)",
            });
        }
        if (needPage) {
            groups.push({
                id: infoBlockId, type: "block", label: "Общие сведения",
                layout: { direction: "column", expandable: false },
                components: viewBlockComponents, exists: false, purpose: "Блок общих сведений (просмотр)",
            });
        }
    }
    let newFormId: string | null = null;
    let editFormId: string | null = null;
    if (draft.createCards && needModal) {
        if (draft.create) {
            newFormId = uid(`blocks_form_new_${draft.prefix}`, usedGroupIds);
            groups.push({
                id: newFormId, type: "form", label: `Создание: ${label}`,
                layout: { direction: "column" },
                components: draft.formAttrs.map((a) => ({ widget: attrWidgetId(a) })),
                exists: false, purpose: "Форма создания",
            });
        }
        if (draft.edit) {
            editFormId = uid(`blocks_form_edit_${draft.prefix}`, usedGroupIds);
            groups.push({
                id: editFormId, type: "form", label: `Редактирование: ${label}`,
                layout: { direction: "column" },
                components: draft.formAttrs.map((a) => ({ widget: attrWidgetId(a) })),
                exists: false, purpose: "Форма редактирования",
            });
        }
    }

    // ---------- Карточки ----------
    const tabRefs = linkageWidgets.map((w) => w.tabId).filter(Boolean) as string[];
    const cardBase = { tabs: [] as string[], menu: [] as string[], form: null as string | null, components: [] as string[], block: null as string | null, menuItem: null as string | null, actionPanel: [] as string[] };
    if (needPanel) {
        if (existingPanel?.id) {
            cards.push({ id: existingPanel.id, type: "panel", label: cardTitle(existingPanel), exists: true, ...cardBase });
        } else {
            const id = uid(`panels_info_${draft.prefix}`, usedCardIds);
            const tabs = [...(viewBlockComponents.length ? [infoTabId] : []), ...tabRefs];
            cards.push({ id, type: "panel", label: `\`{name}\``, exists: false, ...cardBase, tabs });
        }
    }
    if (needPage) {
        if (existingPage?.id) {
            cards.push({ id: existingPage.id, type: "page", label: cardTitle(existingPage), exists: true, ...cardBase });
        } else {
            const id = uid(`pages_info_${draft.prefix}`, usedCardIds);
            // page: block-группа (не tabs — block и tabs взаимоисключающие,
            // а tabs требуют группы type: tab). Вкладки связей остаются в panel.
            const block = viewBlockComponents.length ? infoBlockId : null;
            cards.push({ id, type: "page", label, exists: false, ...cardBase, block });
        }
    }
    if (needModal) {
        if (existingModal?.id) {
            cards.push({ id: existingModal.id, type: "modal", label: cardTitle(existingModal), exists: true, ...cardBase });
        } else {
            const id = uid(`forms_new_${draft.prefix}`, usedCardIds);
            cards.push({ id, type: "modal", label: `Добавление: ${label}`, exists: false, ...cardBase, form: newFormId ?? editFormId });
        }
    }

    const panelCard = cards.find((c) => c.type === "panel");
    const pageCard = cards.find((c) => c.type === "page");
    const modalCard = cards.find((c) => c.type === "modal");

    // ---------- Действия (после карточек) ----------
    if (draft.create) mk("create", "create", "open_modal", `Создать: ${label}`, { operation: "create", ...(modalCard ? { modal: modalCard.id } : {}) });
    if (draft.edit) mk("edit", "edit", "open_modal", `Изменить: ${label}`, { operation: "edit", ...(modalCard ? { modal: modalCard.id } : {}) });
    if (draft.open) mk("open", "open", "open_panel", `Открыть: ${label}`, panelCard ? { panel: panelCard.id } : {});
    // open_page: платформа требует view (ссылка на page) + operation, не «page».
    if (draft.openPage) mk("openPage", "open_page", "open_page", `Открыть карточку: ${label}`, pageCard ? { view: pageCard.id, operation: "view" } : { operation: "view" });
    if (draft.remove) mk("remove", "remove", "remove", `Удалить: ${label}`, {});
    if (draft.bulkRemove) mk("bulkRemove", "bulk_remove", "bulk", `Массовое удаление: ${label}`, { operation: "remove" });

    // menu карточки panel: edit + remove (page использует actionPanel, не menu)
    if (draft.cardMenu) {
        const menuActions = actions.filter((a) => a.role === "edit" || a.role === "remove").map((a) => a.id);
        for (const c of cards) {
            if (c.type === "panel" && !c.exists) c.menu = menuActions;
        }
    }

    // ---------- Виджеты действий ----------
    const actionWidgets: UiKitActionWidget[] = [];
    const wires: UiKitWire[] = [];
    if (draft.createWidgets) {
        const entityRoles: UiKitAction["role"][] = ["edit", "open", "openPage", "remove"];
        const listRoles: UiKitAction["role"][] = ["create", "bulkRemove"];
        const entityPanel = arr(ev?.actionPanel).map(panelRef);
        const listPanel = arr(lv?.actionPanel).map(panelRef);
        const cardPanel = arr(panelCard?.exists ? (ev?.views ?? []).find((c: any) => c?.id === panelCard.id)?.actionPanel : []).map(panelRef);

        for (const a of actions) {
            const targets: Array<"entity" | "list" | "card"> = [];
            if (draft.wireList && (lv || draft.createListView) && listRoles.includes(a.role)) targets.push("list");
            if (draft.wireEntity && (ev || draft.createEntityView) && entityRoles.includes(a.role)) targets.push("entity");
            if (draft.wireCard && panelCard && entityRoles.includes(a.role)) targets.push("card");
            for (const t of targets) {
                const existing = arr(ev?.widgets).find((w: any) => w?.type === "action" && (str(w?.action) === a.id || arr(w?.actions).some((x: any) => x?.action === a.id)));
                const wid = existing?.id ?? uid(`buttons_${a.id}`, usedWidgetIds);
                if (!actionWidgets.some((w) => w.id === wid)) {
                    actionWidgets.push({ id: wid, actionId: a.id, label: a.name.split(":")[0].trim(), exists: !!existing?.id });
                }
                const targetView = t === "list" ? lv : ev;
                const panel = t === "list" ? listPanel : t === "card" ? cardPanel : entityPanel;
                wires.push({
                    key: `${a.key}:${t}`,
                    target: `${t}:${t === "list" ? (lv?.id ?? "new") : (ev?.id ?? "new")}${t === "card" ? `:${panelCard?.id}` : ""}`,
                    targetLabel: t === "list" ? `Панель списка` : t === "card" ? `Панель карточки · ${panelCard?.label}` : `Панель формы`,
                    widgetId: wid,
                    exists: panel.includes(wid),
                });
            }
        }
    }

    // ---------- Список ----------
    let list: UiKitList | null = null;
    if (lv || draft.createListView) {
        const rowClickAction = draft.rowClick ? (actions.find((a) => a.role === "open")?.id ?? actions.find((a) => a.role === "openPage")?.id ?? null) : null;
        list = {
            id: lv?.id ?? uid(`lists_${draft.prefix}`, usedViewIds),
            exists: !!lv, create: !lv && draft.createListView,
            columns: draft.listColumns, sortingBy: draft.listSorting, filters: draft.listFilters,
            paging: draft.listPaging, pagingSizes: draft.pagingSizes, pagingDefault: draft.pagingDefault,
            refresh: draft.listRefresh, selection: draft.listSelection, rowClickAction,
        };
    }

    // ---------- page: actionPanel + menuItem (меню) ----------
    // page требует actionPanel и menuItem (ссылка на пункт меню списка сущности).
    let menu: UiKitMenu | null = null;
    if (pageCard && !pageCard.exists) {
        pageCard.actionPanel = [...new Set(wires.filter((w) => w.target.startsWith("entity:")).map((w) => w.widgetId))];
        const listViewId = list?.id ?? str(lv?.id);
        const menus = arr(doc.get(["menus"]));
        const usedMenuIds = new Set<string>();
        const usedRoutes = new Set<string>();
        for (const m of menus) {
            if (m?.id) usedMenuIds.add(str(m.id));
            if (m?.route) usedRoutes.add(str(m.route).toLowerCase());
            for (const it of arr(m?.items)) {
                if (it?.id) usedMenuIds.add(str(it.id));
                if (it?.route) usedRoutes.add(str(it.route).toLowerCase());
            }
        }
        // Переиспользуем существующий пункт меню, ведущий на список сущности.
        let found: { rootId: string; itemId: string } | null = null;
        if (listViewId) {
            for (const m of menus) {
                if (str(m?.type) === "root_menu" && str(m?.view).toLowerCase() === listViewId.toLowerCase() && m?.id) {
                    found = { rootId: str(m.id), itemId: str(m.id) }; break;
                }
                for (const it of arr(m?.items)) {
                    if (it?.id && str(it?.view).toLowerCase() === listViewId.toLowerCase()) {
                        found = { rootId: str(m?.id), itemId: str(it.id) }; break;
                    }
                }
                if (found) break;
            }
        }
        if (found) {
            pageCard.menuItem = found.itemId;
            menu = { menuItemId: found.itemId, createRoot: false, rootId: found.rootId, route: "", label: "", placement: "top", priority: 1000, itemId: found.itemId, itemRoute: "", itemLabel: "", listViewId, addToRootId: null };
        } else if (listViewId) {
            const rootId = uid(`menus_${draft.prefix}`, usedMenuIds);
            const baseRoute = `/${slugify(label || draft.prefix)}`;
            let route = baseRoute; let rn = 2;
            while (usedRoutes.has(route.toLowerCase())) route = `${baseRoute}-${rn++}`;
            usedRoutes.add(route.toLowerCase());
            const itemRouteBase = `${route}/${slugify(listViewId)}`;
            let itemRoute = itemRouteBase; let irn = 2;
            while (usedRoutes.has(itemRoute.toLowerCase())) itemRoute = `${itemRouteBase}-${irn++}`;
            const itemId = uid(`${rootId}_list`, usedMenuIds);
            const maxPriority = menus.reduce((mx: number, m: any) => Math.max(mx, Number(m?.priority) || 0), 1000);
            menu = { menuItemId: itemId, createRoot: true, rootId, route, label: label || draft.prefix, placement: "top", priority: maxPriority + 10, itemId, itemRoute, itemLabel: label || listViewId, listViewId, addToRootId: null };
            pageCard.menuItem = itemId;
        } else {
            issues.push({ severity: "warning", message: "Нет списка сущности для меню — page.menuItem не задан (карточка page будет невалидной)" });
        }
    }

    // ---------- Проверки ----------
    if (draft.open && !panelCard && !existingPanel) issues.push({ severity: "warning", message: "Нет карточки panel — действие «Открыть панель» будет невалидным" });
    if (draft.openPage && !pageCard && !existingPage) issues.push({ severity: "warning", message: "Нет карточки page — действие «Открыть карточку» будет невалидным" });
    if ((draft.create || draft.edit) && !modalCard && !existingModal) issues.push({ severity: "warning", message: "Нет карточки modal — действия создания/редактирования будут невалидными" });
    if (draft.create && draft.formAttrs.length === 0) issues.push({ severity: "warning", message: "Форма создания пуста — добавьте атрибуты" });
    const required = entityFormAttrs(s, idx, entity).filter((a) => a.required).map((a) => a.id);
    const missingReq = required.filter((r) => !draft.formAttrs.includes(r));
    if (draft.create && missingReq.length) issues.push({ severity: "error", message: `Обязательные атрибуты не в форме создания: ${missingReq.join(", ")}` });
    if (!draft.createWidgets) issues.push({ severity: "info", message: "Виджеты отключены: действия останутся недоступны пользователю" });

    const entityViewPlan = {
        id: ev?.id ?? (draft.createEntityView ? uid(`${pascal}Form`, usedViewIds) : ""),
        exists: !!ev, create: !ev && draft.createEntityView,
    };
    if (!ev && !draft.createEntityView && (draft.createCards || draft.createWidgets))
        issues.push({ severity: "warning", message: "У сущности нет формы (type: entity) — элементы некуда добавить" });

    const counts = {
        actions: actions.filter((a) => !a.exists).length,
        widgets: attrWidgets.filter((w) => !w.exists).length + linkageWidgets.filter((w) => !w.exists).length + actionWidgets.filter((w) => !w.exists).length,
        groups: groups.filter((g) => !g.exists).length,
        cards: cards.filter((c) => !c.exists).length,
        wires: wires.filter((w) => !w.exists).length,
    };

    return { actions, attrWidgets, linkageWidgets, actionWidgets, groups, cards, wires, entityView: entityViewPlan, list, menu, issues, counts };
}

// ============ Сборка объектов представлений ============

function buildLinkageControl(w: UiKitLinkageWidget, s: DomainSchema, modelIndex: ModelIndexLike): Record<string, unknown> {
    const idx = normalizeModelIndex(modelIndex);
    // Колонки целевой сущности связи: берём первые пригодные атрибуты.
    const cols = entityFormAttrs(s, idx, w.linkage ? otherEntityOf(s, w) : "").slice(0, 4).map((a) => ({ id: a.id, attribute: a.id }));
    const control: Record<string, unknown> = { type: w.control };
    if (cols.length) control.columns = cols;
    control.paging = { sizes: [5, 10, 20], defaultSize: 5 };
    return control;
}

function otherEntityOf(s: DomainSchema, w: UiKitLinkageWidget): string {
    const l = arr(s.linkages).find((x) => str(x?.id) === w.linkage);
    if (!l) return "";
    const other = w.side === 1 ? str(l?.side2) : str(l?.side1);
    return shortRef(other);
}

/** Собирает YAML-объект карточки (panel/modal/page) по правилам платформы. */
function cardToObject(c: UiKitCard): Record<string, unknown> {
    const base: Record<string, unknown> = { id: c.id, type: c.type, label: c.label };
    if (c.type === "modal") {
        if (c.form) base.form = c.form;
    } else if (c.type === "page") {
        // page: block (группа type: block) ИЛИ tabs (type: tab), не одновременно;
        // обязательны actionPanel и menuItem (ссылка на пункт меню).
        if (c.block) base.block = c.block;
        else if (c.tabs.length) base.tabs = c.tabs.map((t) => ({ tab: t }));
        if (c.actionPanel.length) base.actionPanel = c.actionPanel.map((w) => ({ widget: w }));
        if (c.menuItem) base.menuItem = c.menuItem;
    } else {
        if (c.menu.length) base.menu = c.menu.map((a) => ({ action: a }));
        if (c.tabs.length) base.tabs = c.tabs.map((t) => ({ tab: t }));
    }
    return base;
}

/** Собирает полный объект формы сущности (для превью и применения). */
export function buildEntityView(plan: UiKitPlan, draft: EntityKitDraft, schema: DomainSchema, modelIndex: ModelIndexLike): Record<string, unknown> {
    const s = safeSchema(schema);
    const widgets: any[] = [
        ...plan.attrWidgets.filter((w) => !w.exists).map((w) => ({ id: w.id, type: "attribute", attribute: w.attribute })),
        ...plan.linkageWidgets.filter((w) => !w.exists).map((w) => ({
            id: w.id, type: "linkage", linkage: w.linkage, side: w.side, label: w.label,
            control: buildLinkageControl(w, s, modelIndex),
        })),
        ...plan.actionWidgets.filter((w) => !w.exists).map((w) => ({ id: w.id, type: "action", action: w.actionId, label: w.label, control: { type: "regular_button" } })),
    ];
    const groups = plan.groups.filter((g) => !g.exists).map((g) => ({
        id: g.id, type: g.type, label: g.label, ...(g.layout ? { layout: g.layout } : {}), components: g.components,
    }));
    const views = plan.cards.filter((c) => !c.exists).map((c) => cardToObject(c));
    const actionPanel = plan.wires.filter((w) => !w.exists && w.target.startsWith("entity:")).map((w) => ({ widget: w.widgetId }));
    return {
        id: plan.entityView.id, type: "entity", entity: shortRef(draft.entity),
        ...(widgets.length ? { widgets } : {}),
        ...(groups.length ? { groups } : {}),
        ...(views.length ? { views } : {}),
        ...(actionPanel.length ? { actionPanel } : {}),
    };
}

/** Собирает полный объект списка. */
export function buildListView(plan: UiKitPlan, draft: EntityKitDraft, schema: DomainSchema): Record<string, unknown> | null {
    if (!plan.list || !plan.list.create) return null;
    const s = safeSchema(schema);
    const list = plan.list;
    const raw = rawEntity(s, draft.entity);
    const columns = list.columns.map((a) => ({ id: a, attribute: a }));
    const table: Record<string, unknown> = { columns: columns.length ? columns : [{ id: "label", attribute: "label" }] };

    if (list.sortingBy) {
        const sorting = arr(raw?.sorting);
        const byCol = new Map<string, string>();
        for (const sr of sorting) {
            const first = arr(sr?.by)[0];
            if (first?.attribute) byCol.set(str(first.attribute), str(sr?.id));
        }
        const cols = list.columns.filter((c) => byCol.has(c)).map((c) => ({ column: c, sorting: byCol.get(c) }));
        if (cols.length) {
            table.sortingBy = { columns: cols, default: { column: cols[0].column, direction: "asc" } };
        }
    }
    if (list.filters.length) {
        table.filter = { attributes: { type: "specific", use: list.filters.map((a) => ({ attribute: a })) } };
    }
    if (list.paging) table.paging = { sizes: list.pagingSizes, defaultSize: list.pagingDefault };
    if (list.refresh) table.refresh = { mode: "all", defaults: { enabled: true, unit: "minute", interval: 10 } };
    table.selection = list.selection;
    if (list.rowClickAction) table.actions = [{ type: "row_click", action: list.rowClickAction }];

    const actionPanel = plan.wires.filter((w) => !w.exists && w.target.startsWith("list:")).map((w) => ({ widget: w.widgetId }));
    return {
        id: list.id, type: "list", label: plan.list.id,
        source: { type: "operational", entity: shortRef(draft.entity) },
        ...(actionPanel.length ? { actionPanel } : {}),
        table,
    };
}

// ============ Применение ============
export function applyUiKit(
    doc: YamlDocument, draft: EntityKitDraft, plan: UiKitPlan, schema: DomainSchema, modelIndex: ModelIndexLike,
): { actions: number; widgets: number; groups: number; cards: number; wires: number; firstActionId: string | null } {
    const s = safeSchema(schema);
    let firstActionId: string | null = null;

    // 1. Форма сущности
    let entityViewId = plan.entityView.id;
    if (plan.entityView.create && entityViewId) {
        doc.appendToArray(["views"], { id: entityViewId, type: "entity", entity: shortRef(draft.entity), widgets: [], views: [] });
    }
    const findViewIdx = (id: string) => arr(doc.get(["views"])).findIndex((v: any) => v?.id === id);
    let evIdx = findViewIdx(entityViewId);

    // 2. Виджеты атрибутов / связей / действий
    let widgets = 0;
    if (evIdx >= 0) {
        for (const w of plan.attrWidgets) {
            if (w.exists) continue;
            doc.appendToArray(["views", evIdx, "widgets"], { id: w.id, type: "attribute", attribute: w.attribute });
            widgets++;
        }
        for (const w of plan.linkageWidgets) {
            if (w.exists) continue;
            doc.appendToArray(["views", evIdx, "widgets"], {
                id: w.id, type: "linkage", linkage: w.linkage, side: w.side, label: w.label,
                control: buildLinkageControl(w, s, modelIndex),
            });
            widgets++;
        }
        const seen = new Set<string>();
        for (const w of plan.actionWidgets) {
            if (w.exists || seen.has(w.id)) continue;
            seen.add(w.id);
            doc.appendToArray(["views", evIdx, "widgets"], { id: w.id, type: "action", action: w.actionId, label: w.label, control: { type: "regular_button" } });
            widgets++;
        }
    }

    // 3. Группы
    let groups = 0;
    if (evIdx >= 0) {
        for (const g of plan.groups) {
            if (g.exists) continue;
            doc.appendToArray(["views", evIdx, "groups"], {
                id: g.id, type: g.type, label: g.label, ...(g.layout ? { layout: g.layout } : {}), components: g.components,
            });
            groups++;
        }
    }

    // 4. Карточки
    let cards = 0;
    if (evIdx >= 0) {
        for (const c of plan.cards) {
            if (c.exists) continue;
            doc.appendToArray(["views", evIdx, "views"], cardToObject(c));
            cards++;
        }
    }

    // 5. Список
    if (plan.list?.create) {
        const lv = buildListView(plan, draft, schema);
        if (lv) doc.appendToArray(["views"], lv);
    }

    // 5b. Меню для page.menuItem (создаём раздел с пунктом на список сущности).
    if (plan.menu?.createRoot) {
        const m = plan.menu;
        const item = { id: m.itemId, route: m.itemRoute, label: m.itemLabel, type: "menu", view: m.listViewId };
        const root = { id: m.rootId, route: m.route, label: m.label, type: "root_group", placement: m.placement, priority: m.priority, items: [item], default: m.itemId };
        doc.appendToArray(["menus"], root);
    }

    // 6. Действия
    let actionCount = 0;
    for (const a of plan.actions) {
        if (a.exists) { if (!firstActionId) firstActionId = a.id; continue; }
        doc.appendToArray(["actions"], {
            id: a.id, type: a.type, name: a.name,
            ...(a.type === "open_list" || a.type === "open_view" || a.type === "open_tree" ? {} : { entity: shortRef(draft.entity) }),
            ...a.extra,
        });
        actionCount++;
        if (!firstActionId) firstActionId = a.id;
    }

    // 7. Подключение в actionPanel (форма / список / карточка)
    let wires = 0;
    const finalViews = arr(doc.get(["views"]));
    for (const w of plan.wires) {
        if (w.exists) continue;
        const [kind, rest] = w.target.split(":");
        if (kind === "card") {
            const [, viewId, cardId] = w.target.split(":");
            const idx = finalViews.findIndex((v: any) => v?.id === (viewId === "new" ? entityViewId : viewId));
            if (idx < 0) continue;
            const ci = arr(doc.get(["views", idx, "views"])).findIndex((c: any) => c?.id === cardId);
            if (ci < 0) continue;
            const panel = arr(doc.get(["views", idx, "views", ci, "actionPanel"])).map(panelRef);
            if (panel.includes(w.widgetId)) continue;
            doc.appendToArray(["views", idx, "views", ci, "actionPanel"], { widget: w.widgetId });
            wires++;
            continue;
        }
        const viewId = rest === "new" ? (kind === "list" ? plan.list?.id : entityViewId) : rest;
        const idx = finalViews.findIndex((v: any) => v?.id === viewId);
        if (idx < 0) continue;
        const panel = arr(doc.get(["views", idx, "actionPanel"])).map(panelRef);
        if (panel.includes(w.widgetId)) continue;
        doc.appendToArray(["views", idx, "actionPanel"], { widget: w.widgetId });
        wires++;
    }

    return { actions: actionCount, widgets, groups, cards, wires, firstActionId };
}

// ============ YAML превью ============
export function uiKitToYaml(plan: UiKitPlan, draft: EntityKitDraft, schema: DomainSchema, modelIndex: ModelIndexLike): string {
    const parts: string[] = [];
    const emit = (title: string, value: unknown) => {
        if (!value || (Array.isArray(value) && !value.length)) return;
        parts.push(`# ${title}`);
        parts.push(new Document(value as never).toString({ lineWidth: 0, indent: 2 }).replace(/\s+$/, ""));
        parts.push("");
    };
    if (plan.entityView.create || plan.groups.some((g) => !g.exists) || plan.cards.some((c) => !c.exists) || plan.attrWidgets.some((w) => !w.exists)) {
        emit(`форма сущности ${plan.entityView.id}`, buildEntityView(plan, draft, schema, modelIndex));
    }
    const lv = buildListView(plan, draft, schema);
    if (lv) emit(`список ${plan.list?.id}`, lv);
    if (plan.menu?.createRoot) {
        const m = plan.menu;
        emit(`меню ${m.rootId} (page.menuItem → ${m.menuItemId})`, [{
            id: m.rootId, route: m.route, label: m.label, type: "root_group", placement: m.placement, priority: m.priority,
            items: [{ id: m.itemId, route: m.itemRoute, label: m.itemLabel, type: "menu", view: m.listViewId }],
            default: m.itemId,
        }]);
    }
    emit("действия", plan.actions.filter((a) => !a.exists).map((a) => ({
        id: a.id, type: a.type, name: a.name, entity: shortRef(draft.entity), ...a.extra,
    })));
    const wireGroups = new Map<string, string[]>();
    for (const w of plan.wires.filter((x) => !x.exists)) {
        const list = wireGroups.get(w.targetLabel) ?? [];
        list.push(w.widgetId);
        wireGroups.set(w.targetLabel, list);
    }
    for (const [lbl, ids] of wireGroups) emit(`actionPanel → ${lbl}`, ids.map((id) => ({ widget: id })));
    return parts.join("\n").trim() || "# нет изменений — всё уже существует";
}
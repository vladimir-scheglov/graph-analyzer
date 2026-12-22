import type { YamlDocument } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import {
  cardTitle,
  fqidOf,
  normalizeActionType,
  shortRef,
  typeMeta,
} from "./action-model";

/** Где именно вызывается действие. */
export type PlacementKind =
  | "list-toolbar"
  | "list-row"
  | "list-context"
  | "list-cell"
  | "tree-toolbar"
  | "tree-row"
  | "tree-context"
  | "tree-cell"
  | "card-menu"
  | "card-footer"
  | "card-submit"
  | "card-toolbar"
  | "card-open"
  | "group"
  | "dashboard";

export const PLACEMENT_META: Record<
  PlacementKind,
  { label: string; glyph: string; hint: string }
> = {
  "list-toolbar": {
    label: "Панель действий списка",
    glyph: "▤",
    hint: "Кнопка над таблицей списка объектов",
  },
  "list-row": {
    label: "Клик по строке списка",
    glyph: "☰",
    hint: "Одиночный или двойной клик по строке",
  },
  "list-context": {
    label: "Контекстное меню строки",
    glyph: "⋮",
    hint: "Правый клик по строке списка",
  },
  "list-cell": {
    label: "Кнопка в ячейке списка",
    glyph: "▦",
    hint: "Действие при наведении на ячейку столбца",
  },
  "tree-toolbar": {
    label: "Панель действий дерева",
    glyph: "⌸",
    hint: "Кнопка над деревом объектов",
  },
  "tree-row": {
    label: "Клик по узлу дерева",
    glyph: "⌸",
    hint: "Одиночный или двойной клик по узлу",
  },
  "tree-context": {
    label: "Контекстное меню узла",
    glyph: "⋮",
    hint: "Правый клик по узлу дерева",
  },
  "tree-cell": {
    label: "Кнопка в ячейке дерева",
    glyph: "▦",
    hint: "Действие при наведении на ячейку",
  },
  "card-menu": {
    label: "Меню карточки",
    glyph: "≡",
    hint: "Меню компактного представления объекта",
  },
  "card-footer": {
    label: "Нижняя секция карточки",
    glyph: "⌴",
    hint: "Кнопки внизу панели или модального окна",
  },
  "card-submit": {
    label: "Кнопка сохранения формы",
    glyph: "✓",
    hint: "Вызывается при отправке формы",
  },
  "card-toolbar": {
    label: "Панель действий карточки",
    glyph: "▣",
    hint: "Панель полноэкранной карточки объекта",
  },
  "card-open": {
    label: "При открытии карточки",
    glyph: "◉",
    hint: "onView — автоматический вызов",
  },
  group: {
    label: "Виджет в группе",
    glyph: "⊞",
    hint: "Кнопка внутри блока, вкладки или формы",
  },
  dashboard: {
    label: "Плитка дашборда",
    glyph: "▩",
    hint: "Виджет-карточка на дашборде",
  },
};

/** Как пользователь попадает в само представление. */
export interface ViewEntry {
  kind:
    | "menu"
    | "action"
    | "row-click"
    | "tabs"
    | "tree-node"
    | "dashboard"
    | "link-widget";
  label: string;
  selectKey?: string;
  tab?: string;
}

export interface ActionPlacement {
  key: string;
  kind: PlacementKind;
  viewId: string;
  viewLabel: string;
  viewType: string;
  cardId?: string;
  cardLabel?: string;
  widgetId?: string;
  /** Уточнение: идентификатор столбца, группы, тип клика. */
  detail?: string;
  selectKey: string;
  tab: string;
  entries: ViewEntry[];
}

export interface PlacementIssue {
  severity: "warning" | "info";
  message: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
  fix?: "place-widget";
  /** Общее «не размещено» — дублирует баннер вкладки, в списке проблем не показывается. */
  generic?: boolean;
}

export interface PlacementIndex {
  placements: Map<string, ActionPlacement[]>;
  /** Виджеты действия, которые нигде не используются. */
  danglingWidgets: Map<
    string,
    Array<{ viewId: string; widgetId: string; actionIds: string[] }>
  >;
  entries: Map<string, ViewEntry[]>;
  actionIds: Set<string>;
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const low = (v: unknown): string => str(v).toLowerCase();

const refOf = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (v && typeof v === "object") return str((v as any).id);
  return "";
};

export function buildPlacementIndex(
  schema: DomainSchema,
  doc: YamlDocument,
): PlacementIndex {
  const domainId = schema.metadata.id.toLowerCase();
  const read = (section: string): any[] => {
    const v = doc.get([section]);
    if (Array.isArray(v)) return v;
    const fallback = (schema as any)[section];
    return Array.isArray(fallback) ? fallback : [];
  };
  const local = (ref: unknown): string => {
    const s = str(ref).trim();
    if (!s) return "";
    const prefix = `${domainId}/`;
    return s.toLowerCase().startsWith(prefix) ? s.slice(prefix.length) : s;
  };
  const actionKey = (ref: unknown) => local(ref).toLowerCase();

  const views = read("views");
  const actions = read("actions");
  const domainWidgets = read("widgets");
  const menus = read("menus");

  const actionIds = new Set(actions.map((a) => low(a?.id)).filter(Boolean));
  const actionType = new Map(
    actions.map((a) => [low(a?.id), normalizeActionType(str(a?.type))]),
  );

  const viewById = new Map<string, any>();
  for (const v of views) if (v?.id) viewById.set(low(v.id), v);

  // Цепочки наследования сущностей — для «клик по строке» и панелей родителя.
  const entityFqid = (ref: unknown) => fqidOf(schema, str(ref));
  const inheritsOf = new Map<string, string>();
  for (const e of schema.entities) {
    if (e.inherits)
      inheritsOf.set(fqidOf(schema, e.id), fqidOf(schema, e.inherits));
  }
  const chainOf = (fqid: string): string[] => {
    const out: string[] = [];
    const seen = new Set<string>();
    let cur = fqid;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      out.push(cur);
      cur = inheritsOf.get(cur) ?? "";
    }
    return out;
  };
  const entityViews = new Map<string, any>();
  for (const v of views) {
    if (v?.type !== "entity" || !v.entity) continue;
    const f = entityFqid(v.entity);
    if (!entityViews.has(f)) entityViews.set(f, v);
  }
  const entityViewFor = (fqid: string): any | null => {
    for (const f of chainOf(fqid)) {
      const hit = entityViews.get(f);
      if (hit) return hit;
    }
    return null;
  };

  const entries = new Map<string, ViewEntry[]>();
  const addEntry = (viewId: string, e: ViewEntry) => {
    const k = low(viewId);
    const list = entries.get(k) ?? [];
    if (list.some((x) => x.kind === e.kind && x.label === e.label)) return;
    entries.set(k, [...list, e]);
  };
  const entriesOf = (viewId: string): ViewEntry[] =>
    entries.get(low(viewId)) ?? [];

  // ---------- Меню домена: root_menu.view и root_group.items[].view ----------
  for (const m of menus) {
    if (!m?.id) continue;
    const menuLabel = str(m.label) || m.id;
    if (m.type === "root_menu" && m.view) {
      addEntry(local(m.view), {
        kind: "menu",
        label: menuLabel,
        selectKey: `menu:${m.id}`,
        tab: "menus",
      });
    }
    for (const item of arr(m.items)) {
      if (!item?.view) continue;
      addEntry(local(item.view), {
        kind: "menu",
        label: `${menuLabel} → ${str(item.label) || item.id || "—"}`,
        selectKey: `menu:${m.id}`,
        tab: "menus",
      });
    }
  }

  // ---------- Вкладки, деревья навигации, дерево объектов ----------
  for (const v of views) {
    if (!v?.id) continue;
    if (v.type === "tabs_list") {
      for (const t of arr(v.tabs)) {
        const ref = local(typeof t === "string" ? t : t?.view);
        if (ref)
          addEntry(ref, {
            kind: "tabs",
            label: str(v.label) || v.id,
            selectKey: `view:${v.id}`,
            tab: "views",
          });
      }
    }
    if (v.type === "dashboard_tree") {
      const walk = (nodes: any[]) => {
        for (const n of nodes) {
          const ref = local(n?.view);
          if (ref)
            addEntry(ref, {
              kind: "dashboard",
              label: str(n?.label) || str(v.label) || v.id,
              selectKey: `view:${v.id}`,
              tab: "views",
            });
          walk(arr(n?.children));
        }
      };
      walk(arr(v.tree));
    }
    if (v.type === "tree") {
      for (const sub of arr(v.views)) {
        const ref = local(sub?.view);
        if (ref)
          addEntry(ref, {
            kind: "tree-node",
            label: str(v.label) || v.id,
            selectKey: `view:${v.id}`,
            tab: "views",
          });
      }
    }
    if (v.type === "entity") {
      for (const w of arr(v.widgets)) {
        const ref = local(w?.control?.addLinksView);
        if (ref)
          addEntry(ref, {
            kind: "link-widget",
            label: `${str(v.label) || v.id} · ${w.id}`,
            selectKey: `view:${v.id}`,
            tab: "views",
          });
      }
    }
  }

  // ---------- Действия, открывающие представления и карточки ----------
  const cardEntries = new Map<string, ViewEntry[]>();
  const addCardEntry = (viewId: string, cardId: string, e: ViewEntry) => {
    const k = `${low(viewId)}.${low(cardId)}`;
    const list = cardEntries.get(k) ?? [];
    if (list.some((x) => x.kind === e.kind && x.label === e.label)) return;
    cardEntries.set(k, [...list, e]);
  };
  const cardEntriesOf = (viewId: string, cardId: string): ViewEntry[] =>
    cardEntries.get(`${low(viewId)}.${low(cardId)}`) ?? [];

  for (const a of actions) {
    if (!a?.id) continue;
    const t = actionType.get(low(a.id));
    const label = str(a.name) || a.id;
    if (t === "open_list" || t === "open_view" || t === "open_tree") {
      const ref = local(a.view);
      if (ref)
        addEntry(ref, {
          kind: "action",
          label,
          selectKey: `action:${a.id}`,
          tab: "actions",
        });
    }
    if (t === "open_panel" || t === "open_modal" || t === "open_page") {
      const ev = entityViewFor(entityFqid(a.entity));
      if (!ev) continue;
      const cardRef = local(a.panel ?? a.modal ?? a.pageView ?? a.view);
      const card = [...arr(ev.views), ...arr(ev.groups)].find(
        (c: any) =>
          low(c?.id) === low(cardRef) ||
          low(c?.id) === low(cardRef.split(".").slice(1).join(".")),
      );
      addEntry(ev.id, {
        kind: "action",
        label,
        selectKey: `action:${a.id}`,
        tab: "actions",
      });
      if (card?.id) {
        addCardEntry(ev.id, card.id, {
          kind: "action",
          label,
          selectKey: `action:${a.id}`,
          tab: "actions",
        });
      }
    }
  }

  // ---------- Клик по объекту в списке / дереве открывает форму ----------
  const attachObjectForm = (sourceEntity: unknown, fromView: any) => {
    if (!sourceEntity || !fromView?.id) return;
    const ev = entityViewFor(entityFqid(sourceEntity));
    if (!ev) return;
    const label = str(fromView.label) || fromView.id;
    addEntry(ev.id, {
      kind: "row-click",
      label,
      selectKey: `view:${fromView.id}`,
      tab: "views",
    });
    // Панели объекта открываются по клику — все, а не только первая.
    for (const c of [...arr(ev.views), ...arr(ev.groups)]) {
      if (c?.type !== "panel" || !c.id) continue;
      addCardEntry(ev.id, c.id, {
        kind: "row-click",
        label,
        selectKey: `view:${fromView.id}`,
        tab: "views",
      });
    }
    // Полноэкранная карточка с menuItem имеет собственный маршрут.
    for (const c of arr(ev.views)) {
      if (c?.type !== "page" || !c.id || !c.menuItem) continue;
      addCardEntry(ev.id, c.id, {
        kind: "menu",
        label: `Маршрут ${c.menuItem}`,
        selectKey: `view:${ev.id}`,
        tab: "views",
      });
    }
  };
  for (const v of views) {
    if (v?.type === "list") attachObjectForm(v.source?.entity, v);
    if (v?.type === "tabs_list") {
      for (const t of arr(v.tabs)) {
        const target = viewById.get(
          low(local(typeof t === "string" ? t : t?.view)),
        );
        if (target?.type === "list") attachObjectForm(target.source?.entity, v);
      }
    }
    if (v?.type === "tree") {
      const tree = read("trees").find(
        (t: any) => low(t?.id) === low(local(v.tree)),
      );
      const walk = (node: any) => {
        if (!node) return;
        attachObjectForm(node.entity, v);
        for (const c of arr(node.children)) walk(c);
      };
      walk(tree?.hierarchy);
      for (const sub of arr(v.views)) attachObjectForm(sub?.entity, v);
    }
  }

  // ---------- Сбор размещений ----------
  const placements = new Map<string, ActionPlacement[]>();
  const danglingWidgets = new Map<
    string,
    Array<{ viewId: string; widgetId: string; actionIds: string[] }>
  >();

  const push = (
    actionRef: unknown,
    p: Omit<ActionPlacement, "key" | "entries">,
  ) => {
    const k = actionKey(actionRef);
    if (!k) return;
    const list = placements.get(k) ?? [];
    const key = `${p.kind}|${p.viewId}|${p.cardId ?? ""}|${p.widgetId ?? ""}|${p.detail ?? ""}`;
    if (list.some((x) => x.key === key)) return;
    const merged = [
      ...entriesOf(p.viewId),
      ...(p.cardId ? cardEntriesOf(p.viewId, p.cardId) : []),
    ];
    placements.set(k, [...list, { ...p, key, entries: merged }]);
  };

  const viewMeta = (v: any) => ({
    viewId: String(v.id),
    viewLabel: str(v.label) || String(v.id),
    viewType: str(v.type),
    selectKey: `view:${v.id}`,
    tab: "views",
  });

  for (const v of views) {
    if (!v?.id) continue;
    const base = viewMeta(v);
    const isTree = v.type === "tree";

    // --- Панель действий: виджет → действия ---
    const widgetActions = new Map<string, string[]>();
    if (v.type === "entity") {
      for (const w of arr(v.widgets)) {
        if (w?.type !== "action" || !w.id) continue;
        const refs = w.action
          ? [w.action]
          : arr(w.actions).map((x: any) => x?.action);
        widgetActions.set(low(w.id), refs.filter(Boolean).map(String));
      }
    }
    const resolveWidgetActions = (
      ref: string,
    ): { ids: string[]; widgetId: string } | null => {
      const r = low(local(ref));
      if (!r) return null;
      if (widgetActions.has(r))
        return { ids: widgetActions.get(r)!, widgetId: r };
      const tail = r.includes(".") ? r.slice(r.indexOf(".") + 1) : r;
      if (widgetActions.has(tail))
        return { ids: widgetActions.get(tail)!, widgetId: tail };
      // Виджет родительской сущности.
      const ev = entityViewFor(entityFqid(v.source?.entity ?? v.entity ?? ""));
      for (const w of arr(ev?.widgets)) {
        if (w?.type !== "action" || low(w?.id) !== tail) continue;
        const refs = w.action
          ? [w.action]
          : arr(w.actions).map((x: any) => x?.action);
        return {
          ids: refs.filter(Boolean).map(String),
          widgetId: String(w.id),
        };
      }
      return null;
    };

    for (const item of arr(v.actionPanel)) {
      if (item && typeof item === "object" && "inherit" in item) continue;
      const ref = refOf((item as any)?.widget ?? item);
      const hit = resolveWidgetActions(ref);
      if (!hit) continue;
      for (const id of hit.ids) {
        push(id, {
          ...base,
          kind: isTree ? "tree-toolbar" : "list-toolbar",
          widgetId: hit.widgetId,
          detail: str((item as any)?.label) || undefined,
        });
      }
    }

    // --- Действия таблицы: клики, контекстное меню, ячейки ---
    const table = v.table;
    if (table) {
      for (const a of arr(table.actions)) {
        const t = str(a?.type);
        if (t === "row_context_menu") {
          for (const m of [...arr(a?.menu), ...arr(a?.items)]) {
            push(m?.action, {
              ...base,
              kind: isTree ? "tree-context" : "list-context",
              detail: str(m?.label) || undefined,
            });
          }
          continue;
        }
        const kind: PlacementKind = isTree ? "tree-row" : "list-row";
        push(a?.action, {
          ...base,
          kind,
          detail: t === "row_double_click" ? "двойной клик" : "одиночный клик",
        });
      }
      for (const col of arr(table.columns)) {
        for (const a of arr(col?.actions)) {
          push(a?.action, {
            ...base,
            kind: isTree ? "tree-cell" : "list-cell",
            detail: str(col?.id) || undefined,
          });
        }
      }
    }

    // --- Дашборд ---
    if (v.type === "dashboard") {
      for (const item of arr(v.widgets)) {
        const ref = refOf((item as any)?.widget ?? item);
        const dw = domainWidgets.find(
          (w: any) => low(w?.id) === low(local(ref)),
        );
        if (dw?.type === "card" && dw.action) {
          push(dw.action, {
            ...base,
            kind: "dashboard",
            widgetId: String(dw.id),
          });
        }
      }
    }

    if (v.type !== "entity") continue;

    // --- Карточки: меню, футер, кнопки, onView, панель действий ---
    const cards = [...arr(v.views), ...arr(v.groups)].filter((c: any) =>
      ["panel", "modal", "page"].includes(str(c?.type)),
    );
    for (const c of cards) {
      if (!c?.id) continue;
      const cardPatch = {
        ...base,
        cardId: String(c.id),
        cardLabel: cardTitle(c),
      };
      for (const m of arr(c.menu)) {
        if (m && typeof m === "object" && "inherit" in m) continue;
        push(m?.action, {
          ...cardPatch,
          kind: "card-menu",
          detail: str(m?.label) || undefined,
        });
      }
      const footer = c.footer;
      if (Array.isArray(footer)) {
        for (const f of footer) {
          push(f?.action, {
            ...cardPatch,
            kind: "card-footer",
            detail: str(f?.behavior) || undefined,
          });
        }
      } else if (footer && typeof footer === "object") {
        push((footer as any).action, { ...cardPatch, kind: "card-footer" });
        for (const f of arr((footer as any).actions)) {
          push(f?.action, { ...cardPatch, kind: "card-footer" });
        }
      }
      for (const b of arr(c.buttons)) {
        for (const a of arr(b?.actions)) {
          push(a?.action, {
            ...cardPatch,
            kind: "card-submit",
            detail: str(b?.label) || undefined,
          });
        }
      }
      for (const o of arr(c.onView))
        push(o?.action, { ...cardPatch, kind: "card-open" });
      for (const item of arr(c.actionPanel)) {
        if (item && typeof item === "object" && "inherit" in item) continue;
        const hit = resolveWidgetActions(refOf((item as any)?.widget ?? item));
        if (!hit) continue;
        for (const id of hit.ids) {
          push(id, {
            ...cardPatch,
            kind: "card-toolbar",
            widgetId: hit.widgetId,
          });
        }
      }
    }

    // --- Виджеты в компонентах групп: считаем размещением всегда ---
    const groups = arr(v.groups);
    const groupById = new Map<string, any>();
    for (const g of groups) if (g?.id) groupById.set(low(g.id), g);

    /** Куда попадает группа: список карточек (через tabs/form/block/pinnedView). */
    const groupCards = new Map<string, Set<string>>();
    const markGroup = (
      groupId: string,
      cardId: string,
      seen = new Set<string>(),
    ) => {
      const k = low(groupId);
      if (!k || seen.has(k)) return;
      seen.add(k);
      const set = groupCards.get(k) ?? new Set<string>();
      set.add(cardId);
      groupCards.set(k, set);
      for (const g of groups) {
        for (const comp of arr(g?.components)) {
          const blockRef = low(refOf(comp?.block ?? comp?.tab));
          if (blockRef === k && g?.id) markGroup(String(g.id), cardId, seen);
        }
      }
    };
    for (const c of cards) {
      if (!c?.id) continue;
      if (c.form) markGroup(str(c.form), String(c.id));
      if (c.block) markGroup(str(c.block), String(c.id));
      if (c.pinnedView?.block) markGroup(str(c.pinnedView.block), String(c.id));
      for (const t of arr(c.tabs)) {
        const ref = refOf(typeof t === "string" ? t : t?.tab);
        if (ref) markGroup(ref, String(c.id));
      }
    }

    for (const g of groups) {
      if (!g?.id) continue;
      const usedBy = [...(groupCards.get(low(g.id)) ?? [])];
      for (const comp of arr(g.components)) {
        if (comp && typeof comp === "object" && "inherit" in comp) continue;
        const ref = refOf(comp?.widget);
        if (!ref || ref.startsWith("external:")) continue;
        const hit = resolveWidgetActions(ref);
        if (!hit) continue;
        for (const id of hit.ids) {
          if (usedBy.length) {
            for (const cardId of usedBy) {
              const card = cards.find((c: any) => String(c.id) === cardId);
              push(id, {
                ...base,
                kind: "group",
                widgetId: hit.widgetId,
                cardId,
                cardLabel: card ? cardTitle(card) : cardId,
                detail: `${str(g.label) || g.id} (${str(g.type)})`,
              });
            }
          } else {
            // Группа не используется ни одной карточкой — размещение есть, но контекст не определён.
            push(id, {
              ...base,
              kind: "group",
              widgetId: hit.widgetId,
              detail: `${str(g.label) || g.id} (${str(g.type)}) · группа не подключена к карточке`,
            });
            const list = danglingWidgets.get(id) ?? [];
            if (
              !list.some(
                (x) => x.viewId === v.id && x.widgetId === hit.widgetId,
              )
            ) {
              danglingWidgets.set(id, [
                ...list,
                {
                  viewId: String(v.id),
                  widgetId: hit.widgetId,
                  actionIds: hit.ids,
                },
              ]);
            }
          }
        }
      }
    }
  }

  // Доменные виджеты-карточки, не размещённые ни на одном дашборде.
  for (const dw of domainWidgets) {
    if (dw?.type !== "card" || !dw.action) continue;
    const k = actionKey(dw.action);
    if (!(placements.get(k) ?? []).length) {
      const list = danglingWidgets.get(k) ?? [];
      danglingWidgets.set(k, [
        ...list,
        { viewId: "", widgetId: String(dw.id), actionIds: [String(dw.action)] },
      ]);
    }
  }

  return { placements, danglingWidgets, entries, actionIds };
}

// ============ API ============
export function actionPlacements(
  index: PlacementIndex,
  actionId: string,
): ActionPlacement[] {
  return index.placements.get(actionId.toLowerCase()) ?? [];
}

export function groupPlacements(list: ActionPlacement[]): Array<{
  viewId: string;
  viewLabel: string;
  viewType: string;
  items: ActionPlacement[];
}> {
  const map = new Map<
    string,
    {
      viewId: string;
      viewLabel: string;
      viewType: string;
      items: ActionPlacement[];
    }
  >();
  for (const p of list) {
    const g = map.get(p.viewId) ?? {
      viewId: p.viewId,
      viewLabel: p.viewLabel,
      viewType: p.viewType,
      items: [],
    };
    g.items.push(p);
    map.set(p.viewId, g);
  }
  return [...map.values()].sort((a, b) =>
    a.viewLabel.localeCompare(b.viewLabel, "ru"),
  );
}

/**
 * Диагностика размещения. Недоступность из меню НЕ является ошибкой:
 * действие может быть намеренно ограничено карточкой, ячейкой или строкой списка.
 */
export function diagnosePlacement(
  index: PlacementIndex,
  actionId: string,
): PlacementIssue[] {
  const out: PlacementIssue[] = [];
  const list = actionPlacements(index, actionId);

  if (!list.length) {
    const dangling = index.danglingWidgets.get(actionId.toLowerCase()) ?? [];
    if (dangling.length) {
      for (const d of dangling) {
        out.push({
          severity: "warning",
          message: d.viewId
            ? `Виджет «${d.widgetId}» находится в группе, которая не подключена ни к одной карточке`
            : `Виджет дашборда «${d.widgetId}» не размещён ни на одном дашборде`,
          hint: "Подключите группу к карточке (tabs / form / block) или добавьте виджет на дашборд — иначе кнопка не отобразится.",
          selectKey: d.viewId ? `view:${d.viewId}` : undefined,
          tab: "views",
          fix: "place-widget",
        });
      }
    } else {
      out.push({
        severity: "warning",
        message: "Действие не размещено ни в одном представлении",
        hint: "Создайте виджет действия и добавьте его в панель действий, группу, меню карточки или действие строки списка.",
        fix: "place-widget",
        generic: true,
      });
    }
    return out;
  }

  const withMenu = list.filter((p) => p.entries.some((e) => e.kind === "menu"));
  const kinds = new Set(list.map((p) => p.kind));
  const scope = [...kinds].map((k) => PLACEMENT_META[k].label.toLowerCase());

  out.push({
    severity: "info",
    message: `Действие вызывается из ${list.length} ${list.length === 1 ? "места" : "мест"}: ${scope.join(", ")}`,
  });

  if (!withMenu.length) {
    out.push({
      severity: "info",
      message: "Область видимости ограничена представлениями объекта",
      hint: "Ни одно из представлений, где вызывается действие, не связано с меню домена напрямую. Это нормально для действий в карточках, ячейках и строках списка — они открываются из других представлений.",
    });
  }
  return out;
}

export function placementSummary(schema: DomainSchema, index: PlacementIndex) {
  const orphans: string[] = [];
  let placed = 0;
  for (const a of schema.actions) {
    if (actionPlacements(index, a.id).length) placed++;
    else orphans.push(a.id);
  }
  return { total: schema.actions.length, placed, orphans };
}

export { shortRef, typeMeta };

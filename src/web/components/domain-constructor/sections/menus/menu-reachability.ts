import {
  arr,
  str,
  low,
  readMenus,
  MENU_VIEW_TYPES,
  viewMeta,
} from "./menu-model";

/* ═══════════════════════════════════════════════════════════
   Достижимость представлений.
   Отсутствие пункта меню НЕ означает недостижимость: view может
   открываться действием, вкладкой, узлом дерева, строкой списка,
   виджетом связи (control.addLinksView / control.view /
   entity_lists[].list) или карточкой другого представления.
   ═══════════════════════════════════════════════════════════ */

export type ReachKind =
  | "menu"
  | "action"
  | "tabs"
  | "dashboard"
  | "tree-node"
  | "row-click"
  | "card"
  | "link-widget"
  | "add-links"
  | "reference-picker"
  | "page-route"
  | "implicit"
  | "mixin";

export interface ReachEntry {
  kind: ReachKind;
  label: string;
  fromView: string | null;
  actionId: string | null;
  selectKey: string | null;
  tab: string | null;
}

export type ReachStatus = "menu" | "reachable" | "implicit" | "orphan";

export interface ViewReach {
  id: string;
  label: string;
  type: string;
  entity: string;
  glyph: string;
  hue: string;
  typeLabel: string;
  navigable: boolean;
  status: ReachStatus;
  depth: number;
  entries: ReachEntry[];
  viaActions: string[];
  path: string[];
}

export interface ReachabilityIndex {
  views: ViewReach[];
  byId: Map<string, ViewReach>;
  counts: Record<ReachStatus, number>;
  navigable: number;
  inMenu: number;
  reachable: number;
  coverage: number;
  orphans: ViewReach[];
  menuless: ViewReach[];
}

export const REACH_META: Record<
  ReachKind,
  { label: string; glyph: string; hue: string }
> = {
  menu: { label: "Пункт меню", glyph: "☰", hue: "--ent-violet" },
  action: { label: "Действие перехода", glyph: "▶", hue: "--ent-cyan" },
  tabs: { label: "Вкладка раздела", glyph: "▥", hue: "--ent-teal" },
  dashboard: { label: "Узел навигации", glyph: "◫", hue: "--ent-amber" },
  "tree-node": {
    label: "Узел дерева / каталог",
    glyph: "⌸",
    hue: "--ent-green",
  },
  "row-click": { label: "Действие строки", glyph: "▤", hue: "--ent-blue" },
  card: { label: "Карточка объекта", glyph: "▣", hue: "--ent-blue" },
  "link-widget": { label: "Виджет связи", glyph: "⇄", hue: "--ent-pink" },
  "add-links": { label: "Список выбора связи", glyph: "＋", hue: "--ent-teal" },
  "reference-picker": {
    label: "Выбор по ссылке",
    glyph: "◈",
    hue: "--ent-cyan",
  },
  "page-route": { label: "Маршрут страницы", glyph: "▢", hue: "--ent-teal" },
  implicit: { label: "Системный вход", glyph: "◈", hue: "--text-400" },
  mixin: { label: "Примесь домена", glyph: "⊕", hue: "--text-400" },
};

const localOf = (ref: unknown): string => {
  const s = str(ref).trim();
  if (!s) return "";
  return s.includes("/") ? s.slice(s.indexOf("/") + 1) : s;
};
const isExternal = (ref: unknown, current: string): boolean => {
  const s = str(ref).trim();
  return s.includes("/") && low(s.slice(0, s.indexOf("/"))) !== low(current);
};

const OPEN_FIELDS: Record<string, string[]> = {
  open_list: ["view"],
  open_tree: ["view"],
  open_view: ["view"],
  open_graph_view: ["view"],
  open_board_view: ["view"],
  open_panel: ["panel"],
  open_modal: ["modal"],
  open_page: ["pageView", "view"],
};

export function buildReachability(
  schema: any,
  modelIndex: any,
): ReachabilityIndex {
  const current = str(schema?.metadata?.id);
  const views = arr(schema?.views);
  const actions = arr(schema?.actions);
  const menus = readMenus(schema);

  const viewById = new Map<string, any>();
  for (const v of views) {
    const id = str(v?.id);
    if (id) viewById.set(low(id), v);
  }

  /** panel/modal/page объявлены внутри entity-view: карта «карточка → родитель». */
  const cardOwner = new Map<string, string>();
  for (const v of views) {
    const pid = str(v?.id);
    if (!pid) continue;
    for (const c of arr(v?.views)) {
      const cid = str(c?.id);
      if (cid) cardOwner.set(low(cid), pid);
    }
  }

  const entries = new Map<string, ReachEntry[]>();
  const edges = new Map<string, Set<string>>();
  const actionTargets = new Map<string, Set<string>>();

  const addEntry = (target: string, e: ReachEntry) => {
    const k = low(target);
    if (!k) return;
    const list = entries.get(k) ?? [];
    if (
      list.some(
        (x) =>
          x.kind === e.kind && x.label === e.label && x.fromView === e.fromView,
      )
    )
      return;
    entries.set(k, [...list, e]);
  };
  const addEdge = (from: string, to: string) => {
    const f = low(from),
      t = low(to);
    if (!f || !t || f === t) return;
    let set = edges.get(f);
    if (!set) {
      set = new Set();
      edges.set(f, set);
    }
    set.add(t);
  };

  /** Ссылка на view или на карточку внутри view → id представления. */
  const resolveViewRef = (ref: unknown): string | null => {
    if (!ref || isExternal(ref, current)) return null;
    const local = localOf(ref);
    if (!local) return null;
    if (viewById.has(low(local))) return local;
    return cardOwner.get(low(local)) ?? null;
  };

  const targetsOfAction = (a: any): string[] => {
    const fields = OPEN_FIELDS[str(a?.type)];
    if (!fields) return [];
    const out: string[] = [];
    for (const f of fields) {
      const t = resolveViewRef(a?.[f]);
      if (t) out.push(t);
    }
    return [...new Set(out)];
  };

  for (const a of actions) {
    const id = str(a?.id);
    const targets = targetsOfAction(a);
    if (id) actionTargets.set(low(id), new Set(targets.map(low)));
    for (const t of targets) {
      addEntry(t, {
        kind: "action",
        label: `${str(a?.name) || id} · ${str(a?.type)}`,
        fromView: null,
        actionId: id || null,
        selectKey: id ? `action:${id}` : null,
        tab: "actions",
      });
    }
  }

  /** Ссылки внутри control: addLinksView, view (Reference), вложенные колонки. */
  const wireControl = (
    ownerViewId: string,
    control: any,
    place: string,
    widgetLabel: string,
  ) => {
    if (!control || typeof control !== "object") return;

    const addLinks = resolveViewRef(control.addLinksView);
    if (addLinks) {
      addEdge(ownerViewId, addLinks);
      addEntry(addLinks, {
        kind: "add-links",
        label: `${widgetLabel} · выбор связи (${place})`,
        fromView: ownerViewId,
        actionId: null,
        selectKey: `view:${ownerViewId}`,
        tab: "views",
      });
    }

    const refView = resolveViewRef(control.view);
    if (refView) {
      addEdge(ownerViewId, refView);
      addEntry(refView, {
        kind: "reference-picker",
        label: `${widgetLabel} · выбор по ссылке (${place})`,
        fromView: ownerViewId,
        actionId: null,
        selectKey: `view:${ownerViewId}`,
        tab: "views",
      });
    }

    for (const col of arr(control.columns)) {
      wireControl(
        ownerViewId,
        col?.control,
        `${place} · колонка ${str(col?.id)}`,
        widgetLabel,
      );
    }
    for (const la of arr(control.attributes)) {
      wireControl(
        ownerViewId,
        la?.control,
        `${place} · атрибут связи`,
        widgetLabel,
      );
    }
  };

  const wireWidget = (ownerViewId: string, w: any, place: string) => {
    if (!w) return;
    const widgetLabel = str(w?.label) || str(w?.id) || "виджет";

    const refs: string[] = [];
    if (w?.action) refs.push(str(w.action));
    for (const a of arr(w?.actions)) if (a?.action) refs.push(str(a.action));
    if (w?.openView) refs.push(str(w.openView));
    for (const ref of refs) {
      if (isExternal(ref, current)) continue;
      const targets = actionTargets.get(low(localOf(ref)));
      if (!targets) continue;
      for (const t of targets) {
        addEdge(ownerViewId, t);
        addEntry(t, {
          kind: "action",
          label: `${widgetLabel} · ${place}`,
          fromView: ownerViewId,
          actionId: localOf(ref),
          selectKey: `view:${ownerViewId}`,
          tab: "views",
        });
      }
    }

    wireControl(ownerViewId, w?.control, place, widgetLabel);

    // linkage_list: entity_lists[].list
    for (const el of arr(w?.entity_lists)) {
      const t = resolveViewRef(el?.list);
      if (!t) continue;
      addEdge(ownerViewId, t);
      addEntry(t, {
        kind: "link-widget",
        label: `${widgetLabel} · список связанных (${place})`,
        fromView: ownerViewId,
        actionId: null,
        selectKey: `view:${ownerViewId}`,
        tab: "views",
      });
    }

    // верхний уровень (нормализованные записи индекса)
    for (const field of ["addLinksView", "openView"]) {
      const t = resolveViewRef(w?.[field]);
      if (!t || field === "openView") continue;
      addEdge(ownerViewId, t);
      addEntry(t, {
        kind: "add-links",
        label: `${widgetLabel} · выбор связи (${place})`,
        fromView: ownerViewId,
        actionId: null,
        selectKey: `view:${ownerViewId}`,
        tab: "views",
      });
    }
  };

  const widgetOf = (ownerViewId: string, ref: unknown) => {
    const local = low(localOf(ref));
    if (!local) return null;
    return (
      arr((viewById.get(low(ownerViewId)) as any)?.widgets).find(
        (x: any) => low(x?.id) === local,
      ) ?? null
    );
  };

  const walkGroup = (ownerViewId: string, g: any) => {
    for (const c of arr(g?.components)) {
      const ref = typeof c?.widget === "object" ? c?.widget?.id : c?.widget;
      const w = widgetOf(ownerViewId, ref);
      if (w) wireWidget(ownerViewId, w, `группа ${str(g?.id)}`);
    }
    for (const n of arr(g?.groups)) walkGroup(ownerViewId, n);
  };

  const wireActionList = (
    ownerViewId: string,
    list: any[],
    place: string,
    kind: ReachKind,
  ) => {
    for (const a of list) {
      const refs: string[] = [];
      if (a?.action) refs.push(str(a.action));
      for (const it of arr(a?.items)) if (it?.action) refs.push(str(it.action));
      for (const ref of refs) {
        const targets = actionTargets.get(low(localOf(ref)));
        if (!targets) continue;
        for (const t of targets) {
          addEdge(ownerViewId, t);
          addEntry(t, {
            kind,
            label: `${str(viewById.get(low(ownerViewId))?.label) || ownerViewId} · ${place}`,
            fromView: ownerViewId,
            actionId: localOf(ref),
            selectKey: `view:${ownerViewId}`,
            tab: "views",
          });
        }
      }
    }
  };

  for (const v of views) {
    const vid = str(v?.id);
    if (!vid) continue;
    const type = str(v?.type);
    const vLabel = str(v?.label) || vid;

    for (const w of arr(v?.widgets)) wireWidget(vid, w, "представление");
    for (const g of arr(v?.groups)) walkGroup(vid, g);

    for (const p of arr(v?.actionPanel)) {
      const w = widgetOf(vid, p?.widget);
      if (w) wireWidget(vid, w, "панель действий");
    }

    wireActionList(
      vid,
      arr(v?.table?.actions),
      str(v?.type) === "tree" ? "действие узла" : "действие строки",
      "row-click",
    );
    wireActionList(vid, arr(v?.menu), "меню карточки", "card");
    wireActionList(vid, arr(v?.footer), "нижняя секция", "card");
    wireActionList(vid, arr(v?.onView), "при открытии", "card");

    for (const t of arr(v?.tabs)) {
      const ref = typeof t === "string" ? t : t?.view;
      const target = resolveViewRef(ref);
      if (!target) continue;
      addEdge(vid, target);
      addEntry(target, {
        kind: "tabs",
        label: `${vLabel} · вкладка`,
        fromView: vid,
        actionId: null,
        selectKey: `view:${vid}`,
        tab: "views",
      });
    }

    const walkDash = (nodes: any[]) => {
      for (const n of nodes) {
        const target = resolveViewRef(n?.view);
        if (target) {
          addEdge(vid, target);
          addEntry(target, {
            kind: "dashboard",
            label: `${vLabel} · узел навигации`,
            fromView: vid,
            actionId: null,
            selectKey: `view:${vid}`,
            tab: "views",
          });
        }
        walkDash(arr(n?.children));
      }
    };
    walkDash(arr(v?.tree));

    for (const nav of arr(v?.views)) {
      const target = resolveViewRef(nav?.view) ?? (str(nav?.id) ? vid : null);
      if (target && target !== vid) {
        addEdge(vid, target);
        addEntry(target, {
          kind:
            str(nav?.type) === "page"
              ? "card"
              : type === "tree"
                ? "tree-node"
                : "row-click",
          label: `${vLabel}${str(nav?.type) ? ` · ${str(nav.type)}` : ""}`,
          fromView: vid,
          actionId: null,
          selectKey: `view:${vid}`,
          tab: "views",
        });
      }
      // вложенная карточка сама является целью из родителя
      const cid = str(nav?.id);
      if (cid && cardOwner.get(low(cid))) {
        addEntry(vid, {
          kind: "card",
          label: `${str(nav?.label) || cid} · ${str(nav?.type)}`,
          fromView: vid,
          actionId: null,
          selectKey: `view:${vid}`,
          tab: "views",
        });
      }
      const mi = str(nav?.menuItem);
      if (mi) {
        addEntry(vid, {
          kind: "page-route",
          label: `Маршрут через пункт меню ${mi}`,
          fromView: null,
          actionId: null,
          selectKey: `menu:${mi}`,
          tab: "menus",
        });
      }
      wireActionList(vid, arr(nav?.menu), `меню ${str(nav?.id)}`, "card");
      wireActionList(vid, arr(nav?.footer), `низ ${str(nav?.id)}`, "card");
      for (const p of arr(nav?.actionPanel)) {
        const w = widgetOf(vid, p?.widget);
        if (w) wireWidget(vid, w, `панель ${str(nav?.id)}`);
      }
    }

    const catalogList = resolveViewRef(v?.list);
    if (catalogList) {
      addEdge(vid, catalogList);
      addEntry(catalogList, {
        kind: "tree-node",
        label: `${vLabel} · каталог`,
        fromView: vid,
        actionId: null,
        selectKey: `view:${vid}`,
        tab: "views",
      });
    }

    const pinned = resolveViewRef(v?.pinnedView);
    if (pinned) {
      addEdge(vid, pinned);
      addEntry(pinned, {
        kind: "card",
        label: `${vLabel} · закреплённое представление`,
        fromView: vid,
        actionId: null,
        selectKey: `view:${vid}`,
        tab: "views",
      });
    }
  }

  // меню — корни навигации
  const roots = new Set<string>();
  for (const m of menus) {
    if (m.type === "root_menu") {
      const t = resolveViewRef(m.view);
      if (t) {
        roots.add(low(t));
        addEntry(t, {
          kind: "menu",
          label: `${m.label || m.id} · корневой пункт`,
          fromView: null,
          actionId: null,
          selectKey: `menu:${m.id}`,
          tab: "menus",
        });
      }
    }
    for (const it of m.items) {
      const t = resolveViewRef(it.view);
      if (!t) continue;
      roots.add(low(t));
      addEntry(t, {
        kind: "menu",
        label: `${m.label || m.id} → ${it.label || it.id}`,
        fromView: null,
        actionId: null,
        selectKey: `menu:${m.id}`,
        tab: "menus",
      });
    }
  }

  // BFS от корней
  const depth = new Map<string, number>();
  const parent = new Map<string, string>();
  const queue: string[] = [];
  for (const r of roots) {
    depth.set(r, 0);
    queue.push(r);
  }
  while (queue.length) {
    const cur = queue.shift()!;
    for (const next of edges.get(cur) ?? []) {
      if (depth.has(next)) continue;
      depth.set(next, (depth.get(cur) ?? 0) + 1);
      parent.set(next, cur);
      queue.push(next);
    }
  }

  const result: ViewReach[] = [];
  const counts: Record<ReachStatus, number> = {
    menu: 0,
    reachable: 0,
    implicit: 0,
    orphan: 0,
  };

  for (const v of views) {
    const id = str(v?.id);
    if (!id) continue;
    const type = str(v?.type);
    const meta = viewMeta(type);
    const list = [...(entries.get(low(id)) ?? [])];
    const isMixin = v?.isMixin === true;
    const systemEntry = type === "entity" || type === "dashboard_tree";

    let status: ReachStatus;
    if (roots.has(low(id))) status = "menu";
    else if (depth.has(low(id))) status = "reachable";
    else if (isMixin || systemEntry) status = "implicit";
    else status = "orphan";

    if (!roots.has(low(id)) && !depth.has(low(id))) {
      if (isMixin) {
        list.push({
          kind: "mixin",
          label: "Подмешивается в целевой объект другого домена",
          fromView: null,
          actionId: null,
          selectKey: null,
          tab: null,
        });
      } else if (systemEntry) {
        list.push({
          kind: "implicit",
          label:
            type === "entity"
              ? "Карточка объекта открывается системой по сущности"
              : "Навигационный дашборд открывается системой",
          fromView: null,
          actionId: null,
          selectKey: null,
          tab: null,
        });
      }
    }

    const path: string[] = [];
    let cur = low(id);
    const guard = new Set<string>();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      path.unshift(
        str(viewById.get(cur)?.label) || str(viewById.get(cur)?.id) || cur,
      );
      cur = parent.get(cur) ?? "";
    }

    counts[status]++;
    result.push({
      id,
      label: str(v?.label) || id,
      type,
      entity: str(v?.entity) || str(v?.source?.entity),
      glyph: meta.glyph,
      hue: meta.hue,
      typeLabel: meta.label,
      navigable: MENU_VIEW_TYPES.has(type),
      status,
      depth: depth.get(low(id)) ?? -1,
      entries: list,
      viaActions: [
        ...new Set(list.filter((e) => e.actionId).map((e) => e.actionId!)),
      ],
      path,
    });
  }

  const navigableList = result.filter((r) => r.navigable);
  const inMenu = navigableList.filter((r) => r.status === "menu").length;
  const reachable = navigableList.filter(
    (r) => r.status === "menu" || r.status === "reachable",
  ).length;

  return {
    views: result.sort((a, b) => a.label.localeCompare(b.label, "ru")),
    byId: new Map(result.map((r) => [low(r.id), r])),
    counts,
    navigable: navigableList.length,
    inMenu,
    reachable,
    coverage: navigableList.length
      ? Math.round((reachable / navigableList.length) * 100)
      : 100,
    orphans: result.filter((r) => r.status === "orphan"),
    menuless: navigableList.filter((r) => r.status === "reachable"),
  };
}

import { isSeq } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import { noteStructuralMutation } from "../../perf/fast-commit";
import {
  localRef,
  normalizeControlType,
  normalizeWidgetType,
  panelRef,
  type CardType,
  type GroupType,
  type InheritMode,
  type ViewType,
  type WidgetType,
} from "./view-model";

/** Приведение уже прочитанного значения к массиву. */
const asArr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

const arr = (doc: YamlDocument, p: YamlPath): any[] => {
  const v = doc.get(p);
  return Array.isArray(v) ? v : [];
};
const plain = (v: unknown): any => JSON.parse(JSON.stringify(v ?? null));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function push(doc: YamlDocument, p: YamlPath, item: unknown): number {
  let node = doc.getNode(p);
  if (node !== undefined && !isSeq(node)) {
    doc.set(p, []);
    node = doc.getNode(p);
  }
  const i = isSeq(node) ? node.items.length : 0;
  doc.set([...p, i], item);
  return i;
}
function moveSeq(
  doc: YamlDocument,
  p: YamlPath,
  from: number,
  to: number,
): void {
  const node = doc.getNode(p);
  if (!isSeq(node)) return;
  const n = node.items.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return;
  const [x] = node.items.splice(from, 1);
  node.items.splice(to, 0, x);
  noteStructuralMutation(doc, p);
}
function removeSeq(doc: YamlDocument, p: YamlPath, i: number): void {
  if (arr(doc, p).length <= 1) doc.doc.deleteIn(p as any);
  else doc.doc.deleteIn([...p, i] as any);
}
function setOrDelete(doc: YamlDocument, p: YamlPath, value: unknown): void {
  const empty =
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    (value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      !Object.keys(value).length);
  if (empty) doc.doc.deleteIn(p as any);
  else doc.set(p, value);
}

export function uid(base: string, used: Set<string>, max = 63): string {
  const clean =
    base.replace(/[^A-Za-z0-9_:#@$.]/g, "_").slice(0, max) || "item";
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  for (let i = 2; i < 999; i++) {
    const s = String(i);
    const c = clean.slice(0, max - s.length) + s;
    if (!used.has(c)) {
      used.add(c);
      return c;
    }
  }
  const f = `${clean.slice(0, max - 5)}_${Date.now().toString(36).slice(-4)}`;
  used.add(f);
  return f;
}

// ============ Представления ============
export function viewBase(doc: YamlDocument, id: string): YamlPath | null {
  const a = doc.get(["views"]);
  const i = Array.isArray(a) ? a.findIndex((v: any) => v?.id === id) : -1;
  return i < 0 ? null : ["views", i];
}

export function readView(
  doc: YamlDocument,
  id: string,
): Record<string, unknown> | null {
  const b = viewBase(doc, id);
  if (!b) return null;
  const raw = doc.get(b);
  return raw && typeof raw === "object"
    ? (raw as Record<string, unknown>)
    : null;
}

export function addView(
  doc: YamlDocument,
  data: {
    id: string;
    type: ViewType;
    entity?: string;
    label?: string;
    extra?: Record<string, unknown>;
  },
): void {
  const node: Record<string, unknown> = {
    id: data.id,
    type: data.type,
    ...(data.label ? { label: data.label } : {}),
  };
  if (data.type === "entity") {
    node.entity = data.entity;
    node.widgets = [];
    node.groups = [];
    node.views = [];
  }
  if (data.type === "list") {
    node.source = { type: "operational", entity: data.entity };
    node.actionPanel = [];
    node.table = {
      columns: [],
      selection: true,
      paging: { sizes: [20, 50, 100], defaultSize: 20 },
    };
  }
  if (data.type === "tabs_list") node.tabs = [];
  if (data.type === "tree") {
    node.tree = "";
    node.variant = "merged";
    node.table = { columns: [] };
  }
  if (data.type === "dashboard") {
    node.widgets = [];
    node.layout = { type: "grid", columns: 3 };
  }
  if (data.type === "dashboard_tree") node.tree = [];
  push(doc, ["views"], { ...node, ...(data.extra ?? {}) });
}

export function updateViewPath(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  value: unknown,
): void {
  const b = viewBase(doc, id);
  if (b) setOrDelete(doc, [...b, ...path], value);
}

export function deleteView(doc: YamlDocument, id: string): void {
  const b = viewBase(doc, id);
  if (b) doc.doc.deleteIn(b as any);
}

export function duplicateView(doc: YamlDocument, id: string): string | null {
  const b = viewBase(doc, id);
  if (!b) return null;
  const src = doc.get(b);
  if (!src) return null;
  const used = new Set(
    arr(doc, ["views"])
      .map((v) => v?.id)
      .filter(Boolean),
  );
  const newId = uid(`${id}Copy`, used);
  const copy = plain(src);
  copy.id = newId;
  if (copy.label) copy.label = `${copy.label} (копия)`;
  push(doc, ["views"], copy);
  return newId;
}

export function renameView(
  doc: YamlDocument,
  schema: any,
  oldId: string,
  newId: string,
): number {
  const b = viewBase(doc, oldId);
  if (!b || oldId === newId) return 0;
  const domain = String(doc.get(["id"]) ?? "");
  const oldFq = `${domain}/${oldId}`.toLowerCase();
  const newFq = `${domain}/${newId}`;
  let n = 0;
  doc.set([...b, "id"], newId);

  const KEYS = new Set([
    "view",
    "defaultTab",
    "defaultItem",
    "list",
    "inherits",
    "addLinksView",
    "fromView",
    "panel",
    "modal",
    "page",
    "tab",
    "form",
  ]);
  const walk = (node: unknown, path: YamlPath) => {
    if (node == null || path.length > 18) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i]));
      return;
    }
    if (typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (KEYS.has(k) && typeof v === "string") {
        if (v === oldId) {
          doc.set([...path, k], newId);
          n++;
        } else if (v.toLowerCase() === oldFq) {
          doc.set([...path, k], newFq);
          n++;
        }
      }
      walk(v, [...path, k]);
    }
  };
  for (const s of ["views", "menus", "actions", "mixins", "uiRules", "widgets"])
    walk(doc.get([s]), [s]);
  void schema;
  return n;
}

/** Массовое исправление устаревших имён и полей. */
export function normalizeViewSchema(doc: YamlDocument): number {
  let n = 0;
  const fixControl = (obj: any) => {
    const t = obj?.control?.type;
    if (typeof t === "string") {
      const norm = normalizeControlType(t);
      if (norm !== t) {
        obj.control.type = norm;
        n++;
      }
    }
  };
  arr(doc, ["views"]).forEach((v, vi) => {
    const set = (p: YamlPath, val: unknown) => {
      doc.set(["views", vi, ...p], val);
    };
    asArr(v?.widgets).forEach((w: any, wi: number) => {
      const wt = normalizeWidgetType(String(w?.type ?? ""));
      if (wt !== w?.type) {
        set(["widgets", wi, "type"], wt);
        n++;
      }
      const ctl = w?.control?.type;
      if (typeof ctl === "string" && normalizeControlType(ctl) !== ctl) {
        set(["widgets", wi, "control", "type"], normalizeControlType(ctl));
        n++;
      }
      asArr(w?.control?.columns).forEach((c: any, ci: number) => {
        const t = c?.control?.type;
        if (typeof t === "string" && normalizeControlType(t) !== t) {
          set(
            ["widgets", wi, "control", "columns", ci, "control", "type"],
            normalizeControlType(t),
          );
          n++;
        }
      });
    });
    asArr(v?.table?.columns).forEach((c: any, ci: number) => {
      const t = c?.control?.type;
      if (typeof t === "string" && normalizeControlType(t) !== t) {
        set(
          ["table", "columns", ci, "control", "type"],
          normalizeControlType(t),
        );
        n++;
      }
    });
    const sb = v?.table?.sortingBy;
    if (sb && sb.defaults !== undefined && sb.default === undefined) {
      set(["table", "sortingBy", "default"], plain(sb.defaults));
      doc.doc.deleteIn(["views", vi, "table", "sortingBy", "defaults"] as any);
      n++;
    }
    const lu = v?.table?.filter?.linkages?.use;
    asArr(lu).forEach((u: any, ui: number) => {
      if (u?.link_attributes !== undefined) {
        set(
          ["table", "filter", "linkages", "use", ui, "attributes"],
          plain(u.link_attributes),
        );
        doc.doc.deleteIn([
          "views",
          vi,
          "table",
          "filter",
          "linkages",
          "use",
          ui,
          "link_attributes",
        ] as any);
        n++;
      }
    });
    void fixControl;
  });
  return n;
}

// ============ Универсальные операции со списками ============
export function listAdd(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  item: unknown,
): number {
  const b = viewBase(doc, id);
  return b ? push(doc, [...b, ...path], item) : -1;
}
export function listRemove(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  i: number,
): void {
  const b = viewBase(doc, id);
  if (b) removeSeq(doc, [...b, ...path], i);
}
export function listMove(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  from: number,
  to: number,
): void {
  const b = viewBase(doc, id);
  if (b) moveSeq(doc, [...b, ...path], from, to);
}
export function listSet(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  i: number,
  field: string,
  value: unknown,
): void {
  const b = viewBase(doc, id);
  if (b) setOrDelete(doc, [...b, ...path, i, field], value);
}

// ============ Наследование списков ============
export function setInherit(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  mode: InheritMode | null,
  except: any[] = [],
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const full = [...b, ...path];
  const items = arr(doc, full).filter(
    (x) => !(x && typeof x === "object" && "inherit" in x),
  );
  if (!mode) {
    doc.set(full, items);
    return;
  }
  const marker: Record<string, unknown> = { inherit: { type: mode } };
  if (mode === "except") (marker.inherit as any).except = except;
  const next = mode === "override" ? [marker, ...items] : [marker, ...items];
  doc.set(full, next);
}

export function setInheritExcept(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  except: any[],
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const full = [...b, ...path];
  const items = arr(doc, full);
  const i = items.findIndex(
    (x) => x && typeof x === "object" && "inherit" in x,
  );
  if (i < 0) return;
  if (!except.length)
    doc.doc.deleteIn([...full, i, "inherit", "except"] as any);
  else doc.set([...full, i, "inherit", "except"], except);
}

// ============ Столбцы ============
export function addColumn(
  doc: YamlDocument,
  id: string,
  tree: boolean,
  attribute = "",
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const used = new Set(
    arr(doc, [...b, "table", "columns"])
      .map((c: any) => c?.id)
      .filter(Boolean),
  );
  const cid = uid(attribute || `column${used.size + 1}`, used);
  push(
    doc,
    [...b, "table", "columns"],
    tree
      ? { id: cid, attribute }
      : { id: cid, attribute, ...(attribute ? { label: attribute } : {}) },
  );
}

export function addAggregateColumn(
  doc: YamlDocument,
  id: string,
  join: string,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const used = new Set(
    arr(doc, [...b, "table", "columns"])
      .map((c: any) => c?.id)
      .filter(Boolean),
  );
  push(doc, [...b, "table", "columns"], {
    id: uid(`count_${join}`, used),
    join,
    aggregate: { type: "count" },
    label: "Количество",
  });
}

export function setAutomaticColumns(
  doc: YamlDocument,
  id: string,
  cfg: {
    type: "all" | "only" | "except";
    attributes: string[];
    visible?: boolean;
  } | null,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const full = [...b, "table", "columns"];
  const items = arr(doc, full).filter((c) => !("automatic" in (c ?? {})));
  if (!cfg) {
    doc.set(full, items);
    return;
  }
  const automatic: Record<string, unknown> = { type: cfg.type };
  if (cfg.type === "only")
    automatic.only = cfg.attributes.map((a) => ({ attribute: a }));
  if (cfg.type === "except")
    automatic.except = cfg.attributes.map((a) => ({ attribute: a }));
  const marker: Record<string, unknown> = { automatic };
  if (cfg.visible === false) marker.layout = { visible: false };
  doc.set(full, [...items, marker]);
}

export function setColumnWidth(
  doc: YamlDocument,
  id: string,
  i: number,
  which: "default" | "min" | "max",
  value: number | undefined,
): void {
  updateViewPath(
    doc,
    id,
    ["table", "columns", i, "layout", "width", which],
    value,
  );
}

export function toggleExpanded(doc: YamlDocument, id: string, i: number): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const cols = arr(doc, [...b, "table", "columns"]);
  cols.forEach((c: any, ci: number) => {
    if (!c?.id) return;
    if (ci === i) doc.set([...b, "table", "columns", ci, "expanded"], true);
    else doc.doc.deleteIn([...b, "table", "columns", ci, "expanded"] as any);
  });
}

// ============ Сортировка / фильтр / пагинация ============
export function setSortingDefault(
  doc: YamlDocument,
  id: string,
  column: string | undefined,
  direction?: "asc" | "desc",
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  doc.doc.deleteIn([...b, "table", "sortingBy", "defaults"] as any);
  setOrDelete(
    doc,
    [...b, "table", "sortingBy", "default"],
    column ? { column, direction: direction ?? "asc" } : undefined,
  );
}

export function setPaging(
  doc: YamlDocument,
  id: string,
  sizes: number[],
  defaultSize?: number,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const uniq = [...new Set(sizes)]
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b2) => a - b2);
  if (!uniq.length) {
    doc.doc.deleteIn([...b, "table", "paging"] as any);
    return;
  }
  doc.set([...b, "table", "paging"], {
    sizes: uniq,
    defaultSize: uniq.includes(defaultSize ?? -1) ? defaultSize : uniq[0],
  });
}

export function setFilterMode(
  doc: YamlDocument,
  id: string,
  kind: "attributes" | "linkages",
  mode: "all" | "specific",
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const full = [...b, "table", "filter", kind];
  if (mode === "all") {
    doc.set(full, { type: "all" });
    return;
  }
  doc.set(full, { type: "specific", use: arr(doc, [...full, "use"]) });
}

export function setRowAction(
  doc: YamlDocument,
  id: string,
  type: "row_click" | "row_double_click",
  actionId?: string,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const full = [...b, "table", "actions"];
  const items = arr(doc, full);
  const i = items.findIndex((a: any) => a?.type === type);
  if (!actionId) {
    if (i >= 0) {
      if (items.length <= 1) doc.doc.deleteIn(full as any);
      else doc.doc.deleteIn([...full, i] as any);
    }
    return;
  }
  if (i >= 0) doc.set([...full, i, "action"], actionId);
  else push(doc, full, { type, action: actionId });
}

export function ensureContextMenu(
  doc: YamlDocument,
  id: string,
  on: boolean,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const full = [...b, "table", "actions"];
  const items = arr(doc, full);
  const i = items.findIndex((a: any) => a?.type === "row_context_menu");
  if (!on) {
    if (i >= 0) {
      if (items.length <= 1) doc.doc.deleteIn(full as any);
      else doc.doc.deleteIn([...full, i] as any);
    }
    return;
  }
  if (i < 0) push(doc, full, { type: "row_context_menu", menu: [] });
}

// ============ Виджеты / группы / карточки ============
const subIndex = (
  doc: YamlDocument,
  id: string,
  kind: "widgets" | "groups" | "views",
  subId: string,
): number => {
  const b = viewBase(doc, id);
  if (!b) return -1;
  return arr(doc, [...b, kind]).findIndex((x: any) => x?.id === subId);
};

export function addWidget(
  doc: YamlDocument,
  id: string,
  type: WidgetType,
  widgetId?: string,
): string | null {
  const b = viewBase(doc, id);
  if (!b) return null;
  const used = new Set(
    arr(doc, [...b, "widgets"])
      .map((w: any) => w?.id)
      .filter(Boolean),
  );
  const wid = widgetId ?? uid(`${type}_${used.size + 1}`, used);
  const node: Record<string, unknown> = { id: wid, type };
  if (type === "attribute") node.attribute = "";
  if (type === "action") node.action = "";
  if (type === "linkage") {
    node.linkage = "";
    node.side = 2;
  }
  if (type === "join") node.joinId = "";
  if (type === "linked_objects_groups") {
    node.linkages = [];
    node.groupingBy = [];
  }
  if (type === "history" || type === "runs_history") node.eventStorageId = "";
  if (type === "conversation") node.linkage = "";
  if (type === "visualization") node.name = wid;
  push(doc, [...b, "widgets"], node);
  return wid;
}

export function addGroup(
  doc: YamlDocument,
  id: string,
  type: GroupType,
): string | null {
  const b = viewBase(doc, id);
  if (!b) return null;
  const used = new Set(
    arr(doc, [...b, "groups"])
      .map((g: any) => g?.id)
      .filter(Boolean),
  );
  const gid = uid(`${type}_${used.size + 1}`, used);
  const node: Record<string, unknown> = { id: gid, type };
  if (type === "block" || type === "tab") node.label = "";
  if (type !== "tabs") node.components = [];
  else node.components = [];
  if (type === "block") node.layout = { direction: "column" };
  push(doc, [...b, "groups"], node);
  return gid;
}

export function addCard(
  doc: YamlDocument,
  id: string,
  type: CardType,
): string | null {
  const b = viewBase(doc, id);
  if (!b) return null;
  const used = new Set(
    arr(doc, [...b, "views"])
      .map((c: any) => c?.id)
      .filter(Boolean),
  );
  const cid = uid(`${type}_${used.size + 1}`, used);
  const node: Record<string, unknown> = { id: cid, type };
  if (type === "panel") {
    node.tabs = [];
    node.menu = [];
  }
  if (type === "modal") {
    node.form = "";
    node.buttons = [
      { type: "submit", label: "Сохранить" },
      { type: "close", label: "Отменить" },
    ];
  }
  if (type === "page") {
    node.menuItem = "";
    node.actionPanel = [];
    node.tabs = [];
  }
  push(doc, [...b, "views"], node);
  return cid;
}

export function removeSub(
  doc: YamlDocument,
  id: string,
  kind: "widgets" | "groups" | "views",
  subId: string,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const i = subIndex(doc, id, kind, subId);
  if (i >= 0) removeSeq(doc, [...b, kind], i);
}

export function updateSub(
  doc: YamlDocument,
  id: string,
  kind: "widgets" | "groups" | "views",
  subId: string,
  path: readonly (string | number)[],
  value: unknown,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const i = subIndex(doc, id, kind, subId);
  if (i >= 0) setOrDelete(doc, [...b, kind, i, ...path], value);
}

export function renameSub(
  doc: YamlDocument,
  id: string,
  kind: "widgets" | "groups" | "views",
  oldId: string,
  newId: string,
): number {
  const b = viewBase(doc, id);
  if (!b || oldId === newId) return 0;
  const i = subIndex(doc, id, kind, oldId);
  if (i < 0) return 0;
  doc.set([...b, kind, i, "id"], newId);
  let n = 0;
  const key =
    kind === "widgets" ? "widget" : kind === "groups" ? "block" : "view";
  const walk = (node: unknown, path: YamlPath) => {
    if (node == null || path.length > 18) return;
    if (Array.isArray(node)) {
      node.forEach((v, j) => walk(v, [...path, j]));
      return;
    }
    if (typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (
        ["widget", "block", "tab", "form", "view"].includes(k) &&
        typeof v === "string" &&
        v === oldId
      ) {
        doc.set([...path, k], newId);
        n++;
      }
      walk(v, [...path, k]);
    }
  };
  walk(doc.get(["views"]), ["views"]);
  void key;
  return n;
}

export function duplicateSub(
  doc: YamlDocument,
  id: string,
  kind: "widgets" | "groups" | "views",
  subId: string,
): string | null {
  const b = viewBase(doc, id);
  if (!b) return null;
  const i = subIndex(doc, id, kind, subId);
  if (i < 0) return null;
  const src = doc.get([...b, kind, i]);
  const used = new Set(
    arr(doc, [...b, kind])
      .map((x: any) => x?.id)
      .filter(Boolean),
  );
  const newId = uid(`${subId}Copy`, used);
  const copy = plain(src);
  copy.id = newId;
  push(doc, [...b, kind], copy);
  return newId;
}

// ============ Компоненты групп ============
export function addComponent(
  doc: YamlDocument,
  id: string,
  groupId: string,
  kind: "widget" | "block" | "tab",
  ref = "",
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const gi = subIndex(doc, id, "groups", groupId);
  if (gi < 0) return;
  push(doc, [...b, "groups", gi, "components"], { [kind]: ref });
}

export function setComponent(
  doc: YamlDocument,
  id: string,
  groupId: string,
  i: number,
  kind: "widget" | "block" | "tab",
  ref: string,
): void {
  const b = viewBase(doc, id);
  if (!b) return;
  const gi = subIndex(doc, id, "groups", groupId);
  if (gi < 0) return;
  const full = [...b, "groups", gi, "components", i];
  for (const k of ["widget", "block", "tab"]) {
    if (k !== kind) doc.doc.deleteIn([...full, k] as any);
  }
  doc.set([...full, kind], ref);
}

// ============ Панели действий ============
export function panelAdd(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
  widgetRef: string,
): void {
  const b = viewBase(doc, id);
  if (!b || !widgetRef) return;
  push(doc, [...b, ...path], { widget: widgetRef });
}

export function panelList(
  doc: YamlDocument,
  id: string,
  path: readonly (string | number)[],
): string[] {
  const b = viewBase(doc, id);
  if (!b) return [];
  return arr(doc, [...b, ...path]).map(panelRef);
}

export function availableWidgets(
  doc: YamlDocument,
  schema: any,
  viewId: string,
  kinds?: string[],
) {
  const out: Array<{
    value: string;
    label: string;
    hint: string;
    group: string;
    badge: string;
  }> = [];
  const seen = new Set<string>();
  for (const v of arr(doc, ["views"])) {
    if (v?.type !== "entity") continue;
    for (const w of asArr(v.widgets)) {
      if (!w?.id) continue;
      if (kinds && !kinds.includes(String(w.type))) continue;
      const own = v.id === viewId;
      const ref = own ? String(w.id) : `${v.entity}.${w.id}`;
      if (seen.has(ref)) continue;
      seen.add(ref);
      out.push({
        value: ref,
        label: String(w.description || w.label || w.id),
        hint: String(w.id),
        group: own ? "Текущая форма" : String(v.entity ?? v.id),
        badge: String(w.type),
      });
    }
  }
  void schema;
  return out;
}

export { localRef, clamp };

// view-handlers.ts — добавить в конец
export function entityOptionsForUnused() { /* зарезервировано */ }
import type { YamlDocument } from "../../yaml/document";
import {
  arr,
  str,
  low,
  slugify,
  joinRoute,
  type MenuPlacement,
  type MenuRootType,
} from "./menu-model";

const idxOf = (doc: YamlDocument, menuId: string): number =>
  arr(doc.get(["menus"])).findIndex((m: any) => str(m?.id) === menuId);

export function uniqueId(seed: string, used: Set<string>): string {
  const base =
    str(seed)
      .replace(/[^A-Za-z0-9_.:#@$-]/g, "_")
      .slice(0, 58) || "menu";
  let id = base;
  let n = 2;
  while (used.has(id)) id = `${base}.${n++}`;
  used.add(id);
  return id;
}

const usedRouteSet = (doc: YamlDocument): Set<string> => {
  const out = new Set<string>();
  for (const m of arr(doc.get(["menus"]))) {
    if (m?.route) out.add(low(m.route));
    for (const it of arr(m?.items)) if (it?.route) out.add(low(it.route));
  }
  return out;
};

const uniqueRoute = (base: string, used: Set<string>): string => {
  let r = base;
  let n = 2;
  while (used.has(low(r))) r = `${base}-${n++}`;
  used.add(low(r));
  return r;
};

/* ═══════════ корни ═══════════ */

export function addMenu(
  doc: YamlDocument,
  data: {
    id?: string;
    label?: string;
    type?: MenuRootType;
    placement?: MenuPlacement;
  } = {},
): string {
  const list = arr(doc.get(["menus"]));
  const used = new Set(list.map((m: any) => str(m?.id)).filter(Boolean));
  const id = uniqueId(data.id || "menus.new", used);
  const type = data.type ?? "root_group";
  const routes = usedRouteSet(doc);
  const route = uniqueRoute(
    `/${slugify(data.label || id.replace(/^menus\./, ""))}`,
    routes,
  );
  const maxPriority = list.reduce(
    (m: number, x: any) => Math.max(m, Number(x?.priority) || 0),
    1000,
  );
  const node: Record<string, unknown> = {
    id,
    route,
    label: data.label || "Новый раздел",
    type,
    placement: data.placement ?? "top",
    priority: maxPriority + 10,
  };
  if (type === "root_group") node.items = [];
  doc.set(["menus"], [...list, node]);
  return id;
}

export function removeMenu(doc: YamlDocument, menuId: string): void {
  const list = arr(doc.get(["menus"]));
  const next = list.filter((m: any) => str(m?.id) !== menuId);
  if (next.length === list.length) return;
  if (next.length) doc.set(["menus"], next);
  else (doc.doc as any).deleteIn(["menus"] as any);
}

export function setMenuField(
  doc: YamlDocument,
  menuId: string,
  field: string,
  value: unknown,
): void {
  const i = idxOf(doc, menuId);
  if (i < 0) return;
  if (value === undefined || value === "" || value === null)
    (doc.doc as any).deleteIn(["menus", i, field] as any);
  else doc.set(["menus", i, field], value);
}

/** Пункт, открываемый при переходе на маршрут корня. YAML-поле — `default`. */
export function setDefaultItem(
  doc: YamlDocument,
  menuId: string,
  itemId: string | undefined,
): void {
  const i = idxOf(doc, menuId);
  if (i < 0) return;
  (doc.doc as any).deleteIn(["menus", i, "defaultItem"] as any);
  setMenuField(doc, menuId, "default", itemId || undefined);
}

export function setMenuType(
  doc: YamlDocument,
  menuId: string,
  type: MenuRootType,
  firstView?: string,
): void {
  const i = idxOf(doc, menuId);
  if (i < 0) return;
  const node = { ...(arr(doc.get(["menus"]))[i] ?? {}) };
  node.type = type;
  if (type === "root_menu") {
    delete node.items;
    delete node.default;
    delete node.defaultItem;
    if (!node.view && firstView) node.view = firstView;
  } else {
    delete node.view;
    if (!Array.isArray(node.items)) node.items = [];
  }
  const list = arr(doc.get(["menus"])).slice();
  list[i] = node;
  doc.set(["menus"], list);
}

export function renameMenu(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): number {
  const i = idxOf(doc, oldId);
  if (i < 0 || !newId || oldId === newId) return 0;
  doc.set(["menus", i, "id"], newId);
  let refs = 0;
  const walk = (node: any, path: (string | number)[]) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((v, k) => walk(v, [...path, k]));
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string" && v === oldId && /menu/i.test(k)) {
        doc.set([...path, k], newId);
        refs++;
      } else walk(v, [...path, k]);
    }
  };
  for (const key of [
    "views",
    "actions",
    "uiRules",
    "accessRules",
    "mixins",
    "settings",
  ]) {
    const section = doc.get([key]);
    if (section) walk(section, [key]);
  }
  return refs;
}

export function setMenuRoute(
  doc: YamlDocument,
  menuId: string,
  route: string,
  cascade: boolean,
): number {
  const i = idxOf(doc, menuId);
  if (i < 0) return 0;
  const list = arr(doc.get(["menus"]));
  const old = str(list[i]?.route).replace(/\/+$/, "");
  const next = list.slice();
  const node = { ...next[i], route };
  let changed = 0;
  if (cascade && old && Array.isArray(node.items)) {
    node.items = node.items.map((it: any) => {
      const r = str(it?.route);
      if (!r || !low(r).startsWith(low(old) + "/")) return it;
      changed++;
      return {
        ...it,
        route: `${route.replace(/\/+$/, "")}${r.slice(old.length)}`,
      };
    });
  }
  next[i] = node;
  doc.set(["menus"], next);
  return changed;
}

export function duplicateMenu(
  doc: YamlDocument,
  menuId: string,
): string | null {
  const list = arr(doc.get(["menus"]));
  const src = list.find((m: any) => str(m?.id) === menuId);
  if (!src) return null;
  const used = new Set(list.map((m: any) => str(m?.id)).filter(Boolean));
  const id = uniqueId(`${menuId}.copy`, used);
  const routes = usedRouteSet(doc);
  const route = uniqueRoute(
    `${str(src.route).replace(/\/+$/, "")}-copy`,
    routes,
  );
  const itemIds = new Set<string>();
  const idMap = new Map<string, string>();
  const items = Array.isArray(src.items)
    ? src.items.map((it: any) => {
        const iid = uniqueId(`${str(it?.id)}.copy`, itemIds);
        idMap.set(str(it?.id), iid);
        return {
          ...it,
          id: iid,
          route: uniqueRoute(
            `${route}/${slugify(str(it?.label) || iid)}`,
            routes,
          ),
        };
      })
    : null;
  const copy: Record<string, unknown> = {
    ...src,
    id,
    route,
    label: `${str(src.label) || menuId} (копия)`,
  };
  if (items) copy.items = items;
  if (src.default) copy.default = idMap.get(str(src.default)) ?? undefined;
  delete copy.defaultItem;
  doc.set(["menus"], [...list, copy]);
  return id;
}

/* ═══════════ пункты ═══════════ */

const itemsOf = (doc: YamlDocument, menuId: string): any[] => {
  const i = idxOf(doc, menuId);
  return i < 0 ? [] : arr(doc.get(["menus", i, "items"]));
};
const writeItems = (doc: YamlDocument, menuId: string, items: any[]): void => {
  const i = idxOf(doc, menuId);
  if (i < 0) return;
  if (items.length) doc.set(["menus", i, "items"], items);
  else (doc.doc as any).deleteIn(["menus", i, "items"] as any);
};

export function addItem(
  doc: YamlDocument,
  menuId: string,
  data: { id?: string; label?: string; view?: string; icon?: string } = {},
  index?: number,
): number {
  const i = idxOf(doc, menuId);
  if (i < 0) return -1;
  const root = arr(doc.get(["menus"]))[i];
  const items = arr(root?.items);
  const used = new Set(
    [str(root?.id), ...items.map((x: any) => str(x?.id))].filter(Boolean),
  );
  const leaf = data.view ? data.view.split("/").pop() : data.label || "item";
  const id = uniqueId(
    data.id || `${str(root?.id)}.${slugify(leaf ?? "").replace(/-/g, "")}`,
    used,
  );
  const routes = usedRouteSet(doc);
  const route = uniqueRoute(
    joinRoute(str(root?.route), data.label || leaf || id),
    routes,
  );
  const node: Record<string, unknown> = {
    id,
    route,
    label:
      data.label || (data.view ? data.view.split("/").pop() : "Новый пункт"),
    type: "menu",
  };
  if (data.view) node.view = data.view;
  if (data.icon) node.icon = data.icon;
  const next = items.slice();
  const at = index ?? next.length;
  next.splice(Math.max(0, Math.min(at, next.length)), 0, node);
  writeItems(doc, menuId, next);
  if (!root?.default && at === 0) setMenuField(doc, menuId, "default", id);
  return at;
}

export function setItemField(
  doc: YamlDocument,
  menuId: string,
  index: number,
  field: string,
  value: unknown,
): void {
  const items = itemsOf(doc, menuId);
  if (index < 0 || index >= items.length) return;
  const node = { ...items[index] };
  if (value === undefined || value === "" || value === null) delete node[field];
  else node[field] = value;
  const next = items.slice();
  next[index] = node;
  writeItems(doc, menuId, next);
}

export function removeItem(
  doc: YamlDocument,
  menuId: string,
  index: number,
): void {
  const items = itemsOf(doc, menuId);
  if (index < 0 || index >= items.length) return;
  const removedId = str(items[index]?.id);
  const next = items.filter((_, i) => i !== index);
  writeItems(doc, menuId, next);
  const root = arr(doc.get(["menus"]))[idxOf(doc, menuId)];
  if (str(root?.default) === removedId) {
    setMenuField(
      doc,
      menuId,
      "default",
      next.length ? str(next[0]?.id) : undefined,
    );
  }
}

export function duplicateItem(
  doc: YamlDocument,
  menuId: string,
  index: number,
): number {
  const i = idxOf(doc, menuId);
  const root = arr(doc.get(["menus"]))[i];
  const items = arr(root?.items);
  const src = items[index];
  if (!src) return -1;
  const used = new Set(
    [str(root?.id), ...items.map((x: any) => str(x?.id))].filter(Boolean),
  );
  const id = uniqueId(`${str(src.id)}.copy`, used);
  const routes = usedRouteSet(doc);
  const route = uniqueRoute(
    `${str(src.route).replace(/\/+$/, "")}-copy`,
    routes,
  );
  const next = items.slice();
  next.splice(index + 1, 0, {
    ...src,
    id,
    route,
    label: `${str(src.label) || src.id} (копия)`,
  });
  writeItems(doc, menuId, next);
  return index + 1;
}

export function moveItem(
  doc: YamlDocument,
  menuId: string,
  from: number,
  to: number,
): void {
  const items = itemsOf(doc, menuId).slice();
  if (from < 0 || from >= items.length) return;
  const [n] = items.splice(from, 1);
  items.splice(
    Math.max(0, Math.min(to > from ? to - 1 : to, items.length)),
    0,
    n,
  );
  writeItems(doc, menuId, items);
}

export function sortItems(
  doc: YamlDocument,
  menuId: string,
  by: "label" | "priority",
): void {
  const items = itemsOf(doc, menuId).slice();
  items.sort((a, b) =>
    by === "priority"
      ? (Number(b?.priority) || 1000) - (Number(a?.priority) || 1000)
      : (str(a?.label) || str(a?.id)).localeCompare(
          str(b?.label) || str(b?.id),
          "ru",
        ),
  );
  writeItems(doc, menuId, items);
}

export function seedFromViews(
  doc: YamlDocument,
  menuId: string,
  views: Array<{ id: string; label: string }>,
): number {
  const i = idxOf(doc, menuId);
  if (i < 0) return 0;
  const root = arr(doc.get(["menus"]))[i];
  const items = arr(root?.items);
  const have = new Set(items.map((x: any) => low(x?.view)));
  const used = new Set(
    [str(root?.id), ...items.map((x: any) => str(x?.id))].filter(Boolean),
  );
  const routes = usedRouteSet(doc);
  const added: any[] = [];
  for (const v of views) {
    if (have.has(low(v.id))) continue;
    have.add(low(v.id));
    const id = uniqueId(
      `${str(root?.id)}.${slugify(v.id).replace(/-/g, "")}`,
      used,
    );
    added.push({
      id,
      route: uniqueRoute(joinRoute(str(root?.route), v.label || v.id), routes),
      label: v.label || v.id,
      type: "menu",
      view: v.id,
    });
  }
  if (added.length) {
    writeItems(doc, menuId, [...items, ...added]);
    if (!root?.default) setMenuField(doc, menuId, "default", added[0].id);
  }
  return added.length;
}

export function rebaseItemRoutes(doc: YamlDocument, menuId: string): number {
  const i = idxOf(doc, menuId);
  const root = arr(doc.get(["menus"]))[i];
  if (!root) return 0;
  const base = str(root.route).replace(/\/+$/, "");
  const routes = usedRouteSet(doc);
  let n = 0;
  const items = arr(root.items).map((it: any) => {
    const leaf = slugify(str(it?.label) || str(it?.id));
    const want = uniqueRoute(`${base}/${leaf}`, routes);
    if (str(it?.route) === want) return it;
    n++;
    return { ...it, route: want };
  });
  if (n) writeItems(doc, menuId, items);
  return n;
}

export function ensureIconMedia(
  doc: YamlDocument,
  mediaId: string,
  iconName: string,
): void {
  const list = arr(doc.get(["medias"]));
  const i = list.findIndex((m: any) => low(m?.id) === low(mediaId));
  if (i >= 0) {
    const next = list.slice();
    next[i] = { ...next[i], type: "icon_name", iconName };
    doc.set(["medias"], next);
  } else {
    doc.set(
      ["medias"],
      [...list, { id: mediaId, type: "icon_name", iconName }],
    );
  }
}

export function menuYaml(doc: YamlDocument, menuId: string): string {
  const i = idxOf(doc, menuId);
  if (i < 0) return "";
  const node: any = doc.get(["menus", i]);
  const esc = (v: unknown) => {
    const s = str(v);
    return /[:#@]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
  };
  const lines: string[] = ["menus:"];
  const emit = (obj: any, indent: number, dash: boolean) => {
    const keys = Object.keys(obj ?? {}).filter(
      (k) => k !== "items" && k !== "defaultItem" && obj[k] !== undefined,
    );
    keys.forEach((k, ki) => {
      const prefix =
        dash && ki === 0
          ? `${" ".repeat(indent)}- `
          : `${" ".repeat(indent + (dash ? 2 : 0))}`;
      lines.push(`${prefix}${k}: ${esc(obj[k])}`);
    });
    if (Array.isArray(obj?.items) && obj.items.length) {
      lines.push(`${" ".repeat(indent + (dash ? 2 : 0))}items:`);
      for (const it of obj.items) emit(it, indent + 2, true);
    }
  };
  emit(node, 0, true);
  return lines.join("\n");
}

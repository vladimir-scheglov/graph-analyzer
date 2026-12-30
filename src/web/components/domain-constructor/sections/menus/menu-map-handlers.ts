import { isSeq } from "yaml";
import { deleteSeqItem, type YamlDocument } from "../../yaml/document";
import { noteStructuralMutation } from "../../perf/fast-commit";
import {
  arr,
  str,
  low,
  slugify,
  joinRoute,
  routeLeaf,
  readMenus,
  navOrder,
} from "./menu-model";
import { uniqueId } from "./menus-handlers";
import { ladderValues } from "./menu-map-model";

const menuIdx = (doc: YamlDocument, id: string) =>
  arr(doc.get(["menus"])).findIndex((m: any) => str(m?.id) === id);

const usedRoutes = (doc: YamlDocument): Set<string> => {
  const out = new Set<string>();
  for (const m of arr(doc.get(["menus"]))) {
    if (m?.route) out.add(low(m.route));
    for (const it of arr(m?.items)) if (it?.route) out.add(low(it.route));
  }
  return out;
};

const freeRoute = (base: string, used: Set<string>): string => {
  let r = base;
  let n = 2;
  while (used.has(low(r))) r = `${base}-${n++}`;
  used.add(low(r));
  return r;
};

/** Вставка пункта в items на позицию at без перезаписи списка (комментарии целы). */
const insertItemAt = (
  doc: YamlDocument,
  menuId: string,
  at: number,
  node: Record<string, unknown>,
) => {
  const i = menuIdx(doc, menuId);
  if (i < 0) return;
  const p = ["menus", i, "items"];
  const seq = doc.getNode(p);
  if (!isSeq(seq)) {
    doc.set(p, [node]);
    return;
  }
  const pos = Math.max(0, Math.min(at, seq.items.length));
  seq.items.splice(pos, 0, doc.doc.createNode(node));
  noteStructuralMutation(doc, p);
};

/** Удаление пунктов по индексам; опустевший список удаляется целиком. */
const removeItemsAt = (
  doc: YamlDocument,
  menuId: string,
  indices: number[],
) => {
  const i = menuIdx(doc, menuId);
  if (i < 0) return;
  const p = ["menus", i, "items"];
  const len = arr(doc.get(p)).length;
  const kill = [...new Set(indices)]
    .filter((k) => k >= 0 && k < len)
    .sort((a, b) => b - a);
  if (!kill.length) return;
  if (kill.length === len) {
    (doc.doc as any).deleteIn(p as any);
    return;
  }
  for (const k of kill) deleteSeqItem(doc, p, k);
};

const setField = (
  doc: YamlDocument,
  menuId: string,
  field: string,
  value: unknown,
) => {
  const i = menuIdx(doc, menuId);
  if (i < 0) return;
  if (value === undefined || value === "" || value === null)
    (doc.doc as any).deleteIn(["menus", i, field] as any);
  else doc.set(["menus", i, field], value);
};

const fixDefault = (doc: YamlDocument, menuId: string) => {
  const i = menuIdx(doc, menuId);
  const root = arr(doc.get(["menus"]))[i];
  if (!root) return;
  const items = arr(root.items);
  const cur = str(root.default);
  if (cur && items.some((x: any) => str(x?.id) === cur)) return;
  setField(
    doc,
    menuId,
    "default",
    items.length
      ? str(
          navOrder(
            items.map((x: any) => ({
              ...x,
              label: str(x?.label),
              id: str(x?.id),
              priority: Number(x?.priority) || undefined,
            })),
          )[0]?.id,
        )
      : undefined,
  );
};

export interface MoveResult {
  ok: boolean;
  newId?: string;
  newRoute?: string;
  reason?: string;
}

/** Перенос пункта в другой корневой раздел с пересборкой маршрута и ID. */
export function moveItemAcrossMenus(
  doc: YamlDocument,
  fromMenuId: string,
  itemIndex: number,
  toMenuId: string,
  atIndex?: number,
): MoveResult {
  const fi = menuIdx(doc, fromMenuId);
  const ti = menuIdx(doc, toMenuId);
  if (fi < 0 || ti < 0) return { ok: false, reason: "Раздел не найден" };
  const menus = arr(doc.get(["menus"]));
  const source = menus[fi];
  const target = menus[ti];
  if (str(target?.type) !== "root_group")
    return { ok: false, reason: "Цель — не группа разделов" };
  const items = arr(source?.items);
  const item = items[itemIndex];
  if (!item) return { ok: false, reason: "Пункт не найден" };

  const targetItems = arr(target?.items);
  const usedIds = new Set(
    [str(target?.id), ...targetItems.map((x: any) => str(x?.id))].filter(
      Boolean,
    ),
  );
  const newId = usedIds.has(str(item.id))
    ? uniqueId(str(item.id), usedIds)
    : str(item.id);
  const routes = usedRoutes(doc);
  routes.delete(low(item.route));
  const leaf = routeLeaf(str(item.route)) || slugify(str(item.label) || newId);
  const newRoute = freeRoute(joinRoute(str(target?.route), leaf), routes);

  removeItemsAt(doc, fromMenuId, [itemIndex]);
  const moved = { ...item, id: newId, route: newRoute };
  const at = atIndex ?? arr(doc.get(["menus", ti, "items"])).length;
  insertItemAt(doc, toMenuId, at, moved);
  fixDefault(doc, fromMenuId);
  fixDefault(doc, toMenuId);
  return { ok: true, newId, newRoute };
}

export function bulkMoveItems(
  doc: YamlDocument,
  fromMenuId: string,
  indices: number[],
  toMenuId: string,
): number {
  const fi = menuIdx(doc, fromMenuId);
  const ti = menuIdx(doc, toMenuId);
  if (fi < 0 || ti < 0 || fromMenuId === toMenuId) return 0;
  const menus = arr(doc.get(["menus"]));
  if (str(menus[ti]?.type) !== "root_group") return 0;
  const sourceItems = arr(menus[fi]?.items);
  const picked = indices
    .slice()
    .sort((a, b) => a - b)
    .map((i) => sourceItems[i])
    .filter(Boolean);
  if (!picked.length) return 0;

  removeItemsAt(doc, fromMenuId, indices);
  const target = arr(doc.get(["menus"]))[ti];
  const targetItems = arr(target?.items);
  const usedIds = new Set(
    [str(target?.id), ...targetItems.map((x: any) => str(x?.id))].filter(
      Boolean,
    ),
  );
  const routes = usedRoutes(doc);
  for (const p of picked) routes.delete(low(p?.route));

  const moved = picked.map((p: any) => {
    const id = usedIds.has(str(p.id))
      ? uniqueId(str(p.id), usedIds)
      : str(p.id);
    usedIds.add(id);
    const leaf = routeLeaf(str(p.route)) || slugify(str(p.label) || id);
    return {
      ...p,
      id,
      route: freeRoute(joinRoute(str(target?.route), leaf), routes),
    };
  });
  for (const m of moved) doc.appendToArray(["menus", ti, "items"], m);
  fixDefault(doc, fromMenuId);
  fixDefault(doc, toMenuId);
  return moved.length;
}

export function bulkDeleteItems(
  doc: YamlDocument,
  menuId: string,
  indices: number[],
): number {
  const items = arr(doc.get(["menus", menuIdx(doc, menuId), "items"]));
  const kill = new Set(indices);
  const next = items.filter((_, i) => !kill.has(i));
  if (next.length === items.length) return 0;
  removeItemsAt(doc, menuId, indices);
  fixDefault(doc, menuId);
  return items.length - next.length;
}

export function bulkSetPriority(
  doc: YamlDocument,
  menuId: string,
  indices: number[],
  value: number,
): number {
  const i = menuIdx(doc, menuId);
  const items = arr(doc.get(["menus", i, "items"]));
  if (i < 0 || !items.length) return 0;
  for (const k of new Set(indices)) {
    if (k >= 0 && k < items.length)
      doc.set(["menus", i, "items", k, "priority"], value);
  }
  return indices.length;
}

/** Выставляет priority так, чтобы порядок в меню совпал с порядком строк. */
export function normalizeItemPriorities(
  doc: YamlDocument,
  menuId: string,
): number {
  const i = menuIdx(doc, menuId);
  const items = arr(doc.get(["menus", i, "items"]));
  if (i < 0 || !items.length) return 0;
  const ladder = ladderValues(items.length);
  let changed = 0;
  items.forEach((it: any, k: number) => {
    if (Number(it?.priority) === ladder[k]) return;
    changed++;
    doc.set(["menus", i, "items", k, "priority"], ladder[k]);
  });
  return changed;
}

export function normalizeRootPriorities(doc: YamlDocument): number {
  const list = arr(doc.get(["menus"]));
  if (!list.length) return 0;
  let changed = 0;
  for (const placement of ["top", "settings"]) {
    const idxs = list
      .map((m: any, i: number) => ({ m, i }))
      .filter(
        ({ m }: any) =>
          (low(m?.placement) === "settings" ? "settings" : "top") === placement,
      );
    const ladder = ladderValues(idxs.length);
    idxs.forEach(({ i }: any, k: number) => {
      if (Number(list[i]?.priority) === ladder[k]) return;
      doc.set(["menus", i, "priority"], ladder[k]);
      changed++;
    });
  }
  return changed;
}

/** Добавляет конкретные представления пунктами выбранного раздела. */
export function attachViews(
  doc: YamlDocument,
  menuId: string,
  viewIds: string[],
): number {
  const i = menuIdx(doc, menuId);
  if (i < 0) return 0;
  const root = arr(doc.get(["menus"]))[i];
  if (str(root?.type) !== "root_group") return 0;
  const items = arr(root?.items);
  const have = new Set(items.map((x: any) => low(x?.view)));
  const usedIds = new Set(
    [str(root?.id), ...items.map((x: any) => str(x?.id))].filter(Boolean),
  );
  const routes = usedRoutes(doc);
  const views = arr(doc.get(["views"]));
  const added: any[] = [];
  for (const id of viewIds) {
    if (have.has(low(id))) continue;
    const v = views.find((x: any) => low(x?.id) === low(id));
    if (!v) continue;
    have.add(low(id));
    const label = str(v.label) || str(v.id);
    const itemId = uniqueId(
      `${str(root?.id)}.${slugify(id).replace(/-/g, "")}`,
      usedIds,
    );
    added.push({
      id: itemId,
      type: "menu",
      label,
      route: freeRoute(joinRoute(str(root?.route), label), routes),
      view: str(v.id),
    });
  }
  if (added.length) {
    for (const it of added) doc.appendToArray(["menus", i, "items"], it);
    fixDefault(doc, menuId);
  }
  return added.length;
}

/** Переносит целый корневой раздел между областями меню. */
export function setPlacement(
  doc: YamlDocument,
  menuId: string,
  placement: "top" | "settings",
): void {
  setField(doc, menuId, "placement", placement);
}

export { readMenus };

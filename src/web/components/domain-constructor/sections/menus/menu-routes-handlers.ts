import type { YamlDocument } from "../../yaml/document";
import { arr, str, low, readMenus } from "./menu-model";
import { setMenuRoute, setItemField } from "./menus-handlers";
import {
  auditRoutes,
  freeRouteFor,
  publishedRoutes,
} from "./menu-routes-model";

/**
 * Минимальный срез схемы для аудита: readMenus читает `menus`,
 * домен берётся из metadata.id. В YAML id домена лежит в корне документа.
 */
const schemaSlice = (doc: YamlDocument) => ({
  metadata: { id: str(doc.get(["id"])) },
  menus: arr(doc.get(["menus"])),
});

const takenNow = (doc: YamlDocument, modelIndex: any): Set<string> => {
  const taken = new Set<string>();
  for (const m of arr(doc.get(["menus"]))) {
    if (m?.route) taken.add(low(m.route));
    for (const it of arr(m?.items)) if (it?.route) taken.add(low(it.route));
  }
  for (const r of publishedRoutes(modelIndex).routes) taken.add(r.route);
  return taken;
};

export interface RouteFix {
  label: string;
  from: string;
  to: string;
}

/** Применяет свободный маршрут к одному узлу; корень тянет за собой пункты. */
export function applyRouteFix(
  doc: YamlDocument,
  modelIndex: any,
  menuId: string,
  itemId: string | null,
  nextRoute: string,
): RouteFix | null {
  const menus = arr(doc.get(["menus"]));
  const i = menus.findIndex((m: any) => str(m?.id) === menuId);
  if (i < 0) return null;
  const menu = menus[i];
  const taken = takenNow(doc, modelIndex);

  if (!itemId) {
    const from = str(menu?.route);
    taken.delete(low(from));
    const to = freeRouteFor(nextRoute, taken);
    setMenuRoute(doc, menuId, to, true);
    return { label: str(menu?.label) || menuId, from, to };
  }

  const items = arr(menu?.items);
  const idx = items.findIndex((it: any) => str(it?.id) === itemId);
  if (idx < 0) return null;
  const from = str(items[idx]?.route);
  taken.delete(low(from));
  const to = freeRouteFor(nextRoute, taken);
  setItemField(doc, menuId, idx, "route", to);
  return { label: str(items[idx]?.label) || itemId, from, to };
}

/** Массово разводит все конфликтующие маршруты раздела по свободным адресам. */
export function resolveMenuConflicts(
  doc: YamlDocument,
  modelIndex: any,
  menuId: string,
): RouteFix[] {
  const audit = auditRoutes(schemaSlice(doc), modelIndex, menuId);
  const conflicts = audit.rows.filter(
    (r) =>
      r.verdict === "foreign" ||
      r.verdict === "reassigned" ||
      r.verdict === "invalid",
  );
  const fixes: RouteFix[] = [];
  for (const row of conflicts) {
    const base =
      row.route ||
      `/${row.menuId.replace(/^menus\./, "")}${row.itemId ? `/${row.itemId}` : ""}`;
    const fix = applyRouteFix(doc, modelIndex, row.menuId, row.itemId, base);
    if (fix) fixes.push(fix);
  }
  return fixes;
}

/** Восстанавливает опубликованный адрес пункта — откат случайного переименования. */
export function restorePublishedRoute(
  doc: YamlDocument,
  menuId: string,
  itemId: string | null,
  publishedRoute: string,
): boolean {
  if (!publishedRoute) return false;
  if (!itemId) {
    setMenuRoute(doc, menuId, publishedRoute, true);
    return true;
  }
  const menus = arr(doc.get(["menus"]));
  const menu = menus.find((m: any) => str(m?.id) === menuId);
  const idx = arr(menu?.items).findIndex((it: any) => str(it?.id) === itemId);
  if (idx < 0) return false;
  setItemField(doc, menuId, idx, "route", publishedRoute);
  return true;
}

export { readMenus };

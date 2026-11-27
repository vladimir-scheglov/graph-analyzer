import { useMemo } from "react";
import { useEditorStore } from "../../store/editor-store";

export const safeArr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const safeLen = (v: unknown): number =>
  Array.isArray(v) ? v.length : 0;
export const safeStr = (v: unknown): string => (typeof v === "string" ? v : "");

export interface ViewStats {
  widgets: number;
  groups: number;
  cards: number;
  columns: number;
  tabs: number;
  tree: number;
  total: number;
}

/** Счётчики для любого типа view: entity / list / tabs_list / tree / dashboard / dashboard_tree. */
export function viewStats(view: any): ViewStats {
  const widgets = safeLen(view?.widgets);
  const groups = safeLen(view?.groups);
  const cards = safeLen(view?.views);
  const columns = safeLen(view?.table?.columns);
  const tabs = safeLen(view?.tabs);
  const tree = safeLen(view?.tree);
  return {
    widgets,
    groups,
    cards,
    columns,
    tabs,
    tree,
    total: widgets + groups + cards,
  };
}

export interface ViewSelection {
  viewId: string;
  kind: "view" | "widget" | "group" | "card" | "column" | null;
  itemId: string | null;
}

/** Разбор selectionKey вида `view:Id/widget:wid` без падений на пустых/битых ключах. */
export function parseViewSelection(key: unknown): ViewSelection | null {
  const s = safeStr(key);
  if (!s.startsWith("view:")) return null;
  const [head, ...tail] = s.slice(5).split("/");
  if (!head) return null;
  const sub = tail[0] ?? "";
  const ci = sub.indexOf(":");
  return {
    viewId: head,
    kind: ci > 0 ? (sub.slice(0, ci) as ViewSelection["kind"]) : null,
    itemId: ci > 0 ? sub.slice(ci + 1) || null : null,
  };
}

/** Список представлений, гарантированно массив — для рендера и эффектов левой панели. */
export function useSafeViews(): any[] {
  const views = useEditorStore((s) => (s.schema as any)?.views);
  return useMemo(() => safeArr(views), [views]);
}

/** Все списки формы одним вызовом — чтобы не писать `view.widgets.length` вручную. */
export function viewLists(view: any) {
  return {
    widgets: safeArr(view?.widgets),
    groups: safeArr(view?.groups),
    cards: safeArr(view?.views),
    columns: safeArr(view?.table?.columns),
    tabs: safeArr(view?.tabs),
    tree: safeArr(view?.tree),
    menu: safeArr(view?.menu),
    actionPanel: safeArr(view?.actionPanel),
  };
}

import type { YamlDocument } from "../../../yaml/document";
import {
  arr,
  str,
  low,
  uid,
  viewBase,
  localId,
  setArr,
  resolveView,
  expandComponents,
} from "./structure-model";

type CompKind = "widget" | "block" | "tab";

const groupIdx = (
  doc: YamlDocument,
  viewId: string,
  groupId: string,
): number => {
  const b = viewBase(doc, viewId);
  if (!b) return -1;
  return arr(doc.get([...b, "groups"])).findIndex(
    (g: any) => str(g?.id) === groupId,
  );
};
const cardIdx = (doc: YamlDocument, viewId: string, cardId: string): number => {
  const b = viewBase(doc, viewId);
  if (!b) return -1;
  return arr(doc.get([...b, "views"])).findIndex(
    (c: any) => str(c?.id) === cardId,
  );
};
const compsPath = (doc: YamlDocument, viewId: string, groupId: string) => {
  const b = viewBase(doc, viewId);
  const gi = groupIdx(doc, viewId, groupId);
  return b && gi >= 0 ? [...b, "groups", gi, "components"] : null;
};

export function addComponent(
  doc: YamlDocument,
  viewId: string,
  groupId: string,
  kind: CompKind,
  ref: string,
  index?: number,
): boolean {
  const p = compsPath(doc, viewId, groupId);
  if (!p || !ref) return false;
  const list = arr(doc.get(p)).slice();
  if (kind !== "tab" && list.some((e: any) => str(e?.[kind]) === ref))
    return false;
  const entry = { [kind]: ref };
  const at =
    index === undefined
      ? list.length
      : Math.max(0, Math.min(index, list.length));
  list.splice(at, 0, entry);
  setArr(doc, p, list);
  return true;
}

export function removeComponent(
  doc: YamlDocument,
  viewId: string,
  groupId: string,
  index: number,
): void {
  const p = compsPath(doc, viewId, groupId);
  if (!p) return;
  const list = arr(doc.get(p)).slice();
  if (index < 0 || index >= list.length) return;
  list.splice(index, 1);
  setArr(doc, p, list);
}

export function moveComponent(
  doc: YamlDocument,
  viewId: string,
  fromGroup: string,
  fromIndex: number,
  toGroup: string,
  toIndex: number,
): boolean {
  const pf = compsPath(doc, viewId, fromGroup);
  const pt = compsPath(doc, viewId, toGroup);
  if (!pf || !pt) return false;
  const src = arr(doc.get(pf)).slice();
  if (fromIndex < 0 || fromIndex >= src.length) return false;
  const [entry] = src.splice(fromIndex, 1);
  if (fromGroup === toGroup) {
    const at = Math.max(
      0,
      Math.min(toIndex > fromIndex ? toIndex - 1 : toIndex, src.length),
    );
    src.splice(at, 0, entry);
    setArr(doc, pf, src);
  } else {
    const dst = arr(doc.get(pt)).slice();
    const at = Math.max(0, Math.min(toIndex, dst.length));
    dst.splice(at, 0, entry);
    setArr(doc, pf, src);
    setArr(doc, pt, dst);
  }
  return true;
}

// ============ Вкладки панели / страницы ============
export function attachTab(
  doc: YamlDocument,
  viewId: string,
  cardId: string,
  tabRef: string,
  index?: number,
): boolean {
  const b = viewBase(doc, viewId);
  const ci = cardIdx(doc, viewId, cardId);
  if (!b || ci < 0 || !tabRef) return false;
  const p = [...b, "views", ci, "tabs"];
  const list = arr(doc.get(p)).slice();
  if (list.some((e: any) => str(e?.tab) === tabRef)) return false;
  const at =
    index === undefined
      ? list.length
      : Math.max(0, Math.min(index, list.length));
  list.splice(at, 0, { tab: tabRef });
  setArr(doc, p, list);
  // page: block и tabs взаимоисключающие
  if (str(doc.get([...b, "views", ci, "type"])) === "page") {
    (doc.doc as any).deleteIn([...b, "views", ci, "block"] as any);
  }
  return true;
}
export function removeTab(
  doc: YamlDocument,
  viewId: string,
  cardId: string,
  index: number,
): void {
  const b = viewBase(doc, viewId);
  const ci = cardIdx(doc, viewId, cardId);
  if (!b || ci < 0) return;
  const p = [...b, "views", ci, "tabs"];
  const list = arr(doc.get(p)).slice();
  if (index >= 0 && index < list.length) {
    list.splice(index, 1);
    setArr(doc, p, list);
  }
}
export function moveTab(
  doc: YamlDocument,
  viewId: string,
  cardId: string,
  from: number,
  to: number,
): void {
  const b = viewBase(doc, viewId);
  const ci = cardIdx(doc, viewId, cardId);
  if (!b || ci < 0) return;
  const p = [...b, "views", ci, "tabs"];
  const list = arr(doc.get(p)).slice();
  if (from < 0 || from >= list.length) return;
  const [e] = list.splice(from, 1);
  list.splice(
    Math.max(0, Math.min(to > from ? to - 1 : to, list.length)),
    0,
    e,
  );
  setArr(doc, p, list);
}
export function setCardForm(
  doc: YamlDocument,
  viewId: string,
  cardId: string,
  formRef: string,
): void {
  const b = viewBase(doc, viewId);
  const ci = cardIdx(doc, viewId, cardId);
  if (!b || ci < 0) return;
  doc.set([...b, "views", ci, "form"], formRef);
}
export function setPageBlock(
  doc: YamlDocument,
  viewId: string,
  cardId: string,
  blockRef: string,
): void {
  const b = viewBase(doc, viewId);
  const ci = cardIdx(doc, viewId, cardId);
  if (!b || ci < 0) return;
  doc.set([...b, "views", ci, "block"], blockRef);
  (doc.doc as any).deleteIn([...b, "views", ci, "tabs"] as any);
}

// ============ Создание узлов ============
export function createGroup(
  doc: YamlDocument,
  viewId: string,
  type: string,
): string | null {
  const b = viewBase(doc, viewId);
  if (!b) return null;
  const used = new Set(
    arr(doc.get([...b, "groups"]))
      .map((g: any) => str(g?.id))
      .filter(Boolean),
  );
  const id = uid(`${type}_${used.size + 1}`, used);
  const node: Record<string, unknown> = { id, type, components: [] };
  if (type === "block") node.layout = { direction: "column" };
  doc.appendToArray([...b, "groups"], node);
  return id;
}
export function createAttributeWidget(
  doc: YamlDocument,
  viewId: string,
  attrId: string,
): string | null {
  const b = viewBase(doc, viewId);
  if (!b || !attrId) return null;
  const widgets = arr(doc.get([...b, "widgets"]));
  const existing = widgets.find(
    (w: any) =>
      str(w?.type) === "attribute" && low(w?.attribute) === low(attrId),
  );
  if (existing?.id) return str(existing.id);
  const used = new Set(widgets.map((w: any) => str(w?.id)).filter(Boolean));
  const id = uid(`attr_${attrId}`, used);
  doc.appendToArray([...b, "widgets"], {
    id,
    type: "attribute",
    attribute: attrId,
  });
  return id;
}

/** Материализация унаследованной группы/карточки в собственную форму (для редактирования). */
export function materialize(
  doc: YamlDocument,
  viewId: string,
  kind: "groups" | "views",
  node: any,
): void {
  const b = viewBase(doc, viewId);
  if (!b || !node?.id) return;
  const copy: any = { ...node };
  delete copy.inherited;
  delete copy._parentComponents;
  delete copy._inheritedComponents;
  const list = arr(doc.get([...b, kind]));
  const i = list.findIndex((x: any) => str(x?.id) === str(node.id));
  if (i >= 0) doc.set([...b, kind, i], copy);
  else doc.appendToArray([...b, kind], copy);
}

// ============ Квик-фикс полноты формы ============
export function fixMissingAttribute(
  doc: YamlDocument,
  viewId: string,
  cardId: string,
  attrId: string,
  currentDomain?: string,
  modelIndex?: any,
): string | null {
  const b = viewBase(doc, viewId);
  if (!b) return null;
  // Прямой вызов, не useMemo: хендлер исполняется из commit() по клику,
  // хуки React здесь недопустимы (Invalid hook call).
  const rv = resolveView(doc, viewId, currentDomain, modelIndex);
  let card = rv.cards.get(cardId);
  if (!card) return null;
  if (card.inherited) {
    materialize(doc, viewId, "views", card);
    card = { ...card, inherited: false };
  }
  let formId = localId(card.form, currentDomain);
  let form = formId ? rv.groups.get(formId) : null;
  if (!form) {
    const used = new Set(
      arr(doc.get([...b, "groups"]))
        .map((g: any) => str(g?.id))
        .filter(Boolean),
    );
    formId = uid(`forms_${cardId}`, used);
    doc.appendToArray([...b, "groups"], {
      id: formId,
      type: "form",
      components: [],
    });
    setCardForm(doc, viewId, cardId, formId);
  } else if (form.inherited) {
    materialize(doc, viewId, "groups", form);
  }
  const widgetId = createAttributeWidget(doc, viewId, attrId);
  if (!widgetId) return null;
  const fresh = resolveView(doc, viewId, currentDomain);
  const freshForm = fresh.groups.get(formId);
  const present = expandComponents(freshForm, fresh, currentDomain).some(
    (c) => c.kind === "widget" && c.ref === widgetId,
  );
  if (!present) addComponent(doc, viewId, formId, "widget", widgetId);
  return widgetId;
}

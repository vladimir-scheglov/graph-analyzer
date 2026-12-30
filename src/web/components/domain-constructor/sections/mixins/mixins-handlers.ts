import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema, MixinViewType } from "../../types";
import { addView, updateViewPath } from "../views/views-handlers";

export function findMixinIndex(doc: YamlDocument, id: string): number {
  const arr = doc.get(["mixins"]);
  if (!Array.isArray(arr)) return -1;
  return arr.findIndex((m: any) => m && m.id === id);
}

export function addMixin(
  doc: YamlDocument,
  data: { id: string; type: "linkage" | "view"; name?: string; weight?: number },
): void {
  const arr = doc.get(["mixins"]);
  const idx = Array.isArray(arr) ? arr.length : 0;
  // Пустые ссылки не пишем — zod требует min(1); валидация подскажет заполнить.
  doc.set(["mixins", idx], {
    id: data.id,
    ...(data.name ? { name: data.name } : {}),
    type: data.type,
    ...(data.weight !== undefined ? { weight: data.weight } : {}),
    useForChild: true,
    views: [],
  });
}

export function duplicateMixin(doc: YamlDocument, id: string): string | null {
  const idx = findMixinIndex(doc, id);
  if (idx < 0) return null;
  const raw = doc.get(["mixins", idx]) as Record<string, unknown> | undefined;
  if (!raw) return null;
  const arr = doc.get(["mixins"]) as any[];
  const ids = new Set(arr.map((m) => m?.id).filter(Boolean));
  // DataDefinitionId: max 30 символов (zod) — обрезаем вместе с суффиксом.
  let nid = `${id}Copy`.slice(0, 30);
  let n = 2;
  while (ids.has(nid)) {
    const suffix = `Copy${n++}`;
    nid = id.slice(0, 30 - suffix.length) + suffix;
  }
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  doc.set(["mixins", arr.length], copy);
  return nid;
}

/** Переименование с обновлением ссылок mixinFqid в подключениях представлений. */
export function renameMixin(doc: YamlDocument, id: string, newId: string, domainId: string): number {
  const idx = findMixinIndex(doc, id);
  if (idx < 0 || id === newId) return 0;
  doc.set(["mixins", idx, "id"], newId);
  const oldFqid = `${domainId}/${id}`.toLowerCase();
  const newFqid = `${domainId}/${newId}`;
  let updated = 0;
  const views = doc.get(["views"]);
  if (!Array.isArray(views)) return updated;
  views.forEach((v: any, vi: number) => {
    const attachments = v?.mixins;
    if (!Array.isArray(attachments)) return;
    attachments.forEach((a: any, ai: number) => {
      const ref = String(a?.mixinFqid ?? "");
      if (ref === id || ref.toLowerCase() === oldFqid) {
        doc.set(["views", vi, "mixins", ai, "mixinFqid"], ref.includes("/") ? newFqid : newId);
        updated++;
      }
    });
  });
  return updated;
}

export function updateMixinField(
  doc: YamlDocument,
  id: string,
  field: string,
  value: unknown,
): void {
  const idx = findMixinIndex(doc, id);
  if (idx < 0) return;
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(["mixins", idx, field] as any);
  } else {
    doc.set(["mixins", idx, field], value);
  }
}

/** Смена типа примеси с приведением поля entity к нужной форме. */
export function setMixinType(doc: YamlDocument, id: string, type: 'linkage' | 'view'): void {
  const idx = findMixinIndex(doc, id);
  if (idx < 0) return;
  const cur = doc.get(['mixins', idx]) as Record<string, any> | undefined;
  if (!cur || cur.type === type) return;
  doc.set(['mixins', idx, 'type'], type);
  if (type === 'linkage') {
    const prev = typeof cur.entity === 'string' ? cur.entity : '';
    doc.set(['mixins', idx, 'entity'], { ...(prev ? { to: prev } : {}) });
  } else {
    const e = cur.entity as { from?: string; to?: string } | undefined;
    if (e?.to) doc.set(['mixins', idx, 'entity'], e.to);
    else doc.doc.deleteIn(['mixins', idx, 'entity'] as any);
    doc.doc.deleteIn(['mixins', idx, 'linkage'] as any);
    doc.doc.deleteIn(['mixins', idx, 'showMixinInHistory'] as any);
  }
}

export function removeMixinName(doc: YamlDocument, id: string): void {
  const idx = findMixinIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(['mixins', idx, 'name'] as any);
}

export function updateMixinEntity(
  doc: YamlDocument,
  id: string,
  side: "from" | "to",
  entityFqid: string,
): void {
  const idx = findMixinIndex(doc, id);
  if (idx < 0) return;
  doc.set(["mixins", idx, "entity", side], entityFqid);
}

export function deleteMixin(doc: YamlDocument, id: string): void {
  const idx = findMixinIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["mixins", idx] as any);
}

export function addMixinView(doc: YamlDocument, mixinId: string, type: MixinViewType = "panel"): string {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return "";
  const views = doc.get(["mixins", idx, "views"]);
  const list = Array.isArray(views) ? views : [];
  const ids = new Set(list.map((v: any) => v?.id).filter(Boolean));
  let vid = `${type}View`;
  let n = 1;
  while (ids.has(vid)) vid = `${type}View${n++}`;
  doc.set(["mixins", idx, "views", list.length], {
    id: vid,
    type,
    to: {},
    change: { add: {} },
  });
  return vid;
}

export function removeMixinView(
  doc: YamlDocument,
  mixinId: string,
  i: number,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  doc.doc.deleteIn(["mixins", idx, "views", i] as any);
}

export function updateMixinViewField(
  doc: YamlDocument,
  mixinId: string,
  i: number,
  path: readonly (string | number)[],
  value: unknown,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  doc.set(["mixins", idx, "views", i, ...path], value);
}

export function validateMixinId(id: string): string | null {
  if (!id) return "ID обязателен";
  if (id.length > 30) return "Не более 30 символов (Data ID)";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id))
    return "Латинские буквы, цифры и _, начиная с буквы";
  return null;
}

// ============ Расширенный редактор views[i] ============

export function setMixinViewType(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  newType: 'panel' | 'tab' | 'form' | 'list' | 'page',
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;

  const v = doc.get(['mixins', idx, 'views', viewIdx]) as Record<string, unknown>;
  if (!v) return;

  // Пересобираем структуру под новый тип (пустые ссылки не пишем).
  const base: Record<string, unknown> = {
    id: v.id,
    type: newType,
    to: {},
    change: { add: {} },
  };
  if (v.fromView) base.fromView = v.fromView;
  doc.set(['mixins', idx, 'views', viewIdx], base);
}

export function setFromView(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  fromView: string,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  if (!fromView) {
    doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'fromView'] as any);
  } else {
    doc.set(['mixins', idx, 'views', viewIdx, 'fromView'], fromView);
  }
}

// ============ change.add ============

export function addChangeAddArrayItem(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components',
  initial: Record<string, unknown>,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const arr = doc.get(['mixins', idx, 'views', viewIdx, 'change', 'add', field]);
  const i = Array.isArray(arr) ? arr.length : 0;
  doc.set(['mixins', idx, 'views', viewIdx, 'change', 'add', field, i], initial);
}

export function removeChangeAddArrayItem(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components',
  i: number,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'change', 'add', field, i] as any);
}

export function updateChangeAddArrayItem(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components',
  i: number,
  itemField: string,
  value: unknown,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  doc.set(['mixins', idx, 'views', viewIdx, 'change', 'add', field, i, itemField], value);
}

export function setChangeAddScalar(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'form' | 'list' | 'block',
  value: string,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  if (!value) {
    doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'change', 'add', field] as any);
  } else {
    doc.set(['mixins', idx, 'views', viewIdx, 'change', 'add', field], value);
  }
}

// ============ change.delete ============

export function addChangeDeleteItem(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components' | 'columns',
  initial: Record<string, unknown>,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const arr = doc.get(['mixins', idx, 'views', viewIdx, 'change', 'delete', field]);
  const i = Array.isArray(arr) ? arr.length : 0;
  doc.set(['mixins', idx, 'views', viewIdx, 'change', 'delete', field, i], initial);
}

export function removeChangeDeleteItem(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components' | 'columns',
  i: number,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'change', 'delete', field, i] as any);
}

export function updateChangeDeleteItem(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components' | 'columns',
  i: number,
  itemField: string,
  value: unknown,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  doc.set(['mixins', idx, 'views', viewIdx, 'change', 'delete', field, i, itemField], value);
}

// ============ replace ============

export function setReplaceScalar(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  field: 'block' | 'form' | 'list',
  value: string,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  if (!value) {
    doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'replace', field] as any);
  } else {
    doc.set(['mixins', idx, 'views', viewIdx, 'replace', field], value);
  }
}

// ============ position ============

export function setChangeAddPosition(
  doc: YamlDocument,
  mixinId: string,
  viewIdx: number,
  position: { type?: string; after?: any } | undefined,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  if (!position) {
    doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'change', 'add', 'position'] as any);
    return;
  }
  doc.set(['mixins', idx, 'views', viewIdx, 'change', 'add', 'position'], position);
}

// ============ Вложенные группы add (tabs / menu / actionPanel) ============
// Платформа: add.tabs = { tabs: [{tab}], position }, add.menu = { menu: [{action}], position },
// add.actionPanel = { actionPanel: [{widget}], position }.

export type NestedAddGroup = 'tabs' | 'menu' | 'actionPanel';

const NESTED_KEY: Record<NestedAddGroup, string> = {
  tabs: 'tab', menu: 'action', actionPanel: 'widget',
};

export function addNestedAddItem(
  doc: YamlDocument, mixinId: string, viewIdx: number,
  group: NestedAddGroup, item: Record<string, unknown>,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const base: YamlPath = ['mixins', idx, 'views', viewIdx, 'change', 'add', group];
  const inner = doc.get([...base, group]);
  const i = Array.isArray(inner) ? inner.length : 0;
  doc.set([...base, group, i], item);
}

export function removeNestedAddItem(
  doc: YamlDocument, mixinId: string, viewIdx: number,
  group: NestedAddGroup, i: number,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const base: YamlPath = ['mixins', idx, 'views', viewIdx, 'change', 'add', group];
  doc.doc.deleteIn([...base, group, i] as any);
  const inner = doc.get([...base, group]);
  if (Array.isArray(inner) && inner.length === 0) {
    doc.doc.deleteIn([...base] as any);
  }
}

export function updateNestedAddItem(
  doc: YamlDocument, mixinId: string, viewIdx: number,
  group: NestedAddGroup, i: number, field: string, value: unknown,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const p: YamlPath = ['mixins', idx, 'views', viewIdx, 'change', 'add', group, group, i, field];
  if (value === undefined || value === null || value === '') doc.doc.deleteIn(p as any);
  else doc.set(p, value);
}

export function setNestedAddPosition(
  doc: YamlDocument, mixinId: string, viewIdx: number,
  group: NestedAddGroup, position: { type: string; after?: string } | undefined,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const p: YamlPath = ['mixins', idx, 'views', viewIdx, 'change', 'add', group, 'position'];
  if (!position) doc.doc.deleteIn(p as any);
  else doc.set(p, position);
}

export function nestedAddKey(group: NestedAddGroup): string {
  return NESTED_KEY[group];
}

// ============ replace: массивы (tabs / menu / actionPanel / components) ============

export function addReplaceItem(
  doc: YamlDocument, mixinId: string, viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components',
  initial: Record<string, unknown>,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const arr = doc.get(['mixins', idx, 'views', viewIdx, 'replace', field]);
  const i = Array.isArray(arr) ? arr.length : 0;
  doc.set(['mixins', idx, 'views', viewIdx, 'replace', field, i], initial);
}

export function removeReplaceItem(
  doc: YamlDocument, mixinId: string, viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components', i: number,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'replace', field, i] as any);
  const arr = doc.get(['mixins', idx, 'views', viewIdx, 'replace', field]);
  if (Array.isArray(arr) && arr.length === 0) {
    doc.doc.deleteIn(['mixins', idx, 'views', viewIdx, 'replace', field] as any);
  }
}

export function updateReplaceItem(
  doc: YamlDocument, mixinId: string, viewIdx: number,
  field: 'tabs' | 'menu' | 'actionPanel' | 'components',
  i: number, itemField: string, value: unknown,
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const p: YamlPath = ['mixins', idx, 'views', viewIdx, 'replace', field, i, itemField];
  if (value === undefined || value === null || value === '') doc.doc.deleteIn(p as any);
  else doc.set(p, value);
}

/** change и replace взаимоисключающие (zod superRefine). */
export function setMixinViewMode(
  doc: YamlDocument, mixinId: string, viewIdx: number, mode: 'change' | 'replace',
): void {
  const idx = findMixinIndex(doc, mixinId);
  if (idx < 0) return;
  const base: YamlPath = ['mixins', idx, 'views', viewIdx];
  if (mode === 'change') {
    doc.doc.deleteIn([...base, 'replace'] as any);
    if (!doc.get([...base, 'change'])) doc.set([...base, 'change'], { add: {} });
  } else {
    doc.doc.deleteIn([...base, 'change'] as any);
    if (!doc.get([...base, 'replace'])) doc.set([...base, 'replace'], {});
  }
}

// ============ Использования / экспорт ============

export interface MixinUsage {
  viewId: string;
  viewLabel?: string;
  viewType: string;
  attachmentId?: string;
}

export function findMixinUsages(schema: DomainSchema, id: string, mixinDomainId?: string): MixinUsage[] {
  const out: MixinUsage[] = [];
  // FQID примеси строится по домену её объявления (не по домену схемы поиска):
  // кросс-доменная примесь подключается в представлении чужого домена по FQID.
  const fqid = `${mixinDomainId ?? schema.metadata.id}/${id}`.toLowerCase();
  for (const v of schema.views ?? []) {
    for (const a of (v as any).mixins ?? []) {
      const ref = String(a?.mixinFqid ?? '');
      if (ref === id || ref.toLowerCase() === fqid) {
        out.push({ viewId: v.id, viewLabel: v.label, viewType: v.type, attachmentId: a?.id });
      }
    }
  }
  return out;
}

export function exportMixinYaml(doc: YamlDocument, id: string): string {
  const i = findMixinIndex(doc, id);
  if (i < 0) return "";
  const path: YamlPath = ["mixins", i];
  const node = doc.getNode(path) as { clone?: () => unknown } | null | undefined;
  if (!node) return "";
  try {
    const clone = typeof node.clone === "function" ? node.clone() : node;
    return new Document(clone as never).toString({ lineWidth: 0, indent: 2 }).replace(/\s+$/, "");
  } catch {
    try {
      return new Document(doc.get(path) as never).toString({ lineWidth: 0, indent: 2 }).replace(/\s+$/, "");
    } catch {
      return "";
    }
  }
}

/**
 * Генерирует исходное представление-заготовку (isMixin) для примеси: форма
 * сущности с вкладкой и виджетами атрибутов (kind=entity) либо список с
 * колонками (kind=list). Возвращает id созданного представления.
 */
export function generateSourceView(
  doc: YamlDocument,
  schema: DomainSchema,
  sourceEntity: string,
  kind: "entity" | "list",
): string | null {
  if (!sourceEntity) return null;
  const local = sourceEntity.includes("/") ? sourceEntity.split("/").slice(1).join("/") : sourceEntity;
  // Атрибуты сущности с учётом наследования.
  const attrs: string[] = [];
  const seen = new Set<string>();
  let cur: string | undefined = local;
  while (cur && !seen.has(cur.toLowerCase())) {
    seen.add(cur.toLowerCase());
    const e = schema.entities.find((x) => x.id.toLowerCase() === cur!.toLowerCase());
    if (!e) break;
    for (const a of (e as any).attributes ?? []) if (a?.id && !attrs.includes(a.id)) attrs.push(a.id);
    const inh = (e as any).inherits ? String((e as any).inherits) : undefined;
    cur = inh ? (inh.includes("/") ? inh.split("/").slice(1).join("/") : inh) : undefined;
  }
  const usedViews = new Set((schema.views ?? []).map((v) => v.id));
  const uid = (base: string) => { let id = base; let n = 2; while (usedViews.has(id)) id = `${base}${n++}`; usedViews.add(id); return id; };
  const slug = local.replace(/[^A-Za-z0-9_]/g, "") || "source";

  if (kind === "list") {
    const id = uid(`lists_source_${slug}`);
    addView(doc, { id, type: "list", entity: local, label: `Источник: ${local}`, extra: { isMixin: true } });
    updateViewPath(doc, id, ["table", "columns"], attrs.slice(0, 8).map((a) => ({ id: a, attribute: a })));
    return id;
  }
  const id = uid(`source_${slug}`);
  addView(doc, { id, type: "entity", entity: local, label: `Источник: ${local}`, extra: { isMixin: true } });
  const widgets = attrs.slice(0, 12).map((a) => ({ id: `editors_${a}`, type: "attribute", attribute: a }));
  updateViewPath(doc, id, ["widgets"], widgets);
  updateViewPath(doc, id, ["groups"], [{ id: `tabs_${slug}`, type: "tab", label: "Источник", components: widgets.map((w) => ({ widget: w.id })) }]);
  return id;
}
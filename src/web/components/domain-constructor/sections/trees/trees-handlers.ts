import { isSeq } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import { uniqueId } from "../entities/entity-utils";
import { rewriteKeyRefs } from "../rename-refs";
import { noteStructuralMutation } from "../../perf/fast-commit";
import {
  isInside,
  nodeDocPath,
  pathKey,
  shortRef,
  type NodePath,
  type TreeType,
} from "./tree-model";

// ============ toolkit ============
const arr = (doc: YamlDocument, path: YamlPath): any[] => {
  const v = doc.get(path);
  return Array.isArray(v) ? v : [];
};
const plain = (v: unknown): any => JSON.parse(JSON.stringify(v ?? null));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function push(doc: YamlDocument, path: YamlPath, item: unknown): number {
  let node = doc.getNode(path);
  if (node !== undefined && !isSeq(node)) {
    doc.set(path, []);
    node = doc.getNode(path);
  }
  const i = isSeq(node) ? node.items.length : 0;
  doc.set([...path, i], item);
  return i;
}

function moveInSeq(
  doc: YamlDocument,
  path: YamlPath,
  from: number,
  to: number,
): void {
  const node = doc.getNode(path);
  if (!isSeq(node)) return;
  const len = node.items.length;
  if (from < 0 || from >= len || to < 0 || to >= len || from === to) return;
  const [item] = node.items.splice(from, 1);
  node.items.splice(to, 0, item);
  noteStructuralMutation(doc, path);
}

function setOrDelete(doc: YamlDocument, path: YamlPath, value: unknown): void {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  ) {
    doc.doc.deleteIn(path as any);
  } else doc.set(path, value);
}

export function findTreeIndex(doc: YamlDocument, id: string): number {
  return arr(doc, ["trees"]).findIndex((t) => t?.id === id);
}

const base = (doc: YamlDocument, treeId: string): YamlPath | null => {
  const i = findTreeIndex(doc, treeId);
  return i < 0 ? null : ["trees", i];
};

const nodePath = (
  doc: YamlDocument,
  treeId: string,
  p: NodePath,
): YamlPath | null => {
  const i = findTreeIndex(doc, treeId);
  if (i < 0) return null;
  const full = nodeDocPath(i, p);
  if (doc.get(full) === undefined) return null;
  return full;
};

// ============ Дерево ============
export function addTree(
  doc: YamlDocument,
  data: {
    id: string;
    entity: string;
    name?: string;
    type?: TreeType;
    maxDepth?: number;
    hierarchy?: Record<string, unknown>;
  },
): void {
  const node: Record<string, unknown> = {
    id: data.id,
    ...(data.name ? { name: data.name } : {}),
    ...(data.type && data.type !== "ordinary" ? { type: data.type } : {}),
    ...(data.maxDepth ? { maxDepth: data.maxDepth } : {}),
    hierarchy: data.hierarchy ?? { entity: data.entity, children: [] },
  };
  push(doc, ["trees"], node);
}

export function updateTreeField(
  doc: YamlDocument,
  treeId: string,
  field: string,
  value: unknown,
): void {
  const b = base(doc, treeId);
  if (b) setOrDelete(doc, [...b, field], value);
}

export function updateRootEntity(
  doc: YamlDocument,
  treeId: string,
  entity: string,
): void {
  const b = base(doc, treeId);
  if (b) doc.set([...b, "hierarchy", "entity"], entity);
}

/** Переименование дерева с обновлением всех ссылок в схеме. */
export function renameTree(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): number {
  const b = base(doc, oldId);
  if (!b || oldId === newId) return 0;
  const domainId = String(doc.get(["id"]) ?? "");
  const oldFq = `${domainId}/${oldId}`.toLowerCase();
  const newFq = `${domainId}/${newId}`;
  let n = 0;
  doc.set([...b, "id"], newId);

  const fix = (path: YamlPath): void => {
    const v = doc.get(path);
    if (typeof v !== "string") return;
    if (v === oldId) {
      doc.set(path, newId);
      n++;
      return;
    }
    if (v.toLowerCase() === oldFq) {
      doc.set(path, newFq);
      n++;
    }
  };

  const fixStr = (v: string): string | null => {
    if (v === oldId) return newId;
    if (v.toLowerCase() === oldFq) return newFq;
    return null;
  };
  // Представления рекурсивно: tree представления, виджеты, control колонок,
  // вложенные карточки. Примеси: to.tree и виджеты внутри mixin-views.
  n += rewriteKeyRefs(doc, ["views"], ["tree"], fixStr);
  n += rewriteKeyRefs(doc, ["mixins"], ["tree"], fixStr);
  return n;
}

export function deleteTree(doc: YamlDocument, treeId: string): void {
  const b = base(doc, treeId);
  if (b) doc.doc.deleteIn(b as any);
}

export function duplicateTree(
  doc: YamlDocument,
  treeId: string,
): string | null {
  const b = base(doc, treeId);
  if (!b) return null;
  const src = doc.get(b) as Record<string, unknown> | undefined;
  if (!src) return null;
  const used = new Set(
    arr(doc, ["trees"])
      .map((t) => t?.id)
      .filter(Boolean),
  );
  const newId = uniqueId(`${treeId}Copy`.slice(0, 30), used);
  const copy = plain(src);
  copy.id = newId;
  if (copy.name) copy.name = `${copy.name} (копия)`;
  push(doc, ["trees"], copy);
  return newId;
}

// ============ Узлы иерархии ============
export interface NewNodeData {
  entity: string;
  linkage?: string;
  side?: 1 | 2;
  maxInstances?: number;
  maxChildren?: number;
}

function buildNode(data: NewNodeData): Record<string, unknown> {
  const node: Record<string, unknown> = { entity: data.entity };
  if (data.linkage) node.linkage = data.linkage;
  if (data.side === 1 || data.side === 2) node.side = data.side;
  if (data.maxInstances) node.maxInstances = data.maxInstances;
  if (data.maxChildren) node.maxChildren = data.maxChildren;
  node.children = [];
  return node;
}

export function updateNodeField(
  doc: YamlDocument,
  treeId: string,
  p: NodePath,
  field: string,
  value: unknown,
): void {
  const full = nodePath(doc, treeId, p);
  if (!full) return;
  if (field === "entity" && p.length === 0) {
    setOrDelete(doc, full, value);
    return;
  }
  setOrDelete(doc, [...full, field], value);
}

export function addChildNode(
  doc: YamlDocument,
  treeId: string,
  parent: NodePath,
  data: NewNodeData,
): NodePath | null {
  const full = nodePath(doc, treeId, parent);
  if (!full) return null;
  const i = push(doc, [...full, "children"], buildNode(data));
  return [...parent, i];
}

export function appendBranch(
  doc: YamlDocument,
  treeId: string,
  parent: NodePath,
  steps: NewNodeData[],
): { created: number; lastPath: NodePath | null } {
  let cur = parent;
  let created = 0;
  let lastPath: NodePath | null = null;
  for (const step of steps) {
    const next = addChildNode(doc, treeId, cur, step);
    if (!next) break;
    cur = next;
    lastPath = next;
    created++;
  }
  return { created, lastPath };
}

export function removeNode(
  doc: YamlDocument,
  treeId: string,
  p: NodePath,
): void {
  if (!p.length) return;
  const full = nodePath(doc, treeId, p);
  if (!full) return;
  const parentPath = full.slice(0, -1);
  const list = arr(doc, parentPath);
  if (list.length <= 1) doc.doc.deleteIn(parentPath as any);
  else doc.doc.deleteIn(full as any);
}

export function reorderNode(
  doc: YamlDocument,
  treeId: string,
  p: NodePath,
  direction: -1 | 1,
): boolean {
  if (!p.length) return false;
  const full = nodePath(doc, treeId, p);
  if (!full) return false;
  const seqPath = full.slice(0, -1);
  const seq = doc.getNode(seqPath);
  if (!isSeq(seq)) return false;
  const from = p[p.length - 1];
  const to = from + direction;
  if (to < 0 || to >= seq.items.length) return false;
  moveInSeq(doc, seqPath, from, to);
  return true;
}

/** Перенос ветки к другому родителю. Возвращает новый путь узла. */
export function moveNode(
  doc: YamlDocument,
  treeId: string,
  from: NodePath,
  toParent: NodePath,
  index = -1,
): NodePath | null {
  const b = base(doc, treeId);
  if (!b || !from.length) return null;
  if (isInside(from, toParent)) return null;

  const h = plain(doc.get([...b, "hierarchy"]));
  if (!h) return null;
  const at = (p: NodePath): any => p.reduce((n: any, i) => kids(n)[i], h);
  const kids = (n: any): any[] => {
    if (!Array.isArray(n.children)) n.children = [];
    return n.children;
  };

  const target = at(toParent);
  const srcParent = at(from.slice(0, -1));
  const srcKids = kids(srcParent);
  const fromIdx = from[from.length - 1];
  if (!srcKids[fromIdx]) return null;
  const [moved] = srcKids.splice(fromIdx, 1);
  if (srcKids.length === 0 && from.length > 0) delete srcParent.children;

  const targetKids = kids(target);
  const at2 =
    index < 0 ? targetKids.length : clamp(index, 0, targetKids.length);
  targetKids.splice(at2, 0, moved);

  doc.set([...b, "hierarchy"], h);

  const find = (node: any, p: NodePath): NodePath | null => {
    if (node === moved) return p;
    const list = Array.isArray(node.children) ? node.children : [];
    for (let i = 0; i < list.length; i++) {
      const r = find(list[i], [...p, i]);
      if (r) return r;
    }
    return null;
  };
  return find(h, []);
}

export function duplicateSubtree(
  doc: YamlDocument,
  treeId: string,
  p: NodePath,
): NodePath | null {
  if (!p.length) return null;
  const full = nodePath(doc, treeId, p);
  if (!full) return null;
  const src = doc.get(full);
  if (!src) return null;
  const parentPath = full.slice(0, -1);
  const list = arr(doc, parentPath);
  const idx = p[p.length - 1];
  const next = [...list.slice(0, idx + 1), plain(src), ...list.slice(idx + 1)];
  doc.set(parentPath, next);
  return [...p.slice(0, -1), idx + 1];
}

/** Автоподбор стороны связи для узлов с известными родителем и потомком. */
export function applySides(
  doc: YamlDocument,
  treeId: string,
  items: Array<{ path: NodePath; side: 1 | 2 | undefined }>,
): number {
  let n = 0;
  for (const it of items) {
    const full = nodePath(doc, treeId, it.path);
    if (!full) continue;
    const cur = doc.get([...full, "side"]);
    if (cur === it.side) continue;
    setOrDelete(doc, [...full, "side"], it.side);
    n++;
  }
  return n;
}

// ============ Сортировка ============
export function addSortingRule(
  doc: YamlDocument,
  treeId: string,
  entity?: string,
  attributes: string[] = [],
): string | null {
  const b = base(doc, treeId);
  if (!b) return null;
  const rules = arr(doc, [...b, "sorting"]);
  const used = new Set(rules.map((r) => r?.id).filter(Boolean));
  const id = uniqueId(`sort${rules.length + 1}`, used);
  push(doc, [...b, "sorting"], {
    id,
    by: entity
      ? [
          {
            entity,
            by: attributes.map((a) => ({ attribute: a, direction: "asc" })),
          },
        ]
      : [],
  });
  return id;
}

export function removeSortingRule(
  doc: YamlDocument,
  treeId: string,
  i: number,
): void {
  const b = base(doc, treeId);
  if (!b) return;
  if (arr(doc, [...b, "sorting"]).length <= 1)
    doc.doc.deleteIn([...b, "sorting"] as any);
  else doc.doc.deleteIn([...b, "sorting", i] as any);
}

export function moveSortingRule(
  doc: YamlDocument,
  treeId: string,
  from: number,
  to: number,
): void {
  const b = base(doc, treeId);
  if (b) moveInSeq(doc, [...b, "sorting"], from, to);
}

export function updateSortingRuleField(
  doc: YamlDocument,
  treeId: string,
  i: number,
  field: string,
  value: unknown,
): void {
  const b = base(doc, treeId);
  if (b) setOrDelete(doc, [...b, "sorting", i, field], value);
}

export function addSortingEntity(
  doc: YamlDocument,
  treeId: string,
  i: number,
  entity: string,
  attributes: string[] = [],
): void {
  const b = base(doc, treeId);
  if (!b || !entity) return;
  push(doc, [...b, "sorting", i, "by"], {
    entity,
    by: attributes.map((a) => ({ attribute: a, direction: "asc" })),
  });
}

export function removeSortingEntity(
  doc: YamlDocument,
  treeId: string,
  i: number,
  bi: number,
): void {
  const b = base(doc, treeId);
  if (!b) return;
  const list = arr(doc, [...b, "sorting", i, "by"]);
  if (list.length <= 1) doc.doc.deleteIn([...b, "sorting", i, "by"] as any);
  else doc.doc.deleteIn([...b, "sorting", i, "by", bi] as any);
}

export function addSortingAttribute(
  doc: YamlDocument,
  treeId: string,
  i: number,
  bi: number,
  attribute: string,
): void {
  const b = base(doc, treeId);
  if (!b || !attribute) return;
  push(doc, [...b, "sorting", i, "by", bi, "by"], {
    attribute,
    direction: "asc",
  });
}

export function removeSortingAttribute(
  doc: YamlDocument,
  treeId: string,
  i: number,
  bi: number,
  xi: number,
): void {
  const b = base(doc, treeId);
  if (!b) return;
  const list = arr(doc, [...b, "sorting", i, "by", bi, "by"]);
  if (list.length <= 1)
    doc.doc.deleteIn([...b, "sorting", i, "by", bi, "by"] as any);
  else doc.doc.deleteIn([...b, "sorting", i, "by", bi, "by", xi] as any);
}

export function updateSortingAttributeField(
  doc: YamlDocument,
  treeId: string,
  i: number,
  bi: number,
  xi: number,
  field: "attribute" | "direction",
  value: string,
): void {
  const b = base(doc, treeId);
  if (b) doc.set([...b, "sorting", i, "by", bi, "by", xi, field], value);
}

export function moveSortingAttribute(
  doc: YamlDocument,
  treeId: string,
  i: number,
  bi: number,
  from: number,
  to: number,
): void {
  const b = base(doc, treeId);
  if (b) moveInSeq(doc, [...b, "sorting", i, "by", bi, "by"], from, to);
}

/** Создание правил сортировки по всем сущностям дерева. */
export function autoFillSorting(
  doc: YamlDocument,
  treeId: string,
  plan: Array<{ entity: string; attributes: string[]; name: string }>,
): number {
  const b = base(doc, treeId);
  if (!b) return 0;
  const rules = arr(doc, [...b, "sorting"]);
  const used = new Set(rules.map((r) => r?.id).filter(Boolean));
  let created = 0;
  for (const p of plan) {
    if (!p.attributes.length) continue;
    const id = uniqueId(`sort${used.size + 1}`, used);
    used.add(id);
    push(doc, [...b, "sorting"], {
      id,
      name: p.name,
      by: [
        {
          entity: p.entity,
          by: p.attributes.map((a) => ({ attribute: a, direction: "asc" })),
        },
      ],
    });
    created++;
  }
  return created;
}

export { pathKey, shortRef };

import { isMap, isSeq } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import { noteStructuralMutation } from "../../perf/fast-commit";
import type { TransitiveLinkageJoin } from "../../types";
import { suggestId, uniqueId } from "../entities/entity-utils";
import { shortRef, type SearchMode } from "./transitive-model";

// ============ toolkit ============
const arr = (doc: YamlDocument, path: YamlPath): any[] => {
  const v = doc.get(path);
  return Array.isArray(v) ? v : [];
};

export function findTransitiveIndex(doc: YamlDocument, id: string): number {
  return arr(doc, ["transitiveLinkages"]).findIndex((t) => t?.id === id);
}

const base = (doc: YamlDocument, treeId: string): YamlPath | null => {
  const i = findTransitiveIndex(doc, treeId);
  return i < 0 ? null : ["transitiveLinkages", i];
};

/** Путь к звену по его id (уникален в пределах дерева). */
export function findJoinPath(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
): YamlPath | null {
  const b = base(doc, treeId);
  if (!b) return null;
  const walk = (listPath: YamlPath): YamlPath | null => {
    const list = arr(doc, listPath);
    for (let i = 0; i < list.length; i++) {
      const p: YamlPath = [...listPath, i];
      if (list[i]?.id === joinId) return p;
      const hit = walk([...p, "joins"]);
      if (hit) return hit;
    }
    return null;
  };
  return walk([...b, "joins"]);
}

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

const plain = (v: unknown): any => JSON.parse(JSON.stringify(v ?? null));

function collectIds(join: TransitiveLinkageJoin): string[] {
  const out = [join.id];
  for (const c of join.joins ?? []) out.push(...collectIds(c));
  return out;
}

function usedIds(doc: YamlDocument, treeId: string): Set<string> {
  const b = base(doc, treeId);
  const out = new Set<string>();
  if (!b) return out;
  const walk = (list: any[]) => {
    for (const j of list) {
      if (j?.id) out.add(String(j.id));
      walk(Array.isArray(j?.joins) ? j.joins : []);
    }
  };
  walk(arr(doc, [...b, "joins"]));
  return out;
}

// ============ Дерево ============
export function addTransitive(
  doc: YamlDocument,
  data: {
    id: string;
    entity: string;
    description?: string;
    joins?: Array<Record<string, unknown>>;
  },
): void {
  push(doc, ["transitiveLinkages"], {
    id: data.id,
    entity: data.entity,
    ...(data.description ? { description: data.description } : {}),
    joins: data.joins ?? [],
  });
}

export function updateTransitiveField(
  doc: YamlDocument,
  treeId: string,
  field: string,
  value: unknown,
): void {
  const b = base(doc, treeId);
  if (b) setOrDelete(doc, [...b, field], value);
}

export function renameTransitive(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): boolean {
  const b = base(doc, oldId);
  if (!b || oldId === newId) return false;
  doc.set([...b, "id"], newId);
  return true;
}

export function deleteTransitive(doc: YamlDocument, treeId: string): void {
  const b = base(doc, treeId);
  if (b) doc.doc.deleteIn(b as any);
}

export function validateTransitiveId(id: string): string | null {
  if (!id) return "Идентификатор обязателен";
  if (id.length > 30) return "Не более 30 символов";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id))
    return "Латиница, цифры и _; начинается с буквы";
  return null;
}

// ============ Звенья ============
export interface NewJoinData {
  id?: string;
  linkage: string;
  side?: 1 | 2;
  description?: string;
  search?: { enabled?: boolean; mode: SearchMode };
}

function buildJoin(
  doc: YamlDocument,
  treeId: string,
  data: NewJoinData,
): Record<string, unknown> {
  const used = usedIds(doc, treeId);
  const seed = data.id?.trim() || shortRef(data.linkage || "") || "join";
  const id = uniqueId(suggestId(seed, "camel", used, "join"), used);
  const node: Record<string, unknown> = { id, linkage: data.linkage };
  if (data.side) node.side = data.side;
  if (data.description) node.description = data.description;
  if (data.search)
    node.search = {
      enabled: data.search.enabled !== false,
      mode: data.search.mode,
    };
  return node;
}

export function addJoin(
  doc: YamlDocument,
  treeId: string,
  parentJoinId: string | null,
  data: NewJoinData,
): string | null {
  const b = base(doc, treeId);
  if (!b) return null;
  let listPath: YamlPath = [...b, "joins"];
  if (parentJoinId) {
    const p = findJoinPath(doc, treeId, parentJoinId);
    if (!p) return null;
    listPath = [...p, "joins"];
  }
  const node = buildJoin(doc, treeId, data);
  push(doc, listPath, node);
  return String(node.id);
}

/** Создаёт вложенную цепочку звеньев одним действием. */
export function appendChain(
  doc: YamlDocument,
  treeId: string,
  parentJoinId: string | null,
  steps: Array<{ linkage: string; side?: 1 | 2 }>,
  search?: SearchMode | null,
): { created: number; firstId: string | null; lastId: string | null } {
  const b = base(doc, treeId);
  if (!b) return { created: 0, firstId: null, lastId: null };
  let listPath: YamlPath = [...b, "joins"];
  if (parentJoinId) {
    const p = findJoinPath(doc, treeId, parentJoinId);
    if (!p) return { created: 0, firstId: null, lastId: null };
    listPath = [...p, "joins"];
  }
  let created = 0;
  let firstId: string | null = null;
  let lastId: string | null = null;
  for (const step of steps) {
    const node = buildJoin(doc, treeId, {
      linkage: step.linkage,
      side: step.side,
      ...(search ? { search: { enabled: true, mode: search } } : {}),
    });
    const i = push(doc, listPath, node);
    lastId = String(node.id);
    if (!firstId) firstId = lastId;
    created++;
    listPath = [...listPath, i, "joins"];
  }
  return { created, firstId, lastId };
}

export function updateJoinField(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
  field: string,
  value: unknown,
): void {
  const p = findJoinPath(doc, treeId, joinId);
  if (p) setOrDelete(doc, [...p, field], value);
}

export function setJoinSearch(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
  enabled: boolean,
  mode: SearchMode = "both",
): void {
  const p = findJoinPath(doc, treeId, joinId);
  if (!p) return;
  if (!enabled) doc.doc.deleteIn([...p, "search"] as any);
  else doc.set([...p, "search"], { enabled: true, mode });
}

export function setJoinSearchMode(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
  mode: SearchMode,
): void {
  const p = findJoinPath(doc, treeId, joinId);
  if (!p) return;
  const cur = (doc.get([...p, "search"]) as any) ?? {};
  doc.set([...p, "search"], { enabled: cur.enabled !== false, mode });
}

/** Поиск по всем звеньям дерева одним действием. */
export function setTreeSearch(
  doc: YamlDocument,
  treeId: string,
  enabled: boolean,
  mode: SearchMode = "both",
): number {
  const b = base(doc, treeId);
  if (!b) return 0;
  let n = 0;
  const walk = (listPath: YamlPath) => {
    const list = arr(doc, listPath);
    for (let i = 0; i < list.length; i++) {
      const p: YamlPath = [...listPath, i];
      if (enabled) doc.set([...p, "search"], { enabled: true, mode });
      else doc.doc.deleteIn([...p, "search"] as any);
      n++;
      walk([...p, "joins"]);
    }
  };
  walk([...b, "joins"]);
  return n;
}

// ============ Каскад ссылок на join ============
function rewriteJoinRefs(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): number {
  let n = 0;
  const walk = (node: unknown, path: YamlPath) => {
    if (node == null || path.length > 16) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i]));
      return;
    }
    if (typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if ((k === "join" || k === "joinId") && v === oldId) {
        doc.set([...path, k], newId);
        n++;
      }
      walk(v, [...path, k]);
    }
  };
  walk(doc.get(["views"]), ["views"]);
  walk(doc.get(["actions"]), ["actions"]);
  walk(doc.get(["mixins"]), ["mixins"]);
  return n;
}

export function renameJoin(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
  newId: string,
): number {
  if (joinId === newId) return 0;
  const p = findJoinPath(doc, treeId, joinId);
  if (!p) return 0;
  doc.set([...p, "id"], newId);
  return rewriteJoinRefs(doc, joinId, newId);
}

/** Пересобирает ID всех звеньев по целевым сущностям, обновляя ссылки. */
export function normalizeJoinIds(
  doc: YamlDocument,
  treeId: string,
  seeds: Array<{ id: string; seed: string }>,
): number {
  const used = new Set<string>();
  let changed = 0;
  for (const { id, seed } of seeds) {
    const next = uniqueId(suggestId(seed, "camel", used, "join"), used);
    used.add(next);
    if (next === id) continue;
    renameJoin(doc, treeId, id, next);
    changed++;
  }
  return changed;
}

// ============ Удаление / дублирование / перемещение ============
export function removeJoin(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
): void {
  const p = findJoinPath(doc, treeId, joinId);
  if (!p) return;
  const parent = p.slice(0, -1);
  const list = arr(doc, parent);
  if (list.length <= 1) doc.doc.deleteIn(parent as any);
  else doc.doc.deleteIn(p as any);
}

/** Пакетное удаление: потомки удаляются вместе с предками. */
export function removeJoins(
  doc: YamlDocument,
  treeId: string,
  joinIds: string[],
): number {
  const b = base(doc, treeId);
  if (!b) return 0;
  const drop = new Set(joinIds);
  const prune = (list: any[]): any[] =>
    list.filter((j) => {
      if (drop.has(j?.id)) return false;
      if (Array.isArray(j?.joins)) j.joins = prune(j.joins);
      return true;
    });
  const before = usedIds(doc, treeId).size;
  const next = prune(plain(arr(doc, [...b, "joins"])));
  if (next.length) doc.set([...b, "joins"], next);
  else doc.doc.deleteIn([...b, "joins"] as any);
  return before - usedIds(doc, treeId).size;
}

export function duplicateSubtree(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
): string | null {
  const p = findJoinPath(doc, treeId, joinId);
  if (!p) return null;
  const src = doc.get(p) as TransitiveLinkageJoin | undefined;
  if (!src) return null;
  const used = usedIds(doc, treeId);
  const clone = plain(src);
  const reid = (node: any): void => {
    const next = uniqueId(
      suggestId(String(node.id ?? "join"), "camel", used, "join"),
      used,
    );
    used.add(next);
    node.id = next;
    for (const c of node.joins ?? []) reid(c);
  };
  reid(clone);
  const parentPath = p.slice(0, -1);
  const index = Number(p[p.length - 1]);
  const list = arr(doc, parentPath);
  const next = [...list.slice(0, index + 1), clone, ...list.slice(index + 1)];
  doc.set(parentPath, next);
  return String(clone.id);
}

export function isDescendant(
  doc: YamlDocument,
  treeId: string,
  ancestorId: string,
  candidateId: string,
): boolean {
  const p = findJoinPath(doc, treeId, ancestorId);
  if (!p) return false;
  const src = doc.get(p) as TransitiveLinkageJoin | undefined;
  return !!src && collectIds(src).includes(candidateId);
}

/** Перенос звена (с поддеревом) к другому родителю и/или на другую позицию. */
export function moveJoin(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
  newParentId: string | null,
  index: number,
): boolean {
  const b = base(doc, treeId);
  if (!b) return false;
  const src = findJoinPath(doc, treeId, joinId);
  if (!src) return false;
  if (
    newParentId &&
    (newParentId === joinId || isDescendant(doc, treeId, joinId, newParentId))
  )
    return false;

  const srcSeq = doc.getNode(src.slice(0, -1));
  if (!isSeq(srcSeq)) return false;
  // Родительский узел держим по ссылке: индексы в путях могут сдвинуться
  // при вставке в тот же список (например, в корень перед исходным родителем).
  const srcParentNode = doc.getNode(src.slice(0, -2));

  // Цель резолвим ДО извлечения узла: при отказе ничего не мутировано.
  let targetPath: YamlPath = [...b, "joins"];
  if (newParentId) {
    const pp = findJoinPath(doc, treeId, newParentId);
    if (!pp) return false;
    targetPath = [...pp, "joins"];
  }

  const from = Number(src[src.length - 1]);
  const [node] = srcSeq.items.splice(from, 1);
  // Комментарий перед первым элементом хранится на коллекции — переносим
  // его на узел, чтобы он переехал вместе с поддеревом.
  if (from === 0 && srcSeq.commentBefore) {
    (node as any).commentBefore =
      srcSeq.commentBefore + ((node as any).commentBefore ? `\n${(node as any).commentBefore}` : "");
    srcSeq.commentBefore = undefined;
  }

  let targetSeq = doc.getNode(targetPath);
  if (!isSeq(targetSeq)) {
    doc.set(targetPath, []);
    targetSeq = doc.getNode(targetPath);
  }
  if (!isSeq(targetSeq)) {
    // Не теряем поддерево: возвращаем узел на исходную позицию.
    srcSeq.items.splice(from, 0, node);
    noteStructuralMutation(doc, [...b, "joins"]);
    return false;
  }
  const at = Math.max(0, Math.min(index, targetSeq.items.length));
  // Комментарий коллекции-цели принадлежит её первому элементу — при вставке
  // в начало возвращаем его прежнему первому узлу.
  if (at === 0 && targetSeq.commentBefore && targetSeq.items.length) {
    const first = targetSeq.items[0] as any;
    first.commentBefore =
      targetSeq.commentBefore + (first.commentBefore ? `\n${first.commentBefore}` : "");
    targetSeq.commentBefore = undefined;
  }
  targetSeq.items.splice(at, 0, node);
  // Опустевший ключ joins убираем только после успешного переноса.
  if (srcSeq.items.length === 0 && isMap(srcParentNode))
    srcParentNode.delete("joins");
  noteStructuralMutation(doc, [...b, "joins"]);
  return true;
}

export function reorderJoin(
  doc: YamlDocument,
  treeId: string,
  joinId: string,
  direction: -1 | 1,
): boolean {
  const p = findJoinPath(doc, treeId, joinId);
  if (!p) return false;
  const parentPath = p.slice(0, -1);
  const seq = doc.getNode(parentPath);
  if (!isSeq(seq)) return false;
  const from = Number(p[p.length - 1]);
  const to = from + direction;
  if (to < 0 || to >= seq.items.length) return false;
  const [item] = seq.items.splice(from, 1);
  seq.items.splice(to, 0, item);
  noteStructuralMutation(doc, parentPath);
  return true;
}

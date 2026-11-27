import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema, TreeSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";

import {
  allLinkages,
  entityChain,
  entityInfo,
  fqidOf,
  resolveLinkage,
  shortRef,
  type LinkageRef,
} from "../transitiveLinkages/transitive-model";

export {
  fqidOf,
  shortRef,
  resolveLinkage,
  entityInfo,
  entityChain,
  allLinkages,
};

export type { LinkageRef };

export type TreeType = "ordinary" | "orderable" | "multiparent";

export const TREE_TYPES: Array<{
  value: TreeType;
  label: string;
  glyph: string;
  hue: string;
  hint: string;
  details: string;
}> = [
  {
    value: "ordinary",
    label: "Обычное",
    glyph: "⌸",
    hue: "--ent-blue",
    hint: "Иерархия без изменения порядка",
    details:
      "Узлы нельзя перемещать вручную. Подходит для справочных и географических иерархий.",
  },
  {
    value: "orderable",
    label: "Упорядочиваемое",
    glyph: "⇅",
    hue: "--ent-teal",
    hint: "Порядок узлов меняет пользователь",
    details:
      "В представлении появляется упорядочивание узлов. Только этот тип поддерживает ordering в tree-view.",
  },
  {
    value: "multiparent",
    label: "Мультиродитель",
    glyph: "⋔",
    hue: "--ent-violet",
    hint: "Листовой узел в нескольких группах",
    details:
      "Допускает связи N–N и ровно один листовой тип сущности. Работает только в представлении «Каталог» (splitted), showLeaf недоступен.",
  },
];

export const typeMeta = (t: string) =>
  TREE_TYPES.find((x) => x.value === t) ?? TREE_TYPES[0];

/** Системные атрибуты, разрешённые в сортировке. */
export const SORTING_SYSTEM: Array<{
  id: string;
  name: string;
  dataType: string;
}> = [
  { id: "label", name: "Лейбл", dataType: "String" },
  { id: "entityName", name: "Название сущности", dataType: "String" },
  { id: "entityId", name: "Идентификатор сущности", dataType: "String" },
  { id: "domainId", name: "Идентификатор домена", dataType: "String" },
  { id: "createdAt", name: "Дата создания", dataType: "Timestamp" },
  { id: "createdBy", name: "Создал", dataType: "Reference" },
  { id: "updatedAt", name: "Дата изменения", dataType: "Timestamp" },
  { id: "updatedBy", name: "Изменил", dataType: "Reference" },
  { id: "version", name: "Версия объекта", dataType: "Integer" },
];
const SORTING_SYSTEM_IDS = new Set(SORTING_SYSTEM.map((s) => s.id));
const FORBIDDEN_SORTING = new Set(["id", "tenantId", "organizationId"]);

// ============ Пути узлов ============
/** Путь узла — цепочка индексов в children. [] — корень дерева. */
export type NodePath = number[];

export const pathKey = (p: NodePath): string =>
  p.length ? p.join("/") : "root";

export const parsePathKey = (k: string): NodePath =>
  !k || k === "root"
    ? []
    : k
        .split("/")
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 0);

export const nodeDocPath = (treeIdx: number, p: NodePath): YamlPath => [
  "trees",
  treeIdx,
  "hierarchy",
  ...p.flatMap((i) => ["children", i] as Array<string | number>),
];

export const isInside = (ancestor: NodePath, candidate: NodePath): boolean =>
  candidate.length >= ancestor.length &&
  ancestor.every((v, i) => candidate[i] === v);

// ============ Разрешённое дерево ============
export interface ResolvedTreeNode {
  path: NodePath;
  key: string;
  parentKey: string | null;
  parentEntityFqid: string | null;
  parentEntityName: string;
  depth: number;
  index: number;
  entityRef: string;
  entityFqid: string;
  entityName: string;
  entityKind: string;
  entityExists: boolean;
  linkageRef: string;
  linkage: LinkageRef | null;
  /** Сторона связи, на которой находится ТЕКУЩАЯ (дочерняя) сущность. По умолчанию 2. */
  childSide: 1 | 2;
  parentSide: 1 | 2;
  sideExplicit: boolean;
  /** Стороны связи точно совпадают с родителем и потомком. */
  matched: boolean;
  /** Совпадает через наследование — в деревьях это ошибка. */
  matchedViaInheritance: boolean;
  maxInstances?: number;
  maxChildren?: number;
  isLeaf: boolean;
  leafCount: number;
  children: ResolvedTreeNode[];
}

const kidsOf = (raw: any): any[] =>
  Array.isArray(raw?.children) ? raw.children : [];

function sidesMatch(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  linkage: LinkageRef,
  parentFqid: string,
  childFqid: string,
  childSide: 1 | 2,
): { matched: boolean; viaInheritance: boolean } {
  const parentSide = childSide === 1 ? 2 : 1;
  const lp = parentSide === 1 ? linkage.side1Fqid : linkage.side2Fqid;
  const lc = childSide === 1 ? linkage.side1Fqid : linkage.side2Fqid;
  const exact = lp === parentFqid && lc === childFqid;
  if (exact) return { matched: true, viaInheritance: false };
  const inh =
    entityChain(schema, modelIndex, parentFqid).includes(lp) &&
    entityChain(schema, modelIndex, childFqid).includes(lc);
  return { matched: false, viaInheritance: inh };
}

export function resolveTree(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TreeSchema,
): ResolvedTreeNode {
  const walk = (
    raw: any,
    path: NodePath,
    parentFqid: string | null,
    parentName: string,
    parentKey: string | null,
    index: number,
  ): ResolvedTreeNode => {
    const entityRef = String(raw?.entity ?? "");
    const entityFqid = fqidOf(schema, entityRef);
    const info = entityInfo(schema, modelIndex, entityFqid);
    const linkageRef = String(raw?.linkage ?? "");
    const linkage = linkageRef
      ? resolveLinkage(schema, modelIndex, linkageRef)
      : null;
    const childSide: 1 | 2 = raw?.side === 1 ? 1 : 2;
    const parentSide: 1 | 2 = childSide === 1 ? 2 : 1;
    const match =
      linkage && parentFqid
        ? sidesMatch(
            schema,
            modelIndex,
            linkage,
            parentFqid,
            entityFqid,
            childSide,
          )
        : { matched: false, viaInheritance: false };

    const children = kidsOf(raw).map((c: any, i: number) =>
      walk(c, [...path, i], entityFqid, info.name, pathKey(path), i),
    );
    const leafCount = children.length
      ? children.reduce((n, c) => n + c.leafCount, 0)
      : 1;

    return {
      path,
      key: pathKey(path),
      parentKey,
      parentEntityFqid: parentFqid,
      parentEntityName: parentName,
      depth: path.length,
      index,
      entityRef,
      entityFqid,
      entityName: info.name,
      entityKind: info.kind,
      entityExists: info.exists,
      linkageRef,
      linkage,
      childSide,
      parentSide,
      sideExplicit: raw?.side === 1 || raw?.side === 2,
      matched: match.matched,
      matchedViaInheritance: match.viaInheritance,
      maxInstances:
        typeof raw?.maxInstances === "number" ? raw.maxInstances : undefined,
      maxChildren:
        typeof raw?.maxChildren === "number" ? raw.maxChildren : undefined,
      isLeaf: children.length === 0,
      leafCount,
      children,
    };
  };
  return walk(tree.hierarchy ?? { entity: "" }, [], null, "—", null, 0);
}

export function flattenTree(
  root: ResolvedTreeNode,
  isOpen: (key: string) => boolean,
): ResolvedTreeNode[] {
  const out: ResolvedTreeNode[] = [];
  const walk = (n: ResolvedTreeNode) => {
    out.push(n);
    if (n.children.length && isOpen(n.key)) n.children.forEach(walk);
  };
  walk(root);
  return out;
}

export function findNode(
  root: ResolvedTreeNode,
  key: string,
): ResolvedTreeNode | null {
  if (root.key === key) return root;
  for (const c of root.children) {
    const hit = findNode(c, key);
    if (hit) return hit;
  }
  return null;
}

export function subtreeKeys(node: ResolvedTreeNode): string[] {
  return [node.key, ...node.children.flatMap(subtreeKeys)];
}

export function allNodes(root: ResolvedTreeNode): ResolvedTreeNode[] {
  return [root, ...root.children.flatMap(allNodes)];
}

export function treeDepth(root: ResolvedTreeNode): number {
  return allNodes(root).reduce((m, n) => Math.max(m, n.depth), 0);
}

export function treeEntities(
  root: ResolvedTreeNode,
): Array<{ fqid: string; name: string; kind: string }> {
  const map = new Map<string, { fqid: string; name: string; kind: string }>();
  for (const n of allNodes(root)) {
    if (n.entityFqid && !map.has(n.entityFqid)) {
      map.set(n.entityFqid, {
        fqid: n.entityFqid,
        name: n.entityName,
        kind: n.entityKind,
      });
    }
  }
  return [...map.values()];
}

// ============ Достижимые переходы ============
export interface TreeHopOption {
  linkage: LinkageRef;
  childSide: 1 | 2;
  targetFqid: string;
  targetName: string;
  writeRef: string;
  /** Сторона совпадает через наследование — дерево требует точного совпадения. */
  inherited: boolean;
  symmetric: boolean;
}

export function availableTreeHops(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  parentFqid: string,
): TreeHopOption[] {
  if (!parentFqid) return [];
  const chain = entityChain(schema, modelIndex, parentFqid);
  const out: TreeHopOption[] = [];
  const seen = new Set<string>();

  const push = (
    l: LinkageRef,
    childSide: 1 | 2,
    parentSideFqid: string,
    target: string,
  ) => {
    const key = `${l.fqid}:${childSide}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      linkage: l,
      childSide,
      targetFqid: target,
      targetName: entityInfo(schema, modelIndex, target).name,
      writeRef: l.writeRef,
      inherited:
        parentSideFqid !== parentFqid && chain.includes(parentSideFqid),
      symmetric: l.side1Fqid === l.side2Fqid,
    });
  };

  for (const l of allLinkages(schema, modelIndex)) {
    if (l.undirected) continue; // деревья не поддерживают ненаправленные связи
    if (chain.includes(l.side1Fqid)) push(l, 2, l.side1Fqid, l.side2Fqid);
    if (chain.includes(l.side2Fqid)) push(l, 1, l.side2Fqid, l.side1Fqid);
  }
  return out.sort(
    (a, b) =>
      Number(a.inherited) - Number(b.inherited) ||
      Number(a.linkage.external) - Number(b.linkage.external) ||
      a.linkage.name.localeCompare(b.linkage.name, "ru") ||
      a.childSide - b.childSide,
  );
}

/** Подбор связи между уже известными родителем и потомком. */
export function hopsBetween(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  parentFqid: string,
  childFqid: string,
): TreeHopOption[] {
  return availableTreeHops(schema, modelIndex, parentFqid).filter(
    (h) => h.targetFqid === childFqid,
  );
}

// ============ Атрибуты для сортировки ============
export function entityAttributes(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): Array<{ id: string; name?: string; dataType: string }> {
  const map = new Map<
    string,
    { id: string; name?: string; dataType: string }
  >();
  for (const f of entityChain(schema, modelIndex, fqid)) {
    for (const a of entityInfo(schema, modelIndex, f).attributes) {
      if (!map.has(a.id)) map.set(a.id, a);
    }
  }
  return [...map.values()];
}

export function sortingOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): Array<{ id: string; label: string; dataType: string; system: boolean }> {
  const own = entityAttributes(schema, modelIndex, fqid)
    .filter((a) => a.dataType !== "RQL" && !FORBIDDEN_SORTING.has(a.id))
    .map((a) => ({
      id: a.id,
      label: `${a.name || a.id} · ${a.dataType}`,
      dataType: a.dataType,
      system: false,
    }));
  const sys = SORTING_SYSTEM.filter((s) => !FORBIDDEN_SORTING.has(s.id)).map(
    (s) => ({
      id: s.id,
      label: `${s.name} · системный`,
      dataType: s.dataType,
      system: true,
    }),
  );
  return [...own, ...sys];
}

// ============ Публикация ============
export function treeIndexAvailable(modelIndex: ModelIndexLike): boolean {
  const idx = modelIndex as any;
  return Array.isArray(idx.trees) || !!idx.treesByFqid;
}

export function findPublishedTree(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
) {
  const idx = modelIndex as any;
  const domain = schema.metadata.id.toLowerCase();
  const target = id.toLowerCase();
  if (Array.isArray(idx.trees)) {
    const hit = idx.trees.find(
      (t: any) =>
        String(t?.id ?? "").toLowerCase() === target &&
        String(t?.domainId ?? domain).toLowerCase() === domain,
    );
    if (hit) return hit;
  }
  return idx.treesByFqid?.[`${domain}/${target}`] ?? null;
}

export const treeFqid = (schema: DomainSchema, id: string) =>
  `${schema.metadata.id.toLowerCase()}/${id.toLowerCase()}`;

// ============ YAML / JSON ============
function serializeNode(doc: YamlDocument, path: YamlPath): string {
  const node = doc.getNode(path) as
    | { clone?: () => unknown }
    | null
    | undefined;
  if (!node) return "";
  try {
    const clone = typeof node.clone === "function" ? node.clone() : node;
    return new Document(clone as never)
      .toString({ lineWidth: 0, indent: 2 })
      .replace(/\s+$/, "");
  } catch {
    try {
      return new Document(doc.get(path) as never)
        .toString({ lineWidth: 0, indent: 2 })
        .replace(/\s+$/, "");
    } catch {
      return "";
    }
  }
}

function treeIndex(doc: YamlDocument, treeId: string): number {
  const arr = doc.get(["trees"]);
  return Array.isArray(arr) ? arr.findIndex((t: any) => t?.id === treeId) : -1;
}

export function exportTreeAsYaml(doc: YamlDocument, treeId: string): string {
  const i = treeIndex(doc, treeId);
  return i < 0 ? "" : serializeNode(doc, ["trees", i]);
}

export function exportTreeAsJson(doc: YamlDocument, treeId: string): string {
  const i = treeIndex(doc, treeId);
  return i < 0 ? "" : JSON.stringify(doc.get(["trees", i]), null, 2);
}

// ============ Использования ============
export interface TreeUsage {
  group: string;
  title: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
}

/**
 * Ссылки ищем по YAML-документу, а не по разобранной схеме: парсер представлений
 * может не сохранять поле `tree` у view, виджетов и колонок, из-за чего ссылки терялись.
 */
export function findTreeUsages(
  schema: DomainSchema, treeId: string, doc?: YamlDocument,
): TreeUsage[] {
  if (!treeId) return [];
  const fqid = treeFqid(schema, treeId);
  const hit = (v: unknown) => {
    const s = String(v ?? '').trim();
    return !!s && (s === treeId || s.toLowerCase() === fqid);
  };

  const out: TreeUsage[] = [];
  const seen = new Set<string>();
  const add = (u: TreeUsage) => {
    const k = `${u.group}|${u.title}|${u.hint}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(u);
  };

  const source = (section: string): any[] => {
    if (doc) {
      const v = doc.get([section]);
      if (Array.isArray(v)) return v;
    }
    const v = (schema as any)[section];
    return Array.isArray(v) ? v : [];
  };

  const describe = (owner: any, path: Array<string | number>): string => {
    let cur = owner;
    let lastId = '';
    const parts: string[] = [];
    for (const seg of path) {
      if (typeof seg === 'number') {
        parts.push(`[${seg}]`);
        cur = cur?.[seg];
      } else {
        parts.push(parts.length ? `.${seg}` : seg);
        cur = cur?.[seg];
      }
      if (cur && typeof cur === 'object' && typeof (cur as any).id === 'string') {
        lastId = String((cur as any).id);
      }
    }
    const p = parts.join('').replace(/\.\[/g, '[');
    return lastId ? `${lastId} · ${p}` : p;
  };

  interface Ctx { group: string; title: string; selectKey?: string; tab?: string; raw: any }

  const walk = (node: unknown, path: Array<string | number>, ctx: Ctx) => {
    if (node == null || path.length > 16) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i], ctx));
      return;
    }
    if (typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === 'tree' && typeof v === 'string' && hit(v)) {
        add({
          group: ctx.group,
          title: ctx.title,
          hint: path.length === 0
            ? `вариант: ${String((node as any).variant ?? 'merged')}`
            : describe(ctx.raw, [...path, k]),
          selectKey: ctx.selectKey,
          tab: ctx.tab,
        });
      }
      walk(v, [...path, k], ctx);
    }
  };

  const SECTIONS: Array<{ key: string; tab: string; group: string; prefix: string }> = [
    { key: 'views', tab: 'views', group: 'Представления', prefix: 'view' },
    { key: 'mixins', tab: 'mixins', group: 'Примеси', prefix: 'mixin' },
    { key: 'actions', tab: 'actions', group: 'Действия', prefix: 'action' },
    { key: 'uiRules', tab: 'uiRules', group: 'UI-правила', prefix: 'uiRule' },
  ];

  const treeViewIds = new Set<string>();

  for (const s of SECTIONS) {
    source(s.key).forEach((raw, i) => {
      const id = String(raw?.id ?? `#${i + 1}`);
      walk(raw, [], {
        group: s.group,
        title: String(raw?.label ?? raw?.name ?? id),
        selectKey: raw?.id ? `${s.prefix}:${id}` : undefined,
        tab: s.tab,
        raw,
      });
      if (s.key === 'views' && raw?.type === 'tree' && hit(raw?.tree)) treeViewIds.add(id);
    });
  }

  // Действия open_tree ссылаются на представление, а не на дерево напрямую.
  source('actions').forEach((a, i) => {
    if (a?.type !== 'open_tree') return;
    const ref = String(a?.view ?? '');
    const local = ref.includes('/') ? ref.split('/').slice(1).join('/') : ref;
    if (!treeViewIds.has(local)) return;
    add({
      group: 'Действия',
      title: String(a?.name ?? a?.id ?? `#${i + 1}`),
      hint: `open_tree → ${local}`,
      selectKey: a?.id ? `action:${a.id}` : undefined,
      tab: 'actions',
    });
  });

  return out;
}

export function groupUsages(usages: TreeUsage[]): Array<[string, TreeUsage[]]> {
  const map = new Map<string, TreeUsage[]>();
  for (const u of usages) {
    const arr = map.get(u.group);
    if (arr) arr.push(u);
    else map.set(u.group, [u]);
  }
  return [...map.entries()];
}

// ============ Валидация ============
export type TreeTab = "hierarchy" | "sorting" | "usages" | "yaml";

export interface TreeIssue {
  severity: "error" | "warning";
  message: string;
  hint?: string;
  nodeKey?: string;
  tab: TreeTab;
}

export interface TreeValidation {
  issues: TreeIssue[];
  errors: number;
  warnings: number;
  byNode: Map<string, { errors: number; warnings: number }>;
  byTab: Record<string, number>;
}

const ID_RE = /^[A-Za-z][A-Za-z0-9_]{0,29}$/;

export function validateTreeId(id: string): string | null {
  if (!id) return "Идентификатор обязателен";
  if (id.length > 30) return "Не более 30 символов";
  if (!ID_RE.test(id)) return "Латиница, цифры и _; начинается с буквы";
  return null;
}

export function validateTree(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TreeSchema,
): TreeValidation {
  const issues: TreeIssue[] = [];
  const byNode = new Map<string, { errors: number; warnings: number }>();
  const byTab: Record<string, number> = {
    hierarchy: 0,
    sorting: 0,
    usages: 0,
    yaml: 0,
  };

  const add = (
    severity: TreeIssue["severity"],
    message: string,
    tab: TreeTab,
    nodeKey?: string,
    hint?: string,
  ) => {
    issues.push({ severity, message, tab, nodeKey, hint });
    byTab[tab] += 1;
    if (nodeKey) {
      const cur = byNode.get(nodeKey) ?? { errors: 0, warnings: 0 };
      if (severity === "error") cur.errors += 1;
      else cur.warnings += 1;
      byNode.set(nodeKey, cur);
    }
  };

  const idErr = validateTreeId(tree.id ?? "");
  if (idErr) add("error", `ID дерева: ${idErr}`, "hierarchy");
  if (schema.trees.filter((t) => t.id === tree.id).length > 1) {
    add("error", `Дубликат ID дерева «${tree.id}»`, "hierarchy");
  }
  if (
    tree.maxDepth !== undefined &&
    (!Number.isInteger(tree.maxDepth) || tree.maxDepth < 1)
  ) {
    add("error", "maxDepth: целое число не меньше 1", "hierarchy");
  }

  const root = resolveTree(schema, modelIndex, tree);
  const nodes = allNodes(root);

  if (!root.entityRef)
    add("error", "Не указана корневая сущность", "hierarchy", root.key);
  else if (!root.entityExists) {
    add(
      "error",
      `Сущность «${root.entityRef}» не найдена ни в схеме, ни в модели`,
      "hierarchy",
      root.key,
    );
  }

  // maxInstances — не более одного раза на сущность.
  const miSeen = new Set<string>();
  for (const n of nodes) {
    if (n.maxInstances === undefined) continue;
    if (miSeen.has(n.entityFqid)) {
      add(
        "error",
        `maxInstances для «${n.entityName}» задан более одного раза`,
        "hierarchy",
        n.key,
      );
    }
    miSeen.add(n.entityFqid);
  }

  for (const n of nodes) {
    if (!n.entityRef)
      add("error", "Не указана сущность узла", "hierarchy", n.key);
    else if (!n.entityExists) {
      add("error", `Сущность «${n.entityRef}» не найдена`, "hierarchy", n.key);
    }
    if (n.entityKind === "abstract") {
      add(
        "warning",
        `«${n.entityName}» — абстрактная сущность`,
        "hierarchy",
        n.key,
        "У абстрактных сущностей нет собственных объектов: узел будет пустым.",
      );
    }
    for (const [field, value] of [
      ["maxInstances", n.maxInstances],
      ["maxChildren", n.maxChildren],
    ] as const) {
      if (value !== undefined && (!Number.isInteger(value) || value < 1)) {
        add("error", `${field}: целое число не меньше 1`, "hierarchy", n.key);
      }
    }

    if (n.depth === 0) continue;

    if (!n.linkageRef) {
      add("error", "Не выбрана связь с родительским узлом", "hierarchy", n.key);
      continue;
    }
    if (!n.linkage) {
      add(
        "error",
        `Связь «${n.linkageRef}» не найдена ни в схеме, ни в модели`,
        "hierarchy",
        n.key,
      );
      continue;
    }
    if (n.linkage.undirected) {
      add(
        "error",
        "Ненаправленные связи в деревьях не поддерживаются",
        "hierarchy",
        n.key,
        "Создайте направленную связь или измените undirected на false.",
      );
      continue;
    }
    if (!n.matched) {
      const need =
        n.parentSide === 1 ? n.linkage.side1Fqid : n.linkage.side2Fqid;
      const got = n.parentEntityFqid ?? "—";
      add(
        "error",
        `Сторона ${n.parentSide} связи — «${shortRef(need)}», а родитель — «${n.parentEntityName}»`,
        "hierarchy",
        n.key,
        n.matchedViaInheritance
          ? "Совпадение есть только через наследование. В деревьях требуется точное совпадение стороны — укажите родительскую сущность явно или поменяйте сторону."
          : `Попробуйте сторону ${n.childSide === 1 ? 2 : 1} или подберите другую связь. Ожидалось: ${got}.`,
      );
    }
    if (n.linkage.external) {
      add(
        "warning",
        `Связь из домена «${n.linkage.domainId}»`,
        "hierarchy",
        n.key,
        "Состав и стороны такой связи задаются в её домене.",
      );
    }
    const parent = n.parentKey ? findNode(root, n.parentKey) : null;
    if (
      parent?.maxChildren !== undefined &&
      n.maxInstances !== undefined &&
      n.maxInstances > parent.maxChildren
    ) {
      add(
        "warning",
        `maxInstances (${n.maxInstances}) превышает maxChildren родителя (${parent.maxChildren})`,
        "hierarchy",
        n.key,
      );
    }
  }

  const depth = treeDepth(root);
  if (tree.maxDepth !== undefined && depth + 1 > tree.maxDepth) {
    add(
      "warning",
      `Глубина дерева (${depth + 1}) превышает maxDepth (${tree.maxDepth})`,
      "hierarchy",
      root.key,
    );
  }
  if (tree.type === "multiparent") {
    const leaves = nodes.filter((n) => n.isLeaf);
    const leafEntities = new Set(leaves.map((n) => n.entityFqid));
    if (leafEntities.size > 1) {
      add(
        "error",
        "Дерево типа multiparent должно иметь ровно один листовой тип сущности",
        "hierarchy",
        root.key,
        `Найдено листовых сущностей: ${leafEntities.size}.`,
      );
    }
  }

  // ---- Сортировка ----
  const knownEntities = new Set(nodes.map((n) => n.entityFqid));
  const ruleIds = new Set<string>();
  const rules = tree.sorting ?? [];
  rules.forEach((rule, ri) => {
    const rid = rule.id ?? "";
    const rErr = validateTreeId(rid);
    if (rErr) add("error", `Правило #${ri + 1}: ${rErr}`, "sorting");
    if (ruleIds.has(rid))
      add("error", `Дубликат ID правила сортировки «${rid}»`, "sorting");
    ruleIds.add(rid);
    if (!rule.by?.length)
      add("error", `Правило «${rid}»: не задана ни одна сущность`, "sorting");

    const entSeen = new Set<string>();
    (rule.by ?? []).forEach((b, bi) => {
      const fqid = fqidOf(schema, b.entity ?? "");
      if (!b.entity)
        add("error", `Правило «${rid}»: не выбрана сущность`, "sorting");
      else if (!knownEntities.has(fqid)) {
        add(
          "error",
          `Правило «${rid}»: сущность «${b.entity}» отсутствует в дереве`,
          "sorting",
        );
      }
      if (entSeen.has(fqid)) {
        add(
          "error",
          `Правило «${rid}»: сущность «${b.entity}» указана дважды`,
          "sorting",
        );
      }
      entSeen.add(fqid);

      if (!b.by?.length) {
        add(
          "error",
          `Правило «${rid}» / «${shortRef(b.entity)}»: пустой список атрибутов`,
          "sorting",
        );
      }
      const attrSeen = new Set<string>();
      const opts = new Set(
        sortingOptions(schema, modelIndex, fqid).map((o) => o.id),
      );
      (b.by ?? []).forEach((x, xi) => {
        const short = x.attribute.includes(".")
          ? x.attribute.split(".").pop()!
          : x.attribute;
        if (!x.attribute) {
          add(
            "error",
            `Правило «${rid}»: не выбран атрибут (#${xi + 1})`,
            "sorting",
          );
        } else if (FORBIDDEN_SORTING.has(short)) {
          add(
            "error",
            `Правило «${rid}»: атрибут ${short} запрещён в сортировке`,
            "sorting",
          );
        } else if (!SORTING_SYSTEM_IDS.has(short) && !opts.has(short)) {
          add(
            "error",
            `Правило «${rid}»: атрибут ${x.attribute} не найден у «${shortRef(b.entity)}»`,
            "sorting",
          );
        }
        if (attrSeen.has(short)) {
          add(
            "error",
            `Правило «${rid}»: атрибут ${short} указан дважды`,
            "sorting",
          );
        }
        attrSeen.add(short);
        void bi;
      });
    });
  });

  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.filter((i) => i.severity === "warning").length;
  return { issues, errors, warnings, byNode, byTab };
}

import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type {
  DomainSchema,
  TransitiveLinkageJoin,
  TransitiveLinkageSchema,
} from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import { normalizeModelIndex, safeSchema } from "../../resolver/model-index-safe";

export type SearchMode = "entity" | "linkage" | "both";

export const SEARCH_MODES: Array<{
  value: SearchMode;
  label: string;
  hint: string;
}> = [
  {
    value: "entity",
    label: "Сущность",
    hint: "Поиск только по атрибутам связанной сущности",
  },
  { value: "linkage", label: "Связь", hint: "Поиск только по атрибутам связи" },
  { value: "both", label: "Оба", hint: "Поиск по атрибутам сущности и связи" },
];

export const MAX_JOIN_DEPTH = 12;
const SYSTEM_ATTRS = new Set([
  "id",
  "createdAt",
  "createdBy",
  "updatedAt",
  "updatedBy",
  "domainId",
  "entityId",
  "entityName",
  "label",
  "version",
  "linkageId",
  "tenantId",
  "organizationId",
]);

// ============ Ссылки ============
export const shortRef = (ref: string): string => {
  const s = String(ref ?? "");
  const slash = s.lastIndexOf("/");
  return slash < 0 ? s : s.slice(slash + 1);
};

export const fqidOf = (schema: DomainSchema, ref: string): string => {
  const s = String(ref ?? "")
    .trim()
    .toLowerCase();
  if (!s) return "";
  return s.includes("/") ? s : `${schema.metadata.id.toLowerCase()}/${s}`;
};

export interface RefParts {
  domainId: string;
  id: string;
  fqid: string;
}

/** Разбирает короткую и полную ссылку: `supportgroup_to_user` и `base.../supportgroup_to_user`. */
export function parseRef(schema: DomainSchema, ref: string): RefParts | null {
  const raw = String(ref ?? "")
    .trim()
    .toLowerCase();
  if (!raw) return null;
  const slash = raw.indexOf("/");
  const domainId =
    slash < 0 ? schema.metadata.id.toLowerCase() : raw.slice(0, slash);
  const id = slash < 0 ? raw : raw.slice(slash + 1);
  if (!id) return null;
  return { domainId, id, fqid: `${domainId}/${id}` };
}

// ============ Связи: схема + модель инсталляции ============
export interface LinkageRef {
  id: string;
  domainId: string;
  fqid: string;
  /** Что записывать в YAML: короткий ID своего домена, FQID — чужого. */
  writeRef: string;
  name: string;
  side1Fqid: string;
  side2Fqid: string;
  type: string;
  undirected: boolean;
  useForSearch: boolean;
  nameFrom: { side1: string; side2: string };
  attributes: Array<{ id: string; name?: string; dataType: string }>;
  /** Описана в текущем черновике схемы. */
  inDraft: boolean;
  /** Принадлежит другому домену. */
  external: boolean;
}

function fromDraft(
  schema: DomainSchema,
  l: DomainSchema["linkages"][number],
): LinkageRef {
  const domainId = schema.metadata.id.toLowerCase();
  return {
    id: l.id,
    domainId,
    fqid: `${domainId}/${l.id.toLowerCase()}`,
    writeRef: l.id,
    name: l.name || l.id,
    side1Fqid: fqidOf(schema, l.side1),
    side2Fqid: fqidOf(schema, l.side2),
    type: l.type,
    undirected: l.type === "n_n" && !!l.undirected,
    useForSearch: !!l.useForSearch,
    nameFrom: {
      side1: l.nameFrom?.side1 ?? "",
      side2: l.nameFrom?.side2 ?? "",
    },
    attributes: (l.attributes ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      dataType: a.dataType,
    })),
    inDraft: true,
    external: false,
  };
}

function fromModel(schema: DomainSchema, l: any): LinkageRef {
  const domainId = String(l.domainId ?? "").toLowerCase();
  const id = String(l.id ?? "");
  const external = domainId !== schema.metadata.id.toLowerCase();
  return {
    id,
    domainId,
    fqid: `${domainId}/${id.toLowerCase()}`,
    writeRef: external ? `${domainId}/${id}` : id,
    name: l.name || id,
    side1Fqid: String(l.side1Fqid ?? l.side1 ?? "").toLowerCase(),
    side2Fqid: String(l.side2Fqid ?? l.side2 ?? "").toLowerCase(),
    type: String(l.type ?? "1_n"),
    undirected: l.type === "n_n" && !!l.undirected,
    useForSearch: !!l.useForSearch,
    nameFrom: {
      side1: l.nameFrom?.side1 ?? "",
      side2: l.nameFrom?.side2 ?? "",
    },
    attributes: (l.attributes ?? []).map((a: any) => ({
      id: a.id,
      name: a.name,
      dataType: a.dataType ?? "String",
    })),
    inDraft:
      !external &&
      schema.linkages.some((x) => x.id.toLowerCase() === id.toLowerCase()),
    external,
  };
}

/**
 * Резолвит связь и из черновика, и из модели инсталляции.
 * Внешние связи (FQID другого домена) — легитимный случай транзитивных цепочек.
 */
export function resolveLinkage(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  ref: string,
): LinkageRef | null {
  const parts = parseRef(schema, ref);
  if (!parts) return null;
  if (parts.domainId === schema.metadata.id.toLowerCase()) {
    const own = schema.linkages.find((l) => l.id.toLowerCase() === parts.id);
    if (own) return fromDraft(schema, own);
  }
  const model = (modelIndex.entityLinkages ?? []).find(
    (l) =>
      String(l.id).toLowerCase() === parts.id &&
      String(l.domainId).toLowerCase() === parts.domainId,
  );
  return model ? fromModel(schema, model) : null;
}

/** Все связи, доступные конструктору: черновик + опубликованная модель. */
export function allLinkages(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
): LinkageRef[] {
  const map = new Map<string, LinkageRef>();
  for (const l of schema.linkages) {
    const ref = fromDraft(schema, l);
    map.set(ref.fqid, ref);
  }
  for (const l of modelIndex.entityLinkages ?? []) {
    const ref = fromModel(schema, l);
    if (!map.has(ref.fqid)) map.set(ref.fqid, ref);
  }
  return [...map.values()];
}

// ============ Сущности ============
export interface EntityInfo {
  fqid: string;
  id: string;
  name: string;
  kind: string;
  external: boolean;
  exists: boolean;
  attributes: Array<{ id: string; name?: string; dataType: string }>;
}

function entityInfoUnsafe(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): EntityInfo {
  const id = shortRef(fqid);
  const domainId = fqid.split("/")[0] ?? "";
  const local =
    domainId === schema.metadata.id.toLowerCase()
      ? schema.entities.find((e) => e.id.toLowerCase() === id.toLowerCase())
      : undefined;
  if (local) {
    return {
      fqid,
      id: local.id,
      name: local.name || local.id,
      kind: local.kind ?? "regular",
      external: false,
      exists: true,
      attributes: local.attributes.map((a) => ({
        id: a.id,
        name: a.name,
        dataType: a.dataType,
      })),
    };
  }
  const model = modelIndex.entitiesByFqid?.[fqid] as
    | { name?: string; kind?: string; attributes?: any[] }
    | undefined;
  return {
    fqid,
    id,
    name: model?.name || id,
    kind: model?.kind ?? "regular",
    external: true,
    exists: !!model,
    attributes: (model?.attributes ?? [])
      .filter((a: any) => a?.id)
      .map((a: any) => ({
        id: a.id,
        name: a.name,
        dataType: a.dataType ?? "String",
      })),
  };
}

export function entityInfo(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): ReturnType<typeof entityInfoUnsafe> {
  return entityInfoUnsafe(
    safeSchema(schema),
    normalizeModelIndex(modelIndex),
    String(fqid ?? ""),
  );
}

export function entityName(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): string {
  return fqid ? entityInfo(schema, modelIndex, fqid).name : "—";
}

export function entityChain(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let cur = fqid;
  for (let i = 0; i < MAX_JOIN_DEPTH && cur && !seen.has(cur); i++) {
    seen.add(cur);
    out.push(cur);
    const local = shortRef(cur);
    const own = cur.startsWith(`${schema.metadata.id.toLowerCase()}/`)
      ? schema.entities.find((e) => e.id.toLowerCase() === local.toLowerCase())
      : undefined;
    const inherits =
      own?.inherits ??
      (
        modelIndex.entitiesByFqid?.[cur] as
          | { inherits?: string | null }
          | undefined
      )?.inherits;
    cur = inherits ? fqidOf(schema, inherits) : "";
  }
  return out;
}

// ============ Достижимые переходы ============
export interface HopOption {
  linkage: LinkageRef;
  side: 1 | 2;
  targetFqid: string;
  targetName: string;
  symmetric: boolean;
  writeRef: string;
}

export function availableHops(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fromFqid: string,
): HopOption[] {
  if (!fromFqid) return [];
  const chain = entityChain(schema, modelIndex, fromFqid);
  const out: HopOption[] = [];
  for (const linkage of allLinkages(schema, modelIndex)) {
    const s1 = linkage.side1Fqid;
    const s2 = linkage.side2Fqid;
    const symmetric = s1 === s2;
    const on1 = chain.includes(s1);
    const on2 = chain.includes(s2);
    const push = (side: 1 | 2, target: string) =>
      out.push({
        linkage,
        side,
        targetFqid: target,
        targetName: entityName(schema, modelIndex, target),
        symmetric,
        writeRef: linkage.writeRef,
      });
    if (symmetric) {
      if (!on1) continue;
      push(1, s2);
      push(2, s1);
      continue;
    }
    if (on1) push(1, s2);
    if (on2) push(2, s1);
  }
  return out.sort(
    (a, b) =>
      Number(a.linkage.external) - Number(b.linkage.external) ||
      a.linkage.name.localeCompare(b.linkage.name, "ru") ||
      a.side - b.side,
  );
}

// ============ Разрешение дерева ============
export interface ResolvedNode {
  join: TransitiveLinkageJoin;
  id: string;
  parentId: string | null;
  index: number;
  depth: number;
  fromFqid: string;
  fromName: string;
  linkage: LinkageRef | null;
  targetFqid: string | null;
  targetName: string;
  sideUsed: 1 | 2 | null;
  ambiguous: boolean;
  reachable: boolean;
  children: ResolvedNode[];
}

function resolveSide(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  linkage: LinkageRef,
  fromFqid: string,
  explicit?: 1 | 2,
) {
  const s1 = linkage.side1Fqid;
  const s2 = linkage.side2Fqid;
  const chain = entityChain(schema, modelIndex, fromFqid);
  const symmetric = s1 === s2;
  if (explicit === 1 || explicit === 2) {
    const own = explicit === 1 ? s1 : s2;
    const other = explicit === 1 ? s2 : s1;
    return {
      side: explicit,
      target: other,
      ambiguous: symmetric && !linkage.undirected,
      reachable: chain.includes(own),
    };
  }
  if (symmetric)
    return {
      side: null,
      target: s2,
      ambiguous: !linkage.undirected,
      reachable: chain.includes(s1),
    };
  if (chain.includes(s1))
    return { side: 1 as const, target: s2, ambiguous: false, reachable: true };
  if (chain.includes(s2))
    return { side: 2 as const, target: s1, ambiguous: false, reachable: true };
  return { side: null, target: null, ambiguous: false, reachable: false };
}

export function resolveTree(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TransitiveLinkageSchema,
): ResolvedNode[] {
  const rootFqid = fqidOf(schema, tree.entity);
  const walk = (
    joins: TransitiveLinkageJoin[] | undefined,
    fromFqid: string,
    parentId: string | null,
    depth: number,
  ): ResolvedNode[] => {
    if (!Array.isArray(joins) || depth > MAX_JOIN_DEPTH) return [];
    return joins.map((join, index) => {
      const linkage = resolveLinkage(schema, modelIndex, join.linkage);
      const r = linkage
        ? resolveSide(schema, modelIndex, linkage, fromFqid, join.side)
        : { side: null, target: null, ambiguous: false, reachable: false };
      return {
        join,
        id: join.id,
        parentId,
        index,
        depth,
        fromFqid,
        fromName: entityName(schema, modelIndex, fromFqid),
        linkage,
        targetFqid: r.target,
        targetName: r.target ? entityName(schema, modelIndex, r.target) : "—",
        sideUsed: r.side,
        ambiguous: r.ambiguous,
        reachable: r.reachable,
        children: walk(join.joins, r.target ?? fromFqid, join.id, depth + 1),
      };
    });
  };
  return walk(tree.joins, rootFqid, null, 1);
}

export function flattenResolved(
  roots: ResolvedNode[],
  isOpen: (id: string) => boolean,
): ResolvedNode[] {
  const out: ResolvedNode[] = [];
  const walk = (nodes: ResolvedNode[]) => {
    for (const n of nodes) {
      out.push(n);
      if (n.children.length && isOpen(n.id)) walk(n.children);
    }
  };
  walk(roots);
  return out;
}

export function findResolved(
  roots: ResolvedNode[],
  id: string,
): ResolvedNode | null {
  for (const n of roots) {
    if (n.id === id) return n;
    const hit = findResolved(n.children, id);
    if (hit) return hit;
  }
  return null;
}

export function subtreeIds(node: ResolvedNode): string[] {
  return [node.id, ...node.children.flatMap(subtreeIds)];
}

export function allJoinIds(tree: TransitiveLinkageSchema): string[] {
  const out: string[] = [];
  const walk = (joins?: TransitiveLinkageJoin[]) => {
    for (const j of joins ?? []) {
      out.push(j.id);
      walk(j.joins);
    }
  };
  walk(tree.joins);
  return out;
}

export function treeDepth(tree: TransitiveLinkageSchema): number {
  let max = 0;
  const walk = (joins: TransitiveLinkageJoin[] | undefined, d: number) => {
    for (const j of joins ?? []) {
      max = Math.max(max, d);
      walk(j.joins, d + 1);
    }
  };
  walk(tree.joins, 1);
  return max;
}

export function hopAttributes(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  node: ResolvedNode,
) {
  const target = node.targetFqid
    ? entityInfo(schema, modelIndex, node.targetFqid)
    : null;
  return {
    entity: (target?.attributes ?? []).filter((a) => !SYSTEM_ATTRS.has(a.id)),
    linkage: node.linkage?.attributes ?? [],
    target,
  };
}

// ============ Публикация ============
export function transitiveIndexAvailable(modelIndex: ModelIndexLike): boolean {
  const idx = modelIndex as any;
  return (
    Array.isArray(idx.transitiveLinkages) || !!idx.transitiveLinkagesByFqid
  );
}

export function findPublishedTransitive(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
) {
  const idx = modelIndex as any;
  const domain = schema.metadata.id.toLowerCase();
  const target = id.toLowerCase();
  if (Array.isArray(idx.transitiveLinkages)) {
    const hit = idx.transitiveLinkages.find(
      (t: any) =>
        String(t?.id ?? "").toLowerCase() === target &&
        String(t?.domainId ?? domain).toLowerCase() === domain,
    );
    if (hit) return hit;
  }
  return idx.transitiveLinkagesByFqid?.[`${domain}/${target}`] ?? null;
}

export const transitiveFqid = (schema: DomainSchema, id: string) =>
  `${schema.metadata.id.toLowerCase()}/${id.toLowerCase()}`;

// ============ YAML ============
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
  const arr = doc.get(["transitiveLinkages"]);
  return Array.isArray(arr) ? arr.findIndex((t: any) => t?.id === treeId) : -1;
}

export function exportTransitiveAsYaml(
  doc: YamlDocument,
  treeId: string,
): string {
  const i = treeIndex(doc, treeId);
  return i < 0 ? "" : serializeNode(doc, ["transitiveLinkages", i]);
}

export function exportTransitiveAsJson(
  doc: YamlDocument,
  treeId: string,
): string {
  const i = treeIndex(doc, treeId);
  return i < 0
    ? ""
    : JSON.stringify(doc.get(["transitiveLinkages", i]), null, 2);
}

// ============ Использования ============
export interface JoinUsage {
  group: string;
  title: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
}

export function findJoinUsages(
  schema: DomainSchema,
  joinId: string,
): JoinUsage[] {
  if (!joinId) return [];
  const out: JoinUsage[] = [];
  const seen = new Set<string>();
  const walk = (
    node: unknown,
    path: (string | number)[],
    owner: { title: string; key?: string; tab?: string; group: string },
  ) => {
    if (node == null || path.length > 14) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i], owner));
      return;
    }
    if (typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (
        (k === "join" || k === "joinId") &&
        typeof v === "string" &&
        v === joinId
      ) {
        const field = path.concat(k).join(".");
        const key = `${owner.title}:${field}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({
            group: owner.group,
            title: owner.title,
            hint: field,
            selectKey: owner.key,
            tab: owner.tab,
          });
        }
      }
      walk(v, [...path, k], owner);
    }
  };
  for (const v of schema.views as any[])
    walk(v, [], {
      title: v.label || v.id,
      key: `view:${v.id}`,
      tab: "views",
      group: "Представления",
    });
  for (const a of schema.actions as any[])
    walk(a, [], {
      title: a.name || a.id,
      key: `action:${a.id}`,
      tab: "actions",
      group: "Действия",
    });
  for (const m of schema.mixins as any[])
    walk(m, [], {
      title: m.name || m.id,
      key: `mixin:${m.id}`,
      tab: "mixins",
      group: "Примеси",
    });
  return out;
}

export function findTreeUsages(
  schema: DomainSchema,
  tree: TransitiveLinkageSchema,
): JoinUsage[] {
  const map = new Map<string, JoinUsage>();
  for (const id of allJoinIds(tree)) {
    for (const u of findJoinUsages(schema, id))
      map.set(`${u.title}:${u.hint}:${id}`, {
        ...u,
        hint: `${id} · ${u.hint}`,
      });
  }
  return [...map.values()];
}

export function groupUsages(usages: JoinUsage[]): Array<[string, JoinUsage[]]> {
  const map = new Map<string, JoinUsage[]>();
  for (const u of usages) {
    const arr = map.get(u.group);
    if (arr) arr.push(u);
    else map.set(u.group, [u]);
  }
  return [...map.entries()];
}

// ============ Валидация схемы ============
export interface NodeIssues {
  errors: string[];
  warnings: string[];
}
export interface TransitiveValidation {
  treeErrors: string[];
  treeWarnings: string[];
  nodes: Map<string, NodeIssues>;
  errors: number;
  warnings: number;
}

const ID_RE = /^[A-Za-z][A-Za-z0-9_]{0,29}$/;

export function validateJoinId(id: string): string | null {
  if (!id) return "Идентификатор обязателен";
  if (id.length > 30) return "Не более 30 символов";
  if (!ID_RE.test(id)) return "Латиница, цифры и _; начинается с буквы";
  return null;
}

export function validateTransitive(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TransitiveLinkageSchema,
): TransitiveValidation {
  const treeErrors: string[] = [];
  const treeWarnings: string[] = [];
  const nodes = new Map<string, NodeIssues>();

  const rootFqid = fqidOf(schema, tree.entity);
  if (!tree.entity) treeErrors.push("Не указана корневая сущность");
  else if (!entityInfo(schema, modelIndex, rootFqid).exists) {
    treeErrors.push(
      `Сущность «${tree.entity}» не найдена ни в схеме, ни в модели инсталляции`,
    );
  }
  if (
    schema.transitiveLinkages.filter(
      (t) => fqidOf(schema, t.entity) === rootFqid,
    ).length > 1
  ) {
    treeErrors.push(
      "У сущности может быть только одно дерево транзитивных связей",
    );
  }
  if (!(tree.joins ?? []).length)
    treeWarnings.push("Дерево без звеньев — данные не будут отображаться");

  const idCount = new Map<string, number>();
  allJoinIds(tree).forEach((id) => idCount.set(id, (idCount.get(id) ?? 0) + 1));

  const roots = resolveTree(schema, modelIndex, tree);
  const walk = (list: ResolvedNode[], siblings: ResolvedNode[]) => {
    const linkCount = new Map<string, number>();
    siblings.forEach((s) => {
      const key = s.linkage?.fqid ?? String(s.join.linkage ?? "");
      linkCount.set(key, (linkCount.get(key) ?? 0) + 1);
    });
    for (const n of list) {
      const errors: string[] = [];
      const warnings: string[] = [];
      const idErr = validateJoinId(n.id);
      if (idErr) errors.push(`ID: ${idErr}`);
      if ((idCount.get(n.id) ?? 0) > 1)
        errors.push("ID звена должен быть уникален в дереве");
      if (!n.join.linkage) errors.push("Не выбрана связь");
      else if (!n.linkage) {
        errors.push(
          `Связь «${n.join.linkage}» не найдена ни в схеме домена, ни в модели инсталляции`,
        );
      } else {
        if ((linkCount.get(n.linkage.fqid) ?? 0) > 1)
          errors.push("Связь повторяется среди соседних звеньев");
        if (!n.reachable)
          errors.push(`Связь не достижима из сущности «${n.fromName}»`);
        if (n.ambiguous && !n.join.side)
          errors.push(
            "Симметричная направленная связь: укажите сторону (1 или 2)",
          );
        if (n.linkage.external)
          warnings.push(
            `Связь из домена «${n.linkage.domainId}» — её состав нельзя изменить здесь`,
          );
        if (!n.linkage.inDraft && !n.linkage.external)
          warnings.push("Связь есть в модели, но удалена из черновика схемы");
        if (n.linkage.undirected && !n.join.side)
          warnings.push(
            "Ненаправленная связь: сторона уточняет направление обхода",
          );
      }
      if (n.join.search && !n.join.search.mode)
        errors.push("Для включённого поиска нужно указать режим");
      if (
        n.join.search?.enabled !== false &&
        n.join.search?.mode !== "entity" &&
        n.linkage &&
        !n.linkage.useForSearch
      ) {
        warnings.push(
          "У связи выключен useForSearch — поиск по её атрибутам недоступен",
        );
      }
      nodes.set(n.id, { errors, warnings });
      walk(n.children, n.children);
    }
  };
  walk(roots, roots);

  let errors = treeErrors.length;
  let warnings = treeWarnings.length;
  for (const v of nodes.values()) {
    errors += v.errors.length;
    warnings += v.warnings.length;
  }
  return { treeErrors, treeWarnings, nodes, errors, warnings };
}

// ============ Диагностика «мёртвых» переходов (без обращения к данным) ============
export type DiagnosticCode =
  | "unreachable"
  | "no-linkage"
  | "abstract-target"
  | "missing-target"
  | "no-attributes"
  | "ambiguous-side"
  | "search-empty"
  | "deep-chain"
  | "external";

export interface HopDiagnostic {
  joinId: string;
  code: DiagnosticCode;
  severity: "error" | "warning" | "info";
  message: string;
  hint?: string;
}

export function diagnoseTree(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TransitiveLinkageSchema,
): HopDiagnostic[] {
  const out: HopDiagnostic[] = [];
  const roots = resolveTree(schema, modelIndex, tree);
  const walk = (nodes: ResolvedNode[]) => {
    for (const n of nodes) {
      const add = (
        code: DiagnosticCode,
        severity: HopDiagnostic["severity"],
        message: string,
        hint?: string,
      ) => out.push({ joinId: n.id, code, severity, message, hint });

      if (!n.linkage) {
        add(
          "no-linkage",
          "error",
          "Связь не найдена",
          "Проверьте идентификатор: для чужого домена нужен полный FQID вида domain/linkage.",
        );
      } else if (!n.reachable) {
        add(
          "unreachable",
          "error",
          `Переход недостижим из «${n.fromName}»`,
          "Стороны связи не совпадают с текущей сущностью и её родителями.",
        );
      }
      if (n.ambiguous && !n.join.side) {
        add("ambiguous-side", "error", "Не указана сторона симметричной связи");
      }
      if (n.targetFqid) {
        const target = entityInfo(schema, modelIndex, n.targetFqid);
        if (!target.exists) {
          add(
            "missing-target",
            "error",
            `Целевая сущность «${n.targetName}» не найдена`,
          );
        } else if (target.kind === "abstract") {
          add(
            "abstract-target",
            "error",
            `«${target.name}» — абстрактная сущность`,
            "У абстрактных сущностей нет собственных объектов: переход всегда вернёт пусто. Укажите конкретную сущность-наследник.",
          );
        }
        const usable = target.attributes.filter((a) => !SYSTEM_ATTRS.has(a.id));
        if (
          target.exists &&
          target.kind !== "abstract" &&
          usable.length === 0 &&
          (n.linkage?.attributes.length ?? 0) === 0
        ) {
          add(
            "no-attributes",
            "warning",
            `У «${target.name}» нет атрибутов для вывода`,
            "Кроме системных полей ничего нет — колонка получится пустой.",
          );
        }
      }
      if (
        n.join.search &&
        n.join.search.enabled !== false &&
        n.join.search.mode !== "entity" &&
        (n.linkage?.attributes.length ?? 0) === 0
      ) {
        add(
          "search-empty",
          "warning",
          "Поиск по атрибутам связи ничего не найдёт",
          "У связи нет собственных атрибутов — используйте режим «Сущность».",
        );
      }
      if (n.depth >= 6) {
        add(
          "deep-chain",
          "warning",
          `Глубокая цепочка (уровень ${n.depth})`,
          "Каждый уровень — дополнительный переход при загрузке списка. Проверьте производительность.",
        );
      }
      if (n.linkage?.external) {
        add(
          "external",
          "info",
          `Внешняя связь из домена «${n.linkage.domainId}»`,
          "Состав и стороны такой связи задаются в её домене.",
        );
      }
      walk(n.children);
    }
  };
  walk(roots);
  return out;
}

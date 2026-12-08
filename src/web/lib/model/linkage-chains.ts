import type { EntityLinkage, ModelIndex } from "../../../shared/model-types";

// ============ Типы ============

export type ChainStepKind = "linkage" | "reference" | "inheritance" | "transitive";

export interface ChainStep {
  fromFqid: string;
  toFqid: string;
  kind: ChainStepKind;
  linkage?: EntityLinkage;
  /** linkage: переход side1→side2 (true) или side2→side1 (false). */
  forward?: boolean;
  /** reference: атрибут, по которому идёт переход. */
  attributeId?: string;
  /** transitive: объявленная транзитивная связь (одним шагом). */
  transitiveId?: string;
  transitiveDomainId?: string;
}

export interface EntityChain {
  steps: ChainStep[];
}

export interface ChainOptions {
  /** Максимальная длина цепочки (число переходов). */
  maxDepth?: number;
  /** Сколько цепочек показывать (кратчайшие первыми). */
  maxPaths?: number;
  /** Включать переходы по Reference-атрибутам. */
  includeReferences?: boolean;
  /** Включать переходы по наследованию (is-a). */
  includeInheritance?: boolean;
  /** Учитывать направление связей (side1→side2); иначе связи двусторонние. */
  directed?: boolean;
  /** Объявленные transitiveLinkages — как переход одним шагом. */
  includeTransitive?: boolean;
}

export interface ChainSearchResult {
  paths: EntityChain[];
  /** Длина кратчайшей цепочки или null, если недостижимо. */
  shortest: number | null;
  explored: number;
  /** Поиск остановлен по лимиту перебора (граф очень плотный). */
  truncated: boolean;
}

// ============ Граф переходов ============

function buildAdjacency(
  index: ModelIndex,
  opts: Required<Pick<ChainOptions, "includeReferences" | "includeInheritance" | "directed" | "includeTransitive">>,
): Map<string, ChainStep[]> {
  const adj = new Map<string, ChainStep[]>();
  const add = (step: ChainStep): void => {
    const list = adj.get(step.fromFqid);
    if (list) list.push(step);
    else adj.set(step.fromFqid, [step]);
  };
  const both = !opts.directed;

  for (const l of index.entityLinkages) {
    const s1 = l.side1Fqid.toLowerCase();
    const s2 = l.side2Fqid.toLowerCase();
    if (s1 === s2) continue;
    add({ fromFqid: s1, toFqid: s2, kind: "linkage", linkage: l, forward: true });
    if (both || l.undirected === true) {
      add({ fromFqid: s2, toFqid: s1, kind: "linkage", linkage: l, forward: false });
    }
  }

  if (opts.includeReferences) {
    for (const e of index.entities) {
      const visit = (a: { id: string; referenceEntity?: string; itemReferenceEntity?: string; nestedAttributes?: any[] }): void => {
        const target = (a.referenceEntity || a.itemReferenceEntity || "").toLowerCase();
        if (target) {
          add({ fromFqid: e.fqid, toFqid: target, kind: "reference", attributeId: a.id });
          if (both) {
            add({ fromFqid: target, toFqid: e.fqid, kind: "reference", attributeId: a.id });
          }
        }
        for (const na of a.nestedAttributes || []) visit(na);
      };
      for (const a of e.attributes) visit(a);
    }
  }

  if (opts.includeInheritance) {
    for (const e of index.entities) {
      if (!e.inherits) continue;
      const parent = e.inherits.toLowerCase();
      add({ fromFqid: e.fqid, toFqid: parent, kind: "inheritance" });
      if (both) add({ fromFqid: parent, toFqid: e.fqid, kind: "inheritance" });
    }
  }

  if (opts.includeTransitive) {
    // Объявленные transitiveLinkages: корневая сущность достижима до всех
    // сущностей дерева joins — одним шагом (как это видит платформа).
    const byFqid = new Map<string, EntityLinkage>();
    const byLocal = new Map<string, EntityLinkage>();
    for (const l of index.entityLinkages) {
      byFqid.set(`${l.domainId}/${l.id}`.toLowerCase(), l);
      byLocal.set(`${l.domainId}#${l.id}`.toLowerCase(), l);
    }
    const resolve = (ref: string, ownerDomain: string): EntityLinkage | null => {
      const r = (ref || "").toLowerCase();
      if (!r) return null;
      if (r.includes("/")) return byFqid.get(r) || null;
      return byLocal.get(`${ownerDomain.toLowerCase()}#${r}`) || null;
    };
    const normEntity = (ref: string, ownerDomain: string): string => {
      const r = (ref || "").toLowerCase();
      return r.includes("/") ? r : `${ownerDomain.toLowerCase()}/${r}`;
    };
    const seen = new Set<string>();
    const walk = (
      root: string,
      current: string,
      joins: Array<{ id: string; linkage: string; side?: 1 | 2; joins?: any[] }> | undefined,
      t: { id: string; domainId: string },
      depth: number,
    ): void => {
      if (depth > 16) return;
      for (const j of joins ?? []) {
        const l = resolve(j.linkage, t.domainId);
        if (!l) continue;
        const s1 = l.side1Fqid.toLowerCase();
        const s2 = l.side2Fqid.toLowerCase();
        let next: string | null = null;
        if (j.side === 1) next = s2;
        else if (j.side === 2) next = s1;
        else if (current === s1) next = s2;
        else if (current === s2) next = s1;
        if (!next || next === current) continue;
        // Объявленная цепочка доступна КОРНЕВОЙ сущности до любого узла дерева
        const dedup = `${root}|${next}|${t.domainId}#${t.id}`;
        if (!seen.has(dedup)) {
          seen.add(dedup);
          add({
            fromFqid: root,
            toFqid: next,
            kind: "transitive",
            transitiveId: t.id,
            transitiveDomainId: t.domainId,
          });
        }
        walk(root, next, j.joins, t, depth + 1);
      }
    };
    for (const t of index.transitiveLinkages || []) {
      const root = normEntity(t.entity, t.domainId);
      walk(root, root, t.joins, t, 0);
    }
  }

  return adj;
}

// ============ Достижимость ============

/**
 * Все сущности, достижимые из fromFqid при текущих опциях (с учётом глубины).
 * Для подсветки недостижимых вариантов в комбобоксе «Куда».
 */
export function reachableEntities(
  index: ModelIndex,
  fromFqid: string,
  options: ChainOptions = {},
): Set<string> {
  const from = fromFqid.toLowerCase();
  const maxDepth = Math.max(1, Math.min(8, options.maxDepth ?? 4));
  const adj = buildAdjacency(index, {
    includeReferences: options.includeReferences === true,
    includeInheritance: options.includeInheritance === true,
    directed: options.directed === true,
    includeTransitive: options.includeTransitive === true,
  });
  const dist = new Map<string, number>([[from, 0]]);
  const queue: string[] = [from];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const d = dist.get(cur)!;
    if (d >= maxDepth) continue;
    for (const s of adj.get(cur) || []) {
      if (!dist.has(s.toFqid)) {
        dist.set(s.toFqid, d + 1);
        queue.push(s.toFqid);
      }
    }
  }
  dist.delete(from);
  return new Set(dist.keys());
}

// ============ Поиск цепочек ============

const EXPANSION_CAP = 100_000;

export function findEntityChains(
  index: ModelIndex,
  fromFqid: string,
  toFqid: string,
  options: ChainOptions = {},
): ChainSearchResult {
  const from = fromFqid.toLowerCase();
  const to = toFqid.toLowerCase();
  const maxDepth = Math.max(1, Math.min(8, options.maxDepth ?? 4));
  const maxPaths = Math.max(1, Math.min(20, options.maxPaths ?? 5));

  if (from === to) {
    return { paths: [], shortest: 0, explored: 0, truncated: false };
  }

  const adj = buildAdjacency(index, {
    includeReferences: options.includeReferences === true,
    includeInheritance: options.includeInheritance === true,
    directed: options.directed === true,
    includeTransitive: options.includeTransitive === true,
  });

  // BFS — длина кратчайшего пути
  const dist = new Map<string, number>([[from, 0]]);
  const queue: string[] = [from];
  let shortest: number | null = null;
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const d = dist.get(cur)!;
    if (cur === to) {
      shortest = d;
      break;
    }
    if (d >= maxDepth) continue;
    for (const s of adj.get(cur) || []) {
      if (!dist.has(s.toFqid)) {
        dist.set(s.toFqid, d + 1);
        queue.push(s.toFqid);
      }
    }
  }
  if (shortest === null) {
    return { paths: [], shortest: null, explored: dist.size, truncated: false };
  }

  // Iterative deepening DFS — простые пути ровно длины d, кратчайшие первыми
  const paths: EntityChain[] = [];
  const path: ChainStep[] = [];
  const visited = new Set<string>([from]);
  let explored = 0;
  let truncated = false;

  const dfs = (node: string, remaining: number): boolean => {
    if (explored >= EXPANSION_CAP) {
      truncated = true;
      return false;
    }
    explored++;
    if (remaining === 0) {
      if (node === to) paths.push({ steps: path.slice() });
      return paths.length < maxPaths;
    }
    for (const s of adj.get(node) || []) {
      if (visited.has(s.toFqid)) continue;
      visited.add(s.toFqid);
      path.push(s);
      const ok = dfs(s.toFqid, remaining - 1);
      path.pop();
      visited.delete(s.toFqid);
      if (!ok) return false;
    }
    return true;
  };

  for (let d = shortest; d <= maxDepth && paths.length < maxPaths && !truncated; d++) {
    dfs(from, d);
  }

  return { paths, shortest, explored, truncated };
}
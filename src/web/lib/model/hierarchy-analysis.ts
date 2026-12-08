import type { ModelIndex } from "../../../shared/model-types";

// ============ Типы ============

export type HierarchyKind = "tree" | "transitive";

export interface HierarchyNode {
  /** FQID сущности узла. */
  entity: string;
  /** Читаемое имя сущности. */
  entityName: string;
  /** Ссылка на связь, ведущую к узлу (raw). */
  linkage?: string;
  /** Локальный id связи для отображения. */
  linkageLabel?: string;
  side?: 1 | 2;
  /** Связь не найдена в модели. */
  broken?: boolean;
  children: HierarchyNode[];
}

export interface HierarchyItem {
  key: string;
  kind: HierarchyKind;
  id: string;
  domainId: string;
  name: string;
  rootEntity: string;
  /** Дерево иерархии для визуализации. */
  root: HierarchyNode;
  /** Фактическая глубина (число уровней переходов). */
  depth: number;
  /** Заявленная maxDepth (для trees). */
  maxDepth?: number;
  /** Число узлов/переходов. */
  nodes: number;
  /** Ссылки на несуществующие связи. */
  brokenJoins: string[];
  /** Охваченные сущности (FQID). */
  entities: string[];
  /** Использованные связи (FQID). */
  linkages: string[];
  type?: string;
}

export interface HierarchyFilterState {
  query: string;
  domainQuery: string;
  kinds: Set<string>;
  onlyBroken: boolean;
  onlyDeep: boolean;
}

export const EMPTY_HIERARCHY_FILTERS: HierarchyFilterState = {
  query: "",
  domainQuery: "",
  kinds: new Set(),
  onlyBroken: false,
  onlyDeep: false,
};

export interface HierarchyStats {
  total: number;
  trees: number;
  transitive: number;
  broken: number;
  maxDepth: number;
  coveredEntities: number;
}

export interface HierarchyResult {
  items: HierarchyItem[];
  stats: HierarchyStats;
  total: number;
}

const domainOf = (fqid: string): string => {
  const s = (fqid || "").toLowerCase();
  const slash = s.indexOf("/");
  return slash > 0 ? s.slice(0, slash) : "";
};

const normEntity = (ref: string, ownerDomain: string): string => {
  const r = (ref || "").toLowerCase();
  if (!r) return "";
  return r.includes("/") ? r : `${ownerDomain.toLowerCase()}/${r}`;
};

const localId = (fqid: string): string => {
  const slash = fqid.lastIndexOf("/");
  return slash >= 0 ? fqid.slice(slash + 1) : fqid;
};

// ============ Построение ============

export function buildHierarchyAnalysis(
  index: ModelIndex,
  filters: HierarchyFilterState,
): HierarchyResult {
  const q = filters.query.trim().toLowerCase();
  const dq = filters.domainQuery.trim().toLowerCase();

  const byFqid = new Map<string, string>();
  const byLocal = new Map<string, string>();
  for (const l of index.entityLinkages) {
    const fqid = `${l.domainId}/${l.id}`.toLowerCase();
    byFqid.set(fqid, fqid);
    byLocal.set(`${l.domainId}#${l.id}`.toLowerCase(), fqid);
  }
  const resolveLinkage = (ref: string, ownerDomain: string): string | null => {
    const r = (ref || "").toLowerCase();
    if (!r) return null;
    if (r.includes("/")) return byFqid.get(r) || null;
    return byLocal.get(`${ownerDomain.toLowerCase()}#${r}`) || null;
  };

  const items: HierarchyItem[] = [];
  const nameOf = (fqid: string): string =>
    index.entitiesByFqid[fqid]?.entityId || localId(fqid);

  // ---- Trees ----
  for (const t of index.trees || []) {
    const rootFqid = normEntity(t.hierarchy?.entity, t.domainId);
    const entities = new Set<string>(rootFqid ? [rootFqid] : []);
    const linkages = new Set<string>();
    const broken: string[] = [];
    let depth = 0;
    let nodes = 0;
    const build = (children: any[] | undefined, level: number): HierarchyNode[] => {
      const out: HierarchyNode[] = [];
      for (const c of children ?? []) {
        nodes++;
        depth = Math.max(depth, level);
        const ent = normEntity(c.entity, t.domainId);
        if (ent) entities.add(ent);
        const ref = String(c.linkage || "");
        const resolved = resolveLinkage(ref, t.domainId);
        if (resolved) linkages.add(resolved);
        else if (ref) broken.push(ref);
        out.push({
          entity: ent,
          entityName: nameOf(ent),
          linkage: ref || undefined,
          linkageLabel: resolved ? localId(resolved) : ref || undefined,
          side: c.side,
          broken: !!ref && !resolved,
          children: build(c.children, level + 1),
        });
      }
      return out;
    };
    const rootNode: HierarchyNode = {
      entity: rootFqid,
      entityName: nameOf(rootFqid),
      children: build(t.hierarchy?.children, 1),
    };
    items.push({
      key: `${t.domainId}#tree#${t.id}`,
      kind: "tree",
      id: t.id,
      domainId: t.domainId,
      name: t.name || t.id,
      rootEntity: rootFqid,
      root: rootNode,
      depth,
      maxDepth: t.maxDepth,
      nodes,
      brokenJoins: [...new Set(broken)],
      entities: [...entities],
      linkages: [...linkages],
      type: t.type,
    });
  }

  // ---- TransitiveLinkages ----
  for (const tr of index.transitiveLinkages || []) {
    const rootFqid = normEntity(tr.entity, tr.domainId);
    const entities = new Set<string>(rootFqid ? [rootFqid] : []);
    const linkages = new Set<string>();
    const broken: string[] = [];
    let depth = 0;
    let nodes = 0;
    const build = (current: string, joins: any[] | undefined, level: number): HierarchyNode[] => {
      if (level > 24) return [];
      const out: HierarchyNode[] = [];
      for (const j of joins ?? []) {
        nodes++;
        depth = Math.max(depth, level);
        const ref = String(j.linkage || "");
        const resolved = resolveLinkage(ref, tr.domainId);
        let next = "";
        if (resolved) {
          linkages.add(resolved);
          const l = index.entityLinkages.find(
            (x) => `${x.domainId}/${x.id}`.toLowerCase() === resolved,
          );
          if (l) {
            const s1 = l.side1Fqid.toLowerCase();
            const s2 = l.side2Fqid.toLowerCase();
            if (j.side === 1) next = s2;
            else if (j.side === 2) next = s1;
            else if (current === s1) next = s2;
            else if (current === s2) next = s1;
          }
        } else if (ref) {
          broken.push(ref);
        }
        if (next) entities.add(next);
        out.push({
          entity: next,
          entityName: next ? nameOf(next) : "?",
          linkage: ref || undefined,
          linkageLabel: resolved ? localId(resolved) : ref || undefined,
          side: j.side,
          broken: !!ref && !resolved,
          children: build(next || current, j.joins, level + 1),
        });
      }
      return out;
    };
    const rootNode: HierarchyNode = {
      entity: rootFqid,
      entityName: nameOf(rootFqid),
      children: build(rootFqid, tr.joins, 1),
    };
    items.push({
      key: `${tr.domainId}#transitive#${tr.id}`,
      kind: "transitive",
      id: tr.id,
      domainId: tr.domainId,
      name: tr.id,
      rootEntity: rootFqid,
      root: rootNode,
      depth,
      nodes,
      brokenJoins: [...new Set(broken)],
      entities: [...entities],
      linkages: [...linkages],
    });
  }

  // ---- Фильтрация ----
  const filtered = items.filter((it) => {
    if (dq && !it.domainId.toLowerCase().includes(dq)) return false;
    if (filters.kinds.size > 0 && !filters.kinds.has(it.kind)) return false;
    if (filters.onlyBroken && it.brokenJoins.length === 0) return false;
    if (filters.onlyDeep && it.depth < 3) return false;
    if (q && !`${it.id} ${it.name} ${it.rootEntity}`.toLowerCase().includes(q)) return false;
    return true;
  });
  filtered.sort((a, b) => b.depth - a.depth || b.nodes - a.nodes || a.id.localeCompare(b.id));

  const covered = new Set<string>();
  for (const it of filtered) for (const e of it.entities) covered.add(e);

  const stats: HierarchyStats = {
    total: filtered.length,
    trees: filtered.filter((i) => i.kind === "tree").length,
    transitive: filtered.filter((i) => i.kind === "transitive").length,
    broken: filtered.filter((i) => i.brokenJoins.length > 0).length,
    maxDepth: filtered.reduce((m, i) => Math.max(m, i.depth), 0),
    coveredEntities: covered.size,
  };

  return { items: filtered, stats, total: filtered.length };
}
import type {
  EntityLinkage,
  EntityRecord,
  ModelIndex,
} from "../../../shared/model-types";
import type { FacetItem } from "./attribute-search";
import { linkageKey, type LinkageUsageIndex } from "./linkage-usages";

// ============ Типы ============

export type LinkageMatchBy = "id" | "name" | "side" | "domain" | "attribute";

export interface LinkageHit {
  /** "domainId#linkageId". */
  key: string;
  linkage: EntityLinkage;
  side1Entity: EntityRecord | null;
  side2Entity: EntityRecord | null;
  matchedBy: LinkageMatchBy;
  score: number;
}

export type LinkageSideMode = "any" | "side1" | "side2";

export interface LinkageFilterState {
  query: string;
  /** Подстрока в ID домена связи (регистронезависимо). */
  domainQuery: string;
  /** FQID сущности — фильтр по стороне связи. */
  sideFqid: string | null;
  sideMode: LinkageSideMode;
  /** Учитывать наследников: связь родителя матчит и дочерние сущности. */
  sideIncludeDescendants: boolean;
  types: Set<string>;
  onlySymmetric: boolean;
  onlyUndirected: boolean;
  onlyWithAttributes: boolean;
  onlyHiddenOnGraph: boolean;
  onlyUseForSearch: boolean;
  /** Сторона связи отсутствует в модели. */
  onlyOrphan: boolean;
  /** Несколько связей между одной и той же парой сущностей. */
  onlyDuplicate: boolean;
  /** Связь нигде не используется (нужен usageIndex). */
  onlyUnused: boolean;
}

export const EMPTY_LINKAGE_FILTERS: LinkageFilterState = {
  query: "",
  domainQuery: "",
  sideFqid: null,
  sideMode: "any",
  sideIncludeDescendants: true,
  types: new Set(),
  onlySymmetric: false,
  onlyUndirected: false,
  onlyWithAttributes: false,
  onlyHiddenOnGraph: false,
  onlyUseForSearch: false,
  onlyOrphan: false,
  onlyDuplicate: false,
  onlyUnused: false,
};

export interface LinkageFacets {
  types: FacetItem[];
  flags: {
    total: number;
    symmetric: number;
    undirected: number;
    withAttributes: number;
    hiddenOnGraph: number;
    useForSearch: number;
    orphan: number;
    duplicate: number;
    unused: number;
  };
}

export type LinkageSortBy = "relevance" | "id" | "domain" | "type";

export interface LinkageSearchResult {
  hits: LinkageHit[];
  facets: LinkageFacets;
  total: number;
  truncated: boolean;
}

export interface LinkageSearchOptions {
  limit?: number;
  sortBy?: LinkageSortBy;
  /** Индекс использований — для флага «не используется». */
  usageIndex?: LinkageUsageIndex | null;
}

// ============ Helpers ============

export function hasActiveLinkageFilters(f: LinkageFilterState): boolean {
  return (
    !!f.query.trim() ||
    !!f.domainQuery.trim() ||
    !!f.sideFqid ||
    f.types.size > 0 ||
    f.onlySymmetric ||
    f.onlyUndirected ||
    f.onlyWithAttributes ||
    f.onlyHiddenOnGraph ||
    f.onlyUseForSearch ||
    f.onlyOrphan ||
    f.onlyDuplicate ||
    f.onlyUnused
  );
}

/** a — предок b (или равны), по цепочке inherits. */
export function isAncestorOrEqual(
  index: ModelIndex,
  a: string,
  b: string,
): boolean {
  let cur = b.toLowerCase();
  const target = a.toLowerCase();
  let guard = 0;
  while (cur && guard < 32) {
    if (cur === target) return true;
    const rec = index.entitiesByFqid[cur];
    cur = rec?.inherits ? rec.inherits.toLowerCase() : "";
    guard++;
  }
  return false;
}

/** Сторона связи матчит выбранную сущность (с учётом наследования). */
export function sideMatchesEntity(
  index: ModelIndex,
  sideFqid: string,
  entityFqid: string,
  includeDescendants: boolean,
): boolean {
  const side = sideFqid.toLowerCase();
  const ent = entityFqid.toLowerCase();
  if (side === ent) return true;
  if (!includeDescendants) return false;
  return isAncestorOrEqual(index, ent, side) || isAncestorOrEqual(index, side, ent);
}

function localId(fqid: string): string {
  const slash = fqid.lastIndexOf("/");
  return slash >= 0 ? fqid.slice(slash + 1) : fqid;
}

function matchQuery(
  l: EntityLinkage,
  q: string,
): { matchedBy: LinkageMatchBy | null; score: number } {
  if (!q) return { matchedBy: "id", score: 0 };
  const idL = l.id.toLowerCase();
  const nameL = (l.name || "").toLowerCase();
  const s1 = l.side1Fqid.toLowerCase();
  const s2 = l.side2Fqid.toLowerCase();
  const s1Local = localId(s1);
  const s2Local = localId(s2);
  const domainL = l.domainId.toLowerCase();

  if (idL === q) return { matchedBy: "id", score: 1000 };
  if (nameL === q) return { matchedBy: "name", score: 900 };
  if (idL.startsWith(q)) return { matchedBy: "id", score: 750 };
  if (nameL.startsWith(q)) return { matchedBy: "name", score: 700 };
  if (s1 === q || s2 === q || s1Local === q || s2Local === q)
    return { matchedBy: "side", score: 650 };
  if (idL.includes(q)) return { matchedBy: "id", score: 500 };
  if (nameL.includes(q)) return { matchedBy: "name", score: 400 };
  if (s1.includes(q) || s2.includes(q)) return { matchedBy: "side", score: 350 };
  if (domainL.includes(q)) return { matchedBy: "domain", score: 300 };
  for (const a of l.attributes || []) {
    if (
      a.id.toLowerCase().includes(q) ||
      (a.name || "").toLowerCase().includes(q)
    )
      return { matchedBy: "attribute", score: 250 };
  }
  return { matchedBy: null, score: 0 };
}

function sortHits(hits: LinkageHit[], sortBy: LinkageSortBy, q: string): void {
  if (sortBy === "relevance" && !q) sortBy = "id";
  hits.sort((a, b) => {
    switch (sortBy) {
      case "id":
        return a.linkage.id.localeCompare(b.linkage.id) || a.key.localeCompare(b.key);
      case "domain":
        return (
          a.linkage.domainId.localeCompare(b.linkage.domainId) ||
          a.linkage.id.localeCompare(b.linkage.id)
        );
      case "type":
        return (
          a.linkage.type.localeCompare(b.linkage.type) ||
          a.linkage.id.localeCompare(b.linkage.id) ||
          a.key.localeCompare(b.key)
        );
      case "relevance":
      default: {
        if (b.score !== a.score) return b.score - a.score;
        const la = a.linkage.id.length;
        const lb = b.linkage.id.length;
        if (la !== lb) return la - lb;
        return a.key.localeCompare(b.key);
      }
    }
  });
}

// ============ Главный поиск ============

export function searchLinkages(
  index: ModelIndex,
  filters: LinkageFilterState,
  options: LinkageSearchOptions = {},
): LinkageSearchResult {
  const q = filters.query.trim().toLowerCase();
  const domainQ = filters.domainQuery.trim().toLowerCase();
  const limit = options.limit ?? 300;
  const sortBy = options.sortBy ?? "relevance";
  const hasTypes = filters.types.size > 0;
  const sideFqid = filters.sideFqid?.toLowerCase() || null;
  const usageIndex = options.usageIndex ?? null;

  // Дубли: несколько связей между одной и той же парой сторон
  const pairCount = new Map<string, number>();
  for (const l of index.entityLinkages) {
    const pair = [l.side1Fqid.toLowerCase(), l.side2Fqid.toLowerCase()].sort().join("|");
    pairCount.set(pair, (pairCount.get(pair) || 0) + 1);
  }
  const isOrphan = (l: EntityLinkage): boolean =>
    !index.entitiesByFqid[l.side1Fqid.toLowerCase()] ||
    !index.entitiesByFqid[l.side2Fqid.toLowerCase()];
  const isDuplicate = (l: EntityLinkage): boolean =>
    (pairCount.get([l.side1Fqid.toLowerCase(), l.side2Fqid.toLowerCase()].sort().join("|")) || 0) > 1;
  const isUnused = (l: EntityLinkage): boolean =>
    !!usageIndex && !usageIndex.has(linkageKey(l.domainId, l.id));

  const allHits: LinkageHit[] = [];
  for (const l of index.entityLinkages) {
    const { matchedBy, score } = matchQuery(l, q);
    if (!matchedBy) continue;
    allHits.push({
      key: `${l.domainId}#${l.id}`,
      linkage: l,
      side1Entity: index.entitiesByFqid[l.side1Fqid.toLowerCase()] || null,
      side2Entity: index.entitiesByFqid[l.side2Fqid.toLowerCase()] || null,
      matchedBy,
      score,
    });
  }

  const passes = (h: LinkageHit, except: string): boolean => {
    const l = h.linkage;
    if (domainQ && !l.domainId.toLowerCase().includes(domainQ)) return false;
    if (sideFqid) {
      const m1 = sideMatchesEntity(index, l.side1Fqid, sideFqid, filters.sideIncludeDescendants);
      const m2 = sideMatchesEntity(index, l.side2Fqid, sideFqid, filters.sideIncludeDescendants);
      if (filters.sideMode === "side1" && !m1) return false;
      if (filters.sideMode === "side2" && !m2) return false;
      if (filters.sideMode === "any" && !m1 && !m2) return false;
    }
    if (except !== "types" && hasTypes && !filters.types.has(l.type.toLowerCase()))
      return false;
    if (except !== "onlySymmetric" && filters.onlySymmetric && !l.symmetric)
      return false;
    if (except !== "onlyUndirected" && filters.onlyUndirected && l.undirected !== true)
      return false;
    if (
      except !== "onlyWithAttributes" &&
      filters.onlyWithAttributes &&
      !(l.attributes && l.attributes.length > 0)
    )
      return false;
    if (
      except !== "onlyHiddenOnGraph" &&
      filters.onlyHiddenOnGraph &&
      !(l.excludeOnGraph === true || l.excludeOnGraph === "off")
    )
      return false;
    if (except !== "onlyUseForSearch" && filters.onlyUseForSearch && l.useForSearch !== true)
      return false;
    if (except !== "onlyOrphan" && filters.onlyOrphan && !isOrphan(l)) return false;
    if (except !== "onlyDuplicate" && filters.onlyDuplicate && !isDuplicate(l)) return false;
    if (except !== "onlyUnused" && filters.onlyUnused && !isUnused(l)) return false;
    return true;
  };

  const typeCount = new Map<string, number>();
  for (const h of allHits) {
    if (passes(h, "types")) {
      typeCount.set(h.linkage.type, (typeCount.get(h.linkage.type) || 0) + 1);
    }
  }
  const types: FacetItem[] = Array.from(typeCount.entries())
    .map(([value, count]) => ({
      value,
      count,
      active: filters.types.has(value.toLowerCase()),
    }))
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      if (b.count !== a.count) return b.count - a.count;
      return a.value.localeCompare(b.value);
    });

  const facets: LinkageFacets = {
    types,
    flags: {
      total: allHits.filter((h) => passes(h, "")).length,
      symmetric: allHits.filter((h) => h.linkage.symmetric && passes(h, "onlySymmetric")).length,
      undirected: allHits.filter((h) => h.linkage.undirected === true && passes(h, "onlyUndirected")).length,
      withAttributes: allHits.filter(
        (h) => (h.linkage.attributes?.length || 0) > 0 && passes(h, "onlyWithAttributes"),
      ).length,
      hiddenOnGraph: allHits.filter(
        (h) =>
          (h.linkage.excludeOnGraph === true || h.linkage.excludeOnGraph === "off") &&
          passes(h, "onlyHiddenOnGraph"),
      ).length,
      useForSearch: allHits.filter(
        (h) => h.linkage.useForSearch === true && passes(h, "onlyUseForSearch"),
      ).length,
      orphan: allHits.filter((h) => isOrphan(h.linkage) && passes(h, "onlyOrphan")).length,
      duplicate: allHits.filter((h) => isDuplicate(h.linkage) && passes(h, "onlyDuplicate")).length,
      unused: allHits.filter((h) => isUnused(h.linkage) && passes(h, "onlyUnused")).length,
    },
  };

  const filtered = allHits.filter((h) => passes(h, ""));
  sortHits(filtered, sortBy, q);

  return {
    hits: filtered.slice(0, limit),
    facets,
    total: filtered.length,
    truncated: filtered.length > limit,
  };
}
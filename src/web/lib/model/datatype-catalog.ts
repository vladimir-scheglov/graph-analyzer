import type {
  DataTypeRecord,
  ModelIndex,
  SequenceRecord,
} from "../../../shared/model-types";

// ============ Типы ============

export interface DataTypeHit {
  key: string;
  record: DataTypeRecord;
  /** Сколько атрибутов используют тип (включая вложенные). */
  usageCount: number;
  /** Примеры ключей атрибутов-потребителей. */
  usedBy: string[];
  /** Домены, где объявлен тип с тем же id (кросс-доменные дубли). */
  duplicateDomains: string[];
}

export interface SequenceHit {
  key: string;
  record: SequenceRecord;
  usageCount: number;
  usedBy: string[];
}

export interface DataTypeFacets {
  kinds: Array<{ value: string; count: number; active: boolean }>;
  flags: { total: number; unused: number; duplicates: number };
}

export interface DataTypeFilterState {
  query: string;
  domainQuery: string;
  kinds: Set<string>;
  onlyUnused: boolean;
  onlyDuplicates: boolean;
}

export const EMPTY_DATATYPE_FILTERS: DataTypeFilterState = {
  query: "",
  domainQuery: "",
  kinds: new Set(),
  onlyUnused: false,
  onlyDuplicates: false,
};

export interface DataTypeSearchResult {
  hits: DataTypeHit[];
  facets: DataTypeFacets;
  total: number;
  truncated: boolean;
}

// ============ Helpers ============

export function hasActiveDataTypeFilters(f: DataTypeFilterState): boolean {
  return (
    !!f.query.trim() ||
    !!f.domainQuery.trim() ||
    f.kinds.size > 0 ||
    f.onlyUnused ||
    f.onlyDuplicates
  );
}

/**
 * Использование типов данных атрибутами. Ключ — `domain#typeid` (lowercase):
 * локальная ссылка резолвится в домене сущности, FQID — в своём домене.
 * Иначе одноимённые типы разных доменов ошибочно делят использование.
 */
export function buildDataTypeUsage(
  index: ModelIndex,
): Map<string, { count: number; keys: string[] }> {
  const map = new Map<string, { count: number; keys: string[] }>();
  const add = (key: string, attrKey: string): void => {
    const e = map.get(key);
    if (e) {
      e.count++;
      if (e.keys.length < 8) e.keys.push(attrKey);
    } else {
      map.set(key, { count: 1, keys: [attrKey] });
    }
  };
  for (const ent of index.entities) {
    const dom = ent.domainId.toLowerCase();
    const visit = (a: { id: string; dataType: string; nestedAttributes?: any[] }): void => {
      const dt = (a.dataType || "").toLowerCase();
      if (dt) {
        const key = dt.includes("/") ? dt.replace("/", "#") : `${dom}#${dt}`;
        add(key, `${ent.fqid}#${a.id}`);
      }
      for (const na of a.nestedAttributes || []) visit(na);
    };
    for (const a of ent.attributes) visit(a);
  }
  return map;
}

/** Использование последовательностей: ключ — FQID `domain/seqId` (lowercase). */
export function buildSequenceUsage(
  index: ModelIndex,
): Map<string, { count: number; keys: string[] }> {
  const map = new Map<string, { count: number; keys: string[] }>();
  const add = (key: string, attrKey: string): void => {
    const e = map.get(key);
    if (e) {
      e.count++;
      if (e.keys.length < 8) e.keys.push(attrKey);
    } else {
      map.set(key, { count: 1, keys: [attrKey] });
    }
  };
  for (const ent of index.entities) {
    const dom = ent.domainId.toLowerCase();
    const visit = (a: { id: string; sequence?: string; nestedAttributes?: any[] }): void => {
      const seq = (a.sequence || "").toLowerCase();
      if (seq) add(seq.includes("/") ? seq : `${dom}/${seq}`, `${ent.fqid}#${a.id}`);
      for (const na of a.nestedAttributes || []) visit(na);
    };
    for (const a of ent.attributes) visit(a);
  }
  return map;
}

// ============ Поиск типов ============

export function searchDataTypes(
  index: ModelIndex,
  filters: DataTypeFilterState,
  usage: Map<string, { count: number; keys: string[] }>,
  limit = 300,
  sortBy: "usage" | "id" | "name" | "kind" = "usage",
): DataTypeSearchResult {
  const q = filters.query.trim().toLowerCase();
  const domainQ = filters.domainQuery.trim().toLowerCase();

  // дубли id между доменами
  const domainsById = new Map<string, Set<string>>();
  for (const t of index.dataTypes) {
    const id = t.id.toLowerCase();
    const set = domainsById.get(id) || new Set<string>();
    set.add(t.domainId);
    domainsById.set(id, set);
  }

  const all: DataTypeHit[] = [];
  for (const t of index.dataTypes) {
    if (q) {
      const hay = `${t.id} ${t.name} ${t.description}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const u = usage.get(`${t.domainId}#${t.id}`.toLowerCase());
    const dupDomains = [...(domainsById.get(t.id.toLowerCase()) || [])].filter(
      (d) => d !== t.domainId,
    );
    all.push({
      key: `${t.domainId}#${t.id}`,
      record: t,
      usageCount: u?.count || 0,
      usedBy: u?.keys || [],
      duplicateDomains: dupDomains,
    });
  }

  const passes = (h: DataTypeHit, except: string): boolean => {
    if (domainQ && !h.record.domainId.toLowerCase().includes(domainQ)) return false;
    if (except !== "kinds" && filters.kinds.size > 0 && !filters.kinds.has(h.record.kind.toLowerCase()))
      return false;
    if (except !== "onlyUnused" && filters.onlyUnused && h.usageCount > 0) return false;
    if (except !== "onlyDuplicates" && filters.onlyDuplicates && h.duplicateDomains.length === 0)
      return false;
    return true;
  };

  const kindCount = new Map<string, number>();
  for (const h of all) {
    if (passes(h, "kinds")) {
      kindCount.set(h.record.kind, (kindCount.get(h.record.kind) || 0) + 1);
    }
  }
  const kinds = [...kindCount.entries()]
    .map(([value, count]) => ({
      value,
      count,
      active: filters.kinds.has(value.toLowerCase()),
    }))
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return b.count - a.count || a.value.localeCompare(b.value);
    });

  const filtered = all.filter((h) => passes(h, ""));
  filtered.sort((a, b) => {
    switch (sortBy) {
      case "id":
        return a.record.id.localeCompare(b.record.id) || a.key.localeCompare(b.key);
      case "name":
        return (a.record.name || a.record.id).localeCompare(b.record.name || b.record.id) || a.key.localeCompare(b.key);
      case "kind":
        return a.record.kind.localeCompare(b.record.kind) || b.usageCount - a.usageCount || a.key.localeCompare(b.key);
      default:
        return b.usageCount - a.usageCount || a.record.id.localeCompare(b.record.id) || a.key.localeCompare(b.key);
    }
  });

  return {
    hits: filtered.slice(0, limit),
    facets: {
      kinds,
      flags: {
        total: filtered.length,
        unused: all.filter((h) => h.usageCount === 0 && passes(h, "onlyUnused")).length,
        duplicates: all.filter((h) => h.duplicateDomains.length > 0 && passes(h, "onlyDuplicates")).length,
      },
    },
    total: filtered.length,
    truncated: filtered.length > limit,
  };
}

// ============ Последовательности ============

export function searchSequences(
  index: ModelIndex,
  query: string,
  domainQuery: string,
  onlyUnused: boolean,
  usage: Map<string, { count: number; keys: string[] }>,
  limit = 300,
): { hits: SequenceHit[]; total: number; truncated: boolean } {
  const q = query.trim().toLowerCase();
  const domainQ = domainQuery.trim().toLowerCase();
  const all: SequenceHit[] = [];
  for (const s of index.sequences) {
    if (q && !`${s.id} ${s.description}`.toLowerCase().includes(q)) continue;
    if (domainQ && !s.domainId.toLowerCase().includes(domainQ)) continue;
    const u = usage.get(`${s.domainId}/${s.id}`.toLowerCase());
    const usageCount = u?.count || 0;
    if (onlyUnused && usageCount > 0) continue;
    all.push({
      key: `${s.domainId}#${s.id}`,
      record: s,
      usageCount,
      usedBy: u?.keys || [],
    });
  }
  all.sort(
    (a, b) =>
      b.usageCount - a.usageCount || a.record.id.localeCompare(b.record.id),
  );
  return {
    hits: all.slice(0, limit),
    total: all.length,
    truncated: all.length > limit,
  };
}
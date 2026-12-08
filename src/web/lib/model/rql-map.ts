import type { ModelIndex } from "../../../shared/model-types";
import { rqlComplexity } from "./datarules-map";

// ============ Типы ============

export type RqlSourceKind = "dataRule" | "uiRule";

export interface RqlExpression {
  key: string;
  source: string;
  kind: RqlSourceKind;
  /** condition / expression / constraint. */
  field: string;
  domainId: string;
  ownerId: string;
  ownerFqid: string;
  ownerName: string;
  entity: string | null;
  complexity: number;
  functions: string[];
  aliases: string[];
}

export interface RqlMapFilters {
  query: string;
  domainQuery: string;
  kinds: Set<string>;
  minComplexity: number;
  sortBy: "complexity" | "domain" | "kind";
}

export const EMPTY_RQL_FILTERS: RqlMapFilters = {
  query: "",
  domainQuery: "",
  kinds: new Set(),
  minComplexity: 0,
  sortBy: "complexity",
};

export interface RqlMapStats {
  total: number;
  byKind: Record<string, number>;
  topFunctions: Array<{ name: string; count: number }>;
  topAliases: Array<{ name: string; count: number }>;
  maxComplexity: number;
}

export interface RqlMapResult {
  expressions: RqlExpression[];
  stats: RqlMapStats;
  total: number;
  truncated: boolean;
}

// ============ Helpers ============

const FN_RE = /([A-Za-z_]\w*)\s*\(/g;
const ALIAS_RE = /@([A-Za-z_]\w*)/g;
// служебные слова, которые не являются функциями
const NOT_FN = new Set(["if", "and", "or", "not", "in", "is", "like", "between"]);

function extractFunctions(src: string): string[] {
  const out = new Set<string>();
  let m: RegExpExecArray | null;
  FN_RE.lastIndex = 0;
  while ((m = FN_RE.exec(src))) {
    const name = m[1].toLowerCase();
    if (!NOT_FN.has(name)) out.add(name);
  }
  return [...out];
}

function extractAliases(src: string): string[] {
  const out = new Set<string>();
  let m: RegExpExecArray | null;
  ALIAS_RE.lastIndex = 0;
  while ((m = ALIAS_RE.exec(src))) out.add("@" + m[1].toLowerCase());
  return [...out];
}

/** Убрать маркеры <<RQL>> и лишние пробелы для отображения. */
function cleanSrc(src: string): string {
  return src.replace(/<<RQL>>/g, "").trim();
}

// ============ Сбор ============

export function buildRqlMap(
  index: ModelIndex,
  filters: RqlMapFilters,
  limit = 400,
): RqlMapResult {
  const all: RqlExpression[] = [];

  const push = (
    raw: unknown,
    kind: RqlSourceKind,
    field: string,
    domainId: string,
    ownerId: string,
    ownerName: string,
    entity: string | null,
  ): void => {
    if (typeof raw !== "string") return;
    const source = cleanSrc(raw);
    if (!source) return;
    all.push({
      key: `${domainId}#${ownerId}#${field}#${all.length}`,
      source,
      kind,
      field,
      domainId,
      ownerId,
      ownerFqid: `${domainId}/${ownerId}`,
      ownerName: ownerName || ownerId,
      entity,
      complexity: rqlComplexity(source),
      functions: extractFunctions(source),
      aliases: extractAliases(source),
    });
  };

  for (const r of index.dataRules || []) {
    const ent = r.entity || null;
    push(r.condition, "dataRule", "condition", r.domainId, r.id, r.name, ent);
    for (const a of r.attributes || []) {
      push(a.expression, "dataRule", "expression", r.domainId, r.id, r.name, ent);
      push(a.constraint, "dataRule", "constraint", r.domainId, r.id, r.name, ent);
    }
    for (const l of r.linkages || []) {
      push(l.expression, "dataRule", "expression", r.domainId, r.id, r.name, ent);
      push(l.constraint, "dataRule", "constraint", r.domainId, r.id, r.name, ent);
    }
    const nested: any = r.nested;
    for (const a of nested?.attributes || []) {
      push(a.expression, "dataRule", "expression", r.domainId, r.id, r.name, ent);
      push(a.constraint, "dataRule", "constraint", r.domainId, r.id, r.name, ent);
    }
    for (const it of nested?.items || []) {
      push(it.expression, "dataRule", "expression", r.domainId, r.id, r.name, ent);
      push(it.constraint, "dataRule", "constraint", r.domainId, r.id, r.name, ent);
    }
  }

  for (const r of index.uiRules || []) {
    push(r.condition, "uiRule", "condition", r.domainId, r.id, r.name, r.view || null);
  }

  // ── Фильтрация ──
  const q = filters.query.trim().toLowerCase();
  const dq = filters.domainQuery.trim().toLowerCase();
  const filtered = all.filter((e) => {
    if (dq && !e.domainId.toLowerCase().includes(dq)) return false;
    if (filters.kinds.size > 0 && !filters.kinds.has(e.kind)) return false;
    if (e.complexity < filters.minComplexity) return false;
    if (q && !`${e.source} ${e.ownerId} ${e.ownerName} ${e.entity || ""}`.toLowerCase().includes(q)) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (filters.sortBy === "domain") return a.domainId.localeCompare(b.domainId) || b.complexity - a.complexity;
    if (filters.sortBy === "kind") return a.kind.localeCompare(b.kind) || b.complexity - a.complexity;
    return b.complexity - a.complexity || a.ownerFqid.localeCompare(b.ownerFqid);
  });

  // ── Статистика (по отфильтрованным) ──
  const byKind: Record<string, number> = {};
  const fnCount = new Map<string, number>();
  const aliasCount = new Map<string, number>();
  let maxComplexity = 0;
  for (const e of filtered) {
    byKind[e.kind] = (byKind[e.kind] || 0) + 1;
    maxComplexity = Math.max(maxComplexity, e.complexity);
    for (const f of e.functions) fnCount.set(f, (fnCount.get(f) || 0) + 1);
    for (const a of e.aliases) aliasCount.set(a, (aliasCount.get(a) || 0) + 1);
  }
  const top = (m: Map<string, number>) =>
    [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 12);

  return {
    expressions: filtered.slice(0, limit),
    stats: {
      total: filtered.length,
      byKind,
      topFunctions: top(fnCount),
      topAliases: top(aliasCount),
      maxComplexity,
    },
    total: filtered.length,
    truncated: filtered.length > limit,
  };
}
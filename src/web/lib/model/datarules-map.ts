import type { DataRuleRecord, ModelIndex } from "../../../shared/model-types";

// ============ Типы ============

export type ConditionKind = "always" | "never" | "rql";

export interface DataRuleHit {
  key: string;
  record: DataRuleRecord;
  conditionKind: ConditionKind;
  /** Эвристическая сложность RQL-условия (0 для always/never). */
  complexity: number;
  /** Ключ группировки: домен/сущность (или связь). */
  groupKey: string;
  groupName: string;
}

export interface DataRuleGroup {
  key: string;
  domainId: string;
  name: string;
  rules: DataRuleHit[];
  effects: Record<string, number>;
  /** allowed и default на одном атрибуте. */
  conflict: boolean;
}

export interface DataRulesMapStats {
  total: number;
  byEffect: Record<string, number>;
  byTarget: Record<string, number>;
  always: number;
  never: number;
  conflicts: number;
}

export interface DataRulesFilterState {
  query: string;
  domainQuery: string;
  effects: Set<string>;
  targets: Set<string>;
  condition: "" | ConditionKind;
  onlyConflicts: boolean;
}

export const EMPTY_DATARULES_FILTERS: DataRulesFilterState = {
  query: "",
  domainQuery: "",
  effects: new Set(),
  targets: new Set(),
  condition: "",
  onlyConflicts: false,
};

export interface DataRulesMapResult {
  groups: DataRuleGroup[];
  stats: DataRulesMapStats;
  total: number;
}

// ============ Helpers ============

export function conditionKindOf(r: DataRuleRecord): ConditionKind {
  if (r.condition === true) return "always";
  if (r.condition === false) return "never";
  return "rql";
}

/** Простая эвристика сложности: вызовы функций + глубина скобок + длина. */
export function rqlComplexity(src: string): number {
  if (!src) return 0;
  const calls = (src.match(/[A-Za-z_]\w*\s*\(/g) || []).length;
  let depth = 0;
  let max = 0;
  for (const ch of src) {
    if (ch === "(") { depth++; max = Math.max(max, depth); }
    else if (ch === ")") depth = Math.max(0, depth - 1);
  }
  return calls + max + Math.floor(src.length / 60);
}

function groupOf(r: DataRuleRecord): { key: string; name: string; domainId: string } {
  if (r.target === "linkage" && r.linkage) {
    const ref = r.linkage.toLowerCase();
    const domainId = ref.includes("/") ? ref.slice(0, ref.indexOf("/")) : r.domainId;
    const id = ref.includes("/") ? ref.slice(ref.lastIndexOf("/") + 1) : ref;
    return { key: `${domainId}#${id}`, name: id, domainId };
  }
  const ent = (r.entity || "").toLowerCase();
  const domainId = ent.includes("/") ? ent.slice(0, ent.indexOf("/")) : r.domainId;
  const id = ent.includes("/") ? ent.slice(ent.lastIndexOf("/") + 1) : ent;
  return { key: `${domainId}#${id || "—"}`, name: id || "—", domainId };
}

/** Атрибуты, которых касается правило (для детекции конфликтов эффектов). */
function affectedAttrs(r: DataRuleRecord): string[] {
  const out: string[] = [];
  if (r.attribute) out.push(r.attribute.toLowerCase());
  for (const a of r.attributes || []) if (a.attribute) out.push(a.attribute.toLowerCase());
  const nested: any = r.nested;
  for (const a of nested?.attributes || []) if (a.attribute) out.push(a.attribute.toLowerCase());
  return out.length ? out : ["*"];
}

// ============ Построение карты ============

export function buildDataRulesMap(
  index: ModelIndex,
  filters: DataRulesFilterState,
): DataRulesMapResult {
  const q = filters.query.trim().toLowerCase();
  const domainQ = filters.domainQuery.trim().toLowerCase();

  const hits: DataRuleHit[] = [];
  for (const r of index.dataRules || []) {
    if (domainQ && !r.domainId.toLowerCase().includes(domainQ)) continue;
    if (filters.effects.size > 0 && !filters.effects.has((r.effect || "").toLowerCase())) continue;
    if (filters.targets.size > 0 && !filters.targets.has((r.target || "").toLowerCase())) continue;
    const ck = conditionKindOf(r);
    if (filters.condition && ck !== filters.condition) continue;
    if (q) {
      const hay = `${r.id} ${r.name} ${r.description} ${r.entity || ""} ${r.linkage || ""}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const g = groupOf(r);
    hits.push({
      key: `${r.domainId}#${r.id}`,
      record: r,
      conditionKind: ck,
      complexity: ck === "rql" ? rqlComplexity(String(r.condition)) : 0,
      groupKey: g.key,
      groupName: g.name,
    });
  }

  // группировка
  const byGroup = new Map<string, DataRuleHit[]>();
  for (const h of hits) {
    const list = byGroup.get(h.groupKey);
    if (list) list.push(h);
    else byGroup.set(h.groupKey, [h]);
  }

  const groups: DataRuleGroup[] = [];
  let conflicts = 0;
  for (const [key, rules] of byGroup) {
    const effects: Record<string, number> = {};
    // конфликт: allowed + default на одном атрибуте
    const attrEffects = new Map<string, Set<string>>();
    for (const h of rules) {
      const eff = (h.record.effect || "").toLowerCase();
      effects[eff] = (effects[eff] || 0) + 1;
      for (const attr of affectedAttrs(h.record)) {
        const set = attrEffects.get(attr) || new Set<string>();
        set.add(eff);
        attrEffects.set(attr, set);
      }
    }
    let conflict = false;
    for (const set of attrEffects.values()) {
      if (set.has("allowed") && set.has("default")) conflict = true;
    }
    if (conflict) conflicts++;
    if (filters.onlyConflicts && !conflict) continue;
    rules.sort((a, b) => b.complexity - a.complexity || a.record.id.localeCompare(b.record.id));
    const domainId = rules[0].record.domainId;
    groups.push({ key, domainId, name: rules[0].groupName, rules, effects, conflict });
  }
  groups.sort((a, b) => b.rules.length - a.rules.length || a.key.localeCompare(b.key));

  const stats: DataRulesMapStats = {
    total: hits.length,
    byEffect: {},
    byTarget: {},
    always: hits.filter((h) => h.conditionKind === "always").length,
    never: hits.filter((h) => h.conditionKind === "never").length,
    conflicts,
  };
  for (const h of hits) {
    const eff = (h.record.effect || "").toLowerCase();
    stats.byEffect[eff] = (stats.byEffect[eff] || 0) + 1;
    const tg = (h.record.target || "").toLowerCase();
    stats.byTarget[tg] = (stats.byTarget[tg] || 0) + 1;
  }

  return { groups, stats, total: hits.length };
}
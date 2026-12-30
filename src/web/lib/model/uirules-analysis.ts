import type { ModelIndex, UiPresetRecord, UiRuleRecord } from "../../../shared/model-types";

// ============ Типы ============

export interface UiRuleHit {
  key: string;
  record: UiRuleRecord;
  /** Число целей (виджеты + группы + колонки). */
  targetsCount: number;
  presetRefs: string[];
}

export interface UiRuleGroup {
  key: string;
  domainId: string;
  view: string;
  rules: UiRuleHit[];
  effects: Record<string, number>;
  /** Одна цель затронута несколькими правилами. */
  overlap: boolean;
}

export interface UiPresetUsage {
  key: string;
  record: UiPresetRecord;
  usageCount: number;
  usedBy: string[];
}

export interface UiRulesFilterState {
  query: string;
  domainQuery: string;
  effects: Set<string>;
  targets: Set<string>;
  onlyOverlaps: boolean;
}

export const EMPTY_UIRULES_FILTERS: UiRulesFilterState = {
  query: "",
  domainQuery: "",
  effects: new Set(),
  targets: new Set(),
  onlyOverlaps: false,
};

export interface UiRulesAnalysisResult {
  groups: UiRuleGroup[];
  presets: UiPresetUsage[];
  stats: {
    total: number;
    byEffect: Record<string, number>;
    byTarget: Record<string, number>;
    overlaps: number;
    unusedPresets: number;
  };
}

// ============ Helpers ============

function presetRefsOf(r: UiRuleRecord): string[] {
  const out: string[] = [...(r.presets || [])];
  for (const w of r.widgets || []) out.push(...(w.presets || []));
  for (const g of r.groups || []) out.push(...(g.presets || []));
  for (const c of r.columns || []) out.push(...(c.presets || []));
  return out;
}

function targetKeysOf(r: UiRuleRecord): string[] {
  const out: string[] = [];
  for (const w of r.widgets || []) out.push(`w:${w.widget}`);
  for (const g of r.groups || []) out.push(`g:${g.group}`);
  for (const c of r.columns || []) out.push(`c:${c.column}`);
  return out;
}

// ============ Анализ ============

export function analyzeUiRules(
  index: ModelIndex,
  filters: UiRulesFilterState,
): UiRulesAnalysisResult {
  const q = filters.query.trim().toLowerCase();
  const domainQ = filters.domainQuery.trim().toLowerCase();

  const hits: UiRuleHit[] = [];
  for (const r of index.uiRules || []) {
    if (domainQ && !r.domainId.toLowerCase().includes(domainQ)) continue;
    if (filters.effects.size > 0 && !filters.effects.has((r.effect || "").toLowerCase())) continue;
    if (filters.targets.size > 0 && !filters.targets.has((r.target || "").toLowerCase())) continue;
    if (q) {
      const hay = `${r.id} ${r.name} ${r.view} ${r.description}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    hits.push({
      key: `${r.domainId}#${r.id}`,
      record: r,
      targetsCount: targetKeysOf(r).length,
      presetRefs: presetRefsOf(r),
    });
  }

  const byView = new Map<string, UiRuleHit[]>();
  for (const h of hits) {
    const key = `${h.record.domainId}#${h.record.view || "—"}`.toLowerCase();
    const list = byView.get(key);
    if (list) list.push(h);
    else byView.set(key, [h]);
  }

  const groups: UiRuleGroup[] = [];
  let overlaps = 0;
  for (const [key, rules] of byView) {
    const effects: Record<string, number> = {};
    const targetCount = new Map<string, number>();
    for (const h of rules) {
      const eff = (h.record.effect || "").toLowerCase();
      effects[eff] = (effects[eff] || 0) + 1;
      for (const tk of targetKeysOf(h.record)) {
        targetCount.set(tk, (targetCount.get(tk) || 0) + 1);
      }
    }
    let overlap = false;
    for (const n of targetCount.values()) if (n > 1) overlap = true;
    if (overlap) overlaps++;
    if (filters.onlyOverlaps && !overlap) continue;
    rules.sort((a, b) => b.targetsCount - a.targetsCount || a.record.id.localeCompare(b.record.id));
    groups.push({
      key,
      domainId: rules[0].record.domainId,
      view: rules[0].record.view || "—",
      rules,
      effects,
      overlap,
    });
  }
  groups.sort((a, b) => b.rules.length - a.rules.length || a.key.localeCompare(b.key));

  // Использование пресетов
  const presetUsage = new Map<string, { count: number; usedBy: string[] }>();
  for (const h of hits) {
    for (const p of h.presetRefs) {
      const pk = `${h.record.domainId}#${p}`.toLowerCase();
      const ruleFqid = `${h.record.domainId}/${h.record.id}`;
      const e = presetUsage.get(pk);
      if (e) { e.count++; if (e.usedBy.length < 8) e.usedBy.push(ruleFqid); }
      else presetUsage.set(pk, { count: 1, usedBy: [ruleFqid] });
    }
  }
  const presets: UiPresetUsage[] = (index.uiPresets || []).map((p) => {
    const u = presetUsage.get(`${p.domainId}#${p.id}`.toLowerCase());
    return {
      key: `${p.domainId}#${p.id}`,
      record: p,
      usageCount: u?.count || 0,
      usedBy: u?.usedBy || [],
    };
  });
  presets.sort((a, b) => b.usageCount - a.usageCount || a.record.id.localeCompare(b.record.id));

  const stats = {
    total: hits.length,
    byEffect: {} as Record<string, number>,
    byTarget: {} as Record<string, number>,
    overlaps,
    unusedPresets: presets.filter((p) => p.usageCount === 0).length,
  };
  for (const h of hits) {
    const eff = (h.record.effect || "").toLowerCase();
    stats.byEffect[eff] = (stats.byEffect[eff] || 0) + 1;
    const tg = (h.record.target || "").toLowerCase();
    stats.byTarget[tg] = (stats.byTarget[tg] || 0) + 1;
  }

  return { groups, presets, stats };
}
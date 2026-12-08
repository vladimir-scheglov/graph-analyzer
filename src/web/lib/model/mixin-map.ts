import type { MixinRecord, ModelIndex } from "../../../shared/model-types";

// ============ Типы ============

export interface MixinAdds {
  tabs: string[];
  menu: string[];
  actionPanel: string[];
  components: number;
}

export interface MixinConflictInfo {
  /** Конфликтующие вкладки. */
  tabs: string[];
  /** С кем конфликт (источники других примесей). */
  with: string[];
}

export interface MixinHit {
  key: string;
  record: MixinRecord;
  targetDomain: string;
  targetExists: boolean;
  crossDomain: boolean;
  adds: MixinAdds;
  conflict: boolean;
  conflictInfo: MixinConflictInfo | null;
  broken: string[];
}

export interface MixinGroup {
  targetFqid: string;
  targetName: string;
  domainId: string;
  mixins: MixinHit[];
}

export interface MixinFilterState {
  query: string;
  domainQuery: string;
  types: Set<string>;
  onlyCrossDomain: boolean;
  onlyConflicts: boolean;
  onlyBroken: boolean;
}

export const EMPTY_MIXIN_FILTERS: MixinFilterState = {
  query: "",
  domainQuery: "",
  types: new Set(),
  onlyCrossDomain: false,
  onlyConflicts: false,
  onlyBroken: false,
};

export interface MixinMapStats {
  total: number;
  crossDomain: number;
  conflicts: number;
  broken: number;
  byType: Record<string, number>;
}

export interface MixinMapResult {
  groups: MixinGroup[];
  hits: MixinHit[];
  stats: MixinMapStats;
  total: number;
}

const domainOf = (fqid: string): string => {
  const s = (fqid || "").toLowerCase();
  const slash = s.indexOf("/");
  return slash > 0 ? s.slice(0, slash) : "";
};

function addsOf(m: MixinRecord): MixinAdds {
  const add = m.view?.change?.add;
  const tabs = [
    ...(add?.tabs || []).map((t) => t.tab),
    ...(m.addedTabs || []),
  ];
  const menu = (add?.menu || []).map((a) => a.action);
  const actionPanel = (add?.actionPanel || []).map((a) => a.action);
  const components =
    (add?.components?.length || 0) +
    (m.addedComponents?.length || 0) +
    (m.addedBlocks?.length || 0);
  return {
    tabs: [...new Set(tabs)],
    menu: [...new Set(menu)],
    actionPanel: [...new Set(actionPanel)],
    components,
  };
}

// ============ Построение ============

export function buildMixinMap(
  index: ModelIndex,
  filters: MixinFilterState,
): MixinMapResult {
  const q = filters.query.trim().toLowerCase();
  const dq = filters.domainQuery.trim().toLowerCase();

  const conflictByTarget = new Map<string, { tabs: Set<string>; with: Set<string> }>();
  for (const c of index.stats?.mixinConflicts || []) {
    const key = c.targetFqid.toLowerCase();
    const e = conflictByTarget.get(key) || { tabs: new Set<string>(), with: new Set<string>() };
    for (const t of c.addedTabs || []) e.tabs.add(t);
    for (const w of c.conflictsWith || []) e.with.add(w);
    if (c.source) e.with.add(c.source);
    conflictByTarget.set(key, e);
  }
  const conflictTargets = new Set(conflictByTarget.keys());
  const linkageKeys = new Set<string>();
  for (const l of index.entityLinkages) {
    linkageKeys.add(`${l.domainId}/${l.id}`.toLowerCase());
    linkageKeys.add(`${l.domainId}#${l.id}`.toLowerCase());
  }
  const hasLinkage = (ref: string): boolean => {
    const r = ref.toLowerCase();
    return r.includes("/") ? linkageKeys.has(r) : linkageKeys.has(`${r}`);
  };

  const hits: MixinHit[] = [];
  for (const m of index.mixins || []) {
    const targetDomain = domainOf(m.targetEntityFqid);
    const targetExists = !!index.entitiesByFqid[m.targetEntityFqid.toLowerCase()];
    const crossDomain = !!targetDomain && targetDomain !== m.domainId.toLowerCase();
    const broken: string[] = [];
    if (!targetExists) broken.push("целевая сущность не найдена");
    if (m.type === "linkage" && m.linkageFqid && !hasLinkage(m.linkageFqid)) {
      broken.push("связь не найдена");
    }
    const adds = addsOf(m);
    if (q) {
      const hay = `${m.id} ${m.targetEntityFqid} ${m.sourceEntityFqid || ""} ${m.description}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const ci = conflictByTarget.get(m.targetEntityFqid.toLowerCase());
    hits.push({
      key: `${m.domainId}#${m.id}#${m.targetEntityFqid}`,
      record: m,
      targetDomain,
      targetExists,
      crossDomain,
      adds,
      conflict: conflictTargets.has(m.targetEntityFqid.toLowerCase()),
      conflictInfo: ci ? { tabs: [...ci.tabs], with: [...ci.with] } : null,
      broken,
    });
  }

  const passes = (h: MixinHit): boolean => {
    if (dq && !h.record.domainId.toLowerCase().includes(dq) && !h.targetDomain.includes(dq)) return false;
    if (filters.types.size > 0 && !filters.types.has(h.record.type)) return false;
    if (filters.onlyCrossDomain && !h.crossDomain) return false;
    if (filters.onlyConflicts && !h.conflict) return false;
    if (filters.onlyBroken && h.broken.length === 0) return false;
    return true;
  };
  const filtered = hits.filter(passes);

  // группировка по целевой сущности
  const byTarget = new Map<string, MixinHit[]>();
  for (const h of filtered) {
    const key = h.record.targetEntityFqid.toLowerCase();
    const list = byTarget.get(key);
    if (list) list.push(h);
    else byTarget.set(key, [h]);
  }
  const groups: MixinGroup[] = [...byTarget.entries()].map(([targetFqid, mixins]) => {
    const ent = index.entitiesByFqid[targetFqid];
    return {
      targetFqid,
      targetName: ent?.entityId || targetFqid.split("/")[1] || targetFqid,
      domainId: domainOf(targetFqid),
      mixins: mixins.sort((a, b) => a.record.domainId.localeCompare(b.record.domainId)),
    };
  });
  groups.sort((a, b) => b.mixins.length - a.mixins.length || a.targetFqid.localeCompare(b.targetFqid));

  const stats: MixinMapStats = {
    total: filtered.length,
    crossDomain: filtered.filter((h) => h.crossDomain).length,
    conflicts: filtered.filter((h) => h.conflict).length,
    broken: filtered.filter((h) => h.broken.length > 0).length,
    byType: {},
  };
  for (const h of filtered) stats.byType[h.record.type] = (stats.byType[h.record.type] || 0) + 1;

  return { groups, hits: filtered, stats, total: filtered.length };
}
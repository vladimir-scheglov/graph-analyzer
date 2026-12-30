import type { ActionRecord, ModelIndex } from "../../../shared/model-types";

// ============ Типы ============

export interface ActionUsage {
  group: string;
  title: string;
  hint: string;
  domainId: string;
  ownerFqid: string;
}

export interface ActionHit {
  key: string;
  record: ActionRecord;
  usages: ActionUsage[];
  usageCount: number;
}

export interface ActionFilterState {
  query: string;
  domainQuery: string;
  types: Set<string>;
  onlyUnused: boolean;
  onlyAutomation: boolean;
  onlyScenario: boolean;
  onlyBulk: boolean;
}

export const EMPTY_ACTION_FILTERS: ActionFilterState = {
  query: "",
  domainQuery: "",
  types: new Set(),
  onlyUnused: false,
  onlyAutomation: false,
  onlyScenario: false,
  onlyBulk: false,
};

export interface ActionFacets {
  types: Array<{ value: string; count: number; active: boolean }>;
  flags: { total: number; unused: number; automation: number; scenario: number; bulk: number };
}

export interface ActionSearchResult {
  hits: ActionHit[];
  facets: ActionFacets;
  total: number;
  truncated: boolean;
}

export function hasActiveActionFilters(f: ActionFilterState): boolean {
  return (
    !!f.query.trim() ||
    !!f.domainQuery.trim() ||
    f.types.size > 0 ||
    f.onlyUnused ||
    f.onlyAutomation ||
    f.onlyScenario ||
    f.onlyBulk
  );
}

// ============ Индекс использований ============

const actionKey = (domainId: string, id: string): string =>
  `${domainId}#${id}`.toLowerCase();

function refKey(ref: string | undefined, ownerDomain: string): string | null {
  const r = (ref || "").trim().toLowerCase();
  if (!r) return null;
  if (r.includes("/")) {
    const slash = r.indexOf("/");
    return `${r.slice(0, slash)}#${r.slice(slash + 1)}`;
  }
  return `${ownerDomain.toLowerCase()}#${r}`;
}

export function buildActionUsageIndex(index: ModelIndex): Map<string, ActionUsage[]> {
  const map = new Map<string, ActionUsage[]>();
  const seen = new Set<string>();
  const add = (ref: string | undefined, ownerDomain: string, usage: Omit<ActionUsage, "domainId">): void => {
    const key = refKey(ref, ownerDomain);
    if (!key) return;
    const dedup = `${key}|${usage.group}|${usage.title}`;
    if (seen.has(dedup)) return;
    seen.add(dedup);
    const list = map.get(key);
    const entry: ActionUsage = { ...usage, domainId: ownerDomain };
    if (list) list.push(entry);
    else map.set(key, [entry]);
  };

  for (const w of index.viewWidgets || []) {
    for (const aid of w.actionIds || []) {
      add(aid, w.domainId, {
        group: "Виджеты",
        title: `${w.parentViewId} · ${w.id}`,
        hint: w.type,
        ownerFqid: `${w.domainId}/${w.parentViewId}`,
      });
    }
  }
  for (const p of index.viewActionPanels || []) {
    add(p.id, p.domainId, {
      group: "Панель действий",
      title: `${p.viewId} · ${p.widget}`,
      hint: "actionPanel",
      ownerFqid: `${p.domainId}/${p.viewId}`,
    });
  }
  for (const m of index.viewMenuActions || []) {
    add(m.action, m.domainId, {
      group: "Меню представления",
      title: m.viewId,
      hint: `panel: ${m.panelViewId}`,
      ownerFqid: `${m.domainId}/${m.viewId}`,
    });
  }
  for (const ar of index.accessRules || []) {
    if (ar.target === "action" && ar.actionId) {
      add(ar.actionId, ar.domainId, {
        group: "Правила доступа",
        title: ar.actionId,
        hint: "accessRules",
        ownerFqid: `${ar.domainId}/${ar.actionId}`,
      });
    }
  }

  return map;
}

// ============ Поиск ============

export function searchActions(
  index: ModelIndex,
  filters: ActionFilterState,
  usageIndex: Map<string, ActionUsage[]>,
  limit = 300,
  sortBy: "usage" | "id" | "name" | "type" = "usage",
): ActionSearchResult {
  const q = filters.query.trim().toLowerCase();
  const dq = filters.domainQuery.trim().toLowerCase();

  const all: ActionHit[] = [];
  for (const a of index.actions || []) {
    if (q && !`${a.id} ${a.name} ${a.description} ${a.type}`.toLowerCase().includes(q)) continue;
    const usages = usageIndex.get(actionKey(a.domainId, a.id)) || [];
    all.push({ key: `${a.domainId}#${a.id}`, record: a, usages, usageCount: usages.length });
  }

  const passes = (h: ActionHit, except: string): boolean => {
    const a = h.record;
    if (dq && !a.domainId.toLowerCase().includes(dq)) return false;
    if (except !== "types" && filters.types.size > 0 && !filters.types.has((a.type || "").toLowerCase())) return false;
    if (except !== "onlyUnused" && filters.onlyUnused && h.usageCount > 0) return false;
    if (except !== "onlyAutomation" && filters.onlyAutomation && !a.automationId) return false;
    if (except !== "onlyScenario" && filters.onlyScenario && !a.scenario) return false;
    if (except !== "onlyBulk" && filters.onlyBulk && !(a.bulkSettings && a.bulkSettings.length > 0)) return false;
    return true;
  };

  const typeCount = new Map<string, number>();
  for (const h of all) {
    if (passes(h, "types")) {
      const t = h.record.type || "—";
      typeCount.set(t, (typeCount.get(t) || 0) + 1);
    }
  }
  const types = [...typeCount.entries()]
    .map(([value, count]) => ({ value, count, active: filters.types.has(value.toLowerCase()) }))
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
      case "type":
        return (a.record.type || "").localeCompare(b.record.type || "") || b.usageCount - a.usageCount || a.key.localeCompare(b.key);
      default:
        return b.usageCount - a.usageCount || a.record.id.localeCompare(b.record.id) || a.key.localeCompare(b.key);
    }
  });

  return {
    hits: filtered.slice(0, limit),
    facets: {
      types,
      flags: {
        total: filtered.length,
        unused: all.filter((h) => h.usageCount === 0 && passes(h, "onlyUnused")).length,
        automation: all.filter((h) => !!h.record.automationId && passes(h, "onlyAutomation")).length,
        scenario: all.filter((h) => !!h.record.scenario && passes(h, "onlyScenario")).length,
        bulk: all.filter((h) => (h.record.bulkSettings?.length || 0) > 0 && passes(h, "onlyBulk")).length,
      },
    },
    total: filtered.length,
    truncated: filtered.length > limit,
  };
}
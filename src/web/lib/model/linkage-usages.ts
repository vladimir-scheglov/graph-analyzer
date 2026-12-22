import type { EntityLinkage, ModelIndex } from "../../../shared/model-types";

// ============ Типы ============

export interface LinkageUsage {
  group: string;
  title: string;
  hint: string;
  domainId: string;
  /** FQID владельца (view/dataRule/tree/…) для перехода в YAML. */
  ownerFqid: string;
}

/** Ключ: "domainId#linkageId" (lowercase). */
export type LinkageUsageIndex = Map<string, LinkageUsage[]>;

export function linkageKey(domainId: string, id: string): string {
  return `${domainId}#${id}`.toLowerCase();
}

/** Ссылка на связь: локальный id (домен владельца) или FQID. */
function refKey(ref: string | undefined, ownerDomain: string): string | null {
  const r = (ref || "").trim().toLowerCase();
  if (!r) return null;
  const slash = r.indexOf("/");
  if (slash > 0) return `${r.slice(0, slash)}#${r.slice(slash + 1)}`;
  return `${ownerDomain.toLowerCase()}#${r}`;
}

// ============ Построение индекса ============

export function buildLinkageUsageIndex(index: ModelIndex): LinkageUsageIndex {
  const map: LinkageUsageIndex = new Map();
  const seen = new Set<string>();

  const add = (
    ref: string | undefined,
    ownerDomain: string,
    usage: Omit<LinkageUsage, "domainId">,
  ): void => {
    const key = refKey(ref, ownerDomain);
    if (!key) return;
    const dedup = `${key}|${usage.group}|${usage.title}|${usage.hint}`;
    if (seen.has(dedup)) return;
    seen.add(dedup);
    const list = map.get(key);
    const entry: LinkageUsage = { ...usage, domainId: ownerDomain };
    if (list) list.push(entry);
    else map.set(key, [entry]);
  };

  // ---- Виджеты представлений ----
  for (const w of index.viewWidgets || []) {
    const ownerFqid = `${w.domainId}/${w.parentViewId}`;
    if (w.linkage) {
      add(w.linkage, w.domainId, {
        group: "Виджеты",
        title: `${w.parentViewId} · ${w.id}`,
        hint: w.type === "conversation" ? "переписки" : "виджет связи",
        ownerFqid,
      });
    }
    for (const lr of w.linkedGroupsLinkages || []) {
      add(lr.linkage, w.domainId, {
        group: "Виджеты",
        title: `${w.parentViewId} · ${w.id}`,
        hint: "группировка связанных",
        ownerFqid,
      });
    }
    for (const lr of w.linkageListRefs || []) {
      add(lr.linkage, lr.domainId || w.domainId, {
        group: "Виджеты",
        title: `${w.parentViewId} · ${w.id}`,
        hint: "linkage_list (rules)",
        ownerFqid,
      });
    }
  }

  // ---- Legacy source.joins ----
  for (const j of index.viewSourceJoins || []) {
    add(j.linkage, j.domainId, {
      group: "Joins представлений",
      title: `${j.viewId} · ${j.id}`,
      hint: "source.joins",
      ownerFqid: `${j.domainId}/${j.viewId}`,
    });
  }

  // ---- Фильтры списков и деревьев ----
  for (const f of index.viewTableFilters || []) {
    for (const lr of f.linkages || []) {
      add(lr.linkage, f.domainId, {
        group: "Фильтры списков",
        title: f.viewId,
        hint: "table.filter.linkages",
        ownerFqid: `${f.domainId}/${f.viewId}`,
      });
    }
  }
  for (const f of index.viewTreeFilters || []) {
    for (const lr of f.linkages || []) {
      add(lr.linkage, f.domainId, {
        group: "Фильтры деревьев",
        title: f.viewId,
        hint: "tree.filter.linkages",
        ownerFqid: `${f.domainId}/${f.viewId}`,
      });
    }
  }

  // ---- Правила данных ----
  for (const r of index.dataRules || []) {
    const ownerFqid = `${r.domainId}/${r.id}`;
    if (r.target === "linkage" && r.linkage) {
      add(r.linkage, r.domainId, {
        group: "Правила данных",
        title: r.name || r.id,
        hint: "target: linkage",
        ownerFqid,
      });
    }
    for (const la of r.linkages || []) {
      add(la.linkage, r.domainId, {
        group: "Правила данных",
        title: r.name || r.id,
        hint: "действие над связью",
        ownerFqid,
      });
    }
  }

  // ---- Деревья ----
  const walkTree = (node: { children?: any[] } | undefined, t: { id: string; domainId: string }, path: string): void => {
    for (const [i, c] of (node?.children ?? []).entries()) {
      const p = path ? `${path}/${c.entity || i}` : String(c.entity || i);
      add(c.linkage, t.domainId, {
        group: "Деревья",
        title: t.id,
        hint: p,
        ownerFqid: `${t.domainId}/${t.id}`,
      });
      walkTree(c, t, p);
    }
  };
  for (const t of index.trees || []) walkTree(t.hierarchy, t, "");

  // ---- Транзитивные связи ----
  const walkJoins = (joins: any[] | undefined, t: { id: string; domainId: string }, path: string): void => {
    for (const j of joins ?? []) {
      const p = path ? `${path}/${j.id}` : String(j.id);
      add(j.linkage, t.domainId, {
        group: "Транзитивные связи",
        title: t.id,
        hint: p,
        ownerFqid: `${t.domainId}/${t.id}`,
      });
      walkJoins(j.joins, t, p);
    }
  };
  for (const t of index.transitiveLinkages || []) walkJoins(t.joins, t, "");

  // ---- Действия ----
  for (const a of index.actions || []) {
    if (a.linkage) {
      add(a.linkage, a.domainId, {
        group: "Действия",
        title: a.name || a.id,
        hint: a.type,
        ownerFqid: `${a.domainId}/${a.id}`,
      });
    }
  }

  // ---- Примеси ----
  for (const m of index.mixins || []) {
    if (m.type === "linkage" && m.linkageFqid) {
      add(m.linkageFqid, m.domainId, {
        group: "Примеси",
        title: m.id,
        hint: "примесь на основе связи",
        ownerFqid: `${m.domainId}/${m.id}`,
      });
    }
  }

  return map;
}

export function getLinkageUsages(
  usageIndex: LinkageUsageIndex | null,
  l: EntityLinkage,
): LinkageUsage[] {
  return usageIndex?.get(linkageKey(l.domainId, l.id)) || [];
}
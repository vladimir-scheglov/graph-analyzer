import type { ModelIndex } from "../../../shared/model-types";
import { buildLinkageUsageIndex, linkageKey } from "./linkage-usages";

// ============ Типы ============

export interface CleanupItem {
  section: string;
  id: string;
  domainId: string;
  fqid: string;
  name: string;
  hint: string;
}

export interface CleanupSection {
  id: string;
  label: string;
  icon: string;
  items: CleanupItem[];
}

export interface CleanupIssueTarget {
  text: string;
  /** FQID сущности для перехода (каталог/YAML). */
  fqid?: string;
  /** Домен для перехода к схеме. */
  domainId?: string;
}

export interface CleanupIssue {
  kind: string;
  label: string;
  count: number;
  details: string[];
  /** M22: структурированные цели перехода вместо регэксп-парсинга строк. */
  targets: CleanupIssueTarget[];
}

export interface CleanupReport {
  sections: CleanupSection[];
  issues: CleanupIssue[];
  total: number;
}

const item = (
  section: string,
  domainId: string,
  id: string,
  name: string,
  hint: string,
): CleanupItem => ({
  section,
  id,
  domainId,
  fqid: `${domainId}/${id}`,
  name: name || id,
  hint,
});

// ============ Построение отчёта ============

export function buildCleanupReport(index: ModelIndex): CleanupReport {
  const sections: CleanupSection[] = [];
  const orph = index.orphans;

  // Неиспользуемые типы данных
  sections.push({
    id: "dataTypes",
    label: "Типы данных",
    icon: "data_object",
    items: (orph?.dataTypes || []).map((d) =>
      item("dataTypes", d.domainId, d.id, d.name, d.kind),
    ),
  });

  // Неиспользуемые последовательности
  sections.push({
    id: "sequences",
    label: "Последовательности",
    icon: "linear_scale",
    items: (orph?.sequences || []).map((s) =>
      item("sequences", s.domainId, s.id, "", `startFrom: ${s.startFrom}`),
    ),
  });

  // Неиспользуемые представления
  sections.push({
    id: "views",
    label: "Представления",
    icon: "view_quilt",
    items: (orph?.views || []).map((v) =>
      item("views", v.domainId, v.id, "", v.type + (v.entity ? ` · ${v.entity}` : "")),
    ),
  });

  // Неиспользуемые действия
  sections.push({
    id: "actions",
    label: "Действия",
    icon: "bolt",
    items: (orph?.actions || []).map((a) =>
      item("actions", a.domainId, a.id, a.name, a.type),
    ),
  });

  // Неиспользуемые иконки
  sections.push({
    id: "medias",
    label: "Иконки",
    icon: "image",
    items: (orph?.medias || []).map((m) =>
      item("medias", m.domainId, m.id, m.iconName || "", "media"),
    ),
  });

  // Неиспользуемые связи (по индексу использований)
  const usageIndex = buildLinkageUsageIndex(index);
  sections.push({
    id: "linkages",
    label: "Связи",
    icon: "hub",
    items: index.entityLinkages
      .filter((l) => !usageIndex.has(linkageKey(l.domainId, l.id)))
      .map((l) =>
        item("linkages", l.domainId, l.id, l.name, `${l.type} · ${l.side1Fqid} ↔ ${l.side2Fqid}`),
      ),
  });

  // Неиспользуемые пресеты UI (не упомянуты ни в одном uiRule)
  const usedPresetsByDomain = new Map<string, Set<string>>();
  const markPreset = (domainId: string, ref: string): void => {
    const d = domainId.toLowerCase();
    const id = (ref || "").toLowerCase();
    if (!id) return;
    const set = usedPresetsByDomain.get(d) || new Set<string>();
    set.add(id);
    usedPresetsByDomain.set(d, set);
  };
  for (const r of index.uiRules || []) {
    for (const p of r.presets || []) markPreset(r.domainId, p);
    for (const w of r.widgets || []) for (const p of w.presets || []) markPreset(r.domainId, p);
    for (const g of r.groups || []) for (const p of g.presets || []) markPreset(r.domainId, p);
    for (const c of r.columns || []) for (const p of c.presets || []) markPreset(r.domainId, p);
  }
  sections.push({
    id: "uiPresets",
    label: "Пресеты UI",
    icon: "palette",
    items: (index.uiPresets || [])
      .filter((p) => !(usedPresetsByDomain.get(p.domainId.toLowerCase())?.has(p.id.toLowerCase())))
      .map((p) => item("uiPresets", p.domainId, p.id, p.name, "пресет")),
  });

  // Неиспользуемые атрибуты (из готовой статистики)
  sections.push({
    id: "attributes",
    label: "Атрибуты",
    icon: "tag",
    items: (index.stats?.attributesWithoutViews || []).map((a) =>
      item("attributes", a.entityFqid.split("/")[0], a.attributeId, a.name, `${a.entityFqid} · ${a.dataType}`),
    ),
  });

  // ── Структурные проблемы (сводки) ──
  const st = index.stats;
  const issues: CleanupIssue[] = [];
  if (st) {
    const fqTarget = (s: string): CleanupIssueTarget => ({
      text: s,
      fqid: s.includes("/") ? s : undefined,
      domainId: s.includes("/") ? s.split("/")[0] : s,
    });
    if (st.orphanEntities?.length)
      issues.push({ kind: "orphanEntities", label: "Сущности-сироты (без связей и наследования)", count: st.orphanEntities.length, details: st.orphanEntities, targets: st.orphanEntities.map(fqTarget) });
    if (st.duplicateEntityIds?.length)
      issues.push({ kind: "duplicateEntityIds", label: "Одинаковые entityId в разных доменах", count: st.duplicateEntityIds.length, details: st.duplicateEntityIds.map((d) => `${d.entityId}: ${d.domains.join(", ")}`), targets: st.duplicateEntityIds.map((d) => ({ text: `${d.entityId}: ${d.domains.join(", ")}`, fqid: d.domains[0] ? `${d.domains[0]}/${d.entityId}` : undefined, domainId: d.domains[0] })) });
    if (st.unknownReferences?.length)
      issues.push({ kind: "unknownReferences", label: "Ссылки на несуществующие сущности", count: st.unknownReferences.length, details: st.unknownReferences.map((r) => `${r.from} → ${r.ref} (${r.kind})`), targets: st.unknownReferences.map((r) => ({ text: `${r.from} → ${r.ref} (${r.kind})`, fqid: r.from, domainId: r.from.split("/")[0] })) });
    if (st.mixinConflicts?.length)
      issues.push({ kind: "mixinConflicts", label: "Конфликты примесей (одни вкладки)", count: st.mixinConflicts.length, details: st.mixinConflicts.map((m) => `${m.targetFqid}: ${m.addedTabs.join(", ")}`), targets: st.mixinConflicts.map((m) => ({ text: `${m.targetFqid}: ${m.addedTabs.join(", ")}`, fqid: m.targetFqid, domainId: m.targetFqid.split("/")[0] })) });
    if (st.emptyDomains?.length)
      issues.push({ kind: "emptyDomains", label: "Домены без собственных сущностей", count: st.emptyDomains.length, details: st.emptyDomains, targets: st.emptyDomains.map((d) => ({ text: d, domainId: d })) });
    if (st.entitiesWithoutAttributes?.length)
      issues.push({ kind: "entitiesWithoutAttributes", label: "Сущности без собственных атрибутов", count: st.entitiesWithoutAttributes.length, details: st.entitiesWithoutAttributes, targets: st.entitiesWithoutAttributes.map(fqTarget) });
    if (st.circularInheritance?.length)
      issues.push({ kind: "circularInheritance", label: "Циклы наследования", count: st.circularInheritance.length, details: st.circularInheritance, targets: st.circularInheritance.map(fqTarget) });
  }

  const total = sections.reduce((n, s) => n + s.items.length, 0);
  return { sections, issues, total };
}
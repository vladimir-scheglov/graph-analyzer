import test from "node:test";
import assert from "node:assert/strict";
import type { ModelIndex } from "../../../shared/model-types";
import {
  buildDataTypeUsage,
  buildSequenceUsage,
  searchDataTypes,
  searchSequences,
  EMPTY_DATATYPE_FILTERS,
} from "./datatype-catalog";
import { buildCleanupReport } from "./model-cleanup";
import {
  buildDataRulesMap,
  conditionKindOf,
  rqlComplexity,
  EMPTY_DATARULES_FILTERS,
} from "./datarules-map";
import { buildDomainMatrix } from "./domain-matrix";
import { analyzeUiRules, EMPTY_UIRULES_FILTERS } from "./uirules-analysis";
import { buildRqlMap, EMPTY_RQL_FILTERS } from "./rql-map";
import { buildActionUsageIndex, searchActions, EMPTY_ACTION_FILTERS } from "./action-catalog";
import { buildLinkageUsageIndex, linkageKey } from "./linkage-usages";
import { buildMixinMap, EMPTY_MIXIN_FILTERS } from "./mixin-map";
import { buildHierarchyAnalysis, EMPTY_HIERARCHY_FILTERS } from "./hierarchy-analysis";

const D1 = "a.rvision.ru";
const D2 = "b.rvision.ru";

const index = {
  domains: [{ id: D1 }, { id: D2 }],
  entities: [
    {
      fqid: `${D1}/ent`, domainId: D1, entityId: "Ent", inherits: null,
      attributes: [
        { id: "name", dataType: "String", constraints: [], usedInViews: 1, usedInRules: 0 },
        { id: "kind", dataType: "MyEnum", constraints: [], usedInViews: 0, usedInRules: 0 },
        { id: "ref", dataType: "Reference", referenceEntity: `${D2}/other`, constraints: [], usedInViews: 0, usedInRules: 0 },
        { id: "ident", dataType: "Identifier", sequence: `${D2}/seq`, constraints: [], usedInViews: 0, usedInRules: 0 },
      ],
    },
    { fqid: `${D2}/other`, domainId: D2, entityId: "Other", inherits: null, attributes: [] },
  ],
  entitiesByFqid: {
    [`${D1}/ent`]: { fqid: `${D1}/ent`, entityId: "Ent", domainId: D1 },
    [`${D2}/other`]: { fqid: `${D2}/other`, entityId: "Other", domainId: D2 },
  },
  dataTypes: [
    { id: "MyEnum", domainId: D1, name: "Мой enum", kind: "Enum", values: ["x", "y"] },
    { id: "Unused", domainId: D1, name: "", kind: "Enum", values: [] },
    { id: "MyEnum", domainId: D2, name: "Дубль", kind: "Enum", values: ["z"] },
  ],
  sequences: [
    { id: "seq", domainId: D2, startFrom: 1, description: "", usedByAttributes: [`${D1}/ent#ident`] },
    { id: "unusedSeq", domainId: D1, startFrom: 1, description: "", usedByAttributes: [] },
  ],
  entityLinkages: [
    { id: "cross", domainId: D1, side1Fqid: `${D1}/ent`, side2Fqid: `${D2}/other`, name: "", type: "1_n", symmetric: false },
    { id: "local", domainId: D1, side1Fqid: `${D1}/ent`, side2Fqid: `${D1}/ent`, name: "", type: "n_n", symmetric: true },
  ],
  mixins: [
    { id: "mix", domainId: D2, type: "view", targetEntityFqid: `${D1}/ent` },
  ],
  transitiveLinkages: [
    { id: "tr", domainId: D1, entity: "Ent", description: "", joins: [{ id: "j", linkage: `${D2}/cross`, joins: [] }] },
  ],
  dataRules: [
    { id: "r1", domainId: D1, name: "R1", target: "entity", entity: "Ent", condition: true, effect: "required" },
    { id: "r2", domainId: D1, name: "R2", target: "entityAttribute", entity: "Ent", attribute: "kind", condition: "count(@x.id) > 0", effect: "allowed" },
    { id: "r3", domainId: D1, name: "R3", target: "entityAttribute", entity: "Ent", attribute: "kind", condition: false, effect: "default" },
  ],
  uiRules: [
    { id: "u1", domainId: D1, name: "U1", target: "entity_view", view: "V", condition: "true", effect: "hidden", widgets: [{ widget: "w1" }], groups: [], columns: [], presets: ["p1"] },
    { id: "u2", domainId: D1, name: "U2", target: "entity_view", view: "V", condition: "true", effect: "readonly", widgets: [{ widget: "w1" }], groups: [], columns: [], presets: [] },
  ],
  uiPresets: [
    { id: "p1", domainId: D1, name: "P1", props: {} },
    { id: "pUnused", domainId: D1, name: "PU", props: {} },
  ],
  viewWidgets: [
    { id: "w1", domainId: D1, parentViewId: "V", type: "table", actionIds: ["act1"] },
  ],
  viewActionPanels: [{ id: "act2", domainId: D1, viewId: "V", widget: "w1" }],
  viewMenuActions: [{ domainId: D1, viewId: "V", panelViewId: "P", action: "act1", index: 0 }],
  accessRules: [{ domainId: D1, target: "action", actionId: "act3" }],
  actions: [
    { id: "act1", domainId: D1, name: "Открыть", description: "", type: "open_list", view: "V" },
    { id: "act2", domainId: D1, name: "Создать", description: "", type: "open_modal", modal: "M" },
    { id: "act3", domainId: D1, name: "Автоматизация", description: "", type: "automation", automationId: "auto1" },
    { id: "actUnused", domainId: D1, name: "Неиспользуемое", description: "", type: "scenario", scenario: "sc1", bulkSettings: [{ operation: "edit" }] },
  ],
  viewSourceJoins: [], viewTableFilters: [], viewTreeFilters: [],
  trees: [
    {
      id: "tree1", domainId: D1, type: "ordinary", maxDepth: 3,
      hierarchy: {
        entity: "Ent",
        children: [
          { linkage: "cross", entity: `${D2}/other`, side: 1, children: [
            { linkage: "missingLink", entity: `${D2}/other`, children: [] },
          ] },
        ],
      },
    },
  ],
  orphans: {
    views: [{ domainId: D1, id: "OrphanView", type: "list" }],
    actions: [{ domainId: D1, id: "OrphanAction", name: "OA", type: "open_list" }],
    dataTypes: [{ domainId: D1, id: "Unused", kind: "Enum", name: "" }],
    sequences: [{ domainId: D1, id: "unusedSeq", startFrom: 1 }],
    medias: [],
  },
  stats: {
    orphanEntities: [`${D2}/other`],
    duplicateEntityIds: [],
    unknownReferences: [],
    mixinConflicts: [],
    emptyDomains: [],
    entitiesWithoutAttributes: [`${D2}/other`],
    circularInheritance: [],
    attributesWithoutViews: [{ entityFqid: `${D1}/ent`, attributeId: "kind", name: "kind", dataType: "MyEnum" }],
  },
} as unknown as ModelIndex;

// ── Каталог типов ──

test("каталог типов: использование домен-scoped, дубли, неиспользуемые", () => {
  const usage = buildDataTypeUsage(index);
  const r = searchDataTypes(index, EMPTY_DATATYPE_FILTERS, usage);
  const myEnumD1 = r.hits.find((h) => h.key === `${D1}#MyEnum`);
  assert.equal(myEnumD1?.usageCount, 1);
  assert.deepEqual(myEnumD1?.duplicateDomains, [D2]);
  // одноимённый тип в D2 НЕ использует атрибут из D1 (локальная ссылка)
  const myEnumD2 = r.hits.find((h) => h.key === `${D2}#MyEnum`);
  assert.equal(myEnumD2?.usageCount, 0);
  const unused = r.hits.find((h) => h.key === `${D1}#Unused`);
  assert.equal(unused?.usageCount, 0);
  assert.equal(r.facets.flags.unused, 2);
  assert.equal(r.facets.flags.duplicates, 2);
});

test("каталог типов: фильтр по kind и unused", () => {
  const usage = buildDataTypeUsage(index);
  const r = searchDataTypes(index, { ...EMPTY_DATATYPE_FILTERS, onlyUnused: true }, usage);
  assert.equal(r.total, 2);
  assert.ok(!r.hits.some((h) => h.key === `${D1}#MyEnum`));
});

test("последовательности: использование по FQID и unused", () => {
  const seqUsage = buildSequenceUsage(index);
  const all = searchSequences(index, "", "", false, seqUsage);
  assert.equal(all.total, 2);
  const seq = all.hits.find((h) => h.record.id === "seq");
  assert.equal(seq?.usageCount, 1);
  const unused = searchSequences(index, "", "", true, seqUsage);
  assert.equal(unused.total, 1);
  assert.equal(unused.hits[0].record.id, "unusedSeq");
});

// ── Чистка модели ──

test("чистка: агрегирует orphans, связи, пресеты, атрибуты", () => {
  const report = buildCleanupReport(index);
  const byId = new Map(report.sections.map((s) => [s.id, s]));
  assert.equal(byId.get("dataTypes")?.items.length, 1);
  assert.equal(byId.get("views")?.items.length, 1);
  assert.equal(byId.get("actions")?.items.length, 1);
  // связь local не используется; cross используется деревом tree1 → unused только local
  assert.equal(byId.get("linkages")?.items.length, 1);
  assert.equal(byId.get("uiPresets")?.items.length, 1);
  assert.equal(byId.get("uiPresets")?.items[0].id, "pUnused");
  assert.equal(byId.get("attributes")?.items.length, 1);
  assert.ok(report.issues.some((i) => i.kind === "orphanEntities"));
  assert.ok(report.total > 0);
});

// ── Карта правил данных ──

test("правила данных: группировка, эффекты, конфликт allowed+default", () => {
  const r = buildDataRulesMap(index, EMPTY_DATARULES_FILTERS);
  assert.equal(r.stats.total, 3);
  assert.equal(r.stats.always, 1);
  assert.equal(r.stats.never, 1);
  assert.equal(r.stats.conflicts, 1);
  const g = r.groups.find((x) => x.name === "ent");
  assert.equal(g?.conflict, true);
  assert.equal(g?.rules.length, 3);
});

test("conditionKindOf и rqlComplexity", () => {
  assert.equal(conditionKindOf({ condition: true } as any), "always");
  assert.equal(conditionKindOf({ condition: false } as any), "never");
  assert.equal(conditionKindOf({ condition: "x > 0" } as any), "rql");
  assert.ok(rqlComplexity("count(@x.id)") > 0);
  assert.equal(rqlComplexity(""), 0);
});

test("правила данных: фильтр onlyConflicts", () => {
  const r = buildDataRulesMap(index, { ...EMPTY_DATARULES_FILTERS, onlyConflicts: true });
  assert.equal(r.groups.length, 1);
  assert.equal(r.groups[0].conflict, true);
});

test("правила данных: onlyConflicts отсекает группы без конфликта", () => {
  const idx = {
    dataRules: [
      { id: "a1", domainId: D1, target: "entityAttribute", entity: "Ent", attribute: "kind", condition: true, effect: "allowed" },
      { id: "a2", domainId: D1, target: "entityAttribute", entity: "Ent", attribute: "kind", condition: true, effect: "default" },
      { id: "b1", domainId: D1, target: "entity", entity: "Other", condition: true, effect: "required" },
    ],
  } as unknown as ModelIndex;
  const all = buildDataRulesMap(idx, EMPTY_DATARULES_FILTERS);
  assert.equal(all.groups.length, 2);
  const only = buildDataRulesMap(idx, { ...EMPTY_DATARULES_FILTERS, onlyConflicts: true });
  assert.equal(only.groups.length, 1);
  assert.equal(only.groups[0].name, "ent");
});

test("правила данных: конфликт учитывает вложенные table-атрибуты", () => {
  const idx = {
    dataRules: [
      { id: "n1", domainId: D1, target: "entity", entity: "Ent", effect: "allowed", condition: true, nested: { type: "table", attributes: [{ attribute: "col" }] } },
      { id: "n2", domainId: D1, target: "entity", entity: "Ent", effect: "default", condition: true, nested: { type: "table", attributes: [{ attribute: "col" }] } },
    ],
  } as unknown as ModelIndex;
  const r = buildDataRulesMap(idx, { ...EMPTY_DATARULES_FILTERS, onlyConflicts: true });
  assert.equal(r.groups.length, 1);
  assert.equal(r.stats.conflicts, 1);
});

// ── Матрица доменов ──

test("матрица: кросс-доменные зависимости по типам", () => {
  const m = buildDomainMatrix(index);
  const cell = m.cells.get(D1)?.get(D2);
  assert.ok(cell);
  assert.equal(cell!.reference, 1);
  assert.equal(cell!.sequence, 1);
  assert.equal(cell!.linkage, 1);
  assert.equal(cell!.mixin, 1);
  assert.equal(cell!.transitive, 1);
  assert.equal(cell!.total, 5);
  assert.equal(m.outTotal.get(D1), 5);
  assert.equal(m.inTotal.get(D2), 5);
});

// ── UI-правила ──

test("UI-правила: группировка по view, пересечение целей, пресеты", () => {
  const r = analyzeUiRules(index, EMPTY_UIRULES_FILTERS);
  assert.equal(r.stats.total, 2);
  assert.equal(r.stats.overlaps, 1);
  const g = r.groups.find((x) => x.view === "V");
  assert.equal(g?.overlap, true);
  assert.equal(g?.rules.length, 2);
  assert.equal(r.stats.unusedPresets, 1);
  const p1 = r.presets.find((p) => p.record.id === "p1");
  assert.equal(p1?.usageCount, 1);
});

test("UI-правила: фильтр onlyOverlaps", () => {
  const r = analyzeUiRules(index, { ...EMPTY_UIRULES_FILTERS, onlyOverlaps: true });
  assert.equal(r.groups.length, 1);
  assert.equal(r.groups[0].overlap, true);
});

// ── Карта RQL ──

test("карта RQL: сбор из dataRules и uiRules, сложность, функции, алиасы", () => {
  const r = buildRqlMap(index, EMPTY_RQL_FILTERS);
  // r2.condition = "count(@x.id) > 0" + uiRules u1/u2 condition "true"
  const heavy = r.expressions.find((e) => e.source.includes("count"));
  assert.ok(heavy);
  assert.ok(heavy!.complexity > 0);
  assert.ok(heavy!.functions.includes("count"));
  assert.ok(heavy!.aliases.includes("@x"));
  assert.equal(r.stats.byKind.dataRule >= 1, true);
  assert.equal(r.stats.byKind.uiRule >= 1, true);
  assert.ok(r.stats.topFunctions.some((f) => f.name === "count"));
});

test("карта RQL: фильтр по минимальной сложности отсекает простые", () => {
  const r = buildRqlMap(index, { ...EMPTY_RQL_FILTERS, minComplexity: 1 });
  assert.ok(r.expressions.every((e) => e.complexity >= 1));
  assert.ok(!r.expressions.some((e) => e.source === "true"));
});

// ── Каталог действий ──

test("каталог действий: использования из виджетов, панелей, меню, accessRules", () => {
  const usage = buildActionUsageIndex(index);
  const r = searchActions(index, EMPTY_ACTION_FILTERS, usage);
  const act1 = r.hits.find((h) => h.record.id === "act1");
  // виджет w1 + меню представления
  assert.equal(act1?.usageCount, 2);
  const act2 = r.hits.find((h) => h.record.id === "act2");
  assert.equal(act2?.usageCount, 1);
  const act3 = r.hits.find((h) => h.record.id === "act3");
  assert.equal(act3?.usageCount, 1);
  const unused = r.hits.find((h) => h.record.id === "actUnused");
  assert.equal(unused?.usageCount, 0);
  assert.equal(r.facets.flags.unused, 1);
  assert.equal(r.facets.flags.automation, 1);
  assert.equal(r.facets.flags.scenario, 1);
  assert.equal(r.facets.flags.bulk, 1);
});

test("каталог действий: фильтр onlyUnused и по типу", () => {
  const usage = buildActionUsageIndex(index);
  const unused = searchActions(index, { ...EMPTY_ACTION_FILTERS, onlyUnused: true }, usage);
  assert.equal(unused.total, 1);
  assert.equal(unused.hits[0].record.id, "actUnused");
  const byType = searchActions(index, { ...EMPTY_ACTION_FILTERS, types: new Set(["open_list"]) }, usage);
  assert.equal(byType.total, 1);
  assert.equal(byType.hits[0].record.id, "act1");
});

// ── Карта примесей ──

test("карта примесей: кросс-доменность, группировка по целевой сущности", () => {
  const r = buildMixinMap(index, EMPTY_MIXIN_FILTERS);
  assert.equal(r.total, 1);
  const h = r.hits[0];
  assert.equal(h.crossDomain, true);
  assert.equal(h.targetExists, true);
  assert.equal(h.targetDomain, D1);
  assert.equal(r.groups[0].targetName, "Ent");
  assert.equal(r.stats.crossDomain, 1);
});

test("карта примесей: битая целевая сущность", () => {
  const idx = {
    ...index,
    mixins: [{ id: "bad", domainId: D1, type: "view", targetEntityFqid: `${D1}/ghost`, view: {} }],
  } as unknown as ModelIndex;
  const r = buildMixinMap(idx, { ...EMPTY_MIXIN_FILTERS, onlyBroken: true });
  assert.equal(r.total, 1);
  assert.ok(r.hits[0].broken.includes("целевая сущность не найдена"));
});

// ── Анализатор иерархий ──

const hierIndex = {
  entityLinkages: [
    { id: "ab", domainId: D1, side1Fqid: `${D1}/a`, side2Fqid: `${D1}/b`, name: "", type: "1_n", symmetric: false },
    { id: "bc", domainId: D1, side1Fqid: `${D1}/b`, side2Fqid: `${D1}/c`, name: "", type: "1_n", symmetric: false },
  ],
  entitiesByFqid: {},
  trees: [
    {
      id: "t1", domainId: D1, type: "ordinary", maxDepth: 5,
      hierarchy: { entity: "a", children: [
        { linkage: "ab", entity: "b", side: 1, children: [
          { linkage: "bc", entity: "c", side: 1, children: [] },
        ] },
      ] },
    },
    {
      id: "tBroken", domainId: D1, type: "ordinary",
      hierarchy: { entity: "a", children: [{ linkage: "nope", entity: "b", children: [] }] },
    },
  ],
  transitiveLinkages: [
    { id: "tr1", domainId: D1, entity: "a", description: "", joins: [
      { id: "j1", linkage: "ab", side: 1, joins: [{ id: "j2", linkage: "bc", side: 1, joins: [] }] },
    ] },
  ],
} as unknown as ModelIndex;

test("иерархии: глубина дерева, охват сущностей, использованные связи", () => {
  const r = buildHierarchyAnalysis(hierIndex, { ...EMPTY_HIERARCHY_FILTERS, kinds: new Set(["tree"]) });
  const t1 = r.items.find((i) => i.id === "t1");
  assert.equal(t1?.depth, 2);
  assert.equal(t1?.nodes, 2);
  assert.deepEqual(t1?.entities.sort(), [`${D1}/a`, `${D1}/b`, `${D1}/c`].sort());
  assert.equal(t1?.linkages.length, 2);
  assert.equal(t1?.maxDepth, 5);
});

test("иерархии: битые joins дерева", () => {
  const r = buildHierarchyAnalysis(hierIndex, { ...EMPTY_HIERARCHY_FILTERS, onlyBroken: true });
  assert.equal(r.total, 1);
  assert.equal(r.items[0].id, "tBroken");
  assert.deepEqual(r.items[0].brokenJoins, ["nope"]);
});

test("иерархии: транзитивная связь — глубина и достижимые сущности", () => {
  const r = buildHierarchyAnalysis(hierIndex, { ...EMPTY_HIERARCHY_FILTERS, kinds: new Set(["transitive"]) });
  const tr = r.items[0];
  assert.equal(tr.depth, 2);
  assert.deepEqual(tr.entities.sort(), [`${D1}/a`, `${D1}/b`, `${D1}/c`].sort());
  assert.equal(r.stats.transitive, 1);
});

test("карта примесей: детали конфликта — вкладки и с кем", () => {
  const idx = {
    ...index,
    mixins: [{ id: "mixA", domainId: D2, type: "view", targetEntityFqid: `${D1}/ent`, view: {} }],
    stats: { ...index.stats, mixinConflicts: [{ targetFqid: `${D1}/ent`, source: "mixA", conflictsWith: ["mixB"], addedTabs: ["tab1", "tab2"] }] },
  } as unknown as ModelIndex;
  const r = buildMixinMap(idx, EMPTY_MIXIN_FILTERS);
  const h = r.hits[0];
  assert.equal(h.conflict, true);
  assert.deepEqual(h.conflictInfo?.tabs.sort(), ["tab1", "tab2"]);
  assert.ok(h.conflictInfo?.with.includes("mixB"));
  assert.ok(h.conflictInfo?.with.includes("mixA"));
});

test("иерархии: структура дерева для визуализации", () => {
  const r = buildHierarchyAnalysis(hierIndex, { ...EMPTY_HIERARCHY_FILTERS, kinds: new Set(["tree"]) });
  const t1 = r.items.find((i) => i.id === "t1")!;
  assert.equal(t1.root.entityName, "a");
  assert.equal(t1.root.children.length, 1);
  const lvl1 = t1.root.children[0];
  assert.equal(lvl1.entityName, "b");
  assert.equal(lvl1.linkageLabel, "ab");
  assert.equal(lvl1.broken, false);
  assert.equal(lvl1.children[0].entityName, "c");
  const tb = r.items.find((i) => i.id === "tBroken")!;
  assert.equal(tb.root.children[0].broken, true);
});

test("использования связей: linkage_list rules.includes.only учитывается", () => {
  const idx = {
    entityLinkages: [
      { id: "llUsed", domainId: D1, side1Fqid: `${D1}/ent`, side2Fqid: `${D2}/other`, name: "", type: "1_n", symmetric: false },
      { id: "llFree", domainId: D1, side1Fqid: `${D1}/ent`, side2Fqid: `${D2}/other`, name: "", type: "1_n", symmetric: false },
    ],
    viewWidgets: [
      {
        id: "allLinks", domainId: D1, parentViewId: "V", type: "linkage_list",
        linkageListRefs: [{ linkage: "llUsed", domainId: D1 }],
      },
    ],
  } as unknown as ModelIndex;
  const usage = buildLinkageUsageIndex(idx);
  assert.ok(usage.has(linkageKey(D1, "llUsed")));
  assert.ok(!usage.has(linkageKey(D1, "llFree")));
});
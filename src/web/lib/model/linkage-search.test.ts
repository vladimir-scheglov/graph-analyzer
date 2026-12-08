import test from "node:test";
import assert from "node:assert/strict";
import type {
  EntityLinkage,
  EntityRecord,
  ModelIndex,
} from "../../../shared/model-types";
import {
  EMPTY_LINKAGE_FILTERS,
  hasActiveLinkageFilters,
  searchLinkages,
  sideMatchesEntity,
  type LinkageFilterState,
} from "./linkage-search";

const D1 = "audit.sgrc.rvision.ru";
const D2 = "standard.sgrc.rvision.ru";

function entity(domainId: string, entityId: string, inherits: string | null = null): EntityRecord {
  return {
    fqid: `${domainId}/${entityId}`.toLowerCase(),
    domainId,
    entityId,
    name: entityId,
    description: "",
    label: null,
    inherits,
    attributes: [],
    referencedByInheritance: [],
    linkedViaLinkages: [],
  } as unknown as EntityRecord;
}

function linkage(over: Partial<EntityLinkage> & { id: string }): EntityLinkage {
  return {
    domainId: D1,
    side1Fqid: `${D1}/audit`,
    side2Fqid: `${D2}/standard`,
    name: "",
    type: "1_n",
    symmetric: false,
    ...over,
  } as EntityLinkage;
}

const entities = [
  entity(D1, "audit"),
  entity(D1, "summaryAudit", `${D1}/audit`),
  entity(D2, "standard"),
];

const linkages: EntityLinkage[] = [
  linkage({
    id: "auditToStandard",
    name: "Аудит → Стандарт",
    attributes: [
      { id: "comment", name: "Комментарий", dataType: "String", constraints: [], usedInViews: 0, usedInRules: 0 } as any,
    ],
  }),
  linkage({
    id: "auditSelf",
    type: "n_n",
    symmetric: true,
    undirected: true,
    side1Fqid: `${D1}/audit`,
    side2Fqid: `${D1}/audit`,
  }),
  linkage({
    id: "standardToAudit",
    domainId: D2,
    type: "1_1",
    side1Fqid: `${D2}/standard`,
    side2Fqid: `${D1}/summaryaudit`,
    excludeOnGraph: true,
  }),
];

const index = {
  entities,
  entitiesByFqid: Object.fromEntries(entities.map((e) => [e.fqid, e])),
  entityLinkages: linkages,
} as unknown as ModelIndex;

const filters = (over: Partial<LinkageFilterState> = {}): LinkageFilterState => ({
  ...EMPTY_LINKAGE_FILTERS,
  ...over,
});

test("поиск по id связи", () => {
  const r = searchLinkages(index, filters({ query: "auditToStandard" }));
  assert.equal(r.total, 1);
  assert.equal(r.hits[0].matchedBy, "id");
});

test("поиск по локальному id стороны", () => {
  const r = searchLinkages(index, filters({ query: "standard" }));
  assert.equal(r.total, 2);
  const ids = r.hits.map((h) => h.linkage.id).sort();
  assert.deepEqual(ids, ["auditToStandard", "standardToAudit"]);
  const bySide = r.hits.find((h) => h.linkage.id === "auditToStandard");
  assert.equal(bySide?.matchedBy, "side");
});

test("поиск по вхождению в домен", () => {
  const r = searchLinkages(index, filters({ query: "sgrc" }));
  assert.equal(r.total, 3);
  // подстрока домена входит и в FQID сторон — матч засчитывается по стороне
  assert.ok(r.hits.every((h) => h.matchedBy === "side" || h.matchedBy === "domain"));
});

test("поиск по атрибуту связи", () => {
  const r = searchLinkages(index, filters({ query: "comment" }));
  assert.equal(r.total, 1);
  assert.equal(r.hits[0].linkage.id, "auditToStandard");
  assert.equal(r.hits[0].matchedBy, "attribute");
});

test("фильтр по стороне с учётом наследования", () => {
  const withDesc = searchLinkages(
    index,
    filters({ sideFqid: `${D1}/audit`, sideIncludeDescendants: true }),
  );
  assert.equal(withDesc.total, 3);
  const strict = searchLinkages(
    index,
    filters({ sideFqid: `${D1}/audit`, sideIncludeDescendants: false }),
  );
  assert.equal(strict.total, 2);
});

test("режим стороны 1", () => {
  const r = searchLinkages(
    index,
    filters({ sideFqid: `${D1}/audit`, sideMode: "side1" }),
  );
  assert.equal(r.total, 2);
  assert.ok(r.hits.every((h) => h.linkage.id !== "standardToAudit"));
});

test("фильтр по типу и дизъюнктивные фасеты", () => {
  const r = searchLinkages(index, filters({ types: new Set(["1_n"]) }));
  assert.equal(r.total, 1);
  const byValue = new Map(r.facets.types.map((f) => [f.value, f]));
  assert.equal(byValue.get("1_n")?.active, true);
  assert.equal(byValue.get("n_n")?.count, 1);
  assert.equal(byValue.get("1_1")?.count, 1);
});

test("флаги: атрибуты, симметричность, скрытость на графе", () => {
  assert.equal(searchLinkages(index, filters({ onlyWithAttributes: true })).total, 1);
  assert.equal(searchLinkages(index, filters({ onlySymmetric: true })).total, 1);
  assert.equal(searchLinkages(index, filters({ onlyHiddenOnGraph: true })).total, 1);
});

test("подстрока в ID домена связи", () => {
  const r = searchLinkages(index, filters({ domainQuery: "standard" }));
  assert.equal(r.total, 1);
  assert.equal(r.hits[0].linkage.id, "standardToAudit");
});

test("sideMatchesEntity: предок матчит потомка и наоборот", () => {
  assert.equal(sideMatchesEntity(index, `${D1}/summaryaudit`, `${D1}/audit`, true), true);
  assert.equal(sideMatchesEntity(index, `${D1}/audit`, `${D1}/summaryaudit`, true), true);
  assert.equal(sideMatchesEntity(index, `${D1}/summaryaudit`, `${D1}/audit`, false), false);
});

test("hasActiveLinkageFilters", () => {
  assert.equal(hasActiveLinkageFilters(filters()), false);
  assert.equal(hasActiveLinkageFilters(filters({ query: "x" })), true);
  assert.equal(hasActiveLinkageFilters(filters({ sideFqid: `${D1}/audit` })), true);
  assert.equal(hasActiveLinkageFilters(filters({ domainQuery: "  " })), false);
});

test("диагностика: сироты и дубли", () => {
  const idx = {
    ...index,
    entityLinkages: [
      ...linkages,
      linkage({ id: "dangling", side2Fqid: `${D1}/ghost` }),
      linkage({ id: "auditToStandard2" }),
    ],
  } as unknown as ModelIndex;
  const orphan = searchLinkages(idx, filters({ onlyOrphan: true }));
  assert.equal(orphan.total, 1);
  assert.equal(orphan.hits[0].linkage.id, "dangling");
  const dup = searchLinkages(idx, filters({ onlyDuplicate: true }));
  assert.equal(dup.total, 2);
  assert.deepEqual(dup.hits.map((h) => h.linkage.id).sort(), [
    "auditToStandard",
    "auditToStandard2",
  ]);
});

test("диагностика: не используется (с usageIndex)", () => {
  const usageIndex = new Map([[`${D1}#auditToStandard`.toLowerCase(), [] as any[]]]);
  const r = searchLinkages(index, filters({ onlyUnused: true }), { usageIndex });
  assert.equal(r.total, 2);
  assert.ok(r.hits.every((h) => h.linkage.id !== "auditToStandard"));
  assert.equal(r.facets.flags.unused, 2);
});
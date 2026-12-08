import test from "node:test";
import assert from "node:assert/strict";
import type {
  AttributeRecord,
  EntityRecord,
  ModelIndex,
} from "../../../shared/model-types";
import {
  EMPTY_ATTRIBUTE_FILTERS,
  hasActiveFilters,
  searchAttributes,
  type AttributeFilterState,
} from "./attribute-search";

function attr(id: string, dataType = "String"): AttributeRecord {
  return {
    id,
    entityFqid: "",
    name: id,
    description: "",
    dataType,
    dataTypeKind: "base",
    constraints: [],
    usedInViews: 0,
    usedInRules: 0,
  } as AttributeRecord;
}

function entity(domainId: string, entityId: string, ids: string[]): EntityRecord {
  return {
    fqid: `${domainId}/${entityId}`.toLowerCase(),
    domainId,
    entityId,
    name: entityId,
    description: "",
    label: null,
    inherits: null,
    attributes: ids.map((id) => attr(id)),
    referencedByInheritance: [],
    linkedViaLinkages: [],
  } as unknown as EntityRecord;
}

const index = {
  entities: [
    entity("audit.sgrc.rvision.ru", "Audit", ["title", "status"]),
    entity("audit.extra.rvision.ru", "Extra", ["title"]),
    entity("standard.sgrc.rvision.ru", "Standard", ["title", "code"]),
    entity("other.rvision.ru", "Other", ["title"]),
  ],
  attributesByNormalizedName: {},
} as unknown as ModelIndex;

const filters = (over: Partial<AttributeFilterState> = {}): AttributeFilterState => ({
  ...EMPTY_ATTRIBUTE_FILTERS,
  ...over,
});

test("фильтр по вхождению в ID домена", () => {
  const r = searchAttributes(index, filters({ namespaceQuery: "sgrc" }));
  assert.equal(r.total, 4);
  assert.ok(r.hits.every((h) => h.entity.domainId.includes("sgrc")));
});

test("вхождение в любой части ID домена", () => {
  const r = searchAttributes(index, filters({ namespaceQuery: "extra" }));
  assert.equal(r.total, 1);
  assert.equal(r.hits[0].entity.domainId, "audit.extra.rvision.ru");
});

test("регистронезависимость и trim", () => {
  const r = searchAttributes(index, filters({ namespaceQuery: "  SGRC " }));
  assert.equal(r.total, 4);
});

test("пустой запрос не фильтрует", () => {
  assert.equal(searchAttributes(index, filters()).total, 6);
  assert.equal(searchAttributes(index, filters({ namespaceQuery: "   " })).total, 6);
});

test("сочетается с фильтром по домену (И)", () => {
  const r = searchAttributes(
    index,
    filters({
      namespaceQuery: "audit",
      domains: new Set(["audit.extra.rvision.ru"]),
    }),
  );
  assert.equal(r.total, 1);
  assert.equal(r.hits[0].entity.domainId, "audit.extra.rvision.ru");
});

test("hasActiveFilters учитывает запрос по домену", () => {
  assert.equal(hasActiveFilters(filters()), false);
  assert.equal(hasActiveFilters(filters({ namespaceQuery: "sgrc" })), true);
  assert.equal(hasActiveFilters(filters({ namespaceQuery: "   " })), false);
});
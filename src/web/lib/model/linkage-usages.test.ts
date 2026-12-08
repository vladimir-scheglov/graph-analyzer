import test from "node:test";
import assert from "node:assert/strict";
import type { ModelIndex } from "../../../shared/model-types";
import {
  buildLinkageUsageIndex,
  getLinkageUsages,
  linkageKey,
} from "./linkage-usages";

const D = "test.rvision.ru";
const L = { id: "ab", domainId: D, side1Fqid: `${D}/a`, side2Fqid: `${D}/b`, name: "", type: "1_n", symmetric: false } as any;

const index = {
  entityLinkages: [L],
  viewWidgets: [
    { id: "w1", domainId: D, parentViewId: "v1", type: "linkage", linkage: "ab" },
    { id: "w2", domainId: D, parentViewId: "v1", type: "linked_objects_groups", linkedGroupsLinkages: [{ linkage: `${D}/ab` }] },
    { id: "w3", domainId: D, parentViewId: "v2", type: "linkage", linkage: "other" },
  ],
  viewSourceJoins: [{ domainId: D, viewId: "v3", id: "j1", linkage: `${D}/ab`, propertyPath: "" }],
  viewTableFilters: [{ domainId: D, viewId: "v4", attributes: [], linkages: [{ linkage: "ab" }] }],
  viewTreeFilters: [],
  dataRules: [
    { id: "r1", domainId: D, name: "R1", target: "linkage", linkage: `${D}/ab`, condition: true, effect: "allowed" },
    { id: "r2", domainId: D, name: "R2", target: "entity", condition: true, effect: "allowed", linkages: [{ linkage: "ab" }] },
  ],
  trees: [
    { id: "t1", domainId: D, type: "ordinary", hierarchy: { entity: "a", children: [{ linkage: "ab", entity: "b" }] } },
  ],
  transitiveLinkages: [
    { id: "tr1", domainId: D, entity: "a", description: "", joins: [{ id: "j", linkage: "ab", joins: [] }] },
  ],
  actions: [{ id: "a1", domainId: D, name: "A1", type: "open_list", linkage: "ab" }],
  mixins: [{ id: "m1", domainId: D, type: "linkage", linkageFqid: `${D}/ab` }],
} as unknown as ModelIndex;

test("индекс использований собирает все источники", () => {
  const map = buildLinkageUsageIndex(index);
  const usages = getLinkageUsages(map, L);
  const groups = new Set(usages.map((u) => u.group));
  assert.ok(groups.has("Виджеты"));
  assert.ok(groups.has("Joins представлений"));
  assert.ok(groups.has("Фильтры списков"));
  assert.ok(groups.has("Правила данных"));
  assert.ok(groups.has("Деревья"));
  assert.ok(groups.has("Транзитивные связи"));
  assert.ok(groups.has("Действия"));
  assert.ok(groups.has("Примеси"));
  // w1 (local) + w2 (FQID) + join + filter + 2 правила + tree + transitive + action + mixin
  assert.equal(usages.length, 10);
});

test("чужая связь не попадает в использования", () => {
  const map = buildLinkageUsageIndex(index);
  const other = { ...L, id: "other" };
  const usages = getLinkageUsages(map, other as any);
  assert.equal(usages.length, 1);
  assert.equal(usages[0].title, "v2 · w3");
});

test("ownerFqid ведёт на владельца для перехода в YAML", () => {
  const map = buildLinkageUsageIndex(index);
  const usages = getLinkageUsages(map, L);
  const rule = usages.find((u) => u.group === "Правила данных" && u.title === "R1");
  assert.equal(rule?.ownerFqid, `${D}/r1`);
  const widget = usages.find((u) => u.title === "v1 · w1");
  assert.equal(widget?.ownerFqid, `${D}/v1`);
});

test("linkageKey регистронезависим", () => {
  assert.equal(linkageKey(D, "AB"), linkageKey(D, "ab"));
});
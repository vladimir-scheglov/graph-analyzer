import test from "node:test";
import assert from "node:assert/strict";
import { buildElementIndex, computeChanges } from "./constructor-index";
import type { DomainSchema } from "../types";

const cur = {
  entities: [{ id: "A", name: "A" }, { id: "B" }],
  linkages: [{ id: "L" }],
} as unknown as DomainSchema;

const base = {
  entities: [{ id: "A", name: "Old" }, { id: "C" }],
  linkages: [{ id: "L" }],
} as unknown as DomainSchema;

test("buildElementIndex: плоский индекс элементов с ключами выделения", () => {
  const idx = buildElementIndex(cur);
  const keys = idx.map((e) => e.key).sort();
  assert.deepEqual(keys, ["entity:A", "entity:B", "linkage:L"]);
  assert.equal(idx.find((e) => e.key === "entity:A")?.tab, "entities");
});

test("computeChanges: added / removed / modified по секциям", () => {
  const r = computeChanges(cur, base);
  assert.equal(r.total, 3);
  const byKey = new Map(r.changes.map((c) => [c.key, c.kind]));
  assert.equal(byKey.get("entity:A"), "modified");
  assert.equal(byKey.get("entity:B"), "added");
  assert.equal(byKey.get("entity:C"), "removed");
  assert.ok(r.changedTabs.has("entities"));
  assert.ok(!r.changedTabs.has("linkages"));
  assert.ok(r.changedKeys.has("entity:A"));
  assert.ok(r.changedKeys.has("entity:B"));
});

test("computeChanges: без baseline — пусто", () => {
  const r = computeChanges(cur, null);
  assert.equal(r.total, 0);
});

test("computeChanges: идентичные схемы — без изменений", () => {
  const r = computeChanges(cur, cur);
  assert.equal(r.total, 0);
});
import test from "node:test";
import assert from "node:assert/strict";
import { rqlExpectForField } from "./rql-analyzer";

test("expression: форма зависит от эффекта правила", () => {
  assert.equal(rqlExpectForField("expression", "allowed"), "set");
  assert.equal(rqlExpectForField("expression", "default"), "value");
  assert.equal(rqlExpectForField("expression", "required"), "condition");
  assert.equal(rqlExpectForField("expression", "readonly"), "condition");
  assert.equal(rqlExpectForField("expression", "hidden"), "condition");
  assert.equal(rqlExpectForField("expression", null), "condition");
});

test("constraint всегда условие — даже у allowed/default", () => {
  // zod: constraint — «Условие фильтрации допустимых значений» (true/false)
  assert.equal(rqlExpectForField("constraint", "allowed"), "condition");
  assert.equal(rqlExpectForField("constraint", "default"), "condition");
  assert.equal(rqlExpectForField("constraint", "required"), "condition");
});

test("condition — условие; rql/query — произвольная выборка (без ограничения)", () => {
  assert.equal(rqlExpectForField("condition", "allowed"), "condition");
  // visualization.variables.rql — выборка значений, не true/false и не набор
  assert.equal(rqlExpectForField("rql", null), undefined);
  assert.equal(rqlExpectForField("query", null), undefined);
});
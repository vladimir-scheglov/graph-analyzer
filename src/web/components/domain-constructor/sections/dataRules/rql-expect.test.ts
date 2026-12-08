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

test("condition и прочие RQL-поля — условие", () => {
  assert.equal(rqlExpectForField("condition", "allowed"), "condition");
  assert.equal(rqlExpectForField("rql", "allowed"), "condition");
  assert.equal(rqlExpectForField("query", "default"), "condition");
});
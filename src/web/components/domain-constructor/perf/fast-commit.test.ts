import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../yaml/document";
import { parseDomainSchema } from "../yaml/parser";
import { createCommitPipeline } from "./fast-commit";
import {
  addSource, addReconciliationRule, ensureReconciliationDefault, moveSource,
} from "../sections/entities/entity-rules-handlers";
import { addSortingRule, moveSortingRule } from "../sections/entities/entity-handlers";
import { addUiRule, updateUiRuleTop } from "../sections/uiRules/uiRules-handlers";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Asset
    name: Актив
    attributes:
      - id: name
        dataType: String
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const parsed = parseDomainSchema(doc);
  const pipeline = createCommitPipeline({
    serialize: (d) => d.toString(),
    onYaml: () => {},
  });
  let schema: any = parsed.schema;
  const apply = (fn: (d: YamlDocument) => string | void) => {
    const r = pipeline.apply(doc, schema, fn);
    schema = r.schema;
    return r.result;
  };
  return { doc, apply, schema: () => schema };
}

test("прямой splice seq-узла обновляет схему (fallback на полное чтение)", () => {
  const { doc, apply, schema } = setup();
  apply((d) => ensureReconciliationDefault(d, "Asset"));
  // Вставка правила перед default идёт через node.items.splice — без обёрток.
  apply((d) => addReconciliationRule(d, "Asset", "name"));
  assert.deepEqual(schema().entities[0].reconciliation, [
    { attribute: "name", sourcePriority: [{ source: "*" }], mergeStrategy: undefined },
    { default: [{ source: "*" }] },
  ]);
  // Источник перед «*» — тоже splice.
  apply((d) => addSource(d, "Asset", 0, "scanner"));
  assert.deepEqual(schema().entities[0].reconciliation[0].sourcePriority, [
    { source: "scanner" }, { source: "*" },
  ]);
  assert.deepEqual(
    schema().entities[0].reconciliation[0].sourcePriority,
    (doc.get(["entities", 0, "reconciliation"]) as any[])[0].sourcePriority,
  );
});

test("перестановка splice-узлов обновляет схему", () => {
  const { apply, schema } = setup();
  apply((d) => ensureReconciliationDefault(d, "Asset"));
  apply((d) => addReconciliationRule(d, "Asset", "name"));
  apply((d) => addSource(d, "Asset", 0, "a"));
  apply((d) => addSource(d, "Asset", 0, "b"));
  apply((d) => moveSource(d, "Asset", 0, 0, 1));
  assert.deepEqual(schema().entities[0].reconciliation[0].sourcePriority, [
    { source: "b" }, { source: "a" }, { source: "*" },
  ]);
  apply((d) => addSortingRule(d, "Asset"));
  apply((d) => addSortingRule(d, "Asset"));
  apply((d) => moveSortingRule(d, "Asset", 0, 1));
  assert.deepEqual(
    schema().entities[0].sorting.map((r: any) => r.id),
    ["sort2", "sort1"],
  );
});

test("точечная мутация обновляет только затронутую сущность", () => {
  const { apply, schema } = setup();
  const before = schema().entities[0];
  apply((d) => addSortingRule(d, "Asset"));
  assert.notEqual(schema().entities[0], before);
  assert.equal(schema().entities[0].sorting.length, 1);
});

test("строковый результат мутации возвращается для смены выделения", () => {
  const { apply } = setup();
  assert.equal(apply(() => "entity:Asset"), "entity:Asset");
  assert.equal(apply(() => {}), undefined);
});

test("новый uiRule попадает в схему в разобранной форме (effect из rule.effect)", () => {
  const { apply, schema } = setup();
  apply((d) => addUiRule(d, { id: "hideName", target: "entity_view", view: "assetPanel" }));
  const rule = schema().uiRules[0];
  assert.equal(rule.id, "hideName");
  assert.equal(rule.effect, "hidden");
  assert.equal(rule.condition, true);
  assert.equal(rule.target, "entity_view");
  // правка поля не ломает разобранную форму
  apply((d) => updateUiRuleTop(d, "hideName", "name", "Скрыть имя"));
  assert.equal(schema().uiRules[0].effect, "hidden");
  assert.equal(schema().uiRules[0].name, "Скрыть имя");
});

test("нетронутые элементы сохраняют разобранную форму и ссылку", () => {
  const { apply, schema } = setup();
  const entityBefore = schema().entities[0];
  apply((d) => addUiRule(d, { id: "r1", target: "list_view", view: "v1" }));
  // мутация другой секции не должна трогать entities
  assert.equal(schema().entities[0], entityBefore);
  apply((d) => addSortingRule(d, "Asset"));
  const entityAfter = schema().entities[0];
  assert.equal(entityAfter.id, "Asset");
  assert.ok(Array.isArray(entityAfter.attributes));
  assert.ok(entityAfter.attributes[0].path, "атрибут должен остаться разобранным (path)");
  assert.equal(entityAfter.sorting.length, 1);
});

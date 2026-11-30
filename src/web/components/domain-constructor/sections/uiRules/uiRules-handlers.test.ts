import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import {
  addUiRule, addUiRuleObject, deleteUiRule, duplicateUiRule, duplicateUiRuleToView, moveUiRule,
  removeUiRuleObject, setUiRuleCondition, setUiRuleContextData, setUiRuleContextViews,
  setUiRuleEffect, setUiRuleTarget, setObjectPresets, validateUiRuleId,
} from "./uiRules-handlers";
import { resolveUiRuleContext, validateUiRule } from "./uiRule-validation";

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
views:
  - id: assetCard
    type: entity
    entity: Asset
    widgets:
      - id: wName
        type: attribute
        attribute: name
      - id: wActions
        type: action
        action: assetRemove
    groups:
      - id: gMain
        type: block
        components:
          - widget: wName
    views:
      - id: assetPanel
        type: panel
        tabs:
          - tab: gMain
  - id: assetList
    type: list
    source:
      entity: Asset
    table:
      columns:
        - id: colName
          attribute: name
        - id: colId
          attribute: id
    actionPanel:
      - widget: wActions
uiPresets:
  - id: dimmed
    props:
      color: gray
uiRules:
  - id: hideName
    target: entity_view
    view: assetPanel
    condition: true
    rule:
      effect: hidden
      widgets:
        - widget: wName
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema };
}

test("addUiRule создаёт правило с condition: true и без пустых массивов", () => {
  const { doc } = setup();
  addUiRule(doc, { id: "newRule", target: "list_view", view: "assetList", name: "Новое" });
  const raw = doc.get(["uiRules", 1]) as any;
  assert.equal(raw.condition, true);
  assert.equal(raw.rule.effect, "hidden");
  assert.equal(raw.rule.widgets, undefined);
  assert.equal(raw.rule.columns, undefined);
});

test("пресеты пишутся объектами [{ preset }] и читаются парсером как ID", () => {
  const { doc } = setup();
  setObjectPresets(doc, "hideName", "widgets", 0, ["dimmed"]);
  const raw = doc.get(["uiRules", 0, "rule", "widgets", 0, "presets"]) as any;
  assert.deepEqual(raw, [{ preset: "dimmed" }]);
  const schema = parseDomainSchema(doc).schema;
  assert.deepEqual(schema.uiRules[0].widgets?.[0].presets, ["dimmed"]);
  // снятие пресетов удаляет ключ
  setObjectPresets(doc, "hideName", "widgets", 0, []);
  assert.equal(doc.get(["uiRules", 0, "rule", "widgets", 0, "presets"]), undefined);
});

test("смена target чистит несовместимые объекты", () => {
  const { doc } = setup();
  addUiRuleObject(doc, "hideName", "groups", "gMain");
  setUiRuleTarget(doc, "hideName", "list_view");
  assert.equal(doc.get(["uiRules", 0, "rule", "groups"]), undefined);
  addUiRuleObject(doc, "hideName", "columns", "colName");
  setUiRuleTarget(doc, "hideName", "entity_view");
  assert.equal(doc.get(["uiRules", 0, "rule", "columns"]), undefined);
});

test("condition: пустая строка и 'true' → boolean true; маркер !rql снимается", () => {
  const { doc } = setup();
  setUiRuleCondition(doc, "hideName", "");
  assert.equal(doc.get(["uiRules", 0, "condition"]), true);
  setUiRuleCondition(doc, "hideName", "!rql hasRole('x')");
  assert.equal(doc.get(["uiRules", 0, "condition"]), "hasRole('x')");
  setUiRuleCondition(doc, "hideName", false);
  assert.equal(doc.get(["uiRules", 0, "condition"]), false);
});

test("context.data и context.views пишутся и очищаются", () => {
  const { doc } = setup();
  setUiRuleContextData(doc, "hideName", { type: "entity", entity: "Asset" });
  assert.deepEqual(doc.get(["uiRules", 0, "context", "data"]), { type: "entity", entity: "Asset" });
  setUiRuleContextViews(doc, "hideName", ["assetPanel"]);
  assert.deepEqual(doc.get(["uiRules", 0, "context", "views"]), ["assetPanel"]);
  setUiRuleContextViews(doc, "hideName", []);
  setUiRuleContextData(doc, "hideName", null);
  assert.equal(doc.get(["uiRules", 0, "context"]), undefined);
});

test("removeUiRuleObject удаляет пустой массив целиком", () => {
  const { doc } = setup();
  removeUiRuleObject(doc, "hideName", "widgets", 0);
  assert.equal(doc.get(["uiRules", 0, "rule", "widgets"]), undefined);
});

test("moveUiRule и duplicateUiRule меняют порядок и копируют", () => {
  const { doc } = setup();
  addUiRule(doc, { id: "second", target: "list_view", view: "assetList" });
  moveUiRule(doc, 0, 1);
  assert.deepEqual((doc.get(["uiRules"]) as any[]).map((r) => r.id), ["second", "hideName"]);
  const nid = duplicateUiRule(doc, "hideName");
  assert.equal(nid, "hideNameCopy");
  const ids = (doc.get(["uiRules"]) as any[]).map((r) => r.id);
  assert.deepEqual(ids, ["second", "hideName", "hideNameCopy"]);
  deleteUiRule(doc, "hideNameCopy");
  assert.equal((doc.get(["uiRules"]) as any[]).length, 2);
});

test("резолв контекста: entity_view — виджеты/группы представления сущности", () => {
  const { doc, schema } = setup();
  const rule = schema.uiRules[0];
  const ctx = resolveUiRuleContext(schema, rule);
  assert.equal(ctx.viewMissing, false);
  assert.equal(ctx.entity, "Asset");
  assert.deepEqual(ctx.widgets.map((w) => w.id), ["wName", "wActions"]);
  assert.deepEqual(ctx.groups.map((g) => g.id), ["gMain"]);
});

test("резолв контекста: list_view — колонки и виджеты actionPanel", () => {
  const { doc } = setup();
  addUiRule(doc, { id: "listRule", target: "list_view", view: "assetList" });
  const schema = parseDomainSchema(doc).schema;
  const ctx = resolveUiRuleContext(schema, schema.uiRules[1]);
  assert.deepEqual(ctx.columns.map((c) => c.id), ["colName", "colId"]);
  assert.deepEqual(ctx.widgets.map((w) => w.id), ["wActions"]);
});

test("валидация: объекты, пресеты, target и legacy-поля", () => {
  const { doc } = setup();
  // неизвестный виджет
  addUiRuleObject(doc, "hideName", "widgets", "ghost");
  // необъявленный пресет
  setObjectPresets(doc, "hideName", "widgets", 0, ["nope"]);
  let schema = parseDomainSchema(doc).schema;
  let issues = validateUiRule(schema, schema.uiRules[0], schema.uiRules.map((r) => r.id));
  assert.ok(issues.some((i) => i.severity === "error" && i.message.includes("ghost")));
  assert.ok(issues.some((i) => i.severity === "error" && i.message.includes("nope")));

  // группы запрещены для list_view
  setUiRuleTarget(doc, "hideName", "list_view");
  addUiRuleObject(doc, "hideName", "groups", "gMain");
  schema = parseDomainSchema(doc).schema;
  issues = validateUiRule(schema, schema.uiRules[0], schema.uiRules.map((r) => r.id));
  assert.ok(issues.some((i) => i.message.includes("Группы запрещены")));

  // пустое правило — нет объектов
  deleteUiRule(doc, "hideName");
  addUiRule(doc, { id: "empty", target: "entity_view", view: "assetPanel" });
  schema = parseDomainSchema(doc).schema;
  issues = validateUiRule(schema, schema.uiRules[0], schema.uiRules.map((r) => r.id));
  assert.ok(issues.some((i) => i.message.includes("ни один объект")));
});

test("duplicateUiRuleToView копирует правило и фильтрует объекты по keep", () => {
  const { doc } = setup();
  addUiRuleObject(doc, "hideName", "widgets", "ghost");
  const nid = duplicateUiRuleToView(doc, "hideName", "assetList", {
    widgets: ["wName"],
  });
  assert.equal(nid, "hideNameCopy");
  const copy = (doc.get(["uiRules"]) as any[]).find((r) => r.id === nid);
  assert.equal(copy.view, "assetList");
  assert.deepEqual(copy.rule.widgets, [{ widget: "wName" }]);
  assert.equal(copy.rule.columns, undefined);
  // исходное правило не изменилось
  const src = (doc.get(["uiRules"]) as any[]).find((r) => r.id === "hideName");
  assert.equal(src.view, "assetPanel");
  assert.equal(src.rule.widgets.length, 2);
});

test("валидация ID: Data ID до 30 символов", () => {
  assert.equal(validateUiRuleId("hideName"), null);
  assert.ok(validateUiRuleId("a".repeat(31)));
  assert.ok(validateUiRuleId("1bad"));
});

test("парсер читает boolean condition и context.data", () => {
  const doc = new YamlDocument(`id: t.example.com
type: domain
version: 1.0.0
name: T
uiRules:
  - id: r1
    target: entity_view
    view: v1
    condition: false
    context:
      data:
        type: linkage
        linkage: someLink
      views:
        - panel1
    rule:
      effect: readonly
      groups:
        - group: g1
          presets:
            - preset: p1
`);
  const schema = parseDomainSchema(doc).schema;
  const r = schema.uiRules[0];
  assert.equal(r.condition, false);
  assert.deepEqual(r.contextData, { type: "linkage", entity: undefined, linkage: "someLink" });
  assert.deepEqual(r.contextViews, ["panel1"]);
  assert.deepEqual(r.groups?.[0].presets, ["p1"]);
});

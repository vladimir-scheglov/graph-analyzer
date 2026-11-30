import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import {
  addUiPreset, addPresetProp, convertPropsArrayToObject, deleteUiPreset,
  duplicateUiPreset, findPresetUsages, renamePresetProp, renameUiPreset,
  setPresetPropValue, validateUiPresetId,
} from "./uiPresets-handlers";
import { parsePropValue, validateUiPreset } from "./uiPreset-model";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
uiPresets:
  - id: dimmed
    props:
      color: gray
uiRules:
  - id: r1
    target: entity_view
    view: panel1
    condition: true
    rule:
      effect: hidden
      widgets:
        - widget: w1
          presets:
            - preset: dimmed
      groups:
        - group: g1
          presets:
            - preset: dimmed
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema };
}

test("renameUiPreset обновляет ссылки в uiRules и считает их", () => {
  const { doc } = setup();
  const n = renameUiPreset(doc, "dimmed", "muted");
  assert.equal(n, 2);
  assert.equal(doc.get(["uiPresets", 0, "id"]), "muted");
  assert.equal(doc.get(["uiRules", 0, "rule", "widgets", 0, "presets", 0, "preset"]), "muted");
  assert.equal(doc.get(["uiRules", 0, "rule", "groups", 0, "presets", 0, "preset"]), "muted");
});

test("renameUiPreset понимает строковые ссылки (черновой формат)", () => {
  const doc = new YamlDocument(`id: t.example.com
type: domain
version: 1.0.0
name: T
uiPresets:
  - id: p1
    props: {}
uiRules:
  - id: r1
    target: list_view
    view: l1
    condition: true
    rule:
      effect: hidden
      columns:
        - column: c1
          presets:
            - p1
`);
  const n = renameUiPreset(doc, "p1", "p2");
  assert.equal(n, 1);
  assert.equal(doc.get(["uiRules", 0, "rule", "columns", 0, "presets", 0]), "p2");
});

test("свойства: типизация, переименование с сохранением порядка", () => {
  const { doc } = setup();
  addPresetProp(doc, "dimmed", "font-weight", "bold");
  setPresetPropValue(doc, "dimmed", "collapsed", true);
  assert.deepEqual(doc.get(["uiPresets", 0, "props"]), {
    color: "gray", "font-weight": "bold", collapsed: true,
  });
  renamePresetProp(doc, "dimmed", "color", "text-color");
  assert.deepEqual(Object.keys(doc.get(["uiPresets", 0, "props"]) as object), [
    "text-color", "font-weight", "collapsed",
  ]);
  assert.deepEqual(parsePropValue("true"), true);
  assert.deepEqual(parsePropValue("0.6"), 0.6);
  assert.deepEqual(parsePropValue("bold"), "bold");
});

test("duplicateUiPreset и deleteUiPreset", () => {
  const { doc } = setup();
  const nid = duplicateUiPreset(doc, "dimmed");
  assert.equal(nid, "dimmedCopy");
  assert.deepEqual(doc.get(["uiPresets", 1, "props"]), { color: "gray" });
  deleteUiPreset(doc, "dimmedCopy");
  assert.equal((doc.get(["uiPresets"]) as any[]).length, 1);
});

test("props-массив: парсер сохраняет форму, конвертация сливает в объект", () => {
  const doc = new YamlDocument(`id: t.example.com
type: domain
version: 1.0.0
name: T
uiPresets:
  - id: arr
    props:
      - color: red
      - font-weight: bold
`);
  let schema = parseDomainSchema(doc).schema;
  assert.deepEqual(schema.uiPresets[0].propsArray, [{ color: "red" }, { "font-weight": "bold" }]);
  assert.deepEqual(schema.uiPresets[0].props, {});
  const issues = validateUiPreset(schema, schema.uiPresets[0], ["arr"]);
  assert.ok(issues.some((i) => i.message.includes("массивом")));
  convertPropsArrayToObject(doc, "arr");
  schema = parseDomainSchema(doc).schema;
  assert.deepEqual(schema.uiPresets[0].props, { color: "red", "font-weight": "bold" });
  assert.equal(schema.uiPresets[0].propsArray, undefined);
});

test("валидация: ID, дубликаты, пустые props, name/description", () => {
  const { doc, schema } = setup();
  assert.equal(validateUiPresetId("dimmed"), null);
  assert.ok(validateUiPresetId("a".repeat(31)));
  addUiPreset(doc, { id: "empty", name: "Пустой", props: {} });
  const s2 = parseDomainSchema(doc).schema;
  const issues = validateUiPreset(s2, s2.uiPresets[1], s2.uiPresets.map((p) => p.id));
  assert.ok(issues.some((i) => i.message.includes("Нет свойств")));
  assert.ok(issues.some((i) => i.message.includes("name")));
  const usages = findPresetUsages(schema, "dimmed");
  assert.equal(usages.length, 2);
  assert.deepEqual(usages.map((u) => u.kind).sort(), ["groups", "widgets"]);
});

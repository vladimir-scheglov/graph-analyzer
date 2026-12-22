import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import {
  addWidget, deleteWidget, duplicateWidget, findWidgetUsages,
  renameWidget, updateWidgetField, validateWidget, validateWidgetId,
} from "./widgets-handlers";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
actions:
  - id: openDevice
    type: open_modal
    name: Открыть устройство
widgets:
  - id: DeviceCard
    type: card
    action: openDevice
    label: Карточка устройства
views:
  - id: deviceList
    type: list
    entity: Device
    widgets:
      - id: w1
        type: attribute
        widget: DeviceCard
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema };
}

test("парсер: секция widgets разбирается", () => {
  const { schema } = setup();
  assert.equal(schema.widgets.length, 1);
  assert.equal(schema.widgets[0].id, "DeviceCard");
  assert.equal(schema.widgets[0].type, "card");
  assert.equal(schema.widgets[0].action, "openDevice");
  assert.equal(schema.widgets[0].label, "Карточка устройства");
});

test("addWidget добавляет виджет", () => {
  const { doc } = setup();
  addWidget(doc, { id: "AssetCard", type: "card", action: "openDevice", label: "Актив" });
  const schema = parseDomainSchema(doc).schema;
  assert.equal(schema.widgets.length, 2);
  assert.equal(schema.widgets[1].id, "AssetCard");
  assert.equal(schema.widgets[1].label, "Актив");
});

test("findWidgetUsages находит ссылки в представлениях", () => {
  const { schema } = setup();
  const usages = findWidgetUsages(schema, "DeviceCard");
  assert.equal(usages.length, 1);
  assert.equal(usages[0].viewId, "deviceList");
});

test("renameWidget обновляет ссылки в представлениях", () => {
  const { doc } = setup();
  const n = renameWidget(doc, "DeviceCard", "DevCard");
  assert.equal(n, 1);
  const schema = parseDomainSchema(doc).schema;
  assert.equal(schema.widgets[0].id, "DevCard");
  assert.equal(findWidgetUsages(schema, "DevCard").length, 1);
  assert.equal(findWidgetUsages(schema, "DeviceCard").length, 0);
});

test("duplicateWidget и deleteWidget", () => {
  const { doc } = setup();
  const nid = duplicateWidget(doc, "DeviceCard");
  assert.ok(nid && nid !== "DeviceCard");
  let schema = parseDomainSchema(doc).schema;
  assert.equal(schema.widgets.length, 2);
  deleteWidget(doc, nid!);
  schema = parseDomainSchema(doc).schema;
  assert.equal(schema.widgets.length, 1);
});

test("updateWidgetField и validateWidget", () => {
  const { doc, schema } = setup();
  updateWidgetField(doc, "DeviceCard", "action", "missingAction");
  const s2 = parseDomainSchema(doc).schema;
  const issues = validateWidget(s2, s2.widgets[0], ["DeviceCard"]);
  assert.ok(issues.some((i) => i.severity === "error" && /не найдено/.test(i.message)));
  assert.equal(validateWidgetId(""), "ID обязателен");
  assert.equal(validateWidgetId("DeviceCard"), null);
  assert.ok(validateWidgetId("1bad"));
});
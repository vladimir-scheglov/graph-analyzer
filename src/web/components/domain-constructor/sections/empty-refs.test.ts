import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../yaml/document";
import { addPrefixRule, updatePrefixRuleField } from "./entities/entity-handlers";
import {
    addAction, changeActionType, addValue, updateValueField,
    addUseItem, updateUseItem, addBulkSetting,
} from "./actions/actions-handlers";

const BASE = `id: test.example.com
type: domain
entities:
  - id: E
    attributes:
      - id: number
        dataType: Identifier
      - id: name
        dataType: String
      - id: flag
        dataType: Bool
`;

test("addPrefixRule не пишет пустые attribute/source, заполнение создаёт пути", () => {
    const doc = new YamlDocument(BASE);
    addPrefixRule(doc, "entity", "E", "number");
    const rule = doc.get(["entities", 0, "attributes", 0, "prefixRules", 0]) as any;
    assert.ok(rule.id, "id правила создан");
    assert.equal(rule.attribute, undefined, "пустой attribute не записан");
    assert.equal(rule.source, undefined, "пустой source не записан");
    assert.ok(!doc.toString().includes('attribute: ""'), "нет пустых строк-ссылок в YAML");

    updatePrefixRuleField(doc, "entity", "E", "number", 0, ["attribute"], "name");
    updatePrefixRuleField(doc, "entity", "E", "number", 0, ["source", "entity"], "E");
    const filled = doc.get(["entities", 0, "attributes", 0, "prefixRules", 0]) as any;
    assert.equal(filled.attribute, "name");
    assert.equal(filled.source.entity, "E");
});

test("changeActionType на open_external_widget_modal не создаёт params.widget: ''", () => {
    const doc = new YamlDocument(BASE);
    addAction(doc, { id: "a1", type: "open_modal", entity: "E" });
    changeActionType(doc, "a1", "open_external_widget_modal");
    const raw = doc.get(["actions", 0]) as any;
    assert.equal(raw.type, "open_external_widget_modal");
    assert.equal(raw.params, undefined, "params не создан с пустым widget");
});

test("addValue без атрибута пишет только value, attribute заполняется точечно", () => {
    const doc = new YamlDocument(BASE);
    addAction(doc, { id: "a1", type: "set_attribute_value", entity: "E" });
    addValue(doc, "a1");
    const v0 = doc.get(["actions", 0, "values", 0]) as any;
    assert.equal(v0.value, true);
    assert.equal(v0.attribute, undefined, "пустой attribute не записан");

    updateValueField(doc, "a1", 0, "attribute", "flag");
    assert.equal(doc.get(["actions", 0, "values", 0, "attribute"]), "flag");
});

test("addUseItem без значения не пишет пустую ссылку, updateUseItem заполняет", () => {
    const doc = new YamlDocument(BASE);
    addAction(doc, { id: "a1", type: "bulk", entity: "E", extra: { operation: "edit" } });
    addUseItem(doc, "a1", [], "attributes", "");
    const u0 = doc.get(["actions", 0, "attributes", "use", 0]) as any;
    assert.deepEqual(u0, {}, "строка-скелет без пустых ссылок");

    updateUseItem(doc, "a1", [], "attributes", 0, "name");
    assert.equal(doc.get(["actions", 0, "attributes", "use", 0, "attribute"]), "name");
});

test("addBulkSetting без сущности не пишет entity: ''", () => {
    const doc = new YamlDocument(BASE);
    addAction(doc, { id: "a1", type: "tree_bulk", entity: "E", extra: { operation: "remove" } });
    addBulkSetting(doc, "a1", "");
    const s0 = doc.get(["actions", 0, "bulkSettings", 0]) as any;
    assert.equal(s0.entity, undefined, "пустой entity не записан");
    assert.deepEqual(s0.attributes, { type: "all" });
    assert.deepEqual(s0.linkages, { type: "all" });
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../yaml/document";
import { duplicateUiRule, duplicateUiRuleToView } from "./uiRules/uiRules-handlers";
import { duplicateUiPreset } from "./uiPresets/uiPresets-handlers";
import { duplicateMixin } from "./mixins/mixins-handlers";
import { duplicateSequence } from "./sequences/sequences-handlers";
import { duplicateWidget } from "./widgets/widgets-handlers";
import { duplicatePattern } from "./counterColorPatterns/counterColorPatterns-handlers";
import { duplicateRule } from "./dataRules/dataRules-handlers";
import { uniqueId as menuUniqueId } from "./menus/menus-handlers";

const HEAD = `id: test.example.com
type: domain
entities:
  - id: E
    attributes: []
views:
  - id: v1
    type: entity
    entity: E
`;

const id28 = "a".repeat(28);
const id61 = "b".repeat(61);

test("duplicateUiRule: длинный ID обрезается до 30 (DataDefinitionId)", () => {
    const doc = new YamlDocument(`${HEAD}uiRules:
  - id: ${id28}
    target: entity
    view: v1
    condition: true
    rule:
      effect: hidden
`);
    const nid = duplicateUiRule(doc, id28);
    assert.ok(nid);
    assert.ok(nid!.length <= 30, `nid ${nid!.length} > 30`);
    // коллизия: первая копия уже занята — суффикс тоже влезает в лимит
    const nid2 = duplicateUiRule(doc, id28);
    assert.ok(nid2);
    assert.ok(nid2!.length <= 30);
    assert.notEqual(nid, nid2);
});

test("duplicateUiRuleToView: длинный ID обрезается до 30", () => {
    const doc = new YamlDocument(`${HEAD}uiRules:
  - id: ${id28}
    target: entity
    view: v1
    condition: true
    rule:
      effect: hidden
`);
    const nid = duplicateUiRuleToView(doc, id28, "v1", {});
    assert.ok(nid);
    assert.ok(nid!.length <= 30);
});

test("duplicateUiPreset: длинный ID обрезается до 30", () => {
    const doc = new YamlDocument(`${HEAD}uiPresets:
  - id: ${id28}
    props: {}
`);
    const nid = duplicateUiPreset(doc, id28);
    assert.ok(nid);
    assert.ok(nid!.length <= 30);
});

test("duplicateMixin: длинный ID обрезается до 30", () => {
    const doc = new YamlDocument(`${HEAD}mixins:
  - id: ${id28}
`);
    const nid = duplicateMixin(doc, id28);
    assert.ok(nid);
    assert.ok(nid!.length <= 30);
});

test("duplicateSequence: длинный ID обрезается до 30", () => {
    const doc = new YamlDocument(`${HEAD}sequences:
  - id: ${id28}
    startFrom: 1
`);
    const nid = duplicateSequence(doc, id28);
    assert.ok(nid);
    assert.ok(nid!.length <= 30);
});

test("duplicateWidget: длинный ID обрезается до 63 (DefinitionId)", () => {
    const doc = new YamlDocument(`${HEAD}widgets:
  - id: ${id61}
    type: card
`);
    const nid = duplicateWidget(doc, id61);
    assert.ok(nid);
    assert.ok(nid!.length <= 63, `nid ${nid!.length} > 63`);
});

test("duplicatePattern: длинный ID обрезается до 63", () => {
    const doc = new YamlDocument(`${HEAD}counterColorPatterns:
  - id: ${id61}
    red: 1d
    yellow: 2d
`);
    const nid = duplicatePattern(doc, id61);
    assert.ok(nid);
    assert.ok(nid!.length <= 63);
});

test("duplicateRule: длинный ID обрезается до 30 (DataDefinitionId)", () => {
    const doc = new YamlDocument(`${HEAD}dataRules:
  - id: ${id28}
    target: entity
    entity: E
    condition: true
    rule:
      effect: hidden
`);
    const nid = duplicateRule(doc, id28);
    assert.ok(nid);
    assert.ok(nid!.length <= 30, `nid ${nid!.length} > 30`);
});

test("menus uniqueId: суффикс коллизии не выводит ID за 63 (DefinitionId)", () => {
    const base = "m".repeat(63);
    const used = new Set([base]);
    const id = menuUniqueId(base, used);
    assert.ok(id.length <= 63, `id ${id.length} > 63`);
    assert.notEqual(id, base);
    assert.ok(used.has(id), "новый id зарегистрирован в used");
});
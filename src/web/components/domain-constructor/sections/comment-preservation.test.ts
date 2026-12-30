import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../yaml/document";
import {
    addRule, removeRule, duplicateRule, setRuleTarget, reorderRules,
    addBucketItem, setBucketField, removeBucketItem,
} from "./dataRules/dataRules-handlers";
import {
    addMenu, removeMenu, addItem, setItemField, removeItem,
    duplicateItem, moveItem, sortItems,
} from "./menus/menus-handlers";
import {
    addItem as dtAddItem, setItemField as dtSetItemField,
    renameItem as dtRenameItem, removeItem as dtRemoveItem,
    moveItem as dtMoveItem, toggleTransition,
} from "./dataTypes/dt-handlers";

const DR_YAML = `id: test.example.com
type: domain
entities:
  - id: E
    attributes:
      - id: name
        dataType: String
dataRules:
  # правило A
  - id: ruleA
    name: A
    target: entity
    entity: E
    condition: true
    rule:
      effect: hidden
      attributes:
        # атрибут name
        - attribute: name
  # правило B
  - id: ruleB
    name: B
    target: entity
    entity: E
    condition: true
    rule:
      effect: readonly
      attributes: []
`;

test("dataRules: add/remove/duplicate не стирают комментарии соседних правил", () => {
    const doc = new YamlDocument(DR_YAML);
    addRule(doc, { id: "ruleC", target: "entity", entity: "E" });
    let out = doc.toString();
    assert.ok(out.includes("# правило A"), "комментарий A после addRule");
    assert.ok(out.includes("# правило B"), "комментарий B после addRule");
    assert.ok(out.includes("# атрибут name"), "комментарий атрибута после addRule");

    duplicateRule(doc, "ruleB");
    out = doc.toString();
    assert.ok(out.includes("# правило A"), "комментарий A после duplicateRule");

    removeRule(doc, "ruleA");
    out = doc.toString();
    assert.ok(!out.includes("# правило A"), "комментарий удалённого правила уходит");
    assert.ok(out.includes("# правило B"), "комментарий B после removeRule");
});

test("dataRules: setRuleTarget/reorderRules сохраняют комментарии других правил", () => {
    const doc = new YamlDocument(DR_YAML);
    setRuleTarget(doc, "ruleB", "linkage");
    let out = doc.toString();
    assert.ok(out.includes("# правило A"), "комментарий A после setRuleTarget");
    assert.ok(out.includes("# правило B"), "комментарий самого правила B после setRuleTarget");

    // to — индекс вставки в исходном списке: (1,0) перемещает B перед A.
    reorderRules(doc, 1, 0);
    out = doc.toString();
    assert.ok(out.includes("# правило A"), "комментарий A после reorder");
    assert.ok(out.includes("# правило B"), "комментарий B после reorder");
    assert.ok(out.indexOf("ruleB") < out.indexOf("ruleA"), "B перемещён перед A");
});

test("dataRules: операции с bucket сохраняют комментарии строк", () => {
    const doc = new YamlDocument(DR_YAML);
    addBucketItem(doc, "ruleA", "attributes", "attribute", "id");
    assert.ok(doc.toString().includes("# атрибут name"), "комментарий строки после addBucketItem");

    setBucketField(doc, "ruleA", "attributes", 0, "constraint", "true");
    assert.ok(doc.toString().includes("# атрибут name"), "комментарий строки после setBucketField");

    removeBucketItem(doc, "ruleA", "attributes", 1);
    assert.ok(doc.toString().includes("# атрибут name"), "комментарий строки после removeBucketItem");
});

const MENU_YAML = `id: test.example.com
type: domain
menus:
  # корень 1
  - id: m1
    route: /m1
    label: M1
    type: root_group
    items:
      # пункт 1
      - id: i1
        route: /m1/i1
        label: I1
        type: menu
      # пункт 2
      - id: i2
        route: /m1/i2
        label: I2
        type: menu
  # корень 2
  - id: m2
    route: /m2
    label: M2
    type: root_menu
    view: v1
`;

test("menus: CRUD пунктов и корней сохраняет комментарии", () => {
    const doc = new YamlDocument(MENU_YAML);
    addItem(doc, "m1", { label: "Новый" });
    let out = doc.toString();
    assert.ok(out.includes("# пункт 1") && out.includes("# пункт 2"), "комментарии пунктов после addItem");
    assert.ok(out.includes("# корень 2"), "комментарий соседнего корня после addItem");

    setItemField(doc, "m1", 0, "label", "X");
    assert.ok(doc.toString().includes("# пункт 2"), "комментарий пункта 2 после setItemField");

    duplicateItem(doc, "m1", 0);
    assert.ok(doc.toString().includes("# пункт 2"), "комментарий пункта 2 после duplicateItem");

    moveItem(doc, "m1", 0, 1);
    out = doc.toString();
    assert.ok(out.includes("# пункт 1") && out.includes("# пункт 2"), "комментарии после moveItem");

    sortItems(doc, "m1", "label");
    assert.ok(doc.toString().includes("# пункт 1"), "комментарии после sortItems");

    removeItem(doc, "m1", 0);
    assert.ok(doc.toString().includes("# корень 2"), "комментарий корня 2 после removeItem");

    addMenu(doc, { label: "M3" });
    assert.ok(doc.toString().includes("# корень 1"), "комментарий корня 1 после addMenu");

    removeMenu(doc, "m2");
    assert.ok(doc.toString().includes("# корень 1"), "комментарий корня 1 после removeMenu");
    assert.ok(!doc.toString().includes("# корень 2"), "комментарий удалённого корня уходит");
});

const DT_YAML = `id: test.example.com
type: domain
dataTypes:
  # тип Enum
  - id: Status
    dataType: Enum
    values:
      # значение NEW
      - id: NEW
        name: Новый
      # значение CLOSED
      - id: CLOSED
        name: Закрыт
  # тип Workflow
  - id: Flow
    dataType: Workflow
    initial: NEW
    statuses:
      # статус NEW
      - id: NEW
      # статус CLOSED
      - id: CLOSED
    transitions:
      # переход NEW-CLOSED
      - from: NEW
        to: CLOSED
`;

test("dataTypes: CRUD элементов Enum сохраняет комментарии значений и типов", () => {
    const doc = new YamlDocument(DT_YAML);
    dtAddItem(doc, "Status", "Открыт", "OPEN");
    let out = doc.toString();
    assert.ok(out.includes("# значение NEW") && out.includes("# значение CLOSED"), "комментарии значений после addItem");
    assert.ok(out.includes("# тип Workflow"), "комментарий соседнего типа после addItem");

    dtSetItemField(doc, "Status", 0, "name", "X");
    assert.ok(doc.toString().includes("# значение CLOSED"), "комментарий CLOSED после setItemField");

    dtRenameItem(doc, "Status", 0, "OPENED");
    out = doc.toString();
    assert.ok(out.includes("id: OPENED"), "id изменён точечно");
    assert.ok(out.includes("# значение NEW"), "комментарий переименованного значения сохранён");
    assert.ok(out.includes("# значение CLOSED"), "комментарий CLOSED после renameItem");

    dtMoveItem(doc, "Status", 0, 1);
    assert.ok(doc.toString().includes("# значение CLOSED"), "комментарии после moveItem");

    dtRemoveItem(doc, "Status", 0);
    assert.ok(doc.toString().includes("# тип Workflow"), "комментарий типа после removeItem");
});

test("dataTypes: rename статуса Workflow точечно чинит ссылки, комментарии целы", () => {
    const doc = new YamlDocument(DT_YAML);
    assert.ok(dtRenameItem(doc, "Flow", 0, "OPEN"));
    const out = doc.toString();
    assert.ok(out.includes("# статус NEW"), "комментарий статуса после rename");
    assert.ok(out.includes("# статус CLOSED"), "комментарий CLOSED после rename");
    assert.ok(out.includes("# переход NEW-CLOSED"), "комментарий перехода после rename");
    assert.ok(out.includes("from: OPEN"), "transition.from обновлён");
    assert.ok(out.includes("initial: OPEN"), "initial обновлён");

    toggleTransition(doc, "Flow", "OPEN", "CLOSED"); // удалить существующий
    assert.ok(!doc.toString().includes("# переход NEW-CLOSED"), "комментарий удалённого перехода уходит");
    toggleTransition(doc, "Flow", "CLOSED", "OPEN"); // добавить новый
    assert.ok(doc.toString().includes("# статус CLOSED"), "комментарии статусов после toggleTransition");
});
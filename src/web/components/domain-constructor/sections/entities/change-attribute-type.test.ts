import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { changeAttributeType } from "./entity-handlers";

const withAttr = (attrYaml: string, section = "entities") =>
    new YamlDocument(`id: test.example.com
type: domain
${section}:
  - id: E
    attributes:
${attrYaml}
`);

const attr = (doc: YamlDocument, section = "entities") =>
    doc.get([section, 0, "attributes", 0]) as any;

test("смена типа переносит совместимые поля и сохраняет комментарий атрибута", () => {
    const doc = withAttr(`      # мой атрибут
      - id: ref
        name: Ссылка
        dataType: String
        entity: E
        readonly: true
        inheritedFrom: test.example.com/Parent
`);
    changeAttributeType(doc, "entity", "E", "ref", "Reference");
    const a = attr(doc);
    assert.equal(a.dataType, "Reference");
    assert.equal(a.entity, "E", "entity перенесён в Reference");
    assert.equal(a.name, "Ссылка");
    assert.equal(a.readonly, true);
    assert.equal(a.inheritedFrom, "test.example.com/Parent", "маркер наследования сохранён");
    assert.ok(doc.toString().includes("# мой атрибут"), "комментарий атрибута сохранён");
});

test("Identifier: нумерация переносится между совместимыми полями, несовместимое удаляется", () => {
    const doc = withAttr(`      - id: number
        dataType: Identifier
        sequence: seq1
        template: "{@prefix}-{@inc}"
        defaultPrefix: AP
        incrementTemplate: "0000"
        segmentation:
          - segment: YY
        prefixRules:
          - id: r1
            attribute: name
            source:
              entity: E
              key: k
              value: v
`);
    // Identifier → String: нумерация невалидна для String — удаляется
    changeAttributeType(doc, "entity", "E", "number", "String");
    let a = attr(doc);
    assert.equal(a.sequence, undefined);
    assert.equal(a.template, undefined);
    assert.equal(a.segmentation, undefined);
    assert.equal(a.prefixRules, undefined);
    assert.equal(a.defaultPrefix, undefined);
    assert.equal(a.incrementTemplate, undefined);

    // обратно в Identifier: поля не восстанавливаются (были несовместимы),
    // но тип и id целы; item/default не появляются
    changeAttributeType(doc, "entity", "E", "number", "Identifier");
    a = attr(doc);
    assert.equal(a.dataType, "Identifier");
    assert.equal(a.id, "number");
});

test("default переносится между типами с DataTypeDefault и удаляется у Reference/Identifier", () => {
    const doc = withAttr(`      - id: val
        dataType: String
        default: DRAFT
`);
    changeAttributeType(doc, "entity", "E", "val", "Text");
    assert.equal(attr(doc).default, "DRAFT", "String → Text: default сохранён");

    changeAttributeType(doc, "entity", "E", "val", "Reference");
    assert.equal(attr(doc).default, undefined, "Reference: default удалён");

    changeAttributeType(doc, "entity", "E", "val", "Integer");
    assert.equal(attr(doc).default, undefined);
});

test("constraints фильтруются по совместимости с новым типом", () => {
    const doc = withAttr(`      - id: val
        dataType: String
        constraints:
          - kind: required
          - kind: length
            max: 10
          - kind: regexp
            regexp: "^A"
`);
    changeAttributeType(doc, "entity", "E", "val", "Identifier");
    const cons = attr(doc).constraints;
    assert.deepEqual(cons, [{ kind: "required" }], "length/regexp невалидны для Identifier");

    changeAttributeType(doc, "entity", "E", "val", "Bool");
    assert.deepEqual(attr(doc).constraints, [{ kind: "required" }]);
});

test("Array: item переносится, при отсутствии создаётся String; Text: comments переносится", () => {
    const doc = withAttr(`      - id: arr
        dataType: Array
        item:
          dataType: Integer
`);
    changeAttributeType(doc, "entity", "E", "arr", "String");
    assert.equal(attr(doc).item, undefined, "item удалён у String");

    changeAttributeType(doc, "entity", "E", "arr", "Array");
    assert.deepEqual(attr(doc).item, { dataType: "String" }, "item по умолчанию");

    const doc2 = withAttr(`      - id: txt
        dataType: Text
        comments: true
`);
    changeAttributeType(doc2, "entity", "E", "txt", "Text"); // no-op
    changeAttributeType(doc2, "entity", "E", "txt", "String");
    assert.equal(attr(doc2).comments, undefined);
});

test("EnumSet.enum и Calculation.calculation переносятся/удаляются по типу", () => {
    const doc = withAttr(`      - id: en
        dataType: EnumSet
        enum: MyEnum
`);
    changeAttributeType(doc, "entity", "E", "en", "String");
    assert.equal(attr(doc).enum, undefined);

    const doc2 = withAttr(`      - id: calc
        dataType: Calculation
        calculation:
          id: c1
          schemaId: s1
`);
    changeAttributeType(doc2, "entity", "E", "calc", "Calculation"); // no-op
    assert.deepEqual(attr(doc2).calculation, { id: "c1", schemaId: "s1" });
    changeAttributeType(doc2, "entity", "E", "calc", "String");
    assert.equal(attr(doc2).calculation, undefined);
});

test("searchable сохраняется только у атрибутов связей", () => {
    const doc = withAttr(`      - id: la
        dataType: String
        searchable: true
`, "linkages");
    changeAttributeType(doc, "linkage", "E", "la", "Integer");
    assert.equal(attr(doc, "linkages").searchable, true, "у связи searchable сохранён");

    const doc2 = withAttr(`      - id: ea
        dataType: String
        searchable: true
`);
    changeAttributeType(doc2, "entity", "E", "ea", "Integer");
    assert.equal(attr(doc2).searchable, undefined, "у сущности searchable не платформенный — удалён");
});

test("пользовательский тип: default допускается, общие поля целы", () => {
    const doc = withAttr(`      - id: cust
        dataType: test.example.com/MyType
        default: "42"
        name: Кастом
`);
    changeAttributeType(doc, "entity", "E", "cust", "String");
    const a = attr(doc);
    assert.equal(a.default, "42", "кастомный тип → String: default перенесён");
    assert.equal(a.name, "Кастом");
});
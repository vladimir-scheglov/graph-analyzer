import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { validateAttribute } from "./attribute-validation";

function schemaWithAttr(attrYaml: string) {
    const yaml = `id: audit.sgrc.rvision.ru
type: domain
version: 1.0.0
name: Audit
sequences:
  - id: summaryAuditSequenceId
    startFrom: 1
entities:
  - id: SummaryAudit
    attributes:
${attrYaml}
`;
    const doc = new YamlDocument(yaml);
    return parseDomainSchema(doc).schema;
}

function validate(attrYaml: string) {
    const schema = schemaWithAttr(attrYaml);
    const attr = schema.entities[0].attributes[0];
    return validateAttribute(attr, { allIds: [attr.id], schema });
}

test("Identifier: sequence + template + readonly — допустимо, без ошибок", () => {
    const res = validate(`      - id: identifier
        name: Идентификатор
        dataType: Identifier
        sequence: audit.sgrc.rvision.ru/summaryAuditSequenceId
        template: "{@prefix}-{@inc}"
        defaultPrefix: AP
        readonly: true`);
    assert.deepEqual(res.errors, []);
});

test("Identifier: sequence + segmentation — конфликт (платформенное поле)", () => {
    const schema = schemaWithAttr(`      - id: identifier
        name: Идентификатор
        dataType: Identifier
        sequence: summaryAuditSequenceId
        segmentation:
          - segment: YY
          - segment: MM`);
    const attr = schema.entities[0].attributes[0];
    assert.deepEqual(attr.segment, ["YY", "MM"], "parser мапит segmentation → segment");
    const res = validateAttribute(attr, { allIds: [attr.id], schema });
    assert.ok(
        res.errors.some((e) => e.message === "Последовательность и сегменты несовместимы"),
        "ошибка конфликта sequence + segmentation",
    );
});

test("Identifier: только template — без ошибок", () => {
    const res = validate(`      - id: identifier
        name: Идентификатор
        dataType: Identifier
        template: "{@prefix}-{@inc}"
        defaultPrefix: AP`);
    assert.deepEqual(res.errors, []);
});

test("Identifier: без sequence и template — ошибка", () => {
    const res = validate(`      - id: identifier
        name: Идентификатор
        dataType: Identifier`);
    assert.ok(res.errors.some((e) => e.message.includes("Нужна последовательность или шаблон")));
});

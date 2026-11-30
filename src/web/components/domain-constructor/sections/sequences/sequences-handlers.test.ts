import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import {
  addSequence, deleteSequence, duplicateSequence, findSequenceUsages,
  renameSequence, updateSequenceField, validateSequence, validateSequenceId,
} from "./sequences-handlers";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Incident
    name: Инцидент
    attributes:
      - id: number
        dataType: Identifier
        template: "{@inc}"
        sequence: IncidentNumber
sequences:
  - id: IncidentNumber
    startFrom: 100
    name: Нумерация инцидентов
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema };
}

test("addSequence и парсер: name поддерживается", () => {
  const { doc } = setup();
  addSequence(doc, { id: "AssetNumber", startFrom: 1, name: "Нумерация активов" });
  const schema = parseDomainSchema(doc).schema;
  assert.equal(schema.sequences[1].name, "Нумерация активов");
  assert.equal(schema.sequences[1].startFrom, 1);
  assert.equal(schema.sequences[0].name, "Нумерация инцидентов");
});

test("renameSequence обновляет ссылки в атрибутах Identifier", () => {
  const { doc } = setup();
  const n = renameSequence(doc, "IncidentNumber", "IncNum");
  assert.equal(n, 1);
  assert.equal(doc.get(["entities", 0, "attributes", 0, "sequence"]), "IncNum");
  const usages = findSequenceUsages(parseDomainSchema(doc).schema, "IncNum");
  assert.equal(usages.length, 1);
  assert.equal(usages[0].attributeId, "number");
});

test("duplicateSequence и deleteSequence", () => {
  const { doc } = setup();
  const nid = duplicateSequence(doc, "IncidentNumber");
  assert.equal(nid, "IncidentNumberCopy");
  assert.equal(doc.get(["sequences", 1, "startFrom"]), 100);
  deleteSequence(doc, nid);
  assert.equal((doc.get(["sequences"]) as any[]).length, 1);
});

test("updateSequenceField: пустое значение удаляет поле", () => {
  const { doc } = setup();
  updateSequenceField(doc, "IncidentNumber", "name", "");
  assert.equal(doc.get(["sequences", 0, "name"]), undefined);
});

test("FQID-ссылка своего домена: использования и переименование", () => {
  const doc = new YamlDocument(`id: audit.sgrc.rvision.ru
type: domain
version: 1.0.0
name: Audit
entities:
  - id: Record
    name: Запись
    attributes:
      - id: number
        dataType: Identifier
        template: "{@inc}"
        sequence: audit.sgrc.rvision.ru/auditSequenceId
sequences:
  - id: auditSequenceId
    startFrom: 1
`);
  const schema = parseDomainSchema(doc).schema;
  const usages = findSequenceUsages(schema, "auditSequenceId");
  assert.equal(usages.length, 1);
  assert.equal(usages[0].attributeId, "number");
  const n = renameSequence(doc, "auditSequenceId", "auditSeq2");
  assert.equal(n, 1);
  assert.equal(
    doc.get(["entities", 0, "attributes", 0, "sequence"]),
    "audit.sgrc.rvision.ru/auditSeq2",
  );
});

test("валидация: startFrom ≥ 1, целое, ID", () => {
  const { schema } = setup();
  assert.deepEqual(validateSequence(schema, schema.sequences[0], ["IncidentNumber"]), []);
  const bad = validateSequence(schema, { id: "IncidentNumber", startFrom: 0 }, ["IncidentNumber"]);
  assert.ok(bad.some((i) => i.severity === "error" && i.message.includes("≥ 1")));
  const frac = validateSequence(schema, { id: "IncidentNumber", startFrom: 1.5 }, ["IncidentNumber"]);
  assert.ok(frac.some((i) => i.severity === "warning"));
  assert.equal(validateSequenceId("IncidentNumber"), null);
  assert.ok(validateSequenceId("a".repeat(31)));
});

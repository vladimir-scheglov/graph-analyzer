import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { setSegment } from "./entity-handlers";

const BASE = `id: test.example.com
type: domain
entities:
  - id: Audit
    attributes:
      - id: number
        dataType: Identifier
`;

test("setSegment пишет платформенный segmentation: [{segment}], а не ключ segment", () => {
    const doc = new YamlDocument(BASE);
    setSegment(doc, "entity", "Audit", "number", ["YY", "MM"]);

    assert.equal(doc.get(["entities", 0, "attributes", 0, "segment"]), undefined);
    assert.deepEqual(
        doc.get(["entities", 0, "attributes", 0, "segmentation"]),
        [{ segment: "YY" }, { segment: "MM" }],
    );
    const schema = parseDomainSchema(doc).schema;
    assert.deepEqual(schema.entities[0].attributes[0].segment, ["YY", "MM"]);
});

test("setSegment заменяет legacy-ключ segment, не оставляя два ключа", () => {
    const doc = new YamlDocument(`${BASE}        segment:\n          - YY\n`);
    setSegment(doc, "entity", "Audit", "number", ["YY", "MM"]);

    assert.equal(doc.get(["entities", 0, "attributes", 0, "segment"]), undefined);
    assert.deepEqual(
        doc.get(["entities", 0, "attributes", 0, "segmentation"]),
        [{ segment: "YY" }, { segment: "MM" }],
    );
});

test("setSegment с пустым списком удаляет оба ключа", () => {
    const doc = new YamlDocument(
        `${BASE}        segmentation:\n          - segment: YY\n`,
    );
    setSegment(doc, "entity", "Audit", "number", []);

    assert.equal(doc.get(["entities", 0, "attributes", 0, "segment"]), undefined);
    assert.equal(doc.get(["entities", 0, "attributes", 0, "segmentation"]), undefined);
});

test("setSegment работает для атрибута связи", () => {
    const doc = new YamlDocument(`id: test.example.com
type: domain
linkages:
  - id: AuditDocs
    type: n_n
    side1: Audit
    side2: Doc
    attributes:
      - id: number
        dataType: Identifier
entities:
  - id: Audit
    attributes: []
  - id: Doc
    attributes: []
`);
    setSegment(doc, "linkage", "AuditDocs", "number", ["prefix", "DD"]);

    assert.deepEqual(
        doc.get(["linkages", 0, "attributes", 0, "segmentation"]),
        [{ segment: "prefix" }, { segment: "DD" }],
    );
    assert.equal(doc.get(["linkages", 0, "attributes", 0, "segment"]), undefined);
});
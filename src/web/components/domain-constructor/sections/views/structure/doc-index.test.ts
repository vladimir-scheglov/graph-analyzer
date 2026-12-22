import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../../yaml/document";
import { signature, bumpDocRevision } from "./doc-index";
import { resolveView } from "./structure-model";
import { addCard } from "../views-handlers";
import { createCommitPipeline } from "../../../perf/fast-commit";
import { parseDomainSchema } from "../../../yaml/parser";

const YAML = `id: test.example.com
type: domain
views:
  - id: viewAudit
    type: entity
    entity: Audit
    widgets: []
    views: []
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
`;

test("bumpDocRevision меняет сигнатуру даже при пустой section-карте", () => {
    const doc = new YamlDocument(YAML);
    const s1 = signature(doc, ["views", "entities"], { views: [0] });
    bumpDocRevision(doc);
    const s2 = signature(doc, ["views", "entities"], { views: [0] });
    assert.notEqual(s1, s2);
});

test("resolveView инвалидируется после addCard через fast-commit pipeline", () => {
    const doc = new YamlDocument(YAML);
    let schema = parseDomainSchema(doc).schema;
    const pipe = createCommitPipeline({ serialize: (d) => d.toString(), onYaml: () => {}, delay: 160 });
    const rv1 = resolveView(doc, "viewAudit", "test.example.com", {});
    assert.equal(rv1.cards.size, 0);
    const r = pipe.apply(doc, schema, (d) => { addCard(d, "viewAudit", "panel"); });
    schema = r.schema;
    const rv2 = resolveView(doc, "viewAudit", "test.example.com", {});
    assert.equal(rv2.cards.size, 1);
    assert.notEqual(rv1, rv2);
});
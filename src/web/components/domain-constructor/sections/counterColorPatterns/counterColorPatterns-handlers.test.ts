import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import {
  addPattern, deletePattern, duplicatePattern, findPatternUsages,
  patternKey, renamePattern, updatePatternField, validatePatternId,
} from "./counterColorPatterns-handlers";
import { thresholdFormat, timeToMinutes, validatePattern } from "./counterColorPatterns-model";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
counterColorPatterns:
  - id: slaPercent
    red: 80%
    yellow: 50%
views:
  - id: assetCard
    type: entity
    entity: Asset
    widgets:
      - id: wCounter
        type: attribute
        attribute: timer
        counterColorPattern: slaPercent
  - id: assetList
    type: list
    source:
      entity: Asset
    table:
      columns:
        - id: colTimer
          attribute: timer
          counterColorPattern: slaPercent
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema };
}

test("парсер читает ключ counterColorPatterns (мн. ч.)", () => {
  const { schema } = setup();
  assert.equal(schema.counterColorPatterns.length, 1);
  assert.equal(schema.counterColorPatterns[0].red, "80%");
});

test("legacy-ключ counterColorPattern (ед. ч.) тоже читается", () => {
  const doc = new YamlDocument(`id: t.example.com
type: domain
version: 1.0.0
name: T
counterColorPattern:
  - id: old
    red: 1w
    yellow: 2d
`);
  const schema = parseDomainSchema(doc).schema;
  assert.equal(schema.counterColorPatterns.length, 1);
  assert.equal(patternKey(doc), "counterColorPattern");
  // новая запись идёт в существующий legacy-ключ
  addPattern(doc, { id: "next" });
  assert.equal((doc.get(["counterColorPattern"]) as any[]).length, 2);
});

test("renamePattern обновляет ссылки в виджетах и колонках", () => {
  const { doc } = setup();
  const n = renamePattern(doc, "slaPercent", "slaV2");
  assert.equal(n, 2);
  assert.equal(doc.get(["views", 0, "widgets", 0, "counterColorPattern"]), "slaV2");
  assert.equal(doc.get(["views", 1, "table", "columns", 0, "counterColorPattern"]), "slaV2");
  const usages = findPatternUsages(parseDomainSchema(doc).schema, "slaV2");
  assert.equal(usages.length, 2);
  assert.deepEqual(usages.map((u) => u.kind).sort(), ["column", "widget"]);
});

test("duplicatePattern и deletePattern", () => {
  const { doc } = setup();
  const nid = duplicatePattern(doc, "slaPercent");
  assert.equal(nid, "slaPercentCopy");
  assert.equal(doc.get(["counterColorPatterns", 1, "yellow"]), "50%");
  deletePattern(doc, nid);
  assert.equal((doc.get(["counterColorPatterns"]) as any[]).length, 1);
});

test("форматы порогов и время в минутах", () => {
  assert.equal(thresholdFormat("50%"), "percent");
  assert.equal(thresholdFormat("100%"), "percent");
  assert.equal(thresholdFormat("0%"), "invalid");
  assert.equal(thresholdFormat("1w2d3h4m"), "time");
  assert.equal(thresholdFormat("8h"), "time");
  assert.equal(thresholdFormat("abc"), "invalid");
  assert.equal(timeToMinutes("1w2d3h4m"), 7 * 24 * 60 + 2 * 24 * 60 + 3 * 60 + 4);
  assert.equal(timeToMinutes("1d"), 24 * 60);
});

test("валидация: yellow < red, один формат, ID", () => {
  const { schema } = setup();
  assert.deepEqual(validatePattern(schema, schema.counterColorPatterns[0], ["slaPercent"]), []);
  const bad = validatePattern(schema, { id: "slaPercent", path: [], red: "50%", yellow: "80%" }, ["slaPercent"]);
  assert.ok(bad.some((i) => i.severity === "error" && i.message.includes("меньше")));
  const mixed = validatePattern(schema, { id: "slaPercent", path: [], red: "1d", yellow: "50%" }, ["slaPercent"]);
  assert.ok(mixed.some((i) => i.message.includes("одном формате")));
  assert.equal(validatePatternId("slaPercent"), null);
  assert.ok(validatePatternId("a".repeat(31)));
});

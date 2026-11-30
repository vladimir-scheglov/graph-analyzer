import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { readRules, validateRule } from "./dataRules-model";

const BASE = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Asset
    name: Актив
    attributes:
      - id: name
        dataType: String
      - id: status
        dataType: String
linkages:
  - id: assetLink
    type: 1_n
    side1: Asset
    side2: Asset
`;

function rules(yamlExtra: string) {
  const doc = new YamlDocument(BASE + yamlExtra);
  const schema = parseDomainSchema(doc).schema;
  return { schema, list: readRules(schema) };
}

test("target: linkage — ошибка платформы (not supported yet)", () => {
  const { schema, list } = rules(`dataRules:
  - id: linkRule
    target: linkage
    linkage: assetLink
    condition: true
    rule:
      effect: hidden
      attributes:
        - attribute: name
`);
  const v = validateRule(schema, list[0]);
  const issue = v.issues.find((i) => i.message.includes("not supported yet"));
  assert.ok(issue, "должно быть замечание о неподдерживаемом target");
  assert.equal(issue!.severity, "error");
  assert.equal(issue!.tab, "main");
});

test("entityAttribute + allowed — ошибка", () => {
  const { schema, list } = rules(`dataRules:
  - id: nestedAllowed
    target: entityAttribute
    entity: Asset
    attribute: name
    condition: true
    rule:
      effect: allowed
      nested:
        type: table
        attributes:
          - attribute: name
`);
  const v = validateRule(schema, list[0]);
  assert.ok(v.issues.some((i) => i.severity === "error" && i.message.includes("entityAttribute + allowed")));
});

test("hidden + help и default + message запрещены", () => {
  const { schema, list } = rules(`dataRules:
  - id: hiddenHelp
    target: entity
    entity: Asset
    condition: true
    help: подсказка
    rule:
      effect: hidden
      attributes:
        - attribute: name
  - id: defaultMessage
    target: entity
    entity: Asset
    condition: true
    message: сообщение
    rule:
      effect: default
      attributes:
        - attribute: status
          value: NEW
`);
  const v0 = validateRule(schema, list[0]);
  assert.ok(v0.issues.some((i) => i.field === "help"));
  const v1 = validateRule(schema, list[1]);
  assert.ok(v1.issues.some((i) => i.field === "message"));
});

test("корректное entity-правило без замечаний об ошибках", () => {
  const { schema, list } = rules(`dataRules:
  - id: okRule
    target: entity
    entity: Asset
    condition: status = 'CLOSED'
    rule:
      effect: readonly
      attributes:
        - attribute: name
`);
  const v = validateRule(schema, list[0]);
  assert.equal(v.errors, 0);
});

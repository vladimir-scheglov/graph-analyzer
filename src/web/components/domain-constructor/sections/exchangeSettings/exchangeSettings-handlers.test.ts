import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import {
  enableEntityExchange, enableExchange, removeEntityExchange,
  setEntityExchangeEnable, updateAttributeFormat, updateEntityExchangeField,
} from "./exchangeSettings-handlers";
import { formatPreview, parseIdList, validateExchange } from "./exchangeSettings-model";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Asset
    name: Актив
    attributes:
      - id: name
        dataType: String
      - id: guid
        dataType: String
exchangeSettings:
  enable: true
  entities:
    Asset:
      label: Активы
      forExport: name
      ignoreAttributes: guid
      exportSystemAttributes: id,createdAt
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema };
}

test("exportSystemAttributes: строка читается, массив нормализуется", () => {
  const { schema } = setup();
  assert.equal(schema.exchangeSettings?.entities?.Asset.exportSystemAttributes, "id,createdAt");
  const doc = new YamlDocument(`id: t.example.com
type: domain
version: 1.0.0
name: T
exchangeSettings:
  entities:
    Asset:
      exportSystemAttributes:
        - id
        - createdAt
`);
  const s2 = parseDomainSchema(doc).schema;
  assert.equal(s2.exchangeSettings?.entities?.Asset.exportSystemAttributes, "id,createdAt");
});

test("updateEntityExchangeField пишет списки строкой через запятую", () => {
  const { doc } = setup();
  updateEntityExchangeField(doc, "Asset", "exportSystemAttributes", ["id", "label"]);
  assert.equal(doc.get(["exchangeSettings", "entities", "Asset", "exportSystemAttributes"]), "id,label");
  updateEntityExchangeField(doc, "Asset", "upsertWith", " name , guid ");
  assert.equal(doc.get(["exchangeSettings", "entities", "Asset", "upsertWith"]), "name,guid");
  updateEntityExchangeField(doc, "Asset", "exportSystemAttributes", "all");
  assert.equal(doc.get(["exchangeSettings", "entities", "Asset", "exportSystemAttributes"]), "all");
  updateEntityExchangeField(doc, "Asset", "upsertWith", "");
  assert.equal(doc.get(["exchangeSettings", "entities", "Asset", "upsertWith"]), undefined);
});

test("enableEntityExchange не затирает существующие настройки", () => {
  const { doc } = setup();
  enableEntityExchange(doc, "Asset");
  assert.equal(doc.get(["exchangeSettings", "entities", "Asset", "label"]), "Активы");
  enableEntityExchange(doc, "New");
  assert.deepEqual(doc.get(["exchangeSettings", "entities", "New"]), {});
  setEntityExchangeEnable(doc, "Asset", false);
  assert.equal(doc.get(["exchangeSettings", "entities", "Asset", "enable"]), false);
  setEntityExchangeEnable(doc, "Asset", true);
  assert.equal(doc.get(["exchangeSettings", "entities", "Asset", "enable"]), undefined);
  removeEntityExchange(doc, "New");
  assert.equal(doc.get(["exchangeSettings", "entities", "New"]), undefined);
});

test("attributeFormats: пустое значение удаляет ключ и пустой блок", () => {
  const { doc } = setup();
  updateAttributeFormat(doc, "Date", "DD.MM.YYYY");
  assert.equal(doc.get(["exchangeSettings", "attributeFormats", "Date"]), "DD.MM.YYYY");
  updateAttributeFormat(doc, "Date", "");
  assert.equal(doc.get(["exchangeSettings", "attributeFormats"]), undefined);
});

test("валидация: неизвестные атрибуты и системные", () => {
  const { doc, schema } = setup();
  assert.deepEqual(validateExchange(schema), []);
  updateEntityExchangeField(doc, "Asset", "forExport", "ghost");
  updateEntityExchangeField(doc, "Asset", "exportSystemAttributes", "id,notSystem");
  const issues = validateExchange(parseDomainSchema(doc).schema);
  assert.ok(issues.some((i) => i.message.includes("forExport")));
  assert.ok(issues.some((i) => i.message.includes("notSystem")));
});

test("formatPreview и parseIdList", () => {
  const d = new Date(2026, 10, 29, 14, 5, 9);
  assert.equal(formatPreview("DD.MM.YYYY", d), "29.11.2026");
  assert.equal(formatPreview("YYYY-MM-DDTHH:mm:ss", d), "2026-11-29T14:05:09");
  assert.deepEqual(parseIdList("a, b ,c"), ["a", "b", "c"]);
  assert.deepEqual(parseIdList("all"), []);
  assert.deepEqual(parseIdList(undefined), []);
});

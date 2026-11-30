import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "./document";

const BROKEN = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Asset
    attributes:
      - id: name
        dataType: String
    broken: [unclosed
`;

test("toString на документе с ошибками возвращает исходный текст и не бросает", () => {
  const doc = new YamlDocument(BROKEN);
  assert.ok(doc.errors.length > 0, "ошибки парсинга должны быть обнаружены");
  assert.equal(doc.toString(), BROKEN);
  assert.equal(doc.isDirty(), false);
});

test("toString на валидном документе работает как раньше", () => {
  const ok = `id: test.example.com
type: domain
version: 1.0.0
name: Test
`;
  const doc = new YamlDocument(ok);
  assert.equal(doc.errors.length, 0);
  assert.ok(doc.toString().includes("test.example.com"));
});

test("правки после исправления ошибок снова сериализуются", () => {
  const doc = new YamlDocument(BROKEN);
  assert.equal(doc.toString(), BROKEN);
  const fixed = new YamlDocument(BROKEN.replace("    broken: [unclosed\n", ""));
  assert.equal(fixed.errors.length, 0);
  fixed.set(["entities", 0, "name"], "Актив");
  assert.ok(fixed.toString().includes("name: Актив"));
});

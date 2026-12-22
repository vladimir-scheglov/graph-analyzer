import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { resolveCardTargets } from "./CardPreviewDrawer";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Audit
    name: Аудит
    attributes:
      - id: name
        dataType: String
actions:
  - id: openAuditPanel
    type: open_panel
    name: Открыть аудит
    entity: Audit
    panel: panels_audit
  - id: editAudit
    type: open_modal
    name: Изменить аудит
    entity: Audit
    modal: forms_audit
    operation: edit
  - id: removeAudit
    type: remove
    name: Удалить аудит
    entity: Audit
views:
  - id: auditView
    type: entity
    entity: Audit
    widgets: []
    views:
      - id: panels_audit
        type: panel
        label: Аудит
      - id: forms_audit
        type: modal
        label: Форма аудита
  - id: lists_audit
    type: list
    source:
      type: operational
      entity: Audit
    table:
      columns:
        - id: name
          attribute: name
      actions:
        - type: row_click
          action: openAuditPanel
`;

function setup() {
  return parseDomainSchema(new YamlDocument(YAML)).schema;
}

test("резолв карточки из экшена таблицы (panel)", () => {
  const schema = setup();
  const targets = resolveCardTargets(schema, "Audit", ["openAuditPanel"]);
  assert.equal(targets.length, 1);
  assert.equal(targets[0].viewId, "auditView");
  assert.equal(targets[0].cardId, "panels_audit");
  assert.equal(targets[0].kind, "panel");
});

test("несколько экшенов → несколько карточек; remove без карточки исключается", () => {
  const schema = setup();
  const targets = resolveCardTargets(schema, "Audit", ["openAuditPanel", "editAudit", "removeAudit"]);
  assert.equal(targets.length, 2);
  assert.deepEqual(targets.map((t) => t.kind).sort(), ["modal", "panel"]);
});

test("чужая сущность не резолвится", () => {
  const schema = setup();
  assert.equal(resolveCardTargets(schema, "Other", ["openAuditPanel"]).length, 0);
});
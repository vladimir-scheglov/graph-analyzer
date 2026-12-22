import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { applyTreeView, defaultDraft, planTreeView } from "./tree-view-generator";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Audit
    name: Аудит
    attributes:
      - id: name
        name: Наименование
        dataType: String
  - id: Issue
    name: Замечание
    attributes:
      - id: name
        name: Наименование
        dataType: String
      - id: status
        name: Статус
        dataType: String
linkages:
  - id: Audits_Issues
    name: Замечания
    type: one_to_many
    side1: Audit
    side2: Issue
trees:
  - id: auditTree
    name: Аудиты
    type: ordinary
    hierarchy:
      entity: Audit
      children:
        - linkage: Audits_Issues
          entity: Issue
          side: 2
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema, modelIndex: {} as any, tree: schema.trees[0] };
}

test("applyTreeView без leafKit не создаёт комплект UI листа", () => {
  const { doc, schema, modelIndex, tree } = setup();
  const draft = defaultDraft(schema, modelIndex, tree);
  const plan = planTreeView(schema, modelIndex, tree, draft);
  const res = applyTreeView(doc, tree.id, plan);
  assert.equal(res.leafKitActions, 0);
  const after = parseDomainSchema(doc).schema;
  assert.ok(!(after.views as any[]).some((v) => v.type === "entity" && v.entity === "Issue"));
});

test("applyTreeView с leafKit генерирует комплект UI листовой сущности", () => {
  const { doc, schema, modelIndex, tree } = setup();
  const draft = defaultDraft(schema, modelIndex, tree);
  draft.generateLeafKit = true;
  const plan = planTreeView(schema, modelIndex, tree, draft);
  const res = applyTreeView(doc, tree.id, plan, { schema, modelIndex, leafFqid: plan.leafFqid });
  assert.ok(res.leafKitActions > 0, "созданы действия комплекта UI листа");
  const after = parseDomainSchema(doc).schema;
  const ev = (after.views as any[]).find((v) => v.type === "entity" && v.entity === "Issue");
  assert.ok(ev, "форма листовой сущности создана");
  assert.ok(ev.widgets.some((w: any) => w.type === "linkage"), "виджет связи листа");
  assert.ok(ev.views.some((c: any) => c.type === "panel"), "карточка panel листа");
});
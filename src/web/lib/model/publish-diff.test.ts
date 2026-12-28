import { test } from "node:test";
import assert from "node:assert/strict";
import { computePublishDiff } from "./publish-diff";

const rqlRule = `dataRules:
  - id: r1
    entity: Audit
    effect: allowed
    expression: !rql |
      @doc.status == 'planned'
`;

test("diff не ломается на !rql-тегах и видит добавленный атрибут", () => {
    const oldY = `id: d.rvision.ru
type: domain
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
${rqlRule}`;
    const newY = `id: d.rvision.ru
type: domain
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
      - id: status
        dataType: Workflow
${rqlRule}`;
    const diff = computePublishDiff(oldY, newY);
    assert.equal(diff.changedEntities.length, 1);
    assert.ok(diff.changedEntities[0].attributes.some((a) => a.id === "status" && a.kind === "added"));
});

test("добавление виджета в группу представления видно в структурном diff", () => {
    const oldY = `id: d.rvision.ru
type: domain
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
views:
  - id: AuditForm
    type: entity
    entity: Audit
    groups:
      - id: block1
        type: block
        components:
          - widget: wName
    widgets:
      - id: wName
        type: attribute
        attribute: name
`;
    const newY = oldY.replace(
        "          - widget: wName\n",
        "          - widget: wName\n          - widget: wStatus\n",
    ).replace(
        "        attribute: name\n",
        "        attribute: name\n      - id: wStatus\n        type: attribute\n        attribute: status\n",
    );
    const diff = computePublishDiff(oldY, newY);
    assert.equal(diff.changedEntities.length, 0, "сущности не менялись");
    const views = diff.changedSections.find((s) => s.section === "views");
    assert.ok(views, "секция views помечена изменённой");
    assert.ok(views!.changed.includes("AuditForm"), "изменённое представление найдено");
});

test("идентичные схемы — структурно совпадает", () => {
    const y = `id: d.rvision.ru
type: domain
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
${rqlRule}`;
    const diff = computePublishDiff(y, y);
    assert.equal(diff.addedEntities.length, 0);
    assert.equal(diff.removedEntities.length, 0);
    assert.equal(diff.changedEntities.length, 0);
    assert.equal(diff.changedSections.length, 0);
});

test("inline !rql не ломает diff (fallback-нормализация)", () => {
    const oldY = `id: d.rvision.ru
type: domain
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
dataRules:
  - id: r1
    entity: Audit
    expression: !rql @doc.status == 'planned'
`;
    const newY = oldY.replace("      - id: name\n        dataType: String\n", "      - id: name\n        dataType: String\n      - id: status\n        dataType: Workflow\n");
    const diff = computePublishDiff(oldY, newY);
    assert.ok(diff.changedEntities.some((e) => e.attributes.some((a) => a.id === "status" && a.kind === "added")));
});

test("добавление связи видно в структурном diff", () => {
    const oldY = `id: d.rvision.ru
type: domain
entities:
  - id: Audit
    attributes: []
`;
    const newY = oldY + `linkages:
  - id: Audit_Doc
    side1: Audit
    side2: Doc
    type: n_n
`;
    const diff = computePublishDiff(oldY, newY);
    const link = diff.changedSections.find((s) => s.section === "linkages");
    assert.ok(link);
    assert.ok(link!.added.includes("Audit_Doc"));
});

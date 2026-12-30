import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLineContexts } from "./line-context";

const YAML = `id: test.example.com
type: domain
entities:
  - id: Doc
    name: Документ
    attributes:
      - id: title
        dataType: String
    searching:
      - attribute: title
views:
  - id: vDoc
    type: entity
    entity: Doc
    widgets:
      - id: wLink
        type: linkage_list
        rules:
          includes:
            only:
              - L1
`;

test("containerPath: цепочка контейнеров для completion (P16)", () => {
    const lc = buildLineContexts(YAML);
    // строка `- id: title` (6) — внутри entities.attributes
    const attrLine = YAML.split("\n").findIndex((l) => l.includes("- id: title")) + 1;
    assert.deepEqual(lc.get(attrLine)!.containerPath, ["entities", "attributes"]);
    // строка `- attribute: title` (10) — внутри entities.searching
    const searchLine = YAML.split("\n").findIndex((l) => l.includes("- attribute: title")) + 1;
    assert.deepEqual(lc.get(searchLine)!.containerPath, ["entities", "searching"]);
    // строка `- L1` — views.widgets.rules.includes.only
    const onlyLine = YAML.split("\n").findIndex((l) => l.trim() === "- L1") + 1;
    assert.deepEqual(lc.get(onlyLine)!.containerPath, ["views", "widgets", "rules", "includes", "only"]);
});

test("breadcrumbs не изменились: контейнеры скрыты, entity виден", () => {
    const lc = buildLineContexts(YAML);
    const attrLine = YAML.split("\n").findIndex((l) => l.includes("- id: title")) + 1;
    const ctx = lc.get(attrLine)!;
    assert.equal(ctx.section, "entities");
    assert.equal(ctx.entityId, "Doc");
    assert.ok(ctx.breadcrumbs.some((b) => b.type === "entity" && b.id === "Doc"));
    assert.ok(!ctx.breadcrumbs.some((b) => b.id === "attributes"), "контейнеры не в крошках");
});
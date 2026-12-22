import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGeneratedPreviewDoc } from "./generated-preview-doc";

const blocks: any[] = [
    { blockId: "view:viewAudit", section: "views", parentViewId: null, payload: { id: "viewAudit", type: "entity", entity: "Audit", widgets: [], views: [] } },
    { blockId: "widget:viewAudit/editors_name", section: "views", parentViewId: "viewAudit", payload: { id: "editors_name", type: "attribute", attribute: "name" } },
    { blockId: "group:viewAudit/blocks_form", section: "views", parentViewId: "viewAudit", payload: { id: "blocks_form", type: "form", components: [{ widget: "editors_name" }] } },
    { blockId: "view:panels_audit", section: "views", parentViewId: "viewAudit", payload: { id: "panels_audit", type: "panel", label: "Аудит" } },
    { blockId: "action:actions_audit_create", section: "actions", parentViewId: null, payload: { id: "actions_audit_create", type: "open_modal", name: "Создать", entity: "Audit" } },
    { blockId: "view:lists_audit", section: "views", parentViewId: null, payload: { id: "lists_audit", type: "list", source: { type: "operational", entity: "Audit" }, table: { columns: [] } } },
    { blockId: "column:lists_audit/name", section: "columns", parentViewId: "lists_audit", payload: { id: "name", attribute: "name" } },
];

const currentRaw = {
    id: "test.example.com", type: "domain",
    entities: [{ id: "Audit", name: "Аудит", attributes: [{ id: "name", name: "Наименование", dataType: "String" }] }],
};

test("сборка временной схемы: entity-view с виджетами/группами/карточками", () => {
    const built = buildGeneratedPreviewDoc(blocks as any, currentRaw, "test.example.com");
    assert.ok(built);
    const ev = built!.schema.views.find((v: any) => v.id === "viewAudit");
    assert.ok(ev);
    assert.ok(ev.widgets.some((w: any) => w.id === "editors_name"));
    assert.ok(ev.groups.some((g: any) => g.id === "blocks_form"));
    assert.ok(ev.views.some((c: any) => c.id === "panels_audit"));
});

test("сборка: действия и список с колонками", () => {
    const built = buildGeneratedPreviewDoc(blocks as any, currentRaw, "test.example.com");
    assert.ok(built!.schema.actions.some((a: any) => a.id === "actions_audit_create"));
    const lv = built!.schema.views.find((v: any) => v.id === "lists_audit");
    assert.ok(lv.table.columns.some((c: any) => c.id === "name"));
});

test("сущности из currentRaw сохраняются для резолва атрибутов", () => {
    const built = buildGeneratedPreviewDoc(blocks as any, currentRaw, "test.example.com");
    assert.ok(built!.schema.entities.some((e: any) => e.id === "Audit"));
});

test("пустые блоки → null", () => {
    assert.equal(buildGeneratedPreviewDoc([], currentRaw, "test.example.com"), null);
});
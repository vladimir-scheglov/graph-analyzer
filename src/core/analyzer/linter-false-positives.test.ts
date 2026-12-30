import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModelIndex, type RawDomainEntry } from "./model-builder";

const D = "test.example.com";

function domain(rawData: Record<string, any>, id = D): RawDomainEntry {
    return { id, name: "Test", version: "1", author: "", tags: [], rawData: { id, type: "domain", ...rawData } };
}

const issuesOf = (rawData: Record<string, any>) =>
    buildModelIndex([domain(rawData)]).lint.lintReport.issues;
const ruleIds = (rawData: Record<string, any>) => issuesOf(rawData).map((i) => i.ruleId);

test("№21: required допустим для Identifier/Counter/Calculation (zod)", () => {
    const ids = ruleIds({
        entities: [{
            id: "E",
            attributes: [
                { id: "num", dataType: "Identifier", constraints: [{ kind: "required" }] },
                { id: "cnt", dataType: "Counter", constraints: [{ kind: "required" }] },
                { id: "calc", dataType: "Calculation", calculation: { id: "c", schemaId: "s" }, constraints: [{ kind: "required" }] },
            ],
        }],
    });
    assert.ok(!ids.includes("validation/constraint-kind-mismatch"), `ложные error: ${ids.filter((x) => x.includes("constraint")).join(", ")}`);
});

test("№21: Array допускает length; Decimal/Float не допускают unique (zod)", () => {
    const ok = ruleIds({
        entities: [{
            id: "E",
            attributes: [
                { id: "arr", dataType: "Array", item: { dataType: "String" }, constraints: [{ kind: "length", max: 5 }] },
                { id: "dec", dataType: "Decimal", constraints: [{ kind: "range", min: 0, max: 10 }] },
            ],
        }],
    });
    assert.ok(!ok.includes("validation/constraint-kind-mismatch"));

    const bad = ruleIds({
        entities: [{
            id: "E",
            attributes: [{ id: "dec", dataType: "Decimal", constraints: [{ kind: "unique" }] }],
        }],
    });
    assert.ok(bad.includes("validation/constraint-kind-mismatch"), "unique у Decimal невалиден по zod");
});

test("№22: Workflow с 1 статусом и без transitions валиден; 0 статусов — error", () => {
    const ok = ruleIds({
        entities: [{ id: "E", attributes: [] }],
        dataTypes: [{
            id: "Flow", dataType: "Workflow", initial: "NEW",
            statuses: [{ id: "NEW" }],
        }],
    });
    assert.ok(!ok.includes("validation/workflow-min-statuses"), "1 статус допустим (nonempty)");
    assert.ok(!ok.includes("required/workflow-transitions"), "transitions optional");

    const empty = ruleIds({
        entities: [{ id: "E", attributes: [] }],
        dataTypes: [{ id: "Flow", dataType: "Workflow", initial: "NEW", statuses: [] }],
    });
    assert.ok(empty.includes("validation/workflow-min-statuses"), "пустой statuses — error");
});

test("№23: open_page без operation валиден; open_modal без operation — error", () => {
    const ok = ruleIds({
        entities: [{ id: "E", attributes: [] }],
        actions: [{ id: "aPage", type: "open_page", entity: "E", view: "pE" }],
    });
    assert.ok(!ok.includes("required/action-operation"), "operation у open_page optional");

    const bad = ruleIds({
        entities: [{ id: "E", attributes: [] }],
        actions: [{ id: "aModal", type: "open_modal", entity: "E", modal: "mE" }],
    });
    assert.ok(bad.includes("required/action-operation"), "open_modal требует operation");
});

test("№24: цикл наследования длины 2 (A ↔ B) детектируется", () => {
    const issues = issuesOf({
        entities: [
            { id: "A", inherits: "B", attributes: [] },
            { id: "B", inherits: "A", attributes: [] },
        ],
    });
    const circular = issues.filter((i) => i.ruleId === "structure/circular-inheritance");
    assert.equal(circular.length, 2, "оба узла цикла помечены");
});

test("№26: counter time — секунды невалидны, минуты валидны (zod [wdhm])", () => {
    const bad = ruleIds({
        entities: [{ id: "E", attributes: [] }],
        counterColorPatterns: [{ id: "P", red: "30s", yellow: "1m" }],
    });
    assert.ok(bad.includes("counterColorPattern/red-format"), "30s невалидно");

    const ok = ruleIds({
        entities: [{ id: "E", attributes: [] }],
        counterColorPatterns: [{ id: "P", red: "30m", yellow: "1h" }],
    });
    assert.ok(!ok.includes("counterColorPattern/red-format"));
    assert.ok(!ok.includes("counterColorPattern/yellow-format"));
});

test("№30: одинаковый entityId в разных доменах — не предупреждение", () => {
    const index = buildModelIndex([
        domain({ entities: [{ id: "Document", attributes: [] }] }, "a.example.com"),
        domain({ entities: [{ id: "Document", attributes: [] }] }, "b.example.com"),
    ]);
    const ids = index.lint.lintReport.issues.map((i) => i.ruleId);
    assert.ok(!ids.includes("structure/duplicate-entity-id"), "кросс-доменные имена легальны");
});

test("№25: Url и KeyValue — базовые типы; control link допустим для Url", () => {
    const index = buildModelIndex([domain({
        entities: [{
            id: "E",
            attributes: [
                { id: "site", dataType: "Url" },
                { id: "kv", dataType: "KeyValue" },
            ],
        }],
        views: [{
            id: "vE", type: "entity", entity: "E",
            widgets: [{ id: "wSite", type: "attribute", attribute: "site", control: { type: "link" } }],
        }],
    })]);
    const attrs = (index.entitiesByFqid[`${D}/e`] as any).attributes as any[];
    assert.equal(attrs.find((a) => a.id === "site").dataTypeKind, "base");
    assert.equal(attrs.find((a) => a.id === "kv").dataTypeKind, "base");
    const ids = index.lint.lintReport.issues.map((i) => i.ruleId);
    assert.ok(!ids.includes("view/widget-control-type-mismatch"), "link допустим для Url");
});
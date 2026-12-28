import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModelIndex, type RawDomainEntry } from "./model-builder";

const D = "audit.sgrc.rvision.ru";

function domain(rawData: Record<string, any>): RawDomainEntry {
    return { id: D, name: "Audit", version: "1", author: "", tags: [], rawData: { id: D, type: "domain", ...rawData } };
}

const ruleIds = (rawData: Record<string, any>) =>
    buildModelIndex([domain(rawData)]).lint.lintReport.issues.map((i) => i.ruleId);

const entities = [
    { id: "SummaryAudit", name: "Аудит" },
    { id: "Document", name: "Документ" },
];

test("виджет: несимметричная ненаправленная n_n + side — подсказки нет (side — отображаемая сторона)", () => {
    const ids = ruleIds({
        entities,
        linkages: [{
            id: "SumAudits_Documents", side1: "SummaryAudit", side2: "Document",
            type: "n_n", undirected: true,
            nameFrom: { side1: "Содержит документы", side2: "Относится к аудиту" },
        }],
        views: [{
            id: "forms_sumaudit", type: "entity", entity: "SummaryAudit",
            widgets: [{ id: "link_SumAudits_Documents", type: "linkage", linkage: "SumAudits_Documents", side: 2 }],
        }],
    });
    assert.ok(!ids.includes("view/widget-linkage-side-on-undirected"), "side допустим для ненаправленной связи разных сущностей");
});

test("виджет: симметричная ненаправленная (self-link) + side — info «side не нужен»", () => {
    const ids = ruleIds({
        entities,
        linkages: [{
            id: "SelfUndir", side1: "SummaryAudit", side2: "SummaryAudit",
            type: "n_n", undirected: true,
            nameFrom: { side1: "Связан", side2: "Связан" },
        }],
        views: [{
            id: "forms_sumaudit", type: "entity", entity: "SummaryAudit",
            widgets: [{ id: "w_self", type: "linkage", linkage: "SelfUndir", side: 1 }],
        }],
    });
    assert.ok(ids.includes("view/widget-linkage-side-on-undirected"));
});

test("виджет: симметричная направленная без side — предупреждение «укажите side»", () => {
    const ids = ruleIds({
        entities,
        linkages: [{
            id: "SelfDir", side1: "SummaryAudit", side2: "SummaryAudit",
            type: "n_n", nameFrom: { side1: "Родитель", side2: "Потомок" },
        }],
        views: [{
            id: "forms_sumaudit", type: "entity", entity: "SummaryAudit",
            widgets: [{ id: "w_self", type: "linkage", linkage: "SelfDir" }],
        }],
    });
    assert.ok(ids.includes("view/widget-linkage-side-required"));
    assert.ok(!ids.includes("view/widget-linkage-side-on-undirected"));
});

test("транзитивная: симметричная направленная + side — обязателен, не «игнорируется»", () => {
    const ids = ruleIds({
        entities,
        linkages: [{
            id: "SelfDir", side1: "SummaryAudit", side2: "SummaryAudit",
            type: "n_n", nameFrom: { side1: "Родитель", side2: "Потомок" },
        }],
        transitiveLinkages: [{
            id: "t1", entity: "SummaryAudit",
            joins: [{ id: "j1", linkage: "SelfDir", side: 1 }],
        }],
    });
    assert.ok(!ids.includes("transitiveLinkage/side-on-symmetric"), "side нужен для симметричной направленной");
    assert.ok(!ids.includes("transitiveLinkage/side-required"));
});

test("транзитивная: симметричная ненаправленная + side — info «side не нужен»", () => {
    const ids = ruleIds({
        entities,
        linkages: [{
            id: "SelfUndir", side1: "SummaryAudit", side2: "SummaryAudit",
            type: "n_n", undirected: true,
            nameFrom: { side1: "Связан", side2: "Связан" },
        }],
        transitiveLinkages: [{
            id: "t1", entity: "SummaryAudit",
            joins: [{ id: "j1", linkage: "SelfUndir", side: 1 }],
        }],
    });
    assert.ok(ids.includes("transitiveLinkage/side-on-symmetric"));
});

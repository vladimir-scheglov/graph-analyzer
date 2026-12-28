import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModelIndex, type RawDomainEntry } from "./model-builder";

function domain(id: string, entities: any[]): RawDomainEntry {
    return { id, name: id, version: "1", author: "", tags: [], rawData: { id, type: "domain", entities } };
}

test("light-режим: быстрая структурная пересборка без lint", () => {
    const domains = [
        domain("a.example.com", [{ id: "Old", attributes: [{ id: "name", dataType: "String" }] }]),
        domain("b.example.com", [{ id: "Other", attributes: [{ id: "name", dataType: "String" }] }]),
    ];
    const idx = buildModelIndex(domains, { light: true });
    assert.equal(idx.lint.lintReport.stats.total, 0);
    assert.ok(idx.entitiesByFqid["a.example.com/old"]);
    assert.ok(idx.entitiesByFqid["b.example.com/other"]);
});

test("Identifier: sequence + template допустимы — ложного конфликта нет", () => {
    const d = domain("audit.sgrc.rvision.ru", [{
        id: "SummaryAudit",
        attributes: [{
            id: "identifier", name: "Идентификатор", dataType: "Identifier",
            sequence: "audit.sgrc.rvision.ru/summaryAuditSequenceId",
            template: "{@prefix}-{@inc}", defaultPrefix: "AP", readonly: true,
        }],
    }]);
    (d.rawData as any).sequences = [{ id: "summaryAuditSequenceId", startFrom: 1 }];
    const idx = buildModelIndex([d]);
    const ruleIds = idx.lint.lintReport.issues.map((i) => i.ruleId);
    assert.ok(!ruleIds.includes("identifier/template-and-sequence"), "template + sequence — валидная комбинация (zod)");
});

test("Identifier: sequence + segmentation — конфликт, segmentation мапится в segment", () => {
    const d = domain("audit.sgrc.rvision.ru", [{
        id: "SummaryAudit",
        attributes: [{
            id: "identifier", name: "Идентификатор", dataType: "Identifier",
            sequence: "summaryAuditSequenceId",
            segmentation: [{ segment: "YY" }, { segment: "MM" }],
        }],
    }]);
    (d.rawData as any).sequences = [{ id: "summaryAuditSequenceId", startFrom: 1 }];
    const idx = buildModelIndex([d]);
    const attr = idx.entitiesByFqid["audit.sgrc.rvision.ru/summaryaudit"].attributes![0];
    assert.deepEqual(attr.segment, ["YY", "MM"]);
    const ruleIds = idx.lint.lintReport.issues.map((i) => i.ruleId);
    assert.ok(ruleIds.includes("identifier/segment-and-sequence"), "sequence + segmentation взаимоисключающие");
});

test("light-режим: подмена открытого домена отражает удаления/добавления", () => {
    const domains = [
        domain("a.example.com", [{ id: "Old", attributes: [{ id: "name", dataType: "String" }] }]),
        domain("b.example.com", [{ id: "Other", attributes: [{ id: "name", dataType: "String" }] }]),
    ];
    // Пользователь удалил Old и добавил New в открытом домене A.
    domains[0] = domain("a.example.com", [{ id: "New", attributes: [{ id: "name", dataType: "String" }] }]);
    const idx = buildModelIndex(domains, { light: true });
    assert.equal(idx.entitiesByFqid["a.example.com/old"], undefined);
    assert.ok(idx.entitiesByFqid["a.example.com/new"]);
    // Чужой домен не затронут.
    assert.ok(idx.entitiesByFqid["b.example.com/other"]);
});
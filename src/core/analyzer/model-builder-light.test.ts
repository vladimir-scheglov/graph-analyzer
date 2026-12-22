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
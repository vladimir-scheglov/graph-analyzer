import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDomainTree, flattenDomainTree, domainNamespace } from "./domain-tree";
import type { EnrichedDomain } from "./types";

const dom = (domainId: string): EnrichedDomain =>
    ({ domainId, node: { id: domainId } } as any);

const domains = [
    dom("716p.risk.sgrc.rvision.ru"),
    dom("audit.sgrc.rvision.ru"),
    dom("document.sgrc.rvision.ru"),
    dom("projects.rvision.ru"),
];

test("домен — лист в каталоге префикса; каталог audit — отдельный узел того же уровня", () => {
    const tree = buildDomainTree([
        dom("audit.sgrc.rvision.ru"),
        dom("settings.audit.sgrc.rvision.ru"),
        dom("document.sgrc.rvision.ru"),
    ]);
    // цепочка ru/rvision/sgrc схлопнута в один каталог
    assert.equal(tree.length, 1);
    assert.equal(tree[0].label, "sgrc.rvision.ru");
    // домены audit и document — листья внутри каталога sgrc
    assert.deepEqual(tree[0].domains.map((d) => d.domainId).sort(), [
        "audit.sgrc.rvision.ru",
        "document.sgrc.rvision.ru",
    ]);
    // каталог audit — отдельный дочерний узел, settings — внутри него
    assert.equal(tree[0].children.length, 1);
    const audit = tree[0].children[0];
    assert.equal(audit.label, "audit");
    assert.deepEqual(audit.domains.map((d) => d.domainId), ["settings.audit.sgrc.rvision.ru"]);
    assert.equal(audit.children.length, 0);
});

test("схлопывание: цепочка каталогов с единственным ребёнком без доменов → один узел", () => {
    const tree = buildDomainTree(domains);
    assert.equal(tree[0].segment, "ru/rvision");
    assert.equal(tree[0].label, "rvision.ru");
    // projects — лист в rvision, sgrc — дочерний каталог
    assert.deepEqual(tree[0].domains.map((d) => d.domainId), ["projects.rvision.ru"]);
    const sgrc = tree[0].children.find((c) => c.label === "sgrc")!;
    assert.ok(sgrc);
    const risk = sgrc.children.find((c) => c.label === "risk")!;
    assert.deepEqual(risk.domains.map((d) => d.domainId), ["716p.risk.sgrc.rvision.ru"]);
});

test("без поддоменов домен не создаёт отдельную папку своего сегмента", () => {
    const tree = buildDomainTree([dom("audit.sgrc.rvision.ru"), dom("document.sgrc.rvision.ru")]);
    assert.equal(tree[0].label, "sgrc.rvision.ru");
    assert.equal(tree[0].children.length, 0, "нет каталога audit/document — только листья");
    assert.deepEqual(tree[0].domains.map((d) => d.domainId).sort(), [
        "audit.sgrc.rvision.ru",
        "document.sgrc.rvision.ru",
    ]);
});

test("обход дерева: дочерние каталоги выше доменов-листьев", () => {
    const flat = flattenDomainTree(buildDomainTree(domains));
    assert.deepEqual(flat.map((d) => d.domainId), [
        "716p.risk.sgrc.rvision.ru",
        "audit.sgrc.rvision.ru",
        "document.sgrc.rvision.ru",
        "projects.rvision.ru",
    ]);
});

test("неймспейс — общий суффикс без специфичного первого сегмента", () => {
    assert.equal(domainNamespace("audit.sgrc.rvision.ru"), "sgrc.rvision.ru");
    assert.equal(domainNamespace("716p.risk.sgrc.rvision.ru"), "risk.sgrc.rvision.ru");
    assert.equal(domainNamespace("projects.rvision.ru"), "rvision.ru");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModelIndex, computeHeavyLayers, type RawDomainEntry } from "./model-builder";

/** Синтетическая модель: N доменов × 20 сущностей × связи + dataRules с RQL. */
function makeDomains(n: number): RawDomainEntry[] {
    return Array.from({ length: n }, (_, di) => {
        const id = `d${di}.example.com`;
        const entities = Array.from({ length: 20 }, (_, ei) => ({
            id: `E${ei}`,
            name: `Сущность ${ei}`,
            ...(ei > 0 ? { inherits: "E0" } : {}),
            attributes: [
                { id: "title", dataType: "String" },
                { id: "count", dataType: "Integer" },
                { id: "ref", dataType: "Reference", entity: `E${(ei + 1) % 20}` },
                { id: "flag", dataType: "Bool" },
                { id: "created", dataType: "Timestamp" },
                { id: "num", dataType: "Identifier", sequence: "seq1" },
                { id: "body", dataType: "Text" },
                { id: "ratio", dataType: "Decimal" },
            ],
        }));
        const linkages = Array.from({ length: 10 }, (_, li) => ({
            id: `L${li}`,
            type: "n_n",
            side1: `E${li}`,
            side2: `E${li + 1}`,
        }));
        const dataRules = Array.from({ length: 5 }, (_, ri) => ({
            id: `dr${ri}`,
            target: "entity",
            entity: `E${ri}`,
            // у dr4 опечатка в поле — должно дать warning в обоих режимах
            condition: ri === 4 ? "@titl is not NULL" : "@title is not NULL",
            rule: { effect: "hidden", attributes: [{ attribute: "title" }] },
        }));
        return {
            id,
            name: id,
            version: "1",
            author: "",
            tags: [],
            rawData: {
                id,
                type: "domain",
                entities,
                linkages,
                dataRules,
                sequences: [{ id: "seq1", startFrom: 1 }],
            },
        };
    });
}

test("P5: lintOnly даёт те же issues, что полный buildModelIndex", () => {
    const domains = makeDomains(12);
    const t0 = performance.now();
    const full = buildModelIndex(domains);
    const tFull = performance.now() - t0;
    const t1 = performance.now();
    const lintOnly = buildModelIndex(domains, { lintOnly: true });
    const tLint = performance.now() - t1;

    assert.deepEqual(
        lintOnly.lint.lintReport.issues,
        full.lint.lintReport.issues,
        "issues идентичны полному прогону",
    );
    // RQL-опечатка ловится в обоих режимах (кэш контекста не ломает проверку)
    assert.ok(
        full.lint.lintReport.issues.some(
            (i) => i.domainId === "d4.example.com" && i.message.includes("titl"),
        ),
        "warning по опечатке @titl присутствует",
    );
    console.log(`  12 доменов: full ${tFull.toFixed(0)} мс, lintOnly ${tLint.toFixed(0)} мс`);
});

test("P9: linkedViaLinkages сохраняет семантику (связи своего домена)", () => {
    const index = buildModelIndex(makeDomains(3));
    const e1 = index.entitiesByFqid["d0.example.com/e1"];
    assert.ok(e1);
    // E1 — side2 связи L0 и side1 связи L1
    assert.deepEqual([...e1.linkedViaLinkages].sort(), ["L0", "L1"]);
    const e0 = index.entitiesByFqid["d0.example.com/e0"];
    assert.deepEqual(e0.linkedViaLinkages, ["L0"]);
    // inherits-бэк_refs
    assert.ok(e0.referencedByInheritance.includes("d0.example.com/e1"));
});

test("P1/P2: light + computeHeavyLayers эквивалентен полному buildModelIndex", () => {
    const domains = makeDomains(8);
    const full = buildModelIndex(domains);
    const light = buildModelIndex(domains, { light: true });
    assert.equal(light.lint.lintReport.issues.length, 0, "light без lint");
    const heavy = computeHeavyLayers(light, domains);
    assert.deepEqual(heavy.lint.lintReport.issues, full.lint.lintReport.issues, "lint идентичен");
    assert.deepEqual(heavy.lint.sonar, full.lint.sonar, "sonar идентичен");
    assert.deepEqual(heavy.martin, full.martin, "martin идентичен");
    assert.deepEqual(heavy.pii, full.pii, "pii идентичен");
    assert.deepEqual(heavy.orphans, full.orphans, "orphans идентичны");
    assert.deepEqual(heavy.entities, full.entities, "usage (usedInViews и т.п.) идентичен");
});

test("P6/P7: масштаб — 40 доменов, резолв связей и RQL без квадратичности", () => {
    const domains = makeDomains(40);
    const t0 = performance.now();
    const index = buildModelIndex(domains, { lintOnly: true });
    const ms = performance.now() - t0;
    assert.equal(index.entities.length, 800);
    assert.ok(index.lint.lintReport.issues.length > 0);
    console.log(`  40 доменов (800 сущностей, 400 связей, 200 правил): ${ms.toFixed(0)} мс`);
    assert.ok(ms < 20000, `слишком медленно: ${ms} мс`);
});
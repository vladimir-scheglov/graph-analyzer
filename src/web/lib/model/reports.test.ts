import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModelIndex, type RawDomainEntry } from "../../../core/analyzer/model-builder";
import { compareDomains } from "./domain-compare";
import { buildCleanupReport } from "./model-cleanup";
import { summarizeValidation } from "./validation";

const A = "a.test.rvision.ru";
const B = "b.test.rvision.ru";

function entry(id: string, rawData: any): RawDomainEntry {
    return { id, name: id, version: "1.0.0", author: "", tags: [], rawData: { id, type: "domain", ...rawData } };
}

function twoDomains(): RawDomainEntry[] {
    return [
        entry(A, {
            entities: [{ id: "Asset", attributes: [{ id: "name", dataType: "String" }] }],
            linkages: [{ id: "AssetParent", side1: "Asset", side2: "Asset", type: "n_1" }],
            dataTypes: [{ id: "Status", dataType: "Enum", values: ["new", "done"] }],
        }),
        entry(B, {
            entities: [{ id: "Asset", attributes: [{ id: "name", dataType: "String" }] }],
            dataTypes: [
                { id: "Status", dataType: "Enum", values: ["new", "done"] },
                { id: "Other", dataType: "Enum", values: ["x"] },
            ],
        }),
    ];
}

test("M21: compareDomains сравнивает прочие секции (связи, типы)", () => {
    const index = buildModelIndex(twoDomains());
    const r = compareDomains(index, A, B);
    const linkages = r.sections.find((s) => s.section === "linkages");
    assert.ok(linkages, "секция linkages присутствует");
    assert.deepEqual(linkages!.onlyInA, ["AssetParent"]);
    assert.deepEqual(linkages!.onlyInB, []);
    const types = r.sections.find((s) => s.section === "dataTypes");
    assert.ok(types);
    assert.deepEqual(types!.onlyInB, ["Other"]);
    assert.equal(types!.common, 1);
});

test("M22: cleanup issues несут структурированные targets (fqid/domainId)", () => {
    const index = buildModelIndex([
        entry(A, {
            entities: [
                { id: "Orphan", attributes: [{ id: "x", dataType: "String" }] },
            ],
        }),
    ]);
    const report = buildCleanupReport(index);
    const orphans = report.issues.find((i) => i.kind === "orphanEntities");
    assert.ok(orphans, "сводка сирот есть");
    assert.ok(orphans!.targets.length > 0);
    const t = orphans!.targets[0];
    assert.equal(t.fqid, `${A}/orphan`); // stats хранит fqid в нижнем регистре
    assert.equal(t.domainId, A);
    assert.equal(t.text, t.fqid);
});

test("M18: samples валидации не обрезаны до 30", () => {
    const entities = Array.from({ length: 35 }, (_, i) => ({
        id: `Orphan${i}`,
        attributes: [{ id: "x", dataType: "String" }],
    }));
    const index = buildModelIndex([entry(A, { entities })]);
    const summary = summarizeValidation(index.stats, index.orphans, index);
    const orphans = summary.issues.find((i) => i.title.includes("сироты"));
    assert.ok(orphans);
    assert.equal(orphans!.samples.length, 35);
    assert.equal(orphans!.count, 35);
});

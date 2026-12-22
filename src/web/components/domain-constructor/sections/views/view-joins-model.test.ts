import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSourceJoin } from "./view-joins-model";

const schema: any = {
    metadata: { id: "audit.example.com" },
    entities: [
        { id: "SumRequirementValues", name: "Значения требований" },
    ],
    linkages: [
        { id: "SumValues_Requirement", side1: "standard.example.com/Requirement", side2: "SumRequirementValues", type: "1_n" },
    ],
};
const modelIndex: any = {};

test("join.entity — своя сторона записи; цель колонки — противоположная сторона (1_n)", () => {
    const join: any = { id: "requirementLink", linkageRef: "SumValues_Requirement", entity: "SumRequirementValues" };
    const r = resolveSourceJoin(schema, modelIndex, "audit.example.com/SumRequirementValues", join);
    // entity = side2 (своя) → цель = side1 (Requirement), а не side2
    assert.equal(r.targetFqid, "standard.example.com/requirement");
    assert.equal(r.sideUsed, 2);
});

test("join.entity на стороне 1 → цель сторона 2", () => {
    const join: any = { id: "j", linkageRef: "SumValues_Requirement", entity: "standard.example.com/Requirement" };
    const r = resolveSourceJoin(schema, modelIndex, "standard.example.com/Requirement", join);
    assert.equal(r.targetFqid, "audit.example.com/sumrequirementvalues");
    assert.equal(r.sideUsed, 1);
});

test("явный side важнее: side=2 → цель side1", () => {
    const join: any = { id: "j", linkageRef: "SumValues_Requirement", side: 2 };
    const r = resolveSourceJoin(schema, modelIndex, "audit.example.com/SumRequirementValues", join);
    assert.equal(r.targetFqid, "standard.example.com/requirement");
});
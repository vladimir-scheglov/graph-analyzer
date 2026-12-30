import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModelIndex, type RawDomainEntry } from "../../../core/analyzer/model-builder";
import { buildSecurityAudit } from "./security-audit";

const D = "sec.test.rvision.ru";

function entry(rawData: any): RawDomainEntry {
    return { id: D, name: D, version: "1.0.0", author: "", tags: [], rawData: { id: D, type: "domain", ...rawData } };
}

test("M25: PII без view-правил → находка; с правилом view → нет", () => {
    const raw = {
        entities: [{ id: "Person", attributes: [{ id: "passportNumber", dataType: "String" }] }],
    };
    const exposed = buildSecurityAudit(buildModelIndex([entry(raw)]));
    const pii = exposed.findings.filter((f) => f.kind === "pii-no-view-rule");
    assert.ok(pii.length > 0, "PII-сущность без view-правил найдена");
    assert.equal(pii[0].fqid, `${D}/person`);

    const protectedIdx = buildModelIndex([entry({
        ...raw,
        accessRules: [{ target: "entity", entity: `${D}/Person`, view: [{ kind: "pass" }] }],
    })]);
    const guarded = buildSecurityAudit(protectedIdx);
    assert.equal(guarded.findings.filter((f) => f.kind === "pii-no-view-rule").length, 0);
});

test("M25: any_entity view покрывает все сущности", () => {
    const idx = buildModelIndex([entry({
        entities: [{ id: "Person", attributes: [{ id: "passportNumber", dataType: "String" }] }],
        accessRules: [{ target: "any_entity", view: [{ kind: "pass" }] }],
    })]);
    const r = buildSecurityAudit(idx);
    assert.equal(r.stats.piiExposed, 0);
});

test("M25: действие без launch-правил и неиспользуемое разрешение", () => {
    const idx = buildModelIndex([entry({
        entities: [{ id: "A", attributes: [{ id: "x", dataType: "String" }] }],
        actions: [{ id: "run", type: "script" }],
        permissions: [{ id: "admin" }, { id: "used" }],
        accessRules: [
            { target: "entity", entity: `${D}/A`, view: [{ kind: "permission", permission: "used" }] },
        ],
    })]);
    const r = buildSecurityAudit(idx);
    assert.ok(r.findings.some((f) => f.kind === "action-no-launch-rule" && f.fqid === `${D}/run`));
    const unused = r.findings.filter((f) => f.kind === "unused-permission");
    assert.deepEqual(unused.map((f) => f.fqid), [`${D}/admin`]);

    // any_action launch закрывает все действия
    const idx2 = buildModelIndex([entry({
        entities: [{ id: "A", attributes: [{ id: "x", dataType: "String" }] }],
        actions: [{ id: "run", type: "script" }],
        accessRules: [{ target: "any_action", launch: [{ kind: "pass" }] }],
    })]);
    assert.equal(buildSecurityAudit(idx2).stats.actionsUnrestricted, 0);
});

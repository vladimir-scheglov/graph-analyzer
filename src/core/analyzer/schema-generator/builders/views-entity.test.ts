import { test } from "node:test";
import assert from "node:assert/strict";
import { buildViewEntityGroups } from "./views-entity";

const E = "Audit";
const viewId = `view${E}`;

const linkageRole: any = {
    domainId: "test.example.com",
    linkageId: "Audits_Issues",
    side: 1,
    isSymmetric: false,
    isDirected: true,
    peerFqid: "test.example.com/Issue",
    peerEntityId: "Issue",
    peerInCurrentDomain: true,
    widgetKind: "linkage_list",
    label: "Замечания",
    widgetId: `link_${E.toLowerCase()}_audits_issues`,
    blockId: `blocks_editors_link_${E.toLowerCase()}_audits_issues`,
    tabId: `tabs_editors_link_${E.toLowerCase()}_audits_issues`,
};

function makeCtx(): any {
    return {
        domainId: "test.example.com",
        entityId: E,
        entity: { entityId: E, attributes: [{ id: "name", dataType: "String", readonly: false }] },
        existing: { viewGroupIds: new Map() },
        menuRoot: { id: "root", route: "/audit", type: "root_group" },
        linkages: [linkageRole],
        flags: { hasPage: false, isReadonly: false, hasListUi: true, isDictionary: false, hasPanelUi: true, hasTreeCandidates: false },
    };
}

const options = { skipExisting: false, includePage: false, excludeReadonlyFromCreate: false, parentViewId: viewId };

test("includeLinkageWidgets=false: группы связей не создаются", () => {
    const res = buildViewEntityGroups(makeCtx(), options, {
        attrWidgetIds: [`editors_${E.toLowerCase()}_name`],
        linkageTableIds: [],
        linkageListIds: [], // опция отключена → виджеты связей не сгенерированы
    });
    const linkageGroups = res.blocks.filter((b: any) => b.blockId.includes("link_"));
    assert.deepEqual(linkageGroups, [], "не должно быть групп/вкладок связей");
    assert.deepEqual(res.linkageBlockTabIds, []);
});

test("includeLinkageWidgets=true: группы связей создаются", () => {
    const res = buildViewEntityGroups(makeCtx(), options, {
        attrWidgetIds: [`editors_${E.toLowerCase()}_name`],
        linkageTableIds: [],
        linkageListIds: [linkageRole.widgetId],
    });
    const linkageGroups = res.blocks.filter((b: any) => b.blockId.includes("link_"));
    assert.ok(linkageGroups.length >= 2, "блок + вкладка связи");
    assert.equal(res.linkageBlockTabIds.length, 1);
});
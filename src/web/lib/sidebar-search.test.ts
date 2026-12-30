import { test } from "node:test";
import assert from "node:assert/strict";
import { searchSidebarModel } from "./sidebar-search";
import type { RFNode } from "./types";
import type { EntityRecord } from "../../shared/model-types";

function node(domainId: string, name = "", tags: string[] = []): RFNode {
    return {
        id: `n-${domainId}`,
        position: { x: 0, y: 0 },
        data: { domainId, name, tags, nodeType: "domain" },
    } as RFNode;
}

function entity(fqid: string, name = ""): EntityRecord {
    const [domainId, entityId] = fqid.split("/");
    return { fqid, domainId, entityId, name } as EntityRecord;
}

const NODES = [
    node("audit.sgrc.rvision.ru", "Аудит", ["grc", "core"]),
    node("risk.sgrc.rvision.ru", "Риски", ["grc"]),
    node("assets.corp.local", "Активы", ["itsm"]),
    { id: "m1", position: { x: 0, y: 0 }, data: { domainId: "ghost", nodeType: "missing" } } as RFNode,
];

const ENTITIES: Record<string, EntityRecord> = {
    "audit.sgrc.rvision.ru/finding": entity("audit.sgrc.rvision.ru/finding", "Находка"),
    "risk.sgrc.rvision.ru/risk": entity("risk.sgrc.rvision.ru/risk", "Риск"),
    "assets.corp.local/asset": entity("assets.corp.local/asset", "Актив"),
};

test("пустой запрос возвращает пустой результат", () => {
    const r = searchSidebarModel("   ", NODES, ENTITIES);
    assert.deepEqual(r, { domains: [], entities: [], tags: [] });
});

test("домены: поиск по id и имени, missing-узлы не попадают", () => {
    const r = searchSidebarModel("sgrc", NODES, ENTITIES);
    assert.deepEqual(r.domains.map((d) => d.domainId), [
        "audit.sgrc.rvision.ru",
        "risk.sgrc.rvision.ru",
    ]);
    const byName = searchSidebarModel("актив", NODES, ENTITIES);
    assert.deepEqual(byName.domains.map((d) => d.domainId), ["assets.corp.local"]);
});

test("ранжирование: совпадение с начала строки выше", () => {
    const nodes = [...NODES, node("zap.audit.local", "Дочерний аудит")];
    const r = searchSidebarModel("audit", nodes, ENTITIES);
    assert.deepEqual(r.domains.map((d) => d.domainId), [
        "audit.sgrc.rvision.ru",
        "zap.audit.local",
    ]);
});

test("сущности: поиск по entityId/имени/fqid, лимит 8", () => {
    const r = searchSidebarModel("risk", NODES, ENTITIES);
    assert.ok(r.entities.some((e) => e.fqid === "risk.sgrc.rvision.ru/risk"));
    const many: Record<string, EntityRecord> = {};
    for (let i = 0; i < 20; i++)
        many[`d/x${i}`] = entity(`d/x${i}`);
    const capped = searchSidebarModel("x", NODES, many);
    assert.equal(capped.entities.length, 8);
});

test("теги: подсчёт по доменам, сортировка по частоте", () => {
    const r = searchSidebarModel("grc", NODES, ENTITIES);
    // "grc" есть в id двух доменов и в тегах; тег grc встречается 2 раза
    const grc = r.tags.find((t) => t.tag === "grc");
    assert.ok(grc);
    assert.equal(grc!.count, 2);
});

test("без индекса сущностей — только домены и теги", () => {
    const r = searchSidebarModel("asset", NODES, null);
    assert.equal(r.entities.length, 0);
    assert.ok(r.domains.length > 0);
});

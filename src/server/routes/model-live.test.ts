import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { stringify } from "yaml";
import { buildModelIndex, type RawDomainEntry } from "../../core/analyzer/model-builder";
import { handleModelLive, setModelIndex } from "./model";

const OPEN = "sumaudits.example.com";
const FOREIGN = "document.example.com";

function rawDomains(): RawDomainEntry[] {
    return [
        {
            id: OPEN,
            name: OPEN,
            version: "1",
            author: "",
            tags: [],
            rawData: {
                id: OPEN,
                type: "domain",
                entities: [{ id: "SumAudit", attributes: [{ id: "name", dataType: "String" }] }],
                linkages: [
                    { id: "SumAudits_Documents", side1: "SumAudit", side2: `${FOREIGN}/document`, type: "n_n" },
                ],
            },
        },
        {
            id: FOREIGN,
            name: FOREIGN,
            version: "1",
            author: "",
            tags: [],
            rawData: {
                id: FOREIGN,
                type: "domain",
                entities: [{ id: "document", attributes: [{ id: "name", dataType: "String" }] }],
            },
        },
    ];
}

/** Вызывает handleModelLive с фейковыми req/res и возвращает распарсенный индекс. */
function callLive(domainId: string, yaml: string): Promise<any> {
    return new Promise((resolve, reject) => {
        const req = new EventEmitter() as any;
        req.destroy = () => {};
        const res = {
            writeHead() {},
            end(payload: string) {
                try {
                    resolve(JSON.parse(payload));
                } catch (e) {
                    reject(e);
                }
            },
        } as any;
        handleModelLive(req, res);
        req.emit("data", JSON.stringify({ domainId, yaml }));
        req.emit("end");
    });
}

function side2NotLoadedIssues(index: any): any[] {
    return (index?.lint?.lintReport?.issues ?? []).filter(
        (i: any) => i.ruleId === "linkage/side2-unknown" && /не загружен в кэш/.test(i.message),
    );
}

// Fallback первым: на старте cachedRawDomains ещё null (модуль только загружен).
test("live: без сырых доменов отдаёт полный кэш-индекс, а не однодоменный", async () => {
    const domains = rawDomains();
    setModelIndex(buildModelIndex(domains)); // без rawDomains — имитация старого старта
    const index = await callLive(OPEN, stringify(domains[0].rawData));
    assert.ok(index.domains.some((d: any) => d.id === FOREIGN), "внешний домен должен присутствовать");
    assert.equal(side2NotLoadedIssues(index).length, 0);
});

test("live: загруженный внешний домен не помечается как «не загружен в кэш»", async () => {
    const domains = rawDomains();
    setModelIndex(buildModelIndex(domains), domains); // фикс: rawDomains передаются
    const index = await callLive(OPEN, stringify(domains[0].rawData));
    assert.ok(index.domains.some((d: any) => d.id === FOREIGN), "внешний домен должен присутствовать");
    assert.ok(index.entitiesByFqid[`${FOREIGN}/document`], "сущность внешнего домена в индексе");
    assert.equal(side2NotLoadedIssues(index).length, 0, "ложное «домен не загружен» для загруженного домена");
});

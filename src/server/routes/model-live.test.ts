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

/** Эмитит data-чанки как Buffer (включая разрыв посреди многобайтового символа). */
function callLiveChunks(chunks: Buffer[]): Promise<any> {
    return new Promise((resolve, reject) => {
        const req = new EventEmitter() as any;
        req.destroy = () => {};
        const res = {
            writeHead() {},
            end(payload: string) {
                try { resolve(JSON.parse(payload)); } catch (e) { reject(e); }
            },
        } as any;
        handleModelLive(req, res);
        for (const c of chunks) req.emit("data", c);
        req.emit("end");
    });
}

/** Вызов с фиксацией HTTP-статуса. */
function callLiveStatus(domainId: string, yaml: string): Promise<{ status: number; body: any }> {
    return new Promise((resolve, reject) => {
        const req = new EventEmitter() as any;
        req.destroy = () => {};
        let status = 200;
        const res = {
            writeHead(code: number) { status = code; },
            end(payload: string) {
                try { resolve({ status, body: JSON.parse(payload) }); } catch (e) { reject(e); }
            },
        } as any;
        handleModelLive(req, res);
        req.emit("data", JSON.stringify({ domainId, yaml }));
        req.emit("end");
    });
}

test("live: битый YAML → 422, домен не подменяется пустым (issues не исчезают)", async () => {
    const domains = rawDomains();
    setModelIndex(buildModelIndex(domains), domains);
    // duplicated mapping key — синтаксическая ошибка YAML
    const broken = `id: ${OPEN}\ntype: domain\nentities:\n  - id: A\n    id: B\n`;
    const { status, body } = await callLiveStatus(OPEN, broken);
    assert.equal(status, 422);
    assert.ok(body.error, "ответ содержит error, а не индекс");
    assert.equal(body.entitiesByFqid, undefined, "индекс не пересобран из пустого домена");
});

test("live: кириллица не рвётся на границе чанков (Buffer.concat вместо +=)", async () => {
    const domains = rawDomains();
    setModelIndex(buildModelIndex(domains), domains);
    const rawData = {
        id: OPEN,
        type: "domain",
        entities: [{ id: "doc", name: "Документ", attributes: [] }],
    };
    const payload = Buffer.from(JSON.stringify({ domainId: OPEN, yaml: stringify(rawData) }), "utf8");
    // Разрыв посреди первого многобайтового символа «Документ».
    const pos = payload.indexOf(Buffer.from("Документ", "utf8"));
    assert.ok(pos > 0, "маркер найден в payload");
    const index = await callLiveChunks([payload.subarray(0, pos + 1), payload.subarray(pos + 1)]);
    assert.equal(
        index.entitiesByFqid[`${OPEN}/doc`]?.name,
        "Документ",
        "имя сущности не искажено разрывом чанка",
    );
});

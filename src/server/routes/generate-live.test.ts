import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { handleGenerateRequest } from "./generate";

const DOMAIN = "projects.rvision.ru";

// На диске/в кэше — старая сущность Old; новой New там нет.
const cachedDomains = [
    {
        id: DOMAIN, name: "Projects", version: "1", author: "", tags: [],
        rawData: {
            id: DOMAIN, type: "domain",
            entities: [{ id: "Old", name: "Старая", attributes: [{ id: "name", dataType: "String" }] }],
        },
    },
];

// Текущий YAML редактора: Old удалена, создана New.
const editorYaml = `id: ${DOMAIN}
type: domain
name: Projects
version: '1'
entities:
  - id: New
    name: Новая
    attributes:
      - id: name
        dataType: String
        name: Название
`;

const analyzer = {
    getRawDomainsForModelIndex: () => cachedDomains,
    getRootDir: () => "/tmp",
} as any;

function call(body: Record<string, unknown>): Promise<{ status: number; data: any }> {
    return new Promise((resolve, reject) => {
        const req = new EventEmitter() as any;
        const res = {
            statusCode: 0,
            writeHead(code: number) { this.statusCode = code; },
            end(payload: string) {
                try { resolve({ status: this.statusCode, data: JSON.parse(payload) }); }
                catch (e) { reject(e); }
            },
        } as any;
        handleGenerateRequest(req, res, analyzer).catch(reject);
        req.emit("data", Buffer.from(JSON.stringify(body)));
        req.emit("end");
    });
}

test("генерация без yaml: новой сущности нет в кэше → ошибка not found", async () => {
    const { status, data } = await call({ domainId: DOMAIN, entityId: "New", profile: "crud" });
    assert.equal(status, 500);
    assert.match(String(data.error), /not found in index/);
});

test("генерация с текущим yaml: новая сущность видна, блоки созданы", async () => {
    const { status, data } = await call({ domainId: DOMAIN, entityId: "New", profile: "crud", yaml: editorYaml });
    assert.equal(status, 200, `ошибка: ${data?.error}`);
    assert.ok(Array.isArray(data.blocks) && data.blocks.length, "блоки сгенерированы для New");
});

test("генерация с текущим yaml: удалённая сущность больше не генерируется", async () => {
    const { status, data } = await call({ domainId: DOMAIN, entityId: "Old", profile: "crud", yaml: editorYaml });
    assert.equal(status, 500);
    assert.match(String(data.error), /not found in index/);
});

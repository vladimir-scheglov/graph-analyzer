import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { handleYamlSearch } from "./yaml-search";

function callSearch(rootDir: string, qs: string): { status: number; body: any } {
    let status = 0;
    let payload = "";
    const req = { url: `/api/yaml-search?${qs}`, headers: {} } as any;
    const res = {
        writeHead(code: number) { status = code; },
        end(text: string) { payload = text ?? ""; },
    } as any;
    handleYamlSearch(req, res, rootDir);
    return { status, body: JSON.parse(payload) };
}

function makeFixture(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yaml-search-"));
    fs.writeFileSync(path.join(dir, "a.ro"), `id: a.example.com
type: domain
entities:
  - id: Doc
    name: Документ
`);
    fs.writeFileSync(path.join(dir, "b.ro"), `id: b.example.com
type: domain
entities:
  - id: Audit
    name: Аудит
`);
    return dir;
}

test("P3: поиск находит hits, domainId из того же чтения (без второго readFileSync)", () => {
    const dir = makeFixture();
    try {
        const { status, body } = callSearch(dir, "q=Документ");
        assert.equal(status, 200);
        assert.equal(body.hits.length, 1);
        assert.equal(body.hits[0].domainId, "a.example.com");
        assert.equal(body.hits[0].filePath, path.join(dir, "a.ro"));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("P3: кэш по mtime — повторный поиск и инвалидация при изменении файла", () => {
    const dir = makeFixture();
    try {
        const first = callSearch(dir, "q=Аудит");
        assert.equal(first.body.hits.length, 1);
        // повторный запрос — тот же результат (кэш)
        const second = callSearch(dir, "q=Аудит");
        assert.equal(second.body.hits.length, 1);

        // меняем файл + гарантированно новый mtime
        const file = path.join(dir, "b.ro");
        fs.writeFileSync(file, `id: b.example.com
type: domain
entities:
  - id: Audit
    name: Проверка
`);
        const future = new Date(Date.now() + 5000);
        fs.utimesSync(file, future, future);
        const third = callSearch(dir, "q=Аудит");
        assert.equal(third.body.hits.length, 0, "кэш инвалидирован по mtime");
        const fourth = callSearch(dir, "q=Проверка");
        assert.equal(fourth.body.hits.length, 1, "новое содержимое найдено");
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("P3: ReDoS-паттерны отклоняются, обычный regex работает", () => {
    const dir = makeFixture();
    try {
        const evil = callSearch(dir, "q=(a%2B)%2B%24&regex=1");
        assert.equal(evil.status, 400);
        assert.ok(/бэктрекинг|отклонён/i.test(evil.body.error));

        const ok = callSearch(dir, "q=Doc%7CAudit&regex=1");
        assert.equal(ok.status, 200);
        assert.equal(ok.body.hits.length, 2);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
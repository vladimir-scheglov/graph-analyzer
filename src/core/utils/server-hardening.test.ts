import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { EventEmitter } from "node:events";
import {
    sanitizeFileName,
    writeJsonAtomic,
    resolveInsideRoot,
} from "./file-utils";
import { readJsonBody } from "../remote/http-client";

test("№60: sanitizeFileName нейтрализует . / .. / ...", () => {
    assert.equal(sanitizeFileName(".."), "__");
    assert.equal(sanitizeFileName("."), "_");
    assert.equal(sanitizeFileName("..."), "___");
    assert.equal(sanitizeFileName("normal.ro"), "normal.ro");
    assert.equal(sanitizeFileName("a/b\\c"), "a_b_c");
});

test("№58: writeJsonAtomic пишет валидный JSON (tmp+rename)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atomic-"));
    try {
        const f = path.join(dir, "_index.json");
        writeJsonAtomic(f, { domains: [{ id: "x" }] });
        assert.deepEqual(JSON.parse(fs.readFileSync(f, "utf8")), { domains: [{ id: "x" }] });
        assert.ok(!fs.existsSync(`${f}.tmp-${process.pid}`), "tmp не остаётся");
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("№53: resolveInsideRoot блокирует symlink наружу и путь вне корня", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "root-"));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "outside-"));
    try {
        fs.writeFileSync(path.join(root, "a.ro"), "id: a");
        fs.writeFileSync(path.join(outside, "secret.txt"), "secret");
        // symlink внутри root на файл снаружи
        fs.symlinkSync(path.join(outside, "secret.txt"), path.join(root, "link.ro"));

        assert.ok(resolveInsideRoot(root, path.join(root, "a.ro")), "обычный файл внутри");
        assert.equal(resolveInsideRoot(root, path.join(outside, "secret.txt")), null, "путь вне корня");
        assert.equal(resolveInsideRoot(root, path.join(root, "link.ro")), null, "symlink наружу");
        assert.ok(resolveInsideRoot(root, path.join(root, "new.ro")), "новый файл внутри");
        assert.equal(resolveInsideRoot(root, path.join(root, "..", "..", "etc", "passwd")), null, "traversal");
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
        fs.rmSync(outside, { recursive: true, force: true });
    }
});

test("№55: readJsonBody отклоняет тело >8 МБ (413)", async () => {
    const req = new EventEmitter() as any;
    req.destroy = () => {};
    const p = readJsonBody(req);
    req.emit("data", Buffer.alloc(9_000_000));
    await assert.rejects(p, (e: any) => e.status === 413);
});

test("№55: readJsonBody парсит обычное тело", async () => {
    const req = new EventEmitter() as any;
    req.destroy = () => {};
    const p = readJsonBody(req);
    req.emit("data", Buffer.from('{"a":1}'));
    req.emit("end");
    assert.deepEqual(await p, { a: 1 });
});
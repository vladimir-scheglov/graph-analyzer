import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
    acquireCacheLock,
    releaseCacheLock,
    checkRemoteCacheExists,
    getCachePath,
} from "./cache-manager";

test("lock: живой процесс отклоняется, протухший перехватывается, release освобождает", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "domna-lock-"));
    const lockPath = path.join(dir, "cache.lock");
    try {
        acquireCacheLock(lockPath);
        assert.throws(() => acquireCacheLock(lockPath), /уже выполняется/);
        releaseCacheLock(lockPath);
        acquireCacheLock(lockPath);
        releaseCacheLock(lockPath);

        // Лок мёртвого процесса — перехватывается.
        fs.writeFileSync(lockPath, JSON.stringify({ pid: 999999, startedAt: Date.now() }));
        acquireCacheLock(lockPath);
        const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
        assert.equal(lock.pid, process.pid, "протухший лок перехвачен");
        releaseCacheLock(lockPath);
        assert.ok(!fs.existsSync(lockPath));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("checkRemoteCacheExists: принимает .complete и .partial, без маркеров — null", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "domna-cache-"));
    const m = mock.method(os, "homedir", () => dir);
    try {
        const url = "https://evo.example.com";
        assert.equal(checkRemoteCacheExists(url), null);
        const cacheDir = getCachePath(url);
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.writeFileSync(path.join(cacheDir, ".partial"), "x");
        assert.equal(checkRemoteCacheExists(url), cacheDir, "частичный кэш usable");
        fs.writeFileSync(path.join(cacheDir, ".complete"), "x");
        assert.equal(checkRemoteCacheExists(url), cacheDir);
    } finally {
        m.mock.restore();
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
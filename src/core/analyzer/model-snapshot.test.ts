import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
    updateModelSnapshot,
    listModelSnapshots,
    readModelSnapshotById,
} from "./model-snapshot";
import { computeSemanticDiff } from "./semantic-diff";
import type { ModelSnapshot } from "../../shared/model-types";

function snap(entityIds: string[], at: string): ModelSnapshot {
    return {
        generatedAt: at,
        domains: [],
        entities: entityIds.map((id) => ({
            fqid: `d.test/${id}`,
            name: id,
            inherits: null,
            attributes: [],
        })),
        mixins: [],
        dataTypes: [],
        sequences: [],
    };
}

test("M20: история снапшотов — архив, список, чтение, diff между точками", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "snap-"));
    try {
        const r1 = updateModelSnapshot(dir, snap(["a"], "2026-12-01T00:00:00Z"));
        assert.equal(r1.isFirstRun, true);

        const r2 = updateModelSnapshot(dir, snap(["a", "b"], "2026-12-02T00:00:00Z"));
        assert.equal(r2.hasChanges, true);

        const list = listModelSnapshots(dir);
        assert.equal(list.length, 2); // текущий + один архивный
        assert.equal(list[0].id, "current");
        const hist = list.find((x) => !x.current);
        assert.ok(hist);

        const old = readModelSnapshotById(dir, hist!.id);
        assert.ok(old);
        assert.equal(old!.entities.length, 1);
        const cur = readModelSnapshotById(dir, "current");
        assert.equal(cur!.entities.length, 2);

        const diff = computeSemanticDiff(old!, cur!);
        assert.equal(diff.stats.entitiesAdded, 1);

        // Без изменений новый архив не создаётся.
        updateModelSnapshot(dir, snap(["a", "b"], "2026-12-03T00:00:00Z"));
        assert.equal(listModelSnapshots(dir).length, 2);

        // Несуществующий id → null.
        assert.equal(readModelSnapshotById(dir, "9999999999999"), null);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

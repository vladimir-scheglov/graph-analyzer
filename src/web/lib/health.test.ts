import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHealth, computeHealthMap } from "./health";
import type { RFNode, RFEdge } from "./types";

const node = (
    id: string,
    domainId: string,
    extra: Record<string, unknown> = {},
): RFNode =>
    ({ id, data: { domainId, ...extra } } as unknown as RFNode);

const edge = (source: string, target: string): RFEdge =>
    ({ id: `${source}->${target}`, source, target } as unknown as RFEdge);

function fixture() {
    const nodes: RFNode[] = [
        node("a", "a.example.com", {
            fqidRefs: [
                { targetDomainId: "b.example.com" }, // существует
                { targetDomainId: "ghost.example.com" }, // битая
                { targetDomainId: "B.EXAMPLE.COM" }, // регистр не важен
            ],
        }),
        node("b", "b.example.com"),
        node("iso", "iso.example.com"), // изолирован
        node("cyc1", "cyc1.example.com"),
        node("cyc2", "cyc2.example.com"),
        node("broken", "broken.example.com", { nodeType: "broken" }),
        node("missing", "missing.example.com", { nodeType: "missing" }),
    ];
    const edges: RFEdge[] = [
        edge("a", "b"),
        edge("b", "a"),
        edge("cyc1", "cyc2"),
        edge("cyc2", "cyc1"),
    ];
    const cycles = new Set(["cyc1", "cyc2"]);
    return { nodes, edges, cycles };
}

test("computeHealthMap эквивалентен поузловому computeHealth", () => {
    const { nodes, edges, cycles } = fixture();
    const map = computeHealthMap(nodes, edges, cycles);
    for (const n of nodes) {
        assert.deepEqual(
            map.get(n.id),
            computeHealth(n, edges, nodes, cycles, null),
            `узел ${n.id}`,
        );
    }
});

test("computeHealthMap: изоляция, циклы, битые ссылки, broken/missing", () => {
    const { nodes, edges, cycles } = fixture();
    const map = computeHealthMap(nodes, edges, cycles);

    // a: связан, 1 битая ссылка из 3 → 100 − 3 = 97
    assert.equal(map.get("a")!.score, 97);
    // b: связан, ссылок нет → 100
    assert.equal(map.get("b")!.score, 100);
    // iso: изолирован → 60
    assert.equal(map.get("iso")!.score, 60);
    assert.ok(map.get("iso")!.breakdown.some((b) => b.delta === -40));
    // циклы: 100 − 30 = 70
    assert.equal(map.get("cyc1")!.score, 70);
    assert.equal(map.get("cyc2")!.score, 70);
    // broken/missing → 0
    assert.equal(map.get("broken")!.score, 0);
    assert.equal(map.get("missing")!.score, 0);
});

test("computeHealthMap: масштаб — 2000 узлов × 8000 рёбер × 10 ссылок", () => {
    const N = 2000;
    const nodes: RFNode[] = [];
    for (let i = 0; i < N; i++) {
        nodes.push(
            node(`n${i}`, `d${i}.example.com`, {
                fqidRefs: Array.from({ length: 10 }, (_, k) => ({
                    targetDomainId: `d${(i + k * 7) % N}.example.com`,
                })),
            }),
        );
    }
    const edges: RFEdge[] = [];
    for (let i = 0; i < 8000; i++) {
        edges.push(edge(`n${i % N}`, `n${(i * 3 + 1) % N}`));
    }
    const t0 = performance.now();
    const map = computeHealthMap(nodes, edges, null);
    const ms = performance.now() - t0;
    assert.equal(map.size, N);
    // Все узлы связаны (рёбра покрывают все id) и все ссылки целы → 100.
    for (let i = 0; i < N; i += 137) {
        assert.equal(map.get(`n${i}`)!.score, 100, `n${i}`);
    }
    console.log(`  computeHealthMap 2000×8000×10: ${ms.toFixed(1)} мс`);
    // Структурная защита от квадратичного регресса (запас большой, не flaky).
    assert.ok(ms < 2000, `слишком медленно: ${ms} мс`);
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutDagre, layoutForce, layoutGraph, hueForString } from "./graph-layout";

const OPTS = { nodeWidth: 180, nodeHeight: 40 };

function nodes(n: number) {
    return Array.from({ length: n }, (_, i) => ({ id: `n${i}` }));
}
function chain(n: number) {
    return Array.from({ length: n - 1 }, (_, i) => ({ source: `n${i}`, target: `n${i + 1}` }));
}

test("M12: dagre раскладка задаёт конечные позиции", () => {
    const out = layoutDagre(nodes(5), chain(5), "LR", OPTS);
    assert.equal(out.length, 5);
    for (const n of out) {
        assert.ok(Number.isFinite(n.position.x) && Number.isFinite(n.position.y));
    }
    // LR: позиции должны различаться по x
    const xs = new Set(out.map((n) => Math.round(n.position.x)));
    assert.ok(xs.size > 1);
});

test("M12: force раскладка адаптивна и не падает на большом графе", () => {
    const out = layoutForce(nodes(300), chain(300), OPTS);
    assert.equal(out.length, 300);
    for (const n of out) {
        assert.ok(Number.isFinite(n.position.x) && Number.isFinite(n.position.y));
    }
});

test("M12: layoutGraph выбирает стратегию; hue детерминирован", () => {
    const a = layoutGraph(nodes(3), chain(3), "force", OPTS);
    assert.equal(a.length, 3);
    assert.equal(hueForString("a.test"), hueForString("a.test"));
    assert.ok(hueForString("a.test") >= 0 && hueForString("a.test") < 360);
});

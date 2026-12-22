import { test } from "node:test";
import assert from "node:assert/strict";
import { SNIPPETS, QUERY_SNIPPETS, EXTRA_SNIPPETS } from "./rql-knowledge";

const all = [...SNIPPETS, ...QUERY_SNIPPETS, ...EXTRA_SNIPPETS];
const count = (s: string, sub: string) => s.split(sub).length - 1;

test("SQL-стиль SELECT: FROM/JOIN в списке SELECT отделены запятыми", () => {
    const offenders: string[] = [];
    for (const sn of all) {
        const body = sn.body;
        if (!/^SELECT\b/.test(body)) continue;
        // FROM/JOIN — элементы списка SELECT (запятая перед ними обязательна);
        // WHERE/ORDER/LIMIT — отдельные клаузы без запятой.
        for (const clause of ["FROM(", "JOIN("]) {
            const nl = "\n" + clause;
            const withComma = ",\n" + clause;
            if (count(body, nl) !== count(body, withComma)) offenders.push(`${sn.id}: ${clause}`);
        }
    }
    assert.deepEqual(offenders, [], `сниппеты без запятых перед FROM/JOIN: ${offenders.join(", ")}`);
});

test("цепочка q-two-hop содержит запятые между всеми звеньями", () => {
    const sn = all.find((s) => s.id === "q-two-hop");
    assert.ok(sn);
    assert.equal(count(sn!.body, "\nJOIN("), 4, "4 звена JOIN");
    assert.equal(count(sn!.body, "\nJOIN("), count(sn!.body, ",\nJOIN("));
    assert.equal(count(sn!.body, "\nFROM("), count(sn!.body, ",\nFROM("));
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize } from "./YamlView";

/** Эталон: прежний O(n²) алгоритм foldEnd (для проверки эквивалентности). */
function referenceFoldEnd(lines: ReturnType<typeof tokenize>): (number | null)[] {
    const out: (number | null)[] = lines.map(() => null);
    for (let i = 0; i < lines.length; i++) {
        const L = lines[i];
        if (L.raw.trim() === "" || L.raw.trim().startsWith("#")) continue;
        let end = i;
        for (let j = i + 1; j < lines.length; j++) {
            const M = lines[j];
            if (M.raw.trim() === "") { end = j; continue; }
            if (M.indent > L.indent) end = j; else break;
        }
        while (end > i && lines[end].raw.trim() === "") end--;
        if (end > i) out[i] = end;
    }
    return out;
}

const FIXTURES: Record<string, string> = {
    nested: `entities:
  - id: A
    attributes:
      - id: x
        dataType: String
      - id: y
        dataType: Integer
  - id: B
    attributes: []
linkages: []
`,
    comments: `# шапка
entities:
  # сущности
  - id: A
    # атрибуты
    attributes:
      - id: x
# хвостовой комментарий
linkages: []
`,
    blanks: `entities:
  - id: A
    attributes:
      - id: x

      - id: y

  - id: B


linkages: []
`,
    blockScalar: `dataRules:
  - id: r1
    condition: !rql |
      from A
      select x
    rule:
      effect: hidden
  - id: r2
    condition: true
`,
    deep: Array.from({ length: 40 }, (_, i) => `${" ".repeat(i * 2)}k${i}:`).join("\n") + "\n",
    tabs: "entities:\n\t- id: A\n\t\tattributes:\n\t\t\t- id: x\n",
};

test("P22: foldEnd стековым алгоритмом эквивалентен прежнему O(n²)", () => {
    for (const [name, code] of Object.entries(FIXTURES)) {
        const lines = tokenize(code);
        const ref = referenceFoldEnd(lines);
        const actual = lines.map((l) => l.foldEnd);
        assert.deepEqual(actual, ref, `fixture ${name}`);
    }
});

test("P22: tokenize 10k строк — быстро и корректно", () => {
    const block = `  - id: E%d
    name: Сущность %d
    attributes:
      - id: a1
        dataType: String
      - id: a2
        dataType: Integer
`;
    let code = "entities:\n";
    for (let i = 0; i < 1500; i++) code += block.replace(/%d/g, String(i));
    const t0 = performance.now();
    const lines = tokenize(code);
    const ms = performance.now() - t0;
    assert.equal(lines.length, code.split("\n").length);
    assert.ok(lines[1].foldEnd! > 1, "блок сущности сворачивается");
    console.log(`  tokenize ${lines.length} строк: ${ms.toFixed(1)} мс`);
    assert.ok(ms < 1000, `слишком медленно: ${ms} мс`);
});
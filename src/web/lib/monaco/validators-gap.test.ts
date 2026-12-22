import { test } from "node:test";
import assert from "node:assert/strict";
import { applySemanticValidators } from "./semantic-validator";

function shim(text: string) {
    const collected: Record<string, any[]> = {};
    const monaco = {
        MarkerSeverity: { Error: 8, Warning: 4, Info: 2, Hint: 1 },
        editor: {
            setModelMarkers: (_m: any, owner: string, markers: any[]) => { collected[owner] = markers; },
            getModelMarkers: () => [],
        },
    };
    const lines = text.split("\n");
    const model = { getValue: () => text, uri: { toString: () => "test" } };
    return { monaco, model, lines, collected };
}

const index: any = {
    dataTypes: [],
    entitiesByFqid: { "test.example.com/existing": { fqid: "test.example.com/existing", attributes: [] } },
    entities: [],
};

test("несуществующий inherits даёт предупреждение", () => {
    const text = "entities:\n  - id: A\n    inherits: NoSuchEntity\n    attributes:\n      - id: name\n        dataType: String\n";
    const { monaco, model, lines, collected } = shim(text);
    applySemanticValidators(monaco, model, lines, index, "test.example.com");
    const markers = collected["semantic-validator"] ?? [];
    assert.ok(markers.some((m) => m.code === "entity/inherits-unknown"), "inherits-unknown");
});

test("несуществующий entity у Reference даёт предупреждение", () => {
    const text = "entities:\n  - id: A\n    attributes:\n      - id: ref\n        dataType: Reference\n        entity: Ghost\n";
    const { monaco, model, lines, collected } = shim(text);
    applySemanticValidators(monaco, model, lines, index, "test.example.com");
    const markers = collected["semantic-validator"] ?? [];
    assert.ok(markers.some((m) => m.code === "attribute/reference-unknown-entity"), "reference-unknown-entity");
});

test("существующие inherits/entity не дают предупреждений", () => {
    const text = "entities:\n  - id: A\n    inherits: Existing\n    attributes:\n      - id: ref\n        dataType: Reference\n        entity: Existing\n";
    const { monaco, model, lines, collected } = shim(text);
    applySemanticValidators(monaco, model, lines, index, "test.example.com");
    const markers = collected["semantic-validator"] ?? [];
    assert.ok(!markers.some((m) => m.code === "entity/inherits-unknown"));
    assert.ok(!markers.some((m) => m.code === "attribute/reference-unknown-entity"));
});

test("regex dataType захватывает кириллицу (Strinы) и ASCII (String1)", () => {
    // Тот же захват значения, что в applyDataTypeMarkers: [^\s"'#]+ вместо [\w./-]+.
    const re = /^(\s*)(?:-\s+)?dataType\s*:\s*["']?([^\s"'#]+)["']?\s*(?:#.*)?$/;
    assert.equal("        dataType: Strinы".match(re)?.[2], "Strinы");
    assert.equal("        dataType: String1".match(re)?.[2], "String1");
    assert.equal("        dataType: String".match(re)?.[2], "String");
});

test("несуществующий side2 связи даёт предупреждение", () => {
    const text = "linkages:\n  - id: L\n    side1: Existing\n    side2: Ghost\n    type: 1_n\n";
    const { monaco, model, lines, collected } = shim(text);
    applySemanticValidators(monaco, model, lines, index, "test.example.com");
    const markers = collected["semantic-validator"] ?? [];
    assert.ok(markers.some((m) => m.code === "linkage/side-unknown-entity"), "side-unknown-entity");
});

test("несуществующий entity действия даёт предупреждение", () => {
    const text = "actions:\n  - id: openIt\n    type: open_panel\n    entity: Ghost\n    panel: p\n";
    const { monaco, model, lines, collected } = shim(text);
    applySemanticValidators(monaco, model, lines, index, "test.example.com");
    const markers = collected["semantic-validator"] ?? [];
    assert.ok(markers.some((m) => m.code === "action/entity-unknown"), "action-entity-unknown");
});

test("FQID на незагруженный домен не флагается (guard), локальный несуществующий — флагается", () => {
    const idxWithDomains: any = { ...index, domains: [{ id: "test.example.com" }] };
    const text = "entities:\n  - id: A\n    attributes:\n      - id: r1\n        dataType: Reference\n        entity: foreign.com/Ghost\n      - id: r2\n        dataType: Reference\n        entity: LocalGhost\n";
    const { monaco, model, lines, collected } = shim(text);
    applySemanticValidators(monaco, model, lines, idxWithDomains, "test.example.com");
    const markers = (collected["semantic-validator"] ?? []).filter((m) => m.code === "attribute/reference-unknown-entity");
    // foreign.com не загружен → пропускаем; LocalGhost (локальный) → warning
    assert.ok(!markers.some((m) => /foreign\.com/.test(m.message)), "не флагать незагруженный домен");
    assert.ok(markers.some((m) => /LocalGhost/.test(m.message)), "локальный несуществующий флагается");
});

test("новая сущность в текущем тексте не флагается (localIds), даже с пустым индексом", () => {
    const emptyIndex: any = { dataTypes: [], entitiesByFqid: {}, entities: [], domains: [{ id: "test.example.com" }] };
    const text = "entities:\n  - id: NewEntity\n    attributes:\n      - id: name\n        dataType: String\nactions:\n  - id: openNew\n    type: open_panel\n    entity: NewEntity\n    panel: p\nlinkages:\n  - id: L\n    side1: NewEntity\n    side2: NewEntity\n    type: 1_n\n";
    const { monaco, model, lines, collected } = shim(text);
    applySemanticValidators(monaco, model, lines, emptyIndex, "test.example.com");
    const markers = collected["semantic-validator"] ?? [];
    assert.ok(!markers.some((m) => m.code === "action/entity-unknown"), "entity действия — новая сущность в тексте");
    assert.ok(!markers.some((m) => m.code === "linkage/side-unknown-entity"), "side — новая сущность в тексте");
});
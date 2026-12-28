import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLineMap } from "../yaml/line-map";

let provider: any;
const commands = new Map<string, (...args: any[]) => void>();
let uriCounter = 0;
let activeCtx: any;
const monaco = {
    languages: {
        registerCodeLensProvider: (_l: string, p: any) => { provider = p; },
    },
    editor: {
        registerCommand: (id: string, fn: (...args: any[]) => void) => commands.set(id, fn),
    },
    Range: class {
        constructor(public sl: number, public sc: number, public el: number, public ec: number) {}
    },
};

const YAML = `id: d.ru
type: domain
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
linkages:
  - id: Audit_Doc
    side1: Audit
    side2: Doc
sequences:
  - id: seq1
    startFrom: 1
uiPresets:
  - id: p1
views:
  - id: lists_audit
    type: list
exchangeSettings:
  enable: true
`;

async function setup(yaml: string) {
    (globalThis as any).window = (globalThis as any).window ?? {
        dispatchEvent: () => true,
        addEventListener: () => {},
        removeEventListener: () => {},
    };
    const { registerCodeLens } = await import("./codelens");
    activeCtx = { lineMap: buildLineMap(yaml, null), modelIndex: null, currentDomain: "d.ru" };
    registerCodeLens(monaco, () => activeCtx);
    const model = { getAlternativeVersionId: () => 1, uri: `test-${++uriCounter}` };
    return provider.provideCodeLenses(model).lenses as any[];
}

const ctorLenses = (lenses: any[]) =>
    lenses.filter((l) => l.command?.id === "dg-codelens-constructor");

test("«В конструктор» есть для элементов всех секций с правильным табом и ключом", async () => {
    const lenses = await setup(YAML);
    const byId = new Map(ctorLenses(lenses).map((l) => [l.command.arguments[0].id, l.command.arguments[0]]));
    assert.deepEqual(byId.get("Audit"), { id: "Audit", tab: "entities", key: "entity:Audit" });
    assert.deepEqual(byId.get("Audit_Doc"), { id: "Audit_Doc", tab: "linkages", key: "linkage:Audit_Doc" });
    assert.deepEqual(byId.get("seq1"), { id: "seq1", tab: "sequences", key: "sequence:seq1" });
    assert.deepEqual(byId.get("p1"), { id: "p1", tab: "uiPresets", key: "uiPreset:p1" });
    assert.deepEqual(byId.get("lists_audit"), { id: "lists_audit", tab: "views", key: "view:lists_audit" });
});

test("exchangeSettings — линза на заголовке секции без выделения элемента", async () => {
    const lenses = await setup(YAML);
    const ex = ctorLenses(lenses).find((l) => l.command.arguments[0].tab === "exchangeSettings");
    assert.ok(ex, "линза exchangeSettings");
    assert.deepEqual(ex.command.arguments[0], { id: null, tab: "exchangeSettings", key: null });
});

test("у сущностей сохранены линзы Каталог/Цепочки", async () => {
    const lenses = await setup(YAML);
    const ids = lenses.map((l) => l.command?.id).filter(Boolean);
    assert.ok(ids.includes("dg-codelens-catalog"));
    assert.ok(ids.includes("dg-codelens-chains"));
});

test("команда диспатчит событие с табом и ключом выделения", async () => {
    await setup(YAML);
    let detail: any = null;
    (globalThis as any).window.dispatchEvent = (e: any) => { detail = e.detail; return true; };
    const cmd = commands.get("dg-codelens-constructor");
    assert.ok(cmd, "команда зарегистрирована");
    cmd!(null, { id: "p1", tab: "uiPresets", key: "uiPreset:p1" });
    assert.deepEqual(detail, { id: "p1", tab: "uiPresets", key: "uiPreset:p1" });
});

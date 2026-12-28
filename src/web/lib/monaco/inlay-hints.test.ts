import { test } from "node:test";
import assert from "node:assert/strict";
import { registerInlayHints } from "./inlay-hints";

let provider: any;
let uriCounter = 0;
// Провайдер регистрируется один раз (module-level guard), поэтому getCtx читает
// изменяемую activeIndex — иначе все тесты использовали бы индекс первого вызова.
let activeIndex: any;
const monaco = {
    languages: {
        registerInlayHintsProvider: (_l: string, p: any) => { provider = p; },
        InlayHintKind: { Parameter: 1 },
    },
};
function setup(lines: string[], index: any) {
    activeIndex = index;
    registerInlayHints(monaco, () => ({ modelIndex: activeIndex, currentDomain: "d.ru" }));
    const model = {
        getLineContent: (n: number) => lines[n - 1] ?? "",
        getLineCount: () => lines.length,
        getAlternativeVersionId: () => 1,
        uri: `test-${++uriCounter}`, // уникальный uri — иначе кэш провайдера вернёт прошлые подсказки
    };
    return provider.provideInlayHints(model, { startLineNumber: 1, endLineNumber: lines.length }).hints;
}

const index: any = {
    entitiesByFqid: {
        "d.ru/requirementvalues": { name: "Значения требований" },
        "d.ru/scaleitems": { name: "Элементы шкалы" },
        "d.ru/audit": { name: "Аудит" },
        "d.ru/user": { name: "Пользователь" },
        "d.ru/equipment": { name: "Оборудование" },
    },
    entityLinkages: [
        { id: "RequirementValues_ScaleItems", domainId: "d.ru", side1Fqid: "d.ru/requirementvalues", side2Fqid: "d.ru/scaleitems", symmetric: false },
        { id: "SelfLink", domainId: "d.ru", side1Fqid: "d.ru/audit", side2Fqid: "d.ru/audit", symmetric: true },
        { id: "User_Equipment", domainId: "d.ru", side1Fqid: "d.ru/user", side2Fqid: "d.ru/equipment", symmetric: false, nameFrom: { side1: "Владеет", side2: "Владелец" } },
        { id: "Partial_NameFrom", domainId: "d.ru", side1Fqid: "d.ru/user", side2Fqid: "d.ru/equipment", symmetric: false, nameFrom: { side1: "Владеет" } },
    ],
    sequences: [{ id: "seq1", domainId: "d.ru", description: "Нумерация аудитов" }],
    actions: [{ id: "audit_open", domainId: "d.ru", name: "Открыть аудит" }],
    dataTypes: [],
};

test("linkage: имена сущностей обеих сторон", () => {
    const hints = setup(["linkage: RequirementValues_ScaleItems"], index);
    assert.equal(hints.length, 1);
    assert.equal(hints[0].label, "→ Значения требований ↔ Элементы шкалы");
});

test("linkage: симметричная связь — одно имя", () => {
    const hints = setup(["linkage: SelfLink"], index);
    assert.equal(hints[0].label, "→ Аудит");
});

test("linkage: названия из nameFrom (а не имена сущностей)", () => {
    const hints = setup(["linkage: User_Equipment"], index);
    assert.equal(hints[0].label, "→ Владеет ↔ Владелец");
});

test("linkage: nameFrom частично — фолбек на имя сущности", () => {
    const hints = setup(["linkage: Partial_NameFrom"], index);
    assert.equal(hints[0].label, "→ Владеет ↔ Оборудование");
});

test("entity/sequence/action: человекочитаемые подсказки", () => {
    const hints = setup(["entity: Audit", "sequence: seq1", "action: audit_open"], index);
    assert.deepEqual(hints.map((h: any) => h.label), ["→ Аудит", "→ Нумерация аудитов", "→ Открыть аудит"]);
});

test("неизвестная ссылка — без подсказки", () => {
    const hints = setup(["linkage: NoSuchLink", "entity: NoSuchEntity"], index);
    assert.equal(hints.length, 0);
});

const richIndex: any = {
    entitiesByFqid: {
        "d.ru/audit": { name: "Аудит", attributes: [{ id: "status", name: "Статус" }] },
        "d.ru/doc": { name: "Документ", attributes: [{ id: "title", name: "Заголовок" }] },
    },
    entityLinkages: [], sequences: [], actions: [],
    uiPresets: [{ id: "p1", domainId: "d.ru", name: "Скрытый" }],
    mixins: [{ id: "m1", domainId: "d.ru", targetEntityFqid: "d.ru/audit" }],
    dataTypes: [{ id: "statusEnum", domainId: "d.ru", name: "Статусы аудита", kind: "Enum" }],
    transitiveLinkages: [{ id: "t1", domainId: "d.ru", entity: "Audit", description: "Цепочка аудитов" }],
    schemasByDomain: { "d.ru": { allViews: [{ id: "AuditForm", label: "Форма аудита" }, { id: "panels_audit", label: "Панель аудита" }] } },
};

test("view/modal/panel/page, preset, mixinFqid, enum, join — подсказки", () => {
    const hints = setup([
        "view: AuditForm", "panel: panels_audit", "preset: p1",
        "mixinFqid: m1", "enum: statusEnum", "join: t1",
    ], richIndex);
    assert.deepEqual(hints.map((h: any) => h.label), [
        "→ Форма аудита", "→ Панель аудита", "→ Скрытый",
        "→ примесь → Аудит", "→ Статусы аудита", "→ Цепочка аудитов",
    ]);
});

test("attribute: имя атрибута из контекста сущности (с переключением)", () => {
    const hints = setup([
        "views:",
        "  - id: AuditForm",
        "    entity: Audit",
        "    widgets:",
        "      - id: wStatus",
        "        attribute: status",
        "  - id: DocForm",
        "    entity: Doc",
        "    widgets:",
        "      - id: wTitle",
        "        attribute: title",
    ], richIndex);
    const attrHints = hints.filter((h: any) => h.label === "→ Статус" || h.label === "→ Заголовок");
    assert.deepEqual(attrHints.map((h: any) => h.label), ["→ Статус", "→ Заголовок"]);
});

const ctxIndex: any = {
    entitiesByFqid: { "d.ru/audit": { name: "Аудит", attributes: [{ id: "name", name: "Название" }, { id: "scaleID", name: "Шкала" }] } },
    entityLinkages: [{ id: "Audit_Doc", domainId: "d.ru", side1Fqid: "d.ru/audit", side2Fqid: "d.ru/doc", nameFrom: { side1: "Содержит", side2: "Входит в" } }],
    sequences: [], actions: [], uiPresets: [], mixins: [], transitiveLinkages: [],
    dataTypes: [{ id: "tbl", domainId: "d.ru", name: "Таблица", kind: "Table", tableAttributes: [{ id: "col1", name: "Колонка 1" }] }],
    schemasByDomain: { "d.ru": { allViews: [] } },
};

test("dataRule: имена атрибутов (включая последний) и системных", () => {
    const hints = setup([
        "dataRules:",
        "  - id: r1",
        "    entity: Audit",
        "    attributes:",
        "      - attribute: name",
        "      - attribute: scaleID",
        "      - attribute: createdAt",
    ], ctxIndex);
    assert.deepEqual(hints.map((h: any) => h.label), ["→ Аудит", "→ Название", "→ Шкала", "→ Создан"]);
});

test("колонки списка и Table-dataType: имена атрибутов", () => {
    const hints = setup([
        "views:",
        "  - id: lists_audit",
        "    type: list",
        "    source:",
        "      entity: Audit",
        "    table:",
        "      columns:",
        "        - id: c1",
        "          attribute: scaleID",
        "dataTypes:",
        "  - id: tbl",
        "    kind: Table",
        "    columns:",
        "      - id: col1",
        "        attribute: col1",
    ], ctxIndex);
    const labels = hints.map((h: any) => h.label);
    assert.ok(labels.includes("→ Шкала"), "атрибут колонки списка");
    assert.ok(labels.includes("→ Колонка 1"), "атрибут Table-dataType");
});

test("side: 1 → название из nameFrom связи (linkage объекта)", () => {
    const hints = setup([
        "joins:",
        "  - id: j1",
        "    linkage: Audit_Doc",
        "    side: 1",
        "    side: 2",
    ], ctxIndex);
    const sideHints = hints.filter((h: any) => h.label === "→ Содержит" || h.label === "→ Входит в");
    assert.deepEqual(sideHints.map((h: any) => h.label), ["→ Содержит", "→ Входит в"]);
});

test("widget/tab/block/form → label виджета/группы представления", () => {
    const hints = setup([
        "views:",
        "  - id: AuditForm",
        "    type: entity",
        "    widgets:",
        "      - id: editors_name",
        "        type: attribute",
        "        label: Название",
        "    groups:",
        "      - id: tabs_info",
        "        type: tab",
        "        label: Общие сведения",
        "      - id: blocks_general",
        "        type: block",
        "        label: Общий блок",
        "      - id: blocks_forms_new",
        "        type: form",
        "        label: Создание аудита",
        "    views:",
        "      - id: panels_audit",
        "        type: panel",
        "        tabs:",
        "          - tab: tabs_info",
        "        actionPanel:",
        "          - widget: editors_name",
        "      - id: pages_audit",
        "        type: page",
        "        block: blocks_general",
        "      - id: forms_new",
        "        type: modal",
        "        form: blocks_forms_new",
    ], ctxIndex);
    const labels = hints.map((h: any) => h.label);
    assert.ok(labels.includes("→ Название"), "label виджета");
    assert.ok(labels.includes("→ Общие сведения"), "label вкладки-группы");
    assert.ok(labels.includes("→ Общий блок"), "label блока-группы");
    assert.ok(labels.includes("→ Создание аудита"), "label формы-группы");
});

test("side1/side2 связи → имена сущностей (как для entity)", () => {
    const hints = setup([
        "linkages:",
        "  - id: User_Equipment",
        "    side1: User",
        "    side2: Equipment",
        "    nameFrom:",
        "      side1: Владеет",
        "      side2: Владелец",
    ], index);
    assert.deepEqual(hints.map((h: any) => h.label), ["→ Пользователь", "→ Оборудование"]);
});

test("side1/side2 внутри nameFrom — без подсказок (названия, не ссылки)", () => {
    const hints = setup([
        "linkages:",
        "  - id: L1",
        "    nameFrom:",
        "      side1: User",
        "      side2: Equipment",
    ], index);
    assert.equal(hints.length, 0);
});

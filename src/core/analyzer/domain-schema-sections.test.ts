import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDomainSchemaSummary } from "./domain-schema";

/**
 * Полнота обзора схемы: все секции платформы (docs/zod.js RawDomainBaseSchema)
 * + exchangeSettings (руководство) должны попадать в саммари с count > 0.
 */
test("саммари схемы покрывает все поддерживаемые секции", () => {
    const raw = {
        id: "full.test.rvision.ru",
        type: "domain",
        name: "Полный домен",
        entities: [{ id: "A", attributes: [{ id: "x", dataType: "String" }] }],
        linkages: [{ id: "AB", type: "n_n", side1: "A", side2: "A" }],
        dataTypes: [{ id: "Status", dataType: "Enum", values: ["new", "done"] }],
        sequences: [{ id: "seqA", startFrom: 5 }],
        actions: [{ id: "act", type: "script" }],
        views: [{ id: "listA", type: "list", source: { entity: "A", type: "table" } }],
        menus: [{ id: "root", type: "root_group", items: [{ id: "m1", type: "menu" }] }],
        mixins: [{ id: "mx", type: "view", entity: "A", views: [] }],
        dataRules: [{ id: "dr", entity: "A", rule: { effect: "readonly" } }],
        medias: [{ id: "icon", type: "image" }],
        trees: [{ id: "treeA", type: "ordinary", hierarchy: { entity: "A" } }],
        transitiveLinkages: [{ id: "tr", entity: "A", joins: [{ id: "j1", linkage: "AB" }] }],
        uiRules: [{ id: "ur", target: "view", rule: { effect: "hidden" } }],
        uiPresets: [{ id: "up", description: "preset" }],
        counterColorPatterns: [{ id: "cc", red: ">10", yellow: ">5" }],
        permissions: [{ id: "perm", name: "Разрешение" }],
        accessRules: [{ target: "entity", entity: "A" }],
        localizations: [{ language: "ru", keys: [{ key: "k", value: "v" }] }],
        widgets: [{ id: "w1", type: "chart" }],
        exchangeSettings: { enable: true, entities: { A: { upsertWith: "x" } } },
    };
    const s = buildDomainSchemaSummary(raw.id, raw);
    const expected = [
        "entities", "linkages", "dataTypes", "sequences", "actions", "views",
        "menus", "mixins", "dataRules", "medias", "trees", "transitiveLinkages",
        "uiRules", "uiPresets", "counterColorPattern", "permissions",
        "accessRules", "localizations", "widgets", "exchangeSettings",
    ];
    for (const key of expected) {
        const sec = (s.sections as any)[key];
        assert.ok(sec, `секция ${key} отсутствует в саммари`);
        assert.ok(sec.count > 0, `секция ${key}: count=0 при непустом YAML`);
    }
    // legacy-ключ counterColorPattern (ед. ч.) тоже поддерживается
    const legacy = buildDomainSchemaSummary(raw.id, {
        counterColorPattern: [{ id: "cc", red: ">10" }],
    });
    assert.equal(legacy.sections.counterColorPattern.count, 1);
    // exchangeSettings: одна запись с метаданными
    const es = s.sections.exchangeSettings.items[0] as any;
    assert.equal(es.enable, true);
    assert.equal(es.entitiesCount, 1);
});

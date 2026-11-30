import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { planWizard, runWizard, wizardIds, type WizardConfig } from "./entity-wizard";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
`;

const CFG: WizardConfig = {
    entityId: "Vulnerability",
    entityName: "Уязвимость",
    attributes: [
        { id: "name", dataType: "String", name: "Название", required: true },
        { id: "severity", dataType: "String", name: "Критичность" },
    ],
    includeList: true,
    includeCard: true,
    includeActions: true,
    includeMenu: true,
    includeExchange: true,
};

function setup() {
    const doc = new YamlDocument(YAML);
    const schema = parseDomainSchema(doc).schema;
    return { doc, schema };
}

test("мастер создаёт CRUD-набор со связными ссылками", () => {
    const { doc, schema } = setup();
    const res = runWizard(doc, schema, CFG);
    assert.ok(res.created > 10);
    const s = parseDomainSchema(doc).schema;
    const ids = wizardIds("Vulnerability");

    assert.ok(s.entities.some((e) => e.id === "Vulnerability"));
    assert.ok(s.actions.some((a) => a.id === ids.actCreate));
    assert.ok(s.actions.some((a) => a.id === ids.actBulkRemove));

    const list = s.views.find((v) => v.id === ids.list) as any;
    assert.ok(list, "список создан");
    assert.equal(list.table.columns.length, 2);
    // actionPanel ссылается на виджет, существующий в entity-view
    const card = s.views.find((v) => v.id === ids.view) as any;
    assert.ok(card, "карточка создана");
    const panelWidget = list.actionPanel[0].widget;
    assert.ok(card.widgets.some((w: any) => w.id === panelWidget));

    // модальные окна ссылаются на существующие группы-формы
    const modalNew = card.views.find((c: any) => c.id === ids.formNew);
    assert.ok(card.groups.some((g: any) => g.id === modalNew.form));
    // панель ссылается на существующую группу-вкладку
    const panel = card.views.find((c: any) => c.id === ids.panel);
    assert.ok(card.groups.some((g: any) => g.id === panel.tabs[0].tab));

    // меню: корень + пункт со ссылкой на список
    const root = s.menus.find((m: any) => m.type === "root_group") as any;
    assert.ok(root.items.some((i: any) => i.view === ids.list));

    // обмен
    assert.ok(s.exchangeSettings?.entities?.Vulnerability);
    assert.equal(s.exchangeSettings?.entities?.Vulnerability.forExport, "name");
});

test("повторный запуск пропускает существующее (skipExisting)", () => {
    const { doc, schema } = setup();
    runWizard(doc, schema, CFG);
    const s2 = parseDomainSchema(doc).schema;
    const plan = planWizard(s2, CFG);
    assert.ok(plan.every((p) => p.exists), "все элементы уже есть");
    const res = runWizard(doc, s2, CFG);
    assert.equal(res.created, 0);
});

test("профиль «только список» не создаёт карточку и формы", () => {
    const { doc, schema } = setup();
    runWizard(doc, schema, { ...CFG, includeCard: false, includeActions: false, includeExchange: false });
    const s = parseDomainSchema(doc).schema;
    const ids = wizardIds("Vulnerability");
    assert.ok(s.views.some((v) => v.id === ids.list));
    assert.ok(!s.views.some((v) => v.id === ids.view));
    assert.equal(s.actions.length, 0);
});

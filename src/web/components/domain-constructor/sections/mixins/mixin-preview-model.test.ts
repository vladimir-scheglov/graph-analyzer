import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { buildMixinPreview } from "./mixin-preview-model";

const YAML = `id: test.example.com
type: domain
name: Test
version: '1'
entities:
  - id: Target
    attributes:
      - id: name
        dataType: String
  - id: Source
    attributes:
      - id: title
        dataType: String
views:
  - id: TargetForm
    type: entity
    entity: Target
    views:
      - id: panels_target
        type: panel
        tabs:
          - tab: tabs_main
    groups:
      - id: tabs_main
        type: tab
        components:
          - widget: editors_name
    widgets:
      - id: editors_name
        type: attribute
        attribute: name
  - id: SourceForm
    type: entity
    entity: Source
    groups:
      - id: tabs_extra
        type: tab
        components:
          - widget: editors_title
    widgets:
      - id: editors_title
        type: attribute
        attribute: title
mixins:
  - id: extraMixin
    type: view
    entity: Target
    views:
      - id: panelView
        type: panel
        fromView: SourceForm
        to:
          panel: panels_target
        change:
          add:
            tabs:
              tabs:
                - tab: tabs_extra
              position:
                type: end
`;

function setup() {
    const doc = new YamlDocument(YAML);
    const schema = parseDomainSchema(doc).schema;
    return { doc, schema, mixin: schema.mixins[0] };
}

test("предпросмотр: вкладка примеси добавлена и помечена для подсветки", () => {
    const { doc, schema, mixin } = setup();
    const res = buildMixinPreview(doc, schema, mixin);
    assert.ok(res.ok, res.error);
    assert.equal(res.viewId, "TargetForm");
    assert.ok(res.mixinIds.has("tabs_extra"), "id вкладки примеси в наборе подсветки");
    assert.ok(res.parts.some((p) => p.kind === "tab" && p.ref === "tabs_extra"));
    // вкладка добавлена в карточку панели
    const card = (res.doc!.get(["views", 0, "views"]) as any[])[0];
    assert.ok(card.tabs.some((t: any) => t.tab === "tabs_extra"));
});

test("предпросмотр: структура источника скопирована в целевое представление", () => {
    const { doc, schema, mixin } = setup();
    const res = buildMixinPreview(doc, schema, mixin);
    assert.ok(res.ok);
    const groups = res.doc!.get(["views", 0, "groups"]) as any[];
    const widgets = res.doc!.get(["views", 0, "widgets"]) as any[];
    assert.ok(groups.some((g) => g.id === "tabs_extra"), "группа-вкладка источника скопирована");
    assert.ok(widgets.some((w) => w.id === "editors_title"), "виджет источника скопирован");
    // исходный документ не изменён
    assert.ok(!(doc.get(["views", 0, "groups"]) as any[]).some((g) => g.id === "tabs_extra"));
});

test("предпросмотр: без целевой сущности — ошибка", () => {
    const { doc, schema, mixin } = setup();
    const res = buildMixinPreview(doc, schema, { ...mixin, entity: "" } as any);
    assert.ok(!res.ok);
    assert.ok(res.error);
});

test("предпросмотр: без добавлений — ошибка", () => {
    const { doc, schema, mixin } = setup();
    const empty = { ...mixin, views: [{ id: "panelView", type: "panel", to: { panel: "panels_target" }, change: { add: {} } }] } as any;
    const res = buildMixinPreview(doc, schema, empty);
    assert.ok(!res.ok);
});

test("кросс-доменно: форма цели в другом домене находится, структура источника копируется", () => {
    // Домен-цель B: форма сущности Target.
    const docB = new YamlDocument(`id: domainb.example.com
type: domain
name: B
version: '1'
entities:
  - id: Target
    attributes:
      - id: name
        dataType: String
views:
  - id: TargetForm
    type: entity
    entity: Target
    views:
      - id: panels_target
        type: panel
        tabs:
          - tab: tabs_main
    groups:
      - id: tabs_main
        type: tab
        components:
          - widget: editors_name
    widgets:
      - id: editors_name
        type: attribute
        attribute: name
`);
    const schemaB = parseDomainSchema(docB).schema;
    // Домен-источник A (текущий): форма Source с вкладкой tabs_extra.
    const { schema: schemaA } = setup();
    const mixin = {
        id: "crossMixin", type: "view", entity: "domainb.example.com/Target",
        views: [{
            id: "panelView", type: "panel", fromView: "SourceForm",
            to: { panel: "panels_target" },
            change: { add: { tabs: { tabs: [{ tab: "tabs_extra" }], position: { type: "end" } } } },
        }],
    } as any;
    const res = buildMixinPreview(docB, schemaB, mixin, schemaA);
    assert.ok(res.ok, res.error);
    assert.equal(res.viewId, "TargetForm");
    assert.ok(res.mixinIds.has("tabs_extra"));
    const groups = res.doc!.get(["views", 0, "groups"]) as any[];
    assert.ok(groups.some((g) => g.id === "tabs_extra"), "вкладка из домена-источника скопирована в домен-цель");
});

test("списочная примесь: колонки и панель действий источника вливаются в целевой список", () => {
    const doc = new YamlDocument(`id: test.example.com
type: domain
name: Test
version: '1'
entities:
  - id: Target
    attributes:
      - id: name
        dataType: String
  - id: Source
    attributes:
      - id: title
        dataType: String
      - id: extra
        dataType: String
views:
  - id: lists_target
    type: list
    source:
      type: operational
      entity: Target
    table:
      columns:
        - id: name
          attribute: name
  - id: lists_source
    type: list
    source:
      type: operational
      entity: Source
    actionPanel:
      - widget: wCreate
    table:
      columns:
        - id: title
          attribute: title
        - id: extra
          attribute: extra
mixins:
  - id: listMixin
    type: view
    entity: Target
    views:
      - id: listView
        type: list
        to:
          list: lists_target
        change:
          add:
            list: lists_source
`);
    const schema = parseDomainSchema(doc).schema;
    const res = buildMixinPreview(doc, schema, schema.mixins[0]);
    assert.ok(res.ok, res.error);
    assert.equal(res.listId, "lists_target");
    assert.ok(res.mixinIds.has("title") && res.mixinIds.has("extra"), "колонки источника помечены");
    assert.ok(res.mixinIds.has("wcreate"), "виджет панели действий помечен");
    const target = (res.doc!.get(["views"]) as any[]).find((v) => v.id === "lists_target");
    const colIds = target.table.columns.map((c: any) => c.id);
    assert.deepEqual(colIds, ["name", "title", "extra"], "колонки источника добавлены к целевым");
    assert.ok(target.actionPanel.some((p: any) => p.widget === "wCreate"));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { buildModelIndex } from "../../../../../core/analyzer/model-builder";
import {
  applyUiKit, defaultUiKitDraft, entityLinkageCandidates, planUiKit, uiKitToYaml,
} from "./entity-ui-kit";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Audit
    name: Аудит
    label: '{name}'
    attributes:
      - id: name
        name: Наименование
        dataType: String
        constraints:
          - kind: required
      - id: identifier
        name: Идентификатор
        dataType: Identifier
      - id: status
        name: Статус
        dataType: String
      - id: startDate
        name: Начало
        dataType: Timestamp
    sorting:
      - id: sorting_name
        name: По наименованию
        by:
          - attribute: name
            direction: asc
      - id: sorting_status
        name: По статусу
        by:
          - attribute: status
            direction: asc
    searching:
      - id: searching.name
        name: Поиск
        attribute: name
  - id: Issue
    name: Замечание
    attributes:
      - id: name
        name: Наименование
        dataType: String
linkages:
  - id: Audits_Issues
    name: Замечания
    type: one_to_many
    side1: Audit
    side2: Issue
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema, modelIndex: {} as any };
}

test("кандидаты связей: сторона и целевая сущность определяются", () => {
  const { schema, modelIndex } = setup();
  const tabs = entityLinkageCandidates(schema, modelIndex, "Audit");
  assert.equal(tabs.length, 1);
  assert.equal(tabs[0].linkage, "Audits_Issues");
  assert.equal(tabs[0].side, 2);
  assert.equal(tabs[0].otherEntity, "Issue");
});

test("draft по умолчанию: обязательный атрибут в форме, связь-вкладка включена", () => {
  const { schema, modelIndex } = setup();
  const draft = defaultUiKitDraft(schema, modelIndex, "Audit");
  assert.ok(draft.formAttrs.includes("name"));
  assert.ok(draft.linkageTabs.some((t) => t.linkage === "Audits_Issues" && t.enabled));
  assert.equal(draft.createListView, true);
});

test("план: действия, карточки panel/modal, группы form/block/tab, виджет связи", () => {
  const { doc, schema, modelIndex } = setup();
  const draft = defaultUiKitDraft(schema, modelIndex, "Audit");
  const plan = planUiKit(schema, modelIndex, doc, draft);
  assert.deepEqual(plan.issues.filter((i) => i.severity === "error"), []);
  const roles = plan.actions.map((a) => a.role);
  for (const r of ["create", "edit", "open", "remove", "bulkRemove"]) assert.ok(roles.includes(r as any), r);
  assert.ok(plan.cards.some((c) => c.type === "panel" && !c.exists));
  assert.ok(plan.cards.some((c) => c.type === "modal" && !c.exists));
  assert.ok(plan.groups.some((g) => g.type === "form" && g.purpose === "Форма создания"));
  assert.ok(plan.groups.some((g) => g.type === "tab"));
  assert.ok(plan.linkageWidgets.some((w) => w.linkage === "Audits_Issues"));
  // menu карточки panel содержит edit/remove
  const panel = plan.cards.find((c) => c.type === "panel")!;
  assert.ok(panel.menu.length >= 1);
  assert.ok(plan.list?.create);
});

test("применение: форма с виджетами/группами/карточками и список с sortingBy/filter/paging/row_click", () => {
  const { doc, schema, modelIndex } = setup();
  const draft = defaultUiKitDraft(schema, modelIndex, "Audit");
  const plan = planUiKit(schema, modelIndex, doc, draft);
  const res = applyUiKit(doc, draft, plan, schema, modelIndex);
  assert.ok(res.actions >= 5);
  assert.ok(res.cards >= 2);
  assert.ok(res.groups >= 2);

  const after = parseDomainSchema(doc).schema;
  const ev = (after.views as any[]).find((v) => v.type === "entity" && v.entity === "Audit");
  assert.ok(ev, "форма сущности создана");
  assert.ok(ev.widgets.some((w: any) => w.type === "attribute" && w.attribute === "name"));
  assert.ok(ev.widgets.some((w: any) => w.type === "linkage" && w.linkage === "Audits_Issues" && w.control?.type === "table"));
  assert.ok(ev.widgets.some((w: any) => w.type === "action"));
  assert.ok(ev.groups.some((g: any) => g.type === "form"));
  assert.ok(ev.groups.some((g: any) => g.type === "tab"));
  assert.ok(ev.views.some((c: any) => c.type === "panel" && Array.isArray(c.tabs) && c.tabs.length));
  assert.ok(ev.views.some((c: any) => c.type === "modal" && c.form));
  assert.ok(Array.isArray(ev.actionPanel) && ev.actionPanel.length);

  const lv = (after.views as any[]).find((v) => v.type === "list");
  assert.ok(lv, "список создан");
  assert.ok(lv.table.sortingBy?.columns?.length, "sortingBy из sorting сущности");
  assert.ok(lv.table.filter?.attributes?.use?.length, "filter.attributes");
  assert.ok(lv.table.paging?.sizes?.length, "paging");
  assert.ok(lv.table.actions?.some((a: any) => a.type === "row_click"), "row_click");
  assert.ok(Array.isArray(lv.actionPanel) && lv.actionPanel.length);
});

test("ошибка: обязательный атрибут не в форме создания", () => {
  const { doc, schema, modelIndex } = setup();
  const draft = defaultUiKitDraft(schema, modelIndex, "Audit");
  draft.formAttrs = draft.formAttrs.filter((a) => a !== "name");
  const plan = planUiKit(schema, modelIndex, doc, draft);
  assert.ok(plan.issues.some((i) => i.severity === "error" && i.message.includes("Обязательные")));
});

test("YAML-превью содержит форму, список и действия", () => {
  const { doc, schema, modelIndex } = setup();
  const draft = defaultUiKitDraft(schema, modelIndex, "Audit");
  const plan = planUiKit(schema, modelIndex, doc, draft);
  const yaml = uiKitToYaml(plan, draft, schema, modelIndex);
  assert.ok(yaml.includes("type: entity"));
  assert.ok(yaml.includes("type: list"));
  assert.ok(yaml.includes("действия"));
});

test("page: block+actionPanel+menuItem, меню создаётся, open_page=view+operation, без ошибок линтера", () => {
  const { doc, schema, modelIndex } = setup();
  const draft = defaultUiKitDraft(schema, modelIndex, "Audit");
  draft.openPage = true;
  draft.createPage = true;
  const plan = planUiKit(schema, modelIndex, doc, draft);

  const page = plan.cards.find((c) => c.type === "page" && !c.exists)!;
  assert.ok(page, "page-карточка запланирована");
  assert.ok(page.block, "page использует block-группу");
  assert.equal(page.tabs.length, 0, "page не содержит tabs (block и tabs взаимоисключающие)");
  assert.ok(page.menuItem, "page.menuItem задан");
  assert.ok(page.actionPanel.length, "page.actionPanel непуст");
  assert.ok(plan.menu?.createRoot, "меню создаётся");
  assert.equal(plan.menu!.menuItemId, page.menuItem);

  const openPage = plan.actions.find((a) => a.role === "openPage")!;
  assert.equal(openPage.extra.view, page.id, "open_page ссылается на page через view");
  assert.equal(openPage.extra.operation, "view", "open_page.operation задан");
  assert.equal((openPage.extra as any).page, undefined, "невалидное поле page не пишется");

  applyUiKit(doc, draft, plan, schema, modelIndex);
  const after = parseDomainSchema(doc).schema;
  const ev = (after.views as any[]).find((v) => v.type === "entity" && v.entity === "Audit");
  const pageView = ev.views.find((c: any) => c.type === "page");
  assert.ok(pageView.block, "page.block в YAML");
  assert.ok(pageView.menuItem, "page.menuItem в YAML");
  assert.ok(Array.isArray(pageView.actionPanel) && pageView.actionPanel.length, "page.actionPanel в YAML");
  assert.ok(!pageView.tabs, "page.tabs отсутствует");
  const menus = after.menus as any[];
  assert.ok(menus?.some((m) => m.items?.some((it: any) => it.id === pageView.menuItem && it.view)), "пункт меню ведёт на список");

  // Полный индекс + линтер: специфичные ошибки page/open_page отсутствуют.
  const rawData = (doc.doc as any).toJS();
  const index = buildModelIndex([{ id: "test.example.com", name: "Test", version: "1", author: "", tags: [], rawData }]);
  const bad = new Set([
    "view/page-tab-unknown", "view/page-menu-item-missing", "view/page-menu-item-unknown",
    "required/action-view", "required/action-operation", "action/open-page-view-missing",
    "action/open-page-view-invalid", "view/page-block-unknown",
  ]);
  const issues = index.lint.lintReport.issues.filter((i) => bad.has(i.ruleId));
  assert.deepEqual(issues.map((i) => `${i.ruleId}: ${i.message}`), []);
});

test("openPage без createPage: page-карточка создаётся, у действия есть view", () => {
  const { doc, schema, modelIndex } = setup();
  const draft = defaultUiKitDraft(schema, modelIndex, "Audit");
  draft.openPage = true;
  draft.createPage = false; // тумблер карточки выключен, но действие запрошено
  const plan = planUiKit(schema, modelIndex, doc, draft);
  const page = plan.cards.find((c) => c.type === "page" && !c.exists);
  assert.ok(page, "page-карточка создана несмотря на createPage=false");
  const openPage = plan.actions.find((a) => a.role === "openPage")!;
  assert.equal(openPage.extra.view, page!.id, "действие ссылается на page через view");
  applyUiKit(doc, draft, plan, schema, modelIndex);
  const rawData = (doc.doc as any).toJS();
  const index = buildModelIndex([{ id: "test.example.com", name: "Test", version: "1", author: "", tags: [], rawData }]);
  const bad = new Set(["required/action-view", "action/open-page-view-missing", "action/open-page-view-invalid"]);
  const issues = index.lint.lintReport.issues.filter((i) => bad.has(i.ruleId));
  assert.deepEqual(issues.map((i) => `${i.ruleId}: ${i.message}`), []);
});

test("page без связей у сущности (сценарий Sdsds): panel.tabs=tab-группа, линтер чист", () => {
  const minimal = `id: projects.rvision.ru
type: domain
version: 0.1.0
name: Projects
entities:
  - id: Sdsds
    name: sdsds
    label: '{name}'
    attributes:
      - id: name
        dataType: String
        name: Название
        constraints:
          - kind: required
      - id: description
        dataType: Text
        name: Описание
`;
  const doc = new YamlDocument(minimal);
  const schema = parseDomainSchema(doc).schema;
  const modelIndex = {} as any;
  const draft = defaultUiKitDraft(schema, modelIndex, "Sdsds");
  draft.openPage = true;
  draft.createPage = true;
  const plan = planUiKit(schema, modelIndex, doc, draft);
  assert.deepEqual(plan.issues.filter((i) => i.severity === "error"), []);
  const panel = plan.cards.find((c) => c.type === "panel" && !c.exists)!;
  assert.ok(panel.tabs.length >= 1, "panel.tabs непуст");
  // все tabs панели ссылаются на группы type: tab
  for (const t of panel.tabs) {
    assert.ok(plan.groups.some((g) => g.id === t && g.type === "tab"), `tab ${t} — группа type: tab`);
  }
  applyUiKit(doc, draft, plan, schema, modelIndex);
  const rawData = (doc.doc as any).toJS();
  const index = buildModelIndex([{ id: "projects.rvision.ru", name: "Projects", version: "0.1.0", author: "", tags: [], rawData }]);
  const bad = new Set([
    "view/page-tab-unknown", "view/page-menu-item-missing", "view/page-menu-item-unknown",
    "required/action-view", "required/action-operation", "action/open-page-view-missing",
    "action/open-page-view-invalid", "view/page-block-unknown", "required/view-panel-tabs",
  ]);
  const issues = index.lint.lintReport.issues.filter((i) => bad.has(i.ruleId));
  assert.deepEqual(issues.map((i) => `${i.ruleId}: ${i.message}`), []);
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import {
  addMixin, addMixinView, addNestedAddItem, addReplaceItem, duplicateMixin,
  findMixinUsages, removeNestedAddItem, renameMixin, setMixinType,
  setMixinViewMode, setNestedAddPosition, validateMixinId,
} from "./mixins-handlers";
import { validateMixin } from "./mixin-validation";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Asset
    name: Актив
    attributes: []
  - id: Comment
    name: Комментарий
    attributes: []
linkages:
  - id: assetComments
    type: 1_n
    side1: Asset
    side2: Comment
views:
  - id: assetCard
    type: entity
    entity: Asset
    widgets:
      - id: wName
        type: attribute
        attribute: name
    groups:
      - id: gMain
        type: tab
    views:
      - id: assetPanel
        type: panel
    mixins:
      - id: attach1
        mixinFqid: commentsMixin
        entityFqid: Comment
mixins:
  - id: commentsMixin
    type: linkage
    linkage: assetComments
    entity:
      from: Comment
      to: Asset
    views: []
`;

function setup() {
  const doc = new YamlDocument(YAML);
  const schema = parseDomainSchema(doc).schema;
  return { doc, schema };
}

test("addMixin не пишет пустые ссылки", () => {
  const { doc } = setup();
  addMixin(doc, { id: "newMixin", type: "view" });
  const raw = doc.get(["mixins", 1]) as any;
  assert.equal(raw.linkage, undefined);
  assert.equal(raw.entity, undefined);
  assert.equal(raw.useForChild, true);
});

test("вложенные add-группы: tabs/menu/actionPanel с position", () => {
  const { doc } = setup();
  addMixinView(doc, "commentsMixin", "panel");
  addNestedAddItem(doc, "commentsMixin", 0, "tabs", { tab: "gMain", label: "Комментарии" });
  assert.deepEqual(doc.get(["mixins", 0, "views", 0, "change", "add", "tabs", "tabs"]), [
    { tab: "gMain", label: "Комментарии" },
  ]);
  setNestedAddPosition(doc, "commentsMixin", 0, "tabs", { type: "after", after: "gMain" });
  assert.deepEqual(doc.get(["mixins", 0, "views", 0, "change", "add", "tabs", "position"]), {
    type: "after", after: "gMain",
  });
  removeNestedAddItem(doc, "commentsMixin", 0, "tabs", 0);
  assert.equal(doc.get(["mixins", 0, "views", 0, "change", "add", "tabs"]), undefined);
});

test("change и replace взаимоисключающие", () => {
  const { doc } = setup();
  addMixinView(doc, "commentsMixin", "form");
  setMixinViewMode(doc, "commentsMixin", 0, "replace");
  assert.equal(doc.get(["mixins", 0, "views", 0, "change"]), undefined);
  addReplaceItem(doc, "commentsMixin", 0, "components", { widget: "wName" });
  assert.deepEqual(doc.get(["mixins", 0, "views", 0, "replace", "components"]), [{ widget: "wName" }]);
  setMixinViewMode(doc, "commentsMixin", 0, "change");
  assert.equal(doc.get(["mixins", 0, "views", 0, "replace"]), undefined);
});

test("renameMixin обновляет подключения в представлениях", () => {
  const { doc } = setup();
  const n = renameMixin(doc, "commentsMixin", "commentsV2", "test.example.com");
  assert.equal(n, 1);
  assert.equal(doc.get(["views", 0, "mixins", 0, "mixinFqid"]), "commentsV2");
  const usages = findMixinUsages(parseDomainSchema(doc).schema, "commentsV2");
  assert.equal(usages.length, 1);
  assert.equal(usages[0].viewId, "assetCard");
});

test("duplicateMixin и setMixinType", () => {
  const { doc } = setup();
  const nid = duplicateMixin(doc, "commentsMixin");
  assert.equal(nid, "commentsMixinCopy");
  setMixinType(doc, nid, "view");
  const raw = doc.get(["mixins", 1]) as any;
  assert.equal(raw.type, "view");
  assert.equal(raw.entity, "Asset");
  assert.equal(raw.linkage, undefined);
  setMixinType(doc, nid, "linkage");
  const raw2 = doc.get(["mixins", 1]) as any;
  assert.deepEqual(raw2.entity, { to: "Asset" });
});

test("валидация: сторона 1 для 1_n, change XOR replace, to и fromView", () => {
  const { doc, schema } = setup();
  // правильная примесь: from = Comment, но side1 = Asset → ошибка стороны
  let issues = validateMixin(schema, schema.mixins[0], ["commentsMixin"]);
  assert.ok(issues.some((i) => i.message.includes("стороны 1")));

  // view-примесь без fromView и to
  addMixin(doc, { id: "viewMixin", type: "view" });
  addMixinView(doc, "viewMixin", "tab");
  const s2 = parseDomainSchema(doc).schema;
  issues = validateMixin(s2, s2.mixins[1], s2.mixins.map((m) => m.id));
  assert.ok(issues.some((i) => i.message.includes("entity")));
  assert.ok(issues.some((i) => i.message.includes("to.tab")));
  assert.ok(issues.some((i) => i.message.includes("fromView")));

  assert.equal(validateMixinId("commentsMixin"), null);
  assert.ok(validateMixinId("a".repeat(31)));
});

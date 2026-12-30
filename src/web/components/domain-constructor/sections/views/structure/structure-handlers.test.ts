import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../../yaml/document";
import { resolveView } from "./structure-model";
import { fixMissingAttribute } from "./structure-handlers";
import { addCard } from "../views-handlers";

const YAML = `id: test.example.com
type: domain
views:
  - id: viewAudit
    type: entity
    entity: Audit
    widgets: []
    views: []
entities:
  - id: Audit
    attributes:
      - id: name
        dataType: String
`;

test("fixMissingAttribute исполняется вне React-рендера без Invalid hook call", () => {
    const doc = new YamlDocument(YAML);
    addCard(doc, "viewAudit", "panel");
    const rv = resolveView(doc, "viewAudit", "test.example.com", {});
    const cardId = [...rv.cards.keys()][0];
    assert.ok(cardId, "карточка создана");

    // До фикса: useMemo внутри хендлера → Invalid hook call при каждом вызове.
    const widgetId = fixMissingAttribute(
        doc, "viewAudit", cardId, "name", "test.example.com", {},
    );
    assert.ok(widgetId, "виджет атрибута создан");

    const groups = doc.get(["views", 0, "groups"]) as any[];
    const inForm = groups.some(
        (g) => Array.isArray(g?.components)
            && g.components.some((c: any) => c?.widget === widgetId),
    );
    assert.ok(inForm, "виджет добавлен в форму карточки");
});

test("fixMissingAttribute идемпотентен: повторный вызов переиспользует виджет", () => {
    const doc = new YamlDocument(YAML);
    addCard(doc, "viewAudit", "panel");
    const rv = resolveView(doc, "viewAudit", "test.example.com", {});
    const cardId = [...rv.cards.keys()][0];

    const w1 = fixMissingAttribute(doc, "viewAudit", cardId, "name", "test.example.com", {});
    const w2 = fixMissingAttribute(doc, "viewAudit", cardId, "name", "test.example.com", {});
    assert.equal(w1, w2);

    const widgets = doc.get(["views", 0, "widgets"]) as any[];
    assert.equal(
        widgets.filter((w) => w?.type === "attribute" && w?.attribute === "name").length,
        1,
        "дубль виджета не создан",
    );
});
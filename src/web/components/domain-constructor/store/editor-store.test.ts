import { test } from "node:test";
import assert from "node:assert/strict";

(globalThis as any).window = {
  setTimeout: (fn: any, ms: number) => setTimeout(fn, ms),
  clearTimeout: (id: any) => clearTimeout(id),
};

import { useEditorStore } from "./editor-store";
import { addSortingRule } from "../sections/entities/entity-handlers";

const YAML = `id: test.example.com
type: domain
version: 1.0.0
name: Test
entities:
  - id: Asset
    name: Актив
    attributes:
      - id: name
        dataType: String
`;

function setup() {
  useEditorStore.getState().init({
    yaml: YAML,
    modelIndex: { generatedAt: "x" } as any,
    onYamlChange: () => {},
  });
}

test("commit наполняет undoStack; undo/redo восстанавливают состояние", () => {
  setup();
  const s = () => useEditorStore.getState();
  assert.equal(s().undoStack.length, 0);

  s().commit((d) => addSortingRule(d, "Asset"));
  assert.equal(s().undoStack.length, 1);
  assert.equal(s().schema.entities[0].sorting?.length, 1);
  assert.equal(s().redoStack.length, 0);

  s().undo();
  assert.equal(s().schema.entities[0].sorting, undefined);
  assert.equal(s().redoStack.length, 1);
  assert.equal(s().undoStack.length, 0);

  s().redo();
  assert.equal(s().schema.entities[0].sorting?.length, 1);
  assert.equal(s().undoStack.length, 1);
  assert.equal(s().redoStack.length, 0);
});

test("история переходов: select/setActiveTab пишут navBack, goBack/goForward восстанавливают", async () => {
  setup();
  const s = () => useEditorStore.getState();
  assert.equal(s().navBack.length, 0);
  assert.equal(s().navForward.length, 0);

  s().select("entity:Asset");
  await Promise.resolve(); // flush microtask noteNavigation
  assert.equal(s().navBack.length, 1);
  assert.deepEqual(s().navBack[0], { tab: "entities", key: null });

  // Кросс-навигация select+setActiveTab в одном тике — одна запись.
  s().select("view:AssetCard");
  s().setActiveTab("views");
  await Promise.resolve();
  assert.equal(s().navBack.length, 2);
  assert.deepEqual(s().navBack[1], { tab: "entities", key: "entity:Asset" });
  assert.equal(s().activeTab, "views");

  s().goBack();
  assert.equal(s().activeTab, "entities");
  assert.equal(s().selectionKey, "entity:Asset");
  assert.equal(s().navForward.length, 1);
  assert.equal(s().navBack.length, 1);

  s().goForward();
  assert.equal(s().activeTab, "views");
  assert.equal(s().selectionKey, "view:AssetCard");
  assert.equal(s().navForward.length, 0);
  assert.equal(s().navBack.length, 2);
});

test("история переходов: no-op select, снятие выделения и под-вкладки не пишутся; init сбрасывает", async () => {
  setup();
  const s = () => useEditorStore.getState();

  s().select("entity:Asset");
  await Promise.resolve();
  s().select("entity:Asset"); // тот же ключ
  s().select("entity:Asset/attribute:name"); // под-вкладка того же элемента
  await Promise.resolve();
  assert.equal(s().navBack.length, 1);

  s().select(null); // снятие выделения — не переход
  await Promise.resolve();
  assert.equal(s().navBack.length, 1);

  // Новый переход после goBack сбрасывает forward.
  s().select("entity:Asset");
  await Promise.resolve();
  s().goBack();
  assert.equal(s().navForward.length, 1);
  s().setActiveTab("linkages");
  await Promise.resolve();
  assert.equal(s().navForward.length, 0);

  setup(); // переинициализация (другой файл/домен)
  assert.equal(s().navBack.length, 0);
  assert.equal(s().navForward.length, 0);
});

test("no-op commit не засоряет историю; новая правка сбрасывает redo", () => {
  setup();
  const s = () => useEditorStore.getState();
  s().commit(() => {});
  assert.equal(s().undoStack.length, 0);

  s().commit((d) => addSortingRule(d, "Asset"));
  s().undo();
  assert.equal(s().redoStack.length, 1);
  s().commit((d) => addSortingRule(d, "Asset"));
  assert.equal(s().redoStack.length, 0);
  assert.equal(s().undoStack.length, 1);
});

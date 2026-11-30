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

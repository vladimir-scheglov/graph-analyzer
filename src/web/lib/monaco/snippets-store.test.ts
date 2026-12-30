import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { SNIPPETS } from "./snippets-defs";
import {
  getEffectiveSnippets,
  getHiddenSnippets,
  hasUserSnippetChanges,
  saveSnippet,
  deleteSnippet,
  restoreSnippet,
  resetAllSnippets,
  subscribeSnippets,
  validateSnippet,
} from "./snippets-store";

// Шим localStorage для node (модуль переживает его отсутствие).
const lsData = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => lsData.get(k) ?? null,
  setItem: (k: string, v: string) => lsData.set(k, v),
  removeItem: (k: string) => lsData.delete(k),
};

beforeEach(() => {
  resetAllSnippets();
  lsData.clear();
});

const def = (prefix: string, body = "- id: ${1:x}") => ({
  prefix,
  description: `Описание ${prefix}`,
  contexts: ["entityList"],
  body,
});

test("создание своего сниппета + валидация", () => {
  assert.equal(saveSnippet(def("myentity")), null);
  const eff = getEffectiveSnippets();
  const mine = eff.find((s) => s.prefix === "myentity");
  assert.ok(mine);
  assert.equal(mine!.source, "custom");
  assert.ok(hasUserSnippetChanges());

  // дубликат префикса (свой и встроенный)
  assert.ok(saveSnippet(def("myentity")));
  assert.ok(saveSnippet(def(SNIPPETS[0].prefix)));
  // невалидные поля
  assert.ok(validateSnippet(def(""), undefined));
  assert.ok(validateSnippet(def("1bad"), undefined));
  assert.ok(validateSnippet(def("with space"), undefined));
  assert.ok(validateSnippet({ ...def("ok"), body: "  " }, undefined));
  assert.ok(validateSnippet({ ...def("ok"), contexts: [] }, undefined));
  assert.equal(validateSnippet(def("good"), undefined), null);
});

test("редактирование своего сниппета (в т.ч. переименование)", () => {
  saveSnippet(def("mysnip"));
  const target = { source: "custom" as const, originPrefix: "mysnip" };
  assert.equal(saveSnippet({ ...def("renamed"), body: "- id: ${1:y}" }, target), null);
  const eff = getEffectiveSnippets();
  assert.ok(!eff.some((s) => s.prefix === "mysnip"));
  const renamed = eff.find((s) => s.prefix === "renamed");
  assert.equal(renamed!.source, "custom");
  assert.equal(renamed!.body, "- id: ${1:y}");
  // повторное редактирование не плодит дубли
  saveSnippet(def("renamed"), { source: "custom", originPrefix: "renamed" });
  assert.equal(
    getEffectiveSnippets().filter((s) => s.prefix === "renamed").length,
    1,
  );
});

test("удаление своего сниппета", () => {
  saveSnippet(def("todelete"));
  deleteSnippet({ source: "custom", originPrefix: "todelete" });
  assert.ok(!getEffectiveSnippets().some((s) => s.prefix === "todelete"));
  assert.equal(getHiddenSnippets().length, 0);
});

test("удаление встроенного — скрытие, восстановление возвращает", () => {
  const builtin = SNIPPETS[0];
  deleteSnippet({ source: "builtin", originPrefix: builtin.prefix });
  assert.ok(!getEffectiveSnippets().some((s) => s.prefix === builtin.prefix));
  assert.ok(getHiddenSnippets().some((s) => s.prefix === builtin.prefix));
  restoreSnippet(builtin.prefix);
  const back = getEffectiveSnippets().find((s) => s.prefix === builtin.prefix);
  assert.equal(back!.source, "builtin");
  assert.equal(getHiddenSnippets().length, 0);
});

test("правка встроенного — override, восстановление сбрасывает", () => {
  const builtin = SNIPPETS[0];
  const target = { source: "builtin" as const, originPrefix: builtin.prefix };
  assert.equal(
    saveSnippet({ ...def(builtin.prefix), body: "- id: custom" }, target),
    null,
  );
  const edited = getEffectiveSnippets().find((s) => s.prefix === builtin.prefix);
  assert.equal(edited!.source, "modified");
  assert.equal(edited!.body, "- id: custom");
  // переименование встроенного при правке
  saveSnippet({ ...def("renamedbuiltin"), body: "- id: c" }, target);
  assert.ok(!getEffectiveSnippets().some((s) => s.prefix === builtin.prefix));
  assert.equal(
    getEffectiveSnippets().find((s) => s.prefix === "renamedbuiltin")!.source,
    "modified",
  );
  restoreSnippet(builtin.prefix);
  assert.equal(
    getEffectiveSnippets().find((s) => s.prefix === builtin.prefix)!.source,
    "builtin",
  );
});

test("resetAll возвращает исходный каталог", () => {
  saveSnippet(def("mine"));
  deleteSnippet({ source: "builtin", originPrefix: SNIPPETS[0].prefix });
  saveSnippet(def(SNIPPETS[1].prefix, "- id: ov"), {
    source: "builtin",
    originPrefix: SNIPPETS[1].prefix,
  });
  resetAllSnippets();
  assert.ok(!hasUserSnippetChanges());
  const eff = getEffectiveSnippets();
  assert.equal(eff.length, SNIPPETS.length);
  assert.ok(eff.every((s) => s.source === "builtin"));
});

test("персистентность в localStorage и подписка", () => {
  let calls = 0;
  const unsub = subscribeSnippets(() => calls++);
  saveSnippet(def("persisted"));
  assert.ok(calls > 0);
  const raw = lsData.get("domna-user-snippets-v1");
  assert.ok(raw);
  assert.ok(JSON.parse(raw!).custom.some((s: any) => s.prefix === "persisted"));
  unsub();
  const before = calls;
  saveSnippet(def("afterunsub"));
  assert.equal(calls, before);
});

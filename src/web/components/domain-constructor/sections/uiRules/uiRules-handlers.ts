import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { UiRuleContextData, UiRuleEffect, UiRuleTarget } from "../../types";
import { noteStructuralMutation } from "../../perf/fast-commit";
import { cleanRql } from "../dataRules/dataRules-model";

export type UiRuleObjectKind = "widgets" | "groups" | "columns";

/** Эффекты, которые реально поддерживает платформа (zod UiRule.rule.effect). */
export const PLATFORM_EFFECTS: UiRuleEffect[] = ["hidden", "show", "readonly", "editable"];

export const EFFECT_META: Record<string, {
  label: string; short: string; glyph: string; hue: string; hint: string; supported: boolean;
}> = {
  hidden: {
    label: "Скрыть", short: "hidden", glyph: "⊘", hue: "--ent-warning", supported: true,
    hint: "Скрывает виджеты, группы и колонки в интерфейсе. Парное правило show возвращает их обратно.",
  },
  show: {
    label: "Показать", short: "show", glyph: "◉", hue: "--ent-green", supported: true,
    hint: "Показывает объекты, игнорируя скрытие другими правилами (чёрный список).",
  },
  readonly: {
    label: "Только чтение", short: "readonly", glyph: "▣", hue: "--ent-blue", supported: true,
    hint: "Запрещает редактирование виджетов и колонок. Парное правило editable разрешает обратно.",
  },
  editable: {
    label: "Редактируемо", short: "editable", glyph: "✎", hue: "--ent-teal", supported: true,
    hint: "Разрешает редактирование, игнорируя readonly-правила.",
  },
  hiddenEmpty: {
    label: "Скрыть пустой", short: "hiddenEmpty", glyph: "⊘", hue: "--ent-faint", supported: false,
    hint: "Есть только в требованиях — платформа такой эффект не поддерживает.",
  },
  variant: {
    label: "Вариант (пресеты)", short: "variant", glyph: "◆", hue: "--ent-faint", supported: false,
    hint: "Есть только в требованиях — платформа такой эффект не поддерживает.",
  },
};

export const TARGET_META: Record<string, {
  label: string; short: string; glyph: string; hue: string; hint: string; supported: boolean;
}> = {
  entity_view: {
    label: "Карточка сущности", short: "entity_view", glyph: "◈", hue: "--ent-primary", supported: true,
    hint: "Виджеты и группы представления сущности (панель, модальное окно, страница).",
  },
  list_view: {
    label: "Список", short: "list_view", glyph: "☰", hue: "--ent-cyan", supported: true,
    hint: "Колонки таблицы и виджеты панели действий списочного представления.",
  },
  entity_widget: {
    label: "Вложенные структуры", short: "entity_widget", glyph: "▦", hue: "--ent-faint", supported: false,
    hint: "Платформа отклоняет схему с target: entity_widget («not supported yet»).",
  },
  entity_attribute: {
    label: "Атрибут (table/array)", short: "entity_attribute", glyph: "▤", hue: "--ent-faint", supported: false,
    hint: "Цель из требований к UI Rules; в текущей схеме платформы отсутствует.",
  },
};

export const OBJECT_KIND_META: Record<UiRuleObjectKind, { key: string; label: string; glyph: string; addLabel: string }> = {
  widgets: { key: "widget", label: "Виджеты", glyph: "▦", addLabel: "+ виджет…" },
  groups: { key: "group", label: "Группы", glyph: "⊞", addLabel: "+ группа…" },
  columns: { key: "column", label: "Колонки", glyph: "☰", addLabel: "+ колонка…" },
};

// ============ Поиск / CRUD ============

export function findUiRuleIndex(doc: YamlDocument, id: string): number {
  const arr = doc.get(["uiRules"]);
  if (!Array.isArray(arr)) return -1;
  return arr.findIndex((r: any) => r && r.id === id);
}

export function addUiRule(
  doc: YamlDocument,
  data: {
    id: string; target: UiRuleTarget; view: string;
    name?: string; effect?: UiRuleEffect; condition?: string | boolean;
  },
): void {
  const arr = doc.get(["uiRules"]);
  const idx = Array.isArray(arr) ? arr.length : 0;
  doc.set(["uiRules", idx], {
    id: data.id,
    ...(data.name ? { name: data.name } : {}),
    target: data.target,
    view: data.view,
    condition: data.condition ?? true,
    rule: { effect: data.effect ?? "hidden" },
  });
}

export function deleteUiRule(doc: YamlDocument, id: string): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["uiRules", idx] as any);
}

export function duplicateUiRule(doc: YamlDocument, id: string): string | null {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return null;
  const raw = doc.get(["uiRules", idx]) as Record<string, unknown> | undefined;
  if (!raw) return null;
  const arr = doc.get(["uiRules"]) as any[];
  const ids = new Set(arr.map((r) => r?.id).filter(Boolean));
  // DataDefinitionId: max 30 символов (zod) — обрезаем вместе с суффиксом.
  let nid = `${id}Copy`.slice(0, 30);
  let n = 2;
  while (ids.has(nid)) {
    const suffix = `Copy${n++}`;
    nid = id.slice(0, 30 - suffix.length) + suffix;
  }
  const node = doc.getNode(["uiRules", idx]) as { clone?: () => unknown } | undefined;
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  const seq = doc.getNode(["uiRules"]) as { items?: unknown[] } | undefined;
  if (seq?.items && node?.clone) {
    const cloned = node.clone() as any;
    if (cloned?.set) cloned.set("id", nid);
    seq.items.splice(idx + 1, 0, cloned);
    noteStructuralMutation(doc, ["uiRules"]);
  } else {
    doc.set(["uiRules", idx + 1], copy);
  }
  return nid;
}

/**
 * Копия правила для другого представления. Объекты фильтруются по списку
 * keep (те, что нашлись в целевом представлении); пустые массивы удаляются.
 */
export function duplicateUiRuleToView(
  doc: YamlDocument,
  id: string,
  newView: string,
  keep: { widgets?: string[]; groups?: string[]; columns?: string[] },
): string | null {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return null;
  const raw = doc.get(["uiRules", idx]) as Record<string, any> | undefined;
  if (!raw) return null;
  const arr = doc.get(["uiRules"]) as any[];
  const ids = new Set(arr.map((r) => r?.id).filter(Boolean));
  // DataDefinitionId: max 30 символов (zod) — обрезаем вместе с суффиксом.
  let nid = `${id}Copy`.slice(0, 30);
  let n = 2;
  while (ids.has(nid)) {
    const suffix = `Copy${n++}`;
    nid = id.slice(0, 30 - suffix.length) + suffix;
  }

  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, any>;
  copy.id = nid;
  copy.view = newView;
  const rule = (copy.rule ?? {}) as Record<string, any>;
  for (const kind of ["widgets", "groups", "columns"] as const) {
    const key = OBJECT_KIND_META[kind].key;
    const allowed = keep[kind];
    if (!Array.isArray(rule[kind])) continue;
    if (!allowed) { delete rule[kind]; continue; }
    const set = new Set(allowed);
    rule[kind] = rule[kind].filter((x: any) => set.has(x?.[key]));
    if (rule[kind].length === 0) delete rule[kind];
  }
  copy.rule = rule;
  doc.set(["uiRules", arr.length], copy);
  return nid;
}

export function renameUiRule(doc: YamlDocument, id: string, newId: string): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0 || id === newId) return;
  doc.set(["uiRules", idx, "id"], newId);
}

/** Порядок правил = приоритет: ниже в схеме — выше приоритет. */
export function moveUiRule(doc: YamlDocument, from: number, to: number): void {
  const seq = doc.getNode(["uiRules"]) as { items?: unknown[] } | undefined;
  if (!seq?.items) return;
  if (from === to || from < 0 || to < 0 || from >= seq.items.length || to >= seq.items.length) return;
  const [item] = seq.items.splice(from, 1);
  seq.items.splice(to, 0, item);
  noteStructuralMutation(doc, ["uiRules"]);
}

// ============ Поля верхнего уровня ============

export function updateUiRuleTop(
  doc: YamlDocument,
  id: string,
  field: "name" | "description" | "view",
  value: unknown,
): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(["uiRules", idx, field] as any);
  } else {
    doc.set(["uiRules", idx, field], value);
  }
}

export function setUiRuleTarget(doc: YamlDocument, id: string, target: UiRuleTarget): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  doc.set(["uiRules", idx, "target"], target);
  // Структурные ограничения платформы: groups запрещены для list_view,
  // columns допустимы только для list_view.
  if (target === "list_view") {
    doc.doc.deleteIn(["uiRules", idx, "rule", "groups"] as any);
  } else {
    doc.doc.deleteIn(["uiRules", idx, "rule", "columns"] as any);
  }
}

export function setUiRuleEffect(doc: YamlDocument, id: string, effect: UiRuleEffect): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  doc.set(["uiRules", idx, "rule", "effect"], effect);
}

export function setUiRuleCondition(doc: YamlDocument, id: string, value: string | boolean): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  if (typeof value === "boolean") {
    doc.set(["uiRules", idx, "condition"], value);
    return;
  }
  const cleaned = cleanRql(value).trim();
  doc.set(["uiRules", idx, "condition"], cleaned === "" || cleaned === "true" ? true : cleaned);
}

// ============ Контекст ============

function pruneContext(doc: YamlDocument, idx: number): void {
  const ctx = doc.get(["uiRules", idx, "context"]);
  if (!ctx || typeof ctx !== "object") return;
  const views = (ctx as any).views;
  if (Array.isArray(views) && views.length === 0) {
    doc.doc.deleteIn(["uiRules", idx, "context", "views"] as any);
  }
  const rest = doc.get(["uiRules", idx, "context"]);
  if (!rest || typeof rest !== "object" || Object.keys(rest as object).length === 0) {
    doc.doc.deleteIn(["uiRules", idx, "context"] as any);
  }
}

export function setUiRuleContextViews(doc: YamlDocument, id: string, views: string[]): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  const clean = views.map((v) => v.trim()).filter(Boolean);
  if (clean.length === 0) {
    doc.doc.deleteIn(["uiRules", idx, "context", "views"] as any);
  } else {
    doc.set(["uiRules", idx, "context", "views"], clean);
  }
  pruneContext(doc, idx);
}

export function setUiRuleContextData(doc: YamlDocument, id: string, data: UiRuleContextData | null): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  if (!data) {
    doc.doc.deleteIn(["uiRules", idx, "context", "data"] as any);
  } else {
    const value: Record<string, unknown> = { type: data.type };
    if (data.type === "entity" && data.entity) value.entity = data.entity;
    if (data.type === "linkage" && data.linkage) value.linkage = data.linkage;
    doc.set(["uiRules", idx, "context", "data"], value);
  }
  pruneContext(doc, idx);
}

// ============ Объекты правила (widgets / groups / columns) ============

export function addUiRuleObject(
  doc: YamlDocument, id: string, kind: UiRuleObjectKind, objectId: string,
): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0 || !objectId) return;
  const key = OBJECT_KIND_META[kind].key;
  const list = doc.get(["uiRules", idx, "rule", kind]);
  if (Array.isArray(list) && list.some((x: any) => x?.[key] === objectId)) return;
  const i = Array.isArray(list) ? list.length : 0;
  doc.set(["uiRules", idx, "rule", kind, i], { [key]: objectId });
}

export function removeUiRuleObject(doc: YamlDocument, id: string, kind: UiRuleObjectKind, i: number): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["uiRules", idx, "rule", kind, i] as any);
  const list = doc.get(["uiRules", idx, "rule", kind]);
  if (Array.isArray(list) && list.length === 0) {
    doc.doc.deleteIn(["uiRules", idx, "rule", kind] as any);
  }
}

export function moveUiRuleObject(
  doc: YamlDocument, id: string, kind: UiRuleObjectKind, from: number, to: number,
): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  const seq = doc.getNode(["uiRules", idx, "rule", kind]) as { items?: unknown[] } | undefined;
  if (!seq?.items) return;
  if (from === to || from < 0 || to < 0 || from >= seq.items.length || to >= seq.items.length) return;
  const [item] = seq.items.splice(from, 1);
  seq.items.splice(to, 0, item);
  noteStructuralMutation(doc, ["uiRules", idx]);
}

/** Пресеты пишутся объектами [{ preset: id }] — формат платформы. */
export function setObjectPresets(
  doc: YamlDocument, id: string, kind: UiRuleObjectKind, i: number, presets: string[],
): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  const clean = [...new Set(presets.filter(Boolean))];
  if (clean.length === 0) {
    doc.doc.deleteIn(["uiRules", idx, "rule", kind, i, "presets"] as any);
  } else {
    doc.set(["uiRules", idx, "rule", kind, i, "presets"], clean.map((preset) => ({ preset })));
  }
}

// ============ Неподдерживаемые поля ============

export type UiRuleLegacyField = "operations" | "presets" | "message" | "help";

export function removeUiRuleLegacyField(doc: YamlDocument, id: string, field: UiRuleLegacyField): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["uiRules", idx, "rule", field] as any);
}

export function removeWidgetNested(doc: YamlDocument, id: string, i: number): void {
  const idx = findUiRuleIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["uiRules", idx, "rule", "widgets", i, "nested"] as any);
}

// ============ Валидация ID / экспорт ============

export function validateUiRuleId(id: string): string | null {
  if (!id) return "ID обязателен";
  if (id.length > 30) return "Не более 30 символов (Data ID)";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
    return "Латинские буквы, цифры и _, начиная с буквы";
  }
  return null;
}

export function getEffectLabel(effect: string): string {
  return EFFECT_META[effect]?.label ?? effect;
}

export function getTargetLabel(target: string): string {
  return TARGET_META[target]?.label ?? target;
}

export function exportUiRuleYaml(doc: YamlDocument, id: string): string {
  const i = findUiRuleIndex(doc, id);
  if (i < 0) return "";
  const path: YamlPath = ["uiRules", i];
  const node = doc.getNode(path) as { clone?: () => unknown } | null | undefined;
  if (!node) return "";
  try {
    const clone = typeof node.clone === "function" ? node.clone() : node;
    return new Document(clone as never).toString({ lineWidth: 0, indent: 2 }).replace(/\s+$/, "");
  } catch {
    try {
      return new Document(doc.get(path) as never).toString({ lineWidth: 0, indent: 2 }).replace(/\s+$/, "");
    } catch {
      return "";
    }
  }
}

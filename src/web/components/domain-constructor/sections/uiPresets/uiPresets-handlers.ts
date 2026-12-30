import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";

export function findUiPresetIndex(doc: YamlDocument, id: string): number {
  const arr = doc.get(["uiPresets"]);
  if (!Array.isArray(arr)) return -1;
  return arr.findIndex((p: any) => p && p.id === id);
}

export function addUiPreset(
  doc: YamlDocument,
  data: { id: string; name?: string; props?: Record<string, unknown> },
): void {
  const arr = doc.get(["uiPresets"]);
  const idx = Array.isArray(arr) ? arr.length : 0;
  doc.set(["uiPresets", idx], {
    id: data.id,
    ...(data.name ? { name: data.name } : {}),
    props: data.props ?? {},
  });
}

export function deleteUiPreset(doc: YamlDocument, id: string): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["uiPresets", idx] as any);
}

export function duplicateUiPreset(doc: YamlDocument, id: string): string | null {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0) return null;
  const raw = doc.get(["uiPresets", idx]) as Record<string, unknown> | undefined;
  if (!raw) return null;
  const arr = doc.get(["uiPresets"]) as any[];
  const ids = new Set(arr.map((p) => p?.id).filter(Boolean));
  // DataDefinitionId: max 30 символов (zod) — обрезаем вместе с суффиксом.
  let nid = `${id}Copy`.slice(0, 30);
  let n = 2;
  while (ids.has(nid)) {
    const suffix = `Copy${n++}`;
    nid = id.slice(0, 30 - suffix.length) + suffix;
  }
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  doc.set(["uiPresets", arr.length], copy);
  return nid;
}

/** Переименование с обновлением ссылок в uiRules (widgets/groups/columns presets). */
export function renameUiPreset(doc: YamlDocument, id: string, newId: string): number {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0 || id === newId) return 0;
  doc.set(["uiPresets", idx, "id"], newId);
  let updated = 0;
  const rules = doc.get(["uiRules"]);
  if (!Array.isArray(rules)) return updated;
  rules.forEach((r: any, ri: number) => {
    for (const kind of ["widgets", "groups", "columns"]) {
      const items = r?.rule?.[kind];
      if (!Array.isArray(items)) continue;
      items.forEach((it: any, ii: number) => {
        const presets = it?.presets;
        if (!Array.isArray(presets)) return;
        presets.forEach((p: any, pi: number) => {
          const ref = typeof p === "string" ? p : p?.preset;
          if (ref !== id) return;
          if (typeof p === "string") {
            doc.set(["uiRules", ri, "rule", kind, ii, "presets", pi], newId);
          } else {
            doc.set(["uiRules", ri, "rule", kind, ii, "presets", pi, "preset"], newId);
          }
          updated++;
        });
      });
    }
  });
  return updated;
}

// ============ Свойства (props) ============

export function addPresetProp(doc: YamlDocument, id: string, key: string, value: unknown): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0 || !key) return;
  doc.set(["uiPresets", idx, "props", key], value);
}

export function removePresetProp(doc: YamlDocument, id: string, key: string): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["uiPresets", idx, "props", key] as any);
}

export function setPresetPropValue(doc: YamlDocument, id: string, key: string, value: unknown): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0) return;
  doc.set(["uiPresets", idx, "props", key], value);
}

/** Переименование ключа с сохранением порядка свойств. */
export function renamePresetProp(doc: YamlDocument, id: string, oldKey: string, newKey: string): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0 || !newKey || oldKey === newKey) return;
  const props = doc.get(["uiPresets", idx, "props"]);
  if (!props || typeof props !== "object" || Array.isArray(props)) return;
  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
    next[k === oldKey ? newKey : k] = v;
  }
  doc.set(["uiPresets", idx, "props"], next);
}

/** Замена props целиком (конвертация массива в объект, шаблоны). */
export function setPresetProps(doc: YamlDocument, id: string, props: Record<string, unknown>): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0) return;
  doc.set(["uiPresets", idx, "props"], props);
}

/** Конвертация props-массива (форма zod) в объект слиянием. */
export function convertPropsArrayToObject(doc: YamlDocument, id: string): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0) return;
  const props = doc.get(["uiPresets", idx, "props"]);
  if (!Array.isArray(props)) return;
  const merged: Record<string, unknown> = {};
  for (const item of props) {
    if (item && typeof item === "object") Object.assign(merged, item);
  }
  doc.set(["uiPresets", idx, "props"], merged);
}

export function removeUiPresetField(doc: YamlDocument, id: string, field: "name" | "description"): void {
  const idx = findUiPresetIndex(doc, id);
  if (idx < 0) return;
  doc.doc.deleteIn(["uiPresets", idx, field] as any);
}

// ============ Использования / валидация / экспорт ============

export interface PresetUsage {
  ruleId: string;
  ruleName?: string;
  kind: "widgets" | "groups" | "columns";
  objectId: string;
}

export function findPresetUsages(schema: DomainSchema, id: string): PresetUsage[] {
  const out: PresetUsage[] = [];
  for (const r of schema.uiRules ?? []) {
    for (const kind of ["widgets", "groups", "columns"] as const) {
      const key = kind === "widgets" ? "widget" : kind === "groups" ? "group" : "column";
      for (const it of (r as any)[kind] ?? []) {
        if ((it?.presets ?? []).includes(id)) {
          out.push({ ruleId: r.id, ruleName: r.name, kind, objectId: String(it?.[key] ?? "") });
        }
      }
    }
    // неподдерживаемые общие rule.presets — тоже показываем
    if ((r.presets ?? []).includes(id)) {
      out.push({ ruleId: r.id, ruleName: r.name, kind: "widgets", objectId: "(rule.presets)" });
    }
  }
  return out;
}

export function validateUiPresetId(id: string): string | null {
  if (!id) return "ID обязателен";
  if (id.length > 30) return "Не более 30 символов (Data ID)";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
    return "Латинские буквы, цифры и _, начиная с буквы";
  }
  return null;
}

export function exportUiPresetYaml(doc: YamlDocument, id: string): string {
  const i = findUiPresetIndex(doc, id);
  if (i < 0) return "";
  const path: YamlPath = ["uiPresets", i];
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

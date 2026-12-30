import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import { rewriteKeyRefs } from "../rename-refs";

/** Фактический YAML-ключ: платформа — counterColorPatterns, legacy — ед. ч. */
export function patternKey(doc: YamlDocument): string {
  if (Array.isArray(doc.get(["counterColorPatterns"]))) return "counterColorPatterns";
  if (Array.isArray(doc.get(["counterColorPattern"]))) return "counterColorPattern";
  return "counterColorPatterns";
}

export function findPatternIndex(doc: YamlDocument, id: string): number {
  const arr = doc.get([patternKey(doc)]);
  if (!Array.isArray(arr)) return -1;
  return arr.findIndex((p: any) => p && p.id === id);
}

export function addPattern(
  doc: YamlDocument,
  data: { id: string; red?: string; yellow?: string },
): void {
  const key = patternKey(doc);
  const arr = doc.get([key]);
  const idx = Array.isArray(arr) ? arr.length : 0;
  doc.set([key, idx], {
    id: data.id,
    red: data.red ?? "80%",
    yellow: data.yellow ?? "50%",
  });
}

export function updatePatternField(
  doc: YamlDocument,
  patternId: string,
  field: "red" | "yellow",
  value: string,
): void {
  const idx = findPatternIndex(doc, patternId);
  if (idx < 0) return;
  doc.set([patternKey(doc), idx, field], value);
}

export function deletePattern(doc: YamlDocument, patternId: string): void {
  const idx = findPatternIndex(doc, patternId);
  if (idx < 0) return;
  doc.doc.deleteIn([patternKey(doc), idx] as any);
}

export function duplicatePattern(doc: YamlDocument, id: string): string | null {
  const idx = findPatternIndex(doc, id);
  if (idx < 0) return null;
  const key = patternKey(doc);
  const raw = doc.get([key, idx]) as Record<string, unknown> | undefined;
  if (!raw) return null;
  const arr = doc.get([key]) as any[];
  const ids = new Set(arr.map((p) => p?.id).filter(Boolean));
  // id — DataFqid; держим ≤63 (MAX_FQID_LENGTH), обрезая вместе с суффиксом.
  let nid = `${id}Copy`.slice(0, 63);
  let n = 2;
  while (ids.has(nid)) {
    const suffix = `Copy${n++}`;
    nid = id.slice(0, 63 - suffix.length) + suffix;
  }
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  doc.set([key, arr.length], copy);
  return nid;
}

/**
 * Переименование с обновлением ссылок в виджетах и колонках представлений
 * (включая вложенные карточки) и в примеснях.
 */
export function renamePattern(doc: YamlDocument, id: string, newId: string): number {
  const idx = findPatternIndex(doc, id);
  if (idx < 0 || id === newId) return 0;
  doc.set([patternKey(doc), idx, "id"], newId);
  const domainId = String(doc.get(["id"]) ?? "");
  const oldFqid = `${domainId}/${id}`.toLowerCase();
  const newFqid = `${domainId}/${newId}`;
  const fixRef = (ref: string): string | null => {
    if (ref === id) return newId;
    if (ref.toLowerCase() === oldFqid) return newFqid;
    return null;
  };
  let updated = 0;
  updated += rewriteKeyRefs(doc, ["views"], ["counterColorPattern"], fixRef);
  updated += rewriteKeyRefs(doc, ["mixins"], ["counterColorPattern"], fixRef);
  return updated;
}

// ============ Использования / валидация / экспорт ============

export interface PatternUsage {
  viewId: string;
  viewLabel?: string;
  kind: "widget" | "column";
  elementId: string;
  /** Секция владельца; по умолчанию views (обратная совместимость). */
  section?: "views" | "mixins";
}

export function findPatternUsages(schema: DomainSchema, id: string): PatternUsage[] {
  const out: PatternUsage[] = [];
  const fqid = `${schema.metadata.id}/${id}`.toLowerCase();
  const match = (ref: unknown): boolean =>
    typeof ref === "string" && (ref === id || ref.toLowerCase() === fqid);
  const scan = (
    node: any,
    topId: string,
    topLabel: string | undefined,
    section: "views" | "mixins",
  ): void => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((n) => scan(n, topId, topLabel, section));
      return;
    }
    for (const w of node.widgets ?? []) {
      if (match(w?.counterColorPattern)) {
        out.push({ viewId: topId, viewLabel: topLabel, kind: "widget", elementId: String(w?.id ?? ""), section });
      }
    }
    for (const c of node.table?.columns ?? []) {
      if (match(c?.counterColorPattern)) {
        out.push({ viewId: topId, viewLabel: topLabel, kind: "column", elementId: String(c?.id ?? ""), section });
      }
    }
    // Рекурсия по всем вложенным объектам: вложенные карточки views[].views[],
    // mixin-views, change.add/replace и т.п.
    for (const v of Object.values(node)) {
      if (v && typeof v === "object") scan(v, topId, topLabel, section);
    }
  };
  for (const v of schema.views ?? []) scan(v, v.id, v.label, "views");
  for (const m of (schema as any).mixins ?? []) scan(m, m.id, m.name, "mixins");
  return out;
}

export function validatePatternId(id: string): string | null {
  if (!id) return "ID обязателен";
  if (id.length > 30) return "Не более 30 символов (Data ID)";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
    return "Латинские буквы, цифры и _, начиная с буквы";
  }
  return null;
}

export function exportPatternYaml(doc: YamlDocument, id: string): string {
  const i = findPatternIndex(doc, id);
  if (i < 0) return "";
  const path: YamlPath = [patternKey(doc), i];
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

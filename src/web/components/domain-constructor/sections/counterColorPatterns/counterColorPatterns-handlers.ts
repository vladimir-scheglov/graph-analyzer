import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";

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
  let nid = `${id}Copy`;
  let n = 2;
  while (ids.has(nid)) nid = `${id}Copy${n++}`;
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  doc.set([key, arr.length], copy);
  return nid;
}

/** Переименование с обновлением ссылок в виджетах и колонках представлений. */
export function renamePattern(doc: YamlDocument, id: string, newId: string): number {
  const idx = findPatternIndex(doc, id);
  if (idx < 0 || id === newId) return 0;
  doc.set([patternKey(doc), idx, "id"], newId);
  const domainId = String(doc.get(["id"]) ?? "");
  const oldFqid = `${domainId}/${id}`.toLowerCase();
  const newFqid = `${domainId}/${newId}`;
  let updated = 0;
  const views = doc.get(["views"]);
  if (!Array.isArray(views)) return updated;
  const fixRef = (ref: unknown): string | null => {
    if (typeof ref !== "string") return null;
    if (ref === id) return newId;
    if (ref.toLowerCase() === oldFqid) return newFqid;
    return null;
  };
  views.forEach((v: any, vi: number) => {
    const widgets = v?.widgets;
    if (Array.isArray(widgets)) {
      widgets.forEach((w: any, wi: number) => {
        const next = fixRef(w?.counterColorPattern);
        if (next) {
          doc.set(["views", vi, "widgets", wi, "counterColorPattern"], next);
          updated++;
        }
      });
    }
    const columns = v?.table?.columns;
    if (Array.isArray(columns)) {
      columns.forEach((c: any, ci: number) => {
        const next = fixRef(c?.counterColorPattern);
        if (next) {
          doc.set(["views", vi, "table", "columns", ci, "counterColorPattern"], next);
          updated++;
        }
      });
    }
  });
  return updated;
}

// ============ Использования / валидация / экспорт ============

export interface PatternUsage {
  viewId: string;
  viewLabel?: string;
  kind: "widget" | "column";
  elementId: string;
}

export function findPatternUsages(schema: DomainSchema, id: string): PatternUsage[] {
  const out: PatternUsage[] = [];
  const fqid = `${schema.metadata.id}/${id}`.toLowerCase();
  const match = (ref: unknown): boolean =>
    typeof ref === "string" && (ref === id || ref.toLowerCase() === fqid);
  for (const v of schema.views ?? []) {
    for (const w of (v as any).widgets ?? []) {
      if (match(w?.counterColorPattern)) {
        out.push({ viewId: v.id, viewLabel: v.label, kind: "widget", elementId: String(w?.id ?? "") });
      }
    }
    for (const c of (v as any).table?.columns ?? []) {
      if (match(c?.counterColorPattern)) {
        out.push({ viewId: v.id, viewLabel: v.label, kind: "column", elementId: String(c?.id ?? "") });
      }
    }
  }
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

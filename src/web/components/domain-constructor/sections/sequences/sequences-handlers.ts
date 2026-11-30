import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";

export function findSequenceIndex(doc: YamlDocument, id: string): number {
  const arr = doc.get(["sequences"]);
  if (!Array.isArray(arr)) return -1;
  return arr.findIndex((s: any) => s && s.id === id);
}

export function addSequence(
  doc: YamlDocument,
  data: { id: string; startFrom: number; name?: string; description?: string },
): void {
  const arr = doc.get(["sequences"]);
  const idx = Array.isArray(arr) ? arr.length : 0;
  doc.set(["sequences", idx], {
    id: data.id,
    startFrom: data.startFrom,
    ...(data.name ? { name: data.name } : {}),
    ...(data.description ? { description: data.description } : {}),
  });
}

export function updateSequenceField(
  doc: YamlDocument,
  seqId: string,
  field: string,
  value: unknown,
): void {
  const idx = findSequenceIndex(doc, seqId);
  if (idx < 0) return;
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(["sequences", idx, field] as any);
  } else {
    doc.set(["sequences", idx, field], value);
  }
}

export function deleteSequence(doc: YamlDocument, seqId: string): void {
  const idx = findSequenceIndex(doc, seqId);
  if (idx < 0) return;
  doc.doc.deleteIn(["sequences", idx] as any);
}

export function duplicateSequence(doc: YamlDocument, id: string): string | null {
  const idx = findSequenceIndex(doc, id);
  if (idx < 0) return null;
  const raw = doc.get(["sequences", idx]) as Record<string, unknown> | undefined;
  if (!raw) return null;
  const arr = doc.get(["sequences"]) as any[];
  const ids = new Set(arr.map((s) => s?.id).filter(Boolean));
  let nid = `${id}Copy`;
  let n = 2;
  while (ids.has(nid)) nid = `${id}Copy${n++}`;
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  doc.set(["sequences", arr.length], copy);
  return nid;
}

/** Переименование с обновлением ссылок в Identifier-атрибутах (локальных и FQID). */
export function renameSequence(doc: YamlDocument, id: string, newId: string): number {
  const idx = findSequenceIndex(doc, id);
  if (idx < 0 || id === newId) return 0;
  doc.set(["sequences", idx, "id"], newId);
  const domainId = String(doc.get(["id"]) ?? "");
  const oldFqid = `${domainId}/${id}`.toLowerCase();
  const newFqid = `${domainId}/${newId}`;
  let updated = 0;
  const entities = doc.get(["entities"]);
  if (!Array.isArray(entities)) return updated;
  entities.forEach((e: any, ei: number) => {
    const attrs = e?.attributes;
    if (!Array.isArray(attrs)) return;
    attrs.forEach((a: any, ai: number) => {
      const ref = a?.sequence;
      if (typeof ref !== "string") return;
      if (ref === id) {
        doc.set(["entities", ei, "attributes", ai, "sequence"], newId);
        updated++;
      } else if (ref.toLowerCase() === oldFqid) {
        doc.set(["entities", ei, "attributes", ai, "sequence"], newFqid);
        updated++;
      }
    });
  });
  return updated;
}

// ============ Использования / валидация / экспорт ============

export interface SequenceUsage {
  entityId: string;
  entityName?: string;
  attributeId: string;
}

export function findSequenceUsages(schema: DomainSchema, id: string): SequenceUsage[] {
  const out: SequenceUsage[] = [];
  // Ссылка может быть локальным ID или полным FQID своего домена.
  const fqid = `${schema.metadata.id}/${id}`.toLowerCase();
  for (const e of schema.entities ?? []) {
    for (const a of e.attributes ?? []) {
      const ref = (a as any).sequence;
      if (typeof ref !== "string") continue;
      if (ref === id || ref.toLowerCase() === fqid) {
        out.push({ entityId: e.id, entityName: e.name, attributeId: a.id });
      }
    }
  }
  return out;
}

export function validateSequenceId(id: string): string | null {
  if (!id) return "ID обязателен";
  if (id.length > 30) return "Не более 30 символов (Data ID)";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
    return "Латинские буквы, цифры и _, начиная с буквы";
  }
  return null;
}

export interface SequenceIssue {
  severity: "error" | "warning";
  message: string;
}

export function validateSequence(
  schema: DomainSchema,
  seq: { id: string; startFrom: number },
  allIds: string[],
): SequenceIssue[] {
  const out: SequenceIssue[] = [];
  const idErr = validateSequenceId(seq.id);
  if (idErr) out.push({ severity: "error", message: `ID: ${idErr}` });
  if (allIds.filter((x) => x === seq.id).length > 1) {
    out.push({ severity: "error", message: `Дубликат ID «${seq.id}»` });
  }
  if (typeof seq.startFrom !== "number" || isNaN(seq.startFrom)) {
    out.push({ severity: "error", message: "startFrom должен быть числом" });
  } else {
    if (seq.startFrom < 1) out.push({ severity: "error", message: "startFrom должен быть ≥ 1" });
    if (!Number.isInteger(seq.startFrom)) {
      out.push({ severity: "warning", message: "startFrom обычно целое число" });
    }
  }
  return out;
}

export function exportSequenceYaml(doc: YamlDocument, id: string): string {
  const i = findSequenceIndex(doc, id);
  if (i < 0) return "";
  const path: YamlPath = ["sequences", i];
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

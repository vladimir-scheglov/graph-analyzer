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
  // DataDefinitionId: max 30 символов (zod) — обрезаем вместе с суффиксом.
  let nid = `${id}Copy`.slice(0, 30);
  let n = 2;
  while (ids.has(nid)) {
    const suffix = `Copy${n++}`;
    nid = id.slice(0, 30 - suffix.length) + suffix;
  }
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  doc.set(["sequences", arr.length], copy);
  return nid;
}

/**
 * Переименование с обновлением ссылок в Identifier-атрибутах сущностей,
 * связей и пользовательских типов (локальных и FQID), включая item массивов.
 */
export function renameSequence(doc: YamlDocument, id: string, newId: string): number {
  const idx = findSequenceIndex(doc, id);
  if (idx < 0 || id === newId) return 0;
  doc.set(["sequences", idx, "id"], newId);
  const domainId = String(doc.get(["id"]) ?? "");
  const oldFqid = `${domainId}/${id}`.toLowerCase();
  const newFqid = `${domainId}/${newId}`;
  const fixRef = (ref: unknown): string | null => {
    if (typeof ref !== "string") return null;
    if (ref === id) return newId;
    if (ref.toLowerCase() === oldFqid) return newFqid;
    return null;
  };
  let updated = 0;
  for (const sec of ["entities", "linkages", "dataTypes"] as const) {
    const list = doc.get([sec]);
    if (!Array.isArray(list)) continue;
    list.forEach((o: any, oi: number) => {
      const attrs = o?.attributes;
      if (!Array.isArray(attrs)) return;
      attrs.forEach((_: any, ai: number) => {
        for (const p of [
          [sec, oi, "attributes", ai, "sequence"],
          [sec, oi, "attributes", ai, "item", "sequence"],
        ] as YamlPath[]) {
          const next = fixRef(doc.get(p));
          if (next !== null) {
            doc.set(p, next);
            updated++;
          }
        }
      });
    });
  }
  return updated;
}

// ============ Использования / валидация / экспорт ============

export interface SequenceUsage {
  entityId: string;
  entityName?: string;
  attributeId: string;
  /** Владелец атрибута: сущность (по умолчанию), связь или тип данных. */
  ownerKind?: "entity" | "linkage" | "dataType";
}

export function findSequenceUsages(schema: DomainSchema, id: string): SequenceUsage[] {
  const out: SequenceUsage[] = [];
  // Ссылка может быть локальным ID или полным FQID своего домена.
  const fqid = `${schema.metadata.id}/${id}`.toLowerCase();
  const match = (ref: unknown): boolean =>
    typeof ref === "string" && (ref === id || ref.toLowerCase() === fqid);
  const scan = (
    owners: Array<{ id: string; name?: string; attributes?: any[] }>,
    ownerKind: SequenceUsage["ownerKind"],
  ): void => {
    for (const o of owners ?? []) {
      for (const a of o.attributes ?? []) {
        if (match((a as any).sequence) || match((a as any).item?.sequence)) {
          out.push({
            entityId: o.id,
            entityName: o.name,
            attributeId: a.id,
            ownerKind,
          });
        }
      }
    }
  };
  scan(schema.entities ?? [], "entity");
  scan((schema as any).linkages ?? [], "linkage");
  scan((schema as any).dataTypes ?? [], "dataType");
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

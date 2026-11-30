import { Document } from "yaml";
import type { YamlDocument } from "../../yaml/document";

export function enableExchange(doc: YamlDocument): void {
  if (!doc.get(["exchangeSettings"])) {
    doc.set(["exchangeSettings"], { enable: true, entities: {} });
  } else {
    doc.set(["exchangeSettings", "enable"], true);
  }
}

export function disableExchange(doc: YamlDocument): void {
  if (!doc.get(["exchangeSettings"])) return;
  doc.set(["exchangeSettings", "enable"], false);
}

export function updateExchangeTop(
  doc: YamlDocument,
  field: "label" | "description" | "noCmsSync" | "enable",
  value: unknown,
): void {
  if (!doc.get(["exchangeSettings"])) {
    doc.set(["exchangeSettings"], {});
  }
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(["exchangeSettings", field] as any);
  } else {
    doc.set(["exchangeSettings", field], value);
  }
}

export function updateAttributeFormat(
  doc: YamlDocument,
  type: "Date" | "Time" | "Timestamp" | "TimestampRange",
  value: string,
): void {
  if (!doc.get(["exchangeSettings"])) doc.set(["exchangeSettings"], {});
  if (!value) {
    doc.doc.deleteIn(["exchangeSettings", "attributeFormats", type] as any);
    const formats = doc.get(["exchangeSettings", "attributeFormats"]);
    if (formats && typeof formats === "object" && Object.keys(formats).length === 0) {
      doc.doc.deleteIn(["exchangeSettings", "attributeFormats"] as any);
    }
  } else {
    doc.set(["exchangeSettings", "attributeFormats", type], value);
  }
}

// ============ entities ============

/** Добавление сущности в обмен. Существующие настройки не затираются. */
export function enableEntityExchange(doc: YamlDocument, entityId: string): void {
  if (!doc.get(["exchangeSettings"])) doc.set(["exchangeSettings"], { enable: true });
  if (!doc.get(["exchangeSettings", "entities"])) {
    doc.set(["exchangeSettings", "entities"], {});
  }
  if (!doc.get(["exchangeSettings", "entities", entityId])) {
    doc.set(["exchangeSettings", "entities", entityId], {});
  }
}

/** Удаление сущности из обмена (ключ entities убирается целиком). */
export function removeEntityExchange(doc: YamlDocument, entityId: string): void {
  if (!doc.get(["exchangeSettings", "entities", entityId])) return;
  doc.doc.deleteIn(["exchangeSettings", "entities", entityId] as any);
}

export function setEntityExchangeEnable(
  doc: YamlDocument,
  entityId: string,
  enable: boolean,
): void {
  if (!doc.get(["exchangeSettings", "entities", entityId])) return;
  if (enable) {
    doc.doc.deleteIn(["exchangeSettings", "entities", entityId, "enable"] as any);
  } else {
    doc.set(["exchangeSettings", "entities", entityId, "enable"], false);
  }
}

const LIST_FIELDS = new Set(["upsertWith", "ignoreAttributes", "exportSystemAttributes"]);

/**
 * Поля-списки платформа хранит строкой через запятую.
 * Массив (legacy-черновик) нормализуется в строку.
 */
export function updateEntityExchangeField(
  doc: YamlDocument,
  entityId: string,
  field: string,
  value: unknown,
): void {
  if (!doc.get(["exchangeSettings", "entities", entityId])) return;
  let v = value;
  if (LIST_FIELDS.has(field)) {
    if (Array.isArray(v)) v = v.map(String).join(",");
    if (typeof v === "string") {
      v = v.split(",").map((s) => s.trim()).filter(Boolean).join(",");
    }
  }
  if (v === undefined || v === null || v === "") {
    doc.doc.deleteIn(["exchangeSettings", "entities", entityId, field] as any);
  } else {
    doc.set(["exchangeSettings", "entities", entityId, field], v);
  }
}

// ============ Экспорт ============

function serializeNode(doc: YamlDocument, path: readonly (string | number)[]): string {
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

export function exportExchangeYaml(doc: YamlDocument): string {
  return serializeNode(doc, ["exchangeSettings"]);
}

export function exportEntityExchangeYaml(doc: YamlDocument, entityId: string): string {
  return serializeNode(doc, ["exchangeSettings", "entities", entityId]);
}

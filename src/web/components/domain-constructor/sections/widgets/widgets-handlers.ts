import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";

export function findWidgetIndex(doc: YamlDocument, id: string): number {
  const arr = doc.get(["widgets"]);
  if (!Array.isArray(arr)) return -1;
  return arr.findIndex((w: any) => w && w.id === id);
}

export function addWidget(
  doc: YamlDocument,
  data: { id: string; type?: string; action?: string; icon?: string; label?: string; description?: string },
): void {
  const arr = doc.get(["widgets"]);
  const idx = Array.isArray(arr) ? arr.length : 0;
  doc.set(["widgets", idx], {
    id: data.id,
    type: data.type || "card",
    ...(data.action ? { action: data.action } : {}),
    ...(data.icon ? { icon: data.icon } : {}),
    ...(data.label ? { label: data.label } : {}),
    ...(data.description ? { description: data.description } : {}),
  });
}

export function updateWidgetField(
  doc: YamlDocument,
  widgetId: string,
  field: string,
  value: unknown,
): void {
  const idx = findWidgetIndex(doc, widgetId);
  if (idx < 0) return;
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(["widgets", idx, field] as any);
  } else {
    doc.set(["widgets", idx, field], value);
  }
}

export function deleteWidget(doc: YamlDocument, widgetId: string): void {
  const idx = findWidgetIndex(doc, widgetId);
  if (idx < 0) return;
  doc.doc.deleteIn(["widgets", idx] as any);
}

export function duplicateWidget(doc: YamlDocument, id: string): string | null {
  const idx = findWidgetIndex(doc, id);
  if (idx < 0) return null;
  const raw = doc.get(["widgets", idx]) as Record<string, unknown> | undefined;
  if (!raw) return null;
  const arr = doc.get(["widgets"]) as any[];
  const ids = new Set(arr.map((w) => w?.id).filter(Boolean));
  let nid = `${id}Copy`;
  let n = 2;
  while (ids.has(nid)) nid = `${id}Copy${n++}`;
  const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  copy.id = nid;
  doc.set(["widgets", arr.length], copy);
  return nid;
}

/** Обход представлений: ссылки на доменный виджет (widget/card). */
function walkViewRefs(node: unknown, cb: (ref: string, kind: string) => void): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((n) => walkViewRefs(n, cb));
    return;
  }
  const o = node as Record<string, unknown>;
  if (typeof o.widget === "string") cb(o.widget, "widget");
  if (typeof o.card === "string") cb(o.card, "card");
  for (const v of Object.values(o)) {
    if (v && typeof v === "object") walkViewRefs(v, cb);
  }
}

export interface WidgetUsage {
  viewId: string;
  viewName?: string;
  kind: string;
}

export function findWidgetUsages(schema: DomainSchema, id: string): WidgetUsage[] {
  const out: WidgetUsage[] = [];
  for (const v of schema.views ?? []) {
    walkViewRefs(v, (ref, kind) => {
      if (ref === id) out.push({ viewId: v.id, viewName: (v as any).name, kind });
    });
  }
  return out;
}

/** Переименование с обновлением ссылок в представлениях. */
export function renameWidget(doc: YamlDocument, id: string, newId: string): number {
  const idx = findWidgetIndex(doc, id);
  if (idx < 0 || id === newId) return 0;
  doc.set(["widgets", idx, "id"], newId);
  let updated = 0;
  const views = doc.get(["views"]);
  if (!Array.isArray(views)) return updated;
  const rewrite = (node: unknown, path: YamlPath): void => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((n, i) => rewrite(n, [...path, i]));
      return;
    }
    const o = node as Record<string, unknown>;
    for (const key of ["widget", "card"]) {
      if (o[key] === id) {
        doc.set([...path, key], newId);
        updated++;
      }
    }
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === "object") rewrite(v, [...path, k]);
    }
  };
  views.forEach((v, i) => rewrite(v, ["views", i]));
  return updated;
}

export function validateWidgetId(id: string): string | null {
  if (!id) return "ID обязателен";
  if (id.length > 30) return "Не более 30 символов (Data ID)";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
    return "Латинские буквы, цифры и _, начиная с буквы";
  }
  return null;
}

export interface WidgetIssue {
  severity: "error" | "warning";
  message: string;
}

export function validateWidget(
  schema: DomainSchema,
  widget: { id: string; type: string; action?: string },
  allIds: string[],
): WidgetIssue[] {
  const out: WidgetIssue[] = [];
  const idErr = validateWidgetId(widget.id);
  if (idErr) out.push({ severity: "error", message: `ID: ${idErr}` });
  if (allIds.filter((x) => x === widget.id).length > 1) {
    out.push({ severity: "error", message: `Дубликат ID «${widget.id}»` });
  }
  if (widget.type !== "card") {
    out.push({ severity: "warning", message: `Тип «${widget.type}» пока не поддержан платформой (ожидается card)` });
  }
  if (widget.type === "card" && !widget.action) {
    out.push({ severity: "warning", message: "Карточный виджет обычно ссылается на действие (action)" });
  }
  if (widget.action) {
    const exists = (schema.actions ?? []).some((a) => a.id === widget.action);
    if (!exists) out.push({ severity: "error", message: `Действие «${widget.action}» не найдено` });
  }
  return out;
}

export function exportWidgetYaml(doc: YamlDocument, id: string): string {
  const i = findWidgetIndex(doc, id);
  if (i < 0) return "";
  const path: YamlPath = ["widgets", i];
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
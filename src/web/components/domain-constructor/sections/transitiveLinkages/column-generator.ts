import type { YamlDocument } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import { fqidOf, hopAttributes, type ResolvedNode } from "./transitive-model";

export interface ColumnSource {
  id: string;
  name?: string;
  dataType: string;
  origin: "entity" | "linkage";
}

export interface GeneratedColumn {
  key: string;
  id: string;
  attribute: string;
  join: string;
  label: string;
  origin: "entity" | "linkage";
  dataType: string;
  exists: boolean;
}

export interface ListViewOption {
  id: string;
  label: string;
  type: string;
  columns: number;
}

/** Списочные представления, где цепочка применима: источник — корневая сущность дерева. */
export function listViewOptions(
  schema: DomainSchema,
  rootEntity: string,
): ListViewOption[] {
  const root = fqidOf(schema, rootEntity);
  const out: ListViewOption[] = [];
  for (const v of schema.views as any[]) {
    if (v.type !== "list" && v.type !== "tabs_list") continue;
    const src = v.source?.entity ? fqidOf(schema, v.source.entity) : "";
    if (src !== root) continue;
    out.push({
      id: v.id,
      label: v.label || v.id,
      type: v.type,
      columns: (v.table?.columns ?? []).length,
    });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, "ru"));
}

export function columnSources(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  node: ResolvedNode,
): ColumnSource[] {
  const attrs = hopAttributes(schema, modelIndex, node);
  return [
    ...attrs.entity.map((a) => ({ ...a, origin: "entity" as const })),
    ...attrs.linkage.map((a) => ({ ...a, origin: "linkage" as const })),
  ];
}

const VIEW_ID_MAX = 63;

function uniqueViewId(base: string, used: Set<string>): string {
  const clean =
    base.replace(/[^A-Za-z0-9_:#@$.]/g, "_").slice(0, VIEW_ID_MAX) || "column";
  if (!used.has(clean)) return clean;
  for (let i = 2; i < 999; i++) {
    const suffix = String(i);
    const candidate = clean.slice(0, VIEW_ID_MAX - suffix.length) + suffix;
    if (!used.has(candidate)) return candidate;
  }
  return `${clean.slice(0, VIEW_ID_MAX - 5)}_${Date.now().toString(36).slice(-4)}`;
}

export function planColumns(
  schema: DomainSchema,
  viewId: string,
  node: ResolvedNode,
  sources: ColumnSource[],
): GeneratedColumn[] {
  const view = (schema.views as any[]).find((v) => v.id === viewId);
  const existing = (view?.table?.columns ?? []) as any[];
  const usedIds = new Set(existing.map((c) => c?.id).filter(Boolean));
  const usedPairs = new Set(
    existing.map((c) => `${c?.join ?? ""}::${c?.attribute ?? ""}`),
  );

  return sources.map((s) => {
    const id = uniqueViewId(`${node.id}_${s.id}`, usedIds);
    usedIds.add(id);
    return {
      key: `${s.origin}:${s.id}`,
      id,
      attribute: s.id,
      join: node.id,
      label: s.name || s.id,
      origin: s.origin,
      dataType: s.dataType,
      exists: usedPairs.has(`${node.id}::${s.id}`),
    };
  });
}

/** Дописывает колонки в table.columns выбранного представления. */
export function applyColumns(
  doc: YamlDocument,
  viewId: string,
  columns: GeneratedColumn[],
): number {
  const views = doc.get(["views"]);
  const vi = Array.isArray(views)
    ? views.findIndex((v: any) => v?.id === viewId)
    : -1;
  if (vi < 0) return 0;
  const table = doc.get(["views", vi, "table"]);
  if (!table || typeof table !== "object")
    doc.set(["views", vi, "table"], { columns: [] });
  const cols = doc.get(["views", vi, "table", "columns"]);
  if (!Array.isArray(cols)) doc.set(["views", vi, "table", "columns"], []);

  let added = 0;
  for (const c of columns) {
    doc.appendToArray(["views", vi, "table", "columns"], {
      id: c.id,
      attribute: c.attribute,
      join: c.join,
      label: c.label,
    });
    added++;
  }
  return added;
}

export function columnsPreviewYaml(columns: GeneratedColumn[]): string {
  return columns
    .map((c) =>
      [
        `- id: ${c.id}`,
        `  attribute: ${c.attribute}`,
        `  join: ${c.join}`,
        `  label: ${JSON.stringify(c.label)}`,
      ].join("\n"),
    )
    .join("\n");
}

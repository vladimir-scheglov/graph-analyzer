import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import { suggestId, uniqueId } from "../entities/entity-utils";
import {
  arr,
  str,
  linkageRefOf,
  readSourceJoins,
  type LinkageForm,
} from "./view-joins-model";

const viewIndex = (doc: YamlDocument, viewId: string): number =>
  arr(doc.get(["views"])).findIndex((v: any) => str(v?.id) === viewId);

const base = (doc: YamlDocument, viewId: string): YamlPath | null => {
  const i = viewIndex(doc, viewId);
  return i < 0 ? null : ["views", i];
};

const joinsPath = (doc: YamlDocument, viewId: string): YamlPath | null => {
  const b = base(doc, viewId);
  return b ? [...b, "source", "joins"] : null;
};

function ensureSource(doc: YamlDocument, viewId: string): YamlPath | null {
  const b = base(doc, viewId);
  if (!b) return null;
  const source = doc.get([...b, "source"]);
  if (!source || typeof source !== "object") {
    const type = str(doc.get([...b, "type"]));
    doc.set(
      [...b, "source"],
      type === "tree"
        ? {
            type: "operational",
            tree: str(doc.get([...b, "tree"])) || undefined,
          }
        : { type: "operational" },
    );
  }
  return [...b, "source"];
}

export interface NewJoinData {
  id?: string;
  linkage: string;
  entity?: string;
  side?: 1 | 2;
  form?: LinkageForm;
}

export function addSourceJoin(
  doc: YamlDocument,
  viewId: string,
  data: NewJoinData,
): string | null {
  const src = ensureSource(doc, viewId);
  if (!src) return null;
  const p: YamlPath = [...src, "joins"];
  const list = arr(doc.get(p));
  const used = new Set(
    list
      .map((j: any) => str(linkageRefOf(j?.linkage).ref ? j?.id : j?.id))
      .filter(Boolean),
  );
  const seed =
    data.id?.trim() ||
    suggestId(data.entity || data.linkage || "join", "camel", used, "Link");
  const id = uniqueId(seed, used);
  const linkage: unknown =
    data.form === "object" ? { id: data.linkage } : data.linkage;
  const node: Record<string, unknown> = { id, linkage };
  if (data.entity) node.entity = data.entity;
  if (data.side === 1 || data.side === 2) node.side = data.side;

  doc.set(p, [...list, node]);
  return id;
}

export function setSourceJoinSide(
  doc: YamlDocument,
  viewId: string,
  index: number,
  side: 1 | 2 | undefined,
): void {
  const p = joinsPath(doc, viewId);
  if (!p) return;
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length) return;
  const node = { ...(list[index] ?? {}) };
  if (side === 1 || side === 2) node.side = side;
  else delete node.side;
  const next = list.slice();
  next[index] = node;
  doc.set(p, next);
}

/** Пишет корректную ссылку на целевую сущность (FQID для чужого домена). */
export function fixSourceJoinEntityRef(
  doc: YamlDocument,
  viewId: string,
  index: number,
  writeRef: string,
): void {
  setSourceJoinField(doc, viewId, index, "entity", writeRef || undefined);
}

export function removeSourceJoin(
  doc: YamlDocument,
  viewId: string,
  joinId: string,
): number {
  const b = base(doc, viewId);
  const p = joinsPath(doc, viewId);
  if (!b || !p) return 0;
  const list = arr(doc.get(p));
  const next = list.filter((j: any) => str(j?.id) !== joinId);
  if (next.length === list.length) return 0;
  if (next.length) doc.set(p, next);
  else (doc.doc as any).deleteIn(p as any);

  let cleaned = 0;
  const colsPath: YamlPath = [...b, "table", "columns"];
  const cols = arr(doc.get(colsPath));
  if (cols.length) {
    const nextCols = cols.map((c: any) => {
      if (str(c?.join) !== joinId) return c;
      cleaned++;
      const copy = { ...c };
      delete copy.join;
      delete copy.aggregate;
      return copy;
    });
    doc.set(colsPath, nextCols);
  }
  const filterPath: YamlPath = [...b, "table", "filter", "linkages", "use"];
  const filters = arr(doc.get(filterPath));
  if (filters.length) {
    doc.set(
      filterPath,
      filters.map((f: any) => {
        if (str(f?.join) !== joinId) return f;
        const copy = { ...f };
        delete copy.join;
        return copy;
      }),
    );
  }
  return cleaned;
}

export function setSourceJoinField(
  doc: YamlDocument,
  viewId: string,
  index: number,
  field: "entity" | "description",
  value: string | undefined,
): void {
  const p = joinsPath(doc, viewId);
  if (!p) return;
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length) return;
  const node = { ...(list[index] ?? {}) };
  if (value) node[field] = value;
  else delete node[field];
  const next = list.slice();
  next[index] = node;
  doc.set(p, next);
}

/** Меняет связь, СОХРАНЯЯ форму записи (строка либо объект {id}). */
export function setSourceJoinLinkage(
  doc: YamlDocument,
  viewId: string,
  index: number,
  ref: string,
  form?: LinkageForm,
): void {
  const p = joinsPath(doc, viewId);
  if (!p) return;
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length) return;
  const node = { ...(list[index] ?? {}) };
  const current = linkageRefOf(node.linkage);
  const nextForm = form ?? current.form;
  if (nextForm === "object") {
    const prev =
      node.linkage && typeof node.linkage === "object"
        ? (node.linkage as Record<string, unknown>)
        : {};
    node.linkage = ref ? { ...prev, id: ref } : { ...prev, id: "" };
  } else {
    node.linkage = ref;
  }
  const next = list.slice();
  next[index] = node;
  doc.set(p, next);
}

export function convertSourceJoinForm(
  doc: YamlDocument,
  viewId: string,
  index: number,
  form: LinkageForm,
): void {
  const p = joinsPath(doc, viewId);
  if (!p) return;
  const list = arr(doc.get(p));
  const ref = linkageRefOf(list[index]?.linkage).ref;
  setSourceJoinLinkage(doc, viewId, index, ref, form);
}

/** Переименование звена с перезаписью всех ссылок внутри представления и в действиях домена. */
export function renameSourceJoin(
  doc: YamlDocument,
  viewId: string,
  oldId: string,
  newId: string,
): number {
  const b = base(doc, viewId);
  const p = joinsPath(doc, viewId);
  if (!b || !p || !oldId || oldId === newId) return 0;
  const list = arr(doc.get(p));
  const i = list.findIndex((j: any) => str(j?.id) === oldId);
  if (i < 0) return 0;
  const next = list.slice();
  next[i] = { ...next[i], id: newId };
  doc.set(p, next);

  let refs = 0;
  const rewrite = (path: YamlPath, field: string) => {
    const rows = arr(doc.get(path));
    if (!rows.length) return;
    let touched = false;
    const mapped = rows.map((r: any) => {
      if (str(r?.[field]) !== oldId) return r;
      touched = true;
      refs++;
      return { ...r, [field]: newId };
    });
    if (touched) doc.set(path, mapped);
  };
  rewrite([...b, "table", "columns"], "join");
  rewrite([...b, "table", "filter", "linkages", "use"], "join");
  rewrite([...b, "widgets"], "joinId");

  const widgets = arr(doc.get([...b, "widgets"]));
  widgets.forEach((w: any, wi: number) => {
    const joins = arr(w?.joins);
    if (!joins.length) return;
    let touched = false;
    const mapped = joins.map((j: any) => {
      if (str(j?.join) !== oldId) return j;
      touched = true;
      refs++;
      return { ...j, join: newId };
    });
    if (touched) doc.set([...b, "widgets", wi, "joins"], mapped);
  });

  arr(doc.get(["actions"])).forEach((a: any, ai: number) => {
    if (str(a?.join) !== oldId) return;
    doc.set(["actions", ai, "join"], newId);
    refs++;
  });
  return refs;
}

export function reorderSourceJoin(
  doc: YamlDocument,
  viewId: string,
  from: number,
  to: number,
): void {
  const p = joinsPath(doc, viewId);
  if (!p) return;
  const list = arr(doc.get(p)).slice();
  if (from < 0 || from >= list.length) return;
  const [node] = list.splice(from, 1);
  list.splice(
    Math.max(0, Math.min(to > from ? to - 1 : to, list.length)),
    0,
    node,
  );
  doc.set(p, list);
}

/** Колонка-агрегат по звену: { id, join, aggregate: { type: count } }. */
export function addJoinAggregateColumn(
  doc: YamlDocument,
  viewId: string,
  joinId: string,
  kind: "count" = "count",
): string | null {
  const b = base(doc, viewId);
  if (!b || !joinId) return null;
  const p: YamlPath = [...b, "table", "columns"];
  const cols = arr(doc.get(p));
  const used = new Set(cols.map((c: any) => str(c?.id)).filter(Boolean));
  const id = uniqueId(`${joinId}_${kind}`, used);
  doc.set(p, [
    ...cols,
    { id, join: joinId, aggregate: { type: kind }, label: "Количество" },
  ]);
  return id;
}

/** Гарантирует наличие source.joins и переносит колонку на звено, снимая linkage. */
export function setColumnJoin(
  doc: YamlDocument,
  viewId: string,
  columnIndex: number,
  joinId: string,
): void {
  const b = base(doc, viewId);
  if (!b) return;
  const p: YamlPath = [...b, "table", "columns"];
  const cols = arr(doc.get(p));
  if (columnIndex < 0 || columnIndex >= cols.length) return;
  const node = { ...cols[columnIndex] };
  if (joinId) {
    node.join = joinId;
    delete node.linkage;
    delete node.side;
    delete node.linkageAttribute;
  } else {
    delete node.join;
    delete node.aggregate;
  }
  const next = cols.slice();
  next[columnIndex] = node;
  doc.set(p, next);
}

export function joinsYaml(doc: YamlDocument, viewId: string): string {
  const p = joinsPath(doc, viewId);
  if (!p) return "";
  const list = arr(doc.get(p));
  if (!list.length) return "joins: []";
  const lines: string[] = ["joins:"];
  for (const j of list) {
    lines.push(`  - id: ${str(j?.id)}`);
    const { ref, form } = linkageRefOf(j?.linkage);
    if (form === "object") {
      lines.push("    linkage:");
      lines.push(`      id: ${ref}`);
    } else {
      lines.push(`    linkage: ${ref}`);
    }
    if (j?.entity) lines.push(`    entity: ${str(j.entity)}`);
    if (j?.description) lines.push(`    description: ${str(j.description)}`);
    if (j?.side === 1 || j?.side === 2) lines.push(`    side: ${j.side}`);
    if (j?.entity) lines.push(`    entity: ${str(j.entity)}`);
  }
  return lines.join("\n");
}

export { readSourceJoins };
export type { DomainSchema };

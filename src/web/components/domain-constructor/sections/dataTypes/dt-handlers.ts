import type { YamlDocument } from "../../yaml/document";
import { ANY, arr, itemIdError, str, uniqueId, type DtKind } from "./dt-model";

/**
 * Мутации раздела.
 *
 * Инварианты, отсутствие которых роняло весь раздел:
 *  1. путь записи всегда ["dataTypes", <number>, …], длина ≥ 3;
 *  2. Workflow.initial никогда не пуст и всегда ссылается на существующий статус;
 *  3. finals / transitions / view / sortingBy не содержат висячих ссылок;
 *  4. обязательные непустые массивы (values / statuses / attributes) не опустошаются.
 */

type Path = (string | number)[];

export function typeIndex(doc: YamlDocument, dtId: string): number {
  const list = arr(doc.get(["dataTypes"]));
  const exact = list.findIndex((d: any) => str(d?.id) === dtId);
  if (exact >= 0) return exact;
  return list.findIndex(
    (d: any) => str(d?.id).toLowerCase() === dtId.toLowerCase(),
  );
}

function base(doc: YamlDocument, dtId: string): Path | null {
  if (!Array.isArray(doc.get(["dataTypes"]))) return null;
  const i = typeIndex(doc, dtId);
  return i < 0 ? null : ["dataTypes", i];
}

function kindAt(doc: YamlDocument, b: Path): DtKind | null {
  const k = str(doc.get([...b, "dataType"])) || str(doc.get([...b, "kind"]));
  return k === "Enum" || k === "Workflow" || k === "Table" ? k : null;
}

function put(doc: YamlDocument, path: Path, value: unknown): void {
  if (
    path[0] !== "dataTypes" ||
    typeof path[1] !== "number" ||
    path.length < 3
  ) {
    console.error("[dataTypes] запрещённый путь записи:", path);
    return;
  }
  if (!Array.isArray(doc.get(["dataTypes"]))) return;
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && !value.length)
  ) {
    (doc.doc as any).deleteIn(path as any);
  } else doc.set(path, value);
}

const fieldOf = (k: DtKind): string =>
  k === "Enum" ? "values" : k === "Workflow" ? "statuses" : "attributes";
const listOf = (doc: YamlDocument, b: Path, f: string): any[] =>
  arr(doc.get([...b, f]));
const idsOf = (doc: YamlDocument, b: Path, f: string): string[] =>
  listOf(doc, b, f)
    .map((x: any) => str(x?.id))
    .filter(Boolean);

/* ═══════════ согласованность ═══════════ */

function settle(doc: YamlDocument, b: Path): void {
  const kind = kindAt(doc, b);
  if (!kind) return;

  if (kind === "Workflow") {
    const ids = idsOf(doc, b, "statuses");
    if (!ids.length) return;
    const known = new Set(ids);
    const initial = str(doc.get([...b, "initial"]));
    if (!initial || !known.has(initial)) put(doc, [...b, "initial"], ids[0]);
    const finals = listOf(doc, b, "finals").map(str).filter(Boolean);
    put(
      doc,
      [...b, "finals"],
      [...new Set(finals.filter((f) => known.has(f)))],
    );
    const tr = listOf(doc, b, "transitions");
    put(
      doc,
      [...b, "transitions"],
      tr.filter((t: any) => {
        const from = str(t?.from);
        const to = str(t?.to);
        return (
          (from === ANY || known.has(from)) && (to === ANY || known.has(to))
        );
      }),
    );
    put(
      doc,
      [...b, "view"],
      listOf(doc, b, "view").filter((v: any) => known.has(str(v?.status))),
    );
    return;
  }

  if (kind === "Enum") {
    const ids = new Set(idsOf(doc, b, "values"));
    put(
      doc,
      [...b, "view"],
      listOf(doc, b, "view").filter((v: any) => ids.has(str(v?.value))),
    );
    return;
  }

  const ids = new Set(idsOf(doc, b, "attributes"));
  const cols = arr(doc.get([...b, "view", "columns"]));
  if (cols.length)
    put(
      doc,
      [...b, "view", "columns"],
      cols.filter((c: any) => ids.has(str(c?.attribute))),
    );
  const sorting = arr(doc.get([...b, "view", "sortingBy", "columns"]));
  if (sorting.length)
    put(
      doc,
      [...b, "view", "sortingBy", "columns"],
      sorting.filter((c: any) => ids.has(str(c?.column))),
    );
  const def = doc.get([...b, "view", "sortingBy", "default"]);
  if (def && typeof def === "object" && !ids.has(str((def as any).column))) {
    put(doc, [...b, "view", "sortingBy", "default"], undefined);
  }
}

export function repairAll(doc: YamlDocument): number {
  let fixed = 0;
  const raw = doc.get(["dataTypes"]);
  if (raw !== undefined && !Array.isArray(raw)) {
    if (raw && typeof raw === "object") {
      const items = Object.values(raw as Record<string, unknown>)
        .filter(
          (v): v is Record<string, unknown> =>
            !!v && typeof v === "object" && !Array.isArray(v),
        )
        .filter((v) => !!str((v as any).id) && !!str((v as any).dataType));
      if (items.length) doc.set(["dataTypes"], items);
      else (doc.doc as any).deleteIn(["dataTypes"] as any);
    } else (doc.doc as any).deleteIn(["dataTypes"] as any);
    fixed++;
  }
  arr(doc.get(["dataTypes"])).forEach((_: any, i: number) => {
    const b: Path = ["dataTypes", i];
    const before = JSON.stringify(doc.get(b) ?? null);
    settle(doc, b);
    if (JSON.stringify(doc.get(b) ?? null) !== before) fixed++;
  });
  return fixed;
}

/* ═══════════ снимки ═══════════ */

export interface Snapshot {
  path: Path;
  value: unknown;
}

export function snapshot(doc: YamlDocument, dtId: string): Snapshot[] {
  const b = base(doc, dtId);
  if (!b) return [];
  return [
    "values",
    "statuses",
    "initial",
    "finals",
    "transitions",
    "attributes",
    "view",
    "maxRows",
  ].map((f) => {
    const raw = doc.get([...b, f]);
    return {
      path: [...b, f],
      value: raw === undefined ? undefined : JSON.parse(JSON.stringify(raw)),
    };
  });
}

export function restore(doc: YamlDocument, snaps: Snapshot[]): void {
  for (const s of snaps) {
    if (s.path[0] !== "dataTypes" || typeof s.path[1] !== "number") continue;
    if (s.value === undefined) (doc.doc as any).deleteIn(s.path as any);
    else doc.set(s.path, s.value);
  }
}

/* ═══════════ тип ═══════════ */

const STARTER: Record<DtKind, Record<string, unknown>> = {
  Enum: { values: [{ id: "value1", name: "Значение 1" }] },
  Workflow: {
    statuses: [
      { id: "new", name: "Новый" },
      { id: "closed", name: "Закрыт" },
    ],
    initial: "new",
    finals: ["closed"],
    transitions: [{ from: "new", to: "closed" }],
  },
  Table: {
    attributes: [{ id: "column1", name: "Колонка 1", dataType: "String" }],
    view: { columns: [{ attribute: "column1", label: "Колонка 1" }] },
  },
};

export function addType(
  doc: YamlDocument,
  data: {
    id: string;
    kind: DtKind;
    name?: string;
    description?: string;
    extra?: Record<string, unknown>;
  },
): string {
  const list = arr(doc.get(["dataTypes"]));
  const used = new Set(list.map((d: any) => str(d?.id)).filter(Boolean));
  const id =
    !itemIdError(data.id) && !used.has(data.id)
      ? data.id
      : uniqueId(data.name || data.kind, used, true, 63);
  const node: Record<string, unknown> = {
    id,
    dataType: data.kind,
    ...(data.name ? { name: data.name } : {}),
    ...(data.description ? { description: data.description } : {}),
    ...JSON.parse(JSON.stringify(STARTER[data.kind])),
  };
  for (const [k, v] of Object.entries(data.extra ?? {})) {
    if (v !== undefined) node[k] = v;
  }
  doc.set(["dataTypes"], [...list, node]);
  settle(doc, ["dataTypes", list.length]);
  return id;
}

export function removeType(doc: YamlDocument, dtId: string): void {
  const list = arr(doc.get(["dataTypes"]));
  const next = list.filter((d: any) => str(d?.id) !== dtId);
  if (next.length === list.length) return;
  if (next.length) doc.set(["dataTypes"], next);
  else (doc.doc as any).deleteIn(["dataTypes"] as any);
}

export function duplicateType(doc: YamlDocument, dtId: string): string | null {
  const list = arr(doc.get(["dataTypes"]));
  const src = list.find((d: any) => str(d?.id) === dtId);
  if (!src) return null;
  const used = new Set(list.map((d: any) => str(d?.id)).filter(Boolean));
  const id = uniqueId(`${dtId}Copy`, used, true, 63);
  doc.set(
    ["dataTypes"],
    [
      ...list,
      {
        ...JSON.parse(JSON.stringify(src)),
        id,
        name: `${str(src.name) || dtId} (копия)`,
      },
    ],
  );
  return id;
}

export function setTypeField(
  doc: YamlDocument,
  dtId: string,
  field: string,
  value: unknown,
): void {
  const b = base(doc, dtId);
  if (!b || field === "id" || field === "dataType") return;
  put(doc, [...b, field], value);
  settle(doc, b);
}

export function renameType(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): boolean {
  const b = base(doc, oldId);
  if (!b || itemIdError(newId)) return false;
  if (
    arr(doc.get(["dataTypes"])).some(
      (d: any, i: number) => i !== b[1] && str(d?.id) === newId,
    )
  )
    return false;
  put(doc, [...b, "id"], newId);
  return true;
}

export const typeJson = (doc: YamlDocument, dtId: string): string => {
  const b = base(doc, dtId);
  return b ? JSON.stringify(doc.get(b) ?? {}, null, 2) : "";
};

export function importType(
  doc: YamlDocument,
  json: string,
  overwrite = false,
): string {
  const obj = JSON.parse(json);
  if (!obj || typeof obj !== "object" || Array.isArray(obj))
    throw new Error("Ожидался объект типа");
  const id = str(obj.id);
  if (itemIdError(id)) throw new Error("Некорректный id типа");
  const kind = str(obj.dataType);
  if (kind !== "Enum" && kind !== "Workflow" && kind !== "Table")
    throw new Error("dataType: Enum / Workflow / Table");
  const list = arr(doc.get(["dataTypes"]));
  const at = list.findIndex((d: any) => str(d?.id) === id);
  if (at >= 0 && !overwrite) throw new Error(`Тип «${id}» уже существует`);
  const next = list.slice();
  if (at >= 0) next[at] = obj;
  else next.push(obj);
  doc.set(["dataTypes"], next);
  settle(doc, ["dataTypes", at >= 0 ? at : next.length - 1]);
  return id;
}

/* ═══════════ элементы ═══════════ */

export function addItem(
  doc: YamlDocument,
  dtId: string,
  name?: string,
  id?: string,
): string | null {
  const b = base(doc, dtId);
  if (!b) return null;
  const kind = kindAt(doc, b);
  if (!kind) return null;
  const p: Path = [...b, fieldOf(kind)];
  const list = arr(doc.get(p));
  const used = new Set(list.map((x: any) => str(x?.id)).filter(Boolean));
  const wanted = str(id).trim();
  const newId =
    !itemIdError(wanted) && !used.has(wanted)
      ? wanted
      : uniqueId(
          name || wanted || (kind === "Table" ? "column" : "item"),
          used,
        );
  const node: Record<string, unknown> = { id: newId };
  if (kind === "Table") node.dataType = "String";
  const label = str(name).trim();
  if (label && label !== newId) node.name = label;
  put(doc, p, [...list, node]);
  if (kind === "Table") {
    const cols = arr(doc.get([...b, "view", "columns"]));
    put(
      doc,
      [...b, "view", "columns"],
      [...cols, { attribute: newId, label: label || newId }],
    );
  }
  settle(doc, b);
  return newId;
}

export function addItems(
  doc: YamlDocument,
  dtId: string,
  rows: Array<{ id?: string; name?: string }>,
): number {
  let n = 0;
  for (const r of rows) if (addItem(doc, dtId, r.name, r.id)) n++;
  return n;
}

export function setItemField(
  doc: YamlDocument,
  dtId: string,
  index: number,
  field: string,
  value: unknown,
): void {
  const b = base(doc, dtId);
  if (!b) return;
  const kind = kindAt(doc, b);
  if (!kind) return;
  const p: Path = [...b, fieldOf(kind)];
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length) return;
  const node = { ...list[index] };

  if (kind === "Table" && field === "required") {
    const cons = arr(node.constraints).filter(
      (c: any) => str(c?.kind) !== "required",
    );
    if (value === true) cons.push({ kind: "required" });
    if (cons.length) node.constraints = cons;
    else delete node.constraints;
  } else if (value === undefined || value === "" || value === false)
    delete node[field];
  else node[field] = value;

  if (kind === "Table" && field === "dataType" && str(value) !== "Reference")
    delete node.entity;

  const next = list.slice();
  next[index] = node;
  put(doc, p, next);
}

export function removeItem(
  doc: YamlDocument,
  dtId: string,
  index: number,
): boolean {
  const b = base(doc, dtId);
  if (!b) return false;
  const kind = kindAt(doc, b);
  if (!kind) return false;
  const p: Path = [...b, fieldOf(kind)];
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length || list.length <= 1) return false;
  put(
    doc,
    p,
    list.filter((_: any, i: number) => i !== index),
  );
  settle(doc, b);
  return true;
}

export function moveItem(
  doc: YamlDocument,
  dtId: string,
  from: number,
  to: number,
): void {
  const b = base(doc, dtId);
  if (!b) return;
  const kind = kindAt(doc, b);
  if (!kind) return;
  const p: Path = [...b, fieldOf(kind)];
  const list = arr(doc.get(p)).slice();
  if (from < 0 || from >= list.length) return;
  const [node] = list.splice(from, 1);
  list.splice(
    Math.max(0, Math.min(to > from ? to - 1 : to, list.length)),
    0,
    node,
  );
  put(doc, p, list);
}

export function renameItem(
  doc: YamlDocument,
  dtId: string,
  index: number,
  newId: string,
): boolean {
  const b = base(doc, dtId);
  if (!b) return false;
  const kind = kindAt(doc, b);
  if (!kind) return false;
  const p: Path = [...b, fieldOf(kind)];
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length) return false;
  const oldId = str(list[index]?.id);
  const wanted = str(newId).trim();
  if (itemIdError(wanted) || wanted === oldId) return false;
  if (list.some((x: any, i: number) => i !== index && str(x?.id) === wanted))
    return false;

  const next = list.slice();
  next[index] = { ...next[index], id: wanted };
  put(doc, p, next);

  if (kind === "Workflow") {
    if (str(doc.get([...b, "initial"])) === oldId)
      put(doc, [...b, "initial"], wanted);
    const finals = listOf(doc, b, "finals").map(str);
    if (finals.includes(oldId))
      put(
        doc,
        [...b, "finals"],
        finals.map((f) => (f === oldId ? wanted : f)),
      );
    const tr = listOf(doc, b, "transitions");
    if (tr.length)
      put(
        doc,
        [...b, "transitions"],
        tr.map((t: any) => ({
          ...t,
          from: str(t?.from) === oldId ? wanted : str(t?.from),
          to: str(t?.to) === oldId ? wanted : str(t?.to),
        })),
      );
    const view = listOf(doc, b, "view");
    if (view.length)
      put(
        doc,
        [...b, "view"],
        view.map((v: any) =>
          str(v?.status) === oldId ? { ...v, status: wanted } : v,
        ),
      );
  }
  if (kind === "Enum") {
    const view = listOf(doc, b, "view");
    if (view.length)
      put(
        doc,
        [...b, "view"],
        view.map((v: any) =>
          str(v?.value) === oldId ? { ...v, value: wanted } : v,
        ),
      );
  }
  if (kind === "Table") {
    const cols = arr(doc.get([...b, "view", "columns"]));
    if (cols.length)
      put(
        doc,
        [...b, "view", "columns"],
        cols.map((c: any) =>
          str(c?.attribute) === oldId ? { ...c, attribute: wanted } : c,
        ),
      );
    const sorting = arr(doc.get([...b, "view", "sortingBy", "columns"]));
    if (sorting.length)
      put(
        doc,
        [...b, "view", "sortingBy", "columns"],
        sorting.map((c: any) =>
          str(c?.column) === oldId ? { ...c, column: wanted } : c,
        ),
      );
    const def = doc.get([...b, "view", "sortingBy", "default"]);
    if (def && typeof def === "object" && str((def as any).column) === oldId) {
      put(doc, [...b, "view", "sortingBy", "default"], {
        ...(def as any),
        column: wanted,
      });
    }
  }
  settle(doc, b);
  return true;
}

export function normalizeIds(doc: YamlDocument, dtId: string): number {
  const b = base(doc, dtId);
  if (!b) return 0;
  const kind = kindAt(doc, b);
  if (!kind) return 0;
  const f = fieldOf(kind);
  let changed = 0;
  const seen = new Set<string>();
  const total = arr(doc.get([...b, f])).length;
  for (let i = 0; i < total; i++) {
    const node = arr(doc.get([...b, f]))[i];
    if (!node) continue;
    const id = str(node.id);
    if (!itemIdError(id) && !seen.has(id)) {
      seen.add(id);
      continue;
    }
    const next = uniqueId(str(node.name) || id || `item${i + 1}`, seen);
    if (renameItem(doc, dtId, i, next)) {
      seen.add(next);
      changed++;
    }
  }
  return changed;
}

/* ═══════════ Workflow ═══════════ */

export function setInitial(
  doc: YamlDocument,
  dtId: string,
  statusId: string,
): void {
  const b = base(doc, dtId);
  if (!b || kindAt(doc, b) !== "Workflow") return;
  const ids = idsOf(doc, b, "statuses");
  if (!ids.length) return;
  const wanted = str(statusId).trim();
  put(doc, [...b, "initial"], ids.includes(wanted) ? wanted : ids[0]);
  settle(doc, b);
}

export function toggleFinal(
  doc: YamlDocument,
  dtId: string,
  statusId: string,
): void {
  const b = base(doc, dtId);
  if (!b || kindAt(doc, b) !== "Workflow") return;
  if (!idsOf(doc, b, "statuses").includes(statusId)) return;
  const cur = listOf(doc, b, "finals").map(str).filter(Boolean);
  put(
    doc,
    [...b, "finals"],
    cur.includes(statusId)
      ? cur.filter((x) => x !== statusId)
      : [...cur, statusId],
  );
  settle(doc, b);
}

export function toggleTransition(
  doc: YamlDocument,
  dtId: string,
  from: string,
  to: string,
): void {
  const b = base(doc, dtId);
  if (!b || kindAt(doc, b) !== "Workflow") return;
  const ids = idsOf(doc, b, "statuses");
  if (
    !(from === ANY || ids.includes(from)) ||
    !(to === ANY || ids.includes(to)) ||
    from === to
  )
    return;
  const p: Path = [...b, "transitions"];
  const list = arr(doc.get(p));
  const at = list.findIndex(
    (t: any) => str(t?.from) === from && str(t?.to) === to,
  );
  if (at >= 0)
    put(
      doc,
      p,
      list.filter((_: any, i: number) => i !== at),
    );
  else put(doc, p, [...list, { from, to }]);
}

export function setTargets(
  doc: YamlDocument,
  dtId: string,
  from: string,
  targets: string[],
): void {
  const b = base(doc, dtId);
  if (!b || kindAt(doc, b) !== "Workflow") return;
  const ids = idsOf(doc, b, "statuses");
  if (from !== ANY && !ids.includes(from)) return;
  const p: Path = [...b, "transitions"];
  const kept = arr(doc.get(p)).filter((t: any) => str(t?.from) !== from);
  const added = [...new Set(targets)]
    .filter((to) => to !== from && (to === ANY || ids.includes(to)))
    .map((to) => ({ from, to }));
  put(doc, p, [...kept, ...added]);
}

export function clearTransitions(doc: YamlDocument, dtId: string): void {
  const b = base(doc, dtId);
  if (b && kindAt(doc, b) === "Workflow") put(doc, [...b, "transitions"], []);
}

export type FlowPreset =
  | "chain"
  | "fromInitial"
  | "backToInitial"
  | "toFinals"
  | "all";

export function applyPreset(
  doc: YamlDocument,
  dtId: string,
  mode: FlowPreset,
): number {
  const b = base(doc, dtId);
  if (!b || kindAt(doc, b) !== "Workflow") return 0;
  const ids = idsOf(doc, b, "statuses");
  if (ids.length < 2) return 0;
  const p: Path = [...b, "transitions"];
  if (mode === "all") {
    const next: Array<{ from: string; to: string }> = [];
    for (const from of ids)
      for (const to of ids) if (from !== to) next.push({ from, to });
    put(doc, p, next);
    return next.length;
  }
  const initial = str(doc.get([...b, "initial"])) || ids[0];
  const finals = listOf(doc, b, "finals").map(str).filter(Boolean);
  const list = arr(doc.get(p));
  const has = (f: string, t: string) =>
    list.some((x: any) => str(x?.from) === f && str(x?.to) === t);
  const add: Array<{ from: string; to: string }> = [];
  const push = (f: string, t: string) => {
    if (f === t || has(f, t) || add.some((x) => x.from === f && x.to === t))
      return;
    add.push({ from: f, to: t });
  };
  if (mode === "chain")
    for (let i = 0; i < ids.length - 1; i++) push(ids[i], ids[i + 1]);
  if (mode === "fromInitial") for (const id of ids) push(initial, id);
  if (mode === "backToInitial") for (const id of ids) push(id, initial);
  if (mode === "toFinals")
    for (const id of ids) for (const f of finals) push(id, f);
  if (add.length) put(doc, p, [...list, ...add]);
  settle(doc, b);
  return add.length;
}

/* ═══════════ Table: представление ═══════════ */

export function setViewColumn(
  doc: YamlDocument,
  dtId: string,
  attrId: string,
  field: string,
  value: unknown,
): void {
  const b = base(doc, dtId);
  if (!b || kindAt(doc, b) !== "Table") return;
  if (!idsOf(doc, b, "attributes").includes(attrId)) return;
  const p: Path = [...b, "view", "columns"];
  const list = arr(doc.get(p));
  const at = list.findIndex((c: any) => str(c?.attribute) === attrId);
  const node = at >= 0 ? { ...list[at] } : { attribute: attrId };
  if (value === undefined || value === "" || value === false)
    delete node[field];
  else node[field] = value;
  const next = list.slice();
  if (at >= 0) next[at] = node;
  else next.push(node);
  put(doc, p, next);
}

export function setColumnWidth(
  doc: YamlDocument,
  dtId: string,
  attrId: string,
  key: "default" | "min" | "max",
  value: number | undefined,
): void {
  const b = base(doc, dtId);
  if (!b) return;
  const node = arr(doc.get([...b, "view", "columns"])).find(
    (c: any) => str(c?.attribute) === attrId,
  );
  const width: Record<string, number> = { ...(node?.width ?? {}) };
  if (value === undefined) delete width[key];
  else width[key] = value;
  setViewColumn(
    doc,
    dtId,
    attrId,
    "width",
    Object.keys(width).length ? width : undefined,
  );
}

export function setColumnControl(
  doc: YamlDocument,
  dtId: string,
  attrId: string,
  type: string,
): void {
  setViewColumn(doc, dtId, attrId, "control", type ? { type } : undefined);
}

export function toggleSorting(
  doc: YamlDocument,
  dtId: string,
  attrId: string,
): void {
  const b = base(doc, dtId);
  if (!b || kindAt(doc, b) !== "Table") return;
  const p: Path = [...b, "view", "sortingBy", "columns"];
  const list = arr(doc.get(p));
  const at = list.findIndex((c: any) => str(c?.column) === attrId);
  if (at >= 0)
    put(
      doc,
      p,
      list.filter((_: any, i: number) => i !== at),
    );
  else put(doc, p, [...list, { column: attrId, direction: "asc" }]);
}

export function setSortDirection(
  doc: YamlDocument,
  dtId: string,
  attrId: string,
  direction: string,
): void {
  const b = base(doc, dtId);
  if (!b) return;
  const p: Path = [...b, "view", "sortingBy", "columns"];
  const list = arr(doc.get(p));
  const at = list.findIndex((c: any) => str(c?.column) === attrId);
  if (at < 0) return;
  const next = list.slice();
  next[at] = { ...next[at], direction };
  put(doc, p, next);
}

/* ═══════════ цвета ═══════════ */

export type Scheme =
  | "traffic"
  | "ocean"
  | "sunset"
  | "forest"
  | "violet"
  | "mono";

export const SCHEMES: Array<{ key: Scheme; label: string; stops: string[] }> = [
  {
    key: "traffic",
    label: "Светофор",
    stops: ["#4DA3FF", "#34D399", "#FBBF24", "#FB923C", "#F43F5E"],
  },
  {
    key: "ocean",
    label: "Океан",
    stops: ["#22D3EE", "#4DA3FF", "#6366F1", "#A78BFA"],
  },
  {
    key: "sunset",
    label: "Закат",
    stops: ["#FBBF24", "#FB923C", "#F472B6", "#A78BFA"],
  },
  {
    key: "forest",
    label: "Лес",
    stops: ["#86EFAC", "#34D399", "#10B981", "#0F766E"],
  },
  {
    key: "violet",
    label: "Фиолет",
    stops: ["#C4B5FD", "#A78BFA", "#8B5CF6", "#6D28D9"],
  },
  {
    key: "mono",
    label: "Монохром",
    stops: ["#CBD5E1", "#8FA0C2", "#5D6C8F", "#33456E"],
  },
];

export const PALETTE = [
  "#6366F1",
  "#818CF8",
  "#A78BFA",
  "#8B5CF6",
  "#4DA3FF",
  "#22D3EE",
  "#34D399",
  "#10B981",
  "#86EFAC",
  "#FBBF24",
  "#FB923C",
  "#F472B6",
  "#F43F5E",
  "#EC4899",
  "#8FA0C2",
  "#5D6C8F",
  "#33456E",
  "#0F172A",
];

const rgb = (h: string): [number, number, number] => {
  const s = h.replace("#", "");
  const v =
    s.length === 3
      ? s
          .split("")
          .map((c) => c + c)
          .join("")
      : s;
  return [
    parseInt(v.slice(0, 2), 16),
    parseInt(v.slice(2, 4), 16),
    parseInt(v.slice(4, 6), 16),
  ];
};
const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b]
    .map((x) =>
      Math.max(0, Math.min(255, Math.round(x)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

export function ramp(scheme: Scheme, t: number): string {
  const stops = (SCHEMES.find((s) => s.key === scheme) ?? SCHEMES[0]).stops;
  if (stops.length === 1) return stops[0];
  const pos = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const a = rgb(stops[i]);
  const b = rgb(stops[i + 1]);
  return hex(
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  );
}

export function setColor(
  doc: YamlDocument,
  dtId: string,
  itemId: string,
  color: string | undefined,
): void {
  const b = base(doc, dtId);
  if (!b) return;
  const kind = kindAt(doc, b);
  if (!kind || kind === "Table") return;
  const key = kind === "Enum" ? "value" : "status";
  if (!idsOf(doc, b, fieldOf(kind)).includes(itemId)) return;
  const p: Path = [...b, "view"];
  const list = arr(doc.get(p));
  const at = list.findIndex((v: any) => str(v?.[key]) === itemId);
  if (!color) {
    put(
      doc,
      p,
      list.filter((_: any, i: number) => i !== at),
    );
    return;
  }
  const next = list.slice();
  if (at >= 0) next[at] = { ...next[at], [key]: itemId, color };
  else next.push({ [key]: itemId, color });
  put(doc, p, next);
}

export function autoColor(
  doc: YamlDocument,
  dtId: string,
  scheme: Scheme,
): number {
  const b = base(doc, dtId);
  if (!b) return 0;
  const kind = kindAt(doc, b);
  if (!kind || kind === "Table") return 0;
  const key = kind === "Enum" ? "value" : "status";
  const ids = idsOf(doc, b, fieldOf(kind));
  if (!ids.length) return 0;
  put(
    doc,
    [...b, "view"],
    ids.map((id, i) => ({
      [key]: id,
      color: ramp(scheme, ids.length === 1 ? 0 : i / (ids.length - 1)),
    })),
  );
  return ids.length;
}

/* ═══════════ массовый разбор ═══════════ */

export function parseLines(
  text: string,
  existing: string[],
): Array<{ id: string; name: string }> {
  const used = new Set(existing);
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => !!l && !l.startsWith("#"))
    .map((raw) => {
      let id = "";
      let name = "";
      const colon = raw.match(/^([A-Za-z][A-Za-z0-9_]*)\s*[:=]\s*(.+)$/);
      const space = raw.match(/^([A-Za-z][A-Za-z0-9_]*)\s+(.+)$/);
      const only = raw.match(/^([A-Za-z][A-Za-z0-9_]*)$/);
      if (colon) {
        id = colon[1];
        name = colon[2].trim();
      } else if (space) {
        id = space[1];
        name = space[2].trim();
      } else if (only) {
        id = only[1];
      } else {
        name = raw;
      }
      if (!id || itemIdError(id) || used.has(id))
        id = uniqueId(name || raw, used);
      else used.add(id);
      return { id, name: name || id };
    });
}

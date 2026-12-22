import type { YamlDocument } from "../../../yaml/document";

/**
 * Дешёвый доступ к документу: id читаются скалярами из YAML-AST (без toJS всего массива),
 * мутации отслеживаются обёртками, поэтому кэши инвалидируются ТОЛЬКО для затронутых узлов.
 */

interface Tracking {
  inner: any;
  installed: boolean;
  rev: number;
  section: Map<string, number>;
  item: Map<string, Map<number, number>>;
}
const tracking = new WeakMap<object, Tracking>();
const caches = new WeakMap<object, Map<string, { sig: string; value: any }>>();
const lists = new WeakMap<object, Map<string, { sig: string; value: any }>>();

function bump(t: Tracking, path: unknown, structural: boolean): void {
  if (!Array.isArray(path) || !path.length) {
    for (const k of [...t.section.keys()])
      t.section.set(k, (t.section.get(k) ?? 0) + 1);
    t.item.clear();
    return;
  }
  const sec = String(path[0]);
  if (structural || path.length < 2 || typeof path[1] !== "number") {
    t.section.set(sec, (t.section.get(sec) ?? 0) + 1);
    t.item.delete(sec);
  } else {
    let m = t.item.get(sec);
    if (!m) {
      m = new Map();
      t.item.set(sec, m);
    }
    m.set(path[1], (m.get(path[1]) ?? 0) + 1);
  }
}

function install(doc: YamlDocument, t: Tracking): void {
  const d = doc as any;
  const inner = d.doc;
  const wrap = (
    obj: any,
    name: string,
    pathArg: number,
    structural: boolean,
  ) => {
    const orig = obj?.[name];
    if (typeof orig !== "function" || orig.__revWrapped) return;
    const fn = function (this: any, ...args: any[]) {
      bump(t, args[pathArg], structural);
      return orig.apply(this, args);
    };
    (fn as any).__revWrapped = true;
    obj[name] = fn;
  };
  wrap(d, "set", 0, false);
  wrap(d, "appendToArray", 0, true);
  wrap(d, "insertInArray", 0, true);
  wrap(d, "removeFromArray", 0, true);
  wrap(inner, "setIn", 0, false);
  wrap(inner, "addIn", 0, true);
  wrap(inner, "deleteIn", 0, true);
}

function ensure(doc: YamlDocument): Tracking {
  const inner = (doc as any).doc;
  let t = tracking.get(doc);
  if (!t) {
    t = { inner, installed: false, rev: 0, section: new Map(), item: new Map() };
    tracking.set(doc, t);
  }
  if (t.inner !== inner) {
    t.inner = inner;
    t.installed = false;
    for (const k of [...t.section.keys()])
      t.section.set(k, (t.section.get(k) ?? 0) + 1);
    t.item.clear();
  }
  if (!t.installed) {
    install(doc, t);
    t.installed = true;
  }
  return t;
}

/** Явный сброс — вызывать в store.commit после мутации (страховка поверх авто-трекинга). */
export function bumpDocRevision(
  doc: YamlDocument,
  path?: readonly (string | number)[],
): void {
  const t = ensure(doc);
  t.rev++;
  bump(t, path ?? [], !path);
}

/** Сигнатура секции/набора индексов — меняется только когда эти узлы реально правились. */
export function signature(
  doc: YamlDocument,
  sections: string[],
  items?: Record<string, number[]>,
): string {
  const t = ensure(doc);
  let s = `r${t.rev}|`;
  for (const sec of sections) {
    s += `${sec}#${t.section.get(sec) ?? 0}`;
    const m = t.item.get(sec);
    for (const i of items?.[sec] ?? []) s += `.${i}=${m?.get(i) ?? 0}`;
    s += "|";
  }
  return s;
}

export function cached<T>(
  doc: YamlDocument,
  key: string,
  sig: string,
  compute: () => T,
): T {
  ensure(doc);
  let m = caches.get(doc);
  if (!m) {
    m = new Map();
    caches.set(doc, m);
  }
  const hit = m.get(key);
  if (hit && hit.sig === sig) return hit.value as T;
  const value = compute();
  m.set(key, { sig, value });
  return value;
}

// ═══ Индексы секций: id → позиция (без материализации узлов) ═══
const scalarAt = (doc: YamlDocument, path: (string | number)[]): string => {
  const v = (doc.doc as any).getIn(path);
  return v == null ? "" : typeof v === "string" ? v : String(v);
};
const seqSize = (doc: YamlDocument, sec: string): number => {
  const n = (doc.doc as any).getIn([sec]);
  return n && Array.isArray(n.items) ? n.items.length : 0;
};

export interface SectionIndex {
  size: number;
  ids: string[];
  byId: Map<string, number>;
  byIdLow: Map<string, number>;
}

export function sectionIndex(doc: YamlDocument, sec: string): SectionIndex {
  const t = ensure(doc);
  const sig = `${sec}#${t.section.get(sec) ?? 0}|${seqSize(doc, sec)}`;
  let m = lists.get(doc);
  if (!m) {
    m = new Map();
    lists.set(doc, m);
  }
  const hit = m.get(`idx:${sec}`);
  if (hit && hit.sig === sig) return hit.value as SectionIndex;
  const size = seqSize(doc, sec);
  const ids: string[] = new Array(size);
  const byId = new Map<string, number>();
  const byIdLow = new Map<string, number>();
  for (let i = 0; i < size; i++) {
    const id = scalarAt(doc, [sec, i, "id"]);
    ids[i] = id;
    if (id && !byId.has(id)) {
      byId.set(id, i);
      byIdLow.set(id.toLowerCase(), i);
    }
  }
  const value: SectionIndex = { size, ids, byId, byIdLow };
  m.set(`idx:${sec}`, { sig, value });
  return value;
}

export function indexOfId(
  doc: YamlDocument,
  sec: string,
  id: string,
  ci = false,
): number {
  if (!id) return -1;
  const idx = sectionIndex(doc, sec);
  return (ci ? idx.byIdLow.get(id.toLowerCase()) : idx.byId.get(id)) ?? -1;
}

/** Только id/name/type — для RefPicker-списков на 60+ записей. */
export function lightOptions(
  doc: YamlDocument,
  sec: string,
  fields: string[] = ["name", "type"],
): Array<{ id: string; [k: string]: string }> {
  const t = ensure(doc);
  const sig = `${sec}#${t.section.get(sec) ?? 0}|${seqSize(doc, sec)}|${fields.join(",")}`;
  let m = lists.get(doc);
  if (!m) {
    m = new Map();
    lists.set(doc, m);
  }
  const key = `opt:${sec}:${fields.join(",")}`;
  const hit = m.get(key);
  if (hit && hit.sig === sig) return hit.value;
  const size = seqSize(doc, sec);
  const out: Array<{ id: string; [k: string]: string }> = [];
  for (let i = 0; i < size; i++) {
    const id = scalarAt(doc, [sec, i, "id"]);
    if (!id) continue;
    const row: any = { id };
    for (const f of fields) row[f] = scalarAt(doc, [sec, i, f]);
    out.push(row);
  }
  m.set(key, { sig, value: out });
  return out;
}

/** Цепочка индексов по scalar-полю ссылки — без toJS узлов. */
export function refChain(
  doc: YamlDocument,
  sec: string,
  startId: string,
  field: string,
  currentDomain?: string,
): { chain: number[]; external: boolean } {
  const idx = sectionIndex(doc, sec);
  const chain: number[] = [];
  let id = startId;
  let external = false;
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const i = idx.byId.get(id) ?? idx.byIdLow.get(id.toLowerCase()) ?? -1;
    if (i < 0) {
      external = chain.length > 0;
      break;
    }
    chain.push(i);
    const raw = scalarAt(doc, [sec, i, field]);
    if (!raw) break;
    const slash = raw.indexOf("/");
    if (slash >= 0) {
      const dom = raw.slice(0, slash);
      if (currentDomain && dom.toLowerCase() !== currentDomain.toLowerCase()) {
        external = true;
        break;
      }
      id = raw.slice(slash + 1);
    } else id = raw;
  }
  return { chain, external };
}

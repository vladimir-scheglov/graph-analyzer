import type { YamlDocument } from "../yaml/document";
import { bumpDocRevision } from "../sections/views/structure/doc-index";

type Mutator = (doc: YamlDocument) => string | void;

export interface CommitPipelineOptions {
  serialize: (doc: YamlDocument) => string;
  onYaml: (yaml: string) => void;
  delay?: number;
}

export function createCommitPipeline(opts: CommitPipelineOptions) {
  const delay = opts.delay ?? 160;
  let timer: number | null = null;
  let idle: number | null = null;
  let pendingDoc: YamlDocument | null = null;

  const collect = (doc: YamlDocument, fn: Mutator) => {
    const touched = new Set<string>();
    const structural = new Set<string>();
    const d = doc as any;
    const inner = d.doc;
    const note = (p: any, forceStructural: boolean) => {
      if (!Array.isArray(p) || !p.length) {
        structural.add("*");
        return;
      }
      const sec = String(p[0]);
      if (forceStructural || p.length < 2 || typeof p[1] !== "number")
        structural.add(sec);
      else touched.add(`${sec}:${p[1]}`);
    };
    const saved: Array<[any, string, any]> = [];
    const wrap = (obj: any, name: string, forceStructural: boolean) => {
      const orig = obj?.[name];
      if (typeof orig !== "function") return;
      saved.push([obj, name, orig]);
      obj[name] = function (this: any, ...args: any[]) {
        note(args[0], forceStructural);
        return orig.apply(this, args);
      };
    };
    wrap(d, "set", false);
    wrap(d, "appendToArray", true);
    wrap(d, "insertInArray", true);
    wrap(d, "removeFromArray", true);
    wrap(inner, "setIn", false);
    wrap(inner, "addIn", true);
    wrap(inner, "deleteIn", true);
    let result: string | void;
    try {
      result = fn(doc);
    } finally {
      for (const [obj, name, orig] of saved) obj[name] = orig;
    }
    bumpDocRevision(doc);
    return { result, touched, structural };
  };

  const patchSchema = (
    schema: any,
    doc: YamlDocument,
    touched: Set<string>,
    structural: Set<string>,
  ): any => {
    const base = schema && typeof schema === "object" ? schema : {};
    if (!touched.size && !structural.size) return base;

    const readSection = (sec: string): unknown => {
      let v: unknown;
      try {
        v = doc.get([sec]);
      } catch {
        v = undefined;
      }
      const prev = (base as any)[sec];
      if (v === undefined || v === null)
        return Array.isArray(prev) ? [] : (prev ?? []);
      return v;
    };

    if (structural.has("*")) {
      const next: any = { ...base };
      for (const key of Object.keys(base)) {
        if (Array.isArray((base as any)[key])) next[key] = readSection(key);
      }
      return next;
    }

    const next: any = { ...base };
    const perIndex = new Map<string, Set<number>>();
    for (const key of touched) {
      const [sec, rawIdx] = key.split(":");
      if (structural.has(sec)) continue;
      if (!Array.isArray(next[sec])) {
        structural.add(sec);
        continue;
      }
      let s = perIndex.get(sec);
      if (!s) {
        s = new Set();
        perIndex.set(sec, s);
      }
      s.add(Number(rawIdx));
    }
    for (const sec of structural) next[sec] = readSection(sec);
    for (const [sec, indexes] of perIndex) {
      const source = readSection(sec);
      const list = Array.isArray(source) ? (source as any[]).slice() : [];
      for (const i of indexes) {
        if (i < 0 || i >= list.length) continue;
        let node: unknown;
        try {
          node = doc.get([sec, i]);
        } catch {
          node = undefined;
        }
        if (node !== undefined) list[i] = node;
      }
      next[sec] = list;
    }
    return next;
  };

  const flush = (doc?: YamlDocument | null) => {
    const target = doc ?? pendingDoc;
    if (timer != null) {
      window.clearTimeout(timer);
      timer = null;
    }
    if (idle != null && "cancelIdleCallback" in window) {
      (window as any).cancelIdleCallback(idle);
      idle = null;
    }
    if (!target) return;
    pendingDoc = null;
    opts.onYaml(opts.serialize(target));
  };

  const schedule = (doc: YamlDocument) => {
    pendingDoc = doc;
    if (timer != null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      if ("requestIdleCallback" in window) {
        idle = (window as any).requestIdleCallback(
          () => {
            idle = null;
            flush();
          },
          { timeout: 400 },
        );
      } else flush();
    }, delay);
  };

  return {
    /** Выполняет мутацию, обновляет schema только по затронутым узлам. */
    apply(doc: YamlDocument, schema: any, fn: Mutator) {
      const { result, touched, structural } = collect(doc, fn);
      return { result, schema: patchSchema(schema, doc, touched, structural) };
    },
    schedule,
    flush,
    dispose() {
      flush();
    },
  };
}

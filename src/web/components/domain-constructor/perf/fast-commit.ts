import type { YamlDocument, YamlPath } from "../yaml/document";
import type { PathMap } from "../types";
import { parseSectionItem } from "../yaml/parser";
import { bumpDocRevision } from "../sections/views/structure/doc-index";

type Mutator = (doc: YamlDocument) => string | void;

// Модель хранит counterColorPatterns, но YAML может содержать legacy-ключ
// counterColorPattern (ед. ч.) — нормализуем имя секции при трекинге.
const SECTION_ALIAS: Record<string, string> = {
  counterColorPattern: "counterColorPatterns",
};

export interface CommitPipelineOptions {
  serialize: (doc: YamlDocument) => string;
  onYaml: (yaml: string) => void;
  delay?: number;
}

// Активный collect текущей мутации: прямые splice-правки отмечают секцию
// через noteStructuralMutation, чтобы не падать в полный репарс («*»).
const activeNotes = new WeakMap<
  YamlDocument,
  { touched: Set<string>; structural: Set<string> }
>();

/**
 * Отметить структурное изменение секции для мутаций мимо обёрток
 * (node.items.splice / перестановка / createNode-вставка). Вызывается из
 * move/insert-хелперов хендлеров внутри commit. Вне commit — no-op.
 * Заодно инвалидирует кэш toString документа.
 */
export function noteStructuralMutation(
  doc: YamlDocument,
  path: YamlPath,
): void {
  doc.bumpRevision();
  const n = activeNotes.get(doc);
  if (!n) return;
  if (!path.length) {
    n.structural.add("*");
    return;
  }
  n.structural.add(SECTION_ALIAS[String(path[0])] ?? String(path[0]));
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
      const sec = SECTION_ALIAS[String(p[0])] ?? String(p[0]);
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
        // Прямые вызовы inner.setIn/addIn/deleteIn минуют методы YamlDocument —
        // инвалидируем кэш toString (двойной bump для doc.set безвреден).
        d.bumpRevision?.();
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
    activeNotes.set(doc, { touched, structural });
    let result: string | void;
    try {
      result = fn(doc);
    } finally {
      activeNotes.delete(doc);
      for (const [obj, name, orig] of saved) obj[name] = orig;
    }
    // Хендлеры могут мутировать seq-узлы напрямую (node.items.splice —
    // вставка/перестановка с сохранением комментариев). Такие правки не
    // проходят через обёртки выше: если ничего не отмечено, обновляем
    // схему целиком, иначе store отдаст старый объект и UI не перерисуется.
    if (!touched.size && !structural.size) structural.add("*");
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

    // Модель ряда секций «плоская» (uiRules.effect из rule.effect и т.п.),
    // поэтому сырой YAML-объект нельзя класть в schema — парсим элемент
    // тем же парсером, что и при полной загрузке документа.
    const pathMap: PathMap = new Map();
    // Фактический YAML-ключ секции (могут быть legacy-алиасы).
    const yamlKey = (sec: string): string => {
      if (
        sec === "counterColorPatterns" &&
        !Array.isArray(doc.get(["counterColorPatterns"])) &&
        Array.isArray(doc.get(["counterColorPattern"]))
      ) {
        return "counterColorPattern";
      }
      return sec;
    };
    const parseItem = (sec: string, raw: unknown, i: number): unknown => {
      if (!raw || typeof raw !== "object") return raw;
      try {
        const k = yamlKey(sec);
        const path: YamlPath = [k, i];
        return parseSectionItem(k, raw as Record<string, unknown>, path, pathMap) ?? raw;
      } catch {
        return raw;
      }
    };
    const readSection = (sec: string): unknown => {
      let v: unknown;
      try {
        v = doc.get([yamlKey(sec)]);
      } catch {
        v = undefined;
      }
      const prev = (base as any)[sec];
      if (v === undefined || v === null)
        return Array.isArray(prev) ? [] : (prev ?? []);
      if (Array.isArray(v)) return v.map((item, i) => parseItem(sec, item, i));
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
      let source: unknown;
      try {
        source = doc.get([yamlKey(sec)]);
      } catch {
        source = undefined;
      }
      const rawList = Array.isArray(source) ? (source as any[]) : [];
      const prevList = Array.isArray((base as any)[sec]) ? (base as any)[sec] : [];
      const list = rawList.slice();
      for (let i = 0; i < list.length; i++) {
        const raw = list[i];
        if (indexes.has(i)) {
          if (raw !== undefined) list[i] = parseItem(sec, raw, i);
          continue;
        }
        // Нетронутый элемент сохраняем в разобранной форме (стабильная ссылка).
        const prev = prevList[i];
        if (prev && raw && typeof raw === "object" && prev.id === raw.id) {
          list[i] = prev;
        } else if (raw !== undefined) {
          list[i] = parseItem(sec, raw, i);
        }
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

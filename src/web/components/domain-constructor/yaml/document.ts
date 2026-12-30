import {
  parseDocument,
  Document,
  Scalar,
  isSeq,
  isMap,
  isScalar,
  isNode,
  YAMLSeq,
} from "yaml";
import {
  normalizeRqlBlocks,
  preprocess,
  postprocess,
  RQL_MARKER,
  isRqlValue,
  stripRqlPrefix,
  needsBlockLiteral,
} from "./normalize";

export type YamlPath = readonly (string | number)[];

export interface YamlError {
  message: string;
  line: number;
  col: number;
}

export class YamlDocument {
  private originalText: string;
  private sourceText: string;
  readonly doc: Document.Parsed;
  // Ревизия мутаций + кэш toString: три полные сериализации на коммит
  // (before/after/flush) сводятся к одной, пока документ не менялся.
  private rev = 0;
  private cachedRev = -1;
  private cachedText: string | null = null;

  constructor(text: string) {
    // 1) Сначала нормализуем многострочные inline-!rql в block-literal
    // 2) Потом заменяем `!rql` на строковый маркер — парсер не знает про тег
    const prepared = preprocess(normalizeRqlBlocks(text));
    this.sourceText = text;
    this.originalText = prepared;

    this.doc = parseDocument(prepared, {
      keepSourceTokens: true,
      strict: false,
      schema: "core",
    });

    // Постоянный перехват мутаций внутреннего документа: любая правка
    // (в т.ч. сырой doc.doc.deleteIn мимо методов YamlDocument) инвалидирует
    // кэш toString. Обёртки fast-commit оборачивают эти же методы поверх —
    // двойной bump безвреден.
    const inner = this.doc as any;
    for (const name of ["setIn", "addIn", "deleteIn"] as const) {
      const orig = inner[name];
      if (typeof orig !== "function") continue;
      inner[name] = (...args: any[]) => {
        this.rev++;
        return orig.apply(inner, args);
      };
    }
  }

  get errors(): YamlError[] {
    return this.doc.errors.map((e) => ({
      message: e.message,
      line: e.linePos?.[0]?.line ?? 0,
      col: e.linePos?.[0]?.col ?? 0,
    }));
  }

  /** Значение по пути — plain JS. Для RQL-полей срезан `<<RQL>> `-префикс. */
  get<T = unknown>(path: YamlPath): T | undefined {
    const raw = this.doc.getIn(path, true);
    if (raw === undefined || raw === null) return undefined;
    const plain = toPlain(raw);
    return stripRqlPrefix(plain) as T;
  }

  /** Сырой YAML-узел (для сохранения комментариев, range, type). */
  getNode(path: YamlPath): unknown {
    return this.doc.getIn(path, true);
  }

  /**
   * Точечная запись. Plain object / array / scalar оборачивается в YAML-узел,
   * чтобы последующие setIn/deleteIn по вложенным путям не падали.
   */
  set(path: YamlPath, value: unknown): void {
    if (path.length === 0) {
      console.warn("[YamlDocument.set] empty path");
      return;
    }
    try {
      const node = isNode(value) ? value : this.doc.createNode(value);
      this.doc.setIn(path, node);
      // Новые <<RQL>>-маркеры могут быть только во вставленном поддереве —
      // полный обход AST на каждый set делал каскадный rename O(n²).
      this.restoreRqlIn(node);
    } catch (e) {
      console.error("[YamlDocument.set] failed", {
        path,
        value,
        currentYaml: (() => {
          try {
            return this.doc.toString().slice(0, 300);
          } catch {
            return "—";
          }
        })(),
        error: e,
      });
      throw e;
    } finally {
      this.rev++;
    }
  }

  /**
   * Удаление с проверкой родителя — чтобы не падать, если путь невалиден.
   */
  delete(path: YamlPath): void {
    if (path.length === 0) return;
    const parent = this.doc.getIn(path.slice(0, -1) as any, true);
    if (!isMap(parent) && !isSeq(parent)) {
      console.warn("[YamlDocument.delete] parent is not a collection", path);
      return;
    }
    try {
      this.doc.deleteIn(path as any);
    } catch (e) {
      console.error("[YamlDocument.delete] failed", { path, error: e });
      throw e;
    } finally {
      // Удаление не вносит новых маркеров — восстановление не нужно.
      this.rev++;
    }
  }

  /** Инвалидация кэша toString для прямых мутаций AST (splice, commentBefore). */
  bumpRevision(): void {
    this.rev++;
  }

  getRange(path: YamlPath): [number, number] | null {
    const node = this.getNode(path) as any;
    return node?.range ?? null;
  }

  toString(): string {
    // Документ с ошибками парсинга сериализовать нельзя (yaml бросает
    // «Document with errors cannot be stringified») — отдаём исходный текст
    // без изменений, чтобы не потерять правки пользователя и не уронить UI.
    if (this.doc.errors.length > 0) return this.sourceText;
    if (this.cachedText !== null && this.cachedRev === this.rev)
      return this.cachedText;
    // Полный обход — страховка для прямых мутаций (splice/createNode мимо set).
    this.restoreRqlIn(this.doc.contents);
    const text = postprocess(this.doc.toString({ lineWidth: 0 }));
    this.cachedRev = this.rev;
    this.cachedText = text;
    return text;
  }

  isDirty(): boolean {
    return preprocess(this.toString()) !== this.originalText;
  }

  markSaved(): void {
    this.originalText = preprocess(this.toString());
  }

  /**
   * Восстановить block-literal для многострочных `<<RQL>>`-скаляров в поддереве.
   * Нужно, чтобы eemeli/yaml не сериализовал их в одну строку.
   */
  restoreRqlIn(node: unknown): void {
    const fix = (v: unknown): void => {
      if (!isScalar(v) || !isRqlValue(v.value)) return;
      const expr = String(stripRqlPrefix(v.value) ?? "");
      // plain свернёт переводы строк и потеряет структуру — форсируем блок
      v.type = needsBlockLiteral(expr) ? Scalar.BLOCK_LITERAL : Scalar.PLAIN;
    };
    const walk = (n: unknown): void => {
      if (!n) return;
      if (isMap(n)) {
        for (const p of n.items) {
          fix(p.key);
          fix(p.value);
          walk(p.value);
        }
      } else if (isSeq(n)) {
        for (const it of n.items) {
          fix(it);
          walk(it);
        }
      }
    };
    walk(node);
  }

  /**
   * Append в seq по пути.
   * - если по пути не YAMLSeq (undefined / скаляр / map) — создаём пустой YAMLSeq;
   * - item — значение или фабрика (index) => value;
   * - возвращает индекс вставленного элемента.
   */
  appendToArray(path: YamlPath, item: unknown): number {
    let seq = this.doc.getIn(path, true);
    if (!isSeq(seq)) {
      try {
        this.doc.setIn(path, this.doc.createNode([]));
      } catch (e) {
        console.error("[YamlDocument.appendToArray] cannot create seq", {
          path,
          error: e,
        });
        throw e;
      }
      seq = this.doc.getIn(path, true);
    }
    const target = seq as YAMLSeq;
    const i = target.items.length;
    const value =
      typeof item === "function"
        ? (item as (index: number) => unknown)(i)
        : item;
    const node = isNode(value) ? value : this.doc.createNode(value);
    target.add(node);
    this.restoreRqlIn(node);
    this.rev++;
    return i;
  }
}
// ============ YAML-узел → plain JS ============

function toPlain(node: unknown): unknown {
  if (isScalar(node)) return node.value;
  if (isMap(node)) {
    const out: Record<string, unknown> = {};
    for (const pair of node.items) {
      const k = pair.key;
      const key = isScalar(k) ? String(k.value) : String(k);
      out[key] = toPlain(pair.value);
    }
    return out;
  }
  if (isSeq(node)) return node.items.map(toPlain);
  return node;
}

// ============ RQL-поля: запись ============

export function setRql(
  doc: YamlDocument,
  path: YamlPath,
  rql: string | null,
): void {
  if (rql === null || rql === "") {
    doc.doc.setIn(path, null);
    return;
  }
  const scalar = new Scalar(`${RQL_MARKER} ${rql}`);
  scalar.type = needsBlockLiteral(rql) ? Scalar.BLOCK_LITERAL : Scalar.PLAIN;
  doc.doc.setIn(path, scalar);
  doc.bumpRevision();
}

/** Читает RQL-значение (или null, если поле пустое). */
export function getRql(doc: YamlDocument, path: YamlPath): string | null {
  const v = doc.get<string>(path);
  if (v === undefined || v === null || v === "") return null;
  return String(v);
}

/**
 * Удаление элемента seq по индексу. Комментарий перед первым элементом
 * хранится на самой коллекции (commentBefore) и иначе переживает удаление
 * элемента, оседая над следующим — убираем его вместе с элементом.
 */
export function deleteSeqItem(
  doc: YamlDocument,
  path: YamlPath,
  index: number,
): void {
  if (index === 0) {
    const seq = doc.doc.getIn(path as any, true);
    if (isSeq(seq)) (seq as YAMLSeq).commentBefore = undefined;
  }
  doc.doc.deleteIn([...path, index] as any);
  doc.bumpRevision();
}

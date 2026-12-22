import {
  ALIASES,
  FUNCTIONS,
  KEYWORDS,
  findFn,
  CAST_TYPES,
  USER_FIELDS,
} from "./rql-knowledge";

import {
  buildRqlScope,
  enclosingCall,
  callDomain,
  joinPairs,
  localPart,
  SYSTEM_ALIAS_ROOTS,
  type RqlScope,
  type RqlDomainCatalog,
} from "./rql-scope";

export type TokKind =
  | "ws"
  | "comment"
  | "string"
  | "number"
  | "alias"
  | "member"
  | "ident"
  | "keyword"
  | "fn"
  | "op"
  | "punct"
  | "error";

export interface Token {
  kind: TokKind;
  text: string;
  start: number;
  end: number;
}

const KW = new Set(KEYWORDS.map((k) => k.toUpperCase()));
const FN = new Set(FUNCTIONS.map((f) => f.name.toUpperCase()));
const ALIAS_ROOTS = new Set(ALIASES.map((a) => a.name.slice(1).toUpperCase()));

export interface RqlAttrInfo {
  id: string;
  dataType: string;
  /** Отображаемое имя атрибута (name из схемы) — для подсказок. */
  name?: string;
  /** Для Reference — сущность, на которую ссылается атрибут. */
  referenceEntity?: string;
  itemDataType?: string;
  itemReferenceEntity?: string;
}

export interface RqlContextInfo {
  entityAttrs: RqlAttrInfo[];
  rowAttrs: RqlAttrInfo[];
  linkAttrs: RqlAttrInfo[];
  entities: string[];
  linkages: string[];
  domains: string[];
  dataTypes: Array<{ id: string; kind: string; values: string[] }>;
  placement: "entity" | "row" | "link" | "any";
  currentDomain?: string;
  catalog?: RqlDomainCatalog;
  ruleEntity?: string;
  candidateEntity?: string;
  candidateAttrs?: RqlAttrInfo[];
  /** Что обязано вернуть выражение в этом поле. */
  expect?: "condition" | "set" | "value";
  /** Тип атрибута для default — проверка совместимости скаляра. */
  expectDataType?: string;
}

export type ExprShape = "set" | "scalar" | "boolean" | "unknown";

export const SHAPE_LABEL: Record<ExprShape, string> = {
  set: "набор значений",
  scalar: "одно значение",
  boolean: "условие true / false",
  unknown: "не задано",
};

interface TopToken {
  kind: "word" | "op" | "num";
  text: string;
  at: number;
}

function topLevelTokens(t: string): TopToken[] {
  const out: TopToken[] = [];
  let depth = 0,
    q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === "'") {
        if (t[i + 1] === "'") {
          i++;
          continue;
        }
        q = false;
      }
      continue;
    }
    if (c === "'") {
      q = true;
      continue;
    }
    if (c === "-" && t[i + 1] === "-") {
      while (i < t.length && t[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && t[i + 1] === "*") {
      i += 2;
      while (i < t.length && !(t[i] === "*" && t[i + 1] === "/")) i++;
      i++;
      continue;
    }
    if (c === "(" || c === "[") {
      depth++;
      continue;
    }
    if (c === ")" || c === "]") {
      depth--;
      continue;
    }
    if (depth !== 0) continue;
    if (/[A-Za-z_]/.test(c)) {
      const s = i;
      while (i < t.length && /[A-Za-z0-9_]/.test(t[i])) i++;
      out.push({ kind: "word", text: t.slice(s, i), at: s });
      i--;
      continue;
    }
    if (/[0-9]/.test(c)) {
      const s = i;
      while (i < t.length && /[0-9.]/.test(t[i])) i++;
      out.push({ kind: "num", text: t.slice(s, i), at: s });
      i--;
      continue;
    }
    const two = t.slice(i, i + 2);
    if (["!=", "<>", ">=", "<=", "||"].includes(two)) {
      out.push({ kind: "op", text: two, at: i });
      i++;
      continue;
    }
    if ("=<>+-*/%".includes(c)) out.push({ kind: "op", text: c, at: i });
  }
  return out;
}

const CLAUSE_WORDS = new Set([
  "from",
  "join",
  "innerjoin",
  "leftjoin",
  "rightjoin",
  "fulljoin",
  "where",
  "order",
  "group",
  "limit",
  "offset",
  "on",
  "with",
  "as",
  "by",
  "asc",
  "desc",
]);
const COMPARE_OPS = new Set(["=", "!=", "<>", ">", ">=", "<", "<="]);
const LOGIC_WORDS = new Set(["and", "or", "in", "like", "is", "not"]);
const SCALAR_AGGS = ["count", "sum", "avg", "min", "max"];

export interface ShapeInfo {
  shape: ExprShape;
  form: "statement" | "expression" | "empty";
  projection: string;
  aggregate: string | null;
  /** LIMIT 1 / limit(1) — выборка гарантированно из одной строки. */
  singleRow: boolean;
}

/**
 * Ожидаемая форма выражения для поля правила. От эффекта зависит ТОЛЬКО
 * expression (allowed → набор, default → значение); constraint — «условие
 * фильтрации допустимых значений» (zod) и condition всегда возвращают true/false.
 * rql/query — произвольная выборка (например, visualization.variables.rql):
 * форма не ограничивается ни условием, ни набором (undefined).
 */
export function rqlExpectForField(
  fieldName: string,
  effect: string | null | undefined,
): "condition" | "set" | "value" | undefined {
  if (fieldName === "expression") {
    if (effect === "allowed") return "set";
    if (effect === "default") return "value";
    return "condition";
  }
  if (fieldName === "rql" || fieldName === "query") return undefined;
  return "condition";
}

export function expressionShapeInfo(text: string): ShapeInfo {
  const t = text.trim();
  if (!t)
    return {
      shape: "unknown",
      form: "empty",
      projection: "",
      aggregate: null,
      singleRow: false,
    };
  const toks = topLevelTokens(t);

  const limitIdx = toks.findIndex(
    (x) => x.kind === "word" && x.text.toLowerCase() === "limit",
  );
  const limitNum = limitIdx >= 0 ? toks[limitIdx + 1] : null;
  const singleRow =
    (limitNum?.kind === "num" && Number(limitNum.text) === 1) ||
    /\blimit\s*\(\s*1\s*\)/i.test(t);

  const selIdx = toks.findIndex(
    (x) => x.kind === "word" && x.text.toLowerCase() === "select",
  );
  const selTok = selIdx >= 0 ? toks[selIdx] : null;
  const afterSelect = selTok
    ? t.slice(selTok.at + "select".length).trimStart()
    : "";
  const isStatement = !!selTok && !afterSelect.startsWith("(");

  if (isStatement && selTok) {
    const start = selTok.at + "select".length;
    const clause = toks
      .slice(selIdx + 1)
      .find((x) => x.kind === "word" && CLAUSE_WORDS.has(x.text.toLowerCase()));
    const projection = t.slice(start, clause ? clause.at : t.length).trim();
    if (/\barray_agg\s*\(/i.test(projection)) {
      return {
        shape: "set",
        form: "statement",
        projection,
        aggregate: "array_agg",
        singleRow,
      };
    }
    const scalarAgg = projection.match(/\b(count|sum|avg|min|max)\s*\(/i);
    if (scalarAgg) {
      const rest = projection
        .replace(/\b(count|sum|avg|min|max)\s*\([^()]*\)/gi, "")
        .replace(/[,\s]/g, "");
      if (!rest)
        return {
          shape: "scalar",
          form: "statement",
          projection,
          aggregate: scalarAgg[1].toLowerCase(),
          singleRow,
        };
    }
    return {
      shape: singleRow ? "scalar" : "set",
      form: "statement",
      projection,
      aggregate: null,
      singleRow,
    };
  }

  for (const x of toks) {
    if (x.kind === "op" && COMPARE_OPS.has(x.text))
      return {
        shape: "boolean",
        form: "expression",
        projection: "",
        aggregate: null,
        singleRow,
      };
    if (x.kind === "word" && LOGIC_WORDS.has(x.text.toLowerCase()))
      return {
        shape: "boolean",
        form: "expression",
        projection: "",
        aggregate: null,
        singleRow,
      };
  }
  if (/^select\s*\(/i.test(t)) {
    const inner = t.slice(t.indexOf("(") + 1);
    const agg = inner.match(/^\s*(array_agg|count|sum|avg|min|max)\s*\(/i);
    if (agg)
      return {
        shape: agg[1].toLowerCase() === "array_agg" ? "set" : "scalar",
        form: "expression",
        projection: inner,
        aggregate: agg[1].toLowerCase(),
        singleRow,
      };
    return {
      shape: singleRow ? "scalar" : "set",
      form: "expression",
      projection: inner,
      aggregate: null,
      singleRow,
    };
  }
  if (/^array_agg\s*\(/i.test(t))
    return {
      shape: "set",
      form: "expression",
      projection: t,
      aggregate: "array_agg",
      singleRow,
    };
  const lead = t.match(/^([A-Za-z_]\w*)\s*\(/);
  if (lead && SCALAR_AGGS.includes(lead[1].toLowerCase())) {
    return {
      shape: "scalar",
      form: "expression",
      projection: t,
      aggregate: lead[1].toLowerCase(),
      singleRow,
    };
  }
  return {
    shape: "scalar",
    form: "expression",
    projection: t,
    aggregate: null,
    singleRow,
  };
}

export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const push = (kind: TokKind, start: number, end: number) =>
    out.push({ kind, text: src.slice(start, end), start, end });
  while (i < src.length) {
    const start = i;
    const ch = src[i];
    if (/\s/.test(ch)) {
      while (i < src.length && /\s/.test(src[i])) i++;
      push("ws", start, i);
      continue;
    }
    if (ch === "-" && src[i + 1] === "-") {
      while (i < src.length && src[i] !== "\n") i++;
      push("comment", start, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i = Math.min(src.length, i + 2);
      push("comment", start, i);
      continue;
    }
    if (ch === "'") {
      i++;
      while (i < src.length) {
        if (src[i] === "'") {
          if (src[i + 1] === "'") {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      push(
        i <= src.length && src[start] === "'" && src[i - 1] === "'"
          ? "string"
          : "error",
        start,
        i,
      );
      continue;
    }
    if (ch === "@") {
      i++;
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      push("alias", start, i);
      if (src[i] === ".") {
        const ms = i;
        i++;
        while (i < src.length && /[A-Za-z0-9_.]/.test(src[i])) i++;
        push("member", ms, i);
      }
      continue;
    }
    if (/[0-9]/.test(ch)) {
      while (i < src.length && /[0-9.]/.test(src[i])) i++;
      push("number", start, i);
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      const text = src.slice(start, i);
      const up = text.toUpperCase();
      let j = i;
      while (j < src.length && /\s/.test(src[j])) j++;
      const kind: TokKind =
        src[j] === "(" && FN.has(up)
          ? "fn"
          : KW.has(up)
            ? "keyword"
            : FN.has(up)
              ? "fn"
              : ALIAS_ROOTS.has(up)
                ? "alias"
                : "ident";
      push(kind, start, i);
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["!=", "<>", ">=", "<=", "||"].includes(two)) {
      i += 2;
      push("op", start, i);
      continue;
    }
    if ("=<>+-*/%".includes(ch)) {
      i++;
      push("op", start, i);
      continue;
    }
    if ("(),.[]".includes(ch)) {
      i++;
      push("punct", start, i);
      continue;
    }
    i++;
    push("error", start, i);
  }
  return out;
}

export interface Diag {
  severity: "error" | "warning" | "info";
  message: string;
  start: number;
  end: number;
  fix?: { label: string; replace: string; start: number; end: number };
}

export interface RqlContextInfo {
  entityAttrs: RqlAttrInfo[];
  rowAttrs: RqlAttrInfo[];
  linkAttrs: RqlAttrInfo[];
  entities: string[];
  linkages: string[];
  domains: string[];
  dataTypes: Array<{ id: string; kind: string; values: string[] }>;
  placement: "entity" | "row" | "link" | "any";
  currentDomain?: string;
  catalog?: RqlDomainCatalog;
  /** Сущность правила — то, к чему обращается @doc. */
  ruleEntity?: string;
  /** Для allowed на Reference: сущность выбираемых объектов (@item). */
  candidateEntity?: string;
  candidateAttrs?: RqlAttrInfo[];
}

const NUMERIC = new Set(["Integer", "Float", "Counter", "Identifier"]);
/** Системные атрибуты, всегда доступные у @doc (не объявляются в attributes). */
const DOC_SYS_ATTRS = new Set(["id", "label", "createdat", "updatedat", "createdby", "organizationid"]);
const STRINGY = new Set([
  "String",
  "Text",
  "Uuid",
  "Enum",
  "Workflow",
  "Url",
  "Email",
  "Ip",
  "Cidr",
  "Mac",
]);

export function analyze(
  src: string,
  ctx: RqlContextInfo,
): {
  tokens: Token[];
  diags: Diag[];
  usedAliases: string[];
  usedAttrs: string[];
  usedFns: string[];
  complexity: number;
  depth: number;
  scope: RqlScope;
  shape: ExprShape;
  form: ShapeInfo["form"];
  projection: string;
} {
  const tokens = tokenize(src);
  const diags: Diag[] = [];
  const scope = buildRqlScope(src, ctx);
  const significant = tokens.filter(
    (t) => t.kind !== "ws" && t.kind !== "comment",
  );
  const usedAliases = new Set<string>();
  const usedAttrs = new Set<string>();
  const usedFns = new Set<string>();
  let depth = 0,
    maxDepth = 0;

  if (!src.trim()) {
    diags.push({
      severity: "error",
      message: "Пустое RQL-выражение",
      start: 0,
      end: Math.max(1, src.length),
    });
    return {
      tokens,
      diags,
      usedAliases: [],
      usedAttrs: [],
      usedFns: [],
      complexity: 0,
      depth: 0,
      scope,
      shape: "unknown",
      form: "empty",
      projection: "",
    };
  }

  // источники from()/join(): домен и существование элемента
  for (const b of scope.bindings.values()) {
    if (b.implicit || b.kind === "cte") continue;
    if (b.reason === "domain-not-loaded") {
      diags.push({
        severity: "info",
        start: b.sourceStart,
        end: b.sourceStart + b.sourceId.length + 1,
        message: `Домен «${b.domain}» не загружен в кэш — проверка @${b.alias} пропущена. Обновите кэш модели.`,
      });
    } else if (b.reason === "source-not-found") {
      diags.push({
        severity: "warning",
        start: b.sourceStart,
        end: b.sourceStart + b.sourceId.length + 1,
        message: `«${b.sourceId}» не найден среди сущностей и связей домена «${b.domain}»`,
      });
    }
  }

  // ── форма результата под назначение поля ──
  const info = expressionShapeInfo(src);
  const shape = info.shape;
  const trimmed = src.trim();
  if (trimmed && ctx.expect === "set" && shape !== "set") {
    const why =
      info.form === "statement" && info.aggregate
        ? `проекция содержит ${info.aggregate}() — это одно значение`
        : `выражение возвращает ${SHAPE_LABEL[shape]}`;
    diags.push({
      severity: "error",
      message: `Для допустимых значений нужен набор, а ${why}. Замените агрегат на array_agg или уберите внешнее сравнение.`,
      start: 0,
      end: Math.min(src.length, Math.max(1, trimmed.length)),
      fix:
        info.form === "statement" &&
        info.aggregate &&
        info.aggregate !== "array_agg"
          ? {
              label: `Заменить ${info.aggregate}() на array_agg()`,
              replace: src.replace(
                new RegExp(`\\b${info.aggregate}\\s*\\(`, "i"),
                "array_agg(",
              ),
              start: 0,
              end: src.length,
            }
          : {
              label: "Обернуть в array_agg",
              replace: `array_agg(${trimmed})`,
              start: 0,
              end: src.length,
            },
    });
  }
  if (trimmed && ctx.expect === "value" && shape === "set") {
    diags.push({
      severity: "error",
      message:
        info.aggregate === "array_agg"
          ? "array_agg всегда возвращает набор. Для одного значения используйте max()/min() или уберите агрегат и добавьте LIMIT 1."
          : "Значение по умолчанию должно быть одним значением. Добавьте LIMIT 1 или скалярный агрегат.",
      start: 0,
      end: Math.min(src.length, Math.max(1, trimmed.length)),
      fix:
        info.aggregate === "array_agg"
          ? {
              label: "Заменить array_agg() на max()",
              replace: src.replace(/\barray_agg\s*\(/i, "max("),
              start: 0,
              end: src.length,
            }
          : info.form === "statement" && !info.singleRow
            ? {
                label: "Добавить LIMIT 1",
                replace: `${src.replace(/\s+$/, "")}\nLIMIT 1`,
                start: 0,
                end: src.length,
              }
            : undefined,
    });
  }
  if (trimmed && ctx.expect === "condition" && shape === "set") {
    diags.push({
      severity: "warning",
      message:
        "Условие правила должно возвращать true / false. Сравните выборку с числом: select(count(...), from(...), where(...)) > 0.",
      start: 0,
      end: Math.min(src.length, Math.max(1, trimmed.length)),
    });
  }
  if (
    trimmed &&
    ctx.expect === "value" &&
    shape === "scalar" &&
    ctx.expectDataType
  ) {
    const lit = significant[0];
    const numeric = ["Integer", "Float", "Decimal", "Counter"].includes(
      ctx.expectDataType,
    );
    if (lit?.kind === "string" && numeric) {
      diags.push({
        severity: "warning",
        message: `Атрибут имеет тип ${ctx.expectDataType}, а значение задано строкой`,
        start: lit.start,
        end: lit.end,
        fix: {
          label: lit.text.replace(/^'|'$/g, ""),
          replace: lit.text.replace(/^'|'$/g, ""),
          start: lit.start,
          end: lit.end,
        },
      });
    }
    if (
      lit?.kind === "number" &&
      ["String", "Text", "Uuid"].includes(ctx.expectDataType)
    ) {
      diags.push({
        severity: "warning",
        message: `Атрибут имеет тип ${ctx.expectDataType}, а значение задано числом`,
        start: lit.start,
        end: lit.end,
        fix: {
          label: `'${lit.text}'`,
          replace: `'${lit.text}'`,
          start: lit.start,
          end: lit.end,
        },
      });
    }
  }

  // ── стороны связи в on()-условиях join ──
  const resolveRef = (
    ref: string,
  ): {
    side: 1 | 2 | null;
    entity: string | null;
    binding: ReturnType<typeof scope.bindings.get> | null;
  } => {
    const m = ref.match(/^@([A-Za-z_]\w*)\.([\w.]+)$/);
    if (!m) return { side: null, entity: null, binding: null };
    const root = m[1].toLowerCase();
    const head = m[2].split(".")[0].toLowerCase();
    if (root === "doc")
      return { side: null, entity: ctx.ruleEntity ?? null, binding: null };
    const b = scope.bindings.get(root) ?? null;
    if (!b) return { side: null, entity: null, binding: null };
    if (b.kind === "linkage" && (head === "side1" || head === "side2")) {
      return { side: head === "side1" ? 1 : 2, entity: null, binding: b };
    }
    return { side: null, entity: b.sourceId, binding: b };
  };

  for (const pair of joinPairs(src, scope)) {
    const L = resolveRef(pair.left);
    const R = resolveRef(pair.right);
    const check = (
      sideRef: typeof L,
      other: typeof R,
      sideAt: number,
      sideText: string,
      otherText: string,
    ) => {
      if (!sideRef.side || !sideRef.binding?.resolved) return;
      const expected =
        sideRef.side === 1 ? sideRef.binding.side1 : sideRef.binding.side2;
      if (!expected || !other.entity) return;
      if (localPart(expected) === localPart(other.entity)) return;
      const alt = sideRef.side === 1 ? 2 : 1;
      const altExpected =
        alt === 1 ? sideRef.binding.side1 : sideRef.binding.side2;
      const swapHelps =
        !!altExpected && localPart(altExpected) === localPart(other.entity);
      const head =
        sideText.match(/\.(side[12])$/)?.[1] ?? `side${sideRef.side}`;
      const at = sideAt + sideText.length - head.length;
      diags.push({
        severity: "warning",
        message: `Сторона ${sideRef.side} связи «${sideRef.binding.sourceId}» указывает на «${localPart(expected)}», а соединяется с «${localPart(other.entity)}»${swapHelps ? `. Похоже, нужна сторона ${alt}` : ""}.`,
        start: at,
        end: at + head.length,
        fix: swapHelps
          ? {
              label: `Заменить на side${alt}`,
              replace: `side${alt}`,
              start: at,
              end: at + head.length,
            }
          : undefined,
      });
      void otherText;
    };
    check(L, R, pair.leftAt, pair.left, pair.right);
    check(R, L, pair.rightAt, pair.right, pair.left);
  }

  const stack: Array<{ tok: Token; fn?: string; args: number }> = [];
  for (let k = 0; k < significant.length; k++) {
    const t = significant[k];
    const prev = significant[k - 1];
    const next = significant[k + 1];

    if (t.kind === "error") {
      diags.push({
        severity: "error",
        message: t.text.startsWith("'")
          ? "Незакрытая строка"
          : `Недопустимый символ «${t.text}»`,
        start: t.start,
        end: t.end,
      });
    }
    if (t.kind === "punct" && t.text === "(") {
      depth++;
      maxDepth = Math.max(maxDepth, depth);
      const fnTok =
        prev && (prev.kind === "fn" || prev.kind === "ident")
          ? prev
          : undefined;
      stack.push({ tok: t, fn: fnTok?.text, args: 1 });
      if (fnTok) {
        usedFns.add(fnTok.text);
        const doc = findFn(fnTok.text);
        if (!doc && !KW.has(fnTok.text.toUpperCase())) {
          diags.push({
            severity: "warning",
            message: `Неизвестная функция «${fnTok.text}»`,
            start: fnTok.start,
            end: fnTok.end,
          });
        }
        if (doc && fnTok.text.toUpperCase() === "COUNT") {
          const inner = significant[k + 1];
          if (inner && inner.text === "*") {
            diags.push({
              severity: "error",
              message:
                "COUNT(*) запрещён — укажите конкретное поле, например COUNT(@doc.id)",
              start: fnTok.start,
              end: inner.end,
              fix: {
                label: "COUNT(@doc.id)",
                replace: "COUNT(@doc.id)",
                start: fnTok.start,
                end:
                  significant[k + 2]?.text === ")"
                    ? significant[k + 2].end
                    : inner.end,
              },
            });
          }
        }
      }
    }
    if (t.kind === "punct" && t.text === ")") {
      depth--;
      const open = stack.pop();
      if (!open)
        diags.push({
          severity: "error",
          message: "Лишняя закрывающая скобка",
          start: t.start,
          end: t.end,
        });
      else if (open.fn) {
        const doc = findFn(open.fn);
        if (doc) {
          const required = doc.args.filter((a) => !a.optional).length;
          const empty = next === undefined && prev?.text === "(";
          const count = empty ? 0 : open.args;
          if (required > 0 && count < required) {
            diags.push({
              severity: "warning",
              message: `${doc.name}: ожидается аргументов ${required}, указано ${count}`,
              start: open.tok.start,
              end: t.end,
            });
          }
        }
      }
    }
    if (t.kind === "punct" && t.text === "," && stack.length)
      stack[stack.length - 1].args++;

    if (t.kind === "alias") {
      const root = t.text.slice(1);
      const rootLow = root.toLowerCase();
      const rootUp = root.toUpperCase();
      usedAliases.add(t.text);
      const member = next?.kind === "member" ? next : undefined;
      const path = member ? member.text.slice(1) : "";
      const head = path.split(".")[0];
      const memberEnd = member ? member.end : t.end;

      const binding = scope.bindings.get(rootLow);
      const dt = ctx.dataTypes.find((d) => d.id.toUpperCase() === rootUp);

      if (binding) {
        if (head) {
          usedAttrs.add(`${root}.${head}`);
          if (
            binding.resolved &&
            binding.attrs.length &&
            !binding.attrs.some(
              (a) => a.id.toLowerCase() === head.toLowerCase(),
            )
          ) {
            diags.push({
              severity: "warning",
              message:
                binding.kind === "linkage"
                  ? `«${head}» не найден у связи «${binding.sourceId}»: доступны side1, side2 и атрибуты связи`
                  : `Атрибут «${head}» не найден у «${binding.sourceId}» (домен ${binding.domain})`,
              start: member!.start,
              end: memberEnd,
            });
          }
        }
      } else if (SYSTEM_ALIAS_ROOTS.has(rootUp)) {
        if (rootUp === "DOC" && head) {
          usedAttrs.add(head);
          if (
            ctx.entityAttrs.length &&
            !DOC_SYS_ATTRS.has(head.toLowerCase()) &&
            !ctx.entityAttrs.some(
              (a) => a.id.toUpperCase() === head.toUpperCase(),
            )
          ) {
            diags.push({
              severity: "warning",
              message: `Атрибут «${head}» не найден у сущности`,
              start: member!.start,
              end: memberEnd,
            });
          }
          const attr = ctx.entityAttrs.find(
            (a) => a.id.toUpperCase() === head.toUpperCase(),
          );
          const cmp = significant[k + 2];
          const lit = significant[k + 3];
          if (attr && cmp?.kind === "op" && lit) {
            if (NUMERIC.has(attr.dataType) && lit.kind === "string") {
              diags.push({
                severity: "warning",
                message: `«${attr.id}» имеет тип ${attr.dataType}, но сравнивается со строкой`,
                start: lit.start,
                end: lit.end,
                fix: {
                  label: lit.text.replace(/^'|'$/g, ""),
                  replace: lit.text.replace(/^'|'$/g, ""),
                  start: lit.start,
                  end: lit.end,
                },
              });
            }
            if (STRINGY.has(attr.dataType) && lit.kind === "number") {
              diags.push({
                severity: "warning",
                message: `«${attr.id}» имеет тип ${attr.dataType}, но сравнивается с числом`,
                start: lit.start,
                end: lit.end,
                fix: {
                  label: `'${lit.text}'`,
                  replace: `'${lit.text}'`,
                  start: lit.start,
                  end: lit.end,
                },
              });
            }
          }
        } else if (rootUp === "ROW") {
          if (ctx.placement !== "row")
            diags.push({
              severity: "warning",
              message: "@row доступен только для target: entityAttribute",
              start: t.start,
              end: memberEnd,
            });
          else if (
            head &&
            ctx.rowAttrs.length &&
            !ctx.rowAttrs.some((a) => a.id.toUpperCase() === head.toUpperCase())
          ) {
            diags.push({
              severity: "warning",
              message: `Колонка «${head}» не найдена в таблице`,
              start: member!.start,
              end: memberEnd,
            });
          }
        } else if (rootUp === "LINK") {
          if (ctx.placement !== "link")
            diags.push({
              severity: "warning",
              message: "@link доступен только для target: linkage",
              start: t.start,
              end: memberEnd,
            });
          else if (
            head &&
            ctx.linkAttrs.length &&
            !ctx.linkAttrs.some(
              (a) => a.id.toUpperCase() === head.toUpperCase(),
            )
          ) {
            diags.push({
              severity: "warning",
              message: `Атрибут связи «${head}» не найден`,
              start: member!.start,
              end: memberEnd,
            });
          }
        } else if (rootUp === "CURRENTUSER" && head) {
          if (
            !USER_FIELDS.some((f) => f.id.toUpperCase() === head.toUpperCase())
          ) {
            diags.push({
              severity: "info",
              message: `Поле пользователя «${head}» не входит в стандартный набор`,
              start: member!.start,
              end: memberEnd,
            });
          }
        }
      } else if (dt) {
        if (
          head &&
          dt.values.length &&
          !dt.values.some((v) => v.toUpperCase() === head.toUpperCase())
        ) {
          diags.push({
            severity: "warning",
            message: `Значение «${head}» отсутствует в типе ${dt.id}`,
            start: member!.start,
            end: memberEnd,
          });
        }
      } else if (
        ctx.entities.some((e) => e.toUpperCase() === rootUp) ||
        ctx.linkages.some((e) => e.toUpperCase() === rootUp)
      ) {
        if (head) usedAttrs.add(`${root}.${head}`);
      } else {
        diags.push({
          severity: "warning",
          message: `Алиас «@${root}» не объявлен — добавьте from() или join() с этим псевдонимом`,
          start: t.start,
          end: memberEnd,
        });
      }
    }

    if (t.kind === "keyword" && t.text.toUpperCase() === "CAST") {
      const typeTok = significant[k + 2];
      if (
        typeTok &&
        !CAST_TYPES.some((c) => c.toUpperCase() === typeTok.text.toUpperCase())
      ) {
        diags.push({
          severity: "warning",
          message: `Тип «${typeTok.text}» не входит в список приведений`,
          start: typeTok.start,
          end: typeTok.end,
        });
      }
    }
    if (t.kind === "op" && t.text === "=" && prev?.kind === "op") {
      diags.push({
        severity: "error",
        message: "Двойной оператор",
        start: prev.start,
        end: t.end,
      });
    }
  }
  for (const open of stack) {
    diags.push({
      severity: "error",
      message: `Незакрытая скобка${open.fn ? ` после ${open.fn}` : ""}`,
      start: open.tok.start,
      end: open.tok.end,
    });
  }
  const last = significant[significant.length - 1];
  if (
    last &&
    (last.kind === "op" ||
      (last.kind === "keyword" &&
        ["AND", "OR", "NOT", "IN", "LIKE", "IS"].includes(
          last.text.toUpperCase(),
        )))
  ) {
    diags.push({
      severity: "error",
      message: "Выражение обрывается — не хватает операнда",
      start: last.start,
      end: last.end,
    });
  }
  const complexity = significant.length + usedFns.size * 3 + maxDepth * 2;
  return {
    tokens,
    diags,
    usedAliases: [...usedAliases],
    usedAttrs: [...usedAttrs],
    usedFns: [...usedFns],
    complexity,
    depth: maxDepth,
    scope,
    shape,
    form: info.form,
    projection: info.projection,
  };
}

/* ═══════════ контекст каретки ═══════════ */

export interface CaretContext {
  kind:
    | "alias"
    | "member"
    | "domain"
    | "source"
    | "linkage"
    | "word"
    | "value"
    | "type";
  root?: string;
  prefix: string;
  start: number;
  fn?: string;
  argIndex: number;
  domainArg?: string;
}

export function caretContext(src: string, caret: number): CaretContext {
  const before = src.slice(0, caret);

  let fn: string | undefined;
  let argIndex = 0;
  let inString = false;
  const stack: Array<{ fn?: string; args: number }> = [];
  for (let i = 0; i < before.length; i++) {
    const c = before[i];
    if (c === "'") {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (c === "(") {
      const m = before.slice(0, i).match(/([A-Za-z_][A-Za-z0-9_]*)\s*$/);
      stack.push({ fn: m?.[1], args: 0 });
    } else if (c === ")") stack.pop();
    else if (c === "," && stack.length) stack[stack.length - 1].args++;
  }
  const top = stack[stack.length - 1];
  if (top) {
    fn = top.fn;
    argIndex = top.args;
  }

  const fnLow = (fn ?? "").toLowerCase();
  const isTraversal = [
    "from",
    "join",
    "innerjoin",
    "leftjoin",
    "rightjoin",
    "fulljoin",
    "from_ext",
    "join_ext",
  ].includes(fnLow);
  const domainArg = isTraversal
    ? callDomain(enclosingCall(before, caret), "") || undefined
    : undefined;
  const base = { fn, argIndex, domainArg };

  const wordMatch = before.match(/([A-Za-z_][A-Za-z0-9_]*)$/);
  const word = wordMatch?.[1] ?? "";
  const wordStart = caret - word.length;

  const memberMatch = before.match(/@([A-Za-z0-9_]+)\.([A-Za-z0-9_]*)$/);
  if (memberMatch) {
    return {
      ...base,
      kind: "member",
      root: memberMatch[1],
      prefix: memberMatch[2],
      start: caret - memberMatch[2].length,
    };
  }
  const aliasMatch = before.match(/@([A-Za-z0-9_]*)$/);
  if (aliasMatch)
    return {
      ...base,
      kind: "alias",
      prefix: aliasMatch[1],
      start: caret - aliasMatch[1].length - 1,
    };

  // Только если курсор действительно внутри незакрытой строки:
  // последняя кавычка может быть ЗАКРЫВАЮЩЕЙ (после 'domain' всё
  // ошибочно считалось строкой — функции не предлагались).
  const strMatch = inString ? before.match(/'([^']*)$/) : null;
  if (strMatch) {
    const prefix = strMatch[1];
    const start = caret - prefix.length;
    if (isTraversal && argIndex === 0)
      return { ...base, kind: "domain", prefix, start };
    if (fnLow === "cast" && argIndex === 1)
      return { ...base, kind: "type", prefix, start };
    return { ...base, kind: "value", prefix, start };
  }

  if (isTraversal && argIndex === 1) {
    return {
      ...base,
      kind: fnLow.startsWith("join") ? "linkage" : "source",
      prefix: word,
      start: wordStart,
    };
  }
  if (fnLow === "cast" && argIndex === 1)
    return { ...base, kind: "type", prefix: word, start: wordStart };
  if (word) return { ...base, kind: "word", prefix: word, start: wordStart };
  return { ...base, kind: "value", prefix: "", start: caret };
}

/* ═══════════ форматирование ═══════════ */

export function formatRql(src: string, indent = 2): string {
  const toks = tokenize(src).filter(
    (t) => t.kind !== "ws" && t.kind !== "comment",
  );
  if (!toks.length) return "";
  const pad = (n: number) => " ".repeat(Math.max(0, n) * indent);
  let out = "";
  let level = 0;
  let lineStart = true;
  const nl = () => {
    out = out.replace(/[ \t]+$/, "");
    out += "\n" + pad(level);
    lineStart = true;
  };
  // Клаузы распознаём по тексту, а не по kind: FROM(/WHERE( токенизируются
  // как функции (за ними следует скобка), и проверка kind === "keyword"
  // пропускала их — форматирование не вставляло переносы строк.
  const CLAUSES = new Set([
    "SELECT",
    "FROM",
    "JOIN",
    "LEFT",
    "RIGHT",
    "FULL",
    "INNER",
    "WHERE",
    "GROUP",
    "HAVING",
    "ORDER",
    "WITH",
    "LIMIT",
  ]);
  const wordish = (k: TokKind) => k === "keyword" || k === "fn" || k === "ident";
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const up = t.text.toUpperCase();
    const prev = toks[i - 1];
    if (wordish(t.kind) && CLAUSES.has(up)) {
      if (out.trim()) nl();
      out += t.text;
      lineStart = false;
      continue;
    }
    if (wordish(t.kind) && (up === "AND" || up === "OR")) {
      if (level === 0) nl();
      out += t.text;
      lineStart = false;
      continue;
    }
    if (t.text === "(") {
      out += "(";
      level++;
      continue;
    }
    if (t.text === ")") {
      level--;
      out += ")";
      continue;
    }
    if (t.text === ",") {
      out += ",";
      continue;
    }
    if (t.text === ".") {
      out += ".";
      continue;
    }
    if (t.kind === "member") {
      out += t.text;
      continue;
    }
    if (
      !lineStart &&
      prev &&
      prev.text !== "(" &&
      prev.text !== "." &&
      t.text !== ")" &&
      t.text !== ","
    )
      out += " ";
    out += t.text;
    lineStart = false;
  }
  return out.replace(/[ \t]+\n/g, "\n").trim();
}

export function minifyRql(src: string): string {
  return tokenize(src)
    .filter((t) => t.kind !== "comment")
    .map((t) => (t.kind === "ws" ? " " : t.text))
    .join("")
    .replace(/\s+/g, " ")
    .replace(/\s*([(),.])\s*/g, "$1")
    .replace(/\s*(=|!=|<>|>=|<=|\|\|)\s*/g, " $1 ")
    .trim();
}

/* ═══════════ объяснение ═══════════ */

export interface ExplainNode {
  text: string;
  children: ExplainNode[];
}

export function explainRql(src: string, ctx: RqlContextInfo): ExplainNode[] {
  const toks = tokenize(src).filter(
    (t) => t.kind !== "ws" && t.kind !== "comment",
  );
  if (!toks.length) return [];
  const out: ExplainNode[] = [];
  const attrName = (id: string) =>
    ctx.entityAttrs.find((a) => a.id.toUpperCase() === id.toUpperCase())?.id ??
    id;
  const OP_LABEL: Record<string, string> = {
    "=": "равно", "!=": "не равно", "<>": "не равно", ">": "больше",
    ">=": "не меньше", "<": "меньше", "<=": "не больше", "||": "склейка с",
  };
  const isCallStart = (idx: number) => {
    const t = toks[idx];
    return !!t && (t.kind === "fn" || t.kind === "ident" || t.kind === "keyword") && toks[idx + 1]?.text === "(";
  };
  const callEnd = (open: number): number => {
    let d = 0;
    for (let k = open; k < toks.length; k++) {
      if (toks[k].text === "(") d++;
      else if (toks[k].text === ")") { d--; if (!d) return k; }
    }
    return toks.length - 1;
  };
  const splitArgs = (open: number, close: number): Array<[number, number]> => {
    const ranges: Array<[number, number]> = [];
    let d = 0, s = open;
    for (let k = open; k < close; k++) {
      const tx = toks[k].text;
      if (tx === "(") d++;
      else if (tx === ")") d--;
      else if (tx === "," && d === 0) { ranges.push([s, k]); s = k + 1; }
    }
    if (s < close) ranges.push([s, close]);
    return ranges;
  };
  const describeCall = (name: string, args: string[]): string => {
    const up = name.toUpperCase();
    const doc = findFn(name);
    if (up === "ON") return args.join(" ");
    if (up === "EQ") return `${args[0] ?? "…"} = ${args[1] ?? "…"}`;
    if (up.startsWith("JOIN")) {
      const src = args[1] ?? args[0] ?? "…";
      const alias = args[2] && !args[2].includes("=") ? args[2] : "";
      let s = `Присоединение по связи ${src}${alias ? ` → ${alias}` : ""}`;
      const cond = args[3] ?? (args[2]?.includes("=") ? args[2] : "");
      if (cond) s += `, условие: ${cond}`;
      return s;
    }
    if (up === "FROM") return `Источник ${args[1] ?? args[0] ?? ""}${args[2] ? ` → ${args[2]}` : ""}`;
    if (up === "SELECT") return `Выборка: ${args.join(", ")}`;
    if (up === "WHERE") return `Условие: ${args.join(" ")}`;
    return `${doc?.detail ?? name}(${args.join(", ")})`;
  };
  // Рекурсивный рендер диапазона токенов в читаемую строку (вызовы, сравнения).
  const renderExpr = (start: number, end: number): string => {
    let i = start;
    const readAtom = (): string => {
      const t = toks[i];
      if (!t || i >= end) return "…";
      if (isCallStart(i)) {
        const name = t.text;
        const close = callEnd(i + 1);
        const args = splitArgs(i + 2, Math.min(close, end)).map(([s, e]) => renderExpr(s, e));
        i = Math.min(close + 1, end);
        return describeCall(name, args);
      }
      if (t.kind === "alias") {
        let s = t.text; i++;
        if (toks[i]?.kind === "member" && i < end) { s += toks[i].text; i++; }
        const m = s.match(/^@doc\.(.+)$/i);
        return m ? `атрибут «${attrName(m[1])}»` : s;
      }
      if (t.kind === "member") { i++; return `атрибут «${attrName(t.text.replace(/^\./, ""))}»`; }
      if (t.kind === "string") { i++; return `значение ${t.text}`; }
      if (t.kind === "number") { i++; return `число ${t.text}`; }
      if (t.text === "(") {
        const close = callEnd(i);
        const inner = renderExpr(i + 1, Math.min(close, end));
        i = Math.min(close + 1, end);
        return `(${inner})`;
      }
      i++;
      return t.text;
    };
    const pieces: string[] = [];
    while (i < end) {
      const t = toks[i];
      if (t.text === "," || t.text === ")") { i++; continue; }
      if (t.kind === "keyword" && (t.text.toUpperCase() === "AND" || t.text.toUpperCase() === "OR")) {
        pieces.push(t.text.toUpperCase() === "AND" ? "И" : "ИЛИ"); i++; continue;
      }
      const left = readAtom();
      const op = toks[i];
      if (op && i < end && op.kind === "op") {
        i++; const right = readAtom();
        pieces.push(`${left} ${OP_LABEL[op.text] ?? op.text} ${right}`);
      } else if (op && i < end && op.kind === "keyword" && op.text.toUpperCase() === "IS") {
        i++; const not = toks[i]?.text.toUpperCase() === "NOT"; if (not) i++; i++;
        pieces.push(`${left} ${not ? "заполнено" : "пусто (NULL)"}`);
      } else if (op && i < end && op.kind === "keyword" && (op.text.toUpperCase() === "IN" || op.text.toUpperCase() === "LIKE")) {
        const isIn = op.text.toUpperCase() === "IN";
        i++;
        if (isIn && toks[i]?.text === "(") {
          const close = callEnd(i);
          const parts = splitArgs(i + 1, Math.min(close, end)).map(([s, e]) => renderExpr(s, e));
          i = Math.min(close + 1, end);
          pieces.push(`${left} входит в {${parts.join(", ")}}`);
        } else {
          pieces.push(`${left} похож на ${readAtom()}`);
        }
      } else {
        pieces.push(left);
      }
    }
    return pieces.join(" ").replace(/\s+/g, " ").trim();
  };

  let i = 0;
  const readOperand = (): string => {
    const t = toks[i];
    if (!t) return "…";
    if (t.kind === "alias") {
      let s = t.text;
      i++;
      if (toks[i]?.kind === "member") {
        s += toks[i].text;
        i++;
      }
      const m = s.match(/^@doc\.(.+)$/i);
      return m ? `атрибут «${attrName(m[1])}»` : s;
    }
    if (t.kind === "string") {
      i++;
      return `значение ${t.text}`;
    }
    if (t.kind === "number") {
      i++;
      return `число ${t.text}`;
    }
    if (isCallStart(i)) {
      const name = t.text;
      const close = callEnd(i + 1);
      const args = splitArgs(i + 2, close).map(([s, e]) => renderExpr(s, e));
      i = close + 1;
      return describeCall(name, args);
    }
    i++;
    return t.text;
  };

  // Запрос целиком (SELECT/FROM/…): заголовок + каждый аргумент отдельным шагом,
  // чтобы скобки/запятые не превращались в «пустые» шаги разбора.
  if (isCallStart(0) && callEnd(1) >= toks.length - 1) {
    const name = toks[0].text;
    const doc = findFn(name);
    out.push({ text: `${doc?.detail ?? name} (${name.toUpperCase()})`, children: [] });
    for (const [s, e] of splitArgs(2, callEnd(1))) {
      const txt = renderExpr(s, e);
      if (txt) out.push({ text: txt, children: [] });
    }
    return out;
  }
  while (i < toks.length) {
    const lead = toks[i];
    if (lead.text === "(" || lead.text === ")" || lead.text === ",") {
      i++;
      continue;
    }
    if (
      lead.kind === "keyword" &&
      (lead.text.toUpperCase() === "AND" || lead.text.toUpperCase() === "OR")
    ) {
      out.push({
        text: lead.text.toUpperCase() === "AND" ? "И одновременно" : "ИЛИ любое из",
        children: [],
      });
      i++;
      continue;
    }
    const left = readOperand();
    const op = toks[i];
    if (!op) {
      out.push({ text: left, children: [] });
      break;
    }
    if (op.kind === "op") {
      i++;
      const right = readOperand();
      const label =
        (
          {
            "=": "равно",
            "!=": "не равно",
            "<>": "не равно",
            ">": "больше",
            ">=": "не меньше",
            "<": "меньше",
            "<=": "не больше",
            "||": "склейка с",
          } as Record<string, string>
        )[op.text] ?? op.text;
      out.push({ text: `${left} ${label} ${right}`, children: [] });
    } else if (op.kind === "keyword" && op.text.toUpperCase() === "IS") {
      i++;
      const not = toks[i]?.text.toUpperCase() === "NOT";
      if (not) i++;
      i++;
      out.push({
        text: `${left} ${not ? "заполнено" : "пусто (NULL)"}`,
        children: [],
      });
    } else if (
      op.kind === "keyword" &&
      (op.text.toUpperCase() === "IN" || op.text.toUpperCase() === "LIKE")
    ) {
      const isIn = op.text.toUpperCase() === "IN";
      i++;
      const parts: string[] = [];
      let d = 0;
      if (toks[i]?.text === "(") {
        d = 1;
        i++;
      }
      while (i < toks.length && (d > 0 || (!isIn && parts.length === 0))) {
        if (toks[i].text === "(") d++;
        if (toks[i].text === ")") {
          d--;
          if (!d) {
            i++;
            break;
          }
        }
        if (toks[i].text !== ",") parts.push(toks[i].text);
        i++;
        if (!isIn) break;
      }
      out.push({
        text: isIn
          ? `${left} входит в {${parts.join(", ")}}`
          : `${left} похож на ${parts.join(" ")}`,
        children: [],
      });
    } else if (
      op.kind === "keyword" &&
      (op.text.toUpperCase() === "AND" || op.text.toUpperCase() === "OR")
    ) {
      out.push({ text: left, children: [] });
      // соединитель AND/OR будет обработан на следующей итерации
    } else {
      out.push({ text: left, children: [] });
      i++;
    }
  }
  return out;
}

/* ═══════════ песочница ═══════════ */

export interface EvalResult {
  status: "true" | "false" | "unknown" | "error";
  value: unknown;
  reason?: string;
}

export function evaluateRql(
  src: string,
  scope: Record<string, any>,
  user: Record<string, any>,
  roles: string[],
  superAdmin: boolean,
  rqlScope?: RqlScope,
): EvalResult {
  const toks = tokenize(src).filter(
    (t) => t.kind !== "ws" && t.kind !== "comment",
  );
  if (!toks.length)
    return { status: "error", value: null, reason: "Пустое выражение" };
  let p = 0;
  const peek = () => toks[p];
  const eat = (text?: string) => {
    const t = toks[p];
    if (text && t?.text.toUpperCase() !== text.toUpperCase()) return null;
    p++;
    return t;
  };
  const unsupported = (why: string): never => {
    throw Object.assign(new Error(why), { __unknown: true });
  };

  const resolve = (path: string): any => {
    const [root, ...rest] = path.replace(/^@/, "").split(".");
    const up = root.toUpperCase();
    let base: any;
    if (up === "DOC" || up === "ROW" || up === "ITEM")
      base = scope[up === "DOC" ? "doc" : up === "ROW" ? "row" : "item"];
    else if (up === "LINK") base = scope.link;
    else if (up === "CURRENTUSER") base = user;
    else if (up === "CURRENTDATE") return new Date().toISOString().slice(0, 10);
    else if (up === "CURRENTTIME")
      return new Date().toISOString().slice(11, 16);
    else if (up === "CURRENTTIMESTAMP") return new Date().toISOString();
    else if (up === "CURRENTOFDAYOFWEEK" || up === "CURRENTDAYOFWEEK")
      return [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ][new Date().getDay()];
    else if (rqlScope?.bindings.has(root.toLowerCase())) {
      const b = rqlScope.bindings.get(root.toLowerCase())!;
      unsupported(
        `@${root} — данные домена «${b.domain}»: песочница их не загружает`,
      );
    } else return undefined;
    for (const k of rest) {
      if (base == null) return null;
      base = base[k];
    }
    return base === undefined ? null : base;
  };

  const callFn = (name: string, args: any[]): any => {
    const up = name.toUpperCase();
    const s = (v: any) => (v == null ? "" : String(v));
    const n = (v: any) => Number(v) || 0;
    switch (up) {
      case "EQ":
        return args[0] === args[1];
      case "NEQ":
        return args[0] !== args[1];
      case "GT":
        return n(args[0]) > n(args[1]);
      case "GTE":
        return n(args[0]) >= n(args[1]);
      case "LT":
        return n(args[0]) < n(args[1]);
      case "LTE":
        return n(args[0]) <= n(args[1]);
      case "LENGTH":
        return s(args[0]).length;
      case "LOWER":
        return s(args[0]).toLowerCase();
      case "UPPER":
        return s(args[0]).toUpperCase();
      case "TRIM":
        return s(args[0]).trim();
      case "CONCAT":
        return args.map(s).join("");
      case "SUBSTRING":
        return s(args[0]).substr(
          Math.max(0, n(args[1]) - 1),
          args[2] === undefined ? undefined : n(args[2]),
        );
      case "REPLACE":
        return s(args[0]).split(s(args[1])).join(s(args[2]));
      case "CONTAINS":
        return s(args[0]).includes(s(args[1]));
      case "STARTS_WITH":
        return s(args[0]).startsWith(s(args[1]));
      case "ENDS_WITH":
        return s(args[0]).endsWith(s(args[1]));
      case "SPLIT":
        return s(args[0]).split(s(args[1]));
      case "ABS":
        return Math.abs(n(args[0]));
      case "ROUND":
        return Number(
          n(args[0]).toFixed(args[1] === undefined ? 0 : n(args[1])),
        );
      case "FLOOR":
        return Math.floor(n(args[0]));
      case "CEIL":
        return Math.ceil(n(args[0]));
      case "NOW":
        return new Date().toISOString();
      case "SIZE":
        return Array.isArray(args[0]) ? args[0].length : 0;
      case "HASANY":
        return (
          Array.isArray(args[0]) &&
          Array.isArray(args[1]) &&
          args[1].some((v) => args[0].includes(v))
        );
      case "HASALL":
        return (
          Array.isArray(args[0]) &&
          Array.isArray(args[1]) &&
          args[1].every((v) => args[0].includes(v))
        );
      case "HASROLE":
        return roles.includes(s(args[0]));
      case "ISSUPERADMIN":
        return superAdmin;
      case "HASUSERGROUP":
        return roles.includes(s(args[0]));
      case "COALESCE":
        return args.find((a) => a != null) ?? null;
      case "IFNULL":
        return args[0] == null ? args[1] : args[0];
      case "NULLIF":
        return args[0] === args[1] ? null : args[0];
      case "CAST": {
        const t = s(args[1]).toLowerCase();
        if (t === "integer" || t === "float") return n(args[0]);
        if (t === "boolean") return args[0] === true || s(args[0]) === "true";
        return s(args[0]);
      }
      case "UUID":
        return "00000000-0000-4000-8000-000000000000";
      case "DATE_ADD": {
        const d = new Date(args[0]);
        const amt = n(args[1]);
        const unit = s(args[2]).toLowerCase();
        const ms: Record<string, number> = {
          second: 1e3,
          minute: 6e4,
          hour: 36e5,
          day: 864e5,
          week: 6048e5,
        };
        if (unit === "month") d.setMonth(d.getMonth() + amt);
        else if (unit === "year") d.setFullYear(d.getFullYear() + amt);
        else d.setTime(d.getTime() + amt * (ms[unit] ?? 864e5));
        return d.toISOString();
      }
      case "DATE_DIFF": {
        const a = new Date(args[0]).getTime();
        const b = new Date(args[1]).getTime();
        const unit = s(args[2]).toLowerCase();
        const ms: Record<string, number> = {
          second: 1e3,
          minute: 6e4,
          hour: 36e5,
          day: 864e5,
          week: 6048e5,
        };
        return Math.floor((a - b) / (ms[unit] ?? 864e5));
      }
      case "EXTRACT": {
        const d = new Date(args[1]);
        const part = s(args[0]).toLowerCase();
        if (part === "year") return d.getFullYear();
        if (part === "month") return d.getMonth() + 1;
        if (part === "day") return d.getDate();
        if (part === "hour") return d.getHours();
        if (part === "dow") return d.getDay();
        return 0;
      }
      case "IP_IN_RANGE": {
        const ip = s(args[0]).split(".").map(Number);
        const [net, bitsRaw] = s(args[1]).split("/");
        const bits = Number(bitsRaw ?? 32);
        const base = net.split(".").map(Number);
        const toInt = (o: number[]) =>
          o.reduce((acc, x) => (acc << 8) + (x & 255), 0) >>> 0;
        const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
        return (toInt(ip) & mask) === (toInt(base) & mask);
      }
      case "URL_HOST":
        try {
          return new URL(s(args[0])).host;
        } catch {
          return "";
        }
      case "FROM":
      case "JOIN":
      case "SELECT":
      case "TSRANGE":
      case "COUNT":
      case "SUM":
      case "AVG":
      case "MIN":
      case "MAX":
      case "ARRAY_AGG":
        unsupported(
          `${name} требует данных инсталляции — в песочнице не вычисляется`,
        );
      default:
        unsupported(`Функция ${name} не поддерживается песочницей`);
    }
  };

  const primary = (): any => {
    const t = peek();
    if (!t) throw new Error("Неожиданный конец выражения");
    if (t.text === "(") {
      p++;
      const v = orExpr();
      if (!eat(")")) throw new Error("Ожидалась )");
      return v;
    }
    if (t.text === "[") {
      p++;
      const list: any[] = [];
      while (peek() && peek().text !== "]") {
        list.push(orExpr());
        if (!eat(",")) break;
      }
      eat("]");
      return list;
    }
    if (t.kind === "string") {
      p++;
      return t.text.slice(1, -1).replace(/''/g, "'");
    }
    if (t.kind === "number") {
      p++;
      return Number(t.text);
    }
    if (t.kind === "alias") {
      p++;
      let path = t.text;
      if (peek()?.kind === "member") {
        path += peek().text;
        p++;
      }
      return resolve(path);
    }
    if (
      t.kind === "keyword" &&
      ["TRUE", "FALSE", "NULL"].includes(t.text.toUpperCase())
    ) {
      p++;
      return t.text.toUpperCase() === "TRUE"
        ? true
        : t.text.toUpperCase() === "FALSE"
          ? false
          : null;
    }
    if (t.kind === "keyword" && t.text.toUpperCase() === "CASE") {
      p++;
      while (peek() && peek().text.toUpperCase() === "WHEN") {
        p++;
        const cond = orExpr();
        if (!eat("THEN")) throw new Error("Ожидался THEN");
        const val = orExpr();
        if (cond) return val;
      }
      if (eat("ELSE")) {
        const v = orExpr();
        eat("END");
        return v;
      }
      eat("END");
      return null;
    }
    if (t.kind === "keyword" && t.text.toUpperCase() === "NOT") {
      p++;
      return !primary();
    }
    if (t.text === "-") {
      p++;
      return -primary();
    }
    if (t.kind === "fn" || t.kind === "ident") {
      p++;
      if (peek()?.text === "(") {
        p++;
        const args: any[] = [];
        while (peek() && peek().text !== ")") {
          args.push(orExpr());
          if (!eat(",")) break;
        }
        if (!eat(")")) throw new Error(`Незакрытый вызов ${t.text}`);
        return callFn(t.text, args);
      }
      return resolve(`@${t.text}`);
    }
    throw new Error(`Неожиданный токен «${t.text}»`);
  };
  const mul = (): any => {
    let l = primary();
    while (peek()?.kind === "op" && ["*", "/", "%"].includes(peek().text)) {
      const op = peek().text;
      p++;
      const r = primary();
      l =
        op === "*"
          ? Number(l) * Number(r)
          : op === "/"
            ? Number(l) / Number(r)
            : Number(l) % Number(r);
    }
    return l;
  };
  const add = (): any => {
    let l = mul();
    while (peek()?.kind === "op" && ["+", "-", "||"].includes(peek().text)) {
      const op = peek().text;
      p++;
      const r = mul();
      l =
        op === "||"
          ? String(l ?? "") + String(r ?? "")
          : op === "+"
            ? Number(l) + Number(r)
            : Number(l) - Number(r);
    }
    return l;
  };
  const cmp = (): any => {
    let l = add();
    const t = peek();
    if (!t) return l;
    if (
      t.kind === "op" &&
      ["=", "!=", "<>", ">", ">=", "<", "<="].includes(t.text)
    ) {
      p++;
      const r = add();
      switch (t.text) {
        case "=":
          return l === r || (l == null && r == null);
        case "!=":
        case "<>":
          return l !== r;
        case ">":
          return Number(l) > Number(r);
        case ">=":
          return Number(l) >= Number(r);
        case "<":
          return Number(l) < Number(r);
        case "<=":
          return Number(l) <= Number(r);
      }
    }
    if (t.kind === "keyword" && t.text.toUpperCase() === "IS") {
      p++;
      const not = eat("NOT");
      eat("NULL");
      return not ? l != null : l == null;
    }
    if (
      t.kind === "keyword" &&
      (t.text.toUpperCase() === "IN" ||
        t.text.toUpperCase() === "LIKE" ||
        t.text.toUpperCase() === "NOT")
    ) {
      const neg = t.text.toUpperCase() === "NOT";
      p++;
      const kw = neg ? peek()?.text.toUpperCase() : t.text.toUpperCase();
      if (neg) p++;
      if (kw === "IN") {
        const list = primary();
        const has = Array.isArray(list) ? list.includes(l) : false;
        return neg ? !has : has;
      }
      if (kw === "LIKE") {
        const pat = String(add() ?? "");
        const re = new RegExp(
          "^" +
            pat
              .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
              .replace(/%/g, ".*")
              .replace(/_/g, ".") +
            "$",
          "i",
        );
        const m = re.test(String(l ?? ""));
        return neg ? !m : m;
      }
    }
    return l;
  };
  const andExpr = (): any => {
    let l = cmp();
    while (peek()?.text.toUpperCase() === "AND") {
      p++;
      const r = cmp();
      l = Boolean(l) && Boolean(r);
    }
    return l;
  };
  const orExpr = (): any => {
    let l = andExpr();
    while (peek()?.text.toUpperCase() === "OR") {
      p++;
      const r = andExpr();
      l = Boolean(l) || Boolean(r);
    }
    return l;
  };

  try {
    const value = orExpr();
    if (p < toks.length)
      return {
        status: "error",
        value: null,
        reason: `Не разобрано: «${toks
          .slice(p)
          .map((t) => t.text)
          .join(" ")}»`,
      };
    if (typeof value === "boolean")
      return { status: value ? "true" : "false", value };
    return {
      status: "unknown",
      value,
      reason: "Выражение возвращает значение, а не условие",
    };
  } catch (e: any) {
    if (e?.__unknown)
      return { status: "unknown", value: null, reason: e.message };
    return {
      status: "error",
      value: null,
      reason: e?.message ?? "Ошибка разбора",
    };
  }
}

import { Scalar } from "yaml";

export const RQL_MARKER = "<<RQL>>";
const MARKER_SP = `${RQL_MARKER} `;

export function isRqlValue(v: unknown): v is string {
  return typeof v === "string" && (v === RQL_MARKER || v.startsWith(MARKER_SP));
}

export function stripRqlPrefix(v: unknown): unknown {
  if (typeof v !== "string") return v;
  if (v === RQL_MARKER) return "";
  if (v.startsWith(MARKER_SP)) return v.slice(MARKER_SP.length);
  return v;
}

/**
 * Нельзя оставлять значение plain-скаляром: YAML свернёт переводы строк
 * в пробелы (именно это и ломалоexpression). Плюс plain не может начинаться
 * с зарезервированных индикаторов и содержать ": " / " #".
 */
export function needsBlockLiteral(expr: string): boolean {
  if (!expr) return false;
  if (expr.includes("\n") || expr.includes("\t")) return true;
  if (/^\s|\s$/.test(expr)) return true;
  if (/^[@`&*!%|>'"{[#]/.test(expr)) return true;
  if (/^[-?:]\s/.test(expr)) return true;
  if (/:\s/.test(expr) || /:$/.test(expr)) return true;
  if (/\s#/.test(expr)) return true;
  return false;
}

export function rqlScalarType(expr: string): Scalar.Type {
  return needsBlockLiteral(expr) ? Scalar.BLOCK_LITERAL : Scalar.PLAIN;
}

/* ═══════════════ разбор строк ═══════════════ */

const KEY_TAG =
  /^(\s*)((?:-\s+)?(?:[A-Za-z_][\w.\-]*|'[^']*'|"[^"]*")\s*:\s*)!rql(?![\w-])[ \t]*(.*)$/;
const SEQ_TAG = /^(\s*)(-\s+)!rql(?![\w-])[ \t]*(.*)$/;
const KEY_ANY =
  /^(\s*)((?:-\s+)?(?:[A-Za-z_][\w.\-]*|'[^']*'|"[^"]*")\s*:\s*)(.*)$/;
const SEQ_ANY = /^(\s*)(-\s+)(.*)$/;
const BLOCK_IND = /^([|>](?:\d[+-]?|[+-]\d?|[+-]?))(\s*#.*)?$/;
const BROKEN_BLOCK = /^([|>](?:\d[+-]?|[+-]\d?|[+-]?))[ \t]+(\S.*)$/;

const indentOf = (l: string): number => l.match(/^\s*/)?.[0].length ?? 0;

interface Tagged {
  indent: string;
  head: string;
  rest: string;
  min: number;
}

function matchTagged(line: string): Tagged | null {
  const k = line.match(KEY_TAG);
  if (k)
    return { indent: k[1], head: k[2], rest: k[3] ?? "", min: k[1].length };
  const s = line.match(SEQ_TAG);
  if (s)
    return { indent: s[1], head: s[2], rest: s[3] ?? "", min: s[1].length };
  return null;
}
function matchAny(line: string): Tagged | null {
  const k = line.match(KEY_ANY);
  if (k)
    return { indent: k[1], head: k[2], rest: k[3] ?? "", min: k[1].length };
  const s = line.match(SEQ_ANY);
  if (s)
    return { indent: s[1], head: s[2], rest: s[3] ?? "", min: s[1].length };
  return null;
}

/** Тело блока: строки с отступом больше ключа; пустые строки внутри сохраняются. */
function collectBody(
  lines: string[],
  start: number,
  min: number,
): { body: string[]; next: number } {
  let j = start;
  let lastNonBlank = -1;
  const acc: string[] = [];
  while (j < lines.length) {
    const l = lines[j];
    if (!l.trim()) {
      acc.push(l);
      j++;
      continue;
    }
    if (indentOf(l) <= min) break;
    acc.push(l);
    lastNonBlank = acc.length - 1;
    j++;
  }
  if (lastNonBlank < 0) return { body: [], next: start };
  return {
    body: acc.slice(0, lastNonBlank + 1),
    next: start + lastNonBlank + 1,
  };
}

function dedent(body: string[]): string[] {
  const solid = body.filter((l) => l.trim());
  if (!solid.length) return body.map(() => "");
  const base = Math.min(...solid.map(indentOf));
  return body.map((l) => (l.trim() ? l.slice(base) : ""));
}

function emitBlock(
  out: string[],
  indent: string,
  head: string,
  expr: string,
  pad: number,
): void {
  out.push(`${indent}${head}|`);
  const sp = " ".repeat(pad);
  const rows = expr.split("\n");
  rows.forEach((row, i) => {
    const prefix = i === 0 ? MARKER_SP : "";
    out.push(row ? `${sp}${prefix}${row}` : "");
  });
}

/* ═══════════════ preprocess ═══════════════ */

/**
 * Снимает тег !rql и внедряет маркер в ЗНАЧЕНИЕ, сохраняя структуру блока.
 *
 * Три формы входа:
 *   key: !rql |            → key: |          + маркер в первую строку тела
 *     expr...                  <<RQL>> expr...
 *   key: !rql expr         → key: <<RQL>> expr        (однострочный plain)
 *   key: !rql expr         → key: |          + маркер (если plain небезопасен)
 *     continuation...          <<RQL>> expr
 *                              continuation...
 *
 * Также лечит уже испорченный файл: `key: !rql | expr...` (контент на той же строке).
 */
export function preprocess(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const tag = matchTagged(line);
    if (!tag) {
      out.push(line);
      i++;
      continue;
    }

    const { indent, head, min } = tag;
    const rest = tag.rest;

    // 1)_ALREADY испорченный блок: индикатор и контент на одной строке
    const broken = rest.match(BROKEN_BLOCK);
    if (broken) {
      const { body, next } = collectBody(lines, i + 1, min);
      const expr = [broken[2], ...dedent(body)].join("\n");
      emitBlock(out, indent, head, expr, min + 2);
      i = next;
      continue;
    }

    // 2) Настоящий блок-скаляр — индикатор остаётся, маркер уходит в тело
    const bi = rest.match(BLOCK_IND);
    if (bi) {
      const { body, next } = collectBody(lines, i + 1, min);
      out.push(`${indent}${head}${bi[1]}${bi[2] ?? ""}`);
      let injected = false;
      for (const bl of body) {
        if (!injected && bl.trim()) {
          out.push(
            bl.replace(/^(\s*)/, (_m, sp: string) => `${sp}${MARKER_SP}`),
          );
          injected = true;
        } else out.push(bl);
      }
      if (!injected) out.push(`${" ".repeat(min + 2)}${RQL_MARKER}`);
      i = next;
      continue;
    }

    // 3) Inline (возможно с продолжением на следующих строках)
    const { body, next } = collectBody(lines, i + 1, min);
    const parts = rest ? [rest, ...dedent(body)] : dedent(body);
    const expr = parts.join("\n");

    if (!expr) out.push(`${indent}${head}${RQL_MARKER}`);
    else if (needsBlockLiteral(expr))
      emitBlock(out, indent, head, expr, min + 2);
    else out.push(`${indent}${head}${MARKER_SP}${expr}`);

    i = next;
  }

  return out.join("\n");
}

/** Совместимость: всю работу теперь делает preprocess. */
export function normalizeRqlBlocks(yaml: string): string {
  return yaml;
}

/* ═══════════════ postprocess ═══════════════ */

function unquote(s: string): string | null {
  if (s.length >= 2 && s[0] === '"' && s.endsWith('"')) {
    return s
      .slice(1, -1)
      .replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_m, g: string) => {
        if (g[0] === "u" || g[0] === "x")
          return String.fromCharCode(parseInt(g.slice(1), 16));
        switch (g) {
          case "n":
            return "\n";
          case "t":
            return "\t";
          case "r":
            return "\r";
          case "0":
            return "\0";
          case "b":
            return "\b";
          case "f":
            return "\f";
          case "v":
            return "\v";
          default:
            return g;
        }
      });
  }
  if (s.length >= 2 && s[0] === "'" && s.endsWith("'")) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return null;
}

/** Возвращает !rql на место, гарантируя валидный YAML. */
export function postprocess(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const node = matchAny(line);
    if (!node) {
      out.push(line);
      i++;
      continue;
    }

    const { indent, head, rest, min } = node;

    // A) Блок: маркер в первой непустой строке тела
    const bi = rest.match(BLOCK_IND);
    if (bi) {
      const { body, next } = collectBody(lines, i + 1, min);
      const firstIdx = body.findIndex((l) => l.trim());
      if (firstIdx < 0) {
        out.push(line);
        i++;
        continue;
      }
      const first = body[firstIdx];
      const trimmed = first.replace(/^\s*/, "");
      if (!isRqlValue(trimmed)) {
        out.push(line);
        i++;
        continue;
      }

      out.push(`${indent}${head}!rql ${bi[1]}${bi[2] ?? ""}`);
      body.forEach((bl, k) => {
        if (k !== firstIdx) {
          out.push(bl);
          return;
        }
        const sp = bl.match(/^\s*/)?.[0] ?? "";
        const stripped = stripRqlPrefix(trimmed) as string;
        out.push(stripped ? `${sp}${stripped}` : "");
      });
      i = next;
      continue;
    }

    // B) Inline-маркер (plain либо в кавычках)
    let expr: string | null = null;
    if (isRqlValue(rest)) expr = stripRqlPrefix(rest) as string;
    else {
      const inner = unquote(rest);
      if (inner !== null && isRqlValue(inner))
        expr = stripRqlPrefix(inner) as string;
    }
    if (expr === null) {
      out.push(line);
      i++;
      continue;
    }

    if (!expr) out.push(`${indent}${head}!rql ""`);
    else if (needsBlockLiteral(expr)) {
      out.push(`${indent}${head}!rql |`);
      const sp = " ".repeat(min + 2);
      expr.split("\n").forEach((row) => out.push(row ? `${sp}${row}` : ""));
    } else out.push(`${indent}${head}!rql ${expr}`);
    i++;
  }

  return out.join("\n");
}

/* ═══════════════ починка файла вне конструктора ═══════════════ */

/**
 * Одноразовый ремонт уже сохранённого битого YAML:
 *   expression: !rql | SELECT ...   →   expression: !rql |
 *                                         SELECT ...
 * Вызывать для code-режима / миграции файлов.
 */
export function repairRqlYaml(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const tag = matchTagged(line);
    const broken = tag?.rest.match(BROKEN_BLOCK);
    if (tag && broken) {
      out.push(`${tag.indent}${tag.head}!rql ${broken[1]}`);
      out.push(`${" ".repeat(tag.min + 2)}${broken[2]}`);
    } else out.push(line);
  }
  return out.join("\n");
}

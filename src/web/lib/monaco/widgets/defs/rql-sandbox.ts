import type { WidgetDef, WidgetContext } from "../types";

export const RQL_SANDBOX_EVENT = "dg-rql-sandbox";

export interface RqlSandboxDetail {
  value: string;
  /** inline — значение в строке поля; block — содержимое block scalar. */
  kind: "inline" | "block";
  /** Строка поля (1-based). */
  line: number;
  /** Для block: последняя строка содержимого. */
  endLine: number;
  fieldIndent: string;
  fieldName: string;
  tagged: boolean;
  entityId: string | null;
  /** Эффект правила (для expression: allowed → набор, default → значение). */
  effect: string | null;
}

const RQL_FIELDS = new Set(["expression", "constraint", "condition", "rql", "query"]);

const indentOf = (t: string): number => (t.match(/^(\s*)/) || ["", ""])[1].length;

/**
 * RQL-поле, владеющее текущей строкой:
 * - сама строка является RQL-полем; либо
 * - курсор внутри block scalar RQL-поля (первая строка выше с меньшим
 *   отступом обязана быть этим полем с block-значением).
 * Без проверки границ блока виджет появлялся на случайных строках.
 */
function findOwnerField(model: any, line: number): { line: number; name: string; indent: string; value: string } | null {
  const lineText = model.getLineContent(line);
  const self = lineText.match(/^(\s*)(?:-\s+)?([a-zA-Z_][\w]*)\s*:\s*(.*?)\s*$/);
  if (self && RQL_FIELDS.has(self[2])) {
    return { line, name: self[2], indent: self[1], value: self[3] };
  }
  const curIndent = indentOf(lineText);
  // Курсор на строке-контейнере (aggregate:, rule: и т.п.) — берём первое
  // RQL-поле ниже, пока отступ не вернётся к текущему.
  if (self && !self[3]) {
    for (let i = line + 1; i <= model.getLineCount(); i++) {
      const t = model.getLineContent(i);
      if (!t.trim() || t.trim().startsWith("#")) continue;
      if (indentOf(t) <= curIndent) break;
      const m = t.match(/^(\s*)(?:-\s+)?([a-zA-Z_][\w]*)\s*:\s*(.*?)\s*$/);
      if (m && RQL_FIELDS.has(m[2])) {
        return { line: i, name: m[2], indent: m[1], value: m[3] };
      }
    }
  }
  for (let i = line - 1; i >= 1; i--) {
    const t = model.getLineContent(i);
    if (!t.trim() || t.trim().startsWith("#")) continue;
    if (indentOf(t) >= curIndent) continue;
    const m = t.match(/^(\s*)(?:-\s+)?([a-zA-Z_][\w]*)\s*:\s*(.*?)\s*$/);
    // Content-строки RQL (SELECT/FROM/WHERE/AND…) не имеют синтаксиса поля —
    // пропускаем их и идём выше к владельцу (в т.ч. при вложенных отступах).
    if (!m) continue;
    if (RQL_FIELDS.has(m[2])) {
      // Владелец — RQL-поле (block или inline многострочный); kind определит extract.
      return { line: i, name: m[2], indent: m[1], value: m[3] };
    }
    // Первое поле с меньшим отступом — не RQL: граница блока, виджет не нужен.
    return null;
  }
  return null;
}

function findEffect(model: any, ownerLine: number, ownerIndent: number): string | null {
  // effect лежит внутри rule — выше expression, но может быть на меньшем
  // отступе (вложенные attributes[].expression). Идём вверх до границы
  // элемента правила (- id:) или начала секции.
  for (let i = ownerLine - 1; i >= Math.max(1, ownerLine - 120); i--) {
    const t = model.getLineContent(i);
    if (!t.trim() || t.trim().startsWith("#")) continue;
    const ind = (t.match(/^(\s*)/) || ["", ""])[1].length;
    if (/^\s*-\s+id\s*:/.test(t) && ind < ownerIndent) break;
    if (ind === 0) break;
    const m = t.match(/^\s*effect\s*:\s*["']?([A-Za-z_]+)/);
    if (m) return m[1];
  }
  return null;
}

function extract(ctx: WidgetContext): RqlSandboxDetail | null {
  const { model, currentLine } = ctx;
  const owner = findOwnerField(model, currentLine);
  if (!owner) return null;

  const entityId = ctx.entity?.entityId ?? null;
  const effect = findEffect(model, owner.line, owner.indent.length);
  const v = owner.value;
  const tagged = /^!rql\b/.test(v);
  const afterTag = tagged ? v.replace(/^!rql\s*/, "") : v;
  const isBlock = /^[|>][+\-]?\s*(#.*)?$/.test(afterTag) || (tagged && afterTag === "");

  if (isBlock) {
    // содержимое block scalar: строки ниже с отступом больше отступа поля
    const fieldInd = owner.indent.length;
    let end = owner.line;
    const content: string[] = [];
    let minInd = Infinity;
    for (let i = owner.line + 1; i <= model.getLineCount(); i++) {
      const t = model.getLineContent(i);
      if (!t.trim()) { content.push(""); end = i; continue; }
      const ind = (t.match(/^(\s*)/) || ["", ""])[1].length;
      if (ind <= fieldInd) break;
      minInd = Math.min(minInd, ind);
      content.push(t);
      end = i;
    }
    if (!content.length) return null;
    const dedent = minInd === Infinity ? fieldInd + 2 : minInd;
    const value = content.map((l) => (l.trim() ? l.slice(dedent) : "")).join("\n").replace(/\s+$/, "");
    return { value, kind: "block", line: owner.line, endLine: end, fieldIndent: owner.indent, fieldName: owner.name, tagged, entityId, effect };
  }

  // inline: значение в той же строке (многострочный plain scalar склеиваем)
  let value = afterTag;
  let end = owner.line;
  const fieldInd = owner.indent.length;
  for (let i = owner.line + 1; i <= model.getLineCount(); i++) {
    const t = model.getLineContent(i);
    if (!t.trim()) break;
    const ind = (t.match(/^(\s*)/) || ["", ""])[1].length;
    if (ind <= fieldInd) break;
    if (/^\s*(?:-\s+)?[a-zA-Z_][\w]*\s*:/.test(t)) break;
    value += " " + t.trim();
    end = i;
  }
  if (!value.trim()) return null;
  return { value: value.trim(), kind: "inline", line: owner.line, endLine: end, fieldIndent: owner.indent, fieldName: owner.name, tagged, entityId, effect };
}

export const rqlSandboxWidget: WidgetDef = {
  id: "rql-sandbox",
  title: "RQL-песочница",
  priority: 92,
  getActions(ctx) {
    const detail = extract(ctx);
    if (!detail) return [];
    return [
      {
        id: "rql-sandbox-open",
        label: "RQL-песочница",
        icon: "science",
        hint: "Отредактировать выражение в песочнице с проверкой и подсказками",
        run: () => {
          window.dispatchEvent(new CustomEvent<RqlSandboxDetail>(RQL_SANDBOX_EVENT, { detail }));
        },
      },
    ];
  },
};

import type { AttributeSchema, Constraint } from "../../types";

export type DiffState = "changed" | "added" | "removed";

export interface DiffField {
  key: string;
  label: string;
  state: DiffState;
  own: unknown;
  parent: unknown;
  ownText: string;
  parentText: string;
}

const boolFmt = (v: unknown) => (v === true ? "да" : "—");
const arrFmt = (v: unknown) =>
  Array.isArray(v) && v.length ? v.join(", ") : "—";

const constraintFmt = (c: Constraint): string => {
  switch (c.kind) {
    case "required":
      return "обязательное";
    case "unique":
      return "уникальное";
    case "range":
      return `диапазон ${c.min ?? "−∞"}…${c.max ?? "∞"}`;
    case "length":
      return `длина ${c.min ?? 1}…${c.max ?? "∞"}`;
    case "size":
      return `размер ${c.min ?? 0}…${c.max ?? "4MB"}`;
    case "regexp":
      return `regexp ${c.regexp ?? ""}`;
    case "mime_types":
      return `MIME: ${(c.mimeTypes ?? []).join(", ")}`;
    default:
      return c.kind;
  }
};

export const constraintsFmt = (v: unknown): string =>
  Array.isArray(v) && v.length
    ? (v as Constraint[]).map(constraintFmt).join(" · ")
    : "—";

const itemFmt = (v: unknown): string => {
  const it = v as AttributeSchema["item"];
  if (!it?.dataType) return "—";
  const cons = it.constraints?.length
    ? ` · ${constraintsFmt(it.constraints)}`
    : "";
  const ent = it.entity ? ` → ${it.entity}` : "";
  return `${it.dataType}${ent}${cons}`;
};

const calcFmt = (v: unknown): string => {
  const c = v as AttributeSchema["calculation"];
  return c?.schemaId || c?.id ? `${c.schemaId ?? "—"} / ${c.id ?? "—"}` : "—";
};

const rulesFmt = (v: unknown): string => {
  const rules = v as AttributeSchema["prefixRules"];
  if (!rules?.length) return "—";
  return rules
    .map(
      (r) => `${r.id}: ${r.attribute} → ${r.source.entity}.${r.source.value}`,
    )
    .join("; ");
};

const text = (v: unknown): string => {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "boolean") return boolFmt(v);
  if (Array.isArray(v)) return v.length ? arrFmt(v) : "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};

interface FieldDef {
  key: string;
  label: string;
  format?: (v: unknown) => string;
}

const FIELDS: FieldDef[] = [
  { key: "name", label: "Название" },
  { key: "description", label: "Описание" },
  { key: "dataType", label: "Тип данных" },
  { key: "readonly", label: "Только чтение", format: boolFmt },
  { key: "searchable", label: "Доступен для поиска", format: boolFmt },
  { key: "entity", label: "Связанная сущность" },
  { key: "item", label: "Элемент массива", format: itemFmt },
  { key: "constraints", label: "Ограничения", format: constraintsFmt },
  { key: "comments", label: "Комментарии к тексту", format: boolFmt },
  { key: "calculation", label: "Расчёт", format: calcFmt },
  { key: "sequence", label: "Последовательность" },
  { key: "template", label: "Шаблон идентификатора" },
  { key: "segment", label: "Сегменты", format: arrFmt },
  { key: "defaultPrefix", label: "Префикс по умолчанию" },
  { key: "incrementTemplate", label: "Шаблон инкремента" },
  { key: "prefixRules", label: "Правила префиксов", format: rulesFmt },
];

/** Пустые значения приводим к undefined: false ≡ не задано, [] ≡ не задано. */
function norm(v: unknown): unknown {
  if (v === undefined || v === null || v === "" || v === false)
    return undefined;
  if (Array.isArray(v)) return v.length ? v : undefined;
  if (typeof v === "object")
    return Object.keys(v as object).length ? v : undefined;
  return v;
}

function stable(v: unknown): string {
  if (v === undefined) return "∅";
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${k}:${stable(norm(o[k]))}`)
      .join(",")}}`;
  }
  return String(v);
}

/** Пофieldовый дифф «своё значение ↔ значение родителя». */
export function diffAttributes(
  own: AttributeSchema,
  parent: AttributeSchema,
): DiffField[] {
  const out: DiffField[] = [];
  const a = own as unknown as Record<string, unknown>;
  const b = parent as unknown as Record<string, unknown>;
  for (const f of FIELDS) {
    const ov = norm(a[f.key]);
    const pv = norm(b[f.key]);
    if (stable(ov) === stable(pv)) continue;
    const fmt = f.format ?? text;
    out.push({
      key: f.key,
      label: f.label,
      state:
        ov === undefined ? "removed" : pv === undefined ? "added" : "changed",
      own: ov,
      parent: pv,
      ownText: fmt(ov),
      parentText: fmt(pv),
    });
  }
  return out;
}

export const diffStateLabel = (s: DiffState): string =>
  s === "added"
    ? "добавлено локально"
    : s === "removed"
      ? "убрано локально"
      : "изменено";

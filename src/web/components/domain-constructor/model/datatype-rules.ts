import type { DataTypeSchema } from "../types";

// ============ kinds ============
export type DataTypeKind = "Enum" | "Workflow" | "Table";

export const DATA_TYPE_KINDS: Array<{
  value: DataTypeKind;
  label: string;
  plural: string;
  glyph: string;
  hue: string;
  hint: string;
}> = [
  {
    value: "Enum",
    label: "Перечисление",
    plural: "Перечисления",
    glyph: "≡",
    hue: "--ent-blue",
    hint: "Фиксированный список значений. Меняется только через схему домена.",
  },
  {
    value: "Workflow",
    label: "Рабочий процесс",
    plural: "Рабочие процессы",
    glyph: "⇄",
    hue: "--ent-violet",
    hint: "Статусная модель: статусы, переходы, начальный и конечные статусы.",
  },
  {
    value: "Table",
    label: "Таблица",
    plural: "Таблицы",
    glyph: "▦",
    hue: "--ent-orange",
    hint: "Набор строк с типизированными колонками внутри объекта сущности.",
  },
];

export function kindMeta(kind: DataTypeKind) {
  return DATA_TYPE_KINDS.find((k) => k.value === kind) ?? DATA_TYPE_KINDS[0];
}

// ============ ID ============
export const MAX_DATA_TYPE_ID = 63;
export const MAX_DATA_ID = 30;

const RESERVED_DEVICE_NAMES = new Set([
  "aux",
  "con",
  "nul",
  "prn",
  ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
]);

/** Data ID: латиница/цифры/_, без зарезервированных имён. */
export function validateDataId(id: string, max = MAX_DATA_ID): string | null {
  if (!id) return "Идентификатор обязателен";
  if (id.length > max) return `Не более ${max} символов`;
  if (!/^[A-Za-z0-9_]+$/.test(id)) return "Только латинские буквы, цифры и _";
  if (RESERVED_DEVICE_NAMES.has(id.toLowerCase()))
    return "Зарезервированное имя";
  return null;
}

export function validateDataTypeId(id: string): string | null {
  const err = validateDataId(id, MAX_DATA_TYPE_ID);
  if (err) return err;
  if (!/^[A-Za-z]/.test(id))
    return "Должен начинаться с буквы (соглашение PascalCase)";
  return null;
}

/** Уникальный id в списке занятых. */
export function uniqueDataId(
  base: string,
  used: Set<string>,
  max = MAX_DATA_ID,
): string {
  const clean = base.replace(/[^A-Za-z0-9_]/g, "_").slice(0, max) || "item";
  if (!used.has(clean)) return clean;
  for (let i = 2; i < 1000; i++) {
    const s = String(i);
    const candidate = clean.slice(0, max - s.length) + s;
    if (!used.has(candidate)) return candidate;
  }
  return clean.slice(0, max - 5) + Date.now().toString(36).slice(-5);
}

// ============ Цвета (zod: isValidCssColor) ============
const CSS_NAMED_COLORS = new Set(
  (
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood " +
    "cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod " +
    "darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon " +
    "darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray " +
    "dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green " +
    "greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon " +
    "lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon " +
    "lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen " +
    "magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue " +
    "mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy " +
    "oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip " +
    "peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
    "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle " +
    "tomato turquoise violet wheat white whitesmoke yellow yellowgreen"
  ).split(" "),
);

export function isValidCssColor(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (/^#([a-f0-9]{3}|[a-f0-9]{6})$/.test(v)) return true;
  return CSS_NAMED_COLORS.has(v);
}

/** #rgb → #rrggbb; обрезает альфу (не поддерживается схемой). */
export function normalizeCssColor(value: string): string {
  const v = value.trim();
  if (/^#[a-f0-9]{3}$/i.test(v)) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`.toUpperCase();
  }
  if (/^#[a-f0-9]{8}$/i.test(v)) return v.slice(0, 7).toUpperCase();
  if (/^#[a-f0-9]{6}$/i.test(v)) return v.toUpperCase();
  return v;
}

export function colorToHex(
  value: string | undefined,
  fallback = "#64748B",
): string {
  if (!value) return fallback;
  const v = normalizeCssColor(value);
  return /^#[a-f0-9]{6}$/i.test(v) ? v : fallback;
}

// ============ Таблица: допустимые типы колонок ============
/** Базовые типы, разрешённые в dataTypes[].attributes[] (Table). */
export const TABLE_COLUMN_BASE_TYPES = [
  "String",
  "Text",
  "Integer",
  "Decimal",
  "Float",
  "Bool",
  "Timestamp",
  "Date",
  "Time",
  "TimestampRange",
  "Uuid",
  "MAC",
  "IpAddress",
  "CIDR",
  "URL",
  "Attachment",
  "Reference",
] as const;

/** Явно запрещённые в таблицах (zod + руководство). */
export const TABLE_FORBIDDEN_TYPES = new Set([
  "Identifier",
  "RQL",
  "Array",
  "Table",
  "Counter",
  "Calculation",
  "Automation",
  "Configuration",
  "Variable",
]);

/** Кастомные типы, разрешённые как тип колонки таблицы. */
export const TABLE_ALLOWED_CUSTOM_KINDS: DataTypeKind[] = ["Enum", "Workflow"];

export const TABLE_ROWID_FORBIDDEN = "rowId";

// ============ Матрица контролов (ячейка таблицы) ============
/** zod: SimpleColumn.control = Text|TextArea|BoolText|Switch|Checkbox|Tag|Level|Link|TreePath */
export type ColumnControlType =
  | "text"
  | "text_area"
  | "bool_text"
  | "switch"
  | "checkbox"
  | "tag"
  | "level"
  | "link"
  | "tree_path";

export const COLUMN_CONTROL_LABELS: Record<ColumnControlType, string> = {
  text: "Однострочный текст",
  text_area: "Многострочный текст",
  bool_text: "Текст для да/нет",
  switch: "Переключатель",
  checkbox: "Флажок",
  tag: "Тег",
  level: "Индикатор уровня",
  link: "Ссылка",
  tree_path: "Путь в дереве",
};

const ALL_TEXTUAL: ColumnControlType[] = ["text", "text_area"];

const COLUMN_CONTROL_MATRIX: Record<string, ColumnControlType[]> = {
  String: ALL_TEXTUAL,
  Text: ALL_TEXTUAL,
  Bool: ["switch", "checkbox", "bool_text"],
  Reference: ["link", "tag"],
  URL: ["link"],
  Attachment: ["text"],
  // кастомные kinds резолвятся отдельно
  Enum: ["tag", "level", "text"],
  Workflow: ["level", "tag", "text"],
};

/**
 * Доступные контролы для колонки таблицы.
 * `resolvedKind` — kind кастомного типа ('Enum' | 'Workflow'), если dataType кастомный.
 */
export function getColumnControls(
  dataType: string,
  resolvedKind?: DataTypeKind,
): ColumnControlType[] {
  if (resolvedKind === "Enum" || resolvedKind === "Workflow") {
    return COLUMN_CONTROL_MATRIX[resolvedKind];
  }
  return COLUMN_CONTROL_MATRIX[dataType] ?? ["text"];
}

export function getDefaultColumnControl(
  dataType: string,
  resolvedKind?: DataTypeKind,
): ColumnControlType {
  return getColumnControls(dataType, resolvedKind)[0] ?? "text";
}

export function controlNeedsBoolTexts(type: string | undefined): boolean {
  return type === "bool_text";
}

// ============ Accessors для view (union в схеме) ============
export interface EnumViewEntry {
  value: string;
  color: string;
}
export interface WorkflowViewEntry {
  status: string;
  color: string;
}

export interface ColumnWidth {
  default?: number;
  min?: number;
  max?: number;
}
export interface ColumnLayout {
  visible?: boolean;
  width?: ColumnWidth;
}
export interface ColumnControl {
  type: ColumnControlType;
  [key: string]: unknown;
}

export interface TableViewColumn {
  id: string;
  attribute: string;
  label?: string;
  control?: ColumnControl;
  layout?: ColumnLayout;
}
export interface TableSortingBy {
  columns?: Array<{ column: string; sorting: string }>;
  default?: { column: string; direction: "asc" | "desc" };
}
export interface TablePaging {
  sizes?: number[];
  defaultSize?: number;
}
export interface TableView {
  columns?: TableViewColumn[];
  sortingBy?: TableSortingBy;
  paging?: TablePaging;
  rowHeight?: number;
}

export function asEnumView(dt: DataTypeSchema): EnumViewEntry[] {
  return Array.isArray(dt.view) ? (dt.view as EnumViewEntry[]) : [];
}
export function asWorkflowView(dt: DataTypeSchema): WorkflowViewEntry[] {
  return Array.isArray(dt.view) ? (dt.view as WorkflowViewEntry[]) : [];
}
export function asTableView(dt: DataTypeSchema): TableView {
  return dt.view && !Array.isArray(dt.view) ? (dt.view as TableView) : {};
}

export function enumColorMap(dt: DataTypeSchema): Map<string, string> {
  return new Map(
    asEnumView(dt)
      .filter((v) => v?.value)
      .map((v) => [v.value, v.color]),
  );
}
export function workflowColorMap(dt: DataTypeSchema): Map<string, string> {
  return new Map(
    asWorkflowView(dt)
      .filter((v) => v?.status)
      .map((v) => [v.status, v.color]),
  );
}

// ============ Прочее ============
export const ANY_STATUS = "*";

export function isWildcard(v: string | undefined): boolean {
  return v === ANY_STATUS;
}

/** Единицы количества элементов для подписей в списке. */
export function countUnit(kind: DataTypeKind, n: number): string {
  const forms =
    kind === "Enum"
      ? ["значение", "значения", "значений"]
      : kind === "Workflow"
        ? ["статус", "статуса", "статусов"]
        : ["колонка", "колонки", "колонок"];
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20))
    return forms[1];
  return forms[2];
}

export function itemCount(dt: DataTypeSchema): number {
  return dt.kind === "Enum"
    ? (dt.values?.length ?? 0)
    : dt.kind === "Workflow"
      ? (dt.statuses?.length ?? 0)
      : (dt.attributes?.length ?? 0);
}

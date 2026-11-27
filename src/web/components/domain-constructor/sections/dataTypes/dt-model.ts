import type { YamlDocument } from "../../yaml/document";

/**
 * Модель раздела dataTypes.
 *
 * Источник — документ, а не результат строгой валидации: Zod разбирает
 * dataTypes единым массивом, и один невалидный элемент (Workflow без
 * обязательного initial) отбрасывает весь раздел. Толерантное чтение
 * не даёт одной ошибке скрыть остальные типы.
 */

export type DtKind = "Enum" | "Workflow" | "Table";
export const ANY = "*";

export const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);
export const low = (v: unknown): string => str(v).trim().toLowerCase();
export const numOr = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};
export const cx = (...p: Array<string | false | null | undefined>): string =>
  p.filter(Boolean).join(" ");

export interface KindMeta {
  value: DtKind;
  label: string;
  plural: string;
  glyph: string;
  hue: string;
  hint: string;
  unit: [string, string, string];
}

export const KINDS: KindMeta[] = [
  {
    value: "Enum",
    label: "Перечисление",
    plural: "Перечисления",
    glyph: "≡",
    hue: "--dt-azure",
    hint: "Фиксированный список значений. Пользователи не могут расширять состав — только схема домена.",
    unit: ["значение", "значения", "значений"],
  },
  {
    value: "Workflow",
    label: "Рабочий процесс",
    plural: "Рабочие процессы",
    glyph: "⇄",
    hue: "--dt-violet",
    hint: "Статусная модель: статусы, разрешённые переходы, начальный и конечные статусы.",
    unit: ["статус", "статуса", "статусов"],
  },
  {
    value: "Table",
    label: "Таблица",
    plural: "Таблицы",
    glyph: "▦",
    hue: "--dt-amber",
    hint: "Набор строк с типизированными колонками внутри объекта сущности.",
    unit: ["колонка", "колонки", "колонок"],
  },
];

export const kindMeta = (k: DtKind): KindMeta =>
  KINDS.find((x) => x.value === k) ?? KINDS[0];

export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}
export const countUnit = (k: DtKind, n: number): string =>
  plural(n, kindMeta(k).unit);

/* ═══════════ идентификаторы ═══════════ */

export const MAX_TYPE_ID = 63;
export const MAX_ITEM_ID = 30;

const RESERVED = new Set([
  "aux",
  "con",
  "nul",
  "prn",
  ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
]);

export function typeIdError(v: string): string | null {
  const s = str(v).trim();
  if (!s) return "ID обязателен";
  if (s.length > MAX_TYPE_ID) return `Не более ${MAX_TYPE_ID} символов`;
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(s))
    return "Латиница, цифры, _; начинается с буквы";
  if (RESERVED.has(s.toLowerCase())) return "Зарезервированное имя";
  return null;
}

export function itemIdError(v: string): string | null {
  const s = str(v).trim();
  if (!s) return "ID обязателен";
  if (s.length > MAX_ITEM_ID) return `Не более ${MAX_ITEM_ID} символов`;
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(s))
    return "Латиница, цифры, _; начинается с буквы";
  if (RESERVED.has(s.toLowerCase())) return "Зарезервированное имя";
  return null;
}

const TRANSLIT: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "c",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

export function translit(name: string): string {
  let out = "";
  for (const ch of str(name).toLowerCase()) out += TRANSLIT[ch] ?? ch;
  return out.replace(/[^A-Za-z0-9_]/g, "_").replace(/^[^A-Za-z]+/, "");
}

export function uniqueId(
  seed: string,
  used: Set<string>,
  pascal = false,
  max = MAX_ITEM_ID,
): string {
  let base = translit(seed) || "item";
  base = pascal
    ? base
        .split("_")
        .filter(Boolean)
        .map((p) => p[0].toUpperCase() + p.slice(1))
        .join("")
    : base[0].toUpperCase() + base.slice(1);
  base = base.slice(0, max - 4) || "Item";
  let id = base;
  let n = 2;
  while (used.has(id)) id = `${base}_${n++}`;
  used.add(id);
  return id;
}

/* ═══════════ типы колонок ═══════════ */

export const COLUMN_TYPES = [
  "String",
  "Text",
  "RichText",
  "Integer",
  "Decimal",
  "Float",
  "Bool",
  "Date",
  "Time",
  "Timestamp",
  "Uuid",
  "Url",
  "Email",
  "Phone",
  "IpAddress",
  "CIDR",
  "MAC",
  "Money",
  "Reference",
];

export const COLUMN_FORBIDDEN = new Set([
  "Array",
  "Table",
  "Attachment",
  "Calculation",
  "RQL",
  "Counter",
  "Identifier",
]);

export const CONTROL_BY_TYPE: Record<string, string[]> = {
  String: ["text", "text_area"],
  Text: ["text_area", "text"],
  RichText: ["rich_text"],
  Integer: ["number"],
  Decimal: ["number"],
  Float: ["number"],
  Money: ["number"],
  Bool: ["switch", "checkbox", "bool_text"],
  Date: ["date"],
  Time: ["time"],
  Timestamp: ["timestamp"],
  Uuid: ["text"],
  Url: ["link", "text"],
  Email: ["text"],
  Phone: ["text"],
  IpAddress: ["text"],
  CIDR: ["text"],
  MAC: ["text"],
  Reference: ["reference"],
};

export const BUILTIN_NAMES = new Set([
  "String",
  "Text",
  "RichText",
  "Integer",
  "Decimal",
  "Float",
  "Bool",
  "Date",
  "Time",
  "Timestamp",
  "TimestampRange",
  "Uuid",
  "Url",
  "URL",
  "Email",
  "Phone",
  "IpAddress",
  "CIDR",
  "MAC",
  "Money",
  "Reference",
  "Array",
  "Table",
  "Identifier",
  "Counter",
  "Attachment",
  "Calculation",
  "RQL",
  "Automation",
  "Configuration",
  "Variable",
  "Enum",
  "Workflow",
]);

export const FQID_RE = /^[a-z0-9][a-z0-9.-]*\/[A-Za-z][A-Za-z0-9_]*$/i;

export const localId = (v: unknown): string => {
  const s = str(v).trim();
  return s.includes("/") ? s.slice(s.indexOf("/") + 1) : s;
};
export const domainOf = (v: unknown): string => {
  const s = str(v).trim();
  return s.includes("/") ? s.slice(0, s.indexOf("/")) : "";
};

export const controlsFor = (dataType: string, kind?: DtKind): string[] =>
  kind === "Enum"
    ? ["tag", "select"]
    : kind === "Workflow"
      ? ["level", "tag"]
      : (CONTROL_BY_TYPE[dataType] ?? ["text"]);

/* ═══════════ записи ═══════════ */

export interface DtItem {
  index: number;
  id: string;
  name: string;
  description: string;
  hidden: boolean;
  color: string;
}
export interface DtTransition {
  index: number;
  from: string;
  to: string;
}
export interface DtColumn {
  index: number;
  id: string;
  name: string;
  description: string;
  dataType: string;
  entity: string;
  required: boolean;
  readonly: boolean;
}
export interface DtViewColumn {
  attribute: string;
  label: string;
  visible: boolean;
  control: string;
  width: { default?: number; min?: number; max?: number };
}

export interface DtRecord {
  index: number;
  id: string;
  kind: DtKind;
  name: string;
  description: string;
  values: DtItem[];
  statuses: DtItem[];
  initial: string;
  finals: string[];
  transitions: DtTransition[];
  columns: DtColumn[];
  viewColumns: DtViewColumn[];
  sorting: Array<{ column: string; direction: string }>;
  maxRows?: number;
  raw: Record<string, unknown>;
}

const readItems = (raw: unknown, colors: Map<string, string>): DtItem[] =>
  arr(raw)
    .map((x: any, index: number) => ({
      index,
      id: str(x?.id),
      name: str(x?.name),
      description: str(x?.description),
      hidden: x?.hidden === true,
      color: colors.get(str(x?.id)) ?? "",
    }))
    .filter((x) => !!x.id);

export function readTypes(doc: YamlDocument | null | undefined): DtRecord[] {
  if (!doc) return [];
  const container = doc.get(["dataTypes"]);
  const list = Array.isArray(container)
    ? container
    : container && typeof container === "object"
      ? Object.values(container as Record<string, unknown>).filter(
          (v) => v && typeof v === "object" && !Array.isArray(v),
        )
      : [];

  const out: DtRecord[] = [];
  list.forEach((node: any, index: number) => {
    const kind = str(node?.dataType) || str(node?.kind);
    if (kind !== "Enum" && kind !== "Workflow" && kind !== "Table") return;
    const id = str(node?.id);
    if (!id) return;

    const colors = new Map<string, string>();
    for (const v of arr(node?.view)) {
      const key = str(v?.value) || str(v?.status);
      if (key) colors.set(key, str(v?.color));
    }

    out.push({
      index,
      id,
      kind: kind as DtKind,
      name: str(node?.name),
      description: str(node?.description),
      values: readItems(node?.values, colors),
      statuses: readItems(node?.statuses, colors),
      initial: str(node?.initial),
      finals: arr(node?.finals).map(str).filter(Boolean),
      transitions: arr(node?.transitions)
        .map((t: any, i: number) => ({
          index: i,
          from: str(t?.from),
          to: str(t?.to),
        }))
        .filter((t) => !!t.from && !!t.to),
      columns: arr(node?.attributes)
        .map((c: any, i: number) => ({
          index: i,
          id: str(c?.id),
          name: str(c?.name),
          description: str(c?.description),
          dataType: str(c?.dataType) || "String",
          entity: str(c?.entity),
          required: arr(c?.constraints).some(
            (x: any) => low(x?.kind) === "required",
          ),
          readonly: c?.readonly === true,
        }))
        .filter((c) => !!c.id),
      viewColumns: arr(node?.view?.columns)
        .map((c: any) => ({
          attribute: str(c?.attribute),
          label: str(c?.label),
          visible: c?.visible !== false,
          control: str(c?.control?.type),
          width: {
            default: numOr(c?.width?.default),
            min: numOr(c?.width?.min),
            max: numOr(c?.width?.max),
          },
        }))
        .filter((c) => !!c.attribute),
      sorting: arr(node?.view?.sortingBy?.columns)
        .map((c: any) => ({
          column: str(c?.column),
          direction: str(c?.direction) || "asc",
        }))
        .filter((c) => !!c.column),
      maxRows: numOr(node?.maxRows),
      raw: (node ?? {}) as Record<string, unknown>,
    });
  });
  return out;
}

export const itemCount = (r: DtRecord): number =>
  r.kind === "Enum"
    ? r.values.length
    : r.kind === "Workflow"
      ? r.statuses.length
      : r.columns.length;

export const itemsOf = (r: DtRecord): DtItem[] =>
  r.kind === "Enum" ? r.values : r.statuses;

export const viewColumnOf = (r: DtRecord, attrId: string): DtViewColumn =>
  r.viewColumns.find((c) => c.attribute === attrId) ?? {
    attribute: attrId,
    label: "",
    visible: true,
    control: "",
    width: {},
  };

/* ═══════════ достижимость ═══════════ */

export function reachableFrom(
  initial: string,
  ids: string[],
  transitions: DtTransition[],
): Set<string> {
  const known = new Set(ids);
  if (!initial || !known.has(initial)) return new Set();
  const reach = new Set<string>([initial]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of transitions) {
      if (t.to === ANY) {
        for (const id of ids)
          if (!reach.has(id)) {
            reach.add(id);
            grew = true;
          }
        continue;
      }
      if (!known.has(t.to) || reach.has(t.to)) continue;
      if (t.from === ANY || reach.has(t.from)) {
        reach.add(t.to);
        grew = true;
      }
    }
  }
  return reach;
}

export const targetsOf = (r: DtRecord, id: string): string[] =>
  r.transitions
    .filter((t) => t.from === id || t.from === ANY)
    .map((t) => t.to)
    .filter((to) => to !== id);

/* ═══════════ валидация ═══════════ */

export interface DtIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  path?: (string | number)[];
}
export interface DtValidation {
  errors: DtIssue[];
  warnings: DtIssue[];
}

export interface ValidateCtx {
  currentDomain: string;
  /** kind пользовательских типов чужих доменов: fqid → kind */
  foreign: Map<string, DtKind>;
  loadedDomains: Set<string>;
}

const readCtx = (doc: YamlDocument, modelIndex: any): ValidateCtx => {
  const currentDomain = str(doc.get(["id"])) || "";
  const foreign = new Map<string, DtKind>();
  const loadedDomains = new Set<string>();
  if (currentDomain) loadedDomains.add(low(currentDomain));

  const sbd = (modelIndex?.schemasByDomain ?? {}) as Record<string, any>;
  for (const [domainId, snap] of Object.entries(sbd)) {
    loadedDomains.add(low(domainId));
    for (const d of arr(snap?.sections?.dataTypes?.items)) {
      const id = str(d?.id);
      const kind = str(d?.dataType) || str(d?.kind);
      if (!id || (kind !== "Enum" && kind !== "Workflow" && kind !== "Table"))
        continue;
      foreign.set(low(`${domainId}/${localId(id)}`), kind as DtKind);
    }
  }
  for (const d of arr(modelIndex?.dataTypes)) {
    const id = str(d?.id);
    const dom = str(d?.domainId) || domainOf(id);
    const kind = str(d?.kind) || str(d?.dataType);
    if (
      !id ||
      !dom ||
      (kind !== "Enum" && kind !== "Workflow" && kind !== "Table")
    )
      continue;
    loadedDomains.add(low(dom));
    foreign.set(low(`${dom}/${localId(id)}`), kind as DtKind);
  }
  for (const d of arr(modelIndex?.domains)) {
    const id = str(d?.id);
    if (id) loadedDomains.add(low(id));
  }
  return { currentDomain, foreign, loadedDomains };
};

export function validateType(
  doc: YamlDocument,
  r: DtRecord,
  allIds: string[],
  ctx: ValidateCtx,
): DtValidation {
  const errors: DtIssue[] = [];
  const warnings: DtIssue[] = [];
  const err = (code: string, message: string, path?: (string | number)[]) =>
    errors.push({ severity: "error", code, message, path });
  const warn = (code: string, message: string, path?: (string | number)[]) =>
    warnings.push({ severity: "warning", code, message, path });

  const idErr = typeIdError(r.id);
  if (idErr) err("id", `ID типа: ${idErr}`, ["id"]);
  if (allIds.filter((x) => x === r.id).length > 1)
    err("id-dup", `Дубликат ID «${r.id}»`, ["id"]);

  if (r.kind === "Enum") {
    if (!r.values.length)
      err(
        "values-empty",
        "Перечисление без значений — раздел не пройдёт валидацию схемы",
        ["values"],
      );
    const seen = new Set<string>();
    r.values.forEach((v, i) => {
      const e = itemIdError(v.id);
      if (e) err("value-id", `Значение «${v.id}»: ${e}`, ["values", i, "id"]);
      if (seen.has(v.id))
        err("value-dup", `Значение «${v.id}» встречается дважды`, [
          "values",
          i,
          "id",
        ]);
      seen.add(v.id);
    });
    const known = new Set(r.values.map((v) => v.id));
    arr((r.raw as any).view).forEach((v: any, i: number) => {
      const key = str(v?.value);
      if (key && !known.has(key))
        warn(
          "view-orphan",
          `Цвет задан для несуществующего значения «${key}»`,
          ["view", i],
        );
    });
  }

  if (r.kind === "Workflow") {
    const ids = r.statuses.map((s) => s.id);
    const known = new Set(ids);
    if (!r.statuses.length)
      err(
        "statuses-empty",
        "Процесс без статусов — раздел не пройдёт валидацию схемы",
        ["statuses"],
      );
    else if (r.statuses.length < 2)
      warn("statuses-few", "Нужно минимум два статуса: начальный и конечный", [
        "statuses",
      ]);

    const seen = new Set<string>();
    r.statuses.forEach((s, i) => {
      const e = itemIdError(s.id);
      if (e) err("status-id", `Статус «${s.id}»: ${e}`, ["statuses", i, "id"]);
      if (seen.has(s.id))
        err("status-dup", `Статус «${s.id}» встречается дважды`, [
          "statuses",
          i,
          "id",
        ]);
      seen.add(s.id);
    });

    if (!r.initial)
      err(
        "initial-empty",
        "Не задан начальный статус — обязательное поле схемы",
        ["initial"],
      );
    else if (!known.has(r.initial))
      err(
        "initial-orphan",
        `Начальный статус «${r.initial}» отсутствует в statuses[]`,
        ["initial"],
      );

    if (!r.finals.length && ids.length)
      warn("finals-empty", "Не заданы конечные статусы", ["finals"]);
    r.finals.forEach((f, i) => {
      if (!known.has(f))
        err("final-orphan", `Конечный статус «${f}» отсутствует в statuses[]`, [
          "finals",
          i,
        ]);
    });

    r.transitions.forEach((t, i) => {
      if (t.from !== ANY && !known.has(t.from))
        err("tr-from", `Переход ${t.from} → ${t.to}: неизвестный источник`, [
          "transitions",
          i,
          "from",
        ]);
      if (t.to !== ANY && !known.has(t.to))
        err("tr-to", `Переход ${t.from} → ${t.to}: неизвестная цель`, [
          "transitions",
          i,
          "to",
        ]);
      if (t.from === t.to && t.from !== ANY)
        warn("tr-self", `Переход в себя: ${t.from}`, ["transitions", i]);
    });

    if (r.initial && known.has(r.initial)) {
      if (r.transitions.length && !targetsOf(r, r.initial).length) {
        warn("stuck", `Из начального статуса «${r.initial}» нет переходов`, [
          "transitions",
        ]);
      }
      const reach = reachableFrom(r.initial, ids, r.transitions);
      const dead = ids.filter((x) => !reach.has(x));
      if (dead.length)
        warn("unreachable", `Недостижимые статусы: ${dead.join(", ")}`, [
          "transitions",
        ]);
      for (const s of r.statuses) {
        if (r.finals.includes(s.id)) continue;
        if (ids.length > 1 && !targetsOf(r, s.id).length) {
          warn(
            "dead-end",
            `Статус «${s.id}» — тупик: нет исходящих переходов и он не конечный`,
            ["statuses", s.index],
          );
        }
      }
    }
    arr((r.raw as any).view).forEach((v: any, i: number) => {
      const key = str(v?.status);
      if (key && !known.has(key))
        warn("view-orphan", `Цвет задан для несуществующего статуса «${key}»`, [
          "view",
          i,
        ]);
    });
  }

  if (r.kind === "Table") {
    if (!r.columns.length)
      err(
        "columns-empty",
        "Таблица без колонок — раздел не пройдёт валидацию схемы",
        ["attributes"],
      );
    const localKinds = new Map(readTypes(doc).map((t) => [low(t.id), t.kind]));
    const seen = new Set<string>();

    r.columns.forEach((c, i) => {
      const e = itemIdError(c.id);
      if (e) err("col-id", `Колонка «${c.id}»: ${e}`, ["attributes", i, "id"]);
      if (low(c.id) === "rowid")
        err("col-rowid", `ID «rowId» зарезервирован системой`, [
          "attributes",
          i,
          "id",
        ]);
      if (seen.has(c.id))
        err("col-dup", `Колонка «${c.id}» встречается дважды`, [
          "attributes",
          i,
          "id",
        ]);
      seen.add(c.id);

      const type = c.dataType;
      const at: (string | number)[] = ["attributes", i, "dataType"];
      if (!type) {
        err("col-type", `Колонка «${c.id}»: не задан тип`, at);
      } else if (type.includes("/")) {
        /* FQID: чужой домен разрешён, свой — проверяется как локальный */
        if (!FQID_RE.test(type)) {
          err(
            "col-fqid",
            `Некорректный FQID «${type}»: ожидается <домен>/<TypeId>`,
            at,
          );
        } else {
          const dom = domainOf(type);
          const loc = localId(type);
          if (BUILTIN_NAMES.has(loc)) {
            err(
              "col-builtin-fqid",
              `«${loc}» — встроенный тип: укажите без домена`,
              at,
            );
          } else if (low(dom) === low(ctx.currentDomain)) {
            const k = localKinds.get(low(loc));
            if (!k)
              err("col-unknown", `Тип «${loc}» не найден в текущем домене`, at);
            else if (k === "Table")
              err(
                "col-nested",
                `Вложенные таблицы в колонках не поддерживаются`,
                at,
              );
          } else {
            const k = ctx.foreign.get(low(`${dom}/${loc}`));
            if (!k) {
              if (!ctx.loadedDomains.has(low(dom))) {
                warn(
                  "col-foreign-unloaded",
                  `Домен «${dom}» не загружен в кэш — тип «${loc}» не проверен`,
                  at,
                );
              } else {
                warn(
                  "col-foreign-unknown",
                  `Тип «${loc}» не найден в домене «${dom}»`,
                  at,
                );
              }
            } else if (k === "Table") {
              warn(
                "col-foreign-table",
                `«${type}» — таблица: в колонках доступны только Enum и Workflow`,
                at,
              );
            }
          }
        }
      } else if (COLUMN_FORBIDDEN.has(type)) {
        err("col-forbidden", `Тип ${type} недопустим в колонках таблицы`, at);
      } else if (!COLUMN_TYPES.includes(type)) {
        const k = localKinds.get(low(type));
        if (!k)
          err("col-unknown", `Тип «${type}» не найден среди типов домена`, at);
        else if (k === "Table")
          err(
            "col-nested",
            `Вложенные таблицы в колонках не поддерживаются`,
            at,
          );
        else if (k === "Workflow" && c.required) {
          err(
            "col-wf-required",
            `Колонка «${c.id}»: рабочий процесс не поддерживает required`,
            ["attributes", i, "constraints"],
          );
        }
      }

      if (type === "Reference") {
        if (!c.entity)
          err(
            "col-entity",
            `Колонка «${c.id}»: для Reference не задана сущность`,
            ["attributes", i, "entity"],
          );
        else if (c.entity.includes("/") && !FQID_RE.test(c.entity)) {
          err("col-entity-fqid", `Некорректный FQID сущности «${c.entity}»`, [
            "attributes",
            i,
            "entity",
          ]);
        }
      }
    });

    if (
      r.maxRows !== undefined &&
      (!Number.isInteger(r.maxRows) || r.maxRows <= 0)
    )
      err("maxRows", "maxRows — целое положительное", ["maxRows"]);
    const ids = new Set(r.columns.map((c) => c.id));
    r.viewColumns.forEach((v, i) => {
      if (!ids.has(v.attribute))
        warn(
          "view-col-orphan",
          `Представление ссылается на несуществующую колонку «${v.attribute}»`,
          ["view", "columns", i],
        );
      if (
        v.width.min !== undefined &&
        v.width.max !== undefined &&
        v.width.min > v.width.max
      ) {
        warn("width", `Колонка «${v.attribute}»: минимум больше максимума`, [
          "view",
          "columns",
          i,
        ]);
      }
    });
    r.sorting.forEach((s, i) => {
      if (!ids.has(s.column))
        warn(
          "sort-orphan",
          `Сортировка ссылается на несуществующую колонку «${s.column}»`,
          ["view", "sortingBy", "columns", i],
        );
    });
  }

  return { errors, warnings };
}

export function validateAll(
  doc: YamlDocument,
  modelIndex?: any,
): Map<string, DtValidation> {
  const records = readTypes(doc);
  const ids = records.map((r) => r.id);
  const ctx = readCtx(doc, modelIndex);
  const out = new Map<string, DtValidation>();
  for (const r of records) out.set(r.id, validateType(doc, r, ids, ctx));
  return out;
}

export function rowIssues(
  v: DtValidation | undefined,
  container: string,
  index: number,
): DtIssue[] {
  if (!v) return [];
  return [...v.errors, ...v.warnings].filter((i) => {
    const p = i.path ?? [];
    return p[0] === container && p[1] === index;
  });
}

export function fieldIssues(
  v: DtValidation | undefined,
  path: (string | number)[],
): DtIssue[] {
  if (!v) return [];
  const key = path.join(".");
  return [...v.errors, ...v.warnings].filter(
    (i) => (i.path ?? []).join(".") === key,
  );
}

/* ═══════════ опубликованная модель и совместимость ═══════════ */

export interface Snapshot {
  kind: DtKind;
  domain: string;
  values: string[];
  statuses: string[];
  initial: string;
  finals: string[];
  columns: Array<{ id: string; dataType: string }>;
  /** состав передан индексом — можно судить об отдельных элементах */
  hasMembers: boolean;
  /** типы колонок известны — можно сравнивать смену типа */
  columnsHaveTypes: boolean;
  /** счётчики из индекса, когда состав не передан */
  counts: { values: number; statuses: number; columns: number };
  source: "schema" | "index" | "map";
}

const memberId = (v: unknown): string => {
  if (typeof v === "string") return localId(v);
  if (v && typeof v === "object") return localId((v as any).id);
  return "";
};
const memberType = (v: unknown): string =>
  v && typeof v === "object" ? str((v as any).dataType) : "";
const cnt = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Поиск опубликованной версии типа.
 *
 * ModelIndex хранит типы в нескольких формах одновременно:
 *   • schemasByDomain[d].allDataTypes / .dataTypes / .sections.dataTypes.items — полные узлы;
 *   • dataTypes[] — плоский индекс, состав строками (values: string[]);
 *   • карты по FQID / по домену — полные узлы.
 * Состав есть не везде, поэтому перебираем ВСЕ кандидаты и берём того,
 * у кого состав передан, а не первого попавшегося.
 */
export function readSnapshot(modelIndex: any, dtId: string, currentDomain?: string): Snapshot | null {
    const target = low(localId(dtId));
    const dom = low(currentDomain ?? "");
    if (!target || !modelIndex) return null;

    const sameDomain = (candidate: unknown): boolean => {
        const cd = low(candidate);
        if (!dom || !cd) return true;
        return cd === dom;
    };
    const isTarget = (node: any): boolean =>
        !!node && typeof node === "object" && low(localId(node.id)) === target;

    const kindOfNode = (node: any): DtKind | null => {
        const k = str(node?.dataType) || str(node?.kind);
        return k === "Enum" || k === "Workflow" || k === "Table" ? k : null;
    };

    const build = (node: any, kind: DtKind, domain: string, source: Snapshot["source"]): Snapshot => {
        const values = arr(node?.values).map(memberId).filter(Boolean);
        const statuses = arr(node?.statuses).map(memberId).filter(Boolean);
        const colsRaw = arr(node?.attributes).length ? arr(node?.attributes) : arr(node?.columns);
        const columns = colsRaw.map((c: any) => ({ id: memberId(c), dataType: memberType(c) })).filter((c) => !!c.id);
        const counts = {
            values: cnt(node?.valuesCount) || values.length,
            statuses: cnt(node?.statusesCount) || statuses.length,
            columns: cnt(node?.attributesCount) || cnt(node?.columnsCount) || columns.length,
        };
        const hasMembers = kind === "Enum" ? values.length > 0
            : kind === "Workflow" ? statuses.length > 0
                : columns.length > 0;
        return {
            kind, domain, values, statuses, columns,
            initial: localId(node?.initial),
            finals: arr(node?.finals).map(memberId).filter(Boolean),
            hasMembers,
            columnsHaveTypes: columns.some((c) => !!c.dataType),
            counts, source,
        };
    };

    const candidates: Snapshot[] = [];
    const offer = (node: any, domain: string, source: Snapshot["source"]) => {
        const kind = kindOfNode(node);
        if (!kind) return;
        candidates.push(build(node, kind, domain, source));
    };

    /* 1. Снимки схем по доменам — несколько имён пулов. */
    const sbd = (modelIndex.schemasByDomain ?? {}) as Record<string, any>;
    for (const [domainId, snap] of Object.entries(sbd)) {
        if (!sameDomain(domainId)) continue;
        const pools = [
            snap?.allDataTypes,
            snap?.dataTypes,
            snap?.sections?.dataTypes?.items,
            snap?.sections?.dataTypes?.all,
        ];
        for (const pool of pools) {
            for (const node of arr(pool)) if (isTarget(node)) offer(node, str(domainId), "schema");
        }
    }

    /* 2. Плоский индекс. */
    for (const node of arr(modelIndex.dataTypes)) {
        if (!isTarget(node)) continue;
        if (!sameDomain(node?.domainId ?? domainOf(node?.id))) continue;
        offer(node, str(node.domainId) || domainOf(node.id) || str(currentDomain), "index");
    }

    /* 3. Карты: по FQID, по ID, вложенная по домену. */
    const flatMaps = [
        modelIndex.dataTypesByFqid,
        modelIndex.dataTypesById,
        modelIndex.dataTypesMap,
    ];
    for (const map of flatMaps) {
        if (!map || typeof map !== "object") continue;
        for (const [key, node] of Object.entries(map as Record<string, any>)) {
            if (low(localId(key)) !== target && !isTarget(node)) continue;
            if (!sameDomain(node?.domainId ?? domainOf(key))) continue;
            offer(node, str(node?.domainId) || domainOf(key) || str(currentDomain), "map");
        }
    }
    const byDomain = modelIndex.dataTypesByDomain;
    if (byDomain && typeof byDomain === "object") {
        for (const [domainId, map] of Object.entries(byDomain as Record<string, any>)) {
            if (!sameDomain(domainId) || !map || typeof map !== "object") continue;
            for (const [key, node] of Object.entries(map as Record<string, any>)) {
                if (low(localId(key)) !== target && !isTarget(node)) continue;
                offer(node, str(domainId), "map");
            }
        }
    }

    if (!candidates.length) return null;

    /* Предпочитаем кандидата с составом; при равных — с типами колонок. */
    const score = (s: Snapshot) =>
        (s.hasMembers ? 4 : 0) + (s.columnsHaveTypes ? 2 : 0) + (s.source === "schema" ? 1 : 0);
    return candidates.slice().sort((a, b) => score(b) - score(a))[0];
}

/* ═══════════ статус элемента относительно опубликованной модели ═══════════ */

export type MemberState = "published" | "new" | "unknown";

export interface PublishedInfo {
    /** индекс модели содержит данные — иначе судить нельзя */
    indexReady: boolean;
    /** сам тип найден в опубликованной модели */
    typePublished: boolean;
    /** состав типа передан — статус отдельных элементов известен */
    membersKnown: boolean;
    ids: Set<string>;
    counts: { values: number; statuses: number; columns: number };
    source: Snapshot["source"] | null;
}

export const EMPTY_PUBLISHED: PublishedInfo = {
    indexReady: false, typePublished: false, membersKnown: false,
    ids: new Set(), counts: { values: 0, statuses: 0, columns: 0 }, source: null,
};

export function publishedInfo(modelIndex: any, snap: Snapshot | null): PublishedInfo {
    const indexReady = arr(modelIndex?.dataTypes).length > 0
        || Object.keys((modelIndex?.schemasByDomain ?? {}) as Record<string, unknown>).length > 0;
    if (!snap) {
        return { ...EMPTY_PUBLISHED, indexReady, ids: new Set() };
    }
    const src = snap.kind === "Enum" ? snap.values
        : snap.kind === "Workflow" ? snap.statuses
            : snap.columns.map((c) => c.id);
    return {
        indexReady,
        typePublished: true,
        membersKnown: snap.hasMembers,
        ids: new Set(src.map((x) => low(localId(x))).filter(Boolean)),
        counts: snap.counts,
        source: snap.source,
    };
}

export function memberState(info: PublishedInfo, id: string): MemberState {
    if (!info.indexReady) return "unknown";
    if (!info.typePublished) return "new";
    if (!info.membersKnown) return "unknown";
    return info.ids.has(low(localId(id))) ? "published" : "new";
}

/** Множество опубликованных идентификаторов — нормализовано для сравнения. */
export function publishedIdSet(snap: Snapshot | null): Set<string> {
  if (!snap) return new Set();
  const src =
    snap.kind === "Enum"
      ? snap.values
      : snap.kind === "Workflow"
        ? snap.statuses
        : snap.columns.map((c) => c.id);
  return new Set(src.map((x) => low(localId(x))).filter(Boolean));
}

export const isPublishedId = (set: Set<string>, id: string): boolean =>
  set.has(low(localId(id)));

export type CompatSeverity = "breaking" | "risky" | "safe";
export interface CompatChange {
  severity: CompatSeverity;
  message: string;
}
export interface CompatReport {
  breaking: number;
  risky: number;
  safe: number;
  changes: CompatChange[];
  isNew: boolean;
}

export function compareType(r: DtRecord, snap: Snapshot | null): CompatReport {
  const changes: CompatChange[] = [];
  const add = (severity: CompatSeverity, message: string) =>
    changes.push({ severity, message });
  if (!snap) return { breaking: 0, risky: 0, safe: 0, changes, isNew: true };

  if (r.kind !== snap.kind)
    add("breaking", `Смена вида типа: ${snap.kind} → ${r.kind}`);

  if (r.kind === "Enum") {
    const now = r.values.map((v) => v.id);
    for (const id of snap.values)
      if (!now.includes(id))
        add(
          "breaking",
          `Удалено значение «${id}» — объекты с ним потеряют состояние`,
        );
    for (const id of now)
      if (!snap.values.includes(id)) add("safe", `Добавлено значение «${id}»`);
  }
  if (r.kind === "Workflow") {
    const now = r.statuses.map((s) => s.id);
    for (const id of snap.statuses)
      if (!now.includes(id))
        add(
          "breaking",
          `Удалён статус «${id}» — объекты в нём потеряют состояние`,
        );
    for (const id of now)
      if (!snap.statuses.includes(id)) add("safe", `Добавлен статус «${id}»`);
    if (snap.initial && r.initial !== snap.initial)
      add("risky", `Начальный статус: ${snap.initial} → ${r.initial || "—"}`);
    for (const f of snap.finals)
      if (!r.finals.includes(f))
        add("risky", `Статус «${f}» больше не конечный`);
  }
  if (r.kind === "Table") {
    for (const c of snap.columns) {
      const hit = r.columns.find((x) => low(x.id) === low(c.id));
      if (!hit)
        add("breaking", `Удалена колонка «${c.id}» — данные строк потеряются`);
      else if (
        snap.columnsHaveTypes &&
        c.dataType &&
        hit.dataType !== c.dataType
      ) {
        add(
          "breaking",
          `Тип колонки «${c.id}»: ${c.dataType} → ${hit.dataType}`,
        );
      }
    }
    for (const c of r.columns)
      if (!snap.columns.some((x) => low(x.id) === low(c.id)))
        add("safe", `Добавлена колонка «${c.id}»`);
    if (snap.columns.length && !snap.columnsHaveTypes) {
      add(
        "risky",
        "Индекс хранит только идентификаторы колонок — смена типов не проверена",
      );
    }
  }
  return {
    breaking: changes.filter((c) => c.severity === "breaking").length,
    risky: changes.filter((c) => c.severity === "risky").length,
    safe: changes.filter((c) => c.severity === "safe").length,
    changes,
    isNew: false,
  };
}

/* ═══════════ использования ═══════════ */

export interface Usage {
  owner: "entity" | "table" | "linkage";
  path: string;
  label: string;
  selectKey: string;
}

export function findUsages(schema: any, dtId: string): Usage[] {
  const out: Usage[] = [];
  if (!dtId) return out;
  for (const e of arr(schema?.entities)) {
    const eid = str(e?.id);
    for (const a of arr(e?.attributes)) {
      const aid = str(a?.id);
      const label = str(a?.name) || aid;
      if (str(a?.dataType) === dtId)
        out.push({
          owner: "entity",
          path: `${eid}.${aid}`,
          label,
          selectKey: `entity:${eid}`,
        });
      if (str(a?.item?.dataType) === dtId)
        out.push({
          owner: "entity",
          path: `${eid}.${aid}[]`,
          label: `${label} · элементы`,
          selectKey: `entity:${eid}`,
        });
      for (const c of arr(a?.attributes)) {
        if (str(c?.dataType) === dtId)
          out.push({
            owner: "entity",
            path: `${eid}.${aid}.${str(c?.id)}`,
            label: str(c?.name) || str(c?.id),
            selectKey: `entity:${eid}`,
          });
      }
    }
  }
  for (const t of arr(schema?.dataTypes)) {
    const tid = str(t?.id);
    if (tid === dtId || str(t?.dataType) !== "Table") continue;
    for (const c of arr(t?.attributes)) {
      if (str(c?.dataType) === dtId)
        out.push({
          owner: "table",
          path: `${tid}.${str(c?.id)}`,
          label: str(c?.name) || str(c?.id),
          selectKey: `dataType:${tid}`,
        });
    }
  }
  for (const l of arr(schema?.linkages)) {
    const lid = str(l?.id);
    for (const a of arr(l?.attributes)) {
      if (str(a?.dataType) === dtId)
        out.push({
          owner: "linkage",
          path: `${lid}.${str(a?.id)}`,
          label: str(a?.name) || str(a?.id),
          selectKey: `linkage:${lid}`,
        });
    }
  }
  return out;
}

export const ownerLabel = (o: Usage["owner"]): string =>
  o === "entity" ? "Сущности" : o === "table" ? "Таблицы" : "Связи";

export function valueUsages(
  schema: any,
  dtId: string,
  valueId: string,
): number {
  if (!dtId || !valueId) return 0;
  const quoted = new RegExp(
    `'${valueId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}'`,
    "i",
  );
  const qualified = new RegExp(`@${dtId}\\.${valueId}\\b`, "i");
  let n = 0;
  const walk = (node: unknown) => {
    if (typeof node === "string") {
      if (
        quoted.test(node) ||
        qualified.test(node) ||
        low(node) === low(valueId)
      )
        n++;
      return;
    }
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    Object.values(node as Record<string, unknown>).forEach(walk);
  };
  for (const s of [
    "dataRules",
    "uiRules",
    "actions",
    "accessRules",
    "views",
    "mixins",
  ])
    walk(schema?.[s]);
  return n;
}

export const typeFqid = (schema: any, dtId: string): string => {
  const domain = str(schema?.metadata?.id);
  return domain ? `${domain}/${dtId}` : dtId;
};

/* ═══════════ YAML ═══════════ */

const needQuote = (s: string): boolean =>
  s === "" ||
  /^\s|\s$/.test(s) ||
  /^[-?:,[\]{}#&*!|>'"%@`]/.test(s) ||
  /:\s/.test(s) ||
  /\s#/.test(s) ||
  /^(true|false|null|yes|no|on|off|~)$/i.test(s) ||
  /^[-+]?\d+(\.\d+)?$/.test(s);

const scalar = (v: unknown): string => {
  if (v === null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "null";
  const s = str(v);
  return needQuote(s)
    ? `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
    : s;
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

export function emitYaml(node: unknown, indent = 0): string {
  const pad = " ".repeat(indent);
  const lines: string[] = [];
  if (Array.isArray(node)) {
    for (const item of node) {
      if (isObj(item)) {
        const entries = Object.entries(item).filter(([, v]) => v !== undefined);
        if (!entries.length) {
          lines.push(`${pad}- {}`);
          continue;
        }
        entries.forEach(([k, v], i) => {
          const head = i === 0 ? `${pad}- ` : `${pad}  `;
          if (isObj(v) || Array.isArray(v)) {
            const body = emitYaml(v, indent + 4);
            if (body.trim()) lines.push(`${head}${k}:`, body);
            else lines.push(`${head}${k}: ${Array.isArray(v) ? "[]" : "{}"}`);
          } else lines.push(`${head}${k}: ${scalar(v)}`);
        });
      } else lines.push(`${pad}- ${scalar(item)}`);
    }
    return lines.join("\n");
  }
  if (isObj(node)) {
    for (const [k, v] of Object.entries(node)) {
      if (v === undefined) continue;
      if (isObj(v) || Array.isArray(v)) {
        const body = emitYaml(v, indent + 2);
        if (body.trim()) lines.push(`${pad}${k}:`, body);
        else lines.push(`${pad}${k}: ${Array.isArray(v) ? "[]" : "{}"}`);
      } else lines.push(`${pad}${k}: ${scalar(v)}`);
    }
    return lines.join("\n");
  }
  return `${pad}${scalar(node)}`;
}

export const typeYaml = (node: unknown): string =>
  node ? emitYaml([node], 0) : "";

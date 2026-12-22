import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import {
  checkGroupRef,
  domainIdOfSchema,
  groupRefOf,
  localRefOf,
  resolveWidgetRefUnified,
  type ModelIndexLike,
} from "../../resolver/ref-resolver";
import {
  entityChain,
  entityInfo,
  fqidOf,
  resolveLinkage,
  shortRef,
} from "../transitiveLinkages/transitive-model";
import { entityAttributes } from "../trees/tree-model";
import { checkForms, toConstructorIssues } from "./structure/form-completeness";
import {
  checkActionRef,
  domainEntityIds,
  isCrossDomain,
  localGroupRef,
  resolveWidgetRef,
} from "./structure/refs";
import { resolveAttributeRef } from "../../resolver/attribute-ref";
import { normalizeModelIndex, safeSchema } from "../../resolver/model-index-safe";
import { validateViewJoins } from "./view-joins-model";

export {
  entityChain,
  entityInfo,
  fqidOf,
  resolveLinkage,
  shortRef,
  entityAttributes,
};

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

// ============ Типы представлений ============
export type ViewType =
  | "entity"
  | "list"
  | "tabs_list"
  | "tree"
  | "dashboard"
  | "dashboard_tree";

export const VIEW_TYPES: Array<{
  value: ViewType;
  label: string;
  short: string;
  glyph: string;
  hue: string;
  hint: string;
  details: string;
  needsEntity: boolean;
}> = [
  {
    value: "entity",
    label: "Форма объекта",
    short: "Форма",
    glyph: "◈",
    hue: "--ent-blue",
    needsEntity: true,
    hint: "Виджеты, группы и карточки сущности",
    details:
      "Описывает интерфейс экземпляра: виджеты атрибутов, действий и связей, группы (блоки, вкладки, формы) и карточки (панель, окно, страница).",
  },
  {
    value: "list",
    label: "Список объектов",
    short: "Список",
    glyph: "☰",
    hue: "--ent-cyan",
    needsEntity: true,
    hint: "Таблица с фильтрами и панелью действий",
    details:
      "Табличное представление объектов сущности: столбцы, фильтрация, сортировка, пагинация, обновление и действия над строками.",
  },
  {
    value: "tabs_list",
    label: "Списки на вкладках",
    short: "Вкладки",
    glyph: "▥",
    hue: "--ent-teal",
    needsEntity: false,
    hint: "Несколько списков в одном разделе",
    details:
      "Группирует списочные представления на вкладках. Допустимы списки текущего и других доменов.",
  },
  {
    value: "tree",
    label: "Дерево связей",
    short: "Дерево",
    glyph: "⌸",
    hue: "--ent-green",
    needsEntity: false,
    hint: "Иерархия узлов: merged или каталог",
    details:
      "Отображает дерево из раздела «Деревья». Вариант merged — дерево в таблице, splitted — каталог с деревом групп и списком листьев.",
  },
  {
    value: "dashboard",
    label: "Дашборд",
    short: "Дашборд",
    glyph: "▩",
    hue: "--ent-violet",
    needsEntity: false,
    hint: "Сетка виджетов-плиток",
    details:
      "Раскладывает доменные виджеты-карточки в сетку. Каждый виджет запускает своё действие.",
  },
  {
    value: "dashboard_tree",
    label: "Навигация",
    short: "Навигация",
    glyph: "⌘",
    hue: "--ent-magenta",
    needsEntity: false,
    hint: "Дерево переходов по спискам и дашбордам",
    details:
      "Навигационное дерево: узлы ссылаются на списки или дашборды, ветки могут строиться автоматически по наследникам сущности.",
  },
];

export const viewTypeMeta = (t: string) =>
  VIEW_TYPES.find((x) => x.value === t) ?? {
    value: "list" as ViewType,
    label: t || "—",
    short: t || "—",
    glyph: "?",
    hue: "--ent-faint",
    needsEntity: false,
    hint: "Неизвестный тип",
    details: "Тип не распознан конструктором.",
  };

// ============ Виджеты ============
export type WidgetType =
  | "attribute"
  | "action"
  | "linkage"
  | "linkage_list"
  | "linked_objects_groups"
  | "join"
  | "visualization"
  | "diagram"
  | "calculation"
  | "history"
  | "runs_history"
  | "comments"
  | "conversation"
  | "template_editor"
  | "addressBook";

export const WIDGET_TYPES: Array<{
  value: WidgetType;
  label: string;
  glyph: string;
  hue: string;
  group: string;
  hint: string;
  legacy?: string[];
}> = [
  {
    value: "attribute",
    label: "Атрибут",
    glyph: "▦",
    hue: "--ent-blue",
    group: "База",
    hint: "Отображение и редактирование значения атрибута",
  },
  {
    value: "action",
    label: "Действие",
    glyph: "▶",
    hue: "--ent-green",
    group: "База",
    hint: "Кнопка или выпадающая группа действий",
  },
  {
    value: "linkage",
    label: "Связь",
    glyph: "⇄",
    hue: "--ent-cyan",
    group: "База",
    hint: "Просмотр и редактирование связанных объектов",
  },
  {
    value: "join",
    label: "Транзитивная связь",
    glyph: "↳",
    hue: "--ent-teal",
    group: "Связи",
    hint: "Атрибут или счётчик через цепочку связей",
  },
  {
    value: "linkage_list",
    label: "Список связей",
    glyph: "≡",
    hue: "--ent-teal",
    group: "Связи",
    hint: "Все связи объекта по правилам включения/исключения",
  },
  {
    value: "linked_objects_groups",
    label: "Группировка связанных",
    glyph: "⊞",
    hue: "--ent-cyan",
    group: "Связи",
    hint: "Таблица со сгруппированными связанными объектами",
    legacy: ["linkedobjectsgroups"],
  },
  {
    value: "visualization",
    label: "Визуализация",
    glyph: "◔",
    hue: "--ent-violet",
    group: "Аналитика",
    hint: "Графики и диаграммы по RQL-запросу",
  },
  {
    value: "diagram",
    label: "Диаграмма",
    glyph: "◧",
    hue: "--ent-violet",
    group: "Аналитика",
    hint: "Диаграмма по операционному источнику",
  },
  {
    value: "calculation",
    label: "Расчёт",
    glyph: "∑",
    hue: "--ent-magenta",
    group: "Аналитика",
    hint: "Результат расчёта по схеме автоматизации",
  },
  {
    value: "history",
    label: "История изменений",
    glyph: "◷",
    hue: "--ent-amber",
    group: "Прочее",
    hint: "События аудита по объекту",
  },
  {
    value: "runs_history",
    label: "История запусков",
    glyph: "↻",
    hue: "--ent-amber",
    group: "Прочее",
    hint: "Запуски сценариев и скриптов",
  },
  {
    value: "comments",
    label: "Комментарии",
    glyph: "💬",
    hue: "--ent-orange",
    group: "Прочее",
    hint: "Комментарии к объекту",
  },
  {
    value: "conversation",
    label: "Переписки",
    glyph: "✉",
    hue: "--ent-orange",
    group: "Прочее",
    hint: "Переписка по связи с Message",
  },
  {
    value: "template_editor",
    label: "Редактор шаблонов",
    glyph: "▤",
    hue: "--ent-orange",
    group: "Прочее",
    hint: "Шаблоны сообщений",
  },
  {
    value: "addressBook",
    label: "Адресная книга",
    glyph: "☏",
    hue: "--ent-orange",
    group: "Прочее",
    hint: "Контакты адресной книги",
  },
];

const W_MAP = new Map(WIDGET_TYPES.map((w) => [w.value, w]));
const W_LEGACY = new Map<string, WidgetType>();
for (const w of WIDGET_TYPES)
  for (const l of w.legacy ?? []) W_LEGACY.set(l, w.value);

export const normalizeWidgetType = (raw: string): WidgetType =>
  (W_MAP.has(raw as WidgetType)
    ? raw
    : (W_LEGACY.get(raw) ?? raw)) as WidgetType;
export const isLegacyWidgetType = (raw: string) => W_LEGACY.has(raw);
export const widgetMeta = (raw: string) =>
  W_MAP.get(normalizeWidgetType(raw)) ?? {
    value: normalizeWidgetType(raw),
    label: raw || "—",
    glyph: "?",
    hue: "--ent-faint",
    group: "Прочее",
    hint: "Неизвестный тип виджета",
  };

// ============ Группы и карточки ============
export type GroupType =
  | "block"
  | "tab"
  | "form"
  | "tabs"
  | "resizable_block_pair";
export const GROUP_TYPES: Array<{
  value: GroupType;
  label: string;
  glyph: string;
  hue: string;
  hint: string;
  components: Array<"widget" | "block" | "tab">;
  fixed?: number;
}> = [
  {
    value: "block",
    label: "Блок",
    glyph: "▭",
    hue: "--ent-blue",
    hint: "Вертикальный набор виджетов и вложенных блоков",
    components: ["widget", "block"],
  },
  {
    value: "tab",
    label: "Вкладка",
    glyph: "⊟",
    hue: "--ent-cyan",
    hint: "Содержимое вкладки панели или страницы",
    components: ["widget", "block"],
  },
  {
    value: "form",
    label: "Форма",
    glyph: "▣",
    hue: "--ent-green",
    hint: "Поля формы создания и редактирования",
    components: ["widget", "block"],
  },
  {
    value: "tabs",
    label: "Группа вкладок",
    glyph: "▥",
    hue: "--ent-teal",
    hint: "Панель вкладок внутри страницы",
    components: ["tab"],
  },
  {
    value: "resizable_block_pair",
    label: "Две секции",
    glyph: "⊞",
    hue: "--ent-violet",
    hint: "Два блока с регулируемой шириной",
    components: ["block"],
    fixed: 2,
  },
];
export const groupMeta = (t: string) =>
  GROUP_TYPES.find((g) => g.value === t) ?? GROUP_TYPES[0];

export type CardType = "panel" | "modal" | "page";
export const CARD_TYPES: Array<{
  value: CardType;
  label: string;
  glyph: string;
  hue: string;
  hint: string;
}> = [
  {
    value: "panel",
    label: "Компактная панель",
    glyph: "▤",
    hue: "--ent-blue",
    hint: "Боковая панель с вкладками, меню и нижней секцией",
  },
  {
    value: "modal",
    label: "Модальное окно",
    glyph: "▢",
    hue: "--ent-green",
    hint: "Форма создания или редактирования с кнопками",
  },
  {
    value: "page",
    label: "Полноэкранная карточка",
    glyph: "▣",
    hue: "--ent-violet",
    hint: "Страница объекта с панелью действий и закреплённым блоком",
  },
];
export const cardMeta = (t: string) =>
  CARD_TYPES.find((c) => c.value === t) ?? CARD_TYPES[0];

/** Заголовок карточки: description приоритетнее шаблонного label. */
export function cardTitle(card: unknown): string {
  const c = card as any;
  const desc = str(c?.description).trim();
  if (desc) return desc;
  const label = str(c?.label).trim();
  if (label && !/\{[^}]*\}/.test(label)) return label;
  return str(c?.id) || "—";
}

// ============ Элементы управления ============
export type ControlContext = "form" | "inline" | "readonly" | "view" | "cell";

export const CONTROL_TYPES = [
  "uuid",
  "text",
  "text_area",
  "date",
  "time",
  "timestamp",
  "timestamp_range",
  "integer",
  "decimal",
  "float",
  "integer_slider",
  "decimal_slider",
  "float_slider",
  "bool_text",
  "checkbox",
  "switch",
  "select",
  "level",
  "radio",
  "multi_select",
  "mitre_multi_select",
  "tag_list",
  "tag",
  "ip",
  "mac",
  "cidr",
  "file",
  "link",
  "url",
  "counter",
  "tree_path",
  "drag_drop_area",
  "rql",
  "external",
] as const;

const CONTROL_LEGACY: Record<string, string> = {
  textarea: "text_area",
  dragdroparea: "drag_drop_area",
  drag_and_drop_area: "drag_drop_area",
};
export const normalizeControlType = (raw: string): string =>
  CONTROL_LEGACY[raw] ?? raw;
export const isLegacyControlType = (raw: string) => !!CONTROL_LEGACY[raw];

const CONTROL_MATRIX: Record<
  string,
  Partial<Record<ControlContext, string[]>>
> = {
  Uuid: {
    form: ["uuid", "text"],
    inline: ["uuid", "text"],
    readonly: ["text"],
    view: ["text"],
    cell: ["text"],
  },
  Identifier: {
    form: ["uuid", "text"],
    inline: ["text"],
    readonly: ["text"],
    view: ["text"],
    cell: ["text"],
  },
  Timestamp: {
    form: ["timestamp"],
    inline: ["timestamp"],
    readonly: ["timestamp"],
    view: ["text"],
    cell: ["text"],
  },
  Date: {
    form: ["date"],
    inline: ["date"],
    readonly: ["date"],
    view: ["text"],
    cell: ["text"],
  },
  Time: {
    form: ["time"],
    inline: ["time"],
    readonly: ["time"],
    view: ["text"],
    cell: ["text"],
  },
  TimestampRange: {
    form: ["timestamp_range"],
    inline: ["timestamp_range"],
    readonly: ["text"],
    view: ["text"],
    cell: ["text"],
  },
  String: {
    form: ["text", "text_area"],
    inline: ["text", "text_area"],
    readonly: ["text", "text_area"],
    view: ["text", "text_area"],
    cell: ["text"],
  },
  Text: {
    form: ["text_area"],
    inline: ["text_area"],
    readonly: ["text_area"],
    view: ["text_area"],
    cell: ["text"],
  },
  MAC: {
    form: ["mac"],
    inline: ["mac"],
    readonly: ["mac"],
    view: ["text"],
    cell: ["text"],
  },
  Integer: {
    form: ["integer", "integer_slider"],
    inline: ["integer", "integer_slider"],
    readonly: ["text"],
    view: ["text"],
    cell: ["text"],
  },
  Decimal: {
    form: ["decimal", "decimal_slider"],
    inline: ["decimal", "decimal_slider"],
    readonly: ["text"],
    view: ["text"],
    cell: ["text"],
  },
  Float: {
    form: ["float", "float_slider"],
    inline: ["float", "float_slider"],
    readonly: ["text"],
    view: ["text"],
    cell: ["text"],
  },
  Bool: {
    form: ["switch", "checkbox"],
    inline: ["switch", "checkbox"],
    readonly: ["switch", "checkbox", "bool_text"],
    view: ["switch", "checkbox", "bool_text"],
    cell: ["text"],
  },
  Enum: {
    form: ["select", "radio"],
    inline: ["select"],
    readonly: ["select", "radio"],
    view: ["tag", "level"],
    cell: ["text", "level"],
  },
  Workflow: {
    form: ["select"],
    inline: ["select"],
    readonly: ["select"],
    view: ["select", "level"],
    cell: ["text", "level"],
  },
  IpAddress: {
    form: ["ip"],
    inline: ["ip"],
    readonly: ["ip"],
    view: ["text"],
    cell: ["text"],
  },
  CIDR: {
    form: ["cidr"],
    inline: ["cidr"],
    readonly: ["cidr"],
    view: ["text"],
    cell: ["text"],
  },
  Attachment: {
    form: ["file", "drag_drop_area"],
    inline: ["file", "drag_drop_area"],
    readonly: ["file"],
    view: ["file", "text"],
    cell: ["file", "text"],
  },
  Reference: {
    form: ["select", "tag"],
    inline: ["link", "tag"],
    readonly: ["link", "tag"],
    view: ["link", "tag"],
    cell: ["tag"],
  },
  URL: {
    form: ["link"],
    inline: ["link"],
    readonly: ["link"],
    view: ["link"],
    cell: ["link"],
  },
  Counter: {
    form: ["counter"],
    inline: ["counter"],
    readonly: ["counter"],
    view: ["counter"],
    cell: ["text"],
  },
  Array: {
    form: ["tag_list", "multi_select"],
    inline: ["tag_list"],
    readonly: ["tag_list"],
    view: ["tag_list"],
    cell: ["text"],
  },
  Table: {
    form: ["text"],
    inline: ["text"],
    readonly: ["text"],
    view: ["text"],
    cell: ["text"],
  },
  RQL: {
    form: ["rql"],
    inline: ["rql"],
    readonly: ["rql"],
    view: ["rql"],
    cell: ["text"],
  },
};

export function controlsFor(dataType: string, ctx: ControlContext): string[] {
  return CONTROL_MATRIX[dataType]?.[ctx] ?? ["text"];
}

export const LINKAGE_CONTROLS = [
  "select",
  "tag",
  "link",
  "text",
  "multi_select",
  "mitre_multi_select",
  "table",
  "list",
  "tree",
];
export const ACTION_CONTROLS = ["regular_button", "dropdown", "drag_drop_area"];

export function linkageControlsFor(
  type: string,
  side: 1 | 2,
  undirected: boolean,
): string[] {
  const single = type === "1_1" || (type === "1_n" && side === 1);
  return single
    ? ["select", "tag", "link", "text"]
    : ["multi_select", "table", "list", "tree", "tag"];
}

// ============ Наследование ============
export type InheritMode = "append" | "override" | "except";
export const INHERIT_MODES: Array<{
  value: InheritMode;
  label: string;
  hint: string;
}> = [
  {
    value: "append",
    label: "Дополнять",
    hint: "Наследуются все элементы родителя, затем добавляются собственные",
  },
  {
    value: "override",
    label: "Переопределить",
    hint: "Наследование отключено, используются только собственные элементы",
  },
  {
    value: "except",
    label: "Кроме",
    hint: "Наследуются все, кроме перечисленных исключений",
  },
];

export function readInherit(list: unknown): {
  mode: InheritMode | null;
  except: any[];
  index: number;
} {
  const items = arr(list);
  const index = items.findIndex(
    (x) => x && typeof x === "object" && "inherit" in x,
  );
  if (index < 0) return { mode: null, except: [], index: -1 };
  const inh = items[index].inherit ?? {};
  return {
    mode:
      inh.type === "override" || inh.type === "except" ? inh.type : "append",
    except: arr(inh.except),
    index,
  };
}

// ============ Публикация ============
export function viewIndexAvailable(modelIndex: ModelIndexLike): boolean {
  return Object.keys(modelIndex.schemasByDomain ?? {}).length > 0;
}

export function findPublishedView(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
): Record<string, unknown> | null {
  const domain = schema.metadata.id.toLowerCase();
  const snap = modelIndex.schemasByDomain?.[domain];
  if (!snap) return null;
  const list = snap.allViews ?? snap.sections?.views?.items ?? [];
  const target = id.toLowerCase();
  const hit = list.find(
    (v: any) => String(v?.id ?? "").toLowerCase() === target,
  );
  return (hit as Record<string, unknown>) ?? null;
}

export const viewFqid = (schema: DomainSchema, id: string) =>
  `${schema.metadata.id.toLowerCase()}/${id.toLowerCase()}`;

// ============ Валидация ============
export type ViewTab =
  | "main"
  | "structure"
  | "preview"
  | "columns"
  | "table"
  | "widgets"
  | "groups"
  | "cards"
  | "usages"
  | "yaml";

export interface ViewIssue {
  severity: "error" | "warning";
  message: string;
  hint?: string;
  tab: ViewTab;
  selectKey?: string;
}

const ID_RE = /^[A-Za-z0-9@_.:#$]{1,63}$/;
const RESERVED = new Set([
  "aux",
  "con",
  "nul",
  "prn",
  ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
]);

export function validateViewId(id: string): string | null {
  if (!id) return "Идентификатор обязателен";
  if (id.length > 63) return "Не более 63 символов";
  if (!ID_RE.test(id)) return "Латиница, цифры и _ : # @ $ .";
  if (RESERVED.has(id.toLowerCase())) return "Зарезервированное имя устройства";
  return null;
}

export interface ViewValidation {
  issues: ViewIssue[];
  errors: number;
  warnings: number;
  byTab: Record<string, number>;
  legacy: number;
}

export function validateView(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  raw: Record<string, unknown>,
  doc: YamlDocument,
): ViewValidation {
  const issues: ViewIssue[] = [];
  const byTab: Record<string, number> = {};
  let legacy = 0;
  const add = (
    severity: ViewIssue["severity"],
    message: string,
    tab: ViewTab,
    hint?: string,
    selectKey?: string,
  ) => {
    issues.push({ severity, message, tab, hint, selectKey });
    byTab[tab] = (byTab[tab] ?? 0) + 1;
  };

  const viewEntity = String(
    (raw as any)?.type === "list"
      ? ((raw as any)?.source?.entity ?? "")
      : ((raw as any)?.entity ?? ""),
  );

  /** Единая проверка ссылки на атрибут: Entity.attr и FQID допустимы. */
  const checkAttr = (
    ref: unknown,
    owner: string,
    tab: ViewTab,
    sel?: string,
    field?: string,
  ): ReturnType<typeof resolveAttributeRef> => {
    const r = resolveAttributeRef(ref, { schema, modelIndex, viewEntity, doc });
    const S = (v: unknown) => String(v ?? "");
    if (!S(ref).trim()) {
      add("error", `${owner}: не выбран атрибут`, tab, field, sel);
    } else if (r.verdict === "missing") {
      add(
        "error",
        `${owner}: атрибут «${S(ref)}» — ${r.reason ?? "не найден"}`,
        tab,
        field,
        sel,
      );
    }
    // "unknown" (домен не в кэше) и "external" — не ошибка клиентского линтера
    return r;
  };

  const entityIds = domainEntityIds(doc);
  const id = str(raw.id);
  const idErr = validateViewId(id);
  if (idErr) add("error", `ID: ${idErr}`, "main");
  if (schema.views.filter((v) => v.id === id).length > 1)
    add("error", "Дубликат ID представления", "main");
  if (id.includes(".")) {
    const prefix = id.slice(0, id.indexOf(".")).toLowerCase();
    const clashLocal = (schema.entities as any[]).some(
      (e) => String(e?.id ?? "").toLowerCase() === prefix,
    );
    const clashModel = Object.keys(
      (modelIndex as any)?.entitiesByFqid ?? {},
    ).some((k) => (k.split("/").pop() ?? "") === prefix);
    if (clashLocal || clashModel) {
      add(
        "warning",
        `Точка в ID: префикс «${prefix}» совпадает с сущностью — ссылку «${id}» можно прочитать как «Сущность.элемент». Замените точку на подчёркивание.`,
        "main",
      );
    }
  }

  const type = str(raw.type) as ViewType;
  if (!VIEW_TYPES.some((t) => t.value === type)) {
    add("error", `Неизвестный тип представления «${type}»`, "main");
    return { issues, errors: issues.length, warnings: 0, byTab, legacy };
  }
  const meta = viewTypeMeta(type);
  const entity = str(raw.entity);
  const inherits = str(raw.inherits);

  if (inherits) {
    const parent = (schema.views as any[]).find(
      (v) => v.id === localRef(inherits, schema),
    );
    if (!parent && !inherits.includes("/"))
      add(
        "error",
        `Родительское представление «${inherits}» не найдено`,
        "main",
      );
    else if (parent && parent.type !== type) {
      add(
        "error",
        `Тип родителя (${parent.type}) не совпадает с текущим (${type})`,
        "main",
      );
    }
  }

  if (meta.needsEntity) {
    const ref = type === "list" ? str((raw.source as any)?.entity) : entity;
    if (!ref) add("error", "Не указана сущность", "main");
    else if (!entityInfo(schema, modelIndex, fqidOf(schema, ref)).exists) {
      add("error", `Сущность «${ref}» не найдена`, "main");
    }
  }

  // Полнота форм — только для текущего представления (не для всех entity view сразу).
  if (type === "entity" && raw.id) {
    const rep = checkForms(doc, schema, String(raw.id), modelIndex);
    for (const iss of toConstructorIssues(rep, String(raw.id))) {
      add(iss.severity, iss.message, "cards", undefined, iss.selectKey);
    }
  }

  const knownAttrs = (ref: string) =>
    new Set(
      entityAttributes(schema, modelIndex, fqidOf(schema, ref)).map(
        (a) => a.id,
      ),
    );
  const SYSTEM_VIEW = new Set([
    "createdAt",
    "createdBy",
    "domainId",
    "entityId",
    "entityName",
    "id",
    "label",
    "linkageId",
    "organizationId",
    "totalCount",
    "updatedAt",
    "updatedBy",
    "version",
  ]);

  // ---------- Список / дерево: таблица ----------
  if (type === "list" || type === "tree") {
    const table = raw.table as Record<string, unknown> | undefined;
    const columns = arr(table?.columns);
    if (!table && !inherits)
      add("error", "Не задана таблица представления", "columns");
    if (table && !columns.length)
      add("error", "Таблица без столбцов", "columns");

    const srcEntity = type === "list" ? str((raw.source as any)?.entity) : "";
    const colIds = new Set<string>();
    let expanded = 0; 
    const joinIds = new Set(
      arr((raw.source as any)?.joins).map((j: any) => str(j?.id)),
    );
    for (const t of schema.transitiveLinkages) {
      const walk = (js: any[]) =>
        js.forEach((j) => {
          joinIds.add(str(j?.id));
          walk(arr(j?.joins));
        });
      if (!srcEntity || fqidOf(schema, t.entity) === fqidOf(schema, srcEntity))
        walk(arr(t.joins));
    }

    columns.forEach((c: any, i) => {
      if ("automatic" in c || "inherit" in c) {
        if ("inherit" in c && !inherits)
          add(
            "error",
            `Столбец #${i + 1}: наследование требует поле inherits у представления`,
            "columns",
          );
        return;
      }
      const cid = str(c?.id);
      if (!cid) add("error", `Столбец #${i + 1}: не задан ID`, "columns");
      if (colIds.has(cid))
        add("error", `Дубликат ID столбца «${cid}»`, "columns");
      colIds.add(cid);
      if (c?.expanded) expanded++;

      const a = str(c?.attribute);
      const la = str(c?.linkageAttribute);
      const join = str(c?.join);
      if (a && la)
        add(
          "error",
          `Столбец «${cid}»: нельзя указать attribute и linkageAttribute одновременно`,
          "columns",
        );
      if (la && !join)
        add(
          "error",
          `Столбец «${cid}»: linkageAttribute требует join`,
          "columns",
        );
      if (!a && !la && !c?.aggregate)
        add("error", `Столбец «${cid}»: не выбран атрибут`, "columns");
      if (join && !joinIds.has(join))
        add(
          "error",
          `Столбец «${cid}»: связь «${join}» не найдена в source.joins или транзитивных связях`,
          "columns",
        );
      if (a && !join) {
        checkAttr(a, `Столбец «${cid}»`, "columns");
      }
      const ctl = str(c?.control?.type);
      if (ctl && isLegacyControlType(ctl)) {
        legacy++;
        add(
          "error",
          `Столбец «${cid}»: устаревший тип контрола «${ctl}»`,
          "columns",
        );
      }
      if (ctl === "tree_path" && !str(c?.control?.tree))
        add(
          "error",
          `Столбец «${cid}»: для tree_path нужно указать дерево`,
          "columns",
        );
      const w = c?.layout?.width;
      if (
        w &&
        typeof w.min === "number" &&
        typeof w.max === "number" &&
        w.min > w.max
      ) {
        add(
          "error",
          `Столбец «${cid}»: минимальная ширина больше максимальной`,
          "columns",
        );
      }
    });

    for (const iss of validateViewJoins(schema, modelIndex, raw, id)) {
      add(iss.severity, iss.message, iss.tab, undefined, iss.selectKey);
    }

    if (
      type === "tree" &&
      str(raw.variant) === "merged" &&
      columns.length &&
      expanded !== 1
    ) {
      add(
        "error",
        "В варианте merged должна быть ровно одна раскрывающая колонка (expanded)",
        "columns",
      );
    }

    const sortingBy = table?.sortingBy as Record<string, unknown> | undefined;
    if (sortingBy && "defaults" in sortingBy) {
      legacy++;
      add(
        "error",
        "sortingBy.defaults устарело — актуальное поле sortingBy.default",
        "table",
      );
    }
    const def = (sortingBy?.default ?? sortingBy?.defaults) as any;
    const sortCols = arr(sortingBy?.columns);
    if (def?.column && !sortCols.some((c: any) => c?.column === def.column)) {
      add(
        "error",
        `Сортировка по умолчанию: столбец «${def.column}» отсутствует в списке правил`,
        "table",
      );
    }
    const explicitIds = new Set(
      columns.filter((c: any) => c?.id).map((c: any) => c.id),
    );
    sortCols.forEach((c: any, i) => {
      if ("automatic" in c) return;
      if (!c?.column)
        add(
          "error",
          `Правило сортировки #${i + 1}: не выбран столбец`,
          "table",
        );
      else if (explicitIds.size && !explicitIds.has(c.column)) {
        add(
          "error",
          `Правило сортировки: столбец «${c.column}» не найден`,
          "table",
        );
      }
      if (!c?.sorting)
        add(
          "error",
          `Правило сортировки #${i + 1}: не выбрано правило`,
          "table",
        );
    });

    const paging = table?.paging as any;
    if (paging) {
      const sizes = arr(paging.sizes).filter((n) => typeof n === "number");
      if (!sizes.length)
        add("error", "Пагинация: не заданы размеры страниц", "table");
      if (
        paging.defaultSize !== undefined &&
        !sizes.includes(paging.defaultSize)
      ) {
        add(
          "error",
          "Пагинация: размер по умолчанию должен входить в список размеров",
          "table",
        );
      }
    }

    const filter = table?.filter;
    const filterList = type === "tree" ? arr(filter) : [];
    if (type === "list" && filter && typeof filter === "object") {
      const lu = arr((filter as any).linkages?.use);
      lu.forEach((u: any, i) => {
        if ("link_attributes" in u) {
          legacy++;
          add(
            "error",
            `Фильтр связей #${i + 1}: link_attributes устарело — используйте attributes`,
            "table",
          );
        }
        if (u?.join && u?.linkage)
          add(
            "error",
            `Фильтр связей #${i + 1}: нельзя указать join и linkage одновременно`,
            "table",
          );
        const hasJoin = u && typeof u === "object" && "join" in u;
        const hasLinkage = u && typeof u === "object" && "linkage" in u;
        if (!hasJoin && !hasLinkage)
          add(
            "error",
            `Фильтр связей #${i + 1}: нужен join или linkage`,
            "table",
          );
        else if (hasJoin && !str(u.join))
          add("warning", `Фильтр связей #${i + 1}: выберите транзитивное звено`, "table");
        else if (hasLinkage && !str(u.linkage))
          add("warning", `Фильтр связей #${i + 1}: выберите связь`, "table");
      });
    }
    filterList.forEach((f: any, i) => {
      if (!f?.entity)
        add("error", `Фильтр дерева #${i + 1}: не выбрана сущность`, "table");
    });

    for (const a of arr(table?.actions)) {
      if (a?.type === "row_context_menu") {
        const items = arr(a?.menu ?? a?.items);
        if (items.length > 7)
          add("error", "Контекстное меню: не более 7 действий", "table");
        items.forEach((m: any) => {
          if (
            m?.action &&
            !schema.actions.some((x) => x.id === localRef(m.action, schema))
          ) {
            add(
              "error",
              `Контекстное меню: действие «${m.action}» не найдено`,
              "table",
            );
          }
        });
      } else if (
        a?.action &&
        !schema.actions.some((x) => x.id === localRef(a.action, schema))
      ) {
        add("error", `Действие строки «${a.action}» не найдено`, "table");
      }
    }

    for (const item of arr(raw.actionPanel)) {
      if (item && typeof item === "object" && "inherit" in item) {
        if (!inherits)
          add(
            "error",
            "Панель действий: наследование требует поле inherits",
            "main",
          );
        continue;
      }
      const ref = panelRef(item);
      if (!ref) {
        add("error", "Панель действий: пустая ссылка на виджет", "main");
        continue;
      }
      if (!findWidget(schema, doc, ref))
        add("error", `Панель действий: виджет «${ref}» не найден`, "main");
    }
  }

  // ---------- Дерево ----------
  if (type === "tree") {
    const treeRef = str(raw.tree);
    const tree = schema.trees.find((t) => t.id === localRef(treeRef, schema));
    if (!treeRef) add("error", "Не выбрано дерево", "main");
    else if (!tree) add("error", `Дерево «${treeRef}» не найдено`, "main");
    const variant = str(raw.variant);
    if (!["merged", "splitted"].includes(variant))
      add("error", "Вариант должен быть merged или splitted", "main");
    if (variant === "splitted") {
      if (!str(raw.list))
        add("error", "Каталог: не выбрано списочное представление", "main");
      else if (
        !(schema.views as any[]).some(
          (v) => v.id === localRef(str(raw.list), schema) && v.type === "list",
        )
      ) {
        add(
          "error",
          "Каталог: ссылка должна вести на списочное представление",
          "main",
        );
      }
      if (arr((raw.source as any)?.joins).length)
        add("error", "Каталог не поддерживает source.joins", "main");
    }
    if (variant === "merged" && raw.showLeaf)
      add("error", "showLeaf доступен только для каталога", "main");
    if (tree) {
      const ordering = raw.ordering;
      const on =
        typeof ordering === "object"
          ? !!(ordering as any)?.enabled
          : !!ordering;
      if (on && tree.type !== "orderable")
        add(
          "error",
          "Упорядочивание доступно только для дерева типа orderable",
          "main",
        );
      if (tree.type === "multiparent") {
        if (variant !== "splitted")
          add(
            "error",
            "Дерево multiparent поддерживается только каталогом",
            "main",
          );
        if (raw.showLeaf)
          add("error", "showLeaf не поддерживается для multiparent", "main");
      }
      const sortIds = new Set(arr(tree.sorting).map((s: any) => s.id));
      arr((raw.table as any)?.sortingBy?.columns).forEach((c: any, i) => {
        if (c?.sorting && !sortIds.has(c.sorting)) {
          add(
            "error",
            `Правило сортировки #${i + 1}: «${c.sorting}» отсутствует в дереве`,
            "table",
          );
        }
      });
    }
    const chunk = raw.nodeChunkSize;
    if (
      chunk !== undefined &&
      (typeof chunk !== "number" || chunk < 1 || chunk > 100)
    ) {
      add("error", "nodeChunkSize: целое от 1 до 100", "main");
    }
  }

  // ---------- Вкладки со списками ----------
  if (type === "tabs_list") {
    const tabs = arr(raw.tabs);
    if (!tabs.length) add("error", "Не добавлено ни одной вкладки", "main");
    const seen = new Set<string>();
    tabs.forEach((t: any, i) => {
      const ref = str(t?.view);
      if (!ref) {
        add("error", `Вкладка #${i + 1}: не выбрано представление`, "main");
        return;
      }
      if (seen.has(ref))
        add("error", `Вкладка «${ref}» указана дважды`, "main");
      seen.add(ref);
      if (
        !ref.includes("/") &&
        !(schema.views as any[]).some((v) => v.id === ref && v.type === "list")
      ) {
        add(
          "error",
          `Вкладка «${ref}»: не найдено списочное представление`,
          "main",
        );
      }
    });
    const dt = str(raw.defaultTab);
    if (dt && !seen.has(dt))
      add("error", "Вкладка по умолчанию отсутствует в списке", "main");
  }

  // ---------- Дашборд / навигация ----------
  if (type === "dashboard") {
    const widgets = arr(raw.widgets);
    if (!widgets.length) add("warning", "Дашборд без виджетов", "main");
    const domainWidgets = new Set(
      arr(doc.get(["widgets"])).map((w: any) => str(w?.id)),
    );
    widgets.forEach((w: any, i) => {
      const ref = typeof w?.widget === "string" ? w.widget : str(w?.widget?.id);
      if (!ref) {
        add("error", `Плитка #${i + 1}: не выбран виджет`, "main");
        return;
      }
      if (ref.startsWith("external:")) return;
      if (!domainWidgets.has(localRef(ref, schema)))
        add("error", `Плитка «${ref}»: доменный виджет не найден`, "main");
    });
  }
  if (type === "dashboard_tree") {
    const tree = arr(raw.tree);
    if (!tree.length) add("error", "Навигационное дерево пусто", "main");
    const seen = new Set<string>();
    const walk = (nodes: any[], path: string) => {
      nodes.forEach((n: any, i) => {
        const ref = str(n?.view);
        const key = `${path}${i}`;
        if (!ref && !n?.autoTree)
          add("error", `Узел ${key}: нужен view или autoTree`, "main");
        if (ref) {
          if (seen.has(ref))
            add(
              "error",
              `Представление «${ref}» встречается в дереве дважды`,
              "main",
            );
          seen.add(ref);
        }
        if (n?.autoTree && !str(n.autoTree?.entity))
          add("error", `Узел ${key}: autoTree без сущности`, "main");
        walk(arr(n?.children), `${key}.`);
      });
    };
    walk(tree, "");
  }

  // ---------- Форма объекта ----------
  if (type === "entity") {
    const widgets = arr(raw.widgets);
    const groups = arr(raw.groups);
    const cards = arr(raw.views);
    const wIds = new Set<string>();
    const gIds = new Set<string>();
    const cIds = new Set<string>();
    const attrs = entity ? knownAttrs(entity) : new Set<string>();

    widgets.forEach((w: any) => {
      const wid = str(w?.id);
      if (!wid) {
        add("error", "Виджет без ID", "widgets");
        return;
      }
      if (wIds.has(wid))
        add("error", `Дубликат ID виджета «${wid}»`, "widgets");
      wIds.add(wid);
      const wt = normalizeWidgetType(str(w?.type));
      if (isLegacyWidgetType(str(w?.type))) {
        legacy++;
        add("error", `Виджет «${wid}»: устаревший тип «${w.type}»`, "widgets");
      }
      if (!WIDGET_TYPES.some((x) => x.value === wt))
        add("error", `Виджет «${wid}»: неизвестный тип «${w.type}»`, "widgets");
      const sel = `view:${id}/widget:${wid}`;

      if (wt === "attribute") {
        const a = str(w?.attribute);
        if (!a) {
          add(
            "error",
            `Виджет «${wid}»: не выбран атрибут`,
            "widgets",
            undefined,
            sel,
          );
        }

        checkAttr(w?.attribute, `Виджет «${wid}»`, "widgets", sel);
        const ctl = str(w?.control?.type);
        if (ctl && isLegacyControlType(ctl)) {
          legacy++;
          add(
            "error",
            `Виджет «${wid}»: устаревший контрол «${ctl}»`,
            "widgets",
            undefined,
            sel,
          );
        }
        if (
          ctl === "bool_text" &&
          (!str(w?.control?.trueText) || !str(w?.control?.falseText))
        ) {
          add(
            "error",
            `Виджет «${wid}»: bool_text требует trueText и falseText`,
            "widgets",
            undefined,
            sel,
          );
        }
      }
      if (wt === "action") {
        const one = str(w?.action);
        const many = arr(w?.actions);
        if (one && many.length)
          add(
            "error",
            `Виджет «${wid}»: нельзя указать action и actions одновременно`,
            "widgets",
            undefined,
            sel,
          );
        if (!one && !many.length)
          add(
            "error",
            `Виджет «${wid}»: не выбрано действие`,
            "widgets",
            undefined,
            sel,
          );
        for (const ref of [one, ...many.map((x: any) => str(x?.action))].filter(
          Boolean,
        )) {
          if (checkActionRef(ref, schema, modelIndex) === "missing") {
            add(
              "error",
              `Виджет «${wid}»: действие «${ref}» не найдено`,
              "widgets",
              undefined,
              sel,
            );
          }
        }
      }
      if (wt === "linkage") {
        const lref = str(w?.linkage);
        const ctl = str(w?.control?.type);
        const tableLike = ["table", "list", "tree"].includes(ctl);
        if (!lref && !tableLike)
          add(
            "error",
            `Виджет «${wid}»: не выбрана связь`,
            "widgets",
            undefined,
            sel,
          );
        if (lref) {
          const l = resolveLinkage(schema, modelIndex, lref);
          if (!l)
            add(
              "error",
              `Виджет «${wid}»: связь «${lref}» не найдена`,
              "widgets",
              undefined,
              sel,
            );
          else {
            const symmetric = l.side1Fqid === l.side2Fqid && !l.undirected;
            if ((symmetric || l.external) && w?.side !== 1 && w?.side !== 2) {
              add(
                "error",
                `Виджет «${wid}»: для симметричной или внешней связи нужна сторона`,
                "widgets",
                undefined,
                sel,
              );
            }
            if (tableLike && !str(w?.control?.addLinksView)) {
              add(
                "error",
                `Виджет «${wid}»: для табличного редактора нужен addLinksView`,
                "widgets",
                undefined,
                sel,
              );
            }
          }
        }
        if (tableLike && !arr(w?.control?.columns).length) {
          add(
            "error",
            `Виджет «${wid}»: табличный редактор без столбцов`,
            "widgets",
            undefined,
            sel,
          );
        }
      }
      if (wt === "join") {
        if (!str(w?.joinId))
          add(
            "error",
            `Виджет «${wid}»: не выбрано звено транзитивной связи`,
            "widgets",
            undefined,
            sel,
          );
        const modes = [w?.attribute, w?.linkageAttribute, w?.aggregate].filter(
          (x) => x !== undefined && x !== "",
        );
        if (modes.length !== 1)
          add(
            "error",
            `Виджет «${wid}»: ровно одно из attribute / linkageAttribute / aggregate`,
            "widgets",
            undefined,
            sel,
          );
        if (w?.openView && !w?.aggregate)
          add(
            "error",
            `Виджет «${wid}»: openView доступен только с aggregate`,
            "widgets",
            undefined,
            sel,
          );
      }
      if (wt === "linked_objects_groups") {
        if (!arr(w?.linkages).length && !arr(w?.joins).length) {
          add(
            "error",
            `Виджет «${wid}»: нужны linkages или joins`,
            "widgets",
            undefined,
            sel,
          );
        }
        if (!arr(w?.groupingBy).length)
          add(
            "error",
            `Виджет «${wid}»: не задана группировка`,
            "widgets",
            undefined,
            sel,
          );
      }
      if (wt === "history" || wt === "runs_history") {
        const a = str(w?.eventStorageId);
        const b = str(w?.eventStorageName);
        if (!a && !b)
          add(
            "error",
            `Виджет «${wid}»: нужен eventStorageId или eventStorageName`,
            "widgets",
            undefined,
            sel,
          );
        if (a && b)
          add(
            "error",
            `Виджет «${wid}»: укажите что-то одно — id или имя хранилища`,
            "widgets",
            undefined,
            sel,
          );
      }
      if (wt === "conversation" && !str(w?.linkage))
        add(
          "error",
          `Виджет «${wid}»: не выбрана связь с Message`,
          "widgets",
          undefined,
          sel,
        );
      if (wt === "calculation" && !str(w?.calculationSchema))
        add(
          "error",
          `Виджет «${wid}»: не указана схема расчёта`,
          "widgets",
          undefined,
          sel,
        );
      if (wt === "visualization" && !str(w?.name))
        add(
          "error",
          `Виджет «${wid}»: не задано имя визуализации`,
          "widgets",
          undefined,
          sel,
        );
      if (wt === "diagram" && !str((w?.source as any)?.query))
        add(
          "error",
          `Виджет «${wid}»: не задан RQL-запрос источника`,
          "widgets",
          undefined,
          sel,
        );
    });

    const groupById = new Map(
      groups.filter((g: any) => g?.id).map((g: any) => [g.id, g]),
    );
    groups.forEach((g: any) => {
      const gid = str(g?.id);
      if (!gid) {
        add("error", "Группа без ID", "groups");
        return;
      }
      if (gIds.has(gid)) add("error", `Дубликат ID группы «${gid}»`, "groups");
      gIds.add(gid);
      const gt = str(g?.type) as GroupType;
      const gm = groupMeta(gt);
      const sel = `view:${id}/group:${gid}`;
      const comps = arr(g?.components);
      if (
        ["block", "tab", "form"].includes(gt) &&
        !comps.length &&
        !str(g?.inherits)
      ) {
        add(
          "error",
          `Группа «${gid}»: пустой список компонентов`,
          "groups",
          undefined,
          sel,
        );
      }
      if (gt === "resizable_block_pair" && comps.length !== 2) {
        add(
          "error",
          `Группа «${gid}»: блок из двух секций должен содержать ровно 2 компонента`,
          "groups",
          undefined,
          sel,
        );
      }
      if (gt === "block" && g?.layout?.expandable && !str(g?.label)) {
        add(
          "error",
          `Группа «${gid}»: сворачивающийся блок требует label`,
          "groups",
          undefined,
          sel,
        );
      }
      comps.forEach((c: any, i) => {
        if (c && "inherit" in c) {
          if (!str(g?.inherits))
            add(
              "error",
              `Группа «${gid}»: наследование компонентов требует inherits`,
              "groups",
              undefined,
              sel,
            );
          return;
        }
        const wref =
          typeof c?.widget === "string" ? c.widget : str(c?.widget?.id);
        const bref = typeof c?.block === "string" ? c.block : str(c?.block?.id);
        const tref = typeof c?.tab === "string" ? c.tab : str(c?.tab?.id);
        if (wref) {
          if (wref.startsWith("external:")) return;
          if (!gm.components.includes("widget"))
            add(
              "error",
              `Группа «${gid}»: компонент #${i + 1} — виджет недопустим в типе ${gt}`,
              "groups",
              undefined,
              sel,
            );
          const r = resolveWidgetRef(wref, {
            currentDomain: schema.metadata.id,
            entityIds,
            doc,
            modelIndex,
            lookup: (idLow) => (wIds.has(idLow) ? {} : undefined),
          });
          if (r.status === "missing" && !findWidget(schema, doc, wref)) {
            add(
              "error",
              `Группа «${gid}»: виджет «${wref}» не найден`,
              "groups",
              undefined,
              sel,
            );
          }
        } else if (bref || tref) {
          const ref = bref || tref;
          const target = groupById.get(groupRefOf(ref, schema.metadata.id));
          const { verdict, node } = checkGroupRef(
            ref,
            groupById,
            schema.metadata.id,
          );
          if (verdict === "missing")
            add(
              "error",
              `Группа «${gid}»: компонент «${ref}» не найден`,
              "groups",
              undefined,
              sel,
            );
          else if (target) {
            if (tref && target.type !== "tab")
              add(
                "error",
                `Группа «${gid}»: «${ref}» должна быть вкладкой`,
                "groups",
                undefined,
                sel,
              );
            if (
              bref &&
              !["block", "tabs", "resizable_block_pair"].includes(target.type)
            ) {
              add(
                "error",
                `Группа «${gid}»: «${ref}» должна быть блоком`,
                "groups",
                undefined,
                sel,
              );
            }
          }
        } else {
          add(
            "error",
            `Группа «${gid}»: компонент #${i + 1} пуст`,
            "groups",
            undefined,
            sel,
          );
        }
      });
    });

    cards.forEach((c: any) => {
      const cid = str(c?.id);
      if (!cid) {
        add("error", "Карточка без ID", "cards");
        return;
      }
      if (cIds.has(cid)) add("error", `Дубликат ID карточки «${cid}»`, "cards");
      cIds.add(cid);
      const ct = str(c?.type) as CardType;
      const sel = `view:${id}/card:${cid}`;
      if (ct === "panel") {
        if (!arr(c?.tabs).length && !str(c?.inherits))
          add(
            "error",
            `Панель «${cid}»: не добавлено ни одной вкладки`,
            "cards",
            undefined,
            sel,
          );
        arr(c?.tabs).forEach((t: any, i) => {
          if (t && "inherit" in t) return;
          const ref = typeof t?.tab === "string" ? t.tab : str(t?.tab?.id);
          if (!ref) {
            add(
              "error",
              `Панель «${cid}»: вкладка #${i + 1} пуста`,
              "cards",
              undefined,
              sel,
            );
            return;
          }
          const g = groupById.get(
            localGroupRef(ref, schema.metadata.id.toLowerCase()),
          );
          if (g && g.type !== "tab")
            add(
              "error",
              `Панель «${cid}»: «${ref}» не является вкладкой`,
              "cards",
              undefined,
              sel,
            );
        });
        arr(c?.menu).forEach((m: any) => {
          if (m && "inherit" in m) return;
          if (
            m?.action &&
            !schema.actions.some((x) => x.id === localRef(m.action, schema))
          ) {
            add(
              "error",
              `Панель «${cid}»: действие «${m.action}» не найдено`,
              "cards",
              undefined,
              sel,
            );
          }
        });
      }
      if (ct === "modal") {
        const f = str(c?.form);
        if (!f)
          add(
            "error",
            `Окно «${cid}»: не выбрана форма`,
            "cards",
            undefined,
            sel,
          );
        else {
          const g = groupById.get(
            localGroupRef(f, schema.metadata.id.toLowerCase()),
          );
          if (g && g.type !== "form")
            add(
              "error",
              `Окно «${cid}»: «${f}» не является формой`,
              "cards",
              undefined,
              sel,
            );
          if (!g && !f.includes("/") && !f.includes("."))
            add(
              "error",
              `Окно «${cid}»: форма «${f}» не найдена`,
              "cards",
              undefined,
              sel,
            );
        }
        arr(c?.footer).forEach((x: any) => {
          const verdict = checkActionRef(x?.action, schema, modelIndex);
          if (verdict === "missing")
            add(
              "error",
              `Окно «${cid}»: действие «${x?.action}» не найдено`,
              "cards",
              undefined,
              sel,
            );
          else if (
            verdict === "ok" &&
            !isCrossDomain(x?.action, schema.metadata.id)
          ) {
            const a = schema.actions.find(
              (y) => y.id === localRef(str(x?.action), schema),
            );
            if (a && !["scenario", "automation"].includes(a.type)) {
              add(
                "error",
                `Окно «${cid}»: в нижней секции допустимы только сценарии и автоматизации`,
                "cards",
                undefined,
                sel,
              );
            }
          }
        });
      }
      if (ct === "page") {
        if (!str(c?.menuItem))
          add(
            "error",
            `Страница «${cid}»: не выбран пункт меню`,
            "cards",
            undefined,
            sel,
          );
        const hasBlock = !!str(c?.block);
        const hasTabs = arr(c?.tabs).length > 0;
        if (hasBlock && hasTabs)
          add(
            "error",
            `Страница «${cid}»: block и tabs одновременно недопустимы`,
            "cards",
            undefined,
            sel,
          );
        if (!hasBlock && !hasTabs && !str(c?.inherits))
          add(
            "error",
            `Страница «${cid}»: нужен block или tabs`,
            "cards",
            undefined,
            sel,
          );
        arr(c?.actionPanel).forEach((p: any) => {
          if (p && "inherit" in p) return;
          const ref = panelRef(p);
          if (ref && !findWidget(schema, doc, ref))
            add(
              "error",
              `Страница «${cid}»: виджет «${ref}» не найден`,
              "cards",
              undefined,
              sel,
            );
        });
      }
    });
  }

  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.filter((i) => i.severity === "warning").length;
  return { issues, errors, warnings, byTab, legacy };
}

export function localRef(ref: string, schema: DomainSchema): string {
  return localRefOf(ref, schema?.metadata?.id);
}

export const panelRef = (item: unknown): string => {
  if (typeof item === "string") return item;
  const w = (item as any)?.widget;
  return typeof w === "string" ? w : str(w?.id);
};

export function findWidget(
  schema: DomainSchema,
  doc: YamlDocument,
  ref: string,
): any | null {
  const entityIds = arr(doc.get(["entities"]))
    .map((e: any) => String(e?.id ?? ""))
    .filter(Boolean);
  const views = arr(doc.get(["views"]));
  const scan = (predicate: (v: any) => boolean, widgetId: string) => {
    for (const v of views) {
      if (v?.type !== "entity" || !predicate(v)) continue;
      const w = arr(v?.widgets).find(
        (x: any) =>
          String(x?.id ?? "").toLowerCase() === widgetId.toLowerCase(),
      );
      if (w) return w;
    }
    return null;
  };
  return resolveWidgetRefUnified(ref, {
    currentDomain: domainIdOfSchema(schema),
    entityIds,
    findByEntity: (entityId, widgetId) =>
      scan((v) => {
        const owner = String(v.entity ?? "");
        const local = owner.includes("/")
          ? owner.slice(owner.indexOf("/") + 1)
          : owner;
        return local.toLowerCase() === entityId.toLowerCase();
      }, widgetId),
    fallbackSearch: (widgetId) => scan(() => true, widgetId),
    domainWidgets: new Set(
      arr(doc.get(["widgets"])).map((w: any) => String(w?.id ?? "")),
    ),
  }).node;
}

// ============ Использования ============
export interface ViewUsage {
  group: string;
  title: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
}

export function findViewUsages(
  schema: DomainSchema,
  viewId: string,
  doc: YamlDocument,
): ViewUsage[] {
  if (!viewId) return [];
  const fqid = viewFqid(schema, viewId);
  const hit = (v: unknown) => {
    const s = String(v ?? "").trim();
    return !!s && (s === viewId || s.toLowerCase() === fqid);
  };
  const out: ViewUsage[] = [];
  const seen = new Set<string>();
  const add = (u: ViewUsage) => {
    const k = `${u.group}|${u.title}|${u.hint}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(u);
  };
  const read = (s: string): any[] => {
    const v = doc.get([s]);
    return Array.isArray(v) ? v : arr((schema as any)[s]);
  };

  read("menus").forEach((m) => {
    const label = str(m?.label) || str(m?.id);
    if (hit(m?.view))
      add({
        group: "Меню домена",
        title: label,
        hint: "корневой раздел",
        selectKey: `menu:${m.id}`,
        tab: "menus",
      });
    arr(m?.items).forEach((it: any) => {
      if (hit(it?.view))
        add({
          group: "Меню домена",
          title: `${label} · ${str(it?.label) || it.id}`,
          hint: "подраздел",
          selectKey: `menu:${m.id}`,
          tab: "menus",
        });
    });
  });

  read("actions").forEach((a) => {
    const t = str(a?.type);
    if (["open_list", "open_tree", "open_view"].includes(t) && hit(a?.view)) {
      add({
        group: "Действия",
        title: str(a?.name) || a.id,
        hint: t,
        selectKey: `action:${a.id}`,
        tab: "actions",
      });
    }
    if (["open_panel", "open_modal", "open_page"].includes(t)) {
      const ref = str(a?.panel ?? a?.modal ?? a?.page ?? a?.pageView ?? a?.view);
      if (ref) {
        const local = ref.includes(".") ? ref.split(".").slice(1).join(".") : ref;
        const views = read("views");
        const current = views.find((v) => v?.id === viewId);
        const cards = arr(current?.views);
        const card = cards.find((c: any) => str(c?.id) === local);
        const cardLabel = card ? `${str(card?.label) || str(card?.id)} (${str(card?.type)})` : local;
        if (current?.type === "entity") {
          // Entity view напрямую не используется: считаем только модальные окна
          // (панель/полноэкранная открываются автоматически по типу сущности).
          if (t === "open_modal" && card && str(card?.type) === "modal") {
            add({
              group: "Модальные окна",
              title: str(a?.name) || a.id,
              hint: `открывает ${cardLabel}`,
              selectKey: `action:${a.id}`,
              tab: "actions",
            });
          }
        } else if (card || local === viewId || hit(ref)) {
          add({
            group: "Действия",
            title: str(a?.name) || a.id,
            hint: t,
            selectKey: `action:${a.id}`,
            tab: "actions",
          });
        }
      }
    }
  });

  read("views").forEach((v) => {
    if (v?.id === viewId) return;
    const label = str(v?.label) || str(v?.id);
    arr(v?.tabs).forEach((t: any) => {
      if (hit(t?.view))
        add({
          group: "Вкладки со списками",
          title: label,
          hint: "tabs",
          selectKey: `view:${v.id}`,
          tab: "views",
        });
    });
    if (hit(v?.defaultTab))
      add({
        group: "Вкладки со списками",
        title: label,
        hint: "defaultTab",
        selectKey: `view:${v.id}`,
        tab: "views",
      });
    if (hit(v?.list))
      add({
        group: "Каталоги",
        title: label,
        hint: "list",
        selectKey: `view:${v.id}`,
        tab: "views",
      });
    if (hit(v?.inherits))
      add({
        group: "Наследование",
        title: label,
        hint: "inherits",
        selectKey: `view:${v.id}`,
        tab: "views",
      });
    arr(v?.views).forEach((sub: any) => {
      if (hit(sub?.view))
        add({
          group: "Деревья",
          title: label,
          hint: `узел ${sub?.entity ?? ""}`,
          selectKey: `view:${v.id}`,
          tab: "views",
        });
    });
    const walk = (nodes: any[]) =>
      nodes.forEach((n: any) => {
        if (hit(n?.view))
          add({
            group: "Навигация",
            title: label,
            hint: "узел дерева",
            selectKey: `view:${v.id}`,
            tab: "views",
          });
        walk(arr(n?.children));
      });
    walk(arr(v?.tree));
    if (hit(v?.defaultItem))
      add({
        group: "Навигация",
        title: label,
        hint: "defaultItem",
        selectKey: `view:${v.id}`,
        tab: "views",
      });
    arr(v?.widgets).forEach((w: any) => {
      if (hit(w?.control?.addLinksView)) {
        add({
          group: "Виджеты связей",
          title: `${label} · ${w.id}`,
          hint: "addLinksView",
          selectKey: `view:${v.id}/widget:${w.id}`,
          tab: "views",
        });
      }
    });
  });

  read("uiRules").forEach((r) => {
    if (hit(r?.view))
      add({
        group: "UI-правила",
        title: str(r?.name) || r.id,
        hint: str(r?.target),
        selectKey: `uiRule:${r.id}`,
        tab: "uiRules",
      });
    arr(r?.context?.views).forEach((x: unknown) => {
      if (hit(x))
        add({
          group: "UI-правила",
          title: str(r?.name) || r.id,
          hint: "context.views",
          selectKey: `uiRule:${r.id}`,
          tab: "uiRules",
        });
    });
  });

  read("mixins").forEach((m) => {
    arr(m?.views).forEach((mv: any) => {
      const to = mv?.to ?? {};
      for (const k of ["panel", "modal", "page", "list", "tab", "form"]) {
        if (hit(to[k]))
          add({
            group: "Примеси",
            title: str(m?.name) || m.id,
            hint: `to.${k}`,
            selectKey: `mixin:${m.id}`,
            tab: "mixins",
          });
      }
      if (hit(mv?.fromView))
        add({
          group: "Примеси",
          title: str(m?.name) || m.id,
          hint: "fromView",
          selectKey: `mixin:${m.id}`,
          tab: "mixins",
        });
    });
  });

  return out;
}

export function groupUsages(u: ViewUsage[]): Array<[string, ViewUsage[]]> {
  const m = new Map<string, ViewUsage[]>();
  for (const x of u) {
    const a = m.get(x.group);
    if (a) a.push(x);
    else m.set(x.group, [x]);
  }
  return [...m.entries()];
}

// ============ Экспорт ============
function viewIndex(doc: YamlDocument, id: string): number {
  const a = doc.get(["views"]);
  return Array.isArray(a) ? a.findIndex((v: any) => v?.id === id) : -1;
}

export function exportViewAsYaml(doc: YamlDocument, id: string): string {
  const i = viewIndex(doc, id);
  if (i < 0) return "";
  const node = doc.getNode(["views", i]) as { clone?: () => unknown } | null;
  try {
    const clone =
      node && typeof node.clone === "function" ? node.clone() : node;
    return new Document(clone as never)
      .toString({ lineWidth: 0, indent: 2 })
      .replace(/\s+$/, "");
  } catch {
    return JSON.stringify(doc.get(["views", i]), null, 2);
  }
}

export function exportViewAsJson(doc: YamlDocument, id: string): string {
  const i = viewIndex(doc, id);
  return i < 0 ? "" : JSON.stringify(doc.get(["views", i]), null, 2);
}

export function tabsForView(type: ViewType): ViewTab[] {
  switch (type) {
    case "entity":
      return ["main", "structure", "preview", "widgets", "groups", "cards", "usages", "yaml"];
    case "list":
      return ["main", "preview", "columns", "table", "usages", "yaml"];
    case "tree":
      return ["main", "preview", "columns", "table", "usages", "yaml"];
    case "tabs_list":
      return ["main", "preview", "usages", "yaml"];
    case "dashboard":
    case "dashboard_tree":
      return ["main", "preview", "usages", "yaml"];
    default:
      return ["main", "usages", "yaml"];
  }
}

export const TAB_LABELS: Record<ViewTab, string> = {
  main: "Основное",
  structure: "Холст",
  preview: "Предпросмотр",
  columns: "Столбцы",
  table: "Таблица",
  widgets: "Виджеты",
  groups: "Группы",
  cards: "Карточки",
  usages: "Использования",
  yaml: "YAML",
};

// view-model.ts — добавить в конец
function entityOptionsForUnsafe(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
) {
  const seen = new Set<string>();
  const out: Array<{
    value: string;
    label: string;
    hint: string;
    group: string;
    badge?: string;
  }> = [];
  for (const e of schema.entities) {
    seen.add(fqidOf(schema, e.id));
    out.push({
      value: e.id,
      label: e.name || e.id,
      hint: e.id,
      group: "Текущий домен",
      badge: e.kind ?? "regular",
    });
  }
  for (const [f, raw] of Object.entries(modelIndex.entitiesByFqid ?? {})) {
    const key = f.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const e = raw as { name?: string };
    out.push({
      value: key,
      label: e?.name || shortRef(key),
      hint: shortRef(key),
      group: key.split("/")[0],
    });
  }
  return out;
}

export function entityOptionsFor(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
) {
  return entityOptionsForUnsafe(
    safeSchema(schema),
    normalizeModelIndex(modelIndex),
  );
}

export const SYSTEM_VIEW_ATTRS = [
  "id",
  "label",
  "entityName",
  "entityId",
  "domainId",
  "createdAt",
  "createdBy",
  "updatedAt",
  "updatedBy",
  "organizationId",
  "version",
];

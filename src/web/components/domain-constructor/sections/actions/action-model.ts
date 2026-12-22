import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import {
  entityChain,
  entityInfo,
  fqidOf,
  resolveLinkage,
  shortRef,
} from "../transitiveLinkages/transitive-model";
import { entityAttributes } from "../trees/tree-model";

import {
  resolveWidgetRefUnified,
  domainIdOfSchema,
} from "../../resolver/ref-resolver";
import { normalizeModelIndex, safeSchema } from "../../resolver/model-index-safe";

export {
  entityChain,
  entityInfo,
  fqidOf,
  resolveLinkage,
  shortRef,
  entityAttributes,
};

// ============ Типы действий ============
export type ActionType =
  | "open_panel"
  | "open_modal"
  | "open_page"
  | "open_list"
  | "open_tree"
  | "open_view"
  | "open_graph_view"
  | "open_board_view"
  | "open_external_widget_modal"
  | "remove"
  | "bulk"
  | "tree_bulk"
  | "set_attribute_value"
  | "workflow"
  | "automation"
  | "scenario"
  | "generate_qr_code"
  | "copy_entity_link";

export type ActionGroup = "open" | "data" | "auto" | "util";

export const ACTION_GROUPS: Array<{
  value: ActionGroup | "all";
  label: string;
  glyph: string;
}> = [
  { value: "all", label: "Все", glyph: "◈" },
  { value: "open", label: "Открытие", glyph: "↗" },
  { value: "data", label: "Данные", glyph: "✎" },
  { value: "auto", label: "Авто", glyph: "⚙" },
  { value: "util", label: "Утилиты", glyph: "⌁" },
];

export interface ActionTypeMeta {
  value: ActionType;
  label: string;
  short: string;
  glyph: string;
  hue: string;
  group: ActionGroup;
  hint: string;
  details: string;
  needsEntity: boolean;
  legacy?: string[];
}

export const ACTION_TYPES: ActionTypeMeta[] = [
  {
    value: "open_panel",
    label: "Открыть панель",
    short: "Панель",
    glyph: "▤",
    hue: "--ent-blue",
    group: "open",
    needsEntity: true,
    hint: "Компактное представление объекта",
    details:
      "Открывает боковую панель (panel) с вкладками и меню действий для выбранного объекта.",
  },
  {
    value: "open_modal",
    label: "Открыть модальное окно",
    short: "Окно",
    glyph: "▢",
    hue: "--ent-blue",
    group: "open",
    needsEntity: true,
    hint: "Форма создания или редактирования",
    details:
      "Открывает модальное окно (modal) с формой. Операция определяет, создаётся объект или редактируется.",
  },
  {
    value: "open_page",
    label: "Открыть полноэкранную карточку",
    short: "Карточка",
    glyph: "▣",
    hue: "--ent-blue",
    group: "open",
    needsEntity: true,
    hint: "Представление page на весь экран",
    details:
      "Открывает полноэкранное представление (page). В режимах create/edit в панели действий появляется кнопка сохранения.",
  },
  {
    value: "open_list",
    label: "Открыть список с контекстом",
    short: "Список",
    glyph: "☰",
    hue: "--ent-cyan",
    group: "open",
    needsEntity: false,
    hint: "Список, отфильтрованный по текущему объекту",
    details:
      "Открывает списочное представление, отфильтрованное по атрибуту-ссылке, связи или транзитивной связи текущего объекта.",
  },
  {
    value: "open_tree",
    label: "Открыть дерево",
    short: "Дерево",
    glyph: "⌸",
    hue: "--ent-cyan",
    group: "open",
    needsEntity: false,
    hint: "Древовидное представление варианта merged",
    details:
      "Открывает древовидное представление. Допустим только вариант «Дерево в списке» (merged).",
  },
  {
    value: "open_view",
    label: "Открыть представление",
    short: "Представление",
    glyph: "◫",
    hue: "--ent-cyan",
    group: "open",
    needsEntity: false,
    hint: "Список или дерево без контекста",
    details:
      "Открывает списочное или древовидное представление без фильтрации по текущему объекту.",
  },
  {
    value: "open_graph_view",
    label: "Открыть граф связей",
    short: "Граф",
    glyph: "◉",
    hue: "--ent-violet",
    group: "open",
    needsEntity: true,
    hint: "Визуализатор связей объекта",
    details:
      "Открывает диаграмму связей. Можно задать вид визуализации, группировку и переход в режим Досок.",
    legacy: ["opengraphview"],
  },
  {
    value: "open_board_view",
    label: "Открыть доску",
    short: "Доска",
    glyph: "▦",
    hue: "--ent-violet",
    group: "open",
    needsEntity: true,
    hint: "Диаграмма связей в режиме Доски",
    details: "Открывает представление связей объекта в режиме Доски.",
    legacy: ["openboardview"],
  },
  {
    value: "open_external_widget_modal",
    label: "Открыть внешний виджет",
    short: "Внешний",
    glyph: "⬚",
    hue: "--ent-magenta",
    group: "open",
    needsEntity: false,
    hint: "Произвольная модальная форма виджета",
    details:
      "Открывает модальное окно стороннего виджета, зарегистрированного через API. Параметры передаются виджету как есть.",
  },
  {
    value: "remove",
    label: "Удалить объект",
    short: "Удалить",
    glyph: "×",
    hue: "--ent-danger",
    group: "data",
    needsEntity: true,
    hint: "Удаление одного экземпляра",
    details:
      "Удаляет выбранный объект сущности. Для массового удаления используйте действие «Массовая операция».",
  },
  {
    value: "bulk",
    label: "Массовая операция",
    short: "Массовое",
    glyph: "⋮≡",
    hue: "--ent-orange",
    group: "data",
    needsEntity: true,
    hint: "Импорт, экспорт, редактирование, удаление",
    details:
      "Операция над выбранными объектами списка. Для edit задаются доступные атрибуты и виджеты связей.",
  },
  {
    value: "tree_bulk",
    label: "Массовая операция в дереве",
    short: "Массовое (дерево)",
    glyph: "⌸≡",
    hue: "--ent-orange",
    group: "data",
    needsEntity: false,
    hint: "Редактирование или удаление узлов дерева",
    details:
      "Операция над объектами древовидного представления. Настройки задаются отдельно для каждой сущности дерева.",
  },
  {
    value: "set_attribute_value",
    label: "Установить значение атрибута",
    short: "Установить",
    glyph: "◐",
    hue: "--ent-teal",
    group: "data",
    needsEntity: true,
    hint: "Переключение логических атрибутов",
    details:
      "Устанавливает значения атрибутов типа Булево. Можно вызывать при открытии карточки и при сохранении формы.",
    legacy: ["setattributevalue"],
  },
  {
    value: "workflow",
    label: "Переключить статус",
    short: "Статус",
    glyph: "⇉",
    hue: "--ent-teal",
    group: "data",
    needsEntity: true,
    hint: "Перевод атрибута Workflow в статус",
    details:
      "Переводит атрибут типа Рабочий процесс в указанный статус с учётом матрицы переходов.",
  },
  {
    value: "automation",
    label: "Запустить автоматизацию",
    short: "Автоматизация",
    glyph: "⚙",
    hue: "--ent-green",
    group: "auto",
    needsEntity: false,
    hint: "Запуск по ID или выбор пользователем",
    details:
      "Передаёт контекст объекта в автоматизацию. Если ID не задан, пользователь выбирает автоматизацию при вызове.",
  },
  {
    value: "scenario",
    label: "Запустить сценарий",
    short: "Сценарий",
    glyph: "▶",
    hue: "--ent-green",
    group: "auto",
    needsEntity: false,
    hint: "Плейбук или скрипт с хуками",
    details:
      "Отправляет запрос на выполнение сценария. Хуки управляют уведомлениями и загрузкой артефактов на старте, завершении и ошибке.",
  },
  {
    value: "generate_qr_code",
    label: "Сгенерировать QR-код",
    short: "QR",
    glyph: "▩",
    hue: "--ent-amber",
    group: "util",
    needsEntity: true,
    hint: "QR со ссылкой на объект",
    details:
      "Открывает модальное окно с QR-кодом, содержащим ссылку на компактное представление объекта.",
    legacy: ["generateqrcode"],
  },
  {
    value: "copy_entity_link",
    label: "Скопировать ссылку",
    short: "Ссылка",
    glyph: "⧉",
    hue: "--ent-amber",
    group: "util",
    needsEntity: true,
    hint: "Полный URL объекта в буфер",
    details:
      "Копирует полный URL объекта, включая параметры текущего состояния формы.",
    legacy: ["copyentitylink"],
  },
];

const TYPE_MAP = new Map(ACTION_TYPES.map((t) => [t.value, t]));
const LEGACY_MAP = new Map<string, ActionType>();
for (const t of ACTION_TYPES)
  for (const l of t.legacy ?? []) LEGACY_MAP.set(l, t.value);

export const typeMeta = (raw: string): ActionTypeMeta =>
  TYPE_MAP.get(normalizeActionType(raw)) ?? {
    value: "open_view",
    label: raw || "—",
    short: raw || "—",
    glyph: "?",
    hue: "--ent-faint",
    group: "util",
    needsEntity: false,
    hint: "Неизвестный тип действия",
    details: "Тип не распознан конструктором.",
  };

export function normalizeActionType(raw: string): ActionType {
  const s = String(raw ?? "");
  if (TYPE_MAP.has(s as ActionType)) return s as ActionType;
  return LEGACY_MAP.get(s) ?? (s as ActionType);
}

export const isLegacyType = (raw: string): boolean =>
  LEGACY_MAP.has(String(raw ?? ""));
export const isKnownType = (raw: string): boolean =>
  TYPE_MAP.has(normalizeActionType(raw));

export const BULK_OPERATIONS = [
  { value: "remove", label: "Удалить", hint: "Удаление выбранных объектов" },
  {
    value: "edit",
    label: "Изменить объекты",
    hint: "Редактирование атрибутов и связей",
  },
  {
    value: "edit_attribute",
    label: "Изменить атрибут",
    hint: "Workflow или Булево",
  },
  { value: "import", label: "Импорт", hint: "Загрузка объектов из файла" },
  { value: "export", label: "Экспорт", hint: "Выгрузка объектов в файл" },
] as const;

export const TREE_BULK_OPERATIONS = [
  {
    value: "edit",
    label: "Изменить объекты",
    hint: "Редактирование узлов дерева",
  },
  { value: "remove", label: "Удалить", hint: "Удаление узлов дерева" },
] as const;

export const MODAL_OPERATIONS = [
  { value: "create", label: "Создать" },
  { value: "edit", label: "Изменить" },
] as const;

export const PAGE_OPERATIONS = [
  { value: "view", label: "Просмотр" },
  { value: "create", label: "Создать" },
  { value: "edit", label: "Изменить" },
] as const;

export const OPEN_TARGETS = [
  { value: "current", label: "В текущем окне" },
  { value: "blank", label: "В новом окне" },
] as const;

export const GRAPH_VIEW_MODES = [
  { value: "cola", label: "Ориентированный" },
  { value: "vertical", label: "Вертикально" },
  { value: "horizontal", label: "Горизонтально" },
] as const;

export const GRAPH_GROUP_MODES = [
  { value: "cluster", label: "Кластерная" },
  { value: "byEntity", label: "По сущности" },
] as const;

export const HOOK_KEYS = [
  {
    value: "onStart",
    label: "При запуске",
    hint: "Сразу после отправки запроса",
  },
  { value: "onComplete", label: "При завершении", hint: "Успешное выполнение" },
  { value: "onError", label: "При ошибке", hint: "Сбой выполнения" },
] as const;

export const CONTEXT_MODES = [
  {
    value: "none",
    label: "Без контекста",
    hint: "Список открывается без фильтра",
  },
  {
    value: "attribute",
    label: "Атрибут-ссылка",
    hint: "Фильтр по значению Reference",
  },
  { value: "linkage", label: "Связь", hint: "Фильтр по стороне связи" },
  {
    value: "join",
    label: "Транзитивная связь",
    hint: "Фильтр по звену цепочки",
  },
] as const;

const SYSTEM_ATTRS = new Set([
  "id",
  "label",
  "domainId",
  "entityId",
  "entityName",
  "createdAt",
  "createdBy",
  "updatedAt",
  "updatedBy",
  "tenantId",
  "organizationId",
  "version",
  "linkageId",
  "side1",
  "side2",
]);
export const isSystemAttr = (id: string) => SYSTEM_ATTRS.has(id);

// ============ Опции ссылок ============
export interface RefOption {
  value: string;
  label: string;
  hint?: string;
  group?: string;
  badge?: string;
  warn?: string;
  /** Альтернативная допустимая ссылка (короткий ID без префикса сущности). */
  alias?: string;
}

const writeRef = (schema: DomainSchema, fqid: string) =>
  fqid.startsWith(`${schema.metadata.id.toLowerCase()}/`)
    ? shortRef(fqid)
    : fqid;

function entityOptionsUnsafe(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
): RefOption[] {
  const seen = new Set<string>();
  const out: RefOption[] = [];
  for (const e of schema.entities) {
    const fqid = fqidOf(schema, e.id);
    seen.add(fqid);
    out.push({
      value: e.id,
      label: e.name || e.id,
      hint: e.id,
      group: "Текущий домен",
    });
  }
  for (const [fqid, raw] of Object.entries(modelIndex.entitiesByFqid ?? {})) {
    const f = fqid.toLowerCase();
    if (seen.has(f)) continue;
    seen.add(f);
    const e = raw as { name?: string };
    out.push({
      value: f,
      label: e?.name || shortRef(f),
      hint: shortRef(f),
      group: f.split("/")[0],
    });
  }
  return out.sort(
    (a, b) =>
      (a.group === "Текущий домен"
        ? -1
        : b.group === "Текущий домен"
          ? 1
          : 0) || a.label.localeCompare(b.label, "ru"),
  );
}

export function entityOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
) {
  return entityOptionsUnsafe(
    safeSchema(schema),
    normalizeModelIndex(modelIndex),
  );
}

export function viewOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  kinds: string[],
  mergedOnly = false,
): RefOption[] {
  const out: RefOption[] = [];
  const seen = new Set<string>();
  for (const v of schema.views as any[]) {
    if (!kinds.includes(v.type)) continue;
    if (mergedOnly && v.type === "tree" && v.variant !== "merged") continue;
    seen.add(v.id.toLowerCase());
    out.push({
      value: v.id,
      label: v.label || v.id,
      hint: v.id,
      group: "Текущий домен",
      badge: v.type === "tree" ? `дерево · ${v.variant ?? "merged"}` : v.type,
      warn:
        v.type === "tree" && mergedOnly && v.variant !== "merged"
          ? "нужен merged"
          : undefined,
    });
  }
  for (const d of modelIndex.domains ?? []) {
    const domain = d.id.toLowerCase();
    if (domain === schema.metadata.id.toLowerCase()) continue;
    const snap = modelIndex.schemasByDomain?.[domain];
    const list = snap?.allViews ?? snap?.sections?.views?.items ?? [];
    for (const v of list) {
      if (!kinds.includes(v.type)) continue;
      const key = `${domain}/${v.id}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      let label = v.id;

      if ("label" in v) {
        label = v.label as string;
      }
      out.push({
        value: `${domain}/${v.id}`,
        label,
        hint: v.id,
        group: domain,
        badge: v.type,
      });
    }
  }
  return out;
}

/**
 * Заголовок карточки: description приоритетнее label,
 * потому что label часто является шаблоном подстановки вида "{name}".
 */
export function cardTitle(card: unknown): string {
  const c = card as any;
  const desc = str(c?.description).trim();
  if (desc) return desc;
  const label = str(c?.label).trim();
  if (label && !/\{[^}]*\}/.test(label)) return label;
  return str(c?.id) || "—";
}

/** Шаблонный label показываем как подпись, а не как имя. */
export function cardSubtitle(card: unknown): string | undefined {
  const label = str((card as any)?.label).trim();
  return label && label !== cardTitle(card) ? label : undefined;
}

/**
 * Карточки сущности (panel / modal / page) с учётом цепочки наследования.
 * Карточки ищем и в views[], и в groups[] — в части схем они объявлены внутри groups.
 */
export function cardOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  entityRef: string,
  kind: "panel" | "modal" | "page",
): RefOption[] {
  if (!entityRef) return [];
  const target = fqidOf(schema, entityRef);
  const chain = entityChain(schema, modelIndex, target);
  const out: RefOption[] = [];
  const seen = new Set<string>();
  for (const v of schema.views as any[]) {
    if (v.type !== "entity") continue;
    const vf = fqidOf(schema, v.entity ?? "");
    if (!chain.includes(vf)) continue;
    const own = vf === target;
    const ownerName = entityInfo(schema, modelIndex, vf).name;
    const pools: Array<{ items: any[]; place: string }> = [
      { items: Array.isArray(v.views) ? v.views : [], place: "" },
      { items: Array.isArray(v.groups) ? v.groups : [], place: " · в groups" },
    ];
    for (const pool of pools) {
      for (const card of pool.items) {
        if (card?.type !== kind || !card.id) continue;
        const value = own ? String(card.id) : `${shortRef(vf)}.${card.id}`;
        if (seen.has(value)) continue;
        seen.add(value);
        out.push({
          value,
          alias: String(card.id),
          label: cardTitle(card),
          hint: cardSubtitle(card)
            ? `${card.id} · ${cardSubtitle(card)}`
            : String(card.id),
          group: own ? "Текущая сущность" : `Родитель · ${ownerName}`,
          badge: `${kind}${pool.place}`,
        });
      }
    }
  }
  return out;
}

export function attributeOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  entityRef: string,
  filter?: (a: { id: string; dataType: string; system: boolean }) => boolean,
): RefOption[] {
  if (!entityRef) return [];
  const fqid = fqidOf(schema, entityRef);
  const own = new Set(
    entityInfo(schema, modelIndex, fqid).attributes.map((a) => a.id),
  );
  const out: RefOption[] = [];
  for (const a of entityAttributes(schema, modelIndex, fqid)) {
    const item = { id: a.id, dataType: a.dataType, system: false };
    if (filter && !filter(item)) continue;
    out.push({
      value: a.id,
      label: a.name || a.id,
      hint: a.id,
      badge: a.dataType,
      group: own.has(a.id) ? "Собственные" : "Унаследованные",
    });
  }
  for (const id of [
    "label",
    "createdAt",
    "createdBy",
    "updatedAt",
    "updatedBy",
    "entityName",
    "organizationId",
  ]) {
    const item = {
      id,
      dataType: id.endsWith("At") ? "Timestamp" : "String",
      system: true,
    };
    if (filter && !filter(item)) continue;
    out.push({
      value: id,
      label: id,
      hint: "системный",
      badge: "системный",
      group: "Системные",
    });
  }
  return out;
}

export function linkageOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  entityRef?: string,
): RefOption[] {
  const chain = entityRef
    ? entityChain(schema, modelIndex, fqidOf(schema, entityRef))
    : null;
  const out: RefOption[] = [];
  const seen = new Set<string>();
  for (const l of schema.linkages) {
    const s1 = fqidOf(schema, l.side1);
    const s2 = fqidOf(schema, l.side2);
    if (chain && !chain.includes(s1) && !chain.includes(s2)) continue;
    seen.add(`${schema.metadata.id.toLowerCase()}/${l.id.toLowerCase()}`);
    out.push({
      value: l.id,
      label: l.name || l.id,
      hint: l.id,
      group: "Текущий домен",
      badge: `${l.type.replace("_", "–")}${l.undirected ? " ⇄" : ""}`,
    });
  }
  for (const l of modelIndex.entityLinkages ?? []) {
    const key = `${l.domainId}/${l.id}`.toLowerCase();
    if (seen.has(key)) continue;
    if (
      chain &&
      !chain.includes(l.side1Fqid?.toLowerCase()) &&
      !chain.includes(l.side2Fqid?.toLowerCase())
    )
      continue;
    seen.add(key);
    out.push({
      value: `${l.domainId}/${l.id}`,
      label: l.id,
      hint: l.id,
      group: l.domainId,
      badge: String(l.type ?? "").replace("_", "–"),
    });
  }
  return out;
}

export function joinOptions(
  schema: DomainSchema,
  entityRef: string,
): RefOption[] {
  if (!entityRef) return [];
  const target = fqidOf(schema, entityRef);
  const out: RefOption[] = [];
  for (const t of schema.transitiveLinkages) {
    if (fqidOf(schema, t.entity) !== target) continue;
    const walk = (joins: any[], depth: number) => {
      for (const j of joins ?? []) {
        if (!j?.id) continue;
        out.push({
          value: j.id,
          label: j.id,
          hint: j.linkage,
          group: `Уровень ${depth}`,
          badge: `↳ ${depth}`,
        });
        walk(j.joins ?? [], depth + 1);
      }
    };
    walk(t.joins ?? [], 1);
  }
  return out;
}

export function widgetOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  entityRef: string,
  kinds: string[],
): RefOption[] {
  if (!entityRef) return [];
  const chain = entityChain(schema, modelIndex, fqidOf(schema, entityRef));
  const out: RefOption[] = [];
  const seen = new Set<string>();
  for (const v of schema.views as any[]) {
    if (v.type !== "entity") continue;
    const vf = fqidOf(schema, v.entity ?? "");
    if (!chain.includes(vf)) continue;
    for (const w of v.widgets ?? []) {
      if (!kinds.includes(w?.type) || !w.id) continue;
      const value =
        vf === fqidOf(schema, entityRef) ? w.id : `${shortRef(vf)}.${w.id}`;
      if (seen.has(value)) continue;
      seen.add(value);
      out.push({
        value,
        label: w.description || w.label || w.id,
        hint: w.id,
        group: entityInfo(schema, modelIndex, vf).name,
        badge: w.type,
      });
    }
  }
  return out;
}

export function workflowStatusOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  entityRef: string,
  attrId: string,
): RefOption[] {
  if (!entityRef || !attrId) return [];
  const attr = entityAttributes(
    schema,
    modelIndex,
    fqidOf(schema, entityRef),
  ).find((a) => a.id === attrId);
  if (!attr) return [];
  const dt = schema.dataTypes.find(
    (d) => d.id.toLowerCase() === String(attr.dataType).toLowerCase(),
  );
  if (!dt || dt.kind !== "Workflow") return [];
  const out: RefOption[] = (dt.statuses ?? []).map((s) => ({
    value: s.id,
    label: s.name || s.id,
    hint: s.id,
    group: dt.name || dt.id,
    badge: s.id === dt.initial ? "начальный" : s.hidden ? "скрыт" : undefined,
  }));
  out.push({
    value: "*",
    label: "Любой статус",
    hint: "*",
    group: "Служебные",
    badge: "any",
  });
  return out;
}

/** Требуется ли явная сторона связи для open_list. */
export function sideRequirement(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  linkageRef: string,
): "required" | "forbidden" | "none" {
  if (!linkageRef) return "none";
  const l = resolveLinkage(schema, modelIndex, linkageRef);
  if (!l) return "none";
  if (l.external) return "required";
  const symmetric = l.side1Fqid === l.side2Fqid && !l.undirected;
  return symmetric ? "required" : "forbidden";
}

// ============ Валидация ============
export interface ActionIssue {
  severity: "error" | "warning";
  message: string;
  hint?: string;
  field?: string;
}

const ID_RE = /^[A-Za-z0-9@_.:#$]{1,63}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED = new Set([
  "aux",
  "com1",
  "com2",
  "com3",
  "com4",
  "com5",
  "com6",
  "com7",
  "com8",
  "com9",
  "lpt1",
  "lpt2",
  "lpt3",
  "lpt4",
  "lpt5",
  "lpt6",
  "lpt7",
  "lpt8",
  "lpt9",
  "con",
  "nul",
  "prn",
]);

export function validateActionId(id: string): string | null {
  if (!id) return "Идентификатор обязателен";
  if (id.length > 63) return "Не более 63 символов";
  if (!ID_RE.test(id)) return "Латиница, цифры и _ : # @ $ .";
  if (RESERVED.has(id.toLowerCase())) return "Зарезервированное имя устройства";
  return null;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export function validateAction(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  raw: Record<string, unknown>,
): ActionIssue[] {
  const out: ActionIssue[] = [];
  const add = (
    severity: ActionIssue["severity"],
    message: string,
    field?: string,
    hint?: string,
  ) => out.push({ severity, message, field, hint });

  const id = str(raw.id);
  const idErr = validateActionId(id);
  if (idErr) add("error", `ID: ${idErr}`, "id");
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
  if (schema.actions.filter((a) => a.id === id).length > 1) {
    add("error", "Дубликат ID действия", "id");
  }

  const rawType = str(raw.type);
  if (!rawType) {
    add("error", "Не указан тип действия", "type");
    return out;
  }
  if (isLegacyType(rawType)) {
    add(
      "error",
      `Устаревшее имя типа «${rawType}»`,
      "type",
      `Актуальное имя — «${normalizeActionType(rawType)}». Нажмите «Исправить типы» в панели списка.`,
    );
    return out;
  }
  if (!isKnownType(rawType)) {
    add("error", `Неизвестный тип действия «${rawType}»`, "type");
    return out;
  }
  const type = normalizeActionType(rawType);
  const meta = typeMeta(type);
  const entity = str(raw.entity);

  if (meta.needsEntity && !entity) {
    add("error", "Не указана сущность", "entity");
  } else if (entity) {
    const info = entityInfo(schema, modelIndex, fqidOf(schema, entity));
    if (!info.exists) add("error", `Сущность «${entity}» не найдена`, "entity");
  }

  const needCard = (field: string, kind: "panel" | "modal" | "page", refOverride?: string) => {
    const rawRef = refOverride ?? str(raw[field]);
    if (!rawRef) {
      add("error", `Не выбрано представление (${kind})`, field);
      return;
    }
    const domain = schema.metadata.id.toLowerCase();
    if (rawRef.includes("/") && !rawRef.toLowerCase().startsWith(`${domain}/`))
      return;
    const v = rawRef.includes("/")
      ? rawRef.slice(rawRef.indexOf("/") + 1)
      : rawRef;
    const opts = cardOptions(schema, modelIndex, entity, kind);
    if (!opts.some((o) => o.value === v || o.alias === v)) {
      add(
        "error",
        `Карточка «${v}» типа ${kind} не найдена у сущности и её родителей`,
        field,
        "Карточка должна быть объявлена с этим типом в views[] или groups[] представления сущности (type: entity).",
      );
    }
  };

  const needView = (kinds: string[], mergedOnly = false) => {
    const v = str(raw.view);
    if (!v) {
      add("error", "Не выбрано представление", "view");
      return;
    }
    const local = v.includes("/") ? v.split("/").slice(1).join("/") : v;
    const found = (schema.views as any[]).find((x) => x.id === local);
    if (!found) {
      if (!v.includes("/"))
        add("error", `Представление «${v}» не найдено`, "view");
      return;
    }
    if (!kinds.includes(found.type)) {
      add(
        "error",
        `Представление «${v}» имеет тип ${found.type}, ожидался ${kinds.join(" / ")}`,
        "view",
      );
    }
    if (mergedOnly && found.type === "tree" && found.variant !== "merged") {
      add("error", "Для open_tree допустим только вариант merged", "view");
    }
  };

  switch (type) {
    case "open_panel":
      needCard("panel", "panel");
      break;
    case "open_modal":
      needCard("modal", "modal");
      if (!["create", "edit"].includes(str(raw.operation))) {
        add("error", "Операция должна быть create или edit", "operation");
      }
      break;
    case "open_page":
      // Платформенное поле — view (pageView — legacy-алиас конструктора).
      needCard("view", "page", str(raw.view) || str(raw.pageView));
      if (
        raw.operation &&
        !["create", "edit", "view"].includes(str(raw.operation))
      ) {
        add("error", "Операция должна быть create, edit или view", "operation");
      }
      break;
    case "open_list": {
      needView(["list"]);
      const ctx = (["attribute", "linkage", "join"] as const).filter(
        (k) => !!str(raw[k]),
      );
      if (ctx.length > 1) {
        add(
          "error",
          "Можно указать только один контекст: attribute, linkage или join",
          ctx[1],
        );
      }
      if (ctx[0] === "attribute") {
        const opts = attributeOptions(
          schema,
          modelIndex,
          entity,
          (a) => a.dataType === "Reference",
        );
        const listSource = (schema.views as any[]).find(
          (x) => x.id === str(raw.view),
        );
        const srcEntity = str(listSource?.source?.entity) || entity;
        const realOpts = attributeOptions(
          schema,
          modelIndex,
          srcEntity,
          (a) => a.dataType === "Reference",
        );
        if (
          !realOpts.some((o) => o.value === str(raw.attribute)) &&
          !opts.length
        ) {
          add(
            "error",
            "Атрибут-ссылка не найден или не имеет тип Reference",
            "attribute",
          );
        }
      }
      if (ctx[0] === "linkage") {
        const req = sideRequirement(schema, modelIndex, str(raw.linkage));
        const hasSide = raw.side === 1 || raw.side === 2;
        if (req === "required" && !hasSide) {
          add(
            "error",
            "Для симметричной направленной или внешней связи нужна сторона",
            "side",
          );
        }
        if (req === "forbidden" && hasSide) {
          add(
            "error",
            "Сторона допускается только для симметричной направленной связи",
            "side",
          );
        }
      }
      if (ctx[0] === "join") {
        const listSource = (schema.views as any[]).find(
          (x) => x.id === str(raw.view),
        );
        const srcEntity = str(listSource?.source?.entity);
        const opts = joinOptions(schema, srcEntity || entity);
        if (opts.length && !opts.some((o) => o.value === str(raw.join))) {
          add(
            "error",
            `Звено «${str(raw.join)}» не найдено для сущности списка`,
            "join",
          );
        }
        if (raw.widgetId) {
          const wOpts = widgetOptions(schema, modelIndex, entity, [
            "linked_objects_groups",
          ]);
          if (
            wOpts.length &&
            !wOpts.some((o) => o.value === str(raw.widgetId))
          ) {
            add(
              "error",
              "widgetId должен ссылаться на виджет группировки связанных объектов",
              "widgetId",
            );
          }
        }
      }
      if (raw.widgetId && ctx[0] !== "join") {
        add(
          "warning",
          "widgetId используется только вместе с контекстом join",
          "widgetId",
        );
      }
      break;
    }
    case "open_tree":
      needView(["tree"], true);
      break;
    case "open_view":
      needView(["list", "tree"]);
      break;
    case "open_graph_view": {
      const gp = raw.graphParams as Record<string, unknown> | undefined;
      if (
        gp?.defaultViewMode &&
        !GRAPH_VIEW_MODES.some((m) => m.value === gp.defaultViewMode)
      ) {
        add("error", "Недопустимый вид визуализации", "graphParams");
      }
      if (
        gp?.defaultGroupMode &&
        !GRAPH_GROUP_MODES.some((m) => m.value === gp.defaultGroupMode)
      ) {
        add("error", "Недопустимый вид группировки", "graphParams");
      }
      const ob = raw.openBoardsFromGraph as Record<string, unknown> | undefined;
      if (ob?.openBoards === true && !str(ob.name).trim()) {
        add(
          "error",
          "Для перехода в Доски нужно название кнопки",
          "openBoardsFromGraph",
        );
      }
      break;
    }
    case "open_external_widget_modal": {
      const params = raw.params as Record<string, unknown> | undefined;
      if (!str(params?.widget).trim()) {
        add(
          "error",
          "Не указан идентификатор внешнего виджета (params.widget)",
          "params",
        );
      }
      break;
    }
    case "workflow": {
      const attrId = str(raw.attribute);
      if (!attrId) {
        add("error", "Не выбран атрибут рабочего процесса", "attribute");
        break;
      }
      const attrs = entityAttributes(
        schema,
        modelIndex,
        fqidOf(schema, entity),
      );
      const attr = attrs.find((a) => a.id === attrId);
      if (!attr) {
        add("error", `Атрибут «${attrId}» не найден`, "attribute");
        break;
      }
      const dt = schema.dataTypes.find(
        (d) => d.id.toLowerCase() === String(attr.dataType).toLowerCase(),
      );
      if (!dt || dt.kind !== "Workflow") {
        add("error", "Атрибут должен иметь тип Рабочий процесс", "attribute");
        break;
      }
      const to = str((raw.transition as any)?.to);
      if (!to) {
        add("error", "Не указан целевой статус", "transition");
        break;
      }
      if (to !== "*" && !(dt.statuses ?? []).some((s) => s.id === to)) {
        add(
          "error",
          `Статус «${to}» отсутствует в рабочем процессе ${dt.id}`,
          "transition",
        );
      }
      break;
    }
    case "set_attribute_value": {
      const values = arr(raw.values);
      if (!values.length) {
        add("error", "Не задано ни одного значения", "values");
        break;
      }
      const attrs = entityAttributes(
        schema,
        modelIndex,
        fqidOf(schema, entity),
      );
      const seen = new Set<string>();
      values.forEach((v, i) => {
        const a = str(v?.attribute);
        if (!a) {
          add("error", `Значение #${i + 1}: не выбран атрибут`, "values");
          return;
        }
        if (seen.has(a)) add("error", `Атрибут «${a}» указан дважды`, "values");
        seen.add(a);
        const attr = attrs.find((x) => x.id === a);
        if (!attr) {
          add("error", `Атрибут «${a}» не найден у сущности`, "values");
          return;
        }
        if (attr.dataType !== "Bool") {
          add("error", `Атрибут «${a}» должен иметь тип Булево`, "values");
        }
        if (v?.value !== undefined && typeof v.value !== "boolean") {
          add("error", `Значение для «${a}» должно быть логическим`, "values");
        }
      });
      break;
    }
    case "bulk": {
      const op = str(raw.operation);
      if (!BULK_OPERATIONS.some((o) => o.value === op)) {
        add("error", "Не указана корректная массовая операция", "operation");
        break;
      }
      if (op === "edit") {
        const attrs = raw.attributes as Record<string, unknown> | undefined;
        const links = raw.linkages as Record<string, unknown> | undefined;
        if (!attrs && !links) {
          add(
            "error",
            "Для edit нужно задать attributes или linkages",
            "attributes",
          );
        }
        const wOpts = widgetOptions(schema, modelIndex, entity, ["linkage"]);
        for (const u of arr(links?.use)) {
          const w = str(u?.widget);
          if (!w) {
            add("error", "Не выбран виджет связи", "linkages");
            continue;
          }
          if (wOpts.length && !wOpts.some((o) => o.value === w)) {
            add(
              "error",
              `Виджет «${w}» не найден среди виджетов связей сущности`,
              "linkages",
            );
            continue;
          }
          const widget = findWidgetByRef(schema, entity, w);
          const l = widget?.linkage
            ? resolveLinkage(schema, modelIndex, str(widget.linkage))
            : null;
          if (l && !l.external) {
            if (l.type === "1_1") {
              add(
                "error",
                `Связь ${l.id}: тип 1–1 не поддерживается в массовом редактировании`,
                "linkages",
              );
            } else if (
              l.type === "1_n" &&
              l.side1Fqid === fqidOf(schema, entity)
            ) {
              add(
                "error",
                `Связь ${l.id}: сторона 1 связи 1–N не поддерживается в массовом редактировании`,
                "linkages",
              );
            }
          }
        }
        const aOpts = attributeOptions(
          schema,
          modelIndex,
          entity,
          (a) => !a.system && a.dataType !== "RQL",
        );
        for (const u of arr(attrs?.use)) {
          const a = str(u?.attribute);
          if (!a) {
            add("error", "Не выбран атрибут", "attributes");
            continue;
          }
          if (aOpts.length && !aOpts.some((o) => o.value === a)) {
            add(
              "error",
              `Атрибут «${a}» недоступен для массового редактирования`,
              "attributes",
            );
          }
        }
      }
      if (op === "edit_attribute") {
        const a = str(raw.attribute);
        if (!a) {
          add(
            "error",
            "Не выбран атрибут для массового изменения",
            "attribute",
          );
          break;
        }
        const attr = entityAttributes(
          schema,
          modelIndex,
          fqidOf(schema, entity),
        ).find((x) => x.id === a);
        if (!attr) {
          add("error", `Атрибут «${a}» не найден`, "attribute");
          break;
        }
        const dt = schema.dataTypes.find(
          (d) => d.id.toLowerCase() === String(attr.dataType).toLowerCase(),
        );
        if (attr.dataType !== "Bool" && dt?.kind !== "Workflow") {
          add(
            "warning",
            "Для массового изменения подходит атрибут типа Булево или Рабочий процесс",
            "attribute",
          );
        }
      }
      break;
    }
    case "tree_bulk": {
      const op = str(raw.operation);
      if (!TREE_BULK_OPERATIONS.some((o) => o.value === op)) {
        add("error", "Операция должна быть edit или remove", "operation");
      }
      const settings = arr(raw.bulkSettings);
      if (!settings.length) {
        add("error", "Не задана ни одна сущность дерева", "bulkSettings");
        break;
      }
      const seen = new Set<string>();
      settings.forEach((s, i) => {
        const e = str(s?.entity);
        if (!e) {
          add(
            "error",
            `Настройка #${i + 1}: не выбрана сущность`,
            "bulkSettings",
          );
          return;
        }
        const f = fqidOf(schema, e);
        if (seen.has(f))
          add("error", `Сущность «${e}» указана дважды`, "bulkSettings");
        seen.add(f);
        if (!entityInfo(schema, modelIndex, f).exists) {
          add("error", `Сущность «${e}» не найдена`, "bulkSettings");
        }
        if (op === "edit" && !s?.attributes && !s?.linkages) {
          add(
            "error",
            `Настройка «${e}»: для edit нужно задать attributes или linkages`,
            "bulkSettings",
          );
        }
      });
      break;
    }
    case "automation": {
      const aid = str((raw.automation as any)?.id);
      if (aid && !UUID_RE.test(aid)) {
        add("error", "ID автоматизации должен быть UUID", "automation");
      }
      if (!aid)
        add(
          "warning",
          "ID не задан — пользователь выберет автоматизацию при вызове",
          "automation",
        );
      break;
    }
    case "scenario": {
      if (!str(raw.scenario).trim())
        add("error", "Не указан сценарий или скрипт", "scenario");
      break;
    }
    default:
      break;
  }
  return out;
}

export function findWidgetByRef(
  schema: DomainSchema,
  entityRef: string,
  ref: string,
): any | null {
  const entityIds = (schema.entities as any[])
    .map((e) => String(e?.id ?? ""))
    .filter(Boolean);
  const entityViews = (schema.views as any[]).filter(
    (v) => v.type === "entity",
  );
  return resolveWidgetRefUnified(ref, {
    currentDomain: domainIdOfSchema(schema),
    entityIds: [...entityIds, String(entityRef ?? "")].filter(Boolean),
    findByEntity: (entityId, widgetId) => {
      for (const v of entityViews) {
        const owner = String(v.entity ?? "");
        const ownerLocal = owner.includes("/")
          ? owner.slice(owner.indexOf("/") + 1)
          : owner;
        if (ownerLocal.toLowerCase() !== entityId.toLowerCase()) continue;
        const w = (v.widgets ?? []).find(
          (x: any) =>
            String(x?.id ?? "").toLowerCase() === widgetId.toLowerCase(),
        );
        if (w) return w;
      }
      return null;
    },
    fallbackSearch: (widgetId) => {
      for (const v of entityViews) {
        const w = (v.widgets ?? []).find(
          (x: any) =>
            String(x?.id ?? "").toLowerCase() === widgetId.toLowerCase(),
        );
        if (w) return w;
      }
      return null;
    },
  }).node;
}

// ============ Публикация ============
/**
 * ModelIndex хранит действия в нескольких формах: массив `actions`,
 * карта `actionsById` (ключ — ID или FQID) и снимки схем по доменам.
 * Читаем все, иначе опубликованные действия выглядят как новые.
 */
function publishedActionRecords(
  modelIndex: ModelIndexLike,
): Array<{ id: string; domainId?: string; raw?: unknown }> {
  const out: Array<{ id: string; domainId?: string; raw?: unknown }> = [];
  const push = (id: unknown, domainId: unknown, raw?: unknown) => {
    const s = String(id ?? "").trim();
    if (!s) return;
    out.push({
      id: s,
      domainId: domainId ? String(domainId) : undefined,
      raw,
    });
  };

  const list = (modelIndex as any).actions;
  if (Array.isArray(list)) {
    for (const a of list) push(a?.id, a?.domainId, a);
  }

  for (const [key, value] of Object.entries(modelIndex.actionsById ?? {})) {
    const slash = key.indexOf("/");
    if (slash >= 0) push(key.slice(slash + 1), key.slice(0, slash), value);
    else push(key, (value as any)?.domainId, value);
  }

  for (const [domain, snap] of Object.entries(
    modelIndex.schemasByDomain ?? {},
  )) {
    const items = (snap as any)?.sections?.actions?.items;
    if (Array.isArray(items)) for (const a of items) push(a?.id, domain, a);
  }
  return out;
}

/** Есть ли в индексе вообще сведения о действиях — иначе бейджи публикации бессмысленны. */
export function actionIndexAvailable(modelIndex: ModelIndexLike): boolean {
  return publishedActionRecords(modelIndex).length > 0;
}

export function findPublishedAction(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
): Record<string, unknown> | null {
  const target = id.trim().toLowerCase();
  if (!target) return null;
  const domain = schema.metadata.id.toLowerCase();
  const hit = publishedActionRecords(modelIndex).find(
    (r) =>
      r.id.toLowerCase() === target &&
      (!r.domainId || r.domainId.toLowerCase() === domain),
  );
  return hit ? ((hit.raw as Record<string, unknown>) ?? { id: hit.id }) : null;
}

export const actionFqid = (schema: DomainSchema, id: string) =>
  `${schema.metadata.id.toLowerCase()}/${id.toLowerCase()}`;

// ============ Использования ============
export interface ActionUsage {
  group: string;
  title: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
}

export function findActionUsages(
  schema: DomainSchema,
  actionId: string,
  doc?: YamlDocument,
): ActionUsage[] {
  if (!actionId) return [];
  const fqid = actionFqid(schema, actionId);
  const hit = (v: unknown) => {
    const s = String(v ?? "").trim();
    return !!s && (s === actionId || s.toLowerCase() === fqid);
  };
  const out: ActionUsage[] = [];
  const seen = new Set<string>();
  const add = (u: ActionUsage) => {
    const k = `${u.group}|${u.title}|${u.hint}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(u);
  };

  const source = (section: string): any[] => {
    if (doc) {
      const v = doc.get([section]);
      if (Array.isArray(v)) return v;
    }
    const v = (schema as any)[section];
    return Array.isArray(v) ? v : [];
  };

  const describe = (owner: any, path: Array<string | number>): string => {
    let cur = owner;
    let lastId = "";
    const parts: string[] = [];
    for (const seg of path) {
      if (typeof seg === "number") {
        parts.push(`[${seg}]`);
        cur = cur?.[seg];
      } else {
        parts.push(parts.length ? `.${seg}` : seg);
        cur = cur?.[seg];
      }
      if (cur && typeof cur === "object" && typeof cur.id === "string")
        lastId = cur.id;
    }
    const p = parts.join("").replace(/\.\[/g, "[");
    return lastId ? `${lastId} · ${p}` : p;
  };

  const KEYS = new Set(["action", "openView"]);
  const walk = (
    node: unknown,
    path: Array<string | number>,
    ctx: { group: string; title: string; key?: string; tab?: string; raw: any },
  ) => {
    if (node == null || path.length > 16) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i], ctx));
      return;
    }
    if (typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (KEYS.has(k) && typeof v === "string" && hit(v)) {
        add({
          group: ctx.group,
          title: ctx.title,
          hint: describe(ctx.raw, [...path, k]),
          selectKey: ctx.key,
          tab: ctx.tab,
        });
      }
      walk(v, [...path, k], ctx);
    }
  };

  const SECTIONS = [
    { key: "views", group: "Представления", prefix: "view", tab: "views" },
    { key: "mixins", group: "Примеси", prefix: "mixin", tab: "mixins" },
    {
      key: "widgets",
      group: "Доменные виджеты",
      prefix: "widget",
      tab: "views",
    },
    {
      key: "accessRules",
      group: "Правила доступа",
      prefix: "accessRule",
      tab: "accessRules",
    },
  ];
  for (const s of SECTIONS) {
    source(s.key).forEach((raw, i) => {
      const id = String(raw?.id ?? `#${i + 1}`);
      walk(raw, [], {
        group: s.group,
        title: String(raw?.label ?? raw?.name ?? id),
        key:
          raw?.id && s.prefix !== "accessRule"
            ? `${s.prefix}:${id}`
            : undefined,
        tab: s.tab,
        raw,
      });
    });
  }

  // Косвенные ссылки через виджеты действий в панелях.
  const widgetIds = new Set<string>();
  source("views").forEach((v) => {
    if (v?.type !== "entity") return;
    for (const w of v.widgets ?? []) {
      if (w?.type !== "action") continue;
      const refs = w.action
        ? [w.action]
        : arr(w.actions).map((a: any) => a?.action);
      if (refs.some(hit)) {
        widgetIds.add(String(w.id));
        widgetIds.add(`${v.entity}.${w.id}`);
      }
    }
  });
  if (widgetIds.size) {
    source("views").forEach((v) => {
      const label = String(v?.label ?? v?.id ?? "—");
      for (const p of arr(v?.actionPanel)) {
        const v2 = typeof p === "string" ? p : p?.widget;
        const id = typeof v2 === "string" ? v2 : v2?.id;
        if (id && widgetIds.has(id)) {
          add({
            group: "Панели действий",
            title: label,
            hint: `actionPanel · ${id}`,
            selectKey: `view:${v.id}`,
            tab: "views",
          });
        }
      }
      for (const card of arr(v?.views)) {
        for (const p of arr(card?.actionPanel)) {
          const id = typeof p?.widget === "string" ? p.widget : p?.widget?.id;
          if (id && widgetIds.has(id)) {
            add({
              group: "Панели действий",
              title: `${label} · ${card.id}`,
              hint: `actionPanel · ${id}`,
              selectKey: `view:${v.id}`,
              tab: "views",
            });
          }
        }
      }
    });
  }
  return out;
}

export function groupUsages(
  usages: ActionUsage[],
): Array<[string, ActionUsage[]]> {
  const map = new Map<string, ActionUsage[]>();
  for (const u of usages) {
    const a = map.get(u.group);
    if (a) a.push(u);
    else map.set(u.group, [u]);
  }
  return [...map.entries()];
}

// ============ YAML / JSON ============
function serializeNode(doc: YamlDocument, path: YamlPath): string {
  const node = doc.getNode(path) as
    | { clone?: () => unknown }
    | null
    | undefined;
  if (!node) return "";
  try {
    const clone = typeof node.clone === "function" ? node.clone() : node;
    return new Document(clone as never)
      .toString({ lineWidth: 0, indent: 2 })
      .replace(/\s+$/, "");
  } catch {
    try {
      return new Document(doc.get(path) as never)
        .toString({ lineWidth: 0, indent: 2 })
        .replace(/\s+$/, "");
    } catch {
      return "";
    }
  }
}

function actionIndex(doc: YamlDocument, id: string): number {
  const a = doc.get(["actions"]);
  return Array.isArray(a) ? a.findIndex((x: any) => x?.id === id) : -1;
}

export function exportActionAsYaml(doc: YamlDocument, id: string): string {
  const i = actionIndex(doc, id);
  return i < 0 ? "" : serializeNode(doc, ["actions", i]);
}

export function exportActionAsJson(doc: YamlDocument, id: string): string {
  const i = actionIndex(doc, id);
  return i < 0 ? "" : JSON.stringify(doc.get(["actions", i]), null, 2);
}

export interface AuxActionRef {
  group: string;
  title: string;
  hint: string;
  selectKey?: string;
  tab?: string;
}

/**
 * Ссылки на действие, которые НЕ являются местами вызова в интерфейсе:
 * правила доступа, примеси и исключения при наследовании.
 */
export function findAuxiliaryActionRefs(
  schema: DomainSchema,
  actionId: string,
  doc?: YamlDocument,
): AuxActionRef[] {
  if (!actionId) return [];
  const fqid = actionFqid(schema, actionId);
  const hit = (v: unknown) => {
    const s = String(v ?? "").trim();
    return !!s && (s === actionId || s.toLowerCase() === fqid);
  };
  const read = (section: string): any[] => {
    if (doc) {
      const v = doc.get([section]);
      if (Array.isArray(v)) return v;
    }
    const v = (schema as any)[section];
    return Array.isArray(v) ? v : [];
  };

  const out: AuxActionRef[] = [];
  const seen = new Set<string>();
  const add = (r: AuxActionRef) => {
    const k = `${r.group}|${r.title}|${r.hint}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(r);
  };
  const pathLabel = (p: Array<string | number>) =>
    p
      .map((s) => (typeof s === "number" ? `[${s}]` : `.${s}`))
      .join("")
      .replace(/^\./, "")
      .replace(/\.\[/g, "[");

  read("accessRules").forEach((r, i) => {
    if (str(r?.target) === "action" && hit(r?.action)) {
      add({
        group: "Правила доступа",
        title: `Запуск действия · правило #${i + 1}`,
        hint: `правил запуска: ${arr(r?.launch).length}`,
        tab: "accessRules",
      });
    } else if (str(r?.target) === "any_action") {
      add({
        group: "Правила доступа",
        title: `Все действия · правило #${i + 1}`,
        hint: "применяется ко всем действиям домена",
        tab: "accessRules",
      });
    }
  });

  const walkActions = (
    node: unknown,
    path: Array<string | number>,
    cb: (p: Array<string | number>) => void,
    depth = 0,
  ): void => {
    if (node == null || depth > 16) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walkActions(v, [...path, i], cb, depth + 1));
      return;
    }
    if (typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === "action" && typeof v === "string" && hit(v)) cb([...path, k]);
      walkActions(v, [...path, k], cb, depth + 1);
    }
  };

  read("mixins").forEach((m, i) => {
    const title = str(m?.name) || str(m?.id) || `#${i + 1}`;
    walkActions(m, [], (p) =>
      add({
        group: "Примеси",
        title,
        hint: pathLabel(p),
        selectKey: m?.id ? `mixin:${m.id}` : undefined,
        tab: "mixins",
      }),
    );
  });

  read("views").forEach((v, i) => {
    const title = str(v?.label) || str(v?.id) || `#${i + 1}`;
    const walkExcept = (
      node: unknown,
      path: Array<string | number>,
      inExcept = false,
      depth = 0,
    ): void => {
      if (node == null || depth > 16) return;
      if (Array.isArray(node)) {
        node.forEach((x, j) =>
          walkExcept(x, [...path, j], inExcept, depth + 1),
        );
        return;
      }
      if (typeof node !== "object") return;
      for (const [k, val] of Object.entries(node as Record<string, unknown>)) {
        const nextIn = inExcept || k === "except";
        if (nextIn && k === "action" && typeof val === "string" && hit(val)) {
          add({
            group: "Наследование",
            title,
            hint: `исключено из наследования · ${pathLabel([...path, k])}`,
            selectKey: v?.id ? `view:${v.id}` : undefined,
            tab: "views",
          });
        }
        walkExcept(val, [...path, k], nextIn, depth + 1);
      }
    };
    walkExcept(v, []);
  });

  return out;
}
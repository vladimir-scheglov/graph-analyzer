import type { YamlDocument } from "../../yaml/document";
import type { AttributeDataType, Constraint } from "../../types";
import { addType } from "../dataTypes/dt-handlers";
import { findEntityIndex } from "./entity-handlers";
import { uniqueId } from "./entity-utils";

export interface TemplateAttribute {
  id: string;
  name: string;
  dataType: AttributeDataType;
  description?: string;
  required?: boolean;
  readonly?: boolean;
  constraints?: Constraint[];
  item?: {
    dataType: AttributeDataType;
    entity?: string;
    constraints?: Constraint[];
  };
  comments?: boolean;
  template?: string;
  incrementTemplate?: string;
  defaultPrefix?: string;
}

export interface TemplateDataType {
  id: string;
  kind: "Enum" | "Workflow" | "Table";
  name: string;
  extra: Record<string, unknown>;
}

export interface AttributeTemplate {
  id: string;
  title: string;
  icon: string;
  hue: string;
  summary: string;
  tags: string[];
  dataTypes?: TemplateDataType[];
  attributes: TemplateAttribute[];
}

const MIME_DOCS = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

export const ATTRIBUTE_TEMPLATES: AttributeTemplate[] = [
  {
    id: "address",
    title: "Адрес",
    icon: "◈",
    hue: "--ent-blue",
    summary:
      "Почтовый адрес объекта: страна, регион, город, улица, дом, индекс и полная строка.",
    tags: ["локация", "7 полей"],
    attributes: [
      {
        id: "country",
        name: "Страна",
        dataType: "String",
        constraints: [{ kind: "length", max: 120 }],
      },
      {
        id: "region",
        name: "Регион",
        dataType: "String",
        constraints: [{ kind: "length", max: 120 }],
      },
      {
        id: "city",
        name: "Город",
        dataType: "String",
        constraints: [{ kind: "length", max: 120 }],
      },
      {
        id: "street",
        name: "Улица",
        dataType: "String",
        constraints: [{ kind: "length", max: 200 }],
      },
      {
        id: "building",
        name: "Дом / корпус",
        dataType: "String",
        constraints: [{ kind: "length", max: 40 }],
      },
      {
        id: "postalCode",
        name: "Почтовый индекс",
        dataType: "String",
        constraints: [
          {
            kind: "regexp",
            regexp: "^\\d{5,6}$",
            message: "Индекс: 5 или 6 цифр",
          },
        ],
      },
      {
        id: "addressLine",
        name: "Полный адрес",
        dataType: "Text",
        description: "Адрес одной строкой для отображения и экспорта",
      },
    ],
  },
  {
    id: "contacts",
    title: "Контакты",
    icon: "✉",
    hue: "--ent-cyan",
    summary:
      "Email и телефон с валидацией, сайт, контактное лицо и список мессенджеров.",
    tags: ["связь", "5 полей"],
    attributes: [
      {
        id: "contactEmail",
        name: "Email",
        dataType: "String",
        constraints: [
          {
            kind: "regexp",
            regexp: "^[^@\\s]+@[^@\\s]+\\.[A-Za-z]{2,}$",
            message: "Некорректный email",
          },
        ],
      },
      {
        id: "contactPhone",
        name: "Телефон",
        dataType: "String",
        constraints: [
          {
            kind: "regexp",
            regexp: "^\\+?[0-9 ()\\-]{6,20}$",
            message: "Телефон: цифры, пробелы, скобки и дефисы",
          },
        ],
      },
      { id: "contactSite", name: "Сайт", dataType: "URL" },
      {
        id: "contactPerson",
        name: "Контактное лицо",
        dataType: "String",
        constraints: [{ kind: "length", max: 160 }],
      },
      {
        id: "contactMessengers",
        name: "Мессенджеры",
        dataType: "Array",
        constraints: [{ kind: "length", max: 5 }],
        item: {
          dataType: "String",
          constraints: [{ kind: "length", max: 64 }],
        },
      },
    ],
  },
  {
    id: "attachments",
    title: "Вложения",
    icon: "📎",
    hue: "--ent-amber",
    summary:
      "Набор документов с ограничением по MIME и размеру, основной файл и комментарий.",
    tags: ["файлы", "3 поля"],
    attributes: [
      {
        id: "documents",
        name: "Документы",
        dataType: "Array",
        description: "PDF, изображения и офисные документы до 4 МБ",
        constraints: [{ kind: "length", max: 20 }],
        item: {
          dataType: "Attachment",
          constraints: [
            {
              kind: "mime_types",
              mimeTypes: MIME_DOCS,
              message: "Допустимы PDF, PNG, JPEG, DOCX, XLSX",
            },
            {
              kind: "size",
              max: "4MB",
              message: "Размер файла не должен превышать 4 МБ",
            },
          ],
        },
      },
      {
        id: "primaryDocument",
        name: "Основной документ",
        dataType: "Attachment",
        constraints: [
          { kind: "mime_types", mimeTypes: ["application/pdf"] },
          { kind: "size", max: "4MB" },
        ],
      },
      {
        id: "attachmentComment",
        name: "Комментарий к вложениям",
        dataType: "Text",
        comments: true,
      },
    ],
  },
  {
    id: "network",
    title: "Сетевой профиль",
    icon: "⌁",
    hue: "--ent-teal",
    summary:
      "IP, подсеть, MAC, имя хоста, порт и список точек доступа — с проверкой форматов.",
    tags: ["инфраструктура", "6 полей"],
    attributes: [
      { id: "ipAddress", name: "IP-адрес", dataType: "IpAddress" },
      { id: "subnet", name: "Подсеть (CIDR)", dataType: "CIDR" },
      { id: "macAddress", name: "MAC-адрес", dataType: "MAC" },
      {
        id: "hostName",
        name: "Имя хоста",
        dataType: "String",
        constraints: [
          { kind: "length", max: 253 },
          {
            kind: "regexp",
            regexp: "^[A-Za-z0-9._-]+$",
            message: "Латиница, цифры, точка, дефис, подчёркивание",
          },
        ],
      },
      {
        id: "servicePort",
        name: "Порт",
        dataType: "Integer",
        constraints: [
          {
            kind: "range",
            min: 1,
            max: 65535,
            message: "Порт в диапазоне 1…65535",
          },
        ],
      },
      {
        id: "endpoints",
        name: "Точки доступа",
        dataType: "Array",
        constraints: [{ kind: "length", max: 10 }],
        item: { dataType: "URL" },
      },
    ],
  },
  {
    id: "classification",
    title: "Классификация",
    icon: "≡",
    hue: "--ent-magenta",
    summary:
      "Критичность (создаёт перечисление Severity), достоверность, теги и признак ложного срабатывания.",
    tags: ["аналитика", "4 поля", "+ Enum"],
    dataTypes: [
      {
        id: "Severity",
        kind: "Enum",
        name: "Критичность",
        extra: {
          values: [
            { id: "low", name: "Низкая" },
            { id: "medium", name: "Средняя" },
            { id: "high", name: "Высокая" },
            { id: "critical", name: "Критическая" },
          ],
          view: [
            { value: "low", color: "#22C55E" },
            { value: "medium", color: "#EAB308" },
            { value: "high", color: "#F97316" },
            { value: "critical", color: "#EF4444" },
          ],
        },
      },
    ],
    attributes: [
      {
        id: "severity",
        name: "Критичность",
        dataType: "Severity",
        required: true,
      },
      {
        id: "confidence",
        name: "Достоверность, %",
        dataType: "Integer",
        constraints: [{ kind: "range", min: 0, max: 100 }],
      },
      {
        id: "tags",
        name: "Теги",
        dataType: "Array",
        constraints: [{ kind: "length", max: 20 }],
        item: {
          dataType: "String",
          constraints: [{ kind: "length", max: 32 }],
        },
      },
      { id: "isFalsePositive", name: "Ложное срабатывание", dataType: "Bool" },
    ],
  },
  {
    id: "lifecycle",
    title: "Жизненный цикл",
    icon: "⇄",
    hue: "--ent-violet",
    summary:
      "Статусная модель (создаёт рабочий процесс Lifecycle), даты регистрации, закрытия, SLA и период активности.",
    tags: ["процесс", "5 полей", "+ Workflow"],
    dataTypes: [
      {
        id: "Lifecycle",
        kind: "Workflow",
        name: "Жизненный цикл",
        extra: {
          statuses: [
            { id: "new", name: "Новый" },
            { id: "inProgress", name: "В работе" },
            { id: "onHold", name: "Приостановлен" },
            { id: "done", name: "Завершён" },
            { id: "cancelled", name: "Отменён" },
          ],
          initial: "new",
          finals: ["done", "cancelled"],
          transitions: [
            { from: "new", to: "inProgress" },
            { from: "new", to: "cancelled" },
            { from: "inProgress", to: "onHold" },
            { from: "inProgress", to: "done" },
            { from: "inProgress", to: "cancelled" },
            { from: "onHold", to: "inProgress" },
            { from: "onHold", to: "cancelled" },
          ],
          view: [
            { status: "new", color: "#3B82F6" },
            { status: "inProgress", color: "#22C55E" },
            { status: "onHold", color: "#EAB308" },
            { status: "done", color: "#64748B" },
            { status: "cancelled", color: "#EF4444" },
          ],
        },
      },
    ],
    attributes: [
      {
        id: "lifecycleStatus",
        name: "Статус обработки",
        dataType: "Lifecycle",
      },
      { id: "registeredAt", name: "Дата регистрации", dataType: "Timestamp" },
      { id: "resolvedAt", name: "Дата закрытия", dataType: "Timestamp" },
      { id: "slaDeadline", name: "Срок по SLA", dataType: "Timestamp" },
      {
        id: "activityPeriod",
        name: "Период активности",
        dataType: "TimestampRange",
      },
    ],
  },
  {
    id: "identity",
    title: "Идентификация",
    icon: "★",
    hue: "--ent-green",
    summary:
      "Человекочитаемый ID по шаблону, неизменяемый внешний идентификатор и система-источник.",
    tags: ["идентификаторы", "4 поля"],
    attributes: [
      {
        id: "displayId",
        name: "Отображаемый ID",
        dataType: "Identifier",
        description: "Формат: ГГГГ-ММ-0001",
        template: "{@YYYY}-{@MM}-{@inc}",
        incrementTemplate: "0000",
      },
      {
        id: "externalId",
        name: "ID во внешней системе",
        dataType: "String",
        readonly: true,
        constraints: [{ kind: "length", max: 64 }, { kind: "unique" }],
      },
      {
        id: "sourceSystem",
        name: "Система-источник",
        dataType: "String",
        constraints: [{ kind: "length", max: 120 }],
      },
      {
        id: "sourceUpdatedAt",
        name: "Обновлено в источнике",
        dataType: "Timestamp",
      },
    ],
  },
  {
    id: "observation",
    title: "Наблюдения",
    icon: "◷",
    hue: "--ent-orange",
    summary:
      "Первое и последнее наблюдение, счётчик появлений и окно наблюдения.",
    tags: ["телеметрия", "4 поля"],
    attributes: [
      {
        id: "firstSeen",
        name: "Первое наблюдение",
        dataType: "Timestamp",
        readonly: true,
      },
      { id: "lastSeen", name: "Последнее наблюдение", dataType: "Timestamp" },
      {
        id: "seenCount",
        name: "Количество наблюдений",
        dataType: "Integer",
        constraints: [{ kind: "range", min: 0 }],
      },
      {
        id: "observationWindow",
        name: "Окно наблюдения",
        dataType: "TimestampRange",
      },
    ],
  },
];

// ============ Планирование и применение ============
export type PlanStatus = "new" | "renamed" | "exists";

export interface PlannedAttribute {
  key: string;
  templateId: string;
  templateTitle: string;
  spec: TemplateAttribute;
  baseId: string;
  id: string;
  status: PlanStatus;
}

export interface PlannedType {
  spec: TemplateDataType;
  status: "new" | "exists" | "conflict";
}

export interface TemplatePlan {
  attributes: PlannedAttribute[];
  types: PlannedType[];
}

const withPrefix = (prefix: string, id: string): string => {
  const p = prefix.trim().replace(/[^A-Za-z0-9_]/g, "");
  if (!p) return id;
  const head = p.charAt(0).toLowerCase() + p.slice(1);
  return head + id.charAt(0).toUpperCase() + id.slice(1);
};

export function planTemplates(
  templates: AttributeTemplate[],
  ctx: {
    ownIds: Set<string>;
    parentIds: Set<string>;
    typeIds: Map<string, string>;
    prefix: string;
  },
): TemplatePlan {
  const used = new Set<string>([...ctx.ownIds, ...ctx.parentIds]);
  const attributes: PlannedAttribute[] = [];
  const types = new Map<string, PlannedType>();

  for (const tpl of templates) {
    for (const spec of tpl.dataTypes ?? []) {
      if (types.has(spec.id)) continue;
      const existingKind = ctx.typeIds.get(spec.id.toLowerCase());
      types.set(spec.id, {
        spec,
        status: !existingKind
          ? "new"
          : existingKind === spec.kind
            ? "exists"
            : "conflict",
      });
    }
    for (const spec of tpl.attributes) {
      const baseId = withPrefix(ctx.prefix, spec.id);
      const taken = used.has(baseId);
      const id = uniqueId(baseId.slice(0, 30), used);
      used.add(id);
      attributes.push({
        key: `${tpl.id}:${spec.id}`,
        templateId: tpl.id,
        templateTitle: tpl.title,
        spec,
        baseId,
        id,
        status: ctx.ownIds.has(baseId) ? "exists" : taken ? "renamed" : "new",
      });
    }
  }
  return { attributes, types: [...types.values()] };
}

function buildNode(
  spec: TemplateAttribute,
  id: string,
): Record<string, unknown> {
  const node: Record<string, unknown> = {
    id,
    dataType: spec.dataType,
    name: spec.name,
  };
  if (spec.description) node.description = spec.description;
  const constraints: Constraint[] = [...(spec.constraints ?? [])];
  if (spec.required) constraints.unshift({ kind: "required" });
  if (constraints.length) node.constraints = constraints;
  if (spec.readonly) node.readonly = true;
  if (spec.item) node.item = spec.item;
  if (spec.comments) node.comments = true;
  if (spec.template) node.template = spec.template;
  if (spec.incrementTemplate) node.incrementTemplate = spec.incrementTemplate;
  if (spec.defaultPrefix) node.defaultPrefix = spec.defaultPrefix;
  return node;
}

export function applyTemplatePlan(
  doc: YamlDocument,
  entityId: string,
  plan: TemplatePlan,
  selected: Set<string>,
): { added: number; createdTypes: number; firstId: string | null } {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return { added: 0, createdTypes: 0, firstId: null };

  let createdTypes = 0;
  for (const t of plan.types) {
    if (t.status !== "new") continue;
    addType(doc, {
      id: t.spec.id,
      kind: t.spec.kind,
      name: t.spec.name,
      extra: t.spec.extra,
    });
    createdTypes++;
  }

  let added = 0;
  let firstId: string | null = null;
  for (const a of plan.attributes) {
    if (!selected.has(a.key)) continue;
    doc.appendToArray(["entities", idx, "attributes"], buildNode(a.spec, a.id));
    added++;
    if (!firstId) firstId = a.id;
  }
  return { added, createdTypes, firstId };
}

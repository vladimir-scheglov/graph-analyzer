import type { AttributeSchema, DomainSchema } from "../../types";
import { getAvailableConstraints } from "../../model/compat-tables";
import { validateDataId } from "./entity-handlers";
import { ARRAY_ITEM_TYPES, SYSTEM_ATTRIBUTES } from "./entity-utils";

export type AttrIssueTab = "main" | "type" | "constraints";

export interface AttrIssue {
  severity: "error" | "warning";
  message: string;
  tab: AttrIssueTab;
}

export interface AttrValidation {
  errors: AttrIssue[];
  warnings: AttrIssue[];
}

const SYSTEM_IDS = new Set(SYSTEM_ATTRIBUTES.map((a) => a.id));
const IDENT_LITERAL = /\{@(YYYY|YY|MM|DD|prefix|inc)\}/g;

export function customKindOf(
  schema: DomainSchema,
  dataType: string,
  modelIndex?: { dataTypes?: Array<{ id: string; domainId: string; kind: string }> },
): "Enum" | "Workflow" | "Table" | undefined {
  if (dataType.includes("/")) {
    const fqid = dataType.toLowerCase();
    const local = schema.dataTypes.find(
      (d) => `${schema.metadata.id.toLowerCase()}/${d.id.toLowerCase()}` === fqid,
    );
    if (local) return local.kind;
    const fromModel = modelIndex?.dataTypes?.find(
      (d) => `${String(d.domainId).toLowerCase()}/${String(d.id).toLowerCase()}` === fqid,
    );
    return fromModel?.kind as "Enum" | "Workflow" | "Table" | undefined;
  }
  return schema.dataTypes.find(
    (d) => d.id.toLowerCase() === dataType.toLowerCase(),
  )?.kind;
}

/** Валидация одного атрибута: то, что реально блокирует публикацию схемы. */
export function validateAttribute(
  attr: AttributeSchema,
  ctx: { allIds: string[]; schema: DomainSchema },
): AttrValidation {
  const errors: AttrIssue[] = [];
  const warnings: AttrIssue[] = [];
  const err = (message: string, tab: AttrIssueTab = "main") =>
    errors.push({ severity: "error", message, tab });
  const warn = (message: string, tab: AttrIssueTab = "main") =>
    warnings.push({ severity: "warning", message, tab });

  const idErr = validateDataId(attr.id);
  if (idErr) err(`ID: ${idErr}`);
  if (SYSTEM_IDS.has(attr.id)) err(`ID «${attr.id}» зарезервирован системой`);
  if (ctx.allIds.filter((x) => x === attr.id).length > 1)
    err(`Дубликат ID «${attr.id}»`);
  if (!attr.name) warn("Не задано название — в интерфейсе будет показан ID");

  const kind = customKindOf(ctx.schema, attr.dataType);

  // ---- тип-специфичные поля ----
  if (attr.dataType === "Reference") {
    if (!attr.entity) err("Не указана связанная сущность", "main");
    else if (
      !attr.entity.includes("/") &&
      !ctx.schema.entities.some(
        (e) => e.id.toLowerCase() === attr.entity!.toLowerCase(),
      )
    ) {
      err(`Сущность «${attr.entity}» не найдена в домене`, "main");
    }
  }

  if (attr.dataType === "Array") {
    const item = attr.item;
    if (!item?.dataType) err("Не задан тип элементов массива", "type");
    else {
      const itemKind = customKindOf(ctx.schema, item.dataType);
      const builtin = (ARRAY_ITEM_TYPES as string[]).includes(item.dataType);
      if (!builtin && !itemKind)
        err(`Тип элементов «${item.dataType}» недоступен для массива`, "type");
      if (itemKind === "Table")
        err("Таблица не может быть элементом массива", "type");
      if (item.dataType === "Reference" && !item.entity)
        err("Для элементов-ссылок не указана сущность", "type");
      if (
        itemKind === "Workflow" &&
        (item.constraints ?? []).some((c) => c.kind === "required")
      ) {
        err("Ограничение required запрещено для элементов-статусов", "type");
      }
    }
  }

  if (attr.dataType === "Calculation") {
    if (!attr.calculation?.schemaId || !attr.calculation?.id)
      err("Не указан расчёт (schemaId и id)", "type");
  }

  if (attr.dataType === "Identifier") {
    const hasSeq = !!attr.sequence;
    const tpl = attr.template ?? "";
    if (!hasSeq && !tpl)
      err("Нужна последовательность или шаблон идентификатора", "type");
    // sequence + template допустимы: {@inc} берёт значения из sequence (zod).
    if (hasSeq && attr.segment?.length) {
      err("Последовательность и сегменты несовместимы", "type");
    }
    if (tpl) {
      const literals = [...tpl.matchAll(IDENT_LITERAL)].map((m) => m[1]);
      if (!literals.includes("inc"))
        err("В шаблоне обязателен литерал {@inc}", "type");
      if (literals.includes("prefix") && !attr.defaultPrefix)
        err("Для {@prefix} нужен префикс по умолчанию", "type");
      if (!literals.includes("prefix") && attr.defaultPrefix)
        warn("Префикс задан, но {@prefix} нет в шаблоне", "type");
      const rest = tpl.replace(IDENT_LITERAL, "");
      if (rest && !/^[-_\\/]+$/.test(rest))
        err("Разделители шаблона: только - _ / \\", "type");
      const dates = literals.filter((l) =>
        ["YYYY", "YY", "MM", "DD"].includes(l),
      );
      if (new Set(dates).size !== dates.length)
        err("Литералы даты не должны повторяться", "type");
    }
    if (attr.incrementTemplate && !/^0{2,10}$/.test(attr.incrementTemplate)) {
      err("Шаблон инкремента — от 2 до 10 нулей", "type");
    }
    (attr.prefixRules ?? []).forEach((r, i) => {
      if (!r.attribute)
        err(`Правило префикса #${i + 1}: не выбран атрибут сущности`, "type");
      if (!r.source?.entity || !r.source?.key || !r.source?.value) {
        err(`Правило префикса #${i + 1}: не заполнен источник`, "type");
      }
    });
  }

  // readonly применим к любым типам, включая Counter/Identifier: их значение
  // генерируется системой и недоступно пользователю для правки (zod не запрещает).

  // ---- EnumSet: требуется поле enum (ссылка на пользовательский Enum) ----
  if (attr.dataType === "EnumSet") {
    const enumRef = (attr as { enum?: string }).enum;
    if (!enumRef) {
      err("EnumSet требует поле enum — ссылка на пользовательский Enum-тип", "type");
    } else if (customKindOf(ctx.schema, enumRef) !== "Enum") {
      err(`EnumSet: «${enumRef}» не является Enum-типом`, "type");
    }
  }

  // ---- ограничения ----
  const checkConstraints = (
    list: AttributeSchema["constraints"],
    dataType: string,
    tab: AttrIssueTab,
  ) => {
    const wf = customKindOf(ctx.schema, dataType) === "Workflow";
    const allowed = getAvailableConstraints(dataType as any).filter(
      (k) => !(wf && k === "required"),
    );
    const seen = new Set<string>();
    (list ?? []).forEach((c, i) => {
      const n = `#${i + 1}`;
      if (seen.has(c.kind)) err(`Ограничение ${c.kind} указано дважды`, tab);
      seen.add(c.kind);
      if (!allowed.includes(c.kind as any))
        err(`Ограничение «${c.kind}» несовместимо с типом ${dataType}`, tab);
      if (c.kind === "regexp") {
        if (!c.regexp)
          err(`Ограничение ${n}: пустое регулярное выражение`, tab);
        else {
          try {
            new RegExp(c.regexp);
          } catch {
            err(`Ограничение ${n}: невалидное регулярное выражение`, tab);
          }
        }
      }
      if (c.kind === "mime_types" && !(c.mimeTypes ?? []).length) {
        err(`Ограничение ${n}: список MIME-типов пуст`, tab);
      }
      if (c.kind === "length" || c.kind === "range") {
        const min = typeof c.min === "string" ? Number(c.min) : c.min;
        const max = typeof c.max === "string" ? Number(c.max) : c.max;
        if (
          min !== undefined &&
          max !== undefined &&
          Number.isFinite(min) &&
          Number.isFinite(max) &&
          min > max
        ) {
          err(`Ограничение ${n}: min больше max`, tab);
        }
      }
    });
  };

  checkConstraints(attr.constraints, attr.dataType, "constraints");
  if (attr.dataType === "Array" && attr.item) {
    checkConstraints(attr.item.constraints, attr.item.dataType, "type");
  }

  return { errors, warnings };
}

/**
 * `attrs` может прийти undefined: у только что созданной сущности
 * поле attributes отсутствует. Нормализуем вход, сигнатуру не меняем.
 */
export function validateEntityAttributes(
    attrs: AttributeSchema[] | null | undefined,
    schema: DomainSchema,
): Map<string, AttrValidation> {
    const list = Array.isArray(attrs) ? attrs.filter((a): a is AttributeSchema => !!a && !!a.id) : [];
    const allIds = list.map((a) => a.id);
    const out = new Map<string, AttrValidation>();
    for (const a of list) out.set(a.id, validateAttribute(a, { allIds, schema }));
    return out;
}

export function countIssues(v: AttrValidation | undefined): number {
  return v ? v.errors.length + v.warnings.length : 0;
}

import type { DomainSchema } from "../../types";

export const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);
export const low = (v: unknown): string => str(v).trim().toLowerCase();

export type DataRuleTarget = "entity" | "entityAttribute" | "linkage";
export type DataRuleEffect =
  | "hidden"
  | "readonly"
  | "required"
  | "default"
  | "allowed";

export const SYSTEM_ATTRS = new Set([
  "id",
  "label",
  "version",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
  "organizationId",
  "domainId",
  "entityId",
  "entityName",
  "tenantId",
]);

export const TARGETS = [
  {
    value: "entity",
    label: "Сущность",
    short: "сущность",
    glyph: "◈",
    hue: "--dr-indigo",
    hint: "Правило действует на атрибуты объекта целиком. Требует entity и rule.attributes[].",
  },
  {
    value: "entityAttribute",
    label: "Таблица / Массив",
    short: "вложенные",
    glyph: "▦",
    hue: "--dr-magenta",
    hint: "Правило действует на колонки таблицы или элементы массива. Требует entity, attribute и rule.nested.",
  },
  {
    value: "linkage",
    label: "Связь",
    short: "связь",
    glyph: "⇄",
    hue: "--dr-cyan",
    hint: "Правило действует на связь и её атрибуты. Требует linkage и rule.linkages[].",
  },
] as const;

export const EFFECTS = [
  {
    value: "hidden",
    label: "Скрытие",
    short: "hidden",
    glyph: "◌",
    hue: "--dr-slate",
    hint: "Атрибут скрывается в UI и API. Поле help не применяется.",
    needs: "attributes",
    forbidsHelp: true,
    forbidsMessage: false,
  },
  {
    value: "readonly",
    label: "Только чтение",
    short: "readonly",
    glyph: "⊘",
    hue: "--dr-amber",
    hint: "Запрет редактирования. Атрибут с readonly: true ослабить правилом нельзя.",
    needs: "attributes",
    forbidsHelp: false,
    forbidsMessage: false,
  },
  {
    value: "required",
    label: "Обязательность",
    short: "required",
    glyph: "✱",
    hue: "--dr-rose",
    hint: "Атрибут обязан быть заполнен при выполнении условия.",
    needs: "attributes",
    forbidsHelp: false,
    forbidsMessage: false,
  },
  {
    value: "default",
    label: "Значение по умолчанию",
    short: "default",
    glyph: "⌁",
    hue: "--dr-emerald",
    hint: "Подставляет value или вычисленное expression. Поле message не применяется.",
    needs: "value",
    forbidsHelp: false,
    forbidsMessage: true,
  },
  {
    value: "allowed",
    label: "Допустимые значения",
    short: "allowed",
    glyph: "⊞",
    hue: "--dr-cyan",
    hint: "Фильтр справочника: constraint (логическое) или expression (вычисление). Хотя бы одно обязательно.",
    needs: "constraint",
    forbidsHelp: false,
    forbidsMessage: false,
  },
] as const;

export const TYPE_LABEL: Record<string, string> = {
  String: "Строка",
  Text: "Текст",
  RichText: "Форматированный текст",
  Integer: "Целое число",
  Float: "Дробное число",
  Boolean: "Логическое",
  Date: "Дата",
  Time: "Время",
  Timestamp: "Дата и время",
  Uuid: "UUID",
  Reference: "Ссылка на объект",
  Array: "Массив",
  Table: "Таблица",
  Attachment: "Вложение",
  Counter: "Счётчик",
  Identifier: "Идентификатор",
  RQL: "RQL-выражение",
  Enum: "Перечисление",
  Workflow: "Жизненный цикл",
  Ip: "IP-адрес",
  Cidr: "Подсеть",
  Mac: "MAC-адрес",
  Url: "URL",
  Email: "Email",
  Color: "Цвет",
  Json: "JSON",
  Money: "Деньги",
  Duration: "Длительность",
  Rate: "Рейтинг",
  Phone: "Телефон",
  Geo: "Геоточка",
};
export const typeLabel = (t: string) => TYPE_LABEL[t] ?? (t || "—");

export const FLAG_LABEL: Record<string, { label: string; hint: string }> = {
  required: {
    label: "обязателен в схеме",
    hint: "Атрибут имеет constraint required — правило скрытия заблокирует сохранение объекта",
  },
  readonly: {
    label: "только чтение в схеме",
    hint: "Атрибут помечен readonly: true — правило не может разрешить запись",
  },
  system: {
    label: "системный",
    hint: "Системный атрибут платформы; readonly/required поддерживаются только для organizationId",
  },
  inherited: {
    label: "унаследован",
    hint: "Атрибут пришёл из родительской сущности",
  },
};

/** Что требует эффект от каждой цели. */
export const EFFECT_PAYLOAD: Record<
  DataRuleEffect,
  "none" | "value" | "filter"
> = {
  hidden: "none",
  readonly: "none",
  required: "none",
  default: "value",
  allowed: "filter",
};

export const targetMeta = (t: string) =>
  TARGETS.find((x) => x.value === t) ?? TARGETS[0];
export const effectMeta = (e: string) =>
  EFFECTS.find((x) => x.value === e) ?? EFFECTS[0];

/** Совместимость эффекта с типом атрибута (по руководству разработчика). */
export const EFFECT_EXCLUDED: Record<DataRuleEffect, Set<string>> = {
  hidden: new Set(["Counter"]),
  readonly: new Set(["Counter", "Identifier", "RQL"]),
  required: new Set(["Counter", "Identifier"]),
  // Reference разрешён с expression: идентификатор объекта вычисляется запросом.
  default: new Set([
    "Attachment",
    "Counter",
    "Identifier",
    "RQL",
    "Table",
    "Workflow",
  ]),
  allowed: new Set(["Array", "Counter", "RQL", "Table"]),
};

/** Системные атрибуты: readonly/required допустимы только для organizationId. */
export const SYSTEM_EFFECT_ALLOWED = new Set(["organizationId"]);

export const NESTABLE_TYPES = new Set(["Table", "Array"]);

export const RQL_MARKER = "<<RQL>>";

/**
 * Снимает служебный маркер и тег, оставшиеся от препроцессора YAML.
 * Без этого маркер уходит обратно в документ и в YAML появляется
 * `condition: !rql <<RQL>> …`.
 */
export function cleanRql(v: unknown): string {
  let s = str(v);
  for (let i = 0; i < 6; i++) {
    const t = s.replace(/^\s+/, "");
    if (t.startsWith(RQL_MARKER)) {
      s = t.slice(RQL_MARKER.length).replace(/^\s+/, "");
      continue;
    }
    if (/^!rql\b/i.test(t)) {
      s = t.replace(/^!rql\s*\|?\s*/i, "");
      continue;
    }
    break;
  }
  return s;
}

export type RuleBucket =
  | "attributes"
  | "linkages"
  | "nestedAttr"
  | "nestedItem";

/** scope замечания (единственное число) → корзина правила. */
export const SCOPE_BUCKET: Record<string, RuleBucket> = {
  attribute: "attributes",
  linkage: "linkages",
  nestedAttr: "nestedAttr",
  nestedItem: "nestedItem",
};

/* ═══════════ атрибуты с наследованием ═══════════ */

export interface AttrInfo {
  id: string;
  name: string;
  dataType: string;
  required: boolean;
  readonly: boolean;
  system: boolean;
  owner: string;
  inherited?: boolean;
  referenceEntity?: string;
  itemDataType?: string;
  itemReferenceEntity?: string;
}

export function entityAttrs(schema: any, entityRef: string): AttrInfo[] {
  const current = low(schema?.metadata?.id);
  const localOf = (r: string) =>
    r.includes("/") ? r.slice(r.indexOf("/") + 1) : r;
  const target = low(localOf(str(entityRef)));
  if (!target) return [];
  const out = new Map<string, AttrInfo>();
  const seen = new Set<string>();

  const visit = (id: string) => {
    const key = low(id);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const node = arr(schema?.entities).find((e: any) => low(e?.id) === key);
    if (!node) return;
    for (const a of arr(node?.attributes)) {
      const aid = str(a?.id);
      if (!aid || out.has(low(aid))) continue;
      out.set(low(aid), {
        id: aid,
        name: str(a?.name) || aid,
        dataType: str(a?.dataType) || "String",
        required: arr(a?.constraints).some(
          (c: any) => low(c?.kind) === "required",
        ),
        readonly: a?.readonly === true,
        system: false,
        owner: str(node.id),
        inherited: low(node.id) !== target,
        referenceEntity: str(a?.referenceEntity) || undefined,
        itemDataType: str(a?.itemDataType) || undefined,
        itemReferenceEntity: str(a?.itemReferenceEntity) || undefined,
      });
    }
    const parent = node?.inherits ?? node?.extends;
    for (const p of Array.isArray(parent) ? parent : parent ? [parent] : []) {
      const pr = str(p);
      if (pr && !pr.includes("/")) visit(localOf(pr));
    }
  };
  visit(target);
  void current;
  for (const s of SYSTEM_ATTRS) {
    if (!out.has(low(s)))
      out.set(low(s), {
        id: s,
        name: s,
        dataType: "String",
        required: false,
        readonly: true,
        system: true,
        owner: "system",
      });
  }
  return [...out.values()];
}

export function tableColumns(
  schema: any,
  entityRef: string,
  attrRef: string,
): AttrInfo[] {
  const attrs = entityAttrs(schema, entityRef);
  const attr = attrs.find((a) => low(a.id) === low(str(attrRef)));
  if (!attr || attr.dataType !== "Table") return [];
  const dt = arr(schema?.dataTypes).find(
    (d: any) =>
      low(d?.id) === low(attr.dataType) || low(d?.id) === low(str(attrRef)),
  );
  const localOf = (r: string) =>
    r.includes("/") ? r.slice(r.indexOf("/") + 1) : r;
  const owner = arr(schema?.entities).find(
    (e: any) => low(e?.id) === low(localOf(str(entityRef))),
  );
  const raw = arr(owner?.attributes).find(
    (a: any) => low(a?.id) === low(str(attrRef)),
  );
  const dtId = str(raw?.dataType);
  const type =
    arr(schema?.dataTypes).find((d: any) => low(d?.id) === low(dtId)) ?? dt;
  return arr(type?.attributes)
    .map((a: any) => ({
      id: str(a?.id),
      name: str(a?.name) || str(a?.id),
      dataType: str(a?.dataType) || "String",
      required: arr(a?.constraints).some(
        (c: any) => low(c?.kind) === "required",
      ),
      readonly: a?.readonly === true,
      system: false,
      owner: str(type?.id),
    }))
    .filter((a: AttrInfo) => !!a.id);
}

export function linkageInfo(schema: any, ref: string) {
  const localOf = (r: string) =>
    r.includes("/") ? r.slice(r.indexOf("/") + 1) : r;
  const l = arr(schema?.linkages).find(
    (x: any) => low(x?.id) === low(localOf(str(ref))),
  );
  if (!l) return null;
  return {
    id: str(l.id),
    name: str(l.name) || str(l.id),
    type: str(l.type) || "n_n",
    side1: str(l.side1),
    side2: str(l.side2),
    undirected: l.undirected === true,
    symmetric: low(l.side1) === low(l.side2),
    attributes: arr(l.attributes).map((a: any) => ({
      id: str(a?.id),
      name: str(a?.name) || str(a?.id),
      dataType: str(a?.dataType) || "String",
      required: false,
      readonly: false,
      system: false,
      owner: str(l.id),
    })) as AttrInfo[],
  };
}

/* ═══════════ записи ═══════════ */

export interface RuleAttrAction {
  index: number;
  attribute: string;
  constraint: string;
  expression: string;
  value: string;
  message: string;
  help: string;
  raw: Record<string, unknown>;
}
export interface RuleLinkAction {
  index: number;
  linkage: string;
  side: string;
  constraint: string;
  expression: string;
  min_count?: number;
  max_count?: number;
  message: string;
  help: string;
  raw: Record<string, unknown>;
}
export interface NestedItem {
  index: number;
  item: string;
  constraint: string;
  expression: string;
  value: string;
  message: string;
  help: string;
  raw: Record<string, unknown>;
}
export interface NestedBlock {
  type: "table" | "array";
  attributes: RuleAttrAction[];
  items: NestedItem[];
}
export interface DataRuleRec {
  index: number;
  id: string;
  name: string;
  description: string;
  target: DataRuleTarget;
  rawTarget: string;
  entity: string;
  attribute: string;
  linkage: string;
  condition: string;
  conditionAlways: boolean;
  effect: DataRuleEffect;
  rawEffect: string;
  message: string;
  help: string;
  attributes: RuleAttrAction[];
  linkages: RuleLinkAction[];
  nested: NestedBlock | null;
  raw: Record<string, unknown>;
  rawCondition: unknown;
  conditionNever: boolean;
}

const readAction = (a: any, index: number): RuleAttrAction => ({
  index,
  attribute: str(a?.attribute),
  constraint: str(a?.constraint),
  expression: str(a?.expression),
  value: a?.value === undefined || a?.value === null ? "" : str(a.value),
  message: str(a?.message),
  help: str(a?.help),
  raw: (a ?? {}) as Record<string, unknown>,
});

/**
 * Парсер проекта выносит rule.* на верхний уровень записи
 * (DataRuleSchema.effect / .attributes / .linkages / .nested),
 * а condition: true нормализует в null. Читаем обе формы.
 */
export function readRules(schema: any): DataRuleRec[] {
  return arr(schema?.dataRules).map((r: any, index: number) => {
    const inner = r?.rule && typeof r.rule === "object" ? r.rule : null;
    const box: any = inner ?? r ?? {};

    const condRaw = r?.condition;
    const condText = typeof condRaw === "string" ? condRaw : "";
    const trimmed = condText.trim();
    const always =
      condRaw === null || condRaw === true || /^true$/i.test(trimmed);
    const never = !always && (condRaw === false || /^false$/i.test(trimmed));
    const rqlText = always || never ? "" : condText;

    const effectRaw = str(box?.effect ?? r?.effect);
    const targetRaw = str(r?.target);
    const nestedRaw = box?.nested ?? r?.nested;

    const readAction = (a: any, index: number): RuleAttrAction => ({
      index,
      attribute: str(a?.attribute),
      constraint: cleanRql(a?.constraint),
      expression: cleanRql(a?.expression),
      value: a?.value === undefined || a?.value === null ? "" : str(a.value),
      message: str(a?.message),
      help: str(a?.help),
      raw: (a ?? {}) as Record<string, unknown>,
    });

    return {
      index,
      id: str(r?.id),
      name: str(r?.name),
      description: str(r?.description),
      target: (["entity", "entityAttribute", "linkage"].includes(targetRaw)
        ? targetRaw
        : "entity") as DataRuleTarget,
      rawTarget: targetRaw,
      entity: str(r?.entity),
      attribute: str(r?.attribute),
      linkage: str(r?.linkage),

      condition: cleanRql(rqlText),
      rawCondition: condRaw,
      conditionAlways: always,
      conditionNever: never,

      effect: (EFFECTS.some((e) => e.value === effectRaw)
        ? effectRaw
        : "hidden") as DataRuleEffect,
      rawEffect: effectRaw,
      message: str(r?.message ?? box?.message),
      help: str(r?.help ?? box?.help),

      attributes: arr(box?.attributes ?? r?.attributes).map(readAction),
      linkages: arr(box?.linkages ?? r?.linkages).map((l: any, i: number) => ({
        index: i,
        linkage: str(l?.linkage),
        side: str(l?.side),
        constraint: cleanRql(l?.constraint),
        expression: cleanRql(l?.expression),
        min_count: numOr(l?.min_count),
        max_count: numOr(l?.max_count),
        message: str(l?.message),
        help: str(l?.help),
        raw: (l ?? {}) as Record<string, unknown>,
      })),
      nested: nestedRaw
        ? {
            type: low(nestedRaw?.type) === "array" ? "array" : "table",
            attributes: arr(nestedRaw?.attributes).map(readAction),
            items: arr(nestedRaw?.items).map((it: any, i: number) => ({
              index: i,
              item: str(it?.item),
              constraint: cleanRql(it?.constraint),
              expression: cleanRql(it?.expression),
              value: it?.value === undefined ? "" : str(it.value),
              message: str(it?.message),
              help: str(it?.help),
              raw: (it ?? {}) as Record<string, unknown>,
            })),
          }
        : null,
      raw: (r ?? {}) as Record<string, unknown>,
    };
  });
}

/* ═══════════ валидация ═══════════ */

export type RuleTab = "main" | "condition" | "effect" | "check";

export interface RuleIssue {
  severity: "error" | "warning" | "info";
  message: string;
  tab: RuleTab;
  field: string;
  scope?: "attribute" | "linkage" | "nestedAttr" | "nestedItem";
  index?: number;
  fix?:
    | "add-attr"
    | "add-link"
    | "add-nested"
    | "set-condition"
    | "drop-message"
    | "drop-help"
    | "add-constraint";
}

const ID_RE = /^[A-Za-z][A-Za-z0-9_]{0,62}$/;

export const numOr = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export function validateRule(schema: any, rule: DataRuleRec | null) {
  const issues: RuleIssue[] = [];
  const add = (i: RuleIssue) => issues.push(i);
  if (!rule)
    return {
      issues,
      errors: 0,
      warnings: 0,
      byTab: { main: [], condition: [], effect: [], check: [] } as Record<
        RuleTab,
        RuleIssue[]
      >,
    };

  const others = arr(schema?.dataRules).filter(
    (r: any) => str(r?.id) !== rule.id,
  );
  if (!rule.id)
    add({
      severity: "error",
      tab: "main",
      field: "id",
      message: "Не задан ID правила",
    });
  else {
    if (!ID_RE.test(rule.id))
      add({
        severity: "error",
        tab: "main",
        field: "id",
        message: `ID «${rule.id}»: латиница, цифры, _, до 63 символов, начинается с буквы`,
      });
    if (others.some((r: any) => low(r?.id) === low(rule.id)))
      add({
        severity: "error",
        tab: "main",
        field: "id",
        message: `ID «${rule.id}» уже используется другим правилом`,
      });
  }
  if (!rule.rawTarget)
    add({
      severity: "error",
      tab: "main",
      field: "target",
      message: "Не задан target: entity, entityAttribute или linkage",
    });
  if (!rule.rawEffect)
    add({
      severity: "error",
      tab: "main",
      field: "effect",
      message: "Не задан rule.effect",
    });

  const condText =
    typeof rule.rawCondition === "string" ? rule.rawCondition.trim() : "";
  const condMissing = typeof rule.rawCondition === "string" && !condText;
  if (condMissing) {
    add({
      severity: "warning",
      tab: "condition",
      field: "condition",
      message: "Условие пустое — напишите RQL или включите «Всегда»",
      fix: "set-condition",
    });
  }
  if (rule.conditionNever) {
    add({
      severity: "warning",
      tab: "condition",
      field: "condition",
      message: "condition: false — правило никогда не применяется",
    });
  }

  const em = effectMeta(rule.effect);
  if (em.forbidsMessage && rule.message)
    add({
      severity: "warning",
      tab: "main",
      field: "message",
      message: `message не применяется при effect: ${rule.effect}`,
      fix: "drop-message",
    });
  if (em.forbidsHelp && rule.help)
    add({
      severity: "warning",
      tab: "main",
      field: "help",
      message: `help не применяется при effect: ${rule.effect}`,
      fix: "drop-help",
    });

  const attrs =
    rule.target !== "linkage" ? entityAttrs(schema, rule.entity) : [];
  const attrIds = new Set(attrs.map((a) => low(a.id)));

  if (rule.target === "entity" || rule.target === "entityAttribute") {
    if (!rule.entity)
      add({
        severity: "error",
        tab: "main",
        field: "entity",
        message: "Не выбрана сущность",
      });
    else if (!attrs.length)
      add({
        severity: "error",
        tab: "main",
        field: "entity",
        message: `Сущность «${rule.entity}» не найдена в домене`,
      });
  }

  if (rule.target === "entityAttribute") {
    if (!rule.attribute)
      add({
        severity: "error",
        tab: "main",
        field: "attribute",
        message: "Не выбран атрибут типа Table или Array",
      });
    else {
      const a = attrs.find((x) => low(x.id) === low(rule.attribute));
      if (!a)
        add({
          severity: "error",
          tab: "main",
          field: "attribute",
          message: `Атрибут «${rule.attribute}» не найден у сущности`,
        });
      else if (!NESTABLE_TYPES.has(a.dataType))
        add({
          severity: "error",
          tab: "main",
          field: "attribute",
          message: `Атрибут «${rule.attribute}» имеет тип ${a.dataType} — вложенные правила только для Table и Array`,
        });
    }
    if (!rule.nested)
      add({
        severity: "error",
        tab: "effect",
        field: "nested",
        message: "Нет блока nested — правило не к чему применять",
        fix: "add-nested",
      });
    else {
      const cols = tableColumns(schema, rule.entity, rule.attribute);
      const colIds = new Set(cols.map((c) => low(c.id)));
      if (rule.nested.type === "table") {
        if (!rule.nested.attributes.length)
          add({
            severity: "error",
            tab: "effect",
            field: "nested",
            message: "nested.attributes пуст — добавьте колонку",
            fix: "add-attr",
          });
        for (const a of rule.nested.attributes) {
          if (!a.attribute)
            add({
              severity: "error",
              tab: "effect",
              field: "attribute",
              scope: "nestedAttr",
              index: a.index,
              message: "Не выбрана колонка таблицы",
            });
          else if (cols.length && !colIds.has(low(a.attribute)))
            add({
              severity: "error",
              tab: "effect",
              field: "attribute",
              scope: "nestedAttr",
              index: a.index,
              message: `Колонка «${a.attribute}» не найдена в таблице`,
            });
          checkActionPayload(a, rule.effect, add, "nestedAttr", a.index);
        }
      } else {
        if (!rule.nested.items.length)
          add({
            severity: "error",
            tab: "effect",
            field: "nested",
            message: "nested.items пуст — добавьте индекс элемента",
            fix: "add-attr",
          });
        for (const it of rule.nested.items) {
          if (!it.item)
            add({
              severity: "error",
              tab: "effect",
              field: "item",
              scope: "nestedItem",
              index: it.index,
              message: "Не задан индекс элемента",
            });
          else if (it.item !== "*" && !/^\d+$/.test(it.item))
            add({
              severity: "error",
              tab: "effect",
              field: "item",
              scope: "nestedItem",
              index: it.index,
              message: `Индекс «${it.item}»: целое число или *`,
            });
          checkActionPayload(it, rule.effect, add, "nestedItem", it.index);
        }
      }
    }
  }

  if (rule.target === "entity") {
    // По руководству правило действует и на атрибуты, и на связи сущности.
    // Пустыми должны быть ОБА списка, иначе правило применимо.
    if (!rule.attributes.length && !rule.linkages.length) {
      add({
        severity: "error",
        tab: "effect",
        field: "attributes",
        message: "Правило не к чему применять — добавьте атрибуты или связи",
        fix: "add-attr",
      });
    }
    const seen = new Set<string>();
    for (const a of rule.attributes) {
      if (!a.attribute)
        add({
          severity: "error",
          tab: "effect",
          field: "attribute",
          scope: "attribute",
          index: a.index,
          message: "Не выбран атрибут",
        });
      else {
        if (seen.has(low(a.attribute)))
          add({
            severity: "error",
            tab: "effect",
            field: "attribute",
            scope: "attribute",
            index: a.index,
            message: `Атрибут «${a.attribute}» указан дважды`,
          });
        seen.add(low(a.attribute));
        const info = attrs.find((x) => low(x.id) === low(a.attribute));
        if (!info && attrIds.size)
          add({
            severity: "error",
            tab: "effect",
            field: "attribute",
            scope: "attribute",
            index: a.index,
            message: `Атрибут «${a.attribute}» не найден у сущности (учитывая наследование)`,
          });
        if (info) {
          if (EFFECT_EXCLUDED[rule.effect]?.has(info.dataType)) {
            add({
              severity: "error",
              tab: "effect",
              field: "attribute",
              scope: "attribute",
              index: a.index,
              message: `Эффект «${effectMeta(rule.effect).label}» неприменим к типу «${typeLabel(info.dataType)}»`,
            });
          }
          if (rule.effect === "default" && info.dataType === "Reference") {
            if (!a.expression) {
              add({
                severity: "warning",
                tab: "effect",
                field: "expression",
                scope: "attribute",
                index: a.index,
                message:
                  "Для ссылки статическое значение не поддерживается — задайте выражение, возвращающее идентификатор объекта",
                fix: "add-constraint",
              });
            } else {
              add({
                severity: "info",
                tab: "check",
                field: "expression",
                scope: "attribute",
                index: a.index,
                message:
                  "Документация ограничивает default для ссылок; выражение должно возвращать существующий идентификатор объекта",
              });
            }
          }
          if (
            info.system &&
            (rule.effect === "readonly" || rule.effect === "required") &&
            !SYSTEM_EFFECT_ALLOWED.has(info.id)
          ) {
            add({
              severity: "warning",
              tab: "effect",
              field: "attribute",
              scope: "attribute",
              index: a.index,
              message: `«${a.attribute}» — системный атрибут; ${rule.effect} поддерживается только для organizationId`,
            });
          }
          if (rule.effect === "hidden" && info.required) {
            add({
              severity: "warning",
              tab: "check",
              field: "attribute",
              scope: "attribute",
              index: a.index,
              message: `«${a.attribute}» обязателен в схеме — скрытие заблокирует сохранение объекта`,
            });
          }
        }
      }
      checkActionPayload(a, rule.effect, add, "attribute", a.index);
    }
    const seenLink = new Set<string>();
    for (const l of rule.linkages) {
      const info = linkageInfo(schema, l.linkage);
      const key = `${low(l.linkage)}#${l.side}`;
      if (!l.linkage)
        add({
          severity: "error",
          tab: "effect",
          field: "linkage",
          scope: "linkage",
          index: l.index,
          message: "Не выбрана связь",
        });
      else if (!info)
        add({
          severity: "error",
          tab: "effect",
          field: "linkage",
          scope: "linkage",
          index: l.index,
          message: `Связь «${l.linkage}» не найдена в домене`,
        });
      else {
        if (seenLink.has(key))
          add({
            severity: "error",
            tab: "effect",
            field: "linkage",
            scope: "linkage",
            index: l.index,
            message: `Связь «${l.linkage}»${l.side ? ` (сторона ${l.side})` : ""} указана дважды`,
          });
        seenLink.add(key);
        if (info.symmetric && !l.side)
          add({
            severity: "warning",
            tab: "effect",
            field: "side",
            scope: "linkage",
            index: l.index,
            message: `Связь «${l.linkage}» симметричная — укажите сторону`,
          });
      }
      if (l.side && !["1", "2"].includes(l.side))
        add({
          severity: "error",
          tab: "effect",
          field: "side",
          scope: "linkage",
          index: l.index,
          message: `Сторона «${l.side}»: допустимы 1 и 2`,
        });
      checkActionPayload(l, rule.effect, add, "linkage", l.index);
    }
  }

  if (rule.target === "linkage") {
    if (!rule.linkage)
      add({
        severity: "error",
        tab: "main",
        field: "linkage",
        message: "Не выбрана связь",
      });
    if (!rule.linkages.length)
      add({
        severity: "error",
        tab: "effect",
        field: "linkages",
        message: "Список связей пуст",
        fix: "add-link",
      });
    for (const l of rule.linkages) {
      const info = linkageInfo(schema, l.linkage);
      if (!l.linkage)
        add({
          severity: "error",
          tab: "effect",
          field: "linkage",
          scope: "linkage",
          index: l.index,
          message: "Не выбрана связь",
        });
      else if (!info)
        add({
          severity: "error",
          tab: "effect",
          field: "linkage",
          scope: "linkage",
          index: l.index,
          message: `Связь «${l.linkage}» не найдена`,
        });
      else if (info.symmetric && !l.side)
        add({
          severity: "warning",
          tab: "effect",
          field: "side",
          scope: "linkage",
          index: l.index,
          message: "Симметричная связь — укажите side (1 или 2)",
        });
      if (l.side && !["1", "2"].includes(l.side))
        add({
          severity: "error",
          tab: "effect",
          field: "side",
          scope: "linkage",
          index: l.index,
          message: `side «${l.side}»: допустимы 1 и 2`,
        });
      checkActionPayload(l, rule.effect, add, "linkage", l.index);
    }
  }

  // Ограничения Zod-схемы текущей версии: публикация будет отклонена.
  if (rule.target === "linkage") {
    add({
      severity: "error",
      tab: "main",
      field: "target",
      message:
        "target: linkage не поддерживается платформой («not supported yet») — публикация будет отклонена. Используйте target: entity со связями в правиле.",
    });
  }
  if (rule.target === "entityAttribute" && rule.effect === "allowed") {
    add({
      severity: "error",
      tab: "main",
      field: "effect",
      message:
        "entityAttribute + allowed не поддерживается — используйте target: entity",
    });
  }

  const seenIssue = new Set<string>();
  const unique = issues.filter((i) => {
    const k = `${i.severity}|${i.tab}|${i.field}|${i.scope ?? ""}|${i.index ?? ""}|${i.message}`;
    if (seenIssue.has(k)) return false;
    seenIssue.add(k);
    return true;
  });
  issues.length = 0;
  issues.push(...unique);

  const byTab: Record<RuleTab, RuleIssue[]> = {
    main: [],
    condition: [],
    effect: [],
    check: [],
  };
  for (const i of issues) byTab[i.tab].push(i);
  return {
    issues,
    byTab,
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
  };
}

function checkActionPayload(
  a: {
    constraint: string;
    expression: string;
    message: string;
    help: string;
    value?: string;
    min_count?: number;
    max_count?: number;
  },
  effect: DataRuleEffect,
  add: (i: RuleIssue) => void,
  scope: RuleIssue["scope"],
  index: number,
) {
  const at = { tab: "effect" as RuleTab, scope, index };
  const hasCount = a.min_count !== undefined || a.max_count !== undefined;
  const isLink = scope === "linkage";

  if (effect === "default") {
    if (isLink) {
      add({
        ...at,
        severity: "error",
        field: "linkage",
        message: "Эффект «Значение по умолчанию» не поддерживается для связей",
      });
    } else if (!a.value && !a.expression) {
      add({
        ...at,
        severity: "error",
        field: "value",
        message: "Задайте статическое значение или выражение",
        fix: "add-constraint",
      });
    }
    if (a.message)
      add({
        ...at,
        severity: "warning",
        field: "message",
        message: "Сообщение не применяется при значении по умолчанию",
        fix: "drop-message",
      });
  }
  if (effect === "allowed" && !a.constraint && !a.expression && !hasCount) {
    add({
      ...at,
      severity: "error",
      field: "constraint",
      message: isLink
        ? "Задайте условие, выражение или лимиты количества связей"
        : "Задайте условие допустимости или выражение",
      fix: "add-constraint",
    });
  }
  if (effect !== "allowed" && hasCount) {
    add({
      ...at,
      severity: "error",
      field: "min_count",
      message:
        "Лимиты количества применимы только при эффекте «Допустимые значения»",
    });
  }
  if (
    a.min_count !== undefined &&
    a.max_count !== undefined &&
    a.min_count > a.max_count
  ) {
    add({
      ...at,
      severity: "error",
      field: "min_count",
      message: `Минимум ${a.min_count} больше максимума ${a.max_count}`,
    });
  }
  if (effect === "hidden" && a.help) {
    add({
      ...at,
      severity: "warning",
      field: "help",
      message: "Справка не применяется при скрытии",
      fix: "drop-help",
    });
  }
  if (
    (effect === "hidden" || effect === "readonly" || effect === "required") &&
    (a.constraint || a.expression)
  ) {
    add({
      ...at,
      severity: "info",
      field: "constraint",
      message: "Условие и выражение игнорируются — применяется условие правила",
    });
  }
}

/* ═══════════ покрытие и статистика ═══════════ */

export function ruleStats(rule: DataRuleRec) {
  const payloads = [
    ...rule.attributes.map((a) => a.constraint || a.expression),
    ...rule.linkages.map((l) => l.constraint || l.expression),
    ...(rule.nested?.attributes ?? []).map((a) => a.constraint || a.expression),
    ...(rule.nested?.items ?? []).map((i) => i.constraint || i.expression),
  ].filter(Boolean);
  return {
    targets:
      rule.attributes.length +
      rule.linkages.length +
      (rule.nested?.attributes.length ?? 0) +
      (rule.nested?.items.length ?? 0),
    rqlCount: payloads.length + (rule.condition.trim() ? 1 : 0),
    always: rule.conditionAlways,
    hasNested: !!rule.nested,
  };
}

export interface AttrCoverage {
  attribute: string;
  dataType: string;
  effects: Array<{ ruleId: string; effect: DataRuleEffect; always: boolean }>;
}

export function attributeCoverage(
  schema: any,
  entityRef: string,
): AttrCoverage[] {
  const attrs = entityAttrs(schema, entityRef).filter((a) => !a.system);
  const rules = readRules(schema);
  return attrs.map((a) => ({
    attribute: a.id,
    dataType: a.dataType,
    effects: rules
      .filter(
        (r) =>
          low(r.entity) === low(entityRef) &&
          r.attributes.some((x) => low(x.attribute) === low(a.id)),
      )
      .map((r) => ({
        ruleId: r.id,
        effect: r.effect,
        always: r.conditionAlways,
      })),
  }));
}

export function findRuleUsages(
  schema: any,
  ruleId: string,
): Array<{ path: string }> {
  const out: Array<{ path: string }> = [];
  if (!ruleId) return out;
  const walk = (node: any, path: string) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${path}[${i}]`));
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      const p = path ? `${path}.${k}` : k;
      if (typeof v === "string" && v === ruleId && /rule/i.test(k))
        out.push({ path: p });
      else walk(v, p);
    }
  };
  for (const key of ["uiRules", "actions", "views", "mixins", "accessRules"])
    walk(schema?.[key], key);
  return out;
}

export function ruleYaml(rule: DataRuleRec): string {
  const q = (v: string) =>
    /[:#@]|^\s|\s$|^$/.test(v) ? `"${v.replace(/"/g, '\\"')}"` : v;
  const rql = (field: string, v: string, indent: string) => {
    if (!v) return [];
    return v.includes("\n")
      ? [
          `${indent}${field}: !rql |`,
          ...v.split("\n").map((l) => `${indent}  ${l}`),
        ]
      : [`${indent}${field}: !rql ${v}`];
  };
  const lines: string[] = [`- id: ${rule.id}`];
  if (rule.name) lines.push(`  name: ${q(rule.name)}`);
  if (rule.description) lines.push(`  description: ${q(rule.description)}`);
  lines.push(`  target: ${rule.target}`);
  if (rule.entity) lines.push(`  entity: ${rule.entity}`);
  if (rule.attribute) lines.push(`  attribute: ${rule.attribute}`);
  if (rule.linkage) lines.push(`  linkage: ${rule.linkage}`);
  lines.push(
    ...(rule.conditionAlways
      ? ["  condition: true"]
      : rule.conditionNever
        ? ["  condition: false"]
        : rql("condition", rule.condition, "  ")),
  );
  lines.push("  rule:", `    effect: ${rule.effect}`);
  const emitAction = (a: any, indent: string, keyField: string) => {
    lines.push(`${indent}- ${keyField}: ${a[keyField]}`);
    if (a.side) lines.push(`${indent}  side: ${a.side}`);
    if (a.min_count !== undefined)
      lines.push(`${indent}  min_count: ${a.min_count}`);
    if (a.max_count !== undefined)
      lines.push(`${indent}  max_count: ${a.max_count}`);
    lines.push(...rql("constraint", a.constraint, `${indent}  `));
    lines.push(...rql("expression", a.expression, `${indent}  `));
    if (a.value) lines.push(`${indent}  value: ${q(a.value)}`);
    if (a.message) lines.push(`${indent}  message: ${q(a.message)}`);
    if (a.help) lines.push(`${indent}  help: ${q(a.help)}`);
  };
  if (rule.attributes.length) {
    lines.push("    attributes:");
    rule.attributes.forEach((a) => emitAction(a, "      ", "attribute"));
  }
  if (rule.linkages.length) {
    lines.push("    linkages:");
    rule.linkages.forEach((l) => emitAction(l, "      ", "linkage"));
  }
  if (rule.nested) {
    lines.push("    nested:", `      type: ${rule.nested.type}`);
    if (rule.nested.attributes.length) {
      lines.push("      attributes:");
      rule.nested.attributes.forEach((a) =>
        emitAction(a, "        ", "attribute"),
      );
    }
    if (rule.nested.items.length) {
      lines.push("      items:");
      rule.nested.items.forEach((i) => emitAction(i, "        ", "item"));
    }
  }
  if (rule.message) lines.push(`  message: ${q(rule.message)}`);
  if (rule.help) lines.push(`  help: ${q(rule.help)}`);
  return lines.join("\n");
}

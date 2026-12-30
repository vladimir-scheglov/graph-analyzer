import { isSeq } from "yaml";
import { deleteSeqItem, type YamlDocument } from "../../yaml/document";
import { noteStructuralMutation } from "../../perf/fast-commit";
import {
  arr,
  str,
  low,
  type DataRuleEffect,
  type DataRuleTarget,
  cleanRql,
} from "./dataRules-model";

/**
 * Перестановка узлов seq без потери комментариев. Конвенция drag как в
 * прежней plain-версии: to — индекс вставки в исходном списке (to>from → to−1).
 */
function moveNode(
  doc: YamlDocument,
  path: (string | number)[],
  from: number,
  to: number,
): void {
  const node = doc.getNode(path);
  if (!isSeq(node)) return;
  const len = node.items.length;
  if (from < 0 || from >= len) return;
  const [item] = node.items.splice(from, 1);
  node.items.splice(
    Math.max(0, Math.min(to > from ? to - 1 : to, node.items.length)),
    0,
    item,
  );
  noteStructuralMutation(doc, path);
}

/** Удаление элементов seq по индексам (по убыванию) с сохранением комментариев остальных. */
function removeItems(
  doc: YamlDocument,
  path: (string | number)[],
  indexes: number[],
): void {
  for (const i of [...indexes].sort((a, b) => b - a)) {
    deleteSeqItem(doc, path, i);
  }
}

const idxOf = (doc: YamlDocument, id: string) =>
  arr(doc.get(["dataRules"])).findIndex((r: any) => str(r?.id) === id);

const scalar = (v: string) => v;

export function uniqueRuleId(seed: string, used: Set<string>): string {
  // DataDefinitionId: max 30 символов (zod) — обрезаем вместе с суффиксом.
  const base =
    str(seed)
      .replace(/[^A-Za-z0-9_]/g, "_")
      .replace(/^\d+/, "")
      .slice(0, 30) || "rule";
  let id = base;
  let n = 2;
  while (used.has(id)) {
    const suffix = `_${n++}`;
    id = base.slice(0, 30 - suffix.length) + suffix;
  }
  used.add(id);
  return id;
}

/* ═══════════ правила ═══════════ */

export interface NewRuleData {
  id?: string;
  name?: string;
  target?: DataRuleTarget;
  entity?: string;
  attribute?: string;
  linkage?: string;
  effect?: DataRuleEffect;
}

export function addRule(doc: YamlDocument, data: NewRuleData = {}): string {
  const list = arr(doc.get(["dataRules"]));
  const used = new Set(list.map((r: any) => str(r?.id)).filter(Boolean));
  const id = uniqueRuleId(data.id || "rule", used);
  const target = data.target ?? "entity";
  const effect = data.effect ?? "hidden";
  const node: Record<string, unknown> = {
    id,
    name: data.name || "Новое правило",
    target,
    condition: true,
    rule: { effect },
  };
  if (target === "linkage") {
    if (data.linkage) node.linkage = data.linkage;
    (node.rule as any).linkages = data.linkage
      ? [{ linkage: data.linkage }]
      : [];
  } else {
    if (data.entity) node.entity = data.entity;
    if (target === "entityAttribute") {
      if (data.attribute) node.attribute = data.attribute;
      (node.rule as any).nested = { type: "table", attributes: [] };
    } else {
      (node.rule as any).attributes = [];
    }
  }
  doc.appendToArray(["dataRules"], node);
  return id;
}

export function removeRule(doc: YamlDocument, id: string): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  const len = arr(doc.get(["dataRules"])).length;
  if (len <= 1) (doc.doc as any).deleteIn(["dataRules"] as any);
  else deleteSeqItem(doc, ["dataRules"], i);
}

export function removeRules(doc: YamlDocument, ids: string[]): number {
  const kill = new Set(ids.map(low));
  const list = arr(doc.get(["dataRules"]));
  const indexes = list
    .map((r: any, i: number) => (kill.has(low(r?.id)) ? i : -1))
    .filter((i: number) => i >= 0);
  if (!indexes.length) return 0;
  if (indexes.length === list.length)
    (doc.doc as any).deleteIn(["dataRules"] as any);
  else removeItems(doc, ["dataRules"], indexes);
  return indexes.length;
}

export function setRuleField(
  doc: YamlDocument,
  id: string,
  field: string,
  value: unknown,
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  if (value === undefined || value === "" || value === null)
    (doc.doc as any).deleteIn(["dataRules", i, field] as any);
  else doc.set(["dataRules", i, field], value);
}

export function setRuleCondition(
  doc: YamlDocument,
  id: string,
  rql: string | boolean,
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  doc.set(
    ["dataRules", i, "condition"],
    typeof rql === "boolean" ? rql : cleanRql(rql),
  );
}

export function setRuleEffect(
  doc: YamlDocument,
  id: string,
  effect: DataRuleEffect,
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  doc.set(["dataRules", i, "rule", "effect"], effect);
  if (effect === "default")
    (doc.doc as any).deleteIn(["dataRules", i, "message"] as any);
  if (effect === "hidden")
    (doc.doc as any).deleteIn(["dataRules", i, "help"] as any);
}

export function setRuleTarget(
  doc: YamlDocument,
  id: string,
  target: DataRuleTarget,
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  const node = arr(doc.get(["dataRules"]))[i] ?? {};
  const rule = node.rule ?? {};
  const b = ["dataRules", i];
  const del = (p: (string | number)[]) => (doc.doc as any).deleteIn(p as any);
  // Точечные правки полей — комментарий самого правила и соседей целы.
  doc.set([...b, "target"], target);
  if (target === "linkage") {
    del([...b, "entity"]);
    del([...b, "attribute"]);
    del([...b, "rule", "attributes"]);
    del([...b, "rule", "nested"]);
    if (!Array.isArray(rule.linkages))
      doc.set([...b, "rule", "linkages"], node.linkage ? [{ linkage: node.linkage }] : []);
  } else if (target === "entityAttribute") {
    del([...b, "linkage"]);
    del([...b, "rule", "linkages"]);
    del([...b, "rule", "attributes"]);
    if (!rule.nested) doc.set([...b, "rule", "nested"], { type: "table", attributes: [] });
  } else {
    del([...b, "attribute"]);
    del([...b, "linkage"]);
    del([...b, "rule", "linkages"]);
    del([...b, "rule", "nested"]);
    if (!Array.isArray(rule.attributes)) doc.set([...b, "rule", "attributes"], []);
  }
}

export function renameRule(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): number {
  const i = idxOf(doc, oldId);
  if (i < 0 || !newId || oldId === newId) return 0;
  doc.set(["dataRules", i, "id"], newId);
  let refs = 0;
  const walk = (node: any, path: (string | number)[]) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((v, k) => walk(v, [...path, k]));
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string" && v === oldId && /rule/i.test(k)) {
        doc.set([...path, k], newId);
        refs++;
      } else walk(v, [...path, k]);
    }
  };
  for (const key of ["uiRules", "actions", "views", "mixins", "accessRules"]) {
    const s = doc.get([key]);
    if (s) walk(s, [key]);
  }
  return refs;
}

export function duplicateRule(doc: YamlDocument, id: string): string | null {
  const list = arr(doc.get(["dataRules"]));
  const src = list.find((r: any) => str(r?.id) === id);
  if (!src) return null;
  const used = new Set(list.map((r: any) => str(r?.id)).filter(Boolean));
  const newId = uniqueRuleId(`${id}_copy`, used);
  doc.appendToArray(["dataRules"], {
    ...src,
    id: newId,
    name: `${str(src.name) || id} (копия)`,
  });
  return newId;
}

/* ═══════════ атрибуты / связи / nested ═══════════ */

type Bucket = "attributes" | "linkages" | "nestedAttr" | "nestedItem";

const bucketPath = (i: number, bucket: Bucket): (string | number)[] => {
  if (bucket === "attributes") return ["dataRules", i, "rule", "attributes"];
  if (bucket === "linkages") return ["dataRules", i, "rule", "linkages"];
  if (bucket === "nestedAttr")
    return ["dataRules", i, "rule", "nested", "attributes"];
  return ["dataRules", i, "rule", "nested", "items"];
};

export function addBucketItem(
  doc: YamlDocument,
  id: string,
  bucket: Bucket,
  key: string,
  value: string,
): number {
  const i = idxOf(doc, id);
  if (i < 0) return -1;
  const p = bucketPath(i, bucket);
  const list = arr(doc.get(p));
  const field =
    bucket === "linkages"
      ? "linkage"
      : bucket === "nestedItem"
        ? "item"
        : "attribute";
  const node: Record<string, unknown> = { [field]: value };
  if (key && key !== field) node[key] = key;
  return doc.appendToArray(p, node);
}

export function setBucketField(
  doc: YamlDocument,
  id: string,
  bucket: Bucket,
  index: number,
  field: string,
  value: unknown,
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  const p = bucketPath(i, bucket);
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length) return;

  let next = value;
  if (field === "constraint" || field === "expression") next = cleanRql(value);
  if (field === "item") {
    const s = str(value).trim();
    next =
      s === "*"
        ? "*"
        : Number.isFinite(Number(s)) && s !== ""
          ? Math.max(0, Math.trunc(Number(s)))
          : undefined;
  }
  if (field === "side") {
    const s = str(value).trim();
    next = s === "1" || s === "2" ? Number(s) : undefined;
  }
  if (field === "min_count" || field === "max_count") {
    const s = str(value).trim();
    const n = Math.max(0, Math.trunc(Number(s)));
    next = s === "" || !Number.isFinite(n) ? undefined : n;
  }

  if (next === undefined || next === "" || next === null)
    (doc.doc as any).deleteIn([...p, index, field] as any);
  else doc.set([...p, index, field], next);
}

export function removeBucketItem(
  doc: YamlDocument,
  id: string,
  bucket: Bucket,
  index: number,
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  const p = bucketPath(i, bucket);
  const list = arr(doc.get(p));
  if (index < 0 || index >= list.length) return;
  if (list.length <= 1) (doc.doc as any).deleteIn(p as any);
  else deleteSeqItem(doc, p, index);
}

export function moveBucketItem(
  doc: YamlDocument,
  id: string,
  bucket: Bucket,
  from: number,
  to: number,
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  const p = bucketPath(i, bucket);
  moveNode(doc, p, from, to);
}

export function ensureNested(
  doc: YamlDocument,
  id: string,
  type: "table" | "array",
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  const cur = doc.get(["dataRules", i, "rule", "nested"]);
  if (cur && typeof cur === "object") {
    doc.set(["dataRules", i, "rule", "nested", "type"], type);
    return;
  }
  doc.set(
    ["dataRules", i, "rule", "nested"],
    type === "table" ? { type, attributes: [] } : { type, items: [] },
  );
}

export function setNestedType(
  doc: YamlDocument,
  id: string,
  type: "table" | "array",
): void {
  const i = idxOf(doc, id);
  if (i < 0) return;
  const p = ["dataRules", i, "rule", "nested"];
  const cur: any = doc.get(p);
  const next: Record<string, unknown> = { type };
  if (type === "table") next.attributes = arr(cur?.attributes);
  else next.items = arr(cur?.items);
  doc.set(p, next);
}

/** Массовое добавление атрибутов: без системных и уже покрытых. */
export function addAllAttributes(
  doc: YamlDocument,
  id: string,
  attrIds: string[],
): number {
  const i = idxOf(doc, id);
  if (i < 0) return 0;
  const p = ["dataRules", i, "rule", "attributes"];
  const list = arr(doc.get(p));
  const have = new Set(list.map((a: any) => low(a?.attribute)));
  const added: any[] = [];
  for (const a of attrIds) {
    const key = low(a);
    if (!key || have.has(key)) continue;
    have.add(key);
    added.push({ attribute: a });
  }
  for (const item of added) doc.appendToArray(p, item);
  return added.length;
}

/** Массовое добавление связей сущности с корректной стороной. */
export function addAllLinkages(
  doc: YamlDocument,
  id: string,
  links: Array<{ id: string; side?: number }>,
): number {
  const i = idxOf(doc, id);
  if (i < 0) return 0;
  const p = ["dataRules", i, "rule", "linkages"];
  const list = arr(doc.get(p));
  const have = new Set(
    list.map((l: any) => `${low(l?.linkage)}#${str(l?.side)}`),
  );
  const added: any[] = [];
  for (const l of links) {
    const key = `${low(l.id)}#${l.side === undefined ? "" : String(l.side)}`;
    if (have.has(key)) continue;
    have.add(key);
    added.push(
      l.side === undefined
        ? { linkage: l.id }
        : { linkage: l.id, side: l.side },
    );
  }
  for (const item of added) doc.appendToArray(p, item);
  return added.length;
}

/** Шаблоны правил: разворачиваются в готовую запись. */
export interface RuleTemplate {
  id: string;
  label: string;
  hint: string;
  effect: DataRuleEffect;
  target: DataRuleTarget;
  condition: string;
  group: string;
}

export const RULE_TEMPLATES: RuleTemplate[] = [
  {
    id: "required-status",
    label: "Обязательные поля в статусе",
    hint: "Поля обязательны, когда объект в определённом статусе",
    effect: "required",
    target: "entity",
    group: "Обязательность",
    condition: "@doc.status = 'IN_PROGRESS'",
  },
  {
    id: "hide-when-closed",
    label: "Скрыть после закрытия",
    hint: "Служебные поля не нужны в закрытом объекте",
    effect: "hidden",
    target: "entity",
    group: "Видимость",
    condition: "@doc.status = 'CLOSED'",
  },
  {
    id: "readonly-non-owner",
    label: "Только владелец редактирует",
    hint: "Чужие объекты доступны только на чтение",
    effect: "readonly",
    target: "entity",
    group: "Доступ",
    condition: "@doc.createdBy != @CurrentUser.id",
  },
  {
    id: "readonly-by-role",
    label: "Чтение для роли",
    hint: "Роль наблюдателя не может менять данные",
    effect: "readonly",
    target: "entity",
    group: "Доступ",
    condition: "hasRole('observer') AND NOT isSuperAdmin()",
  },
  {
    id: "default-now",
    label: "Дата по умолчанию",
    hint: "Подставляет текущую дату при создании",
    effect: "default",
    target: "entity",
    group: "Значения",
    condition: "@doc.id IS NULL",
  },
  {
    id: "allowed-org",
    label: "Фильтр по организации",
    hint: "В справочнике только объекты своей организации",
    effect: "allowed",
    target: "entity",
    group: "Ограничение",
    condition: "true",
  },
  {
    id: "linkage-allowed",
    label: "Ограничить связанные объекты",
    hint: "Связывать можно только активные записи",
    effect: "allowed",
    target: "linkage",
    group: "Ограничение",
    condition: "true",
  },
  {
    id: "table-required",
    label: "Обязательная колонка таблицы",
    hint: "Колонка обязательна в каждой строке",
    effect: "required",
    target: "entityAttribute",
    group: "Вложенные",
    condition: "true",
  },
];

export function applyTemplate(
  doc: YamlDocument,
  ruleId: string,
  tpl: RuleTemplate,
  entity: string,
  attrIds: string[],
): void {
  const i = idxOf(doc, ruleId);
  if (i < 0) return;
  setRuleTarget(doc, ruleId, tpl.target);
  setRuleEffect(doc, ruleId, tpl.effect);
  if (tpl.target !== "linkage" && entity)
    setRuleField(doc, ruleId, "entity", entity);
  setRuleCondition(
    doc,
    ruleId,
    tpl.condition === "true" ? true : tpl.condition,
  );
  if (tpl.target === "entity" && attrIds.length)
    addAllAttributes(doc, ruleId, attrIds);
  if (tpl.effect === "default") {
    const p = ["dataRules", i, "rule", "attributes"];
    if (arr(doc.get(p)).length)
      doc.set([...p, 0, "expression"], "NOW()");
  }
  if (tpl.effect === "allowed") {
    const p = [
      "dataRules",
      i,
      "rule",
      tpl.target === "linkage" ? "linkages" : "attributes",
    ];
    if (arr(doc.get(p)).length)
      doc.set(
        [...p, 0, "constraint"],
        "@doc.organizationId = @CurrentUser.organizationId",
      );
  }
}

export function reorderRules(
  doc: YamlDocument,
  from: number,
  to: number,
): void {
  moveNode(doc, ["dataRules"], from, to);
}

/* ═══════════ библиотека пресетов эффекта ═══════════ */

export type PresetPick =
    | "system" | "readonly" | "reference" | "linkages" | "compatible" | "columns"
    | "first-date" | "first-reference" | "first-string" | "required-in-schema" | "by-type";

export interface PresetParam {
    key: string;
    label: string;
    hint?: string;
    default: string;
    options?: string[];
}

export interface EffectPreset {
    id: string; label: string; hint: string; group: string;
    effect: DataRuleEffect; target: DataRuleTarget;
    condition: string | true;
    pick: PresetPick;
    typeFilter?: string[];
    payload?: "value" | "constraint" | "expression" | "counts";
    payloadText?: string;
    minCount?: string;
    maxCount?: string;
    message?: string; help?: string;
    params?: PresetParam[];
}

const P = (key: string, label: string, def: string, hint?: string, options?: string[]): PresetParam =>
    ({ key, label, default: def, hint, options });

export const EFFECT_PRESETS: EffectPreset[] = [
    /* ── Видимость ── */
    { id: "hide-service", group: "Видимость", label: "Скрыть служебные поля", hint: "Системные атрибуты не показываются в форме объекта", effect: "hidden", target: "entity", condition: true, pick: "system" },
    { id: "hide-status", group: "Видимость", label: "Скрыть в статусе", hint: "Поля скрываются, когда объект в указанном состоянии", effect: "hidden", target: "entity", condition: "@doc.status = '{{status}}'", pick: "compatible", params: [P("status", "Статус", "CLOSED", "Идентификатор статуса жизненного цикла")] },
    { id: "hide-role", group: "Видимость", label: "Скрыть для роли", hint: "Роль не видит поля, суперадмин исключён", effect: "hidden", target: "entity", condition: "hasRole('{{role}}') AND NOT isSuperAdmin()", pick: "compatible", params: [P("role", "Роль", "observer")] },
    { id: "hide-foreign", group: "Видимость", label: "Скрыть у чужих объектов", hint: "Поля видны только владельцу", effect: "hidden", target: "entity", condition: "@doc.createdBy != @CurrentUser.id", pick: "compatible" },
    { id: "hide-weekend", group: "Видимость", label: "Скрыть в выходные", hint: "Поля недоступны вне рабочих дней", effect: "hidden", target: "entity", condition: "@CurrentDayOfWeek IN ('saturday', 'sunday')", pick: "compatible" },
    { id: "hide-empty-trigger", group: "Видимость", label: "Скрыть, пока поле не заполнено", hint: "Зависимые поля появляются после выбора", effect: "hidden", target: "entity", condition: "@doc.{{field}} IS NULL", pick: "compatible", params: [P("field", "Поле-условие", "standardID", "Атрибут, от которого зависит видимость")] },

    /* ── Доступ ── */
    { id: "ro-foreign", group: "Доступ", label: "Запретить правку чужих объектов", hint: "Чужие объекты только на чтение", effect: "readonly", target: "entity", condition: "@doc.createdBy != @CurrentUser.id", pick: "compatible" },
    { id: "ro-foreign-links", group: "Доступ", label: "Запретить правку чужих связей", hint: "Связи чужого объекта нельзя менять", effect: "readonly", target: "entity", condition: "@doc.createdBy != @CurrentUser.id", pick: "linkages" },
    { id: "ro-observer", group: "Доступ", label: "Только чтение для роли", hint: "Наблюдатель не редактирует данные", effect: "readonly", target: "entity", condition: "hasRole('{{role}}') AND NOT isSuperAdmin()", pick: "compatible", params: [P("role", "Роль", "observer")] },
    { id: "ro-closed", group: "Доступ", label: "Заблокировать после закрытия", hint: "Закрытый объект нельзя менять", effect: "readonly", target: "entity", condition: "@doc.status = '{{status}}'", pick: "compatible", params: [P("status", "Финальный статус", "CLOSED")] },
    { id: "ro-closed-links", group: "Доступ", label: "Заблокировать связи после закрытия", hint: "Нельзя менять состав связей закрытого объекта", effect: "readonly", target: "entity", condition: "@doc.status = '{{status}}'", pick: "linkages", params: [P("status", "Финальный статус", "CLOSED")] },
    { id: "ro-other-org", group: "Доступ", label: "Только чтение для чужой организации", hint: "Кросс-организационный доступ на чтение", effect: "readonly", target: "entity", condition: "@doc.organizationId != @CurrentUser.organizationId", pick: "compatible" },
    { id: "ro-outside-hours", group: "Доступ", label: "Правка только в рабочие часы", hint: "Вне окна правка запрещена", effect: "readonly", target: "entity", condition: "NOT (@CurrentTime >= cast('{{from}}', Time) AND @CurrentTime <= cast('{{to}}', Time))", pick: "compatible", params: [P("from", "Начало окна", "09:00"), P("to", "Конец окна", "18:00")] },
    { id: "ro-schema-readonly", group: "Доступ", label: "Зафиксировать поля только на чтение", hint: "Атрибуты, уже помеченные readonly в схеме", effect: "readonly", target: "entity", condition: true, pick: "readonly" },

    /* ── Обязательность ── */
    { id: "req-status", group: "Обязательность", label: "Обязательные поля в статусе", hint: "Поля обязательны на указанном этапе", effect: "required", target: "entity", condition: "@doc.status = '{{status}}'", pick: "compatible", message: "Заполните поле перед продолжением", params: [P("status", "Статус", "IN_PROGRESS")] },
    { id: "req-on-close", group: "Обязательность", label: "Обязательные при закрытии", hint: "Нельзя закрыть объект с пустыми полями", effect: "required", target: "entity", condition: "@doc.status = '{{status}}'", pick: "compatible", message: "Заполните обязательные данные перед закрытием", params: [P("status", "Финальный статус", "CLOSED")] },
    { id: "req-trigger", group: "Обязательность", label: "Обязательно при значении поля", hint: "Каскадная обязательность", effect: "required", target: "entity", condition: "@doc.{{field}} = '{{value}}'", pick: "compatible", message: "Поле обязательно при выбранном значении", params: [P("field", "Поле-условие", "type"), P("value", "Значение", "manual")] },
    { id: "req-when-filled", group: "Обязательность", label: "Обязательно, если поле заполнено", hint: "Одно поле требует другое", effect: "required", target: "entity", condition: "@doc.{{field}} IS NOT NULL", pick: "compatible", message: "Заполните связанные данные", params: [P("field", "Поле-условие", "standardID")] },
    { id: "req-overdue", group: "Обязательность", label: "Обязательно после срока", hint: "Просроченный объект требует пояснения", effect: "required", target: "entity", condition: "@doc.{{dateField}} < @CurrentDate", pick: "compatible", message: "Укажите причину просрочки", params: [P("dateField", "Поле даты", "dueDate")] },
    { id: "req-schema", group: "Обязательность", label: "Усилить обязательность из схемы", hint: "Атрибуты с constraint required в схеме", effect: "required", target: "entity", condition: "@doc.status != '{{status}}'", pick: "required-in-schema", params: [P("status", "Статус-исключение", "DRAFT")] },

    /* ── Значения по умолчанию ── */
    { id: "def-now", group: "Значения", label: "Дата при создании", hint: "Первое поле даты заполняется текущим моментом", effect: "default", target: "entity", condition: "@doc.id IS NULL", pick: "first-date", payload: "expression", payloadText: "NOW()" },
    { id: "def-user", group: "Значения", label: "Владелец — текущий пользователь", hint: "Первая ссылка заполняется текущим пользователем", effect: "default", target: "entity", condition: "@doc.id IS NULL", pick: "first-reference", payload: "expression", payloadText: "@CurrentUser.id" },
    { id: "def-org", group: "Значения", label: "Организация пользователя", hint: "Поле организации подставляется автоматически", effect: "default", target: "entity", condition: "@doc.id IS NULL", pick: "by-type", typeFilter: ["Uuid", "Reference"], payload: "expression", payloadText: "@CurrentUser.organizationId" },
    { id: "def-static", group: "Значения", label: "Фиксированное значение", hint: "Статическое значение для текстовых полей", effect: "default", target: "entity", condition: "@doc.id IS NULL", pick: "first-string", payload: "value", payloadText: "{{value}}", params: [P("value", "Значение", "DRAFT")] },
    { id: "def-uuid", group: "Значения", label: "Сгенерировать UUID", hint: "Уникальный идентификатор при создании", effect: "default", target: "entity", condition: "@doc.id IS NULL", pick: "by-type", typeFilter: ["Uuid"], payload: "expression", payloadText: "gen_random_uuid()" },
    { id: "def-from-dict", group: "Значения", label: "Значение из справочника", hint: "Один объект справочника по условию", effect: "default", target: "entity", condition: "@doc.id IS NULL", pick: "first-reference", payload: "expression", payloadText: "SELECT @x.id\nFROM('current', @{{entity}}, @x)\nWHERE @x.{{field}} = '{{value}}'\nLIMIT 1", params: [P("entity", "Сущность справочника", "Scale"), P("field", "Поле фильтра", "type"), P("value", "Значение", "57580_base")] },

    /* ── Ограничение значений ── */
    { id: "allow-org", group: "Ограничение", label: "Справочник своей организации", hint: "В ссылочных полях только объекты своей организации", effect: "allowed", target: "entity", condition: true, pick: "reference", payload: "constraint", payloadText: "@item.organizationId = @CurrentUser.organizationId", message: "Выбрано недопустимое значение", help: "Доступны объекты вашей организации" },
    { id: "allow-active", group: "Ограничение", label: "Только активные в справочнике", hint: "Закрытые объекты недоступны для выбора", effect: "allowed", target: "entity", condition: true, pick: "reference", payload: "constraint", payloadText: "@item.status != '{{status}}'", message: "Объект недоступен для выбора", params: [P("status", "Исключаемый статус", "CLOSED")] },
    { id: "allow-cascade", group: "Ограничение", label: "Каскадный справочник", hint: "Версия стандарта зависит от выбранного стандарта", effect: "allowed", target: "entity", condition: true, pick: "reference", payload: "constraint", payloadText: "@item.{{parentField}} = @doc.{{sourceField}}", message: "Значение не соответствует выбранному родителю", help: "Сначала выберите родительский объект", params: [P("parentField", "Поле связи в справочнике", "standardID"), P("sourceField", "Поле в текущем объекте", "standardID")] },
    { id: "allow-by-type", group: "Ограничение", label: "Справочник по типу", hint: "Только объекты определённого вида", effect: "allowed", target: "entity", condition: true, pick: "reference", payload: "constraint", payloadText: "@item.{{field}} = '{{value}}'", message: "Выбрано недопустимое значение", params: [P("field", "Поле типа", "type"), P("value", "Значение", "57580_base")] },
    { id: "allow-by-query", group: "Ограничение", label: "Справочник запросом по связи", hint: "Набор значений через транзитивную связь", effect: "allowed", target: "entity", condition: true, pick: "reference", payload: "expression", payloadText: "SELECT array_agg(@t.id)\nFROM('{{domain}}', @{{source}}, @s)\nJOIN('{{domain}}', @{{linkage}}, @l, on(eq(@l.side1, @s.id)))\nJOIN('{{domain}}', @{{targetEntity}}, @t, on(eq(@t.id, @l.side2)))\nWHERE @s.id = @doc.{{sourceField}}", message: "Выбрано недопустимое значение", params: [P("domain", "Домен", "current"), P("source", "Исходная сущность", "Standard"), P("linkage", "Связь", "Standard_StandardVersion"), P("targetEntity", "Целевая сущность", "StandardVersion"), P("sourceField", "Поле в объекте", "standardID")] },
    { id: "allow-links-active", group: "Ограничение", label: "Связывать только активные", hint: "Закрытые объекты нельзя присоединить", effect: "allowed", target: "entity", condition: true, pick: "linkages", payload: "constraint", payloadText: "@item.status != '{{status}}'", message: "Объект недоступен для связывания", params: [P("status", "Исключаемый статус", "CLOSED")] },
    { id: "allow-links-count", group: "Ограничение", label: "Ограничить число связей", hint: "Минимум и максимум связанных объектов", effect: "allowed", target: "entity", condition: true, pick: "linkages", payload: "counts", minCount: "{{min}}", maxCount: "{{max}}", message: "Недопустимое количество связей", params: [P("min", "Минимум", "1"), P("max", "Максимум", "5")] },
    { id: "allow-links-org", group: "Ограничение", label: "Связи своей организации", hint: "Нельзя связать объект чужой организации", effect: "allowed", target: "entity", condition: true, pick: "linkages", payload: "constraint", payloadText: "@item.organizationId = @CurrentUser.organizationId", message: "Объект другой организации" },

    /* ── Вложенные ── */
    { id: "nest-req-col", group: "Вложенные", label: "Обязательные колонки таблицы", hint: "Колонки обязательны в каждой строке", effect: "required", target: "entityAttribute", condition: true, pick: "columns", message: "Заполните колонку" },
    { id: "nest-ro-col", group: "Вложенные", label: "Колонки только на чтение", hint: "Значения колонок нельзя менять", effect: "readonly", target: "entityAttribute", condition: "@doc.status = '{{status}}'", pick: "columns", params: [P("status", "Статус", "CLOSED")] },
    { id: "nest-hide-col", group: "Вложенные", label: "Скрыть колонки таблицы", hint: "Служебные колонки не показываются", effect: "hidden", target: "entityAttribute", condition: true, pick: "columns" },
];

const DATE_TYPES = new Set(["Date", "Time", "Timestamp"]);
const STRING_TYPES = new Set(["String", "Text", "RichText"]);

export function fillParams(text: string, values: Record<string, string>): string {
    return String(text ?? "").replace(/\{\{(\w+)\}\}/g, (_m, k: string) => values[k] ?? "");
}

export function presetDefaults(preset: EffectPreset): Record<string, string> {
    const out: Record<string, string> = {};
    for (const p of preset.params ?? []) out[p.key] = p.default;
    return out;
}

export interface PresetPlan {
    attributes: string[];
    linkages: Array<{ id: string; side?: number }>;
    payloadField?: "value" | "constraint" | "expression";
    payloadText?: string;
    minCount?: number;
    maxCount?: number;
    warning?: string;
}

export function planPreset(
    preset: EffectPreset,
    attrs: Array<{ id: string; dataType: string; system: boolean; readonly: boolean; required?: boolean }>,
    links: Array<{ id: string; side1: string; side2: string; symmetric: boolean }>,
    ruleEntity: string,
    excluded: Set<string>,
    values: Record<string, string> = {},
): PresetPlan {
    const v = { ...presetDefaults(preset), ...values };
    const ok = (a: { id: string; dataType: string }) => !excluded.has(a.dataType);
    const local = (r: string) => (r.includes("/") ? r.slice(r.indexOf("/") + 1) : r).toLowerCase();
    let attributes: string[] = [];
    let linkages: Array<{ id: string; side?: number }> = [];
    let warning: string | undefined;

    switch (preset.pick) {
        case "system":
            attributes = attrs.filter((a) => a.system && a.id !== "organizationId" && ok(a)).map((a) => a.id);
            if (!attributes.length) warning = "Нет служебных атрибутов, совместимых с эффектом";
            break;
        case "readonly":
            attributes = attrs.filter((a) => a.readonly && ok(a)).map((a) => a.id);
            if (!attributes.length) warning = "В схеме нет атрибутов с признаком «только чтение»";
            break;
        case "required-in-schema":
            attributes = attrs.filter((a) => a.required && !a.system && ok(a)).map((a) => a.id);
            if (!attributes.length) warning = "В схеме нет обязательных атрибутов";
            break;
        case "reference":
            attributes = attrs.filter((a) => a.dataType === "Reference" && ok(a)).map((a) => a.id);
            if (!attributes.length) warning = "У сущности нет ссылочных атрибутов";
            break;
        case "first-reference": {
            const hit = attrs.find((a) => a.dataType === "Reference" && ok(a));
            attributes = hit ? [hit.id] : [];
            if (!hit) warning = "Нет ссылочного атрибута";
            break;
        }
        case "first-string": {
            const hit = attrs.find((a) => STRING_TYPES.has(a.dataType) && ok(a));
            attributes = hit ? [hit.id] : [];
            if (!hit) warning = "Нет текстового атрибута";
            break;
        }
        case "by-type": {
            const set = new Set(preset.typeFilter ?? []);
            attributes = attrs.filter((a) => set.has(a.dataType) && ok(a)).map((a) => a.id);
            if (!attributes.length) warning = `Нет атрибутов типа ${(preset.typeFilter ?? []).join(" / ")}`;
            break;
        }
        case "compatible":
            attributes = attrs.filter((a) => !a.system && ok(a)).map((a) => a.id);
            if (!attributes.length) warning = "Нет атрибутов, совместимых с эффектом";
            break;
        case "columns":
            attributes = attrs.filter(ok).map((a) => a.id);
            if (!attributes.length) warning = "Выберите атрибут Table или Array на вкладке «Основное» — колонки берутся из его типа";
            break;
        case "first-date": {
            const hit = attrs.find((a) => DATE_TYPES.has(a.dataType) && ok(a));
            attributes = hit ? [hit.id] : [];
            if (!hit) warning = "Нет атрибута типа Дата / Время / Дата-время";
            break;
        }
        case "linkages":
            linkages = links.flatMap((l) => {
                if (l.symmetric) return [{ id: l.id, side: 1 }, { id: l.id, side: 2 }];
                if (local(l.side1) === local(ruleEntity)) return [{ id: l.id, side: 1 }];
                if (local(l.side2) === local(ruleEntity)) return [{ id: l.id, side: 2 }];
                return [{ id: l.id }];
            });
            if (!linkages.length) warning = "Сущность не участвует ни в одной связи";
            break;
    }

    const plan: PresetPlan = { attributes, linkages, warning };
    if (preset.payload === "counts") {
        const mn = Number(fillParams(preset.minCount ?? "", v));
        const mx = Number(fillParams(preset.maxCount ?? "", v));
        if (Number.isFinite(mn)) plan.minCount = Math.max(0, Math.trunc(mn));
        if (Number.isFinite(mx)) plan.maxCount = Math.max(0, Math.trunc(mx));
    } else if (preset.payload) {
        plan.payloadField = preset.payload;
        plan.payloadText = fillParams(preset.payloadText ?? "", v);
    }
    return plan;
}

export function presetYaml(preset: EffectPreset, plan: PresetPlan, entity: string, values: Record<string, string> = {}): string {
    const v = { ...presetDefaults(preset), ...values };
    const cond = typeof preset.condition === "string" ? fillParams(preset.condition, v) : null;
    const lines: string[] = ["- id: <правило>", `  name: ${preset.label}`, `  target: ${preset.target}`, `  entity: ${entity || "<сущность>"}`];
    lines.push(cond ? `  condition: !rql ${cond}` : "  condition: true");
    lines.push("  rule:", `    effect: ${preset.effect}`);
    const payload = (indent: string) => {
        if (plan.payloadField && plan.payloadText) {
            const text = plan.payloadText;
            if (plan.payloadField === "value") lines.push(`${indent}  value: ${text}`);
            else if (text.includes("\n")) {
                lines.push(`${indent}  ${plan.payloadField}: !rql |`);
                text.split("\n").forEach((l) => lines.push(`${indent}    ${l}`));
            } else lines.push(`${indent}  ${plan.payloadField}: !rql ${text}`);
        }
        if (plan.minCount !== undefined) lines.push(`${indent}  min_count: ${plan.minCount}`);
        if (plan.maxCount !== undefined) lines.push(`${indent}  max_count: ${plan.maxCount}`);
        if (preset.message) lines.push(`${indent}  message: ${preset.message}`);
        if (preset.help) lines.push(`${indent}  help: ${preset.help}`);
    };
    if (plan.attributes.length) {
        lines.push("    attributes:");
        plan.attributes.slice(0, 6).forEach((a) => { lines.push(`      - attribute: ${a}`); payload("      "); });
        if (plan.attributes.length > 6) lines.push(`      # …ещё ${plan.attributes.length - 6}`);
    }
    if (plan.linkages.length) {
        lines.push("    linkages:");
        plan.linkages.slice(0, 6).forEach((l) => { lines.push(`      - linkage: ${l.id}`); if (l.side) lines.push(`        side: ${l.side}`); payload("      "); });
        if (plan.linkages.length > 6) lines.push(`      # …ещё ${plan.linkages.length - 6}`);
    }
    return lines.join("\n");
}

export function applyEffectPreset(doc: YamlDocument, ruleId: string, preset: EffectPreset, plan: PresetPlan, values: Record<string, string> = {}): number {
    const i = idxOf(doc, ruleId);
    if (i < 0) return 0;
    const v = { ...presetDefaults(preset), ...values };
    setRuleTarget(doc, ruleId, preset.target);
    setRuleEffect(doc, ruleId, preset.effect);
    setRuleCondition(doc, ruleId, typeof preset.condition === "string" ? fillParams(preset.condition, v) : true);
    if (preset.message) setRuleField(doc, ruleId, "message", preset.message);
    if (preset.help) setRuleField(doc, ruleId, "help", preset.help);
    let n = 0;
    if (plan.attributes.length) n += addAllAttributes(doc, ruleId, plan.attributes);
    if (plan.linkages.length) n += addAllLinkages(doc, ruleId, plan.linkages);
    for (const bucket of ["attributes", "linkages"] as const) {
        const p = ["dataRules", i, "rule", bucket];
        const list = arr(doc.get(p));
        // Точечная запись полей в каждую строку — комментарии строк целы.
        for (let k = 0; k < list.length; k++) {
            if (plan.payloadField && plan.payloadText)
                doc.set(
                    [...p, k, plan.payloadField],
                    plan.payloadField === "value" ? plan.payloadText : cleanRql(plan.payloadText),
                );
            if (plan.minCount !== undefined) doc.set([...p, k, "min_count"], plan.minCount);
            if (plan.maxCount !== undefined) doc.set([...p, k, "max_count"], plan.maxCount);
        }
    }
    return n;
}

/** Рекомендация стороны: сущность правила почти всегда на своей стороне связи. */
export function recommendSide(
  ruleEntity: string,
  link: { side1: string; side2: string; symmetric: boolean } | undefined,
): { side: 1 | 2 | null; reason: string } {
  if (!link) return { side: null, reason: "Связь не выбрана" };
  const local = (r: string) =>
    (r.includes("/") ? r.slice(r.indexOf("/") + 1) : r).toLowerCase();
  const me = local(ruleEntity);
  if (!me) return { side: null, reason: "У правила не задана сущность" };
  const on1 = local(link.side1) === me;
  const on2 = local(link.side2) === me;
  if (link.symmetric)
    return {
      side: null,
      reason: "Симметричная связь — сторону нужно выбрать вручную",
    };
  if (on1 && !on2)
    return {
      side: 1,
      reason: `Сущность правила «${ruleEntity}» стоит на стороне 1`,
    };
  if (on2 && !on1)
    return {
      side: 2,
      reason: `Сущность правила «${ruleEntity}» стоит на стороне 2`,
    };
  if (on1 && on2)
    return {
      side: null,
      reason: "Сущность на обеих сторонах — выберите вручную",
    };
  return { side: null, reason: "Сущность правила не участвует в этой связи" };
}
export interface SectionSnapshot {
  path: (string | number)[];
  value: unknown;
}

export function snapshotSection(
  doc: YamlDocument,
  path: (string | number)[],
): SectionSnapshot {
  const raw = doc.get(path);
  return {
    path,
    value: raw === undefined ? undefined : JSON.parse(JSON.stringify(raw)),
  };
}

export function restoreSection(doc: YamlDocument, snap: SectionSnapshot): void {
  if (snap.value === undefined) (doc.doc as any).deleteIn(snap.path as any);
  else doc.set(snap.path, snap.value);
}
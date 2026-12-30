import { isMap, isScalar, isSeq, Scalar } from "yaml";
import { deleteSeqItem, type YamlDocument, type YamlPath } from "../../yaml/document";
import { getAvailableConstraints } from "../../model/compat-tables";
import { refRewriter, rewriteKeyRefs } from "../rename-refs";
import { noteStructuralMutation } from "../../perf/fast-commit";
import { escapeRegExp, uniqueId } from "./entity-utils";
import type { AttributeSchema } from "../../types";

export type AttributeOwnerType = "entity" | "linkage";

// ============ Надёжный push в seq (нормализует null/скаляр) ============
function push(doc: YamlDocument, path: YamlPath, item: unknown): number {
  let node = doc.getNode(path);
  if (node !== undefined && !isSeq(node)) {
    doc.set(path, []);
    node = doc.getNode(path);
  }
  const i = isSeq(node) ? node.items.length : 0;
  doc.set([...path, i], item);
  return i;
}

/** Перестановка узлов seq без потери комментариев. */
function moveNode(
  doc: YamlDocument,
  path: YamlPath,
  from: number,
  to: number,
): void {
  const node = doc.getNode(path);
  if (!isSeq(node)) return;
  const len = node.items.length;
  if (from < 0 || from >= len || to < 0 || to >= len || from === to) return;
  const [item] = node.items.splice(from, 1);
  node.items.splice(to, 0, item);
  noteStructuralMutation(doc, path);
}

// ============ Поиск локаций (по сырым YAML-узлам) ============
function findIndexById(doc: YamlDocument, section: string, id: string): number {
  if (!id) return -1;
  const node = doc.getNode([section]);
  if (!isSeq(node)) return -1;
  for (let i = 0; i < node.items.length; i++) {
    const item = node.items[i];
    if (!isMap(item)) continue;
    const idNode = item.get("id", true);
    if (isScalar(idNode) && idNode.value === id) return i;
  }
  return -1;
}

export function findEntityIndex(doc: YamlDocument, entityId: string): number {
  return findIndexById(doc, "entities", entityId);
}

export function findLinkageIndex(doc: YamlDocument, linkageId: string): number {
  return findIndexById(doc, "linkages", linkageId);
}

export function findOwnerAttrLocation(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
): readonly (string | number)[] | null {
  if (!attrId) return null;
  const section = ownerType === "entity" ? "entities" : "linkages";
  const idx = findIndexById(doc, section, ownerId);
  if (idx < 0) return null;
  const attrs = doc.getNode([section, idx, "attributes"]);
  if (!isSeq(attrs)) return null;
  for (let i = 0; i < attrs.items.length; i++) {
    const item = attrs.items[i];
    if (!isMap(item)) continue;
    const idNode = item.get("id", true);
    if (isScalar(idNode) && idNode.value === attrId) {
      return [section, idx, "attributes", i];
    }
  }
  return null;
}

function ownerBase(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
): YamlPath | null {
  const section = ownerType === "entity" ? "entities" : "linkages";
  const idx = findIndexById(doc, section, ownerId);
  return idx < 0 ? null : [section, idx];
}

// ============ Сущности ============
export function addEntity(
  doc: YamlDocument,
  data: {
    id: string;
    name?: string;
    description?: string;
    inherits?: string | null;
    kind?: string;
    label?: string;
    attributes?: Array<Record<string, unknown>>;
  },
): void {
  const plain = {
    id: data.id,
    ...(data.name ? { name: data.name } : {}),
    ...(data.description ? { description: data.description } : {}),
    ...(data.label ? { label: data.label } : {}),
    ...(data.kind && data.kind !== "regular" ? { kind: data.kind } : {}),
    ...(data.inherits ? { inherits: data.inherits } : {}),
    attributes: data.attributes ?? [],
  };

  const node = {
    ...plain,
    attributes: Array.isArray((plain as any).attributes)
      ? (plain as any).attributes
      : [],
  };

  push(doc, ["entities"], node);
}

export function updateEntityField(
  doc: YamlDocument,
  entityId: string,
  field: string,
  value: unknown,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(["entities", idx, field] as any);
  } else {
    doc.set(["entities", idx, field], value);
  }
}

export function setEntityGraphColor(
  doc: YamlDocument,
  entityId: string,
  color: string | undefined,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  if (!color) doc.doc.deleteIn(["entities", idx, "graphView"] as any);
  else doc.set(["entities", idx, "graphView"], { iconColor: color });
}

export function duplicateEntity(
  doc: YamlDocument,
  entityId: string,
): string | null {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return null;
  const plain = doc.get(["entities", idx]) as
    | Record<string, unknown>
    | undefined;
  if (!plain) return null;
  const existing = new Set(
    ((doc.get(["entities"]) as any[]) ?? []).map((e) => e?.id).filter(Boolean),
  );
  const newId = uniqueId((entityId + "Copy").slice(0, 30), existing);
  const copy = JSON.parse(JSON.stringify(plain));
  copy.id = newId;
  if (copy.name) copy.name = String(copy.name) + " (копия)";
  push(doc, ["entities"], copy);
  return newId;
}

export function deleteEntity(doc: YamlDocument, entityId: string): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  doc.doc.deleteIn(["entities", idx] as any);
}

// ============ Атрибуты ============
export interface NewAttributeData {
  id: string;
  dataType: string;
  name?: string;
  description?: string;
  required?: boolean;
  readonly?: boolean;
  entity?: string;
  item?: { dataType: string; entity?: string };
}

function buildAttribute(data: NewAttributeData): Record<string, unknown> {
  return {
    id: data.id,
    dataType: data.dataType,
    ...(data.name ? { name: data.name } : {}),
    ...(data.description ? { description: data.description } : {}),
    ...(data.readonly ? { readonly: true } : {}),
    ...(data.entity ? { entity: data.entity } : {}),
    ...(data.item ? { item: data.item } : {}),
    ...(data.required ? { constraints: [{ kind: "required" }] } : {}),
  };
}

export function addAttribute(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  data: NewAttributeData,
): void {
  const base = ownerBase(doc, ownerType, ownerId);
  if (!base) return;
  push(doc, [...base, "attributes"], buildAttribute(data));
}

export function addAttributesBatch(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  items: NewAttributeData[],
): void {
  const base = ownerBase(doc, ownerType, ownerId);
  if (!base) return;
  for (const data of items)
    push(doc, [...base, "attributes"], buildAttribute(data));
}

export function updateAttributePath(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  subPath: readonly (string | number)[],
  value: unknown,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn([...loc, ...subPath] as any);
  } else {
    doc.set([...loc, ...subPath], value);
  }
}

/** Переименование атрибута + обновление ссылок внутри сущности. */
/**
 * Переименование атрибута с обновлением ссылок: sorting/projection/searching/
 * label/identification/reconciliation своей сущности, виджеты/колонки/фильтры
 * представлений этой сущности (включая вложенные карточки), dataRules, actions,
 * prefixRules всех атрибутов (локальные и «Сущность.атрибут»).
 */
export function renameAttribute(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  oldId: string,
  newId: string,
): void {
  if (oldId === newId) return;
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, oldId);
  if (!loc) return;
  doc.set([...loc, "id"], newId);

  const domainId = String(doc.get(["id"]) ?? "");
  const ownerFq = `${domainId}/${ownerId}`.toLowerCase();
  const isOwner = (ref: unknown): boolean =>
    typeof ref === "string" &&
    (ref === ownerId || ref.toLowerCase() === ownerFq);
  const dottedOld = `${ownerId}.${oldId}`;
  const dottedOldFq = `${ownerFq}.${oldId.toLowerCase()}`;
  const fixDotted = (v: string): string | null => {
    if (v === dottedOld) return `${ownerId}.${newId}`;
    if (v.toLowerCase() === dottedOldFq) return `${domainId}/${ownerId}.${newId}`;
    return null;
  };
  const anyList = (v: unknown): any[] => (Array.isArray(v) ? v : []);

  if (ownerType === "entity") {
    const eIdx = findEntityIndex(doc, ownerId);
    const entity = doc.get(["entities", eIdx]) as any;
    if (entity) {
      anyList(entity.sorting).forEach((rule: any, ri: number) => {
        anyList(rule.by).forEach((b: any, bi: number) => {
          if (b?.attribute === oldId)
            doc.set(["entities", eIdx, "sorting", ri, "by", bi, "attribute"], newId);
        });
      });
      (["projection", "searching"] as const).forEach((field) => {
        anyList(entity[field]).forEach((p: any, pi: number) => {
          if (p?.attribute === oldId)
            doc.set(["entities", eIdx, field, pi, "attribute"], newId);
        });
      });
      if (typeof entity.label === "string" && entity.label.includes(`{${oldId}}`)) {
        doc.set(
          ["entities", eIdx, "label"],
          entity.label.replace(
            new RegExp(`\\{${escapeRegExp(oldId)}\\}`, "g"),
            `{${newId}}`,
          ),
        );
      }
      // identification: узлы rule (attribute / or / and) рекурсивно
      const walkNodes = (nodes: any[], path: YamlPath): void => {
        nodes.forEach((n, i) => {
          if (n?.attribute === oldId) doc.set([...path, i, "attribute"], newId);
          if (Array.isArray(n?.or)) walkNodes(n.or, [...path, i, "or"]);
          if (Array.isArray(n?.and)) walkNodes(n.and, [...path, i, "and"]);
        });
      };
      anyList(entity.identification).forEach((r: any, ri: number) => {
        if (Array.isArray(r?.rule))
          walkNodes(r.rule, ["entities", eIdx, "identification", ri, "rule"]);
      });
      // reconciliation
      anyList(entity.reconciliation).forEach((r: any, ri: number) => {
        if (r?.attribute === oldId)
          doc.set(["entities", eIdx, "reconciliation", ri, "attribute"], newId);
      });
    }
  }

  // prefixRules всех атрибутов сущностей и связей:
  // attribute — локальная ссылка своего владельца; source.key/value —
  // локальные при source.entity = владелец, либо форма «Сущность.атрибут».
  for (const sec of ["entities", "linkages"] as const) {
    const secOwner: AttributeOwnerType = sec === "entities" ? "entity" : "linkage";
    anyList(doc.get([sec])).forEach((o: any, oi: number) => {
      const ownOwner = secOwner === ownerType && String(o?.id) === ownerId;
      anyList(o?.attributes).forEach((a: any, ai: number) => {
        anyList(a?.prefixRules).forEach((r: any, ri: number) => {
          const p: YamlPath = [sec, oi, "attributes", ai, "prefixRules", ri];
          if (ownOwner && r?.attribute === oldId) doc.set([...p, "attribute"], newId);
          if (isOwner(r?.source?.entity)) {
            if (r?.source?.key === oldId) doc.set([...p, "source", "key"], newId);
            if (r?.source?.value === oldId) doc.set([...p, "source", "value"], newId);
          }
          for (const k of ["key", "value"] as const) {
            const v = r?.source?.[k];
            if (typeof v !== "string") continue;
            const next = fixDotted(v);
            if (next !== null) doc.set([...p, "source", k], next);
          }
        });
      });
    });
  }

  // Представления этой сущности (включая вложенные карточки): виджеты-атрибуты,
  // колонки таблицы, фильтры. Атрибуты linkage-виджетов не трогаем.
  const fixViewAttrs = (v: any, path: YamlPath, inherited: unknown): void => {
    if (!v || typeof v !== "object") return;
    const effEntity = v.entity ?? v.source?.entity ?? inherited;
    if (isOwner(effEntity)) {
      anyList(v.widgets).forEach((w: any, wi: number) => {
        if (w?.type === "attribute" && w?.attribute === oldId)
          doc.set([...path, "widgets", wi, "attribute"], newId);
      });
      anyList(v.table?.columns).forEach((c: any, ci: number) => {
        if (c?.attribute === oldId)
          doc.set([...path, "table", "columns", ci, "attribute"], newId);
      });
      anyList(v.table?.filter?.attributes?.use).forEach((u: any, ui: number) => {
        if (u?.attribute === oldId)
          doc.set([...path, "table", "filter", "attributes", "use", ui, "attribute"], newId);
      });
    }
    anyList(v.views).forEach((inner: any, ii: number) =>
      fixViewAttrs(inner, [...path, "views", ii], effEntity));
  };
  anyList(doc.get(["views"])).forEach((v, vi) => fixViewAttrs(v, ["views", vi], undefined));

  // dataRules этой сущности: attribute (entityAttribute), rule.attributes,
  // rule.nested.attributes
  anyList(doc.get(["dataRules"])).forEach((r: any, ri: number) => {
    if (!isOwner(r?.entity)) return;
    if (r?.attribute === oldId) doc.set(["dataRules", ri, "attribute"], newId);
    for (const p of [
      ["dataRules", ri, "rule", "attributes"],
      ["dataRules", ri, "rule", "nested", "attributes"],
    ] as YamlPath[]) {
      anyList(doc.get(p)).forEach((x: any, xi: number) => {
        if (x?.attribute === oldId) doc.set([...p, xi, "attribute"], newId);
      });
    }
  });

  // actions этой сущности: values, attributes.use, attribute (open_list)
  anyList(doc.get(["actions"])).forEach((a: any, ai: number) => {
    if (!isOwner(a?.entity)) return;
    if (a?.attribute === oldId) doc.set(["actions", ai, "attribute"], newId);
    anyList(a?.values).forEach((v: any, vi: number) => {
      if (v?.attribute === oldId)
        doc.set(["actions", ai, "values", vi, "attribute"], newId);
    });
    anyList(a?.attributes?.use).forEach((u: any, ui: number) => {
      if (u?.attribute === oldId)
        doc.set(["actions", ai, "attributes", "use", ui, "attribute"], newId);
    });
  });
}

export function deleteAttribute(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  doc.doc.deleteIn(loc as any);
}

export function deleteAttributesBatch(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrIds: string[],
): void {
  // удаляем с конца, чтобы индексы не сдвигались
  const base = ownerBase(doc, ownerType, ownerId);
  if (!base) return;
  const node = doc.getNode([...base, "attributes"]);
  if (!isSeq(node)) return;
  const indexes: number[] = [];
  node.items.forEach((item, i) => {
    if (!isMap(item)) return;
    const idNode = item.get("id", true);
    if (isScalar(idNode) && attrIds.includes(String(idNode.value)))
      indexes.push(i);
  });
  indexes.sort((a, b) => b - a).forEach((i) => node.items.splice(i, 1));
  if (indexes.length) noteStructuralMutation(doc, [...base, "attributes"]);
}

export function duplicateAttribute(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
): string | null {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return null;
  const plain = doc.get(loc) as Record<string, unknown> | undefined;
  if (!plain) return null;
  const base = ownerBase(doc, ownerType, ownerId);
  if (!base) return null;
  const existing = new Set(
    ((doc.get([...base, "attributes"]) as any[]) ?? [])
      .map((a) => a?.id)
      .filter(Boolean),
  );
  const newId = uniqueId((attrId + "Copy").slice(0, 30), existing);
  const copy = JSON.parse(JSON.stringify(plain));
  copy.id = newId;
  if (copy.name) copy.name = String(copy.name) + " (копия)";
  push(doc, [...base, "attributes"], copy);
  return newId;
}

export function moveAttribute(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  from: number,
  to: number,
): void {
  const base = ownerBase(doc, ownerType, ownerId);
  if (!base) return;
  moveNode(doc, [...base, "attributes"], from, to);
}

// Совместимость полей атрибута с типом (docs/zod.js: AttributeBase,
// DataTypeDefault, BaseAttributeTypes). Общие поля есть у всех типов;
// default — у типов с DataTypeDefault и у пользовательских (CustomDataTypeRef).
const ATTR_COMMON_FIELDS = ["name", "description", "readonly", "inheritedFrom", "generator"];
const ATTR_DEFAULT_TYPES = new Set([
  "Bool", "CIDR", "Date", "Decimal", "Float", "Integer", "IpAddress", "MAC",
  "String", "Text", "Time", "Timestamp", "TimestampRange", "Url", "URL",
  "Counter", "Uuid", "EnumSet", "Array", "KeyValue", "RQL",
]);
const ATTR_BASE_TYPES = new Set([
  ...ATTR_DEFAULT_TYPES,
  "Attachment", "Automation", "Calculation", "Configuration", "Reference",
  "Identifier", "Variable",
]);
const ATTR_TYPE_FIELDS: Record<string, string[]> = {
  Identifier: ["sequence", "template", "segmentation", "defaultPrefix", "prefixRules", "incrementTemplate"],
  Reference: ["entity"],
  Array: ["item"],
  Text: ["comments"],
  EnumSet: ["enum"],
  Calculation: ["calculation"],
};

/**
 * Смена типа: совместимые поля переносятся (нумерация Identifier, entity
 * Reference, item Array и т.д.), несовместимые удаляются точечно — комментарий
 * атрибута и порядок остальных полей сохраняются.
 */
export function changeAttributeType(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  newType: string,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  const plain = doc.get(loc) as any;
  if (!plain || plain.dataType === newType) return;

  const keep = new Set(["id", "dataType", "constraints", ...ATTR_COMMON_FIELDS]);
  // Пользовательский тип (FQID/локальная ссылка) тоже допускает default.
  if (ATTR_DEFAULT_TYPES.has(newType) || !ATTR_BASE_TYPES.has(newType))
    keep.add("default");
  for (const f of ATTR_TYPE_FIELDS[newType] ?? []) keep.add(f);
  // searchable — только у атрибутов связей (LinkageAttributeList в zod).
  if (ownerType === "linkage") keep.add("searchable");

  doc.set([...loc, "dataType"], newType);

  // Ограничения: несовместимые kind удаляем по индексу, пустой список убираем.
  const allowed = new Set(getAvailableConstraints(newType as any));
  const cons: any[] = Array.isArray(plain.constraints) ? plain.constraints : [];
  const kill = cons
    .map((c: any, i: number) => (allowed.has(c?.kind) ? -1 : i))
    .filter((i: number) => i >= 0);
  if (kill.length === cons.length && cons.length) {
    doc.doc.deleteIn([...loc, "constraints"] as any);
  } else {
    for (const i of kill.sort((a, b) => b - a))
      deleteSeqItem(doc, [...loc, "constraints"], i);
  }

  for (const key of Object.keys(plain)) {
    if (!keep.has(key)) doc.doc.deleteIn([...loc, key] as any);
  }

  if (newType === "Array" && plain.item === undefined)
    doc.set([...loc, "item"], { dataType: "String" });
}

// ============ Constraints ============
export function addConstraint(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  kind: string,
  target: "attribute" | "item" = "attribute",
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  if (target === "item") {
    const itemNode = doc.getNode([...loc, "item"]);
    if (itemNode !== undefined && !isMap(itemNode))
      doc.set([...loc, "item"], {});
  }
  const path =
    target === "item"
      ? [...loc, "item", "constraints"]
      : [...loc, "constraints"];
  push(doc, path, { kind });
}

export function removeConstraint(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  index: number,
  target: "attribute" | "item" = "attribute",
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  const path =
    target === "item"
      ? [...loc, "item", "constraints", index]
      : [...loc, "constraints", index];
  doc.doc.deleteIn(path as any);
}

export function updateConstraintField(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  index: number,
  field: string,
  value: unknown,
  target: "attribute" | "item" = "attribute",
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  const path =
    target === "item"
      ? [...loc, "item", "constraints", index, field]
      : [...loc, "constraints", index, field];
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(path as any);
  } else {
    doc.set(path, value);
  }
}

export function toggleRequired(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  const constraints = (doc.get([...loc, "constraints"]) as any[]) ?? [];
  const idx = constraints.findIndex((c) => c?.kind === "required");
  if (idx >= 0) removeConstraint(doc, ownerType, ownerId, attrId, idx);
  else addConstraint(doc, ownerType, ownerId, attrId, "required");
}

// ============ PrefixRules ============
export function addPrefixRule(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  const existing = (doc.get([...loc, "prefixRules"]) as any[]) ?? [];
  const ids = new Set(existing.map((r) => r?.id).filter(Boolean));
  // Только id: пустые строки-ссылки невалидны по zod (min(1) + FQID).
  // Незаполненные поля подсветит валидация атрибута; парсер нормализует
  // отсутствующие поля в «» для UI, doc.set создаёт вложенные пути при заполнении.
  push(doc, [...loc, "prefixRules"], {
    id: uniqueId(`Rule_${existing.length + 1}`, ids),
  });
}

export function removePrefixRule(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  index: number,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  doc.doc.deleteIn([...loc, "prefixRules", index] as any);
}

export function updatePrefixRuleField(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  index: number,
  path: readonly (string | number)[],
  value: unknown,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  doc.set([...loc, "prefixRules", index, ...path], value);
}

export function movePrefixRule(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  from: number,
  to: number,
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  moveNode(doc, [...loc, "prefixRules"], from, to);
}

// ============ Segment ============
export function setSegment(
  doc: YamlDocument,
  ownerType: AttributeOwnerType,
  ownerId: string,
  attrId: string,
  segments: string[],
): void {
  const loc = findOwnerAttrLocation(doc, ownerType, ownerId, attrId);
  if (!loc) return;
  // Платформа признаёт только segmentation: [{segment: prefix|YYYY|YY|MM|DD}]
  // (zod). Legacy-ключ segment удаляем, чтобы не сосуществовали два ключа.
  if (doc.get([...loc, "segment"]) !== undefined) {
    doc.delete([...loc, "segment"]);
  }
  if (!segments.length) {
    if (doc.get([...loc, "segmentation"]) !== undefined) {
      doc.delete([...loc, "segmentation"]);
    }
  } else {
    doc.set([...loc, "segmentation"], segments.map((segment) => ({ segment })));
  }
}

// ============ Sorting (правила сортировки сущности) ============
export function addSortingRule(
  doc: YamlDocument,
  entityId: string,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  const rules = (doc.get(["entities", idx, "sorting"]) as any[]) ?? [];
  const ids = new Set(rules.map((r) => r?.id).filter(Boolean));
  const id = uniqueId(`sort${rules.length + 1}`, ids);
  const attrs = (doc.get(["entities", idx, "attributes"]) as any[]) ?? [];
  const firstAttr = attrs.find((a) => a?.id)?.id;
  push(doc, ["entities", idx, "sorting"], {
    id,
    by: firstAttr ? [{ attribute: firstAttr, direction: "asc" }] : [],
    createIndex: false,
  });
}

export function updateSortingRuleField(
  doc: YamlDocument,
  entityId: string,
  ruleIndex: number,
  field: string,
  value: unknown,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  if (value === undefined || value === null || value === "") {
    doc.doc.deleteIn(["entities", idx, "sorting", ruleIndex, field] as any);
  } else {
    doc.set(["entities", idx, "sorting", ruleIndex, field], value);
  }
}

export function deleteSortingRule(
  doc: YamlDocument,
  entityId: string,
  ruleIndex: number,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  doc.doc.deleteIn(["entities", idx, "sorting", ruleIndex] as any);
}

export function moveSortingRule(
  doc: YamlDocument,
  entityId: string,
  from: number,
  to: number,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  moveNode(doc, ["entities", idx, "sorting"], from, to);
}

export function addSortingBy(
  doc: YamlDocument,
  entityId: string,
  ruleIndex: number,
  attribute: string,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0 || !attribute) return;
  push(doc, ["entities", idx, "sorting", ruleIndex, "by"], {
    attribute,
    direction: "asc",
  });
}

export function removeSortingBy(
  doc: YamlDocument,
  entityId: string,
  ruleIndex: number,
  byIndex: number,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  doc.doc.deleteIn([
    "entities",
    idx,
    "sorting",
    ruleIndex,
    "by",
    byIndex,
  ] as any);
}

export function updateSortingByField(
  doc: YamlDocument,
  entityId: string,
  ruleIndex: number,
  byIndex: number,
  field: "attribute" | "direction",
  value: string,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  doc.set(["entities", idx, "sorting", ruleIndex, "by", byIndex, field], value);
}

export function moveSortingBy(
  doc: YamlDocument,
  entityId: string,
  ruleIndex: number,
  from: number,
  to: number,
): void {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0) return;
  moveNode(doc, ["entities", idx, "sorting", ruleIndex, "by"], from, to);
}

// ============ Валидация Data ID ============
const RESERVED_DEVICE_NAMES = new Set([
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

export function validateDataId(id: string): string | null {
  if (!id) return "Идентификатор не может быть пустым";
  if (id.length > 30) return "Не более 30 символов";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
    return "Латинские буквы, цифры и _; начинается с буквы";
  }
  if (RESERVED_DEVICE_NAMES.has(id.toLowerCase()))
    return "Зарезервированное имя";
  return null;
}

export const validateEntityId = validateDataId;

/**
 * Переименование сущности с переписыванием всех ссылок в схеме:
 * наследование, стороны связей, Reference-атрибуты, представления (включая
 * вложенные карточки), иерархии деревьев, транзитивы, примеси (строка и
 * {from,to}), uiRules, правила данных, действия, колонки таблиц, настройки обмена.
 * Возвращает количество обновлённых ссылок.
 */
export function renameEntity(doc: YamlDocument, oldId: string, newId: string): number {
  const idx = findEntityIndex(doc, oldId);
  if (idx < 0 || oldId === newId) return 0;

  const domainId = String(doc.get(['id']) ?? '');
  const fix = refRewriter(oldId, newId, domainId);
  let count = 0;

  doc.set(['entities', idx, 'id'], newId);

  // Все строковые ссылки по ключам entity/side1/side2/inherits — рекурсивно,
  // включая вложенные карточки views[].views[], hierarchy.children, joins,
  // source.entity, bulkSettings, sorting.by.entity, context.data.entity.
  for (const sec of [
    'entities', 'linkages', 'views', 'trees', 'transitiveLinkages',
    'dataRules', 'actions', 'dataTypes', 'mixins', 'uiRules', 'accessRules',
  ]) {
    if (doc.get([sec]) !== undefined)
      count += rewriteKeyRefs(doc, [sec], ['entity', 'side1', 'side2', 'inherits'], fix);
  }

  // mixins[].entity в форме {from, to} — ключи контекстно-зависимые
  // (from/to у workflow-переходов и mixin-views означают другое).
  const mixins = doc.get(['mixins']);
  if (Array.isArray(mixins)) {
    mixins.forEach((m: any, mi: number) => {
      const e = m?.entity;
      if (!e || typeof e !== 'object') return;
      for (const k of ['from', 'to'] as const) {
        const next = typeof e[k] === 'string' ? fix(e[k]) : null;
        if (next !== null) {
          doc.set(['mixins', mi, 'entity', k], next);
          count++;
        }
      }
    });
  }

  // настройки обмена: переименование ключа карты
  const ex = doc.getNode(['exchangeSettings', 'entities']);
  if (ex && isMap(ex)) {
    for (const pair of ex.items as any[]) {
      const keyVal = pair?.key?.value ?? pair?.key;
      if (typeof keyVal === 'string' && keyVal.toLowerCase() === oldId.toLowerCase()) {
        pair.key = new Scalar(newId);
        // Прямая правка ключа мимо обёрток — отмечаем секцию и инвалидируем кэш.
        noteStructuralMutation(doc, ['exchangeSettings']);
        count++;
        break;
      }
    }
  }

  return count;
}
// ============ Наследование: переопределение / подтягивание / откат ============
function plainAttribute(attr: AttributeSchema | Record<string, any>): Record<string, unknown> {
  const copy = JSON.parse(JSON.stringify(attr));
  delete copy.path;
  return copy;
}

/** Создать собственную копию родительского атрибута с маркером inheritedFrom. */
export function overrideAttributeFromParent(
  doc: YamlDocument,
  entityId: string,
  attr: AttributeSchema,
  parentFqid: string,
): string | null {
  const idx = findEntityIndex(doc, entityId);
  if (idx < 0 || !attr?.id) return null;
  const attrs = (doc.get(["entities", idx, "attributes"]) as any[]) ?? [];
  if (attrs.some((a) => a?.id === attr.id)) return null;
  const node = plainAttribute(attr);
  node.inheritedFrom = parentFqid;
  doc.appendToArray(["entities", idx, "attributes"], node);
  return attr.id;
}

/** Перенести отдельные поля родителя в собственную запись атрибута. */
export function pullAttributeFields(
  doc: YamlDocument,
  entityId: string,
  attrId: string,
  parent: AttributeSchema,
  keys: readonly string[],
): number {
  const loc = findOwnerAttrLocation(doc, "entity", entityId, attrId);
  if (!loc) return 0;
  const src = plainAttribute(parent);
  let n = 0;
  for (const key of keys) {
    if (key === "id" || key === "inheritedFrom") continue;
    const v = src[key];
    const empty = v === undefined || v === null || v === ""
      || (Array.isArray(v) && v.length === 0);
    if (empty) doc.doc.deleteIn([...loc, key] as any);
    else doc.set([...loc, key], v);
    n++;
  }
  return n;
}

/** Полностью выровнять собственную запись по родителю (id и маркер сохраняются). */
export function pullAttributeAll(
  doc: YamlDocument,
  entityId: string,
  attrId: string,
  parent: AttributeSchema,
  parentFqid: string,
): boolean {
  const loc = findOwnerAttrLocation(doc, "entity", entityId, attrId);
  if (!loc) return false;
  const node = plainAttribute(parent);
  node.id = attrId;
  node.inheritedFrom = parentFqid;
  doc.set(loc, node);
  return true;
}

/** Удалить собственную копию — атрибут снова становится унаследованным. */
export function revertAttributeToParent(
  doc: YamlDocument,
  entityId: string,
  attrId: string,
): boolean {
  const loc = findOwnerAttrLocation(doc, "entity", entityId, attrId);
  if (!loc) return false;
  doc.doc.deleteIn(loc as any);
  return true;
}
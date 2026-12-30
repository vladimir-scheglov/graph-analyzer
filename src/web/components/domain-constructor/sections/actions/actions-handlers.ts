import { isSeq } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import { noteStructuralMutation } from "../../perf/fast-commit";
import { uniqueId } from "../entities/entity-utils";
import {
  ACTION_TYPES,
  normalizeActionType,
  typeMeta,
  validateActionId,
  type ActionType,
} from "./action-model";

export { ACTION_TYPES, validateActionId };
export type { ActionType };

// ============ toolkit ============
const arr = (doc: YamlDocument, path: YamlPath): any[] => {
  const v = doc.get(path);
  return Array.isArray(v) ? v : [];
};
const plain = (v: unknown): any => JSON.parse(JSON.stringify(v ?? null));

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

function moveInSeq(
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

function removeFromSeq(doc: YamlDocument, path: YamlPath, index: number): void {
  const list = arr(doc, path);
  if (list.length <= 1) doc.doc.deleteIn(path as any);
  else doc.doc.deleteIn([...path, index] as any);
}

function setOrDelete(doc: YamlDocument, path: YamlPath, value: unknown): void {
  const empty =
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    (value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).length === 0);
  if (empty) doc.doc.deleteIn(path as any);
  else doc.set(path, value);
}

export function findActionIndex(doc: YamlDocument, actionId: string): number {
  return arr(doc, ["actions"]).findIndex((a) => a?.id === actionId);
}

const base = (doc: YamlDocument, actionId: string): YamlPath | null => {
  const i = findActionIndex(doc, actionId);
  return i < 0 ? null : ["actions", i];
};

export function readAction(
  doc: YamlDocument,
  actionId: string,
): Record<string, unknown> | null {
  const b = base(doc, actionId);
  if (!b) return null;
  const raw = doc.get(b);
  return raw && typeof raw === "object"
    ? (raw as Record<string, unknown>)
    : null;
}

// ============ CRUD ============
export function addAction(
  doc: YamlDocument,
  data: {
    id: string;
    type: ActionType;
    name?: string;
    description?: string;
    entity?: string;
    extra?: Record<string, unknown>;
  },
): void {
  const meta = typeMeta(data.type);
  const node: Record<string, unknown> = {
    id: data.id,
    type: data.type,
    ...(data.name ? { name: data.name } : {}),
    ...(data.description ? { description: data.description } : {}),
    ...(meta.needsEntity && data.entity ? { entity: data.entity } : {}),
    ...(data.extra ?? {}),
  };
  push(doc, ["actions"], node);
}

export function updateActionField(
  doc: YamlDocument,
  actionId: string,
  field: string,
  value: unknown,
): void {
  const b = base(doc, actionId);
  if (b) setOrDelete(doc, [...b, field], value);
}

export function updateActionPath(
  doc: YamlDocument,
  actionId: string,
  path: readonly (string | number)[],
  value: unknown,
): void {
  const b = base(doc, actionId);
  if (b) setOrDelete(doc, [...b, ...path], value);
}

export function deleteAction(doc: YamlDocument, actionId: string): void {
  const b = base(doc, actionId);
  if (b) doc.doc.deleteIn(b as any);
}

export function duplicateAction(
  doc: YamlDocument,
  actionId: string,
): string | null {
  const b = base(doc, actionId);
  if (!b) return null;
  const src = doc.get(b);
  if (!src) return null;
  const used = new Set(
    arr(doc, ["actions"])
      .map((a) => a?.id)
      .filter(Boolean),
  );
  const newId = uniqueId(`${actionId}Copy`.slice(0, 63), used);
  const copy = plain(src);
  copy.id = newId;
  if (copy.name) copy.name = `${copy.name} (копия)`;
  push(doc, ["actions"], copy);
  return newId;
}

/** Смена типа: сохраняет id/name/description/entity, очищает несовместимые поля. */
export function changeActionType(
  doc: YamlDocument,
  actionId: string,
  newType: ActionType,
): void {
  const b = base(doc, actionId);
  if (!b) return;
  const src = doc.get(b) as Record<string, unknown> | undefined;
  if (!src) return;
  const meta = typeMeta(newType);
  const next: Record<string, unknown> = {
    id: src.id,
    type: newType,
    ...(src.name ? { name: src.name } : {}),
    ...(src.description ? { description: src.description } : {}),
    ...(meta.needsEntity && src.entity ? { entity: src.entity } : {}),
  };
  if (newType === "open_modal") next.operation = "create";
  if (newType === "open_page") next.operation = "view";
  if (newType === "bulk") next.operation = "remove";
  if (newType === "tree_bulk") {
    next.operation = "remove";
    next.bulkSettings = [];
  }
  if (newType === "set_attribute_value") next.values = [];
  // params не создаём: {widget: ""} невалиден по zod (nonempty); отсутствие
  // params.widget подсветит валидация действия, UI читает его через ?.widget.
  doc.set(b, next);
}

/** Каскадное переименование ID действия во всех ссылках схемы. */
export function renameAction(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): number {
  const b = base(doc, oldId);
  if (!b || oldId === newId) return 0;
  const domainId = String(doc.get(["id"]) ?? "");
  const oldFq = `${domainId}/${oldId}`.toLowerCase();
  const newFq = `${domainId}/${newId}`;
  let n = 0;
  doc.set([...b, "id"], newId);

  const KEYS = new Set(["action", "openView"]);
  const walk = (node: unknown, path: YamlPath) => {
    if (node == null || path.length > 16) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i]));
      return;
    }
    if (typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (KEYS.has(k) && typeof v === "string") {
        if (v === oldId) {
          doc.set([...path, k], newId);
          n++;
        } else if (v.toLowerCase() === oldFq) {
          doc.set([...path, k], newFq);
          n++;
        }
      }
      walk(v, [...path, k]);
    }
  };
  for (const section of ["views", "mixins", "widgets", "accessRules"]) {
    walk(doc.get([section]), [section]);
  }
  return n;
}

/** Массовое исправление устаревших имён типов. */
export function normalizeActionTypes(doc: YamlDocument): number {
  let n = 0;
  arr(doc, ["actions"]).forEach((a, i) => {
    const raw = String(a?.type ?? "");
    const canonical = normalizeActionType(raw);
    if (!raw || canonical === raw) return;
    doc.set(["actions", i, "type"], canonical);
    n++;
  });
  return n;
}

// ============ set_attribute_value ============
export function addValue(
  doc: YamlDocument,
  actionId: string,
  attribute = "",
): void {
  const b = base(doc, actionId);
  // attribute опционален (AttributeRef.partial()); пустую строку не пишем.
  if (b)
    push(doc, [...b, "values"], attribute ? { attribute, value: true } : { value: true });
}

export function removeValue(
  doc: YamlDocument,
  actionId: string,
  index: number,
): void {
  const b = base(doc, actionId);
  if (b) removeFromSeq(doc, [...b, "values"], index);
}

export function updateValueField(
  doc: YamlDocument,
  actionId: string,
  index: number,
  field: "attribute" | "value",
  value: unknown,
): void {
  const b = base(doc, actionId);
  if (b) setOrDelete(doc, [...b, "values", index, field], value);
}

export function moveValue(
  doc: YamlDocument,
  actionId: string,
  from: number,
  to: number,
): void {
  const b = base(doc, actionId);
  if (b) moveInSeq(doc, [...b, "values"], from, to);
}

// ============ use-списки (attributes / linkages) ============
export type UseKind = "attributes" | "linkages";

export function setUseType(
  doc: YamlDocument,
  actionId: string,
  path: readonly (string | number)[],
  kind: UseKind,
  type: "all" | "specific" | null,
): void {
  const b = base(doc, actionId);
  if (!b) return;
  const full = [...b, ...path, kind];
  if (!type) {
    doc.doc.deleteIn(full as any);
    return;
  }
  if (type === "all") {
    doc.set(full, { type: "all" });
    return;
  }
  const existing = arr(doc, [...full, "use"]);
  doc.set(full, { type: "specific", use: existing });
}

export function addUseItem(
  doc: YamlDocument,
  actionId: string,
  path: readonly (string | number)[],
  kind: UseKind,
  value = "",
): void {
  const b = base(doc, actionId);
  if (!b) return;
  const full = [...b, ...path, kind];
  doc.set(full, { type: "specific", use: arr(doc, [...full, "use"]) });
  // Пустую ссылку не пишем: строка-скелет заполняется через updateUseItem.
  const field = kind === "attributes" ? "attribute" : "widget";
  push(doc, [...full, "use"], value ? { [field]: value } : {});
}

export function removeUseItem(
  doc: YamlDocument,
  actionId: string,
  path: readonly (string | number)[],
  kind: UseKind,
  index: number,
): void {
  const b = base(doc, actionId);
  if (!b) return;
  removeFromSeq(doc, [...b, ...path, kind, "use"], index);
}

export function updateUseItem(
  doc: YamlDocument,
  actionId: string,
  path: readonly (string | number)[],
  kind: UseKind,
  index: number,
  value: string,
): void {
  const b = base(doc, actionId);
  if (!b) return;
  doc.set(
    [
      ...b,
      ...path,
      kind,
      "use",
      index,
      kind === "attributes" ? "attribute" : "widget",
    ],
    value,
  );
}

export function moveUseItem(
  doc: YamlDocument,
  actionId: string,
  path: readonly (string | number)[],
  kind: UseKind,
  from: number,
  to: number,
): void {
  const b = base(doc, actionId);
  if (b) moveInSeq(doc, [...b, ...path, kind, "use"], from, to);
}

// ============ tree_bulk.bulkSettings ============
export function addBulkSetting(
  doc: YamlDocument,
  actionId: string,
  entity = "",
): void {
  const b = base(doc, actionId);
  if (!b) return;
  // entity обязателен по zod, но пустая строка невалидна — omit до выбора.
  push(doc, [...b, "bulkSettings"], {
    ...(entity ? { entity } : {}),
    attributes: { type: "all" },
    linkages: { type: "all" },
  });
}

export function removeBulkSetting(
  doc: YamlDocument,
  actionId: string,
  index: number,
): void {
  const b = base(doc, actionId);
  if (b) removeFromSeq(doc, [...b, "bulkSettings"], index);
}

export function updateBulkSettingEntity(
  doc: YamlDocument,
  actionId: string,
  index: number,
  entity: string,
): void {
  const b = base(doc, actionId);
  if (b) setOrDelete(doc, [...b, "bulkSettings", index, "entity"], entity);
}

export function moveBulkSetting(
  doc: YamlDocument,
  actionId: string,
  from: number,
  to: number,
): void {
  const b = base(doc, actionId);
  if (b) moveInSeq(doc, [...b, "bulkSettings"], from, to);
}

// ============ scenario.hooks ============
export function setHookEnabled(
  doc: YamlDocument,
  actionId: string,
  hook: string,
  enabled: boolean,
): void {
  const b = base(doc, actionId);
  if (!b) return;
  const full = [...b, "hooks", hook];
  if (!enabled) {
    doc.doc.deleteIn(full as any);
    const hooks = doc.get([...b, "hooks"]);
    if (hooks && typeof hooks === "object" && Object.keys(hooks).length === 0) {
      doc.doc.deleteIn([...b, "hooks"] as any);
    }
    return;
  }
  doc.set(full, { notify: {}, artifacts: {} });
}

export function updateHookField(
  doc: YamlDocument,
  actionId: string,
  hook: string,
  path: readonly (string | number)[],
  value: unknown,
): void {
  const b = base(doc, actionId);
  if (b) setOrDelete(doc, [...b, "hooks", hook, ...path], value);
}

// ============ params (внешний виджет) ============
export function setParam(
  doc: YamlDocument,
  actionId: string,
  key: string,
  value: unknown,
): void {
  const b = base(doc, actionId);
  if (!b) return;
  if (!key.trim()) return;
  setOrDelete(doc, [...b, "params", key], value);
}

export function renameParam(
  doc: YamlDocument,
  actionId: string,
  oldKey: string,
  newKey: string,
): void {
  const b = base(doc, actionId);
  if (!b || !newKey.trim() || oldKey === newKey) return;
  const value = doc.get([...b, "params", oldKey]);
  doc.doc.deleteIn([...b, "params", oldKey] as any);
  doc.set([...b, "params", newKey], value);
}

export function removeParam(
  doc: YamlDocument,
  actionId: string,
  key: string,
): void {
  const b = base(doc, actionId);
  if (b) doc.doc.deleteIn([...b, "params", key] as any);
}

// ============ graphParams / openBoardsFromGraph ============
export function updateGraphParam(
  doc: YamlDocument,
  actionId: string,
  field: string,
  value: unknown,
): void {
  const b = base(doc, actionId);
  if (b) setOrDelete(doc, [...b, "graphParams", field], value);
}

export function setBoardsFromGraph(
  doc: YamlDocument,
  actionId: string,
  enabled: boolean,
  name?: string,
): void {
  const b = base(doc, actionId);
  if (!b) return;
  if (!enabled) {
    doc.doc.deleteIn([...b, "openBoardsFromGraph"] as any);
    return;
  }
  doc.set([...b, "openBoardsFromGraph"], {
    openBoards: true,
    ...(name ? { name } : {}),
  });
}

export function updateBoardsName(
  doc: YamlDocument,
  actionId: string,
  name: string,
): void {
  const b = base(doc, actionId);
  if (b) setOrDelete(doc, [...b, "openBoardsFromGraph", "name"], name);
}

// ============ Контекст open_list ============
export function setContextMode(
  doc: YamlDocument,
  actionId: string,
  mode: "none" | "attribute" | "linkage" | "join",
): void {
  const b = base(doc, actionId);
  if (!b) return;
  for (const k of ["attribute", "linkage", "join", "side", "widgetId"]) {
    doc.doc.deleteIn([...b, k] as any);
  }
  if (mode === "none") return;
  doc.set([...b, mode], "");
}

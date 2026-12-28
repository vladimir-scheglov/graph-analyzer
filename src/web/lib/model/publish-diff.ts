import yaml from "js-yaml";
import { loadYaml, cleanYamlContent } from "../../../core/analyzer/yaml-loader";

/**
 * Парсит схему для структурного diff. loadYaml понимает block-форму !rql;
 * если YAML не парсится (inline !rql и т.п.) — нормализуем RQL-значения
 * (inline → quoted-строка, block-тег снимаем) и парсим повторно. Структура
 * (сущности/представления) при этом сохраняется, RQL-содержимое не важно.
 */
function parseSchema(text: string): any {
  try {
    return loadYaml(text).data || {};
  } catch { /* переходим к нормализации */ }
  try {
    const norm = text.replace(/^(\s*[\w.-]+:\s*)!rql\s+(.+)$/gm, (_m, p1, p2) => {
      const v = p2.trim();
      return /^[|>]/.test(v) ? `${p1}${v}` : `${p1}${JSON.stringify(v)}`;
    });
    return yaml.load(cleanYamlContent(norm)) || {};
  } catch {
    return {};
  }
}

export type AttrChangeField =
  | "attribute"
  | "dataType"
  | "itemDataType"
  | "referenceEntity"
  | "itemReferenceEntity";

export interface AttrChange {
  id: string;
  /** Что именно изменилось. Для added/removed — "attribute". */
  field: AttrChangeField;
  /** До (для added — ""). */
  typeA: string;
  /** После (для removed — ""). */
  typeB: string;
  kind: "added" | "removed" | "changed";
}

export interface EntityChange {
  id: string;
  name: string;
  attributes: AttrChange[];
  /** Смена родительской сущности (breaking). null — родителя не было/нет. */
  inheritsChange?: { from: string | null; to: string | null };
  isBreaking: boolean;
}

/** Изменение не-сущностной секции (views, linkages, actions, правила и т.д.). */
export interface SectionChange {
  section: string;
  label: string;
  added: string[];
  removed: string[];
  changed: string[];
}

export interface PublishDiff {
  addedEntities: Array<{ id: string; name: string }>;
  removedEntities: Array<{ id: string; name: string }>;
  changedEntities: EntityChange[];
  changedSections: SectionChange[];
  hasBreakingChanges: boolean;
}

/** Стабильная сериализация (сортировка ключей) — сравнение без учёта порядка полей. */
function stable(v: any): string {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (typeof v === "object") {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const idOf = (x: any): string => (x && typeof x === "object" && x.id != null ? String(x.id) : "");

/** Diff массива элементов с id: добавленные/удалённые/изменённые (по stable JSON). */
function diffIdArray(oldArr: any[], newArr: any[]): { added: string[]; removed: string[]; changed: string[] } {
  const oldMap = new Map<string, any>();
  const newMap = new Map<string, any>();
  oldArr.forEach((x) => { const id = idOf(x); if (id) oldMap.set(id, x); });
  newArr.forEach((x) => { const id = idOf(x); if (id) newMap.set(id, x); });
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  newMap.forEach((x, id) => {
    if (!oldMap.has(id)) added.push(id);
    else if (stable(oldMap.get(id)) !== stable(x)) changed.push(id);
  });
  oldMap.forEach((_x, id) => { if (!newMap.has(id)) removed.push(id); });
  return { added, removed, changed };
}

/** Не-сущностные секции схемы и их человекочитаемые названия. */
const SECTIONS: Array<[string, string]> = [
  ["views", "Представления"],
  ["linkages", "Связи"],
  ["actions", "Действия"],
  ["dataRules", "Правила данных"],
  ["uiRules", "UI-правила"],
  ["uiPresets", "UI-пресеты"],
  ["mixins", "Примеси"],
  ["menus", "Меню"],
  ["sequences", "Последовательности"],
  ["trees", "Деревья"],
  ["transitiveLinkages", "Транзитивные связи"],
  ["exchangeSettings", "Настройки обмена"],
  ["permissions", "Права"],
  ["accessRules", "Правила доступа"],
  ["localizations", "Локализации"],
  ["diagram", "Диаграмма"],
];

export function computePublishDiff(
  oldYaml: string,
  newYaml: string,
): PublishDiff {
  const result: PublishDiff = {
    addedEntities: [],
    removedEntities: [],
    changedEntities: [],
    changedSections: [],
    hasBreakingChanges: false,
  };

  if (!oldYaml || !newYaml) return result;

  // parseSchema устойчив к !rql-тегам: plain yaml.load на них бросает исключение,
  // и diff молча становился пустым («структурно совпадает»).
  const oldData: any = parseSchema(oldYaml);
  const newData: any = parseSchema(newYaml);

  const oldEntities: any[] = arr(oldData.entities);
  const newEntities: any[] = arr(newData.entities);

  const oldMap = new Map<string, any>(oldEntities.map((e: any) => [String(e.id), e]));
  const newMap = new Map<string, any>(newEntities.map((e: any) => [String(e.id), e]));

  // 1. Добавленные
  newMap.forEach((e: any, id: string) => {
    if (!oldMap.has(id)) result.addedEntities.push({ id, name: e.name || id });
  });

  // 2. Удалённые
  oldMap.forEach((e: any, id: string) => {
    if (!newMap.has(id)) {
      result.removedEntities.push({ id, name: e.name || id });
      result.hasBreakingChanges = true;
    }
  });

  // 3. Изменённые сущности
  newMap.forEach((newE: any, id: string) => {
    const oldE = oldMap.get(id);
    if (!oldE) return;

    const oldAttrs: any[] = arr(oldE.attributes);
    const newAttrs: any[] = arr(newE.attributes);
    const oldAttrMap = new Map<string, any>(oldAttrs.map((a: any) => [String(a.id), a]));
    const newAttrMap = new Map<string, any>(newAttrs.map((a: any) => [String(a.id), a]));

    const attrChanges: AttrChange[] = [];
    let attrBreaking = false;

    oldAttrMap.forEach((a: any, aid: string) => {
      if (newAttrMap.has(aid)) return;
      attrChanges.push({ id: aid, field: "attribute", typeA: a.dataType || "String", typeB: "", kind: "removed" });
      attrBreaking = true;
    });

    newAttrMap.forEach((a: any, aid: string) => {
      const oldA = oldAttrMap.get(aid);
      if (!oldA) {
        attrChanges.push({ id: aid, field: "attribute", typeA: "", typeB: a.dataType || "String", kind: "added" });
        return;
      }
      const dtA = oldA.dataType || null;
      const dtB = a.dataType || null;
      if (dtA !== dtB) {
        attrChanges.push({ id: aid, field: "dataType", typeA: dtA || "", typeB: dtB || "", kind: "changed" });
        attrBreaking = true;
      }
      const itemDtA = oldA.itemDataType || null;
      const itemDtB = a.itemDataType || null;
      if (itemDtA !== itemDtB) {
        attrChanges.push({ id: aid, field: "itemDataType", typeA: itemDtA || "", typeB: itemDtB || "", kind: "changed" });
        attrBreaking = true;
      }
      const refA = oldA.referenceEntity || null;
      const refB = a.referenceEntity || null;
      if (refA !== refB) {
        attrChanges.push({ id: aid, field: "referenceEntity", typeA: refA || "", typeB: refB || "", kind: "changed" });
        attrBreaking = true;
      }
      const itemRefA = oldA.itemReferenceEntity || null;
      const itemRefB = a.itemReferenceEntity || null;
      if (itemRefA !== itemRefB) {
        attrChanges.push({ id: aid, field: "itemReferenceEntity", typeA: itemRefA || "", typeB: itemRefB || "", kind: "changed" });
        attrBreaking = true;
      }
    });

    const inheritsA = typeof oldE.inherits === "string" ? oldE.inherits : null;
    const inheritsB = typeof newE.inherits === "string" ? newE.inherits : null;
    const inheritsChanged = inheritsA !== inheritsB;

    if (attrChanges.length > 0 || inheritsChanged) {
      const isBreaking = attrBreaking || inheritsChanged;
      result.changedEntities.push({
        id,
        name: newE.name || id,
        attributes: attrChanges,
        inheritsChange: inheritsChanged ? { from: inheritsA, to: inheritsB } : undefined,
        isBreaking,
      });
      if (isBreaking) result.hasBreakingChanges = true;
    }
  });

  // 4. Не-сущностные секции (views/виджеты/группы, связи, действия, правила…).
  for (const [section, label] of SECTIONS) {
    const oldVal = oldData[section];
    const newVal = newData[section];
    const oldArr = arr(oldVal);
    const newArr = arr(newVal);
    const oldIsIdArray = oldArr.length > 0 && oldArr.every((x) => idOf(x));
    const newIsIdArray = newArr.length > 0 && newArr.every((x) => idOf(x));
    if (oldIsIdArray || newIsIdArray) {
      const d = diffIdArray(oldArr, newArr);
      if (d.added.length || d.removed.length || d.changed.length) {
        result.changedSections.push({ section, label, ...d });
      }
    } else if (stable(oldVal ?? null) !== stable(newVal ?? null)) {
      result.changedSections.push({ section, label, added: [], removed: [], changed: ["содержимое"] });
    }
  }

  return result;
}

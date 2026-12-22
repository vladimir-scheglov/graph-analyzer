import type { DomainSchema } from "../types";
import { YamlDocument } from "../yaml/document";
import { parseDomainSchema } from "../yaml/parser";

/** Элемент конструктора для глобального поиска и diff. */
export interface ConstructorElement {
  /** Ключ выделения, напр. `entity:MyEntity`. */
  key: string;
  /** Вкладка секции. */
  tab: string;
  id: string;
  label: string;
}

interface SectionMap {
  arr: (s: DomainSchema) => Array<{ id?: string; name?: string }>;
  prefix: string;
  tab: string;
}

const SECTION_MAP: SectionMap[] = [
  { arr: (s) => s.entities, prefix: "entity", tab: "entities" },
  { arr: (s) => s.dataTypes, prefix: "dataType", tab: "dataTypes" },
  { arr: (s) => s.sequences, prefix: "sequence", tab: "sequences" },
  { arr: (s) => s.counterColorPatterns, prefix: "counterColorPattern", tab: "counterColorPatterns" },
  { arr: (s) => s.linkages, prefix: "linkage", tab: "linkages" },
  { arr: (s) => s.trees, prefix: "tree", tab: "trees" },
  { arr: (s) => s.transitiveLinkages, prefix: "transitive", tab: "transitiveLinkages" },
  { arr: (s) => s.actions, prefix: "action", tab: "actions" },
  { arr: (s) => s.views, prefix: "view", tab: "views" },
  { arr: (s) => s.menus, prefix: "menu", tab: "menus" },
  { arr: (s) => s.dataRules, prefix: "dataRule", tab: "dataRules" },
  { arr: (s) => s.uiRules, prefix: "uiRule", tab: "uiRules" },
  { arr: (s) => s.uiPresets, prefix: "uiPreset", tab: "uiPresets" },
  { arr: (s) => s.mixins, prefix: "mixin", tab: "mixins" },
  { arr: (s) => s.widgets, prefix: "widget", tab: "widgets" },
];

/** Плоский индекс всех элементов схемы. */
export function buildElementIndex(schema: DomainSchema): ConstructorElement[] {
  const out: ConstructorElement[] = [];
  for (const sm of SECTION_MAP) {
    for (const item of sm.arr(schema) || []) {
      const id = item?.id;
      if (!id) continue;
      out.push({
        key: `${sm.prefix}:${id}`,
        tab: sm.tab,
        id,
        label: item.name || id,
      });
    }
  }
  return out;
}

export type ChangeKind = "added" | "removed" | "modified";

export interface ConstructorChange {
  key: string;
  tab: string;
  id: string;
  kind: ChangeKind;
}

export interface ConstructorChanges {
  /** Вкладки, где есть изменения. */
  changedTabs: Set<string>;
  /** Ключи изменённых/добавленных элементов. */
  changedKeys: Set<string>;
  changes: ConstructorChange[];
  total: number;
}

/** Разобрать baseline-схему из сохранённого YAML. */
export function parseBaseline(yaml: string): DomainSchema | null {
  try {
    return parseDomainSchema(new YamlDocument(yaml)).schema;
  } catch {
    return null;
  }
}

/** Diff текущей схемы относительно baseline (по элементам секций). */
export function computeChanges(
  current: DomainSchema,
  baseline: DomainSchema | null,
): ConstructorChanges {
  const changedTabs = new Set<string>();
  const changedKeys = new Set<string>();
  const changes: ConstructorChange[] = [];
  if (!baseline) {
    return { changedTabs, changedKeys, changes, total: 0 };
  }
  for (const sm of SECTION_MAP) {
    const cur = sm.arr(current) || [];
    const base = sm.arr(baseline) || [];
    const baseById = new Map<string, any>();
    for (const b of base) if (b?.id) baseById.set(b.id, b);
    const curById = new Map<string, any>();
    for (const c of cur) if (c?.id) curById.set(c.id, c);

    for (const c of cur) {
      if (!c?.id) continue;
      const b = baseById.get(c.id);
      const key = `${sm.prefix}:${c.id}`;
      if (!b) {
        changes.push({ key, tab: sm.tab, id: c.id, kind: "added" });
        changedTabs.add(sm.tab);
        changedKeys.add(key);
      } else if (JSON.stringify(b) !== JSON.stringify(c)) {
        changes.push({ key, tab: sm.tab, id: c.id, kind: "modified" });
        changedTabs.add(sm.tab);
        changedKeys.add(key);
      }
    }
    for (const b of base) {
      if (!b?.id) continue;
      if (!curById.has(b.id)) {
        const key = `${sm.prefix}:${b.id}`;
        changes.push({ key, tab: sm.tab, id: b.id, kind: "removed" });
        changedTabs.add(sm.tab);
      }
    }
  }
  return { changedTabs, changedKeys, changes, total: changes.length };
}
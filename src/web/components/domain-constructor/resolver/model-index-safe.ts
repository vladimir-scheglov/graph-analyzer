import type { ModelIndexLike } from "./ref-resolver";
import type { DomainSchema } from "../types";

/**
 * ModelIndex приходит из трёх источников: серверный /model-index,
 * пустая заглушка в editor-store и частичные индексы в модалках.
 * Заглушка не содержит `entities` / `actions` / `localizations`,
 * поэтому любой `.map` по ним падает. Нормализатор гарантирует
 * форму индекса один раз на входе — дальше код может не защищаться.
 */

const ARRAY_KEYS = [
  "domains",
  "entities",
  "entityLinkages",
  "dataTypes",
  "actions",
  "viewWidgets",
  "viewGroups",
  "viewTableActions",
  "viewTableColumnActions",
  "localizations",
  "trees",
  "sequences",
  "medias",
  "menus",
  "uiRules",
  "uiPresets",
  "dataRules",
  "accessRules",
  "mixins",
  "transitiveLinkages",
  "scenarios",
  "automations",
  "prefixRules",
] as const;

const RECORD_KEYS = [
  "entitiesByFqid",
  "entityChildrenByFqid",
  "mixinsByEntityFqid",
  "actionsById",
  "viewElementsByDomain",
  "schemasByDomain",
  "dataTypesByFqid",
  "linkagesByFqid",
  "viewsByFqid",
] as const;

const indexCache = new WeakMap<object, ModelIndexLike>();
const schemaCache = new WeakMap<object, DomainSchema>();

function blankIndex(): Record<string, unknown> {
  const out: Record<string, unknown> = { generatedAt: "" };
  for (const k of ARRAY_KEYS) out[k] = [];
  for (const k of RECORD_KEYS) out[k] = {};
  return out;
}

/** Индекс с гарантированными массивами и словарями. Идемпотентен, кэш по ссылке. */
export function normalizeModelIndex(input: unknown): ModelIndexLike {
  if (!input || typeof input !== "object")
    return blankIndex() as unknown as ModelIndexLike;
  const hit = indexCache.get(input as object);
  if (hit) return hit;

  const src = input as Record<string, any>;
  const out: Record<string, any> = { ...src };

  for (const k of ARRAY_KEYS) if (!Array.isArray(out[k])) out[k] = [];
  for (const k of RECORD_KEYS) {
    if (!out[k] || typeof out[k] !== "object" || Array.isArray(out[k]))
      out[k] = {};
  }

  // Часть сборок индекса отдаёт только словари — восстанавливаем плоские списки.
  if (!out.entities.length) {
    out.entities = Object.values(out.entitiesByFqid).filter(
      (e: any) => e && typeof e === "object",
    );
  }
  if (!out.actions.length) {
    out.actions = Object.values(out.actionsById).filter(
      (a: any) => a && typeof a === "object",
    );
  }
  if (!out.domains.length) {
    const seen = new Set<string>();
    for (const e of out.entities) {
      const d = String(e?.domainId ?? "");
      if (d && !seen.has(d)) {
        seen.add(d);
        out.domains.push({ id: d, name: d, version: "" });
      }
    }
  }
  if (!out.entityLinkages.length) {
    const rows: any[] = [];
    for (const schema of Object.values(out.schemasByDomain) as any[]) {
      for (const l of schema?.sections?.linkages?.items ?? []) rows.push(l);
    }
    out.entityLinkages = rows;
  }

  // Внутри записей тоже нормализуем то, по чему идут .map/.filter в UI.
  for (const e of out.entities) {
    if (!Array.isArray(e.attributes)) e.attributes = [];
    if (!Array.isArray(e.externals?.entities) && e.externals)
      e.externals.entities = [];
  }
  for (const a of out.actions) {
    if (!Array.isArray(a.bulkSettings) && a.bulkSettings !== undefined)
      a.bulkSettings = [];
    if (!Array.isArray(a.values) && a.values !== undefined) a.values = [];
  }

  const res = out as unknown as ModelIndexLike;
  indexCache.set(input as object, res);
  return res;
}

/** Schema с гарантированными разделами — та же болезнь после parseDomainSchema. */
export function safeSchema(input: unknown): DomainSchema {
  if (!input || typeof input !== "object") {
    return {
      metadata: { id: "", type: "domain", version: "" },
      entities: [],
      linkages: [],
      dataTypes: [],
      sequences: [],
      actions: [],
      views: [],
      menus: [],
      medias: [],
      trees: [],
      dataRules: [],
      uiRules: [],
      uiPresets: [],
      mixins: [],
    } as unknown as DomainSchema;
  }
  const hit = schemaCache.get(input as object);
  if (hit) return hit;

  const src = input as Record<string, any>;
  const out: Record<string, any> = { ...src };
  if (!out.metadata || typeof out.metadata !== "object")
    out.metadata = { id: "", type: "domain", version: "" };
  if (typeof out.metadata.id !== "string")
    out.metadata.id = String(out.metadata.id ?? "");

  for (const k of [
    "entities",
    "linkages",
    "dataTypes",
    "sequences",
    "actions",
    "views",
    "menus",
    "medias",
    "trees",
    "dataRules",
    "uiRules",
    "uiPresets",
    "mixins",
    "accessRules",
    "localizations",
    "transitiveLinkages",
    "widgets",
  ]) {
    if (!Array.isArray(out[k])) out[k] = [];
  }
  for (const e of out.entities)
    if (!Array.isArray(e.attributes)) e.attributes = [];
  for (const v of out.views) {
    if (!Array.isArray(v.widgets) && v.widgets !== undefined) v.widgets = [];
    if (!Array.isArray(v.groups) && v.groups !== undefined) v.groups = [];
    if (!Array.isArray(v.views) && v.views !== undefined) v.views = [];
  }

  const res = out as unknown as DomainSchema;
  schemaCache.set(input as object, res);
  return res;
}

/** Поиск записи сущности по любой форме ссылки: FQID, локальный id, регистр. */
export function entityRecordOf(
  modelIndex: unknown,
  fqid: string,
): {
  fqid: string;
  entityId: string;
  domainId: string;
  name?: string;
  attributes: any[];
} | null {
  const idx = normalizeModelIndex(modelIndex) as any;
  const raw = String(fqid ?? "").trim();
  if (!raw) return null;
  const low = raw.toLowerCase();

  const direct = idx.entitiesByFqid[low];
  if (direct) return direct;

  const slash = low.indexOf("/");
  const localPart = slash > 0 ? low.slice(slash + 1) : low;
  const domainPart = slash > 0 ? low.slice(0, slash) : null;

  for (const e of idx.entities) {
    const eid = String(e?.entityId ?? e?.id ?? "").toLowerCase();
    const dom = String(e?.domainId ?? "").toLowerCase();
    if (eid !== localPart) continue;
    if (domainPart && dom && dom !== domainPart) continue;
    return e;
  }
  return null;
}

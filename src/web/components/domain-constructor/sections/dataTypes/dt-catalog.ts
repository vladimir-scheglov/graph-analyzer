import type { YamlDocument } from "../../yaml/document";
import {
  arr,
  domainOf,
  localId,
  low,
  readTypes,
  str,
  type DtKind,
} from "./dt-model";

/**
 * Каталог элементов для пикеров колонки таблицы.
 *
 * Zod для dataTypes[].attributes[].dataType проверяет вид типа только внутри
 * текущего домена: при FQID чужого домена валидация возвращает управление сразу.
 * Значит кросс-доменные Enum / Workflow допустимы — и должны предлагаться.
 *.Reference-колонки точно так же принимают FQID сущности.
 */

export interface CatalogType {
  /** значение для записи в схему: локальный id или FQID */
  value: string;
  id: string;
  name: string;
  domain: string;
  local: boolean;
  kind: DtKind;
  members: number;
  loaded: boolean;
}

export interface CatalogEntity {
  value: string;
  id: string;
  name: string;
  domain: string;
  local: boolean;
  attrs: number;
  loaded: boolean;
}

export interface DtCatalog {
  current: string;
  types: CatalogType[];
  entities: CatalogEntity[];
  domains: Array<{ id: string; loaded: boolean }>;
  loadedCount: number;
}

const countMembers = (node: any, kind: DtKind): number =>
  kind === "Enum"
    ? arr(node?.values).length
    : kind === "Workflow"
      ? arr(node?.statuses).length
      : arr(node?.attributes).length || arr(node?.columns).length;

export function buildCatalog(
  doc: YamlDocument,
  schema: any,
  modelIndex: any,
  excludeTypeId?: string,
): DtCatalog {
  const current = str(doc.get(["id"])) || str(schema?.metadata?.id);
  const cur = low(current);

  const types = new Map<string, CatalogType>();
  const entities = new Map<string, CatalogEntity>();
  const loaded = new Set<string>();
  const known = new Set<string>();
  if (cur) {
    loaded.add(cur);
    known.add(cur);
  }

  /* ── текущий домен: живой черновик ── */
  for (const t of readTypes(doc)) {
    if (excludeTypeId && t.id === excludeTypeId) continue;
    if (t.kind === "Table") continue;
    types.set(low(t.id), {
      value: t.id,
      id: t.id,
      name: t.name || t.id,
      domain: current,
      local: true,
      kind: t.kind,
      members: t.kind === "Enum" ? t.values.length : t.statuses.length,
      loaded: true,
    });
  }
  const localEntities = arr(doc.get(["entities"])).length
    ? arr(doc.get(["entities"]))
    : arr(schema?.entities);
  for (const e of localEntities) {
    const id = str(e?.id);
    if (!id) continue;
    entities.set(low(id), {
      value: id,
      id,
      name: str(e?.name) || id,
      domain: current,
      local: true,
      attrs: arr(e?.attributes).length,
      loaded: true,
    });
  }

  /* ── чужие домены: полные срезы схем ── */
  const sbd = (modelIndex?.schemasByDomain ?? {}) as Record<string, any>;
  for (const [domainId, snap] of Object.entries(sbd)) {
    const dom = low(domainId);
    known.add(dom);
    loaded.add(dom);
    if (dom === cur) continue;

    for (const d of arr(snap?.sections?.dataTypes?.items)) {
      const id = localId(d?.id);
      const kind = str(d?.dataType) || str(d?.kind);
      if (!id || (kind !== "Enum" && kind !== "Workflow")) continue;
      const key = low(`${domainId}/${id}`);
      if (types.has(key)) continue;
      types.set(key, {
        value: `${domainId}/${id}`,
        id,
        name: str(d?.name) || id,
        domain: str(domainId),
        local: false,
        kind: kind as DtKind,
        members: countMembers(d, kind as DtKind),
        loaded: true,
      });
    }
    for (const e of arr(snap?.sections?.entities?.items)) {
      const id = localId(e?.id);
      if (!id) continue;
      const key = low(`${domainId}/${id}`);
      if (entities.has(key)) continue;
      entities.set(key, {
        value: `${domainId}/${id}`,
        id,
        name: str(e?.name) || id,
        domain: str(domainId),
        local: false,
        attrs: arr(e?.attributes).length,
        loaded: true,
      });
    }
  }

  /* ── чужие домены: плоский индекс ── */
  for (const d of arr(modelIndex?.dataTypes)) {
    const rawId = str(d?.id);
    const dom = str(d?.domainId) || domainOf(rawId);
    const id = localId(rawId);
    const kind = str(d?.kind) || str(d?.dataType);
    if (!id || !dom || (kind !== "Enum" && kind !== "Workflow")) continue;
    known.add(low(dom));
    if (low(dom) === cur) continue;
    const key = low(`${dom}/${id}`);
    if (types.has(key)) continue;
    types.set(key, {
      value: `${dom}/${id}`,
      id,
      name: str(d?.name) || id,
      domain: dom,
      local: false,
      kind: kind as DtKind,
      members: numCount(d, kind as DtKind),
      loaded: loaded.has(low(dom)),
    });
  }
  for (const e of arr(modelIndex?.entities)) {
    const rawId = str(e?.id) || str(e?.entityId);
    const dom = str(e?.domainId) || domainOf(rawId);
    const id = localId(rawId);
    if (!id || !dom) continue;
    known.add(low(dom));
    if (low(dom) === cur) continue;
    const key = low(`${dom}/${id}`);
    if (entities.has(key)) continue;
    entities.set(key, {
      value: `${dom}/${id}`,
      id,
      name: str(e?.name) || id,
      domain: dom,
      local: false,
      attrs: numOrZero(e?.attributesCount),
      loaded: loaded.has(low(dom)),
    });
  }

  for (const d of arr(modelIndex?.domains)) {
    const id = str(d?.id);
    if (id) known.add(low(id));
  }

  const byDomain = (
    a: { local: boolean; domain: string; id: string },
    b: { local: boolean; domain: string; id: string },
  ) =>
    (a.local ? 0 : 1) - (b.local ? 0 : 1) ||
    a.domain.localeCompare(b.domain, "en") ||
    a.id.localeCompare(b.id, "en");

  return {
    current,
    types: [...types.values()].sort(byDomain),
    entities: [...entities.values()].sort(byDomain),
    domains: [...known]
      .sort((a, b) => a.localeCompare(b, "en"))
      .map((id) => ({ id, loaded: loaded.has(id) })),
    loadedCount: loaded.size,
  };
}

const numOrZero = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const numCount = (node: any, kind: DtKind): number =>
  kind === "Enum"
    ? numOrZero(node?.valuesCount) || arr(node?.values).length
    : kind === "Workflow"
      ? numOrZero(node?.statusesCount) || arr(node?.statuses).length
      : numOrZero(node?.attributesCount) || arr(node?.columns).length;

/** Опция для текущего значения, которого нет в каталоге — чтобы пикер не терял его. */
export function unknownTypeOption(
  value: string,
  current: string,
): CatalogType | null {
  if (!value) return null;
  const dom = domainOf(value);
  const id = localId(value);
  const local = !dom || low(dom) === low(current);
  return {
    value,
    id,
    name: id,
    domain: dom || current,
    local,
    kind: "Enum",
    members: 0,
    loaded: false,
  };
}

export function unknownEntityOption(
  value: string,
  current: string,
): CatalogEntity | null {
  if (!value) return null;
  const dom = domainOf(value);
  const id = localId(value);
  const local = !dom || low(dom) === low(current);
  return {
    value,
    id,
    name: id,
    domain: dom || current,
    local,
    attrs: 0,
    loaded: false,
  };
}

/**
 * Резолвер ссылок по ModelIndex.
 *
 * ModelIndex приходит из shared/model-types.ts — здесь используем
 * минимальный интерфейс, чтобы не тянуть весь пакет типов.
 */

export interface ModelIndexLike {
  generatedAt: string;
  domains: Array<{ id: string; name: string; version: string }>;
  entitiesByFqid: Record<string, unknown>;
  entityChildrenByFqid: Record<string, string[]>;
  mixinsByEntityFqid: Record<string, unknown[]>;
  entityLinkages: Array<{
    id: string;
    domainId: string;
    side1Fqid: string;
    side2Fqid: string;
    type: string;
    undirected?: boolean;
    attributes?: Array<{ id: string; dataType: string }>;
  }>;
  dataTypes: Array<{ id: string; domainId: string; kind: string }>;
  uiRules?: Array<{ id: string; domainId: string }>;
  actionsById: Record<string, unknown>;
  viewElementsByDomain: Record<string, Record<string, unknown>>;
  schemasByDomain: Record<
    string,
    {
      sections: {
        views: { items: Array<{ id: string; type: string; entity?: string, label?: string }> };
      };
      allViews?: Array<{
        id: string;
        type: string;
        entity?: string;
        parentViewId?: string;
      }>;
    }
  >;
  viewWidgets: Array<{
    id: string;
    domainId: string;
    parentViewId: string;
    type: string;
  }>;
  viewGroups: Array<{
    id: string;
    domainId: string;
    parentViewId: string;
    type: string;
  }>;
}

// ============ Утилиты ============

export function normalizeFqid(fqid: string): string {
  return fqid.toLowerCase();
}

export function splitFqid(
  fqid: string,
): { domainId: string; entityId: string } | null {
  const norm = normalizeFqid(fqid);
  const slash = norm.indexOf("/");
  if (slash < 0) return null;
  return { domainId: norm.slice(0, slash), entityId: norm.slice(slash + 1) };
}

export function makeFqid(domainId: string, entityId: string): string {
  return `${normalizeFqid(domainId)}/${entityId}`.toLowerCase();
}

// ============ Публичный API ============

export class RefResolver {
  constructor(private modelIndex: ModelIndexLike) {}

  // --- Домены ---

  hasDomain(domainId: string): boolean {
    const norm = domainId.toLowerCase();
    return this.modelIndex.domains.some((d) => d.id.toLowerCase() === norm);
  }

  listDomains(): Array<{ id: string; name: string }> {
    return this.modelIndex.domains.map((d) => ({ id: d.id, name: d.name }));
  }

  // --- Сущности ---

  /** FQID → entity-запись. Принимает и полный FQID, и (domainId + localId). */
  resolveEntity(fqidOrLocal: string, domainId?: string): unknown | undefined {
    const fqid = domainId
      ? makeFqid(domainId, fqidOrLocal)
      : normalizeFqid(fqidOrLocal);
    return this.modelIndex.entitiesByFqid[fqid];
  }

  /** Локальные сущности домена (для autocomplete). */
  listEntitiesInDomain(domainId: string): Array<{ id: string; name?: string }> {
    const domain = domainId.toLowerCase();
    const out: Array<{ id: string; name?: string }> = [];
    for (const fqid of Object.keys(this.modelIndex.entitiesByFqid)) {
      const slash = fqid.indexOf("/");
      if (slash < 0) continue;
      if (fqid.slice(0, slash) !== domain) continue;
      const entity = this.modelIndex.entitiesByFqid[fqid] as any;
      out.push({ id: fqid.slice(slash + 1), name: entity?.name });
    }
    return out;
  }

  // --- Data ID Ref / FQID → сущность по data ID ---

  /**
   * Резолв «Data ID Ref или FQID» в контексте домена.
   * 'Asset' → 'it.assets/Asset' (в domainId)
   * 'other.domain/Asset' → как есть.
   */
  resolveDataIdRef(ref: string, currentDomainId: string): string | null {
    const norm = ref.toLowerCase();
    if (norm.includes("/")) return norm;
    const fqid = makeFqid(currentDomainId, ref);
    return this.modelIndex.entitiesByFqid[fqid] ? fqid : null;
  }

  // --- Связи ---

  listLinkagesForEntity(
    entityFqid: string,
  ): Array<{ id: string; side1: string; side2: string }> {
    const norm = normalizeFqid(entityFqid);
    return this.modelIndex.entityLinkages
      .filter((l) => l.side1Fqid === norm || l.side2Fqid === norm)
      .map((l) => ({ id: l.id, side1: l.side1Fqid, side2: l.side2Fqid }));
  }

  findLinkage(
    linkageId: string,
  ): ModelIndexLike["entityLinkages"][number] | undefined {
    return this.modelIndex.entityLinkages.find((l) => l.id === linkageId);
  }

  // --- DataTypes ---

  resolveDataType(
    dataTypeId: string,
    domainId: string,
  ): { id: string; kind: string } | null {
    const norm = domainId.toLowerCase();
    const dt = this.modelIndex.dataTypes.find(
      (d) => d.id === dataTypeId && d.domainId.toLowerCase() === norm,
    );
    return dt ? { id: dt.id, kind: dt.kind } : null;
  }

  listDataTypesInDomain(domainId: string): Array<{ id: string; kind: string }> {
    const norm = domainId.toLowerCase();
    return this.modelIndex.dataTypes
      .filter((d) => d.domainId.toLowerCase() === norm)
      .map((d) => ({ id: d.id, kind: d.kind }));
  }

  // --- Views ---

  resolveView(
    viewId: string,
    domainId: string,
  ): { id: string; type: string } | null {
    const domain = this.modelIndex.schemasByDomain[domainId.toLowerCase()];
    if (!domain) return null;
    const views = domain.allViews ?? domain.sections.views.items;
    const view = views.find((v) => v.id === viewId);
    return view ? { id: view.id, type: view.type } : null;
  }

  listViewsInDomain(
    domainId: string,
  ): Array<{ id: string; type: string; entity?: string, label?: string }> {
    const domain = this.modelIndex.schemasByDomain[domainId.toLowerCase()];
    if (!domain) return [];
    return (domain.allViews ?? domain.sections.views.items).map((v) => ({
      id: v.id,
      type: v.type,
      label: v.label,
      entity: v.entity,
    }));
  }

  // --- Actions ---

  resolveAction(actionId: string): unknown | undefined {
    return this.modelIndex.actionsById[actionId];
  }

  // --- View widgets / groups (для автокомплита внутри view) ---

  listWidgetsInView(viewId: string): Array<{ id: string; type: string }> {
    return this.modelIndex.viewWidgets
      .filter((w) => w.parentViewId === viewId)
      .map((w) => ({ id: w.id, type: w.type }));
  }

  listGroupsInView(viewId: string): Array<{ id: string; type: string }> {
    return this.modelIndex.viewGroups
      .filter((g) => g.parentViewId === viewId)
      .map((g) => ({ id: g.id, type: g.type }));
  }
}

// ═══════════ Единый синтаксис ссылок ═══════════
export {
  parseAnyRef, stripEntityQualifier, localRefOf, groupRefOf, qualifiedRefOf,
  isCrossDomainRef, refDomainOf, unquoteRef, eqId, lowerIndex,
  type ParsedRef, type ParseOptions, type RefScope, type RefVerdict,
} from "../../../../shared/ref-syntax";

import {
  parseAnyRef, eqId, lowerIndex,
  type RefVerdict, type ParsedRef,
} from "../../../../shared/ref-syntax";

/** Минимальный срез индекса, нужный вердиктам. Все поля опциональны. */
export interface RefIndexLike {
  generatedAt?: string;
  domains?: Array<{ id: string }>;
  actions?: Array<{ id?: string; domainId?: string; type?: string }>;
  viewWidgets?: Array<{ id?: string; domainId?: string; parentViewId?: string; type?: string }>;
  entitiesByFqid?: Record<string, unknown>;
  schemasByDomain?: Record<string, any>;
}

const arrOf = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const idOf = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

export type DomainState = "loaded" | "unloaded" | "no-index";

export function crossDomainState(modelIndex: RefIndexLike | null | undefined, domain: string): DomainState {
  if (!modelIndex) return "no-index";
  const d = String(domain ?? "").toLowerCase();
  if (!d) return "no-index";
  const schemas = (modelIndex as any).schemasByDomain ?? {};
  if (Object.keys(schemas).some((k) => k.toLowerCase() === d)) return "loaded";
  if (arrOf(modelIndex.domains).some((x) => eqId(x?.id, d))) return "loaded";
  if (arrOf(modelIndex.actions).some((x) => eqId(x?.domainId, d))) return "loaded";
  if (arrOf(modelIndex.viewWidgets).some((x) => eqId(x?.domainId, d))) return "loaded";
  return "unloaded";
}

/** Схема домена из индекса (case-insensitive по ключу). */
function schemaOfDomain(modelIndex: any, domain: string): any | null {
  const map = modelIndex?.schemasByDomain ?? {};
  const key = Object.keys(map).find((k) => k.toLowerCase() === String(domain).toLowerCase());
  return key ? map[key] : null;
}

export function domainIdOfSchema(schema: any): string {
  return idOf(schema?.metadata?.id ?? schema?.domainId ?? schema?.id);
}

// ─────────── Действия ───────────
export function checkActionRef(
  ref: unknown, schema: any, modelIndex?: RefIndexLike | null,
): RefVerdict {
  const p = parseAnyRef(ref, { currentDomain: domainIdOfSchema(schema), entityQualifier: false });
  if (!p.raw) return "empty";
  if (p.scope === "external") return "external";

  if (p.scope !== "cross-domain") {
    return arrOf(schema?.actions).some((a) => eqId(a?.id, p.local)) ? "ok" : "missing";
  }
  const state = crossDomainState(modelIndex, p.domain!);
  if (state !== "loaded") return "unknown";

  const inList = arrOf(modelIndex?.actions).filter((a) => eqId(a?.domainId, p.domain));
  if (inList.length) return inList.some((a) => eqId(a?.id, p.local)) ? "ok" : "missing";

  const items = schemaOfDomain(modelIndex, p.domain!)?.sections?.actions?.items;
  if (Array.isArray(items)) return items.some((a: any) => eqId(a?.id, p.local)) ? "ok" : "missing";
  return "unknown";
}

/** Тип действия, если его удалось найти (для проверок «в footer только сценарии»). */
export function actionTypeOfRef(
  ref: unknown, schema: any, modelIndex?: RefIndexLike | null,
): string | null {
  const p = parseAnyRef(ref, { currentDomain: domainIdOfSchema(schema), entityQualifier: false });
  if (!p.raw) return null;
  if (p.scope !== "cross-domain") {
    const a = arrOf(schema?.actions).find((x) => eqId(x?.id, p.local));
    return a ? idOf(a.type) : null;
  }
  const a = arrOf(modelIndex?.actions).find((x) => eqId(x?.domainId, p.domain) && eqId(x?.id, p.local));
  if (a) return idOf(a.type);
  const items = schemaOfDomain(modelIndex, p.domain!)?.sections?.actions?.items;
  const hit = arrOf(items).find((x: any) => eqId(x?.id, p.local));
  return hit ? idOf(hit.type) : null;
}

// ─────────── Виджеты ───────────
export interface WidgetRefContext {
  currentDomain?: string;
  entityIds?: Iterable<string>;
  /** Виджеты текущего (резолвнутого) представления. */
  own?: Map<string, any> | Set<string>;
  /** Поиск квалифицированной ссылки Entity.widget по домену. */
  findByEntity?: (entityId: string, widgetId: string) => any | null;
  /** legacy-поведение findWidget: поиск по всем entity-view. */
  fallbackSearch?: (widgetId: string) => any | null;
  /** widgets[] уровня домена для external:. */
  domainWidgets?: Map<string, any> | Set<string>;
  modelIndex?: RefIndexLike | null;
}

export interface WidgetRefResult {
  verdict: RefVerdict;
  parsed: ParsedRef;
  node: any | null;
}

export function resolveWidgetRefUnified(raw: unknown, ctx: WidgetRefContext): WidgetRefResult {
  const p = parseAnyRef(raw, {
    currentDomain: ctx.currentDomain,
    entityIds: ctx.entityIds,
    entityQualifier: true,
  });
  const done = (verdict: RefVerdict, node: any = null): WidgetRefResult => ({ verdict, parsed: p, node });
  if (!p.raw) return done("empty");

  if (p.scope === "external") {
    if (!ctx.domainWidgets) return done("external");
    const hit = lowerIndex(ctx.domainWidgets).get(p.id.toLowerCase());
    return hit ? done("ok", hit === true ? { id: p.id } : hit) : done("missing");
  }

  if (p.scope === "cross-domain") {
    const state = crossDomainState(ctx.modelIndex, p.domain!);
    if (state !== "loaded") return done("unknown");
    const inList = arrOf(ctx.modelIndex?.viewWidgets).filter((w) => eqId(w?.domainId, p.domain));
    if (inList.length) return inList.some((w) => eqId(w?.id, p.id)) ? done("ok") : done("missing");
    const views = schemaOfDomain(ctx.modelIndex, p.domain!)?.sections?.views?.items;
    if (Array.isArray(views)) {
      const found = views.some((v: any) => arrOf(v?.widgets).some((w: any) => eqId(w?.id, p.id)));
      return done(found ? "ok" : "missing");
    }
    return done("unknown");
  }

  if (ctx.own) {
    const hit = lowerIndex(ctx.own).get(p.id.toLowerCase());
    if (hit) return done("ok", hit === true ? { id: p.id } : hit);
  }
  if (p.entity && ctx.findByEntity) {
    const hit = ctx.findByEntity(p.entity, p.id);
    if (hit) return done("ok", hit);
  }
  if (ctx.fallbackSearch) {
    const hit = ctx.fallbackSearch(p.id);
    if (hit) return done("ok", hit);
  }
  return done("missing");
}

// ─────────── Группы ───────────
export function checkGroupRef(
  ref: unknown,
  groups: Map<string, any> | Set<string>,
  currentDomain?: string,
): { verdict: RefVerdict; parsed: ParsedRef; node: any | null } {
  const p = parseAnyRef(ref, { currentDomain, entityQualifier: false });
  if (!p.raw) return { verdict: "empty", parsed: p, node: null };
  if (p.scope === "cross-domain") {
    return { verdict: "unknown", parsed: p, node: null };
  }
  const hit = lowerIndex(groups).get(p.local.toLowerCase());
  return hit
    ? { verdict: "ok", parsed: p, node: hit === true ? { id: p.local } : hit }
    : { verdict: "missing", parsed: p, node: null };
}

// ─────────── Атрибуты ───────────
export interface AttributeRefContext {
  currentDomain?: string;
  entityIds?: Iterable<string>;
  /** null-entity = атрибут текущей сущности/её предков. */
  hasAttribute: (entityId: string | null, attrId: string) => boolean;
  systemIds?: Set<string>;
  modelIndex?: RefIndexLike | null;
}

export function checkAttributeRef(raw: unknown, ctx: AttributeRefContext): RefVerdict {
  const p = parseAnyRef(raw, {
    currentDomain: ctx.currentDomain,
    entityIds: ctx.entityIds,
    entityQualifier: true,
  });
  if (!p.raw) return "empty";
  if (p.scope === "external") return "external";
  if (ctx.systemIds?.has(p.id)) return "ok";

  if (p.scope === "cross-domain") {
    const state = crossDomainState(ctx.modelIndex, p.domain!);
    if (state !== "loaded") return "unknown";
    const fqid = `${p.domain!.toLowerCase()}/${(p.entity ?? "").toLowerCase()}`;
    const rec: any = p.entity ? (ctx.modelIndex as any)?.entitiesByFqid?.[fqid] : null;
    if (!rec) return "unknown";
    const attrs = arrOf(rec.attributes);
    if (!attrs.length) return "unknown";
    return attrs.some((a: any) => eqId(a?.id, p.id)) ? "ok" : "missing";
  }
  return ctx.hasAttribute(p.entity, p.id) ? "ok" : "missing";
}
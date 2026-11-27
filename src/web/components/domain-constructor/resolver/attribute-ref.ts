/**
 * Резолв ссылок на атрибуты для клиентского линтера.
 *
 * Допустимые формы (docs «the reference to attribute is unreachable»):
 *   attrId                      — атрибут сущности представления или её родителей
 *   EntityId.attrId             — квалифицированная (родитель / другая сущность домена)
 *   domain.tld/EntityId.attrId  — FQID
 *   domain.tld/attrId           — FQID без квалификатора (сущность = entity представления)
 *
 * Инварианты:
 *  - FQID делится по ПЕРВОМУ "/" (домен содержит точки);
 *  - квалификатор Entity. снимается по САМОМУ ДЛИННОМУ известному id сущности,
 *    а не по первой/последней точке;
 *  - поиск атрибута идёт по всей цепочке inherits + примесей;
 *  - незагруженный домен ⇒ "unknown", а не "missing".
 *
 * ЧИСТЫЙ МОДУЛЬ: никаких хуков, вызывается из линтера и idle-расчётов.
 */

export type AttrVerdict = "ok" | "missing" | "unknown" | "external" | "empty";

export interface AttrResolution {
  verdict: AttrVerdict;
  raw: string;
  /** Домен ссылки (как записан), null для локальных. */
  domain: string | null;
  /** Квалификатор сущности, если был. */
  entity: string | null;
  /** Конечный id атрибута. */
  attribute: string;
  /** FQID сущности, в которой искали (lowercase). */
  entityFqid: string | null;
  reason?: string;
}

export interface AttrRefContext {
  /** DomainSchema текущего домена. */
  schema?: any;
  /** ModelIndex (необязателен — тогда кросс-домен = unknown). */
  modelIndex?: any;
  /** entity представления (или source.entity для list). */
  viewEntity?: string;
  /** Живой документ — приоритетнее schema при чтении entities. */
  doc?: any;
  /** Явный домен; иначе schema.metadata.id. */
  currentDomain?: string;
}

const S = (v: unknown): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);
const L = (v: unknown): string => S(v).trim().toLowerCase();
const ARR = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export const SYSTEM_ATTRS = new Set([
  "id",
  "label",
  "version",
  "createdat",
  "updatedat",
  "createdby",
  "updatedby",
  "organizationid",
  "domainid",
  "entityid",
  "entityname",
  "tenantid",
]);

const splitFqid = (raw: string): { domain: string | null; local: string } => {
  const i = raw.indexOf("/");
  return i > 0
    ? { domain: raw.slice(0, i), local: raw.slice(i + 1) }
    : { domain: null, local: raw };
};

const toFqid = (ref: string, fallbackDomain: string): string => {
  const { domain, local } = splitFqid(ref);
  return `${L(domain || fallbackDomain)}/${L(local)}`;
};

interface EntityRec {
  attributes: Set<string>;
  parents: string[];
}

/** Локальные сущности: сначала из doc (свежие правки), иначе из schema. */
function localEntities(
  ctx: AttrRefContext,
  domain: string,
): Map<string, EntityRec> {
  const map = new Map<string, EntityRec>();
  const fromDoc = ctx.doc ? ARR(ctx.doc.get?.(["entities"])) : [];
  const list = fromDoc.length ? fromDoc : ARR(ctx.schema?.entities);
  for (const e of list) {
    const id = L(e?.id);
    if (!id) continue;
    const parents = ARR(e?.inherits ?? e?.extends).length
      ? ARR(e?.inherits ?? e?.extends).map((p: unknown) => toFqid(S(p), domain))
      : e?.inherits || e?.extends
        ? [toFqid(S(e.inherits ?? e.extends), domain)]
        : [];
    map.set(`${domain}/${id}`, {
      attributes: new Set(
        ARR(e?.attributes)
          .map((a: any) => L(a?.id))
          .filter(Boolean),
      ),
      parents,
    });
  }
  return map;
}

function indexedEntity(modelIndex: any, fqid: string): EntityRec | null {
  const rec = modelIndex?.entitiesByFqid?.[fqid];
  if (!rec) return null;
  const rawParents = rec.inherits ?? rec.parents ?? rec.extends ?? [];
  const parents = (Array.isArray(rawParents) ? rawParents : [rawParents])
    .filter(Boolean)
    .map((p: unknown) => L(p));
  return {
    attributes: new Set(
      ARR(rec.attributes)
        .map((a: any) => L(a?.id))
        .filter(Boolean),
    ),
    parents,
  };
}

/** Атрибуты, приходящие из примесей, нацеленных на сущность. */
function mixinAttributes(modelIndex: any, fqid: string): Set<string> {
  const out = new Set<string>();
  for (const m of ARR(modelIndex?.mixinsByEntityFqid?.[fqid])) {
    for (const a of ARR(m?.attributes)) {
      const id = L(a?.id);
      if (id) out.add(id);
    }
  }
  return out;
}

function domainLoaded(modelIndex: any, domain: string): boolean {
  const d = L(domain);
  if (!d || !modelIndex) return false;
  const schemas = modelIndex.schemasByDomain ?? {};
  if (Object.keys(schemas).some((k) => L(k) === d)) return true;
  if (ARR(modelIndex.domains).some((x: any) => L(x?.id) === d)) return true;
  return Object.keys(modelIndex.entitiesByFqid ?? {}).some((k) =>
    k.startsWith(`${d}/`),
  );
}

/** Снимает квалификатор по самому длинному совпавшему id сущности. */
export function stripEntityQualifier(
  local: string,
  known: Iterable<string>,
): { entity: string | null; id: string } {
  const low = local.toLowerCase();
  let best: string | null = null;
  for (const e of known) {
    const el = S(e);
    if (!el) continue;
    if (
      low.startsWith(el.toLowerCase() + ".") &&
      (!best || el.length > best.length)
    )
      best = el;
  }
  return best
    ? { entity: best, id: local.slice(best.length + 1) }
    : { entity: null, id: local };
}

export function resolveAttributeRef(
  raw: unknown,
  ctx: AttrRefContext,
): AttrResolution {
  const s = S(raw).trim();
  const base: AttrResolution = {
    verdict: "empty",
    raw: s,
    domain: null,
    entity: null,
    attribute: s,
    entityFqid: null,
  };
  if (!s) return base;
  if (s.startsWith("external:"))
    return { ...base, verdict: "external", attribute: s.slice(9) };

  const currentDomain = L(ctx.currentDomain || ctx.schema?.metadata?.id || "");
  const viewEntityRaw = S(ctx.viewEntity);
  const viewSplit = splitFqid(viewEntityRaw);
  // Если entity представления — FQID, базовый домен берём из неё.
  const baseDomain = L(viewSplit.domain || currentDomain);

  const { domain, local } = splitFqid(s);
  const refDomain = L(domain || baseDomain);
  const crossDomain =
    !!domain && L(domain) !== currentDomain && L(domain) !== baseDomain;

  const locals = localEntities(ctx, baseDomain || currentDomain);
  const known = new Set<string>();
  for (const fqid of locals.keys())
    known.add(fqid.slice(fqid.indexOf("/") + 1));
  for (const fqid of Object.keys(ctx.modelIndex?.entitiesByFqid ?? {})) {
    if (fqid.startsWith(`${refDomain}/`))
      known.add(fqid.slice(refDomain.length + 1));
  }
  if (viewSplit.local) known.add(viewSplit.local);

  const q = stripEntityQualifier(local, known);
  const attrId = L(q.id || local);
  const entityLocal = q.entity ? L(q.entity) : L(viewSplit.local);

  if (!attrId) return { ...base, verdict: "empty" };
  if (SYSTEM_ATTRS.has(attrId)) {
    return {
      ...base,
      verdict: "ok",
      domain,
      entity: q.entity,
      attribute: attrId,
    };
  }
  if (!entityLocal) {
    return {
      ...base,
      verdict: "unknown",
      domain,
      entity: null,
      attribute: attrId,
      reason: "у представления не задана сущность",
    };
  }

  const targetFqid = `${refDomain}/${entityLocal}`;

  if (crossDomain && !domainLoaded(ctx.modelIndex, refDomain)) {
    return {
      ...base,
      verdict: "unknown",
      domain,
      entity: q.entity,
      attribute: attrId,
      entityFqid: targetFqid,
      reason: `домен «${domain}» не загружен в кэш`,
    };
  }

  // Поиск по цепочке наследования + примеси.
  const seen = new Set<string>();
  const queue = [targetFqid];
  let found = false;
  let anyResolved = false;
  while (queue.length) {
    const fqid = queue.shift()!;
    if (!fqid || seen.has(fqid)) continue;
    seen.add(fqid);
    const rec = locals.get(fqid) ?? indexedEntity(ctx.modelIndex, fqid);
    if (!rec) continue;
    anyResolved = true;
    if (rec.attributes.has(attrId)) {
      found = true;
      break;
    }
    if (mixinAttributes(ctx.modelIndex, fqid).has(attrId)) {
      found = true;
      break;
    }
    queue.push(...rec.parents);
  }

  if (found) {
    return {
      ...base,
      verdict: "ok",
      domain,
      entity: q.entity,
      attribute: attrId,
      entityFqid: targetFqid,
    };
  }
  if (!anyResolved) {
    // Сущность вообще не найдена — это отдельная ошибка (view.entity), не атрибута.
    return {
      ...base,
      verdict: crossDomain ? "unknown" : "missing",
      domain,
      entity: q.entity,
      attribute: attrId,
      entityFqid: targetFqid,
      reason: `сущность «${targetFqid}» не найдена`,
    };
  }
  return {
    ...base,
    verdict: "missing",
    domain,
    entity: q.entity,
    attribute: attrId,
    entityFqid: targetFqid,
    reason: `атрибут «${attrId}» не найден в «${entityLocal}» и её родителях`,
  };
}

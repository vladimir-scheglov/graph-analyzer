/**
 * Единый синтаксис ссылок конструктора.
 *
 * Формы ссылок (docs + zod):
 *   id                                  — локальная
 *   Entity.id                           — квалифицированная (атрибут/виджет)
 *   domain.tld/id                       — FQID
 *   domain.tld/Entity.id                — FQID квалифицированный
 *   external:<id>                       — элемент уровня домена (widgets[])
 *
 * Два инварианта, нарушение которых давало ложные ошибки:
 *   1) FQID делится по ПЕРВОМУ "/", а не по последнему и не по точке —
 *      и домен, и id содержат точки (`sgrc.evo.compliance.document/actions.create.x`).
 *   2) Квалификатор `Entity.` снимается ТОЛЬКО по совпадению с известным id
 *      сущности (самый длинный префикс). Никакого split(".").pop() —
 *      id групп/виджетов легально содержат точки (`tabs.info.summaryX`).
 */

export type RefScope = "local" | "same-domain" | "cross-domain" | "external";
export type RefVerdict = "ok" | "missing" | "unknown" | "external" | "empty";

export interface ParsedRef {
  raw: string;
  scope: RefScope;
  /** Домен как записан (case preserved), null для локальных ссылок. */
  domain: string | null;
  /** Часть после первого "/" либо вся строка. */
  local: string;
  /** Распознанный квалификатор сущности (case как в ссылке). */
  entity: string | null;
  /** Конечный id без квалификатора. */
  id: string;
  /** Для external:<id>. */
  externalId: string | null;
  /** Нижний регистр full-FQID, если домен указан. */
  fqid: string | null;
}

export interface ParseOptions {
  currentDomain?: string;
  /** Известные id сущностей — без них квалификатор не снимается. */
  entityIds?: Iterable<string>;
  /** Разрешать `Entity.` (атрибуты/виджеты — true, группы — false). По умолчанию true. */
  entityQualifier?: boolean;
}

const str = (v: unknown): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);
export const eqId = (a: unknown, b: unknown): boolean =>
  !!a && !!b && str(a).trim().toLowerCase() === str(b).trim().toLowerCase();

/** Снимает обрамляющие кавычки (для клиентского линтера по сырым строкам). */
export function unquoteRef(raw: unknown): string {
  const s = str(raw).trim();
  if (
    s.length >= 2 &&
    ((s[0] === '"' && s.endsWith('"')) || (s[0] === "'" && s.endsWith("'")))
  ) {
    return s.slice(1, -1);
  }
  return s;
}

export function stripEntityQualifier(
  local: string,
  entityIds: Iterable<string> | undefined,
): { entity: string | null; id: string } {
  const s = str(local);
  if (!s || !entityIds) return { entity: null, id: s };
  const low = s.toLowerCase();
  let best: string | null = null;
  for (const e of entityIds) {
    const el = str(e).trim();
    if (!el) continue;
    if (
      low.startsWith(el.toLowerCase() + ".") &&
      (!best || el.length > best.length)
    )
      best = el;
  }
  return best
    ? { entity: best, id: s.slice(best.length + 1) }
    : { entity: null, id: s };
}

export function parseAnyRef(raw: unknown, opts: ParseOptions = {}): ParsedRef {
  const s = str(raw).trim();
  const base: ParsedRef = {
    raw: s,
    scope: "local",
    domain: null,
    local: s,
    entity: null,
    id: s,
    externalId: null,
    fqid: null,
  };
  if (!s) return base;

  if (s.startsWith("external:")) {
    const id = s.slice("external:".length);
    return { ...base, scope: "external", local: id, id, externalId: id };
  }

  const slash = s.indexOf("/");
  const domain = slash > 0 ? s.slice(0, slash) : null;
  const local = slash > 0 ? s.slice(slash + 1) : s;
  const cross = !!domain && !eqId(domain, opts.currentDomain);
  const scope: RefScope = !domain
    ? "local"
    : cross
      ? "cross-domain"
      : "same-domain";

  const q =
    opts.entityQualifier === false
      ? { entity: null as string | null, id: local }
      : stripEntityQualifier(local, opts.entityIds);

  return {
    raw: s,
    scope,
    domain,
    local,
    entity: q.entity,
    id: q.id || local,
    externalId: null,
    fqid: domain ? `${domain.toLowerCase()}/${local.toLowerCase()}` : null,
  };
}

/** Замена localRef(ref, schema): снимает домен, если он свой. Чужой FQID остаётся как есть. */
export function localRefOf(raw: unknown, currentDomain?: string): string {
  const p = parseAnyRef(raw, { currentDomain, entityQualifier: false });
  return p.scope === "cross-domain" ? p.raw : p.local;
}

/** Ссылка на группу: только домен, БЕЗ снятия Entity. и без split("."). */
export function groupRefOf(raw: unknown, currentDomain?: string): string {
  return parseAnyRef(raw, { currentDomain, entityQualifier: false }).local;
}

/** Ссылка на атрибут/виджет: домен + квалификатор сущности. */
export function qualifiedRefOf(
  raw: unknown,
  currentDomain?: string,
  entityIds?: Iterable<string>,
): ParsedRef {
  return parseAnyRef(raw, { currentDomain, entityIds, entityQualifier: true });
}

export function isCrossDomainRef(
  raw: unknown,
  currentDomain?: string,
): boolean {
  return (
    parseAnyRef(raw, { currentDomain, entityQualifier: false }).scope ===
    "cross-domain"
  );
}

export function refDomainOf(raw: unknown): string | null {
  return parseAnyRef(raw, { entityQualifier: false }).domain;
}

/** Индекс id → нижний регистр, кэшируется по ссылке Map/Set. */
const lowCache = new WeakMap<object, Map<string, any>>();
export function lowerIndex<T>(
  src: Map<string, T> | Set<string>,
): Map<string, T | true> {
  let hit = lowCache.get(src as object) as Map<string, T | true> | undefined;
  if (hit) return hit;
  const m = new Map<string, T | true>();
  if (src instanceof Set)
    for (const k of src) m.set(str(k).toLowerCase(), true);
  else for (const [k, v] of src) m.set(str(k).toLowerCase(), v);
  lowCache.set(src as object, m as Map<string, any>);
  return m;
}

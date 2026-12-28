/**
 * Область видимости RQL-выражения: алиасы из from()/join()/with()
 * и каталог доменов инсталляции.
 *
 * from(['domain',] @Source[, @alias])
 * join('domain'|@cte, @Linkage[, @alias], on(...))
 * with(@alias, select(...))
 *
 * Псевдоним по умолчанию — имя источника (docs: «По умолчанию принимает
 * значение имени сущности или связи»), поэтому и @Source, и @alias
 * резолвятся в один и тот же источник.
 */

export interface CatalogAttr {
  id: string;
  dataType: string;
  /** Отображаемое имя атрибута (name из схемы) — для подсказок. */
  name?: string;
}

export interface CatalogSource {
  id: string;
  name: string;
  kind: "entity" | "linkage";
  attrs: CatalogAttr[];
  side1?: string;
  side2?: string;
}

export interface CatalogDomain {
  id: string;
  loaded: boolean;
  entities: Map<string, CatalogSource>;
  linkages: Map<string, CatalogSource>;
}

export interface RqlDomainCatalog {
  current: string;
  domains: Map<string, CatalogDomain>;
  list: Array<{ id: string; loaded: boolean }>;
}

export interface RqlBinding {
  alias: string;
  implicit: boolean;
  domain: string;
  sourceId: string;
  kind: "entity" | "linkage" | "cte";
  resolved: boolean;
  attrs: CatalogAttr[];
  /** Стороны связи — для проверки on()-условий. */
  side1?: string;
  side2?: string;
  linkageType?: string;
  reason?: "domain-not-loaded" | "source-not-found" | "cte";
  start: number;
  aliasStart: number;
  sourceStart: number;
  /** Границы объявления from()/join() — для перехода из панели области. */
  declStart: number;
  declEnd: number;
  callName: string;
}

export interface RqlScope {
  bindings: Map<string, RqlBinding>;
  domains: Set<string>;
  calls: RawCall[];
}

export interface RawCall {
  name: string;
  start: number;
  open: number;
  close: number;
  args: string[];
  argStarts: number[];
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);
const low = (v: unknown): string => str(v).trim().toLowerCase();

const SYS_ENTITY: CatalogAttr[] = [
  { id: "id", dataType: "Uuid" },
  { id: "label", dataType: "String" },
  { id: "version", dataType: "Integer" },
  { id: "createdAt", dataType: "Timestamp" },
  { id: "updatedAt", dataType: "Timestamp" },
  { id: "createdBy", dataType: "Reference" },
  { id: "updatedBy", dataType: "Reference" },
  { id: "organizationId", dataType: "Uuid" },
  { id: "domainId", dataType: "String" },
  { id: "entityId", dataType: "String" },
  { id: "tenantId", dataType: "Uuid" },
];

const SYS_LINKAGE: CatalogAttr[] = [
  { id: "id", dataType: "Uuid" },
  { id: "side1", dataType: "Uuid" },
  { id: "side2", dataType: "Uuid" },
  { id: "version", dataType: "Integer" },
  { id: "createdAt", dataType: "Timestamp" },
  { id: "updatedAt", dataType: "Timestamp" },
  { id: "createdBy", dataType: "Reference" },
  { id: "updatedBy", dataType: "Reference" },
  { id: "organizationId", dataType: "Uuid" },
];

export const SYS_ENTITY_IDS = new Set(SYS_ENTITY.map((a) => low(a.id)));
export const SYS_LINKAGE_IDS = new Set(SYS_LINKAGE.map((a) => low(a.id)));

/** Число объявленных (не системных) атрибутов bindings — для счётчика в ховере. */
export function declaredAttrCount(attrs: CatalogAttr[], kind: RqlBinding["kind"]): number {
  const sys = kind === "linkage" ? SYS_LINKAGE_IDS : SYS_ENTITY_IDS;
  return attrs.filter((a) => !sys.has(low(a.id))).length;
}

const CALL_RE =
  /^(from|join|innerjoin|leftjoin|rightjoin|fulljoin|from_ext|join_ext|with)$/i;

/* ═══════════════ каталог доменов ═══════════════ */

function collectEntityAttrs(
  raw: any,
  byId: Map<string, any>,
  out: Map<string, CatalogAttr>,
  seen: Set<string>,
): void {
  const id = low(raw?.id);
  if (!id || seen.has(id)) return;
  seen.add(id);
  for (const a of arr(raw?.attributes)) {
    const aid = str(a?.id);
    if (aid && !out.has(low(aid)))
      out.set(low(aid), { id: aid, dataType: str(a?.dataType) || "String", name: str(a?.name) || undefined });
  }
  const parent = raw?.inherits ?? raw?.extends;
  for (const p of Array.isArray(parent) ? parent : parent ? [parent] : []) {
    const ref = str(p);
    if (!ref || ref.includes("/")) continue;
    const parentNode = byId.get(low(ref));
    if (parentNode) collectEntityAttrs(parentNode, byId, out, seen);
  }
}

function makeDomain(id: string, loaded: boolean): CatalogDomain {
  return { id, loaded, entities: new Map(), linkages: new Map() };
}

function fillDomain(
  dom: CatalogDomain,
  rawEntities: any[],
  rawLinkages: any[],
): void {
  const byId = new Map<string, any>();
  for (const e of rawEntities) {
    const id = low(e?.id);
    if (id) byId.set(id, e);
  }

  for (const e of rawEntities) {
    const id = str(e?.id);
    if (!id) continue;
    const attrs = new Map<string, CatalogAttr>();
    collectEntityAttrs(e, byId, attrs, new Set());
    for (const s of SYS_ENTITY)
      if (!attrs.has(low(s.id))) attrs.set(low(s.id), s);
    dom.entities.set(low(id), {
      id,
      name: str(e?.name) || id,
      kind: "entity",
      attrs: [...attrs.values()],
    });
  }

  for (const l of rawLinkages) {
    const id = str(l?.id);
    if (!id) continue;
    const attrs = new Map<string, CatalogAttr>();
    for (const a of arr(l?.attributes)) {
      const aid = str(a?.id);
      if (aid)
        attrs.set(low(aid), {
          id: aid,
          dataType: str(a?.dataType) || "String",
          name: str(a?.name) || undefined,
        });
    }
    for (const s of SYS_LINKAGE)
      if (!attrs.has(low(s.id))) attrs.set(low(s.id), s);
    dom.linkages.set(low(id), {
      id,
      name: str(l?.name) || id,
      kind: "linkage",
      attrs: [...attrs.values()],
      side1: str(l?.side1),
      side2: str(l?.side2),
    });
  }
}

const catalogCache = new WeakMap<object, RqlDomainCatalog>();

export function buildDomainCatalog(
  schema: any,
  modelIndex: any,
): RqlDomainCatalog {
  const cacheKey = schema && typeof schema === "object" ? schema : null;
  if (cacheKey) {
    const hit = catalogCache.get(cacheKey);
    if (hit) return hit;
  }

  const current = str(schema?.metadata?.id);
  const domains = new Map<string, CatalogDomain>();
  const known = new Set<string>();

  if (current) {
    const dom = makeDomain(current, true);
    fillDomain(dom, arr(schema?.entities), arr(schema?.linkages));
    domains.set(low(current), dom);
    known.add(low(current));
  }

  // Плоские индексы несут ПОЛНЫЕ атрибуты сущностей/связей; schemasByDomain —
  // лишь саммари (без атрибутов). Строим карту полных данных по доменам.
  const flatEntities = arr(modelIndex?.entities);
  const flatLinkages = arr(modelIndex?.entityLinkages);
  const byDomainEntities = new Map<string, any[]>();
  const byDomainLinkages = new Map<string, any[]>();
  for (const e of flatEntities) {
    const d = low(e?.domainId);
    if (!d) continue;
    known.add(d);
    byDomainEntities.set(d, [...(byDomainEntities.get(d) ?? []), e]);
  }
  for (const l of flatLinkages) {
    const d = low(l?.domainId);
    if (!d) continue;
    known.add(d);
    byDomainLinkages.set(d, [...(byDomainLinkages.get(d) ?? []), l]);
  }
  const fullEntities = (d: string) => (byDomainEntities.get(d) ?? []).map((e) => ({ ...e, id: e?.entityId ?? e?.id }));

  const sbd = (modelIndex?.schemasByDomain ?? {}) as Record<string, any>;
  for (const [domainId, snap] of Object.entries(sbd)) {
    const key = low(domainId);
    known.add(key);
    if (key === low(current)) continue;
    const dom = makeDomain(domainId, true);
    const ents = fullEntities(key);
    fillDomain(
      dom,
      ents.length ? ents : arr(snap?.sections?.entities?.items),
      byDomainLinkages.get(key) ?? arr(snap?.sections?.linkages?.items),
    );
    domains.set(key, dom);
  }

  // Домены, отсутствующие в schemasByDomain, — из плоских индексов.
  for (const d of known) {
    if (domains.has(d)) continue;
    const ents = byDomainEntities.get(d) ?? [];
    const links = byDomainLinkages.get(d) ?? [];
    if (!ents.length && !links.length) continue;
    const dom = makeDomain(d, true);
    fillDomain(dom, fullEntities(d), links);
    domains.set(d, dom);
  }

  for (const d of arr(modelIndex?.domains)) {
    const id = str(d?.id);
    if (id) known.add(low(id));
  }

  const list = [...known]
    .sort((a, b) => a.localeCompare(b, "en"))
    .map((id) => ({ id, loaded: domains.has(id) }));

  const catalog: RqlDomainCatalog = { current, domains, list };
  if (cacheKey) catalogCache.set(cacheKey, catalog);
  return catalog;
}

/* ═══════════════ сканер вызовов ═══════════════ */

export function scanCalls(src: string): RawCall[] {
  const out: RawCall[] = [];
  let i = 0;
  let inStr = false,
    inLine = false,
    inBlock = false;

  while (i < src.length) {
    const c = src[i];
    if (inLine) {
      if (c === "\n") inLine = false;
      i++;
      continue;
    }
    if (inBlock) {
      if (c === "*" && src[i + 1] === "/") {
        inBlock = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (inStr) {
      if (c === "'") {
        if (src[i + 1] === "'") {
          i += 2;
          continue;
        }
        inStr = false;
      }
      i++;
      continue;
    }
    if (c === "'") {
      inStr = true;
      i++;
      continue;
    }
    if (c === "-" && src[i + 1] === "-") {
      inLine = true;
      i += 2;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      inBlock = true;
      i += 2;
      continue;
    }

    if (/[A-Za-z_]/.test(c)) {
      const s = i;
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      const name = src.slice(s, i);
      let j = i;
      while (j < src.length && /\s/.test(src[j])) j++;
      if (src[j] !== "(" || !CALL_RE.test(name)) continue;

      let depth = 0,
        k = j,
        q = false;
      const args: string[] = [];
      const argStarts: number[] = [];
      let argStart = j + 1;
      while (k < src.length) {
        const ch = src[k];
        if (q) {
          if (ch === "'") {
            if (src[k + 1] === "'") {
              k += 2;
              continue;
            }
            q = false;
          }
          k++;
          continue;
        }
        if (ch === "'") {
          q = true;
          k++;
          continue;
        }
        if (ch === "(") {
          depth++;
          k++;
          continue;
        }
        if (ch === ")") {
          depth--;
          if (depth === 0) {
            args.push(src.slice(argStart, k));
            argStarts.push(argStart);
            break;
          }
          k++;
          continue;
        }
        if (ch === "," && depth === 1) {
          args.push(src.slice(argStart, k));
          argStarts.push(argStart);
          argStart = k + 1;
          k++;
          continue;
        }
        k++;
      }
      if (depth > 0) {
        args.push(src.slice(argStart));
        argStarts.push(argStart);
      }
      out.push({
        name,
        start: s,
        open: j,
        close: Math.min(k, src.length),
        args,
        argStarts,
      });
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

/** Внутренний вызов from/join, содержащий позицию курсора. */
export function enclosingCall(src: string, offset: number): RawCall | null {
  let best: RawCall | null = null;
  for (const c of scanCalls(src)) {
    if (c.open < offset && offset <= c.close + 1) {
      if (!best || c.open > best.open) best = c;
    }
  }
  return best;
}

const AT_RE = /^@[A-Za-z_][A-Za-z0-9_]*$/;
const STR_RE = /^'([^']*)'$/;

export function callDomain(call: RawCall | null, current: string): string {
  if (!call) return current;
  for (const a of call.args) {
    const m = a.trim().match(STR_RE);
    if (m) return m[1] === "current" || !m[1] ? current : m[1];
  }
  return current;
}

/* ═══════════════ построение области ═══════════════ */

export interface ScopeContext {
  currentDomain?: string;
  catalog?: RqlDomainCatalog;
  entities: string[];
  linkages: string[];
}

export function buildRqlScope(src: string, ctx: ScopeContext): RqlScope {
  const calls = scanCalls(src);
  const bindings = new Map<string, RqlBinding>();
  const domains = new Set<string>();
  const current = str(ctx.currentDomain);
  const catalog = ctx.catalog;

  const put = (b: RqlBinding, key: string) => {
    const k = low(key);
    const prev = bindings.get(k);
    if (!prev || (prev.implicit && !b.implicit)) bindings.set(k, b);
  };

  for (const call of calls) {
    const lname = call.name.toLowerCase();
    const ats: Array<{ name: string; at: number }> = [];
    let domain = current;
    let domainSeen = false;

    call.args.forEach((rawArg, ai) => {
      const a = rawArg.trim();
      const base = call.argStarts[ai] ?? call.open + 1;
      const sm = a.match(STR_RE);
      if (sm && !domainSeen) {
        domainSeen = true;
        domain = sm[1] === "current" || !sm[1] ? current : sm[1];
        return;
      }
      if (AT_RE.test(a))
        ats.push({ name: a.slice(1), at: base + rawArg.indexOf("@") });
    });

    if (lname === "with") {
      const alias = ats[0];
      if (!alias) continue;
      const projected = new Map<string, CatalogAttr>();
      const body = call.args.slice(1).join(",");
      for (const m of body.matchAll(/@[A-Za-z_][\w]*\.([A-Za-z_][\w]*)/g)) {
        projected.set(low(m[1]), { id: m[1], dataType: "String" });
      }
      put(
        {
          alias: alias.name,
          implicit: false,
          domain: current,
          sourceId: alias.name,
          kind: "cte",
          resolved: true,
          attrs: [...projected.values()],
          reason: "cte",
          start: call.start,
          aliasStart: alias.at,
          sourceStart: alias.at,
          declStart: call.start,
          declEnd: call.close,
          callName: call.name,
        },
        alias.name,
      );
      continue;
    }

    const source = ats[0];
    if (!source) continue;
    const alias = ats[1] ?? source;
    if (domain) domains.add(domain);

    const dom = catalog?.domains.get(low(domain));
    let kind: RqlBinding["kind"] = "entity";
    let attrs: CatalogAttr[] = [];
    let resolved = false;
    let reason: RqlBinding["reason"];
    let side1: string | undefined;
    let side2: string | undefined;
    let linkageType: string | undefined;

    const cte = bindings.get(low(source.name));
    if (cte?.kind === "cte") {
      kind = "cte";
      attrs = cte.attrs;
      resolved = true;
      reason = "cte";
    } else if (!dom) {
      reason = "domain-not-loaded";
    } else {
      const ent = dom.entities.get(low(source.name));
      const lnk = dom.linkages.get(low(source.name));
      if (ent) {
        kind = "entity";
        attrs = ent.attrs;
        resolved = true;
      } else if (lnk) {
        kind = "linkage";
        attrs = lnk.attrs;
        resolved = true;
        side1 = lnk.side1;
        side2 = lnk.side2;
      } else if (ctx.entities.some((e) => low(e) === low(source.name))) {
        kind = "entity";
        resolved = true;
        attrs = SYS_ENTITY;
      } else if (ctx.linkages.some((e) => low(e) === low(source.name))) {
        kind = "linkage";
        resolved = true;
        attrs = SYS_LINKAGE;
      } else reason = "source-not-found";
    }

    const base: RqlBinding = {
      alias: alias.name,
      implicit: false,
      domain,
      sourceId: source.name,
      kind,
      resolved,
      attrs,
      side1,
      side2,
      linkageType,
      reason,
      start: call.start,
      aliasStart: alias.at,
      sourceStart: source.at,
      declStart: call.start,
      declEnd: call.close,
      callName: call.name,
    };
    put(base, alias.name);
    if (low(alias.name) !== low(source.name)) {
      put(
        { ...base, alias: source.name, implicit: true, aliasStart: source.at },
        source.name,
      );
    }
  }

  // Прямые ссылки @alias.attr без from()/join(): алиас = сущность или связь
  // текущего домена. Без этого completion не знал членов таких алиасов.
  const curDom = catalog?.domains.get(low(current));
  for (const m of src.matchAll(/@([A-Za-z_]\w*)\s*\./g)) {
    const name = m[1];
    const key = low(name);
    if (bindings.has(key) || SYSTEM_ALIAS_ROOTS.has(name.toUpperCase())) continue;
    const ent = curDom?.entities.get(key);
    const lnk = curDom?.linkages.get(key);
    const knownEntity = ctx.entities.some((e) => low(e) === key);
    const knownLinkage = ctx.linkages.some((e) => low(e) === key);
    if (!ent && !lnk && !knownEntity && !knownLinkage) continue;
    const isLinkage = !!lnk || (!ent && knownLinkage);
    const at = m.index ?? 0;
    put(
      {
        alias: name,
        implicit: true,
        domain: current,
        sourceId: name,
        kind: isLinkage ? "linkage" : "entity",
        resolved: true,
        attrs: ent?.attrs ?? lnk?.attrs ?? (isLinkage ? SYS_LINKAGE : SYS_ENTITY),
        side1: lnk?.side1,
        side2: lnk?.side2,
        start: at,
        aliasStart: at,
        sourceStart: at,
        declStart: at,
        declEnd: at,
        callName: "",
      },
      name,
    );
  }

  return { bindings, domains, calls };
}

/** Локальная часть ссылки без домена. */
export const localPart = (ref: unknown): string => {
  const s = low(ref);
  return s.includes("/") ? s.slice(s.indexOf("/") + 1) : s;
};

export interface JoinPair {
  left: string;
  right: string;
  leftAt: number;
  rightAt: number;
  callStart: number;
  callEnd: number;
  linkageAlias: string | null;
}

/** Пары eq(...) внутри on() у join — для проверки сторон. */
export function joinPairs(src: string, scope: RqlScope): JoinPair[] {
  const out: JoinPair[] = [];
  for (const call of scope.calls) {
    if (!/join/i.test(call.name)) continue;
    const onIdx = call.args.findIndex((a) => /^\s*on\s*\(/i.test(a));
    if (onIdx < 0) continue;
    const raw = call.args[onIdx];
    const base = call.argStarts[onIdx] ?? call.open + 1;
    const ats = call.args.map((a) => a.trim()).filter((a) => AT_RE.test(a));
    const linkageAlias = ats[1]?.slice(1) ?? ats[0]?.slice(1) ?? null;
    const re =
      /\beq\s*\(\s*(@[A-Za-z_]\w*\.[\w.]+)\s*,\s*(@[A-Za-z_]\w*\.[\w.]+)\s*\)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw))) {
      const head = m[0].indexOf(m[1]);
      const tail = m[0].lastIndexOf(m[2]);
      out.push({
        left: m[1],
        right: m[2],
        leftAt: base + m.index + head,
        rightAt: base + m.index + tail,
        callStart: call.start,
        callEnd: call.close,
        linkageAlias,
      });
    }
  }
  return out;
}

export const SYSTEM_ALIAS_ROOTS = new Set([
  "DOC",
  "ROW",
  "ITEM",
  "LINK",
  "ROOT",
  "CURRENTUSER",
  "CURRENTDATE",
  "CURRENTTIME",
  "CURRENTTIMESTAMP",
  "CURRENTDATETIME",
  "CURRENTDAYOFWEEK",
  "OPERATORS",
  "DEFAULT",
  "INDEX",
]);

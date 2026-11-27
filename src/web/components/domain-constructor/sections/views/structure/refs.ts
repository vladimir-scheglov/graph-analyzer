/** @deprecated Импортите из resolver/ref-resolver. Shim для обратной совместимости. */
export {
  parseAnyRef as splitFqidSafe,
  stripEntityQualifier,
  localRefOf as localPart,
  groupRefOf as localGroupRef,
  isCrossDomainRef as isCrossDomain,
  checkActionRef,
  lowerIndex as lowKeyIndex,
  crossDomainState,
  type RefVerdict,
} from "../../../resolver/ref-resolver";

import type { YamlDocument } from "../../../yaml/document";
import { lightOptions, indexOfId, cached, signature } from "./doc-index";
import {
  resolveWidgetRefUnified,
  type RefVerdict,
} from "../../../resolver/ref-resolver";

const rArr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const eq = (a: unknown, b: unknown) =>
  String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();

export function domainEntityIds(doc: YamlDocument): string[] {
  return lightOptions(doc, "entities", []).map((e) => e.id);
}

/** Doc-backed поиск квалифицированной ссылки Entity.widget внутри домена. */
function findQualifiedInDoc(
  doc: YamlDocument,
  entity: string,
  widgetId: string,
): any | null {
  const views = lightOptions(doc, "views", ["entity", "type"]);
  const target = views.find((v) => {
    if (v.type !== "entity") return false;
    const owner = v.entity ?? "";
    const local = owner.includes("/")
      ? owner.slice(owner.indexOf("/") + 1)
      : owner;
    return eq(local, entity);
  });
  if (!target) return null;
  const idx = indexOfId(doc, "views", target.id);
  if (idx < 0) return null;
  return cached(
    doc,
    `qw:${entity}.${widgetId}`,
    signature(doc, ["views"], { views: [idx] }),
    () =>
      rArr(doc.get(["views", idx, "widgets"])).find((w: any) =>
        eq(w?.id, widgetId),
      ) ?? null,
  );
}

export interface WidgetRefResolution {
  status: RefVerdict;
  raw: string;
  plainId: string;
  entity: string | null;
  crossDomain: string | null;
  node?: any;
}

/** Совместимая обёртка над единым резолвером для structure-model. */
export function resolveWidgetRef(
  raw: unknown,
  ctx: {
    currentDomain?: string;
    entityIds?: string[];
    doc?: YamlDocument | null;
    modelIndex?: any;
    lookup?: (idLower: string) => any | undefined;
  },
): WidgetRefResolution {
  const own = ctx.lookup ? { get: (k: string) => ctx.lookup!(k) } : undefined;
  const ownMap = new Map<string, any>();
  if (own) {
    // lookup — функция; прокидываем её через Set-подобный адаптер нельзя,
    // поэтому резолвим в два шага: сначала единый парсинг, затем lookup.
  }
  const r = resolveWidgetRefUnified(raw, {
    currentDomain: ctx.currentDomain,
    entityIds: ctx.entityIds,
    own: ownMap.size ? ownMap : undefined,
    findByEntity: ctx.doc
      ? (e, w) => findQualifiedInDoc(ctx.doc!, e, w)
      : undefined,
    modelIndex: ctx.modelIndex,
  });
  // lookup по резолвнутому представлению — приоритетнее doc-поиска
  const local = ctx.lookup?.(r.parsed.id.toLowerCase());
  const verdict: RefVerdict = local ? "ok" : r.verdict;
  return {
    status: verdict,
    raw: r.parsed.raw,
    plainId: r.parsed.id,
    entity: r.parsed.entity,
    crossDomain: r.parsed.scope === "cross-domain" ? r.parsed.domain : null,
    node: local ?? r.node ?? undefined,
  };
}

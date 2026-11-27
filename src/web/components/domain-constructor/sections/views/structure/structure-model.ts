import type { YamlDocument, YamlPath } from "../../../yaml/document";
import type { DomainSchema } from "../../../types";
import {
  cached,
  signature,
  indexOfId,
  refChain,
  sectionIndex,
} from "./doc-index";
import { domainEntityIds, isCrossDomain, localGroupRef, localPart, lowKeyIndex, resolveWidgetRef, stripEntityQualifier } from "./refs";

export const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown): string => (typeof v === "string" ? v : "");
export const low = (v: unknown): string => str(v).toLowerCase();

export function splitRef(ref: string): { domain: string | null; id: string } {
  const i = ref.indexOf("/");
  return i < 0
    ? { domain: null, id: ref }
    : { domain: ref.slice(0, i), id: ref.slice(i + 1) };
}
export function localId(ref: unknown, currentDomain?: string): string {
  const r = str(ref);
  if (!r) return "";
  const { domain, id } = splitRef(r);
  if (!domain) return r;
  return currentDomain && domain.toLowerCase() === currentDomain.toLowerCase()
    ? id
    : r;
}
export function isExternal(ref: unknown, currentDomain?: string): boolean {
  const { domain } = splitRef(str(ref));
  return (
    !!domain &&
    (!currentDomain || domain.toLowerCase() !== currentDomain.toLowerCase())
  );
}
export function uid(base: string, used: Set<string>): string {
  let id = base;
  let n = 2;
  while (used.has(id)) id = `${base}${n++}`;
  used.add(id);
  return id;
}
export function viewIndexOf(doc: YamlDocument, viewId: string): number {
  return indexOfId(doc, "views", viewId);
}
export function viewBase(doc: YamlDocument, viewId: string): YamlPath | null {
  const i = viewIndexOf(doc, viewId);
  return i < 0 ? null : ["views", i];
}
export function domainIdOf(doc: YamlDocument, schema?: DomainSchema): string {
  return str((schema as any)?.domainId) || str(doc.get(["id"]));
}
export function setArr(
  doc: YamlDocument,
  path: readonly (string | number)[],
  next: unknown[],
): void {
  (doc.doc as any).setIn(path as any, next);
}

// ============ Атрибуты сущности (с наследованием extends) ============
export interface AttrInfo {
  id: string;
  name?: string;
  dataType: string;
  required: boolean;
  system?: boolean;
}
export const SYSTEM_ATTRS: AttrInfo[] = [
  { id: "id", dataType: "Uuid", required: false, system: true },
  { id: "label", dataType: "String", required: false, system: true },
  { id: "version", dataType: "Integer", required: false, system: true },
  { id: "createdAt", dataType: "Timestamp", required: false, system: true },
  { id: "updatedAt", dataType: "Timestamp", required: false, system: true },
  { id: "createdBy", dataType: "Reference", required: false, system: true },
  { id: "updatedBy", dataType: "Reference", required: false, system: true },
];

function findEntity(doc: YamlDocument, id: string): any | null {
  return (
    arr(doc.get(["entities"])).find((e: any) => low(e?.id) === low(id)) ?? null
  );
}
function extEntity(modelIndex: any, fqid: string): any | null {
  const { domain, id } = splitRef(fqid);
  const items =
    modelIndex?.schemasByDomain?.[domain ?? ""]?.sections?.entities?.items;
  return arr(items).find((e: any) => low(e?.id) === low(id)) ?? null;
}

export function computeEntityAttrs(
  doc: YamlDocument,
  entityId: string,
  modelIndex?: any,
): { attrs: AttrInfo[]; found: boolean; external: string[] } {
  const map = new Map<string, AttrInfo>();
  for (const s of SYSTEM_ATTRS) map.set(low(s.id), { ...s });
  const external: string[] = [];
  const chain: any[] = [];
  const seen = new Set<string>();
  let cur = findEntity(doc, entityId);
  while (cur && !seen.has(low(cur.id))) {
    seen.add(low(cur.id));
    chain.push(cur);
    const ext = (cur as any).inherits ?? (cur as any).extends;
    const refs: string[] = Array.isArray(ext)
      ? ext.map(String)
      : ext
        ? [String(ext)]
        : [];
    let next: any = null;
    for (const r of refs) {
      next = r.includes("/") ? extEntity(modelIndex, r) : findEntity(doc, r);
      if (next) break;
      if (r.includes("/")) external.push(r);
    }
    cur = next;
  }
  for (let i = chain.length - 1; i >= 0; i--) {
    for (const a of arr(chain[i]?.attributes)) {
      const id = str(a?.id);
      if (!id) continue;
      map.set(low(id), {
        id,
        name: str(a?.name) || undefined,
        dataType: str(a?.dataType) || "String",
        required: arr(a?.constraints).some(
          (c: any) => low(c?.kind) === "required",
        ),
      });
    }
  }
  return { attrs: [...map.values()], found: chain.length > 0, external };
}

export function entityAttrs(
  doc: YamlDocument,
  entityId: string,
  modelIndex?: any,
): { attrs: AttrInfo[]; found: boolean; external: string[] } {
  const { chain } = refChain(doc, "entities", entityId, "extends");
  const sig =
    signature(doc, ["entities"], { entities: chain }) +
    `|mi:${modelIndex ? 1 : 0}`;
  return cached(doc, `attrs:${entityId}`, sig, () =>
    computeEntityAttrs(doc, entityId, modelIndex),
  );
}

/** Условно обязательные атрибуты из dataRules (толерантно к форме записи эффекта). */
export function conditionalRequired(
  doc: YamlDocument,
  entityId: string,
): Array<{ attribute: string; condition: string }> {
  const out: Array<{ attribute: string; condition: string }> = [];
  const hasReq = (e: any) =>
    e === "required" || e?.type === "required" || e?.required === true;
  for (const r of arr(doc.get(["dataRules"]))) {
    const re = str(r?.entity);
    if (re && low(re) !== low(entityId)) continue;
    const cond = str(r?.condition || r?.when || "");
    const ruleReq = r?.effect === "required" || arr(r?.effects).some(hasReq);
    for (const a of arr(r?.attributes)) {
      const id = str(a?.attribute || a?.id);
      if (!id) continue;
      if (ruleReq || a?.required === true || arr(a?.effects).some(hasReq)) {
        out.push({ attribute: id, condition: cond });
      }
    }
  }
  return out;
}

// ============ Резолв представления по цепочке inherits ============
export interface ResolvedView {
  view: any;
  widgets: Map<string, any>;
  groups: Map<string, any>;
  cards: Map<string, any>;
  ownWidgets: Set<string>;
  ownGroups: Set<string>;
  ownCards: Set<string>;
  chain: string[];
  externalInherits: boolean;
  doc: YamlDocument | null;
  entityIds: string[];
  modelIndex?: any;
}
const EMPTY_RV: ResolvedView = {
  view: null,
  widgets: new Map(),
  groups: new Map(),
  cards: new Map(),
  ownWidgets: new Set(),
  ownGroups: new Set(),
  ownCards: new Set(),
  chain: [],
  externalInherits: false,
  doc: null,
  entityIds: [],
  modelIndex: undefined,
};

function computeResolveView(
  doc: YamlDocument,
  chainIdx: number[],
  external: boolean,
  currentDomain?: string,
  modelIndex?: any,
): ResolvedView {
  const nodes: any[] = chainIdx.map((i) => doc.get(["views", i]) as any);
  const ids: string[] = nodes.map((v) => str(v?.id));
  if (!nodes.length) return EMPTY_RV;
  const ownEntity = localPart(nodes[0]?.entity, currentDomain);
  const rv: ResolvedView = {
    view: nodes[0],
    widgets: new Map(),
    groups: new Map(),
    cards: new Map(),
    ownWidgets: new Set(
      arr(nodes[0]?.widgets)
        .map((w: any) => str(w?.id))
        .filter(Boolean),
    ),
    ownGroups: new Set(
      arr(nodes[0]?.groups)
        .map((g: any) => str(g?.id))
        .filter(Boolean),
    ),
    ownCards: new Set(
      arr(nodes[0]?.views)
        .map((c: any) => str(c?.id))
        .filter(Boolean),
    ),
    chain: ids,
    externalInherits: external,
    doc,
    modelIndex,
    entityIds: [
      ...new Set([...domainEntityIds(doc), ownEntity].filter(Boolean)),
    ],
  };
  for (let i = nodes.length - 1; i >= 0; i--) {
    const v = nodes[i];
    const inherited = i > 0;
    for (const w of arr(v?.widgets)) {
      if (w?.id) rv.widgets.set(str(w.id), { ...w, inherited });
    }
    for (const g of arr(v?.groups)) {
      if (!g?.id) continue;
      const gid = str(g.id);
      const prev = rv.groups.get(gid);
      const node: any = { ...g, inherited };
      if (prev) {
        node._parentComponents = arr(prev.components);
        if (g.components === undefined) {
          node.components = prev.components;
          node._inheritedComponents = true;
        }
      }
      rv.groups.set(gid, node);
    }
    for (const c of arr(v?.views)) {
      if (!c?.id) continue;
      const cid = str(c.id);
      const prev = rv.cards.get(cid);
      const node: any = { ...c, inherited };
      if (prev) {
        for (const k of [
          "tabs",
          "form",
          "menu",
          "footer",
          "buttons",
          "block",
          "actionPanel",
          "onView",
        ]) {
          if (c[k] === undefined && prev[k] !== undefined) node[k] = prev[k];
        }
      }
      rv.cards.set(cid, node);
    }
  }
  return rv;
}

export function resolveView(
  doc: YamlDocument,
  viewId: string,
  currentDomain?: string,
  modelIndex?: any,
): ResolvedView {
  const { chain, external } = refChain(
    doc,
    "views",
    viewId,
    "inherits",
    currentDomain,
  );
  if (!chain.length) return EMPTY_RV;
  const sig =
    signature(doc, ["views", "entities"], { views: chain }) +
    `|mi:${modelIndex ? 1 : 0}`;
  return cached(doc, `rv:${viewId}:${currentDomain ?? ""}`, sig, () =>
    computeResolveView(doc, chain, external, currentDomain, modelIndex),
  );
}

// ============ Компоненты группы с раскрытием inherit ============
export interface CompItem {
  kind: "widget" | "block" | "tab" | "external";
  ref: string; // нормализованный id (для переходов/подсчёта)
  rawRef: string; // как записано в YAML (для отображения)
  node?: any;
  missing?: boolean;
  inherited?: boolean;
  scope?: "local" | "qualified" | "cross-domain";
  rawIndex: number;
}

export function computeExpandComponents(
  group: any,
  rv: ResolvedView,
  currentDomain?: string,
): CompItem[] {
  const out: CompItem[] = [];
  const parent = arr(group?._parentComponents);
  const pushRef = (entry: any, idx: number, inherited: boolean) => {
    const kind =
      entry?.widget !== undefined
        ? "widget"
        : entry?.block !== undefined
          ? "block"
          : entry?.tab !== undefined
            ? "tab"
            : null;
    if (!kind) return;
    const rawRef = str(entry[kind]);
    if (!rawRef) return;

    if (kind === "widget") {
      const r = resolveWidgetRef(rawRef, {
        currentDomain,
        entityIds: rv.entityIds,
        doc: rv.doc,
        modelIndex: rv.modelIndex,
        lookup: (idLow) => lowKeyIndex(rv.widgets).get(idLow),
      });
      out.push({
        kind: r.status === "external" ? "external" : "widget",
        ref: r.plainId,
        rawRef,
        node: r.node ?? undefined,
        missing: r.status === "missing",
        scope: r.crossDomain
          ? "cross-domain"
          : r.entity
            ? "qualified"
            : "local",
        inherited: inherited || !!r.node?.inherited,
        rawIndex: idx,
      });
      return;
    }

    const id = localGroupRef(rawRef, currentDomain);
    const node = getGroup(rv, id);
    out.push({
      kind,
      ref: id,
      rawRef,
      node,
      missing: !node && !isCrossDomain(rawRef, currentDomain),
      inherited: inherited || !!node?.inherited,
      rawIndex: idx,
    });
  };
  const own = group?.components;
  if (own === undefined) {
    parent.forEach((e: any, i: number) => pushRef(e, i, true));
    return out;
  }
  arr(own).forEach((entry: any, i: number) => {
    if (entry && entry.inherit !== undefined) {
      const inh = entry.inherit;
      const exW = new Set(
        arr(inh?.except)
          .map((e: any) => str(e?.widget))
          .filter(Boolean),
      );
      const exB = new Set(
        arr(inh?.except)
          .map((e: any) => str(e?.block))
          .filter(Boolean),
      );
      if (str(inh?.mode || inh?.type) === "override") return;
      parent.forEach((pe: any) => {
        if (pe?.widget !== undefined && exW.has(str(pe.widget))) return;
        if (pe?.block !== undefined && exB.has(str(pe.block))) return;
        pushRef(pe, i, true);
      });
      return;
    }
    pushRef(entry, i, false);
  });
  return out;
}

/** Сколько раз виджет упомянут в компонентах групп (для бейджа «не размещён»). */
export function computeWidgetUsage(
  rv: ResolvedView,
  currentDomain?: string,
): Map<string, number> {
  const m = new Map<string, number>();
  for (const g of rv.groups.values()) {
    for (const c of expandComponents(g, rv, currentDomain)) {
      if (c.kind === "widget") m.set(c.ref, (m.get(c.ref) ?? 0) + 1);
    }
  }
  return m;
}

/** Атрибуты, реально покрытые формой (рекурсивно по блокам). */
export function computeCollectFormAttributes(
  formGroup: any,
  rv: ResolvedView,
  currentDomain?: string,
): Set<string> {
  const out = new Set<string>();
  const visited = new Set<string>();
  const walk = (g: any) => {
    const gid = str(g?.id);
    if (!g || visited.has(gid)) return;
    visited.add(gid);
    for (const c of expandComponents(g, rv, currentDomain)) {
      if (c.kind === "widget" && c.node) {
        if (str(c.node.type) === "attribute" && c.node.attribute) {
          const local = localId(c.node.attribute, currentDomain);
          out.add(low(stripEntityQualifier(local, rv.entityIds).id));
        }
      } else if (c.kind === "block" && c.node) {
        walk(c.node);
      }
    }
  };
  walk(formGroup);
  return out;
}

const compCache = new WeakMap<object, WeakMap<object, CompItem[]>>();
export function expandComponents(
  group: any,
  rv: ResolvedView,
  currentDomain?: string,
): CompItem[] {
  if (!group) return [];
  let byRv = compCache.get(rv);
  if (!byRv) {
    byRv = new WeakMap();
    compCache.set(rv, byRv);
  }
  const key = currentDomain ?? "";
  let byDomain = byRv.get(group) as any;
  if (!byDomain) {
    byDomain = new Map();
    byRv.set(group, byDomain);
  }
  const hit = byDomain.get(key);
  if (hit) return hit;
  const value = computeExpandComponents(group, rv, currentDomain);
  byDomain.set(key, value);
  return value;
}

const usageCache = new WeakMap<object, Map<string, Map<string, number>>>();
export function widgetUsage(
  rv: ResolvedView,
  currentDomain?: string,
): Map<string, number> {
  let m = usageCache.get(rv);
  if (!m) {
    m = new Map();
    usageCache.set(rv, m);
  }
  const key = currentDomain ?? "";
  const hit = m.get(key);
  if (hit) return hit;
  const value = computeWidgetUsage(rv, currentDomain);
  m.set(key, value);
  return value;
}

const formAttrCache = new WeakMap<object, WeakMap<object, Set<string>>>();
export function collectFormAttributes(
  formGroup: any,
  rv: ResolvedView,
  currentDomain?: string,
): Set<string> {
  if (!formGroup) return new Set();
  let byRv = formAttrCache.get(rv);
  if (!byRv) {
    byRv = new WeakMap();
    formAttrCache.set(rv, byRv);
  }
  const hit = byRv.get(formGroup);
  if (hit) return hit;
  const value = computeCollectFormAttributes(formGroup, rv, currentDomain);
  byRv.set(formGroup, value);
  return value;
}

export function getGroup(rv: ResolvedView, id: string): any | undefined {
  return rv.groups.get(id) ?? lowKeyIndex(rv.groups).get(id.toLowerCase());
}
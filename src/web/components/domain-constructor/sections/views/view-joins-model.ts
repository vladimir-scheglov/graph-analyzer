/**
 * Звенья (joins) списочных И древовидных представлений.
 *
 * Поддерживаемые формы source.joins[]:
 *   - id: requirementLink
 *     linkage: RequirementValues_Requirements          # строка
 *   - id: StandardRequirementLink
 *     linkage: { id: RequirementValues_Requirements }  # объект
 *     entity: StandardRequirementValues                # явная целевая сущность
 *
 * Колонка может ссылаться на:
 *   join: <id из source.joins>            — присоединённая связь представления
 *   join: <id из transitiveLinkages>      — транзитивная связь домена
 *   linkage: <id связи>                   — прямая связь (несовместима с join)
 *
 * ЧИСТЫЙ МОДУЛЬ: без React, вызывается из линтера и idle-расчётов.
 */
import type { DomainSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import {
  entityInfo,
  fqidOf,
  resolveLinkage,
  resolveTree,
  shortRef,
} from "../transitiveLinkages/transitive-model";

export const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);
const low = (v: unknown): string => str(v).trim().toLowerCase();

export const SYSTEM_ATTRS = new Set([
  "id",
  "label",
  "version",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
  "organizationId",
  "domainId",
  "entityId",
  "entityName",
  "tenantId",
]);

export type LinkageForm = "string" | "object";

export interface JoinChainHop {
  name: string;
  fqid: string;
  via?: string;
}

export interface JoinChoice {
  value: string;
  origin: "source" | "transitive";
  group: string;
  badge: string;
  glyph: string;
  hue: string;
  depth: number;
  linkageRef: string;
  linkageName: string;
  targetFqid: string | null;
  targetName: string;
  fromName: string;
  chain: JoinChainHop[];
  treeId?: string;
  usedBy: number;
  resolved: boolean;
  ambiguous: boolean;
  problem?: string;
}

/* ═══════════ Корневая сущность представления ═══════════ */

/** Для tree корень берётся из trees[].hierarchy.entity, а не из source.entity. */
export function rootEntityOfView(
  schema: DomainSchema,
  raw: Record<string, unknown> | null,
): string {
  if (!raw) return "";
  const type = str(raw.type);
  const source = raw.source as Record<string, unknown> | undefined;
  if (type === "list") return str(source?.entity);
  if (type === "tree") {
    const treeId = str(source?.tree) || str(raw.tree);
    const tree = arr((schema as any).trees).find(
      (t: any) => low(t?.id) === low(treeId),
    );
    const hierarchyEntity = str((tree as any)?.hierarchy?.entity);
    return hierarchyEntity || str(source?.entity);
  }
  return str(raw.entity);
}

export function treeRefOfView(raw: Record<string, unknown> | null): string {
  if (!raw) return "";
  const source = raw.source as Record<string, unknown> | undefined;
  return str(source?.tree) || str(raw.tree);
}

/** Все сущности иерархии дерева представления (для релевантности транзитивных связей). */
export function treeEntityFqids(
  schema: DomainSchema,
  raw: Record<string, unknown> | null,
): Set<string> {
  const out = new Set<string>();
  const treeId = treeRefOfView(raw);
  if (!treeId) return out;
  const tree = arr((schema as any).trees).find(
    (t: any) => low(t?.id) === low(treeId),
  );
  const walk = (node: any) => {
    const e = str(node?.entity);
    if (e) out.add(fqidOf(schema, e));
    for (const c of arr(node?.children)) walk(c);
  };
  walk((tree as any)?.hierarchy);
  return out;
}

/* ═══════════ Чтение source.joins ═══════════ */

export function linkageRefOf(value: unknown): {
  ref: string;
  form: LinkageForm;
} {
  if (typeof value === "string") return { ref: value, form: "string" };
  if (value && typeof value === "object")
    return { ref: str((value as any).id), form: "object" };
  return { ref: "", form: "string" };
}

/* ═══════════ Разрешение звена ═══════════ */

const treeCache = new WeakMap<object, Map<string, any[]>>();

function resolvedTransitive(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: any,
): any[] {
  let byTree = treeCache.get(schema as object);
  if (!byTree) {
    byTree = new Map();
    treeCache.set(schema as object, byTree);
  }
  const key = `${str(tree?.id)}#${str(tree?.entity)}`;
  const hit = byTree.get(key);
  if (hit) return hit;
  let nodes: any[] = [];
  try {
    nodes = arr(resolveTree(schema, modelIndex, tree));
  } catch {
    nodes = [];
  }
  byTree.set(key, nodes);
  return nodes;
}

/** Потомки сущности по индексу модели — для полиморфных целей звена. */
export function descendantFqids(
  modelIndex: ModelIndexLike,
  fqid: string,
  limit = 64,
): string[] {
  const out: string[] = [];
  const children = (modelIndex as any)?.entityChildrenByFqid ?? {};
  const seen = new Set<string>([low(fqid)]);
  const queue = [low(fqid)];
  while (queue.length && out.length < limit) {
    const cur = queue.shift()!;
    for (const child of arr(children[cur])) {
      const c = low(child);
      if (!c || seen.has(c)) continue;
      seen.add(c);
      out.push(c);
      queue.push(c);
    }
  }
  return out;
}

/* ═══════════ Каталог доступных join ═══════════ */

export function joinCatalog(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  raw: Record<string, unknown> | null,
): JoinChoice[] {
  const out: JoinChoice[] = [];
  if (!raw) return out;
  const rootEntity = rootEntityOfView(schema, raw);
  const rootFqid = rootEntity ? fqidOf(schema, rootEntity) : "";
  const rootName = rootFqid
    ? entityInfo(schema, modelIndex, rootFqid).name
    : "";
  const hierarchy = treeEntityFqids(schema, raw);
  const columns = arr((raw.table as any)?.columns);
  const usage = new Map<string, number>();
  for (const c of columns) {
    const j = str(c?.join);
    if (j) usage.set(low(j), (usage.get(low(j)) ?? 0) + 1);
  }

  for (const join of readSourceJoins(raw)) {
    if (!join.id) continue;
    const r = resolveSourceJoin(schema, modelIndex, rootFqid, join);
    out.push({
      value: join.id,
      origin: "source",
      group: "Присоединённые связи представления",
      badge: "join",
      glyph: "⇄",
      hue: "--ent-blue",
      depth: 1,
      linkageRef: r.linkageRef,
      linkageName: r.linkageName,
      targetFqid: r.targetFqid,
      targetName: r.targetName,
      fromName: rootName,
      chain: [
        { name: rootName || shortRef(rootEntity), fqid: rootFqid },
        {
          name: r.targetName || "—",
          fqid: r.targetFqid ?? "",
          via: r.linkageName || r.linkageRef,
        },
      ],
      usedBy: usage.get(low(join.id)) ?? 0,
      resolved: r.resolved,
      ambiguous: r.ambiguous,
      problem: r.problem,
    });
  }

  for (const tree of arr((schema as any).transitiveLinkages)) {
    const treeRoot = fqidOf(schema, str(tree?.entity));
    const isRoot = !!rootFqid && treeRoot === rootFqid;
    const inHierarchy = hierarchy.has(treeRoot);
    const group = isRoot
      ? "Транзитивные · корень представления"
      : inHierarchy
        ? "Транзитивные · узлы дерева"
        : "Транзитивные · прочие деревья домена";
    const nodes = resolvedTransitive(schema, modelIndex, tree);
    const byId = new Map<string, any>(nodes.map((n: any) => [str(n?.id), n]));
    for (const n of nodes) {
      const id = str(n?.id);
      if (!id) continue;
      const chain: JoinChainHop[] = [];
      let cur: any = n;
      const guard = new Set<string>();
      while (cur && !guard.has(str(cur.id))) {
        guard.add(str(cur.id));
        chain.unshift({
          name: str(cur?.targetName) || shortRef(str(cur?.targetFqid)),
          fqid: str(cur?.targetFqid),
          via: str(cur?.linkage?.name) || str(cur?.join?.linkage),
        });
        cur = cur?.parentId ? byId.get(str(cur.parentId)) : null;
      }
      chain.unshift({
        name: str(n?.fromName) || rootName,
        fqid: str(n?.fromFqid),
      });
      const depth = Number(n?.depth) || chain.length - 1;
      out.push({
        value: id,
        origin: "transitive",
        group,
        badge: `↳${depth}`,
        glyph: "↳",
        hue: isRoot
          ? "--ent-cyan"
          : inHierarchy
            ? "--ent-teal"
            : "--ent-violet",
        depth,
        linkageRef: str(n?.join?.linkage),
        linkageName: str(n?.linkage?.name) || str(n?.join?.linkage),
        targetFqid: str(n?.targetFqid) || null,
        targetName: str(n?.targetName) || "",
        fromName: str(n?.fromName) || "",
        chain,
        treeId: str(tree?.id),
        usedBy: usage.get(low(id)) ?? 0,
        resolved: !!n?.reachable && !!n?.targetFqid,
        ambiguous: !!n?.ambiguous,
        problem: !n?.linkage
          ? `Связь «${str(n?.join?.linkage)}» не найдена`
          : !n?.reachable
            ? "Целевая сущность недостижима из корня дерева"
            : undefined,
      });
    }
  }

  const rank = (c: JoinChoice) =>
    c.origin === "source"
      ? 0
      : c.group.includes("корень")
        ? 1
        : c.group.includes("узлы")
          ? 2
          : 3;
  return out.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.depth - b.depth ||
      a.value.localeCompare(b.value, "ru"),
  );
}

export function findJoinChoice(
  catalog: JoinChoice[],
  id: string,
): JoinChoice | null {
  const key = low(id);
  return catalog.find((c) => low(c.value) === key) ?? null;
}

/* ═══════════ Атрибуты для колонки ═══════════ */

export interface AttrChoice {
  value: string;
  label: string;
  hint: string;
  group: string;
  badge?: string;
}

export function columnTargetFqid(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  raw: Record<string, unknown> | null,
  column: Record<string, unknown> | null,
  catalog: JoinChoice[],
): string | null {
  const rootEntity = rootEntityOfView(schema, raw);
  const rootFqid = rootEntity ? fqidOf(schema, rootEntity) : null;
  const joinId = str(column?.join);
  if (joinId) return findJoinChoice(catalog, joinId)?.targetFqid ?? null;
  const linkageRef = str(column?.linkage);
  if (linkageRef) {
    const l = resolveLinkage(schema, modelIndex, linkageRef);
    if (!l) return null;
    const s1 = low(l.side1Fqid),
      s2 = low(l.side2Fqid);
    if (rootFqid && s1 === low(rootFqid)) return l.side2Fqid;
    if (rootFqid && s2 === low(rootFqid)) return l.side1Fqid;
    return l.side2Fqid ?? null;
  }
  return rootFqid;
}

export function columnAttributeChoices(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  raw: Record<string, unknown> | null,
  column: Record<string, unknown> | null,
  catalog: JoinChoice[],
): {
  choices: AttrChoice[];
  targetFqid: string | null;
  targetName: string;
  viaJoin: boolean;
} {
  const targetFqid = columnTargetFqid(schema, modelIndex, raw, column, catalog);
  const viaJoin = !!str(column?.join);
  if (!targetFqid)
    return { choices: [], targetFqid: null, targetName: "", viaJoin };
  const info = entityInfo(schema, modelIndex, targetFqid);
  const choices: AttrChoice[] = [];
  for (const a of arr((info as any)?.attributes)) {
    const id = str(a?.id);
    if (!id) continue;
    choices.push({
      value: id,
      label: str(a?.name) || id,
      hint: `${id} · ${str(a?.dataType) || "—"}`,
      group: SYSTEM_ATTRS.has(id)
        ? "Системные атрибуты"
        : `Атрибуты · ${info.name || shortRef(targetFqid)}`,
      badge: str(a?.dataType) || undefined,
    });
  }
  for (const id of SYSTEM_ATTRS) {
    if (choices.some((c) => c.value === id)) continue;
    choices.push({
      value: id,
      label: id,
      hint: "Системный атрибут",
      group: "Системные атрибуты",
      badge: "sys",
    });
  }
  const linkageRef = str(column?.linkage);
  if (linkageRef && !viaJoin) {
    const l = resolveLinkage(schema, modelIndex, linkageRef);
    for (const a of arr((l as any)?.attributes)) {
      const id = str(a?.id);
      if (!id) continue;
      choices.push({
        value: id,
        label: str(a?.name) || id,
        hint: `${id} · атрибут связи`,
        group: `Атрибуты связи · ${l?.name || l?.id}`,
        badge: str(a?.dataType) || "linkage",
      });
    }
  }
  return {
    choices,
    targetFqid,
    targetName: info.name || shortRef(targetFqid),
    viaJoin,
  };
}

/* ═══════════ Валидация ═══════════ */

export interface JoinIssue {
  severity: "error" | "warning";
  message: string;
  tab: "main" | "columns" | "table";
  selectKey?: string;
}

const JOIN_ID_RE = /^[A-Za-z][A-Za-z0-9_]{0,29}$/;

export function validateViewJoins(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  raw: Record<string, unknown> | null,
  viewId: string,
): JoinIssue[] {
  const out: JoinIssue[] = [];
  if (!raw) return out;
  const type = str(raw.type);
  if (type !== "list" && type !== "tree") return out;

  const rootEntity = rootEntityOfView(schema, raw);
  const rootFqid = rootEntity ? fqidOf(schema, rootEntity) : "";
  const joins = readSourceJoins(raw);
  const catalog = joinCatalog(schema, modelIndex, raw);
  const known = new Set(catalog.map((c) => low(c.value)));
  const seen = new Set<string>();

  if (type === "tree" && !treeRefOfView(raw)) {
    out.push({
      severity: "error",
      message: "Дерево: не задано source.tree",
      tab: "main",
      selectKey: `view:${viewId}`,
    });
  }

  for (const j of joins) {
    const sel = `view:${viewId}/join:${j.id}`;
    if (!j.id)
      out.push({
        severity: "error",
        message: `Звено #${j.index + 1}: не задан ID`,
        tab: "main",
        selectKey: sel,
      });
    else {
      if (!JOIN_ID_RE.test(j.id))
        out.push({
          severity: "error",
          message: `Звено «${j.id}»: ID — латиница, цифры, _, до 30 символов, начинается с буквы`,
          tab: "main",
          selectKey: sel,
        });
      if (seen.has(low(j.id)))
        out.push({
          severity: "error",
          message: `Звено «${j.id}»: ID встречается дважды в source.joins`,
          tab: "main",
          selectKey: sel,
        });
      seen.add(low(j.id));
    }
    const r = resolveSourceJoin(schema, modelIndex, rootFqid, j);
    if (r.problem) {
      out.push({
        severity: r.severity ?? (r.ambiguous ? "warning" : "error"),
        message:
          `Звено «${j.id || `#${j.index + 1}`}»: ${r.problem}` +
          (r.suggestedRef ? ` Замените entity на «${r.suggestedRef}».` : ""),
        tab: "main",
        selectKey: sel,
      });
    }
    if (symmetricNeedsSide(schema, modelIndex, j)) {
      out.push({
        severity: "warning",
        message: `Звено «${j.id}»: симметричная направленная связь требует side`,
        tab: "main",
        selectKey: sel,
      });
    }
  }

  const columns = arr((raw.table as any)?.columns);
  for (const c of columns) {
    if (!c || "automatic" in c || "inherit" in c) continue;
    const cid = str(c?.id);
    const joinId = str(c?.join);
    const linkageRef = str(c?.linkage);
    const sel = `view:${viewId}/column:${cid}`;
    if (joinId && linkageRef) {
      out.push({
        severity: "error",
        message: `Столбец «${cid}»: join и linkage взаимоисключающие`,
        tab: "columns",
        selectKey: sel,
      });
    }
    if (joinId && !known.has(low(joinId))) {
      out.push({
        severity: "error",
        message: `Столбец «${cid}»: звено «${joinId}» не найдено ни в source.joins, ни в transitiveLinkages`,
        tab: "columns",
        selectKey: sel,
      });
    }
    if (joinId && known.has(low(joinId))) {
      const choice = findJoinChoice(catalog, joinId)!;
      const attr = str(c?.attribute);
      if (attr && choice.targetFqid && !SYSTEM_ATTRS.has(attr)) {
        const info = entityInfo(schema, modelIndex, choice.targetFqid);
        const ids = new Set(
          arr((info as any)?.attributes).map((a: any) => low(a?.id)),
        );
        if (
          (info as any)?.exists &&
          ids.size &&
          !ids.has(low(attr)) &&
          !attr.includes(".")
        ) {
          out.push({
            severity: "error",
            message: `Столбец «${cid}»: атрибут «${attr}» не найден у «${choice.targetName}» (цель звена «${joinId}»)`,
            tab: "columns",
            selectKey: sel,
          });
        }
      }
      if (!choice.resolved && choice.problem) {
        out.push({
          severity: "warning",
          message: `Столбец «${cid}»: звено «${joinId}» — ${choice.problem}`,
          tab: "columns",
          selectKey: sel,
        });
      }
    }
  }
  return out;
}

/** FQID из любой формы ссылки: локальный id дополняется текущим доменом. */
export function toFqid(schema: DomainSchema, ref: unknown): string {
  const s = str(ref).trim();
  if (!s) return "";
  const current = low((schema as any)?.metadata?.id);
  return (s.includes("/") ? s : `${current}/${s}`).toLowerCase();
}

/** Локальный id с ИСХОДНЫМ регистром из schema.entities. */
function originalLocalId(schema: DomainSchema, localLow: string): string {
  const hit = arr((schema as any).entities).find(
    (e: any) => low(e?.id) === localLow,
  );
  return hit ? str(hit.id) : localLow;
}

/**
 * Как записать сущность в YAML:
 *   свой домен   → локальный id в оригинальном регистре (Document, RequirementValues)
 *   чужой домен  → ПОЛНЫЙ FQID (sgrc.evo.compliance.document/Document)
 * Никогда не shortRef() от lower-case FQID — теряется и домен, и регистр.
 */
export function entityWriteRef(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): string {
  const lowFqid = low(fqid);
  if (!lowFqid) return "";
  const slash = lowFqid.indexOf("/");
  const domain = slash > 0 ? lowFqid.slice(0, slash) : "";
  const local = slash > 0 ? lowFqid.slice(slash + 1) : lowFqid;
  const current = low((schema as any)?.metadata?.id);
  const rec = (modelIndex as any)?.entitiesByFqid?.[lowFqid];
  const originalId =
    str(rec?.entityId ?? rec?.id) || originalLocalId(schema, local);
  if (!domain || domain === current) return originalId;
  const originalDomain = str(rec?.domainId) || domain;
  return `${originalDomain}/${originalId}`;
}

export interface SourceJoin {
  index: number;
  id: string;
  linkageRef: string;
  linkageForm: LinkageForm;
  entity: string;
  /** Сторона, на которой находится ИСХОДНАЯ сущность представления. */
  side: 1 | 2 | undefined;
  raw: Record<string, unknown>;
}

export function readSourceJoins(
  raw: Record<string, unknown> | null,
): SourceJoin[] {
  const source =
    (raw?.source as Record<string, unknown> | undefined) ?? undefined;
  return arr(source?.joins).map((j: any, index: number) => {
    const { ref, form } = linkageRefOf(j?.linkage);
    const side = Number(j?.side);
    return {
      index,
      id: str(j?.id),
      linkageRef: ref,
      linkageForm: form,
      entity: str(j?.entity),
      side: side === 1 || side === 2 ? (side as 1 | 2) : undefined,
      raw: (j ?? {}) as Record<string, unknown>,
    };
  });
}

export interface JoinResolution {
  targetFqid: string | null;
  targetName: string;
  /** Как правильно записать целевую сущность в YAML. */
  targetWriteRef: string;
  linkageRef: string;
  linkageName: string;
  resolved: boolean;
  ambiguous: boolean;
  external: boolean;
  sideUsed: 1 | 2 | null;
  /** Заполняется, когда entity записан локально, а сущность в чужом домене. */
  suggestedRef?: string;
  problem?: string;
  severity?: "error" | "warning";
}

export function resolveSourceJoin(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  rootFqid: string,
  join: SourceJoin,
): JoinResolution {
  const base: JoinResolution = {
    targetFqid: null,
    targetName: "",
    targetWriteRef: "",
    linkageRef: join.linkageRef,
    linkageName: "",
    resolved: false,
    ambiguous: false,
    external: false,
    sideUsed: null,
  };
  if (!join.linkageRef)
    return { ...base, problem: "Не выбрана связь", severity: "error" };

  const linkage = resolveLinkage(schema, modelIndex, join.linkageRef);
  if (!linkage) {
    return {
      ...base,
      problem: `Связь «${join.linkageRef}» не найдена`,
      severity: "error",
    };
  }

  const s1 = low(linkage.side1Fqid);
  const s2 = low(linkage.side2Fqid);
  const root = low(rootFqid);
  const symmetric = s1 === s2 && !!s1;
  const directed = !(linkage.type === "n_n" && linkage.undirected);
  const finish = (
    target: string | null,
    sideUsed: 1 | 2 | null,
    extra: Partial<JoinResolution> = {},
  ): JoinResolution => {
    const info = target ? entityInfo(schema, modelIndex, target) : null;
    return {
      ...base,
      targetFqid: target,
      targetName: info?.name || (target ? shortRef(target) : ""),
      targetWriteRef: target ? entityWriteRef(schema, modelIndex, target) : "",
      linkageName: linkage.name || linkage.id,
      external: !!linkage.external,
      resolved: !!target && !!info?.exists,
      sideUsed,
      ...extra,
    };
  };

  // 1) Явная сторона важнее всего: side — где стоит исходная сущность.
  if (join.side === 1 || join.side === 2) {
    const target = join.side === 1 ? s2 : s1;
    const own = join.side === 1 ? s1 : s2;
    const rootKids = root ? descendantFqids(modelIndex, root) : [];
    const ownMatches = !root || own === root || rootKids.includes(own);
    return finish(
      target,
      join.side,
      ownMatches
        ? {}
        : {
            ambiguous: true,
            severity: "warning",
            problem: `Сторона ${join.side} — «${shortRef(own)}», а исходная сущность «${shortRef(root)}»`,
          },
    );
  }

  // 2) Явная сущность звена — это СВОЯ сторона (сущность записи в представлении);
  //    цель для колонок — противоположная сторона связи.
  if (join.entity) {
    const own = toFqid(schema, join.entity);
    const sides = [s1, s2];
    const ownSide =
      sides.find((s) => s === own) ??
      sides.find((s) => descendantFqids(modelIndex, s).includes(own));
    if (ownSide) {
      const sideUsed: 1 | 2 | null = ownSide === s1 ? 1 : 2;
      const target = ownSide === s1 ? s2 : s1;
      return finish(target, sideUsed);
    }
    // Ссылка записана локально, но сущность живёт в чужом домене.
    const localPart = own.split("/").pop() ?? own;
    const byLocal = sides.filter(
      (s) => (s.split("/").pop() ?? s) === localPart,
    );
    if (byLocal.length === 1) {
      const ownSideFqid = byLocal[0];
      const target = ownSideFqid === s1 ? s2 : s1;
      const suggested = entityWriteRef(schema, modelIndex, ownSideFqid);
      return finish(target, ownSideFqid === s1 ? 1 : 2, {
        suggestedRef: suggested,
        ambiguous: true,
        severity: "warning",
        problem: `«${join.entity}» записан как локальная сущность, но сторона связи — «${suggested}». Нужен полный FQID.`,
      });
    }
    return finish(null, null, {
      severity: "error",
      problem: `Сущность «${join.entity}» не лежит ни на одной стороне связи (${shortRef(s1)} ↔ ${shortRef(s2)})`,
    });
  }

  // 3) Автоопределение по исходной сущности.
  if (symmetric) {
    return finish(
      s2,
      null,
      directed
        ? {
            ambiguous: true,
            severity: "warning",
            problem: "Симметричная направленная связь — укажите side явно",
          }
        : {},
    );
  }
  const rootKids = root ? descendantFqids(modelIndex, root) : [];
  if (root && (s1 === root || rootKids.includes(s1))) return finish(s2, 1);
  if (root && (s2 === root || rootKids.includes(s2))) return finish(s1, 2);
  return finish(s2, null, {
    ambiguous: true,
    severity: "warning",
    problem: root
      ? `Связь не касается исходной сущности «${shortRef(root)}» — задайте side или entity`
      : "Исходная сущность не определена — задайте side",
  });
}
export function symmetricNeedsSide(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  join: SourceJoin,
): boolean {
  if (join.side) return false;
  const l = resolveLinkage(schema, modelIndex, join.linkageRef);
  if (!l) return false;
  return (
    low(l.side1Fqid) === low(l.side2Fqid) && !(l.type === "n_n" && l.undirected)
  );
}
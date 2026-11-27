import { Document } from "yaml";
import type { YamlDocument } from "../../../yaml/document";
import {
  arr,
  str,
  low,
  uid,
  viewBase,
  viewIndexOf,
  localId,
  setArr,
  entityAttrs,
  type AttrInfo,
} from "./structure-model";

export type MatchKind = "exact" | "name" | "type" | "manual" | "skip";
export interface AttrMapRow {
  source: string;
  sourceType: string;
  sourceName?: string;
  target: string | null;
  kind: MatchKind;
  widgetIds: string[];
}
export interface RefMapRow {
  source: string;
  refKind: "linkage" | "action";
  target: string | null;
  kind: MatchKind;
  widgetIds: string[];
}
export interface CloneOptions {
  widgets: boolean;
  groups: boolean;
  cards: boolean;
  idStrategy: "rename" | "reuse" | "overwrite";
  targetEntity: string;
}
export interface ClonePlan {
  targetViewId: string;
  createView: boolean;
  targetEntity: string;
  widgets: any[];
  groups: any[];
  cards: any[];
  skipped: Array<{ id: string; reason: string }>;
  replace: { widgets: string[]; groups: string[]; cards: string[] };
  yaml: string;
}
export interface CloneSnapshot {
  targetViewId: string;
  createdView: boolean;
  added: { widgets: string[]; groups: string[]; cards: string[] };
  replaced: { widgets: any[]; groups: any[]; cards: any[] };
}

const sysIds = new Set([
  "id",
  "label",
  "version",
  "createdat",
  "updatedat",
  "createdby",
  "updatedby",
]);

export function buildAttrMapping(
  sourceWidgets: any[],
  sourceAttrs: AttrInfo[],
  targetAttrs: AttrInfo[],
): AttrMapRow[] {
  const byId = new Map(targetAttrs.map((a) => [low(a.id), a]));
  const rows = new Map<string, AttrMapRow>();
  for (const w of sourceWidgets) {
    if (str(w?.type) !== "attribute" || !w?.attribute) continue;
    const src = str(w.attribute);
    const key = low(src);
    const sInfo = sourceAttrs.find((a) => low(a.id) === key);
    const sType = sInfo?.dataType ?? "String";
    const row = rows.get(key) ?? {
      source: src,
      sourceType: sType,
      sourceName: sInfo?.name,
      target: null,
      kind: "skip" as MatchKind,
      widgetIds: [],
    };
    row.widgetIds.push(str(w.id));
    if (row.target === null && row.kind === "skip") {
      const exact = byId.get(key);
      if (exact || sysIds.has(key)) {
        row.target = exact?.id ?? src;
        row.kind = "exact";
      } else {
        const byName = targetAttrs.find(
          (a) =>
            !a.system &&
            a.name &&
            sInfo?.name &&
            low(a.name) === low(sInfo.name) &&
            a.dataType === sType,
        );
        if (byName) {
          row.target = byName.id;
          row.kind = "name";
        } else {
          const byType = targetAttrs.filter(
            (a) => !a.system && a.dataType === sType,
          );
          if (byType.length === 1) {
            row.target = byType[0].id;
            row.kind = "type";
          }
        }
      }
    }
    rows.set(key, row);
  }
  return [...rows.values()];
}

export function buildRefMapping(
  sourceWidgets: any[],
  doc: YamlDocument,
  targetEntity: string,
): RefMapRow[] {
  const actions = arr(doc.get(["actions"]));
  const linkages = arr(doc.get(["linkages"]));
  const rows = new Map<string, RefMapRow>();
  const match = (
    list: any[],
    src: string,
  ): { target: string | null; kind: MatchKind } => {
    const ex = list.find((x) => low(x?.id) === low(src));
    if (ex) return { target: str(ex.id), kind: "exact" };
    return { target: null, kind: "skip" };
  };
  for (const w of sourceWidgets) {
    const t = str(w?.type);
    const refs: Array<{ ref: string; refKind: "linkage" | "action" }> = [];
    if (t === "action") {
      if (w?.action) refs.push({ ref: str(w.action), refKind: "action" });
      for (const a of arr(w?.actions))
        if (a?.action) refs.push({ ref: str(a.action), refKind: "action" });
    }
    if (
      ["linkage", "linkage_list", "linked_objects_groups"].includes(t) &&
      w?.linkage
    ) {
      refs.push({ ref: str(w.linkage), refKind: "linkage" });
    }
    for (const { ref, refKind } of refs) {
      const key = `${refKind}:${low(ref)}`;
      const row = rows.get(key) ?? {
        source: ref,
        refKind,
        ...match(refKind === "action" ? actions : linkages, ref),
        widgetIds: [],
      };
      row.widgetIds.push(str(w.id));
      rows.set(key, row);
    }
  }
  return [...rows.values()];
}

export function buildPlan(
  doc: YamlDocument,
  sourceViewId: string,
  opts: CloneOptions,
  attrRows: AttrMapRow[],
  refRows: RefMapRow[],
  currentDomain?: string,
): ClonePlan | null {
  const sb = viewBase(doc, sourceViewId);
  if (!sb || !opts.targetEntity) return null;
  const srcWidgets = arr(doc.get([...sb, "widgets"]));
  const srcGroups = arr(doc.get([...sb, "groups"]));
  const srcCards = arr(doc.get([...sb, "views"]));

  const views = arr(doc.get(["views"]));
  const targetView = views.find(
    (v: any) =>
      str(v?.type) === "entity" && low(v?.entity) === low(opts.targetEntity),
  );
  const targetViewId = targetView
    ? str(targetView.id)
    : uid(
        `view${opts.targetEntity}`,
        new Set(views.map((v: any) => str(v?.id))),
      );
  const tb = targetView ? viewBase(doc, targetViewId) : null;
  const tWidgets = tb ? arr(doc.get([...tb, "widgets"])) : [];
  const tGroups = tb ? arr(doc.get([...tb, "groups"])) : [];
  const tCards = tb ? arr(doc.get([...tb, "views"])) : [];

  const attrMap = new Map(attrRows.map((r) => [low(r.source), r]));
  const refMap = new Map(
    refRows.map((r) => [`${r.refKind}:${low(r.source)}`, r]),
  );
  const skipped: ClonePlan["skipped"] = [];

  // Замыкание зависимостей: карточки → группы → виджеты
  const needGroups = new Set<string>(
    opts.groups ? srcGroups.map((g: any) => str(g?.id)) : [],
  );
  const needWidgets = new Set<string>(
    opts.widgets ? srcWidgets.map((w: any) => str(w?.id)) : [],
  );
  const cards = opts.cards ? srcCards : [];
  const collectGroup = (gid: string, depth: number) => {
    if (depth > 12 || needGroups.has(gid)) return;
    const g = srcGroups.find((x: any) => str(x?.id) === gid);
    if (!g) return;
    needGroups.add(gid);
    for (const c of arr(g.components)) {
      if (c?.widget) needWidgets.add(str(c.widget));
      if (c?.block) collectGroup(str(c.block), depth + 1);
      if (c?.tab) collectGroup(str(c.tab), depth + 1);
    }
  };
  for (const c of cards) {
    for (const t of arr(c?.tabs)) if (t?.tab) collectGroup(str(t.tab), 0);
    if (c?.form) collectGroup(str(c.form), 0);
    if (typeof c?.block === "string") collectGroup(c.block, 0);
    for (const p of arr(c?.actionPanel))
      if (p?.widget) needWidgets.add(str(p.widget));
  }
  for (const gid of [...needGroups]) collectGroup(gid, 0);

  const mkId = (
    id: string,
    used: Set<string>,
  ): { id: string; mode: "add" | "reuse" | "overwrite" } => {
    if (!used.has(id)) {
      used.add(id);
      return { id, mode: "add" };
    }
    if (opts.idStrategy === "reuse") return { id, mode: "reuse" };
    if (opts.idStrategy === "overwrite") return { id, mode: "overwrite" };
    return { id: uid(`${id}_${opts.targetEntity}`, used), mode: "add" };
  };

  const wUsed = new Set(tWidgets.map((w: any) => str(w?.id)));
  const gUsed = new Set(tGroups.map((g: any) => str(g?.id)));
  const cUsed = new Set(tCards.map((c: any) => str(c?.id)));
  const wMap = new Map<string, string>();
  const gMap = new Map<string, string>();
  const cMap = new Map<string, string>();
  const outWidgets: any[] = [];
  const replace = {
    widgets: [] as string[],
    groups: [] as string[],
    cards: [] as string[],
  };

  for (const w of srcWidgets) {
    const wid = str(w?.id);
    if (!wid || !needWidgets.has(wid)) continue;
    const copy: any = { ...w };
    delete copy.inherited;
    const t = str(copy.type);
    if (t === "attribute") {
      const row = attrMap.get(low(str(copy.attribute)));
      if (!row?.target) {
        skipped.push({
          id: wid,
          reason: `атрибут «${copy.attribute}» не сопоставлен`,
        });
        continue;
      }
      copy.attribute = row.target;
    } else if (t === "action") {
      if (copy.action) {
        const row = refMap.get(`action:${low(str(copy.action))}`);
        if (row?.target) copy.action = row.target;
        else {
          skipped.push({
            id: wid,
            reason: `действие «${copy.action}» не сопоставлено`,
          });
          continue;
        }
      }
      if (Array.isArray(copy.actions)) {
        copy.actions = copy.actions
          .map((a: any) => {
            const row = a?.action
              ? refMap.get(`action:${low(str(a.action))}`)
              : null;
            return row?.target ? { ...a, action: row.target } : null;
          })
          .filter(Boolean);
        if (!copy.action && !copy.actions.length) {
          skipped.push({ id: wid, reason: "действия не сопоставлены" });
          continue;
        }
      }
    } else if (
      ["linkage", "linkage_list", "linked_objects_groups"].includes(t)
    ) {
      const row = refMap.get(`linkage:${low(str(copy.linkage))}`);
      if (row?.target) copy.linkage = row.target;
      else {
        skipped.push({
          id: wid,
          reason: `связь «${copy.linkage}» не найдена у цели`,
        });
        continue;
      }
    }
    const r = mkId(wid, wUsed);
    wMap.set(wid, r.id);
    if (r.mode === "reuse") continue;
    if (r.mode === "overwrite") replace.widgets.push(r.id);
    copy.id = r.id;
    outWidgets.push(copy);
  }

  const remapComp = (c: any): any | null => {
    if (c?.widget !== undefined) {
      const t = wMap.get(str(c.widget));
      return t ? { widget: t } : null;
    }
    if (c?.block !== undefined) {
      const t = gMap.get(str(c.block));
      return t ? { block: t } : null;
    }
    if (c?.tab !== undefined) {
      const t = gMap.get(str(c.tab));
      return t ? { tab: t } : null;
    }
    return null; // inherit-записи не переносим
  };
  const outGroups: any[] = [];
  // сначала группы без зависимостей на другие группы, потом остальные (порядок gMap не важен — резолв по id)
  const ordered = [...srcGroups].sort((a: any, b: any) => {
    const dep = (g: any) =>
      arr(g?.components).filter((c: any) => c?.block || c?.tab).length;
    return dep(a) - dep(b);
  });
  for (const g of ordered) {
    const gid = str(g?.id);
    if (!gid || !needGroups.has(gid)) continue;
    const r = mkId(gid, gUsed);
    gMap.set(gid, r.id);
  }
  for (const g of ordered) {
    const gid = str(g?.id);
    if (!gid || !needGroups.has(gid)) continue;
    const target = gMap.get(gid)!;
    const exists = tGroups.some((x: any) => str(x?.id) === target);
    if (exists && opts.idStrategy === "reuse") continue;
    if (exists && opts.idStrategy === "overwrite") replace.groups.push(target);
    const copy: any = { ...g, id: target };
    delete copy.inherited;
    delete copy._parentComponents;
    delete copy._inheritedComponents;
    delete copy.inherits;
    delete copy.inherit;
    copy.components = arr(g.components).map(remapComp).filter(Boolean);
    outGroups.push(copy);
  }

  const remapActionEntry = (e: any): any | null => {
    if (e?.widget !== undefined) {
      const t = wMap.get(str(e.widget));
      return t ? { ...e, widget: t } : null;
    }
    if (e?.action !== undefined) {
      const row = refMap.get(`action:${low(str(e.action))}`);
      return row?.target ? { ...e, action: row.target } : null;
    }
    if (e?.inherit !== undefined) return null;
    return e;
  };
  const outCards: any[] = [];
  for (const c of cards) {
    const cid = str(c?.id);
    if (!cid) continue;
    const r = mkId(cid, cUsed);
    cMap.set(cid, r.id);
    if (r.mode === "reuse") continue;
    if (r.mode === "overwrite") replace.cards.push(r.id);
    const copy: any = { ...c, id: r.id };
    delete copy.inherited;
    delete copy.inherits;
    delete copy.inherit;
    delete copy.menuItem;
    if (Array.isArray(copy.tabs)) {
      copy.tabs = copy.tabs
        .map((t: any) => {
          const g = t?.tab ? gMap.get(str(t.tab)) : null;
          return g ? { tab: g } : null;
        })
        .filter(Boolean);
    }
    if (copy.form) {
      const g = gMap.get(str(copy.form));
      if (g) copy.form = g;
      else delete copy.form;
    }
    if (typeof copy.block === "string") {
      const g = gMap.get(copy.block);
      if (g) copy.block = g;
      else delete copy.block;
    }
    for (const k of ["menu", "footer", "onView", "actionPanel"]) {
      if (Array.isArray(copy[k]))
        copy[k] = copy[k].map(remapActionEntry).filter(Boolean);
    }
    if (Array.isArray(copy.buttons)) {
      copy.buttons = copy.buttons
        .map((b: any) => {
          if (b?.type === "submit" || b?.type === "close") {
            const nb = { ...b };
            if (Array.isArray(nb.actions))
              nb.actions = nb.actions.map(remapActionEntry).filter(Boolean);
            return nb;
          }
          return remapActionEntry(b);
        })
        .filter(Boolean);
    }
    if (copy.pinnedView) {
      delete copy.pinnedView;
      skipped.push({
        id: cid,
        reason: "pinnedView не переносится автоматически",
      });
    }
    outCards.push(copy);
  }

  const yaml = new Document({
    ...(outWidgets.length ? { widgets: outWidgets } : {}),
    ...(outGroups.length ? { groups: outGroups } : {}),
    ...(outCards.length ? { views: outCards } : {}),
  } as never).toString({ lineWidth: 0, indent: 2 });

  return {
    targetViewId,
    createView: !targetView,
    targetEntity: opts.targetEntity,
    widgets: outWidgets,
    groups: outGroups,
    cards: outCards,
    skipped,
    replace,
    yaml,
  };
}

export function applyClone(doc: YamlDocument, plan: ClonePlan): CloneSnapshot {
  const snap: CloneSnapshot = {
    targetViewId: plan.targetViewId,
    createdView: plan.createView,
    added: { widgets: [], groups: [], cards: [] },
    replaced: { widgets: [], groups: [], cards: [] },
  };
  if (plan.createView) {
    doc.appendToArray(["views"], {
      id: plan.targetViewId,
      type: "entity",
      entity: plan.targetEntity,
      widgets: [],
      groups: [],
      views: [],
    });
  }
  const b = viewBase(doc, plan.targetViewId)!;
  const put = (
    kind: "widgets" | "groups" | "views",
    nodes: any[],
    replaceIds: string[],
    addedKey: "widgets" | "groups" | "cards",
    replKey: "widgets" | "groups" | "cards",
  ) => {
    const list = arr(doc.get([...b, kind])).slice();
    for (const node of nodes) {
      const i = list.findIndex((x: any) => str(x?.id) === str(node.id));
      if (i >= 0 && replaceIds.includes(str(node.id))) {
        snap.replaced[replKey].push(list[i]);
        list[i] = node;
      } else if (i < 0) {
        snap.added[addedKey].push(str(node.id));
        list.push(node);
      }
    }
    setArr(doc, [...b, kind], list);
  };
  put("widgets", plan.widgets, plan.replace.widgets, "widgets", "widgets");
  put("groups", plan.groups, plan.replace.groups, "groups", "groups");
  put("views", plan.cards, plan.replace.cards, "cards", "cards");
  return snap;
}

export function undoClone(doc: YamlDocument, snap: CloneSnapshot): void {
  if (snap.createdView) {
    const i = viewIndexOf(doc, snap.targetViewId);
    if (i >= 0) (doc.doc as any).deleteIn(["views", i] as any);
    return;
  }
  const b = viewBase(doc, snap.targetViewId);
  if (!b) return;
  const revert = (
    kind: "widgets" | "groups" | "views",
    addedKey: "widgets" | "groups" | "cards",
    replKey: "widgets" | "groups" | "cards",
  ) => {
    let list = arr(doc.get([...b, kind])).slice();
    const added = new Set(snap.added[addedKey]);
    list = list.filter((x: any) => !added.has(str(x?.id)));
    for (const orig of snap.replaced[replKey]) {
      const i = list.findIndex((x: any) => str(x?.id) === str(orig?.id));
      if (i >= 0) list[i] = orig;
    }
    setArr(doc, [...b, kind], list);
  };
  revert("widgets", "widgets", "widgets");
  revert("groups", "groups", "groups");
  revert("views", "cards", "cards");
}

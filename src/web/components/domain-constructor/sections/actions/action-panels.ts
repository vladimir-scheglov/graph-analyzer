import { Document, isSeq } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import { noteStructuralMutation } from "../../perf/fast-commit";
import {
    cardTitle,
  fqidOf,
  normalizeActionType,
  shortRef,
  typeMeta,
} from "./action-model";

// ============ Контекст ============
export interface PanelLocation {
  key: string;
  viewId: string;
  viewLabel: string;
  viewType: string;
  cardId?: string;
  cardLabel?: string;
  cardType?: string;
  entity: string;
  entityViewId: string;
  path: YamlPath;
  exists: boolean;
  selectKey: string;
}

export interface PanelContext {
  doc: YamlDocument;
  schema: DomainSchema;
  views: any[];
  actions: Map<string, any>;
  entityViews: Map<string, { view: any; index: number }>;
  widgetIndex: Map<string, { viewId: string; widget: any }>;
  domainWidgets: Map<string, any>;
  locations: PanelLocation[];
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const low = (v: unknown): string => str(v).toLowerCase();

export function buildPanelContext(
  doc: YamlDocument,
  schema: DomainSchema,
): PanelContext {
  const views = arr(doc.get(["views"]));
  const actions = new Map<string, any>();
  for (const a of arr(doc.get(["actions"])))
    if (a?.id) actions.set(low(a.id), a);

  const entityViews = new Map<string, { view: any; index: number }>();
  const widgetIndex = new Map<string, { viewId: string; widget: any }>();
  const domainWidgets = new Map<string, any>();

  views.forEach((v, index) => {
    if (!v?.id) return;
    if (v.type === "entity") {
      const ent = shortRef(low(v.entity));
      if (!entityViews.has(ent)) entityViews.set(ent, { view: v, index });
      for (const w of arr(v.widgets)) {
        if (!w?.id) continue;
        const k = low(w.id);
        if (!widgetIndex.has(k))
          widgetIndex.set(k, { viewId: v.id, widget: w });
      }
    }
  });
  for (const w of arr(doc.get(["widgets"]))) {
    if (w?.id) domainWidgets.set(low(w.id), w);
  }

  const locations: PanelLocation[] = [];
  views.forEach((v, i) => {
    if (!v?.id) return;
    const viewType = str(v.type);
    const ownEntity =
      viewType === "entity"
        ? shortRef(str(v.entity))
        : viewType === "list"
          ? shortRef(str(v.source?.entity))
          : "";
    const ev = entityViews.get(ownEntity.toLowerCase());
    const entityViewId = viewType === "entity" ? v.id : str(ev?.view?.id);

    if (
      viewType === "entity" ||
      viewType === "list" ||
      viewType === "tree" ||
      viewType === "tabs_list"
    ) {
      locations.push({
        key: `p:${v.id}`,
        viewId: v.id,
        viewLabel: str(v.label) || v.id,
        viewType,
        entity: ownEntity,
        entityViewId,
        path: ["views", i, "actionPanel"],
        exists: Array.isArray(v.actionPanel),
        selectKey: `view:${v.id}`,
      });
    }
    if (viewType === "entity") {
      arr(v.views).forEach((c, j) => {
        if (!c?.id) return;
        locations.push({
          key: `p:${v.id}/${c.id}`,
          viewId: v.id,
          viewLabel: str(v.label) || v.id,
          viewType,
          cardId: c.id,
          cardLabel: cardTitle(c),
          cardType: str(c.type),
          entity: ownEntity,
          entityViewId: v.id,
          path: ["views", i, "views", j, "actionPanel"],
          exists: Array.isArray(c.actionPanel),
          selectKey: `view:${v.id}`,
        });
      });
    }
  });

  return {
    doc,
    schema,
    views,
    actions,
    entityViews,
    widgetIndex,
    domainWidgets,
    locations,
  };
}

// ============ Разрешение элементов ============
export interface PanelAction {
  actionId: string;
  actionName: string;
  type: string;
  operation: string;
  label: string;
  glyph: string;
  hue: string;
  destructive: boolean;
  needsSelection: boolean;
  rank: number;
  exists: boolean;
}

export interface PanelItem {
  index: number;
  widgetRef: string;
  widgetId: string | null;
  widgetType: string | null;
  widgetViewId: string | null;
  isDomain: boolean;
  label: string;
  actions: PanelAction[];
  isGroup: boolean;
  missing: boolean;
  glyph: string;
  hue: string;
  destructive: boolean;
  needsSelection: boolean;
  rank: number;
}

export interface PanelIssue {
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
  hint?: string;
  index?: number;
  fix?: "sort" | "ungroup" | "group-destructive";
}

export interface ResolvedPanel {
  location: PanelLocation;
  items: PanelItem[];
  issues: PanelIssue[];
  errors: number;
  warnings: number;
}

const DESTRUCTIVE = new Set(["remove"]);

function actionRank(type: string, operation: string): number {
  const t = normalizeActionType(type);
  if (t === "open_modal" && operation === "create") return 10;
  if (t === "open_page" && operation === "create") return 12;
  if (t === "bulk" && operation === "import") return 16;
  if (t === "open_modal" && operation === "edit") return 24;
  if (t === "open_page" && operation === "edit") return 26;
  if (t.startsWith("open_")) return 32;
  if (t === "workflow" || t === "set_attribute_value") return 42;
  if (t === "automation" || t === "scenario") return 52;
  if (t === "bulk" && operation === "export") return 58;
  if (t === "tree_bulk" && operation !== "remove") return 64;
  if (t === "generate_qr_code" || t === "copy_entity_link") return 68;
  if (t === "bulk" && operation === "remove") return 90;
  if (t === "tree_bulk") return 92;
  if (t === "bulk") return 94;
  if (t === "remove") return 96;
  return 70;
}

function actionNeedsSelection(
  type: string,
  operation: string,
  hasContext: boolean,
): boolean {
  const t = normalizeActionType(type);
  if (t === "open_modal" || t === "open_page") return operation !== "create";
  if (t === "bulk") return operation !== "import";
  if (t === "open_list" || t === "open_view" || t === "open_tree")
    return hasContext;
  if (
    t === "open_external_widget_modal" ||
    t === "automation" ||
    t === "scenario"
  )
    return false;
  return true;
}

function isDestructive(type: string, operation: string): boolean {
  const t = normalizeActionType(type);
  if (DESTRUCTIVE.has(t)) return true;
  if ((t === "bulk" || t === "tree_bulk") && operation === "remove")
    return true;
  return false;
}

export function panelWidgetRef(item: unknown): {
  ref: string;
  isDomain: boolean;
} {
  if (typeof item === "string") return { ref: item, isDomain: false };
  const w = (item as any)?.widget;
  if (typeof w === "string") return { ref: w, isDomain: false };
  if (w && typeof w === "object")
    return { ref: str(w.id), isDomain: w.type === "domain" };
  return { ref: "", isDomain: false };
}

function resolveWidget(
  ctx: PanelContext,
  ref: string,
  isDomain: boolean,
  location: PanelLocation,
) {
  const r = low(ref);
  if (!r) return null;
  if (isDomain) {
    const w = ctx.domainWidgets.get(r);
    return w
      ? { widget: w, viewId: null as string | null, isDomain: true }
      : null;
  }
  if (r.includes(".")) {
    const [ent, wid] = r.split(".");
    const ev = ctx.entityViews.get(ent);
    const w = arr(ev?.view?.widgets).find((x: any) => low(x?.id) === wid);
    if (w) return { widget: w, viewId: ev!.view.id as string, isDomain: false };
  }
  const own = ctx.views.find((v) => v?.id === location.entityViewId);
  const local = arr(own?.widgets).find((x: any) => low(x?.id) === r);
  if (local)
    return { widget: local, viewId: location.entityViewId, isDomain: false };
  const hit = ctx.widgetIndex.get(r);
  if (hit) return { widget: hit.widget, viewId: hit.viewId, isDomain: false };
  const dw = ctx.domainWidgets.get(r);
  return dw ? { widget: dw, viewId: null, isDomain: true } : null;
}

function resolveAction(
  ctx: PanelContext,
  ref: unknown,
  fallbackLabel: string,
): PanelAction {
  const raw = str(ref);
  const localId = raw.includes("/") ? raw.split("/").slice(1).join("/") : raw;
  const a = ctx.actions.get(localId.toLowerCase());
  const type = normalizeActionType(str(a?.type));
  const meta = typeMeta(type);
  const operation = str(a?.operation);
  const hasContext = !!(a?.attribute || a?.linkage || a?.join);
  return {
    actionId: localId || raw,
    actionName: str(a?.name) || localId || raw,
    type,
    operation,
    label: fallbackLabel || str(a?.name) || localId || raw,
    glyph: meta.glyph,
    hue: meta.hue,
    destructive: isDestructive(type, operation),
    needsSelection: actionNeedsSelection(type, operation, hasContext),
    rank: actionRank(type, operation),
    exists: !!a,
  };
}

export function resolvePanel(
  ctx: PanelContext,
  location: PanelLocation,
): ResolvedPanel {
  const rawItems = arr(ctx.doc.get(location.path));
  const items: PanelItem[] = rawItems.map((raw, index) => {
    const { ref, isDomain } = panelWidgetRef(raw);
    const found = resolveWidget(ctx, ref, isDomain, location);
    const widget = found?.widget;
    const widgetType = str(widget?.type) || null;
    const widgetLabel = str(widget?.label) || str(widget?.description);

    const actions: PanelAction[] = [];
    if (widget?.type === "action") {
      if (widget.action)
        actions.push(resolveAction(ctx, widget.action, str(widget.label)));
      for (const a of arr(widget.actions)) {
        if (a?.action) actions.push(resolveAction(ctx, a.action, str(a.label)));
      }
    }

    const isGroup = actions.length > 1;
    const first = actions[0];
    const destructive =
      actions.length > 0 && actions.every((a) => a.destructive);
    const needsSelection =
      actions.length > 0 && actions.some((a) => a.needsSelection);
    const rank = actions.length ? Math.min(...actions.map((a) => a.rank)) : 75;

    return {
      index,
      widgetRef: ref,
      widgetId: widget?.id ?? null,
      widgetType,
      widgetViewId: found?.viewId ?? null,
      isDomain: !!found?.isDomain,
      label: widgetLabel || first?.label || ref || `Элемент ${index + 1}`,
      actions,
      isGroup,
      missing: !widget,
      glyph: isGroup
        ? "▾"
        : (first?.glyph ??
          (widgetType === "search"
            ? "⌕"
            : widgetType === "filter"
              ? "⚲"
              : "▦")),
      hue: destructive ? "--ent-danger" : (first?.hue ?? "--ent-primary"),
      destructive,
      needsSelection,
      rank,
    };
  });

  return {
    location,
    items,
    issues: diagnosePanel(items),
    errors: 0,
    warnings: 0,
  };
}

// ============ Диагностика ============
export function diagnosePanel(items: PanelItem[]): PanelIssue[] {
  const out: PanelIssue[] = [];
  const add = (i: PanelIssue) => out.push(i);

  items.forEach((it, i) => {
    if (it.missing) {
      add({
        severity: "error",
        code: "missing",
        index: i,
        message: `Элемент ${i + 1}: виджет «${it.widgetRef || "—"}» не найден`,
        hint: "Ссылка битая — элемент не отобразится в интерфейсе. Удалите его или восстановите виджет.",
      });
    }
    if (it.isGroup && it.actions.length === 0) {
      add({
        severity: "error",
        code: "empty-group",
        index: i,
        message: `Группа «${it.label}» пуста`,
      });
    }
    if (it.widgetType === "action" && it.actions.length === 0 && !it.missing) {
      add({
        severity: "error",
        code: "no-action",
        index: i,
        message: `Виджет «${it.label}» не ссылается ни на одно действие`,
      });
    }
    it.actions.forEach((a) => {
      if (!a.exists) {
        add({
          severity: "error",
          code: "missing-action",
          index: i,
          message: `Действие «${a.actionId}» не найдено в схеме`,
        });
      }
    });
  });

  // Дубликаты действий
  const seen = new Map<string, number>();
  items.forEach((it, i) => {
    for (const a of it.actions) {
      const k = a.actionId.toLowerCase();
      if (seen.has(k)) {
        add({
          severity: "warning",
          code: "duplicate",
          index: i,
          message: `Действие «${a.actionName}» встречается в панели дважды`,
          hint: `Первое появление — элемент ${(seen.get(k) ?? 0) + 1}. Дубли загромождают тулбар.`,
        });
      } else seen.set(k, i);
    }
  });

  // Порядок: разрушающие не должны быть раньше созидательных
  const live = items.filter((it) => !it.missing);
  const firstDestructive = live.findIndex((it) => it.destructive);
  const lastSafe = live.map((it) => it.destructive).lastIndexOf(false);
  if (firstDestructive >= 0 && lastSafe > firstDestructive) {
    add({
      severity: "warning",
      code: "destructive-early",
      index: items.indexOf(live[firstDestructive]),
      message: `«${live[firstDestructive].label}» стоит раньше безопасных действий`,
      hint: "Разрушающие операции размещают в конце панели — иначе легко нажать удаление вместо создания.",
      fix: "sort",
    });
  }

  // Создание должно быть первым среди основных
  const createIdx = live.findIndex((it) => it.rank <= 16);
  const anyEarlier = live.findIndex((it) => it.rank > 16);
  if (createIdx > 0 && anyEarlier >= 0 && anyEarlier < createIdx) {
    add({
      severity: "warning",
      code: "create-late",
      index: items.indexOf(live[createIdx]),
      message: `Создание стоит на позиции ${createIdx + 1}, а не первым`,
      hint: "Основное действие («Создать», «Импорт») ожидается слева — это первый сценарий пользователя.",
      fix: "sort",
    });
  }

  // Общая инверсия рангов
  let inversions = 0;
  for (let i = 1; i < live.length; i++)
    if (live[i].rank < live[i - 1].rank) inversions++;
  if (inversions > 0 && !out.some((x) => x.fix === "sort")) {
    add({
      severity: "info",
      code: "order",
      message: `Порядок кнопок не соответствует сценарию: ${inversions} ${inversions === 1 ? "инверсия" : "инверсий"}`,
      hint: "Рекомендуемая последовательность: создание → редактирование → просмотр → автоматизация → экспорт → массовые → удаление.",
      fix: "sort",
    });
  }

  // Группа из одного действия
  items.forEach((it, i) => {
    if (
      it.widgetType === "action" &&
      arr(it.actions).length === 1 &&
      it.widgetRef &&
      it.label &&
      it.isGroup === false
    ) {
      // одиночная кнопка — нормально
    }
  });
  items.forEach((it, i) => {
    const w = it.actions.length;
    if (it.isGroup && w === 1) {
      add({
        severity: "warning",
        code: "group-one",
        index: i,
        message: `Группа «${it.label}» содержит одно действие`,
        hint: "Выпадающий список из одного пункта — лишний клик. Разгруппируйте в обычную кнопку.",
        fix: "ungroup",
      });
    }
  });

  if (live.length > 7) {
    add({
      severity: "info",
      code: "overflow",
      message: `В панели ${live.length} кнопок — часть уйдёт в «⋯»`,
      hint: "Сгруппируйте родственные действия в выпадающий список, чтобы основные остались на виду.",
      fix: "group-destructive",
    });
  }

  const destructiveCount = live.filter((it) => it.destructive).length;
  if (destructiveCount > 1) {
    add({
      severity: "info",
      code: "many-destructive",
      message: `${destructiveCount} разрушающих кнопок рядом`,
      hint: "Объедините их в одну группу «Удалить» — снизится риск случайного нажатия.",
      fix: "group-destructive",
    });
  }

  return out;
}

export function panelStats(panel: ResolvedPanel) {
  const issues = panel.issues;
  return {
    items: panel.items.length,
    actions: panel.items.reduce((n, it) => n + it.actions.length, 0),
    groups: panel.items.filter((it) => it.isGroup).length,
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
    destructive: panel.items.filter((it) => it.destructive).length,
  };
}

/** Стабильная сортировка по сценарному рангу. */
export function sortedOrder(items: PanelItem[]): number[] {
  return items
    .map((it, i) => ({ i, rank: it.rank, missing: it.missing }))
    .sort(
      (a, b) =>
        Number(a.missing) - Number(b.missing) || a.rank - b.rank || a.i - b.i,
    )
    .map((x) => x.i);
}

// ============ Мутации ============
function uid(base: string, used: Set<string>, max = 63): string {
  const clean = base.replace(/[^A-Za-z0-9_]/g, "_").slice(0, max) || "item";
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  for (let i = 2; i < 999; i++) {
    const s = String(i);
    const c = clean.slice(0, max - s.length) + s;
    if (!used.has(c)) {
      used.add(c);
      return c;
    }
  }
  const f = `${clean.slice(0, max - 5)}_${Date.now().toString(36).slice(-4)}`;
  used.add(f);
  return f;
}

function ensureSeq(doc: YamlDocument, path: YamlPath) {
  const node = doc.getNode(path);
  if (!isSeq(node)) doc.set(path, []);
}

export function reorderPanelItem(
  doc: YamlDocument,
  path: YamlPath,
  from: number,
  to: number,
): void {
  const node = doc.getNode(path);
  if (!isSeq(node)) return;
  const len = node.items.length;
  if (from < 0 || from >= len || to < 0 || to >= len || from === to) return;
  const [item] = node.items.splice(from, 1);
  node.items.splice(to, 0, item);
  noteStructuralMutation(doc, path);
}

export function applyPanelOrder(
  doc: YamlDocument,
  path: YamlPath,
  order: number[],
): void {
  const node = doc.getNode(path);
  if (!isSeq(node)) return;
  const items = [...node.items];
  const next = order.map((i) => items[i]).filter((x) => x !== undefined);
  if (next.length !== items.length) return;
  node.items = next as any;
  noteStructuralMutation(doc, path);
}

export function removePanelItem(
  doc: YamlDocument,
  path: YamlPath,
  index: number,
): void {
  const list = arr(doc.get(path));
  if (list.length <= 1) doc.doc.deleteIn(path as any);
  else doc.doc.deleteIn([...path, index] as any);
}

export function addPanelItem(
  doc: YamlDocument,
  path: YamlPath,
  widgetRef: string,
): void {
  if (!widgetRef) return;
  ensureSeq(doc, path);
  doc.appendToArray(path, { widget: widgetRef });
}

export function setWidgetLabel(
  ctx: PanelContext,
  location: PanelLocation,
  item: PanelItem,
  label: string,
): boolean {
  if (!item.widgetId || item.isDomain || !item.widgetViewId) return false;
  const vi = ctx.views.findIndex((v) => v?.id === item.widgetViewId);
  if (vi < 0) return false;
  const wi = arr(ctx.doc.get(["views", vi, "widgets"])).findIndex(
    (w: any) => w?.id === item.widgetId,
  );
  if (wi < 0) return false;
  const p: YamlPath = ["views", vi, "widgets", wi, "label"];
  if (!label.trim()) ctx.doc.doc.deleteIn(p as any);
  else ctx.doc.set(p, label);
  return true;
}

function entityViewIndex(ctx: PanelContext, location: PanelLocation): number {
  const id = location.entityViewId || location.viewId;
  return ctx.views.findIndex((v) => v?.id === id);
}

/** Группировка выбранных элементов в один виджет с actions[]. */
export function groupPanelItems(
  ctx: PanelContext,
  location: PanelLocation,
  indices: number[],
  label: string,
): { widgetId: string | null; grouped: number } {
  const panel = resolvePanel(ctx, location);
  const picked = [...new Set(indices)]
    .sort((a, b) => a - b)
    .map((i) => panel.items[i])
    .filter((it) => it && it.actions.length > 0);
  if (picked.length < 2) return { widgetId: null, grouped: 0 };

  const evIdx = entityViewIndex(ctx, location);
  if (evIdx < 0) return { widgetId: null, grouped: 0 };

  const acts: Array<{ action: string; label: string }> = [];
  const seen = new Set<string>();
  for (const it of picked) {
    for (const a of it.actions) {
      const k = a.actionId.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      acts.push({ action: a.actionId, label: a.label });
    }
  }
  if (acts.length < 2) return { widgetId: null, grouped: 0 };

  const used = new Set(
    arr(ctx.doc.get(["views", evIdx, "widgets"]))
      .map((w: any) => str(w?.id))
      .filter(Boolean),
  );
  const widgetId = uid(`grp_${location.cardId ?? location.viewId}`, used);
  ctx.doc.appendToArray(["views", evIdx, "widgets"], {
    id: widgetId,
    type: "action",
    label: label.trim() || "Действия",
    actions: acts,
  });

  const at = Math.min(...picked.map((p) => p.index));
  for (const p of [...picked].reverse()) {
    ctx.doc.doc.deleteIn([...location.path, p.index] as any);
  }
  ensureSeq(ctx.doc, location.path);
  const node = ctx.doc.getNode(location.path);
  if (isSeq(node)) {
    node.items.splice(
      Math.min(at, node.items.length),
      0,
      ctx.doc.doc.createNode({ widget: widgetId }) as any,
    );
    noteStructuralMutation(ctx.doc, location.path);
  }
  return { widgetId, grouped: picked.length };
}

/** Разгруппировка: каждаяaction становится отдельной кнопкой. */
export function ungroupPanelItem(
  ctx: PanelContext,
  location: PanelLocation,
  index: number,
): { created: number; inserted: number } {
  const panel = resolvePanel(ctx, location);
  const item = panel.items[index];
  if (!item || item.actions.length < 2) return { created: 0, inserted: 0 };
  const evIdx = entityViewIndex(ctx, location);
  if (evIdx < 0) return { created: 0, inserted: 0 };

  const widgets = arr(ctx.doc.get(["views", evIdx, "widgets"]));
  const used = new Set(widgets.map((w: any) => str(w?.id)).filter(Boolean));
  const refs: string[] = [];
  let created = 0;

  for (const a of item.actions) {
    const existing = widgets.find(
      (w: any) =>
        w?.type === "action" &&
        low(w?.action) === a.actionId.toLowerCase() &&
        !arr(w?.actions).length,
    );
    if (existing?.id) {
      refs.push(existing.id);
      used.add(existing.id);
      continue;
    }
    const wid = uid(`act_${a.actionId}`, used);
    ctx.doc.appendToArray(["views", evIdx, "widgets"], {
      id: wid,
      type: "action",
      action: a.actionId,
      label: a.label,
    });
    refs.push(wid);
    created++;
  }

  ctx.doc.doc.deleteIn([...location.path, index] as any);
  ensureSeq(ctx.doc, location.path);
  const node = ctx.doc.getNode(location.path);
  if (isSeq(node)) {
    const at = Math.min(index, node.items.length);
    const nodes = refs.map((r) => ctx.doc.doc.createNode({ widget: r }));
    node.items.splice(at, 0, ...(nodes as any[]));
    noteStructuralMutation(ctx.doc, location.path);
  }
  return { created, inserted: refs.length };
}

/** Все разрушающие кнопки — в одну группу. */
export function groupDestructive(
  ctx: PanelContext,
  location: PanelLocation,
): { widgetId: string | null; grouped: number } {
  const panel = resolvePanel(ctx, location);
  const idx = panel.items
    .filter((it) => it.destructive && it.actions.length > 0)
    .map((it) => it.index);
  if (idx.length < 2) return { widgetId: null, grouped: 0 };
  return groupPanelItems(ctx, location, idx, "Удалить");
}

/** Виджеты действий, доступные для добавления в панель. */
export function addableWidgets(ctx: PanelContext, location: PanelLocation) {
  const panel = resolvePanel(ctx, location);
  const present = new Set(panel.items.map((it) => low(it.widgetRef)));
  const out: Array<{
    value: string;
    label: string;
    hint: string;
    badge: string;
    group: string;
  }> = [];

  const push = (w: any, viewId: string, qualified: string) => {
    if (!w?.id || w.type !== "action") return;
    if (present.has(low(qualified)) || present.has(low(w.id))) return;
    const acts = w.action
      ? [w.action]
      : arr(w.actions).map((a: any) => a?.action);
    const names = acts.filter(Boolean).map((r: string) => {
      const localId = r.includes("/") ? r.split("/").slice(1).join("/") : r;
      const a = ctx.actions.get(localId.toLowerCase());
      return str(a?.name) || localId;
    });
    out.push({
      value: qualified,
      label: str(w.label) || str(w.description) || names[0] || w.id,
      hint: w.id,
      badge:
        acts.length > 1
          ? `группа · ${acts.length}`
          : typeMeta(
              normalizeActionType(str(ctx.actions.get(low(acts[0]))?.type)),
            ).short,
      group: viewId === location.entityViewId ? "Форма сущности" : viewId,
    });
  };

  const own = ctx.views.find((v) => v?.id === location.entityViewId);
  for (const w of arr(own?.widgets)) push(w, location.entityViewId, w.id);
  if (location.entity) {
    const ev = ctx.entityViews.get(location.entity.toLowerCase());
    if (ev && ev.view.id !== location.entityViewId) {
      for (const w of arr(ev.view.widgets))
        push(w, ev.view.id, `${location.entity}.${w.id}`);
    }
  }
  return out;
}

// ============ Экспорт ============
export function exportPanelYaml(
  ctx: PanelContext,
  location: PanelLocation,
): string {
  const node = ctx.doc.getNode(location.path) as
    | { clone?: () => unknown }
    | null
    | undefined;
  if (!node)
    return `# панель ${location.cardLabel ?? location.viewLabel} пуста`;
  try {
    const clone = typeof node.clone === "function" ? node.clone() : node;
    const body = new Document(clone as never)
      .toString({ lineWidth: 0, indent: 2 })
      .replace(/\s+$/, "");
    const head = location.cardId
      ? `# views[${location.viewId}].views[${location.cardId}].actionPanel`
      : `# views[${location.viewId}].actionPanel`;
    return `${head}\n${body}`;
  } catch {
    return JSON.stringify(ctx.doc.get(location.path), null, 2);
  }
}

export function panelTitle(location: PanelLocation): string {
  return location.cardId ? `${location.cardLabel}` : location.viewLabel;
}

export function panelSubtitle(location: PanelLocation): string {
  const kind = location.cardId
    ? `карточка ${location.cardType}`
    : location.viewType === "entity"
      ? "форма сущности"
      : location.viewType === "list"
        ? "список"
        : location.viewType === "tree"
          ? "дерево"
          : "вкладки";
  return `${location.viewId} · ${kind}`;
}

export function panelGlyph(location: PanelLocation): string {
  if (location.cardId)
    return location.cardType === "modal"
      ? "▢"
      : location.cardType === "page"
        ? "▣"
        : "▤";
  return location.viewType === "entity"
    ? "◈"
    : location.viewType === "tree"
      ? "⌸"
      : location.viewType === "tabs_list"
        ? "▥"
        : "☰";
}

export { fqidOf, shortRef };

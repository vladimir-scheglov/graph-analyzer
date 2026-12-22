import { Document } from "yaml";
import type { YamlDocument } from "../../yaml/document";
import type { DomainSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import { cardTitle, entityAttributes, entityChain, entityInfo, fqidOf, shortRef } from "./action-model";
import { normalizeModelIndex, safeSchema } from "../../resolver/model-index-safe";

export interface KitOptions {
  entity: string;
  prefix: string;
  create: boolean;
  edit: boolean;
  open: boolean;
  remove: boolean;
  bulkRemove: boolean;
  createCards: boolean;
  createWidgets: boolean;
  wireEntity: boolean;
  wireList: boolean;
  entityViewId: string;
  listViewId: string;
  createEntityView: boolean;
  createListView: boolean;
  formAttrs: string[];
  panelAttrs: string[];
}

export interface KitAction {
  key: string;
  id: string;
  type: string;
  name: string;
  extra: Record<string, unknown>;
  exists: boolean;
  role: "create" | "edit" | "open" | "remove" | "bulkRemove";
}

export interface KitWidget {
  key: string;
  id: string;
  actionId: string;
  label: string;
  exists: boolean;
  target: "entity" | "list";
}

export interface KitCard {
  key: string;
  id: string;
  type: "panel" | "modal";
  label: string;
  exists: boolean;
  components: string[];
}

export interface KitAttrWidget {
  id: string;
  attribute: string;
  exists: boolean;
}

export interface KitWire {
  key: string;
  target: string;
  targetLabel: string;
  widgetId: string;
  exists: boolean;
}

export interface KitPlan {
  actions: KitAction[];
  widgets: KitWidget[];
  cards: KitCard[];
  attrWidgets: KitAttrWidget[];
  wires: KitWire[];
  entityView: { id: string; exists: boolean; create: boolean };
  listView: {
    id: string;
    exists: boolean;
    create: boolean;
    columns: string[];
  } | null;
  issues: Array<{ severity: "error" | "warning" | "info"; message: string }>;
  counts: { actions: number; widgets: number; cards: number; wires: number };
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function uid(base: string, used: Set<string>, max = 63): string {
  const clean = base.replace(/[^A-Za-z0-9_]/g, "_").slice(0, max) || "item";
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  for (let i = 2; i < 999; i++) {
    const s = String(i);
    const candidate = clean.slice(0, max - s.length) + s;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  const fallback = `${clean.slice(0, max - 5)}_${Date.now().toString(36).slice(-4)}`;
  used.add(fallback);
  return fallback;
}

const NAME_HINTS = [
  "name",
  "commonName",
  "title",
  "label",
  "displayName",
  "fullName",
  "shortName",
  "value",
  "code",
];
const NOT_FORM = new Set([
  "Table",
  "RQL",
  "Automation",
  "Configuration",
  "Variable",
  "Counter",
]);

export function entityFormAttrs(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  entity: string,
): Array<{ id: string; name?: string; dataType: string; required: boolean }> {
  if (!entity) return [];
  const s = safeSchema(schema);
  const idx = normalizeModelIndex(modelIndex);
  const fqid = fqidOf(s, entity);
  // required берём из сырой схемы (entityInfo отдаёт атрибуты без constraints),
  // с учётом цепочки наследования.
  const required = new Set<string>();
  for (const f of entityChain(s, idx, fqid)) {
    const local = shortRef(f).toLowerCase();
    const node = arr(s.entities).find((e) => str(e?.id).toLowerCase() === local);
    for (const a of arr(node?.attributes)) {
      if (arr(a?.constraints).some((c: any) => c?.kind === "required"))
        required.add(str(a?.id));
    }
  }
  return entityAttributes(s, idx, fqid)
    .filter((a) => !NOT_FORM.has(a.dataType))
    .map((a) => ({ ...a, required: required.has(a.id) }));
}

export function pickFormAttrs(
  attrs: Array<{ id: string; required: boolean }>,
): string[] {
  const req = attrs.filter((a) => a.required).map((a) => a.id);
  const named = attrs
    .filter((a) => NAME_HINTS.includes(a.id) && !req.includes(a.id))
    .map((a) => a.id);
  const rest = attrs
    .filter((a) => !req.includes(a.id) && !named.includes(a.id))
    .map((a) => a.id);
  return [...new Set([...req, ...named, ...rest])].slice(0, 8);
}

export function findEntityView(
  schema: DomainSchema,
  entity: string,
): any | null {
  const target = fqidOf(schema, entity);
  return (
    (schema.views as any[]).find(
      (v) => v.type === "entity" && fqidOf(schema, v.entity ?? "") === target,
    ) ?? null
  );
}

export function findListView(schema: DomainSchema, entity: string): any | null {
  const target = fqidOf(schema, entity);
  return (
    (schema.views as any[]).find(
      (v) =>
        v.type === "list" && fqidOf(schema, v.source?.entity ?? "") === target,
    ) ?? null
  );
}

export function defaultKitOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  entity: string,
): KitOptions {
  const s = safeSchema(schema);
  const idx = normalizeModelIndex(modelIndex);
  const ev = findEntityView(s, entity);
  const lv = findListView(s, entity);
  const attrs = entityFormAttrs(s, idx, entity);
  const picked = pickFormAttrs(attrs);
  const prefix = shortRef(entity).replace(/[^A-Za-z0-9_]/g, "");
  const camel = prefix.charAt(0).toLowerCase() + prefix.slice(1);
  return {
    entity,
    prefix: camel || "entity",
    create: true,
    edit: false,
    open: true,
    remove: true,
    bulkRemove: true,
    createCards: false,
    createWidgets: true,
    wireEntity: true,
    wireList: true,
    entityViewId: str(ev?.id),
    listViewId: str(lv?.id),
    createEntityView: !ev,
    createListView: !lv,
    formAttrs: picked,
    panelAttrs: picked.slice(0, 5),
  };
}

const panelRef = (item: unknown): string => {
  if (typeof item === "string") return item;
  const w = (item as any)?.widget;
  return typeof w === "string" ? w : str(w?.id);
};

export function planKit(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  doc: YamlDocument,
  opt: KitOptions,
): KitPlan {
  const s = safeSchema(schema);
  const idx = normalizeModelIndex(modelIndex);
  const issues: KitPlan["issues"] = [];
  const entity = opt.entity;
  const info = entity
    ? entityInfo(s, idx, fqidOf(s, entity))
    : null;

  if (!entity) issues.push({ severity: "error", message: "Выберите сущность" });
  else if (!info?.exists)
    issues.push({
      severity: "error",
      message: `Сущность «${entity}» не найдена`,
    });
  if (!opt.prefix.trim())
    issues.push({
      severity: "error",
      message: "Задайте префикс идентификаторов",
    });
  if (!opt.create && !opt.edit && !opt.open && !opt.remove && !opt.bulkRemove) {
    issues.push({
      severity: "error",
      message: "Выберите хотя бы одно действие",
    });
  }

  const rawViews = arr(doc.get(["views"]));
  const ev = opt.entityViewId
    ? rawViews.find((v) => v?.id === opt.entityViewId)
    : null;
  const lv = opt.listViewId
    ? rawViews.find((v) => v?.id === opt.listViewId)
    : null;

  const usedActionIds = new Set(
    arr(doc.get(["actions"]))
      .map((a) => str(a?.id))
      .filter(Boolean),
  );
  const usedViewIds = new Set(rawViews.map((v) => str(v?.id)).filter(Boolean));
  const usedWidgetIds = new Set(
    arr(ev?.widgets)
      .map((w: any) => str(w?.id))
      .filter(Boolean),
  );
  const usedCardIds = new Set(
    arr(ev?.views)
      .map((c: any) => str(c?.id))
      .filter(Boolean),
  );

  const pascal = opt.prefix.charAt(0).toUpperCase() + opt.prefix.slice(1);
  const entityRef = shortRef(entity);

  // ---------- Карточки ----------
  const existingPanel = arr(ev?.views).find((c: any) => c?.type === "panel");
  const existingModal = arr(ev?.views).find((c: any) => c?.type === "modal");
  const cards: KitCard[] = [];

  const needPanel = opt.open;
  const needModal = opt.create || opt.edit;

  if (needPanel) {
    if (existingPanel?.id) {
      cards.push({
        key: "panel",
        id: existingPanel.id,
        type: "panel",
        label: cardTitle(existingPanel),
        exists: true,
        components: [],
      });
    } else if (opt.createCards) {
      const id = uid(`${pascal}Panel`, usedCardIds);
      cards.push({
        key: "panel",
        id,
        type: "panel",
        label: info?.name || entityRef,
        exists: false,
        components: opt.panelAttrs,
      });
    } else {
      issues.push({
        severity: "warning",
        message:
          "У формы нет карточки типа panel — действие «Открыть панель» будет невалидным",
      });
    }
  }
    if (needModal) {
      if (existingModal?.id) {
        cards.push({
          key: "modal",
          id: existingModal.id,
          type: "modal",
          label: cardTitle(existingModal),
          exists: true,
          components: [],
        });
      } else if (opt.createCards) {
        const id = uid(`${pascal}Modal`, usedCardIds);
        cards.push({
          key: "modal",
          id,
          type: "modal",
          label: `${info?.name || entityRef} — форма`,
          exists: false,
          components: opt.formAttrs,
        });
        issues.push({
          severity: "warning",
          message:
            "Модальное окно создаётся как заготовка: кнопки сохранения нужно добавить в разделе «Формы»",
        });
      } else {
        issues.push({
          severity: "warning",
          message:
            "У формы нет карточки типа modal — действия создания/редактирования будут невалидными",
        });
      }
    }

  const panelCard = cards.find((c) => c.type === "panel");
  const modalCard = cards.find((c) => c.type === "modal");

  // ---------- Виджеты атрибутов для новых карточек ----------
  const attrWidgets: KitAttrWidget[] = [];
  if (opt.createCards) {
    const need = new Set<string>([
      ...(panelCard && !panelCard.exists ? panelCard.components : []),
      ...(modalCard && !modalCard.exists ? modalCard.components : []),
    ]);
    for (const a of need) {
      const wanted = `attr_${a}`;
      const existing = arr(ev?.widgets).find(
        (w: any) => w?.type === "attribute" && w?.attribute === a,
      );
      if (existing?.id) {
        attrWidgets.push({ id: existing.id, attribute: a, exists: true });
      } else {
        attrWidgets.push({
          id: uid(wanted, usedWidgetIds),
          attribute: a,
          exists: false,
        });
      }
    }
  }

  // ---------- Действия ----------
  const actions: KitAction[] = [];
  const mk = (
    role: KitAction["role"],
    suffix: string,
    type: string,
    name: string,
    extra: Record<string, unknown>,
  ) => {
    const wanted = `${opt.prefix}_${suffix}`;
    const existing = arr(doc.get(["actions"])).find(
      (a: any) =>
        a?.type === type &&
        str(a?.entity) === entityRef &&
        (role === "create" || role === "edit"
          ? str(a?.operation) === (role === "create" ? "create" : "edit")
          : true) &&
        str(a?.id) === wanted,
    );
    if (existing?.id) {
      actions.push({
        key: role,
        id: existing.id,
        type,
        name: str(existing.name) || name,
        extra,
        exists: true,
        role,
      });
      usedActionIds.add(existing.id);
      return;
    }
    const id = uid(wanted, usedActionIds);
    actions.push({ key: role, id, type, name, extra, exists: false, role });
  };

  const label = info?.name || entityRef;
  if (opt.create) {
    mk("create", "create", "open_modal", `Создать: ${label}`, {
      operation: "create",
      ...(modalCard ? { modal: modalCard.id } : {}),
    });
  }
  if (opt.edit) {
    mk("edit", "edit", "open_modal", `Изменить: ${label}`, {
      operation: "edit",
      ...(modalCard ? { modal: modalCard.id } : {}),
    });
  }
  if (opt.open) {
    mk(
      "open",
      "open",
      "open_panel",
      `Открыть: ${label}`,
      panelCard ? { panel: panelCard.id } : {},
    );
  }
  if (opt.remove) {
    mk("remove", "remove", "remove", `Удалить: ${label}`, {});
  }
  if (opt.bulkRemove) {
    mk("bulkRemove", "bulkRemove", "bulk", `Массовое удаление: ${label}`, {
      operation: "remove",
    });
  }

  // ---------- Виджеты действий ----------
  const widgets: KitWidget[] = [];
  const wires: KitWire[] = [];
  const entityPanel = arr(ev?.actionPanel).map(panelRef);
  const listPanel = arr(lv?.actionPanel).map(panelRef);

  const widgetFor = (
    a: KitAction,
    target: "entity" | "list",
    labelText: string,
  ) => {
    const existing = arr(ev?.widgets).find(
      (w: any) =>
        w?.type === "action" &&
        (str(w?.action) === a.id ||
          arr(w?.actions).some((x: any) => x?.action === a.id)),
    );
    const key = `${a.key}:${target}`;
    if (existing?.id) {
      usedWidgetIds.add(existing.id);
      widgets.push({
        key,
        id: existing.id,
        actionId: a.id,
        label: labelText,
        exists: true,
        target,
      });
      return existing.id as string;
    }
    const id = uid(`act_${a.id}`, usedWidgetIds);
    widgets.push({
      key,
      id,
      actionId: a.id,
      label: labelText,
      exists: false,
      target,
    });
    return id;
  };

  if (opt.createWidgets) {
    const listRoles: KitAction["role"][] = ["create", "bulkRemove"];
    const entityRoles: KitAction["role"][] = ["edit", "open", "remove"];
    for (const a of actions) {
      const targets: Array<"entity" | "list"> = [];
      if (opt.wireList && lv && listRoles.includes(a.role))
        targets.push("list");
      if (opt.wireEntity && ev && entityRoles.includes(a.role))
        targets.push("entity");
      if (!targets.length) continue;
      for (const t of targets) {
        const short = a.name.split(":")[0].trim();
        const wid = widgetFor(a, t, short);
        const panel = t === "list" ? listPanel : entityPanel;
        const targetView = t === "list" ? lv : ev;
        wires.push({
          key: `${a.key}:${t}`,
          target: `${t}:${targetView?.id ?? ""}`,
          targetLabel:
            t === "list"
              ? `Панель списка · ${str(targetView?.label) || targetView?.id}`
              : `Панель формы · ${str(targetView?.label) || targetView?.id}`,
          widgetId: wid,
          exists: panel.includes(wid),
        });
      }
    }
  }

  if (opt.wireList && !lv && !opt.createListView) {
    issues.push({
      severity: "warning",
      message:
        "У сущности нет списочного представления — кнопки создания и массового удаления некуда добавить",
    });
  }
  if (opt.wireEntity && !ev && !opt.createEntityView) {
    issues.push({
      severity: "warning",
      message:
        "У сущности нет формы (type: entity) — виджеты действий некуда добавить",
    });
  }
  if (!opt.createWidgets) {
    issues.push({
      severity: "info",
      message:
        "Виджеты отключены: действия будут созданы, но останутся недоступны пользователю",
    });
  }

  // ---------- Представления ----------
  const entityViewPlan = {
    id:
      ev?.id ?? (opt.createEntityView ? uid(`${pascal}Form`, usedViewIds) : ""),
    exists: !!ev,
    create: !ev && opt.createEntityView,
  };
  const listColumns = pickFormAttrs(
    entityFormAttrs(schema, modelIndex, entity),
  ).slice(0, 5);
  const listViewPlan =
    lv || opt.createListView
      ? {
          id: lv?.id ?? uid(`${pascal}List`, usedViewIds),
          exists: !!lv,
          create: !lv && opt.createListView,
          columns: listColumns,
        }
      : null;

  if (
    entityViewPlan.create &&
    listViewPlan?.create &&
    entityViewPlan.id === listViewPlan.id
  ) {
    listViewPlan.id = uid(`${pascal}List2`, usedViewIds);
  }

  const counts = {
    actions: actions.filter((a) => !a.exists).length,
    widgets: widgets.filter((w) => !w.exists).length,
    cards:
      cards.filter((c) => !c.exists).length +
      attrWidgets.filter((w) => !w.exists).length,
    wires: wires.filter((w) => !w.exists).length,
  };

  return {
    actions,
    widgets,
    cards,
    attrWidgets,
    wires,
    entityView: entityViewPlan,
    listView: listViewPlan,
    issues,
    counts,
  };
}

// ============ Применение ============
export function applyKit(
  doc: YamlDocument,
  opt: KitOptions,
  plan: KitPlan,
): {
  actions: number;
  widgets: number;
  cards: number;
  wires: number;
  firstActionId: string | null;
} {
  const views = arr(doc.get(["views"]));
  const findViewIdx = (id: string) => views.findIndex((v: any) => v?.id === id);

  let entityViewId = plan.entityView.id;
  let listViewId = plan.listView?.id ?? "";

  // 1. Форма сущности
  if (plan.entityView.create && entityViewId) {
    doc.appendToArray(["views"], {
      id: entityViewId,
      type: "entity",
      entity: shortRef(opt.entity),
      widgets: [],
      views: [],
    });
  }
  let evIdx = findViewIdx(entityViewId);
  if (evIdx < 0)
    evIdx = arr(doc.get(["views"])).findIndex(
      (v: any) => v?.id === entityViewId,
    );

  // 2. Список
  if (plan.listView?.create && listViewId) {
    const columns = plan.listView.columns.map((a) => ({ id: a, attribute: a }));
    doc.appendToArray(["views"], {
      id: listViewId,
      type: "list",
      label: plan.listView.id,
      source: { type: "operational", entity: shortRef(opt.entity) },
      table: {
        columns: columns.length
          ? columns
          : [{ id: "label", attribute: "label" }],
        selection: true,
        paging: { sizes: [20, 50, 100], defaultSize: 20 },
      },
    });
  }

  const freshViews = arr(doc.get(["views"]));
  evIdx = freshViews.findIndex((v: any) => v?.id === entityViewId);
  const lvIdx = freshViews.findIndex((v: any) => v?.id === listViewId);

  // 3. Виджеты атрибутов
  let cards = 0;
  if (evIdx >= 0) {
    for (const w of plan.attrWidgets) {
      if (w.exists) continue;
      doc.appendToArray(["views", evIdx, "widgets"], {
        id: w.id,
        type: "attribute",
        attribute: w.attribute,
      });
      cards++;
    }
    // 4. Карточки
    for (const c of plan.cards) {
      if (c.exists) continue;
      const components = c.components.map((attrId) => {
        const w = plan.attrWidgets.find((x) => x.attribute === attrId);
        return { widget: w?.id ?? `attr_${attrId}` };
      });
      doc.appendToArray(["views", evIdx, "views"], {
        id: c.id,
        type: c.type,
        label: c.label,
        ...(components.length ? { components } : {}),
      });
      cards++;
    }
  }

  // 5. Действия
  let actionCount = 0;
  let firstActionId: string | null = null;
  for (const a of plan.actions) {
    if (a.exists) {
      if (!firstActionId) firstActionId = a.id;
      continue;
    }
    doc.appendToArray(["actions"], {
      id: a.id,
      type: a.type,
      name: a.name,
      ...(a.type === "open_list" ||
      a.type === "open_view" ||
      a.type === "open_tree" ||
      a.type === "tree_bulk"
        ? {}
        : { entity: shortRef(opt.entity) }),
      ...a.extra,
    });
    actionCount++;
    if (!firstActionId) firstActionId = a.id;
  }

  // 6. Виджеты действий
  let widgetCount = 0;
  if (evIdx >= 0) {
    const seen = new Set<string>();
    for (const w of plan.widgets) {
      if (w.exists || seen.has(w.id)) continue;
      seen.add(w.id);
      doc.appendToArray(["views", evIdx, "widgets"], {
        id: w.id,
        type: "action",
        action: w.actionId,
        label: w.label,
      });
      widgetCount++;
    }
  }

  // 7. Подключение в actionPanel
  let wireCount = 0;
  const finalViews = arr(doc.get(["views"]));
  for (const w of plan.wires) {
    if (w.exists) continue;
    const [kind, viewId] = w.target.split(":");
    const idx = finalViews.findIndex((v: any) => v?.id === viewId);
    if (idx < 0) continue;
    const panel = arr(doc.get(["views", idx, "actionPanel"])).map(panelRef);
    if (panel.includes(w.widgetId)) continue;
    doc.appendToArray(["views", idx, "actionPanel"], { widget: w.widgetId });
    wireCount++;
    void kind;
  }

  return {
    actions: actionCount,
    widgets: widgetCount,
    cards,
    wires: wireCount,
    firstActionId,
  };
}

// ============ Быстрое подключение одного действия ============
export interface WireTarget {
  key: string;
  viewId: string;
  label: string;
  kind: "entity" | "list" | "card" | "group";
  cardId?: string;
  groupId?: string;
  already: boolean;
  widgetId?: string;
}

export function wireTargets(
  doc: YamlDocument,
  schema: DomainSchema,
  actionId: string,
): WireTarget[] {
  const action = arr(doc.get(["actions"])).find((a: any) => a?.id === actionId);
  const entityRef = str(action?.entity);
  const target = entityRef ? fqidOf(schema, entityRef) : "";
  const out: WireTarget[] = [];
  const views = arr(doc.get(["views"]));

  const existingWidget = (ev: any): string | undefined =>
    arr(ev?.widgets).find(
      (w: any) =>
        w?.type === "action" &&
        (str(w?.action) === actionId ||
          arr(w?.actions).some((x: any) => x?.action === actionId)),
    )?.id;

  const inComponents = (g: any, wid?: string): boolean =>
    !!wid && arr(g?.components).some((c: any) => panelRef(c) === wid);

  for (const v of views) {
    if (!v?.id) continue;
    if (v.type === "entity") {
      if (target && fqidOf(schema, v.entity ?? "") !== target) continue;
      const wid = existingWidget(v);
      const panel = arr(v.actionPanel).map(panelRef);
      out.push({
        key: `entity:${v.id}`,
        viewId: v.id,
        kind: "entity",
        label: `Панель формы · ${str(v.label) || v.id}`,
        already: !!wid && panel.includes(wid),
        widgetId: wid,
      });

      for (const c of arr(v.views)) {
        if (!c?.id) continue;
        const cPanel = arr(c.actionPanel).map(panelRef);
        out.push({
          key: `card:${v.id}:${c.id}`,
          viewId: v.id,
          kind: "card",
          cardId: c.id,
          label: `Панель карточки · ${str(c.label) || c.id} (${c.type})`,
          already: !!wid && cPanel.includes(wid),
          widgetId: wid,
        });
      }

      // Виджет действия можно разместить прямо в components группы.
      for (const g of arr(v.groups)) {
        if (!g?.id) continue;
        if (!["block", "tab", "form"].includes(str(g.type))) continue;
        out.push({
          key: `group:${v.id}:${g.id}`,
          viewId: v.id,
          kind: "group",
          groupId: g.id,
          label: `${str(g.type) === "form" ? "Форма" : str(g.type) === "tab" ? "Вкладка" : "Блок"} · ${str(g.label) || g.id}`,
          already: inComponents(g, wid),
          widgetId: wid,
        });
      }
    }
    if (v.type === "list" || v.type === "tree") {
      if (target && v.type === "list") {
        const src = str(v.source?.entity);
        if (src && fqidOf(schema, src) !== target) continue;
      }
      const ev = views.find(
        (x: any) =>
          x?.type === "entity" &&
          (!target || fqidOf(schema, x.entity ?? "") === target),
      );
      const wid = existingWidget(ev);
      const panel = arr(v.actionPanel).map(panelRef);
      out.push({
        key: `list:${v.id}`,
        viewId: v.id,
        kind: "list",
        label: `Панель ${v.type === "tree" ? "дерева" : "списка"} · ${str(v.label) || v.id}`,
        already: !!wid && panel.includes(wid),
        widgetId: wid,
      });
    }
  }
  return out;
}

export function applyWire(
  doc: YamlDocument,
  schema: DomainSchema,
  actionId: string,
  targetKeys: string[],
): { widgets: number; wires: number; widgetId: string | null } {
  const action = arr(doc.get(["actions"])).find((a: any) => a?.id === actionId);
  if (!action) return { widgets: 0, wires: 0, widgetId: null };
  const entityRef = str(action.entity);
  const views = arr(doc.get(["views"]));
  const ev = views.find(
    (v: any) =>
      v?.type === "entity" &&
      (!entityRef ||
        fqidOf(schema, v.entity ?? "") === fqidOf(schema, entityRef)),
  );
  const evIdx = ev ? views.findIndex((v: any) => v?.id === ev.id) : -1;

  let widgetId = arr(ev?.widgets).find(
    (w: any) =>
      w?.type === "action" &&
      (str(w?.action) === actionId ||
        arr(w?.actions).some((x: any) => x?.action === actionId)),
  )?.id;
  let widgets = 0;

  if (!widgetId) {
    if (evIdx < 0) return { widgets: 0, wires: 0, widgetId: null };
    const used = new Set(
      arr(ev?.widgets)
        .map((w: any) => str(w?.id))
        .filter(Boolean),
    );
    widgetId = uid(`act_${actionId}`, used);
    const label = str(action.name).split(":")[0].trim() || actionId;
    doc.appendToArray(["views", evIdx, "widgets"], {
      id: widgetId,
      type: "action",
      action: actionId,
      label,
    });
    widgets = 1;
  }

  const targets = wireTargets(doc, schema, actionId);
  let wires = 0;
  for (const key of targetKeys) {
    const t = targets.find((x) => x.key === key);
    if (!t || t.already) continue;
    const fresh = arr(doc.get(["views"]));
    const idx = fresh.findIndex((v: any) => v?.id === t.viewId);
    if (idx < 0) continue;

    if (t.kind === "group" && t.groupId) {
      const groups = arr(doc.get(["views", idx, "groups"]));
      const gi = groups.findIndex((g: any) => g?.id === t.groupId);
      if (gi < 0) continue;
      const comps = arr(
        doc.get(["views", idx, "groups", gi, "components"]),
      ).map(panelRef);
      if (comps.includes(widgetId)) continue;
      doc.appendToArray(["views", idx, "groups", gi, "components"], {
        widget: widgetId,
      });
      wires++;
      continue;
    }

    if (t.kind === "card" && t.cardId) {
      const cards = arr(doc.get(["views", idx, "views"]));
      const ci = cards.findIndex((c: any) => c?.id === t.cardId);
      if (ci < 0) continue;
      const panel = arr(
        doc.get(["views", idx, "views", ci, "actionPanel"]),
      ).map(panelRef);
      if (panel.includes(widgetId)) continue;
      doc.appendToArray(["views", idx, "views", ci, "actionPanel"], {
        widget: widgetId,
      });
      wires++;
      continue;
    }

    const panel = arr(doc.get(["views", idx, "actionPanel"])).map(panelRef);
    if (panel.includes(widgetId)) continue;
    doc.appendToArray(["views", idx, "actionPanel"], { widget: widgetId });
    wires++;
  }
  return { widgets, wires, widgetId };
}

// ============ YAML превью ============
export function kitToYaml(plan: KitPlan, opt: KitOptions): string {
  const parts: string[] = [];
  const emit = (title: string, value: unknown) => {
    if (!value || (Array.isArray(value) && !value.length)) return;
    parts.push(`# ${title}`);
    parts.push(
      new Document(value as never)
        .toString({ lineWidth: 0, indent: 2 })
        .replace(/\s+$/, ""),
    );
    parts.push("");
  };

  const newViews: any[] = [];
  if (plan.entityView.create) {
    newViews.push({
      id: plan.entityView.id,
      type: "entity",
      entity: shortRef(opt.entity),
      widgets: [],
      views: [],
    });
  }
  if (plan.listView?.create) {
    newViews.push({
      id: plan.listView.id,
      type: "list",
      source: { type: "operational", entity: shortRef(opt.entity) },
      table: {
        columns: plan.listView.columns.map((a) => ({ id: a, attribute: a })),
      },
    });
  }
  emit("новые представления", newViews);

  const attrW = plan.attrWidgets
    .filter((w) => !w.exists)
    .map((w) => ({ id: w.id, type: "attribute", attribute: w.attribute }));
  const actW = plan.widgets
    .filter((w) => !w.exists)
    .map((w) => ({
      id: w.id,
      type: "action",
      action: w.actionId,
      label: w.label,
    }));
  const seen = new Set<string>();
  const allWidgets = [...attrW, ...actW].filter((w) => {
    if (seen.has(w.id)) return false;
    seen.add(w.id);
    return true;
  });
  emit(`виджеты формы ${plan.entityView.id}`, allWidgets);

  emit(
    `карточки формы ${plan.entityView.id}`,
    plan.cards
      .filter((c) => !c.exists)
      .map((c) => ({
        id: c.id,
        type: c.type,
        label: c.label,
        components: c.components.map((a) => ({
          widget:
            plan.attrWidgets.find((w) => w.attribute === a)?.id ?? `attr_${a}`,
        })),
      })),
  );

  emit(
    "действия",
    plan.actions
      .filter((a) => !a.exists)
      .map((a) => ({
        id: a.id,
        type: a.type,
        name: a.name,
        entity: shortRef(opt.entity),
        ...a.extra,
      })),
  );

  const wireGroups = new Map<string, string[]>();
  for (const w of plan.wires.filter((x) => !x.exists)) {
    const list = wireGroups.get(w.targetLabel) ?? [];
    list.push(w.widgetId);
    wireGroups.set(w.targetLabel, list);
  }
  for (const [label, ids] of wireGroups) {
    emit(
      `actionPanel → ${label}`,
      ids.map((id) => ({ widget: id })),
    );
  }

  return parts.join("\n").trim() || "# нет изменений — всё уже существует";
}

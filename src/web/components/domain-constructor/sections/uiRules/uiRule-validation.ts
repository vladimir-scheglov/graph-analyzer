import type { DomainSchema, UiRuleSchema, ViewSchema } from "../../types";
import {
  EFFECT_META, OBJECT_KIND_META, TARGET_META, validateUiRuleId,
  type UiRuleObjectKind,
} from "./uiRules-handlers";

export interface UiRuleIssue {
  severity: "error" | "warning";
  message: string;
  tab?: "main" | "objects" | "condition";
}

export interface UiRuleObjectOption {
  id: string;
  type?: string;
  label?: string;
}

export interface UiRuleContext {
  /** Найденное представление верхнего уровня (list или entity). */
  view?: ViewSchema;
  /** Вложенная карточка entity_view (panel / modal / page), на которую ссылается правило. */
  innerView?: { id: string; type?: string };
  entity: string;
  widgets: UiRuleObjectOption[];
  groups: UiRuleObjectOption[];
  columns: UiRuleObjectOption[];
  viewMissing: boolean;
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/**
 * Резолвит объекты правила по схеме домена.
 * entity_view: view — вложенная карточка (panel/modal/page) представления сущности;
 * виджеты и группы берутся из самого представления сущности.
 * list_view: колонки — из table.columns, виджеты — из actionPanel.
 */
export function resolveUiRuleContext(schema: DomainSchema, rule: UiRuleSchema): UiRuleContext {
  const ctx: UiRuleContext = {
    entity: "", widgets: [], groups: [], columns: [], viewMissing: !rule.view,
  };
  if (!rule.view) return ctx;

  if (rule.target === "list_view") {
    const view = schema.views.find((v) => v.id === rule.view);
    ctx.view = view;
    ctx.viewMissing = !view;
    if (!view) return ctx;
    ctx.entity = String(view.source?.entity ?? "");
    const table = view.table as { columns?: any[] } | undefined;
    ctx.columns = arr(table?.columns)
      .filter((c) => c && typeof c.id === "string")
      .map((c) => ({
        id: c.id,
        type: c.attribute ? String(c.attribute) : c.join ? `join:${c.join}` : undefined,
        label: typeof c.label === "string" ? c.label : undefined,
      }));
    // Виджеты панели действий: локальные ссылки actionPanel.
    const panelIds = arr(view.actionPanel)
      .map((p) => (typeof p?.widget === "string" ? p.widget : null))
      .filter((x): x is string => !!x && !x.includes("/"));
    const defById = new Map<string, any>();
    for (const v of schema.views) {
      if (v.type !== "entity") continue;
      for (const w of arr(v.widgets)) {
        if (w && typeof w.id === "string" && !defById.has(w.id)) defById.set(w.id, w);
      }
    }
    ctx.widgets = panelIds.map((id) => {
      const def = defById.get(id);
      return { id, type: def?.type, label: def?.label ?? def?.attribute ?? def?.action };
    });
    return ctx;
  }

  // entity_view (и неподдерживаемые цели —best effort)
  const wantedEntity = rule.contextData?.type === "entity" ? rule.contextData.entity : undefined;
  let owner: ViewSchema | undefined;
  let inner: { id: string; type?: string } | undefined;
  for (const v of schema.views) {
    if (v.type !== "entity") continue;
    if (wantedEntity && v.entity && v.entity.toLowerCase() !== wantedEntity.toLowerCase()) continue;
    const hit = arr(v.views).find((c) => c?.id === rule.view);
    if (hit) { owner = v; inner = hit; break; }
    if (!wantedEntity && v.id === rule.view) { owner = v; break; }
  }
  if (!owner && wantedEntity) {
    // Контекст данных мог указать сущность, у которой нет такой карточки, —
    // ищем без фильтра, чтобы показать расхождение.
    for (const v of schema.views) {
      if (v.type !== "entity") continue;
      const hit = arr(v.views).find((c) => c?.id === rule.view);
      if (hit) { owner = v; inner = hit; break; }
    }
  }
  ctx.view = owner;
  ctx.innerView = inner;
  ctx.viewMissing = !owner || !inner;
  if (!owner) return ctx;
  ctx.entity = String(owner.entity ?? "");
  ctx.widgets = arr(owner.widgets)
    .filter((w) => w && typeof w.id === "string")
    .map((w) => ({ id: w.id, type: w.type, label: w.label ?? w.attribute ?? w.action ?? w.linkage }));
  ctx.groups = arr(owner.groups)
    .filter((g) => g && typeof g.id === "string")
    .map((g) => ({ id: g.id, type: g.type, label: g.label }));
  return ctx;
}

export function validateUiRule(
  schema: DomainSchema,
  rule: UiRuleSchema,
  allIds: string[],
): UiRuleIssue[] {
  const out: UiRuleIssue[] = [];
  const err = (message: string, tab: UiRuleIssue["tab"] = "main") =>
    out.push({ severity: "error", message, tab });
  const warn = (message: string, tab: UiRuleIssue["tab"] = "main") =>
    out.push({ severity: "warning", message, tab });

  const idErr = validateUiRuleId(rule.id);
  if (idErr) err(`ID: ${idErr}`);
  if (allIds.filter((x) => x === rule.id).length > 1) err(`Дубликат ID «${rule.id}»`);

  const targetMeta = TARGET_META[rule.target];
  if (!targetMeta) err(`Неизвестный target: «${rule.target}»`);
  else if (!targetMeta.supported) err(`Цель «${rule.target}» не поддерживается платформой — схема будет отклонена`);

  const effectMeta = EFFECT_META[rule.effect];
  if (!effectMeta) err(`Неизвестный эффект: «${rule.effect}»`);
  else if (!effectMeta.supported) err(`Эффект «${rule.effect}» не поддерживается платформой`, "main");

  if (!rule.view) err("Не указано представление (view)");

  const ctx = resolveUiRuleContext(schema, rule);
  if (rule.view && ctx.viewMissing) {
    if (rule.target === "list_view") {
      err(`Списочное представление «${rule.view}» не найдено в схеме`);
    } else {
      err(`Карточка «${rule.view}» не найдена ни в одном представлении сущности`);
    }
  } else if (rule.target === "list_view" && ctx.view && ctx.view.type !== "list") {
    err(`Представление «${rule.view}» имеет тип ${ctx.view.type}, ожидается list`);
  }

  if (rule.condition === null || rule.condition === undefined || rule.condition === "") {
    err("Не задано условие (condition)", "condition");
  }

  // Контекст данных
  const cd = rule.contextData;
  if (cd) {
    if (cd.type === "entity" && !cd.entity) err("context.data: не указана сущность");
    if (cd.type === "linkage" && !cd.linkage) err("context.data: не указана связь");
    if (cd.type === "entity" && cd.entity && ctx.entity
      && cd.entity.toLowerCase() !== ctx.entity.toLowerCase()) {
      warn(`context.data.entity «${cd.entity}» не совпадает с сущностью представления «${ctx.entity}»`);
    }
  }
  for (const v of rule.contextViews ?? []) {
    if (!v) { err("context.views: пустая ссылка на представление"); continue; }
    const found = schema.views.some((x) => x.type === "entity" && arr(x.views).some((c) => c?.id === v));
    if (!found) warn(`context.views: карточка «${v}» не найдена в схеме`);
  }

  // Объекты правила
  const kinds: UiRuleObjectKind[] = ["widgets", "groups", "columns"];
  const present = kinds.filter((k) => arr((rule as any)[k]).length > 0);
  if (present.length === 0) {
    err("Не указан ни один объект правила — добавьте виджеты, группы или колонки", "objects");
  }
  if (rule.target === "list_view" && arr(rule.groups).length > 0) {
    err("Группы запрещены для target: list_view", "objects");
  }
  if (rule.target !== "list_view" && arr(rule.columns).length > 0) {
    err("Колонки допустимы только для target: list_view", "objects");
  }

  const presetIds = new Set(schema.uiPresets.map((p) => p.id));
  for (const kind of kinds) {
    const key = OBJECT_KIND_META[kind].key;
    const items = arr((rule as any)[kind]);
    const seen = new Set<string>();
    const available = new Set(ctx[kind].map((o) => o.id));
    items.forEach((it: any, i: number) => {
      const id = String(it?.[key] ?? "");
      if (!id) { err(`${OBJECT_KIND_META[kind].label}: пустая ссылка (#${i + 1})`, "objects"); return; }
      if (seen.has(id)) err(`${OBJECT_KIND_META[kind].label}: дубликат «${id}»`, "objects");
      seen.add(id);
      if (!ctx.viewMissing && ctx.view && !available.has(id)) {
        err(`${OBJECT_KIND_META[kind].label}: «${id}» не найден в представлении «${rule.view}»`, "objects");
      }
      for (const p of it?.presets ?? []) {
        if (!presetIds.has(p)) err(`Пресет «${p}» не объявлен в uiPresets (${key} «${id}»)`, "objects");
      }
      if (kind === "widgets" && it?.nested) {
        warn(`Виджет «${id}»: nested не поддерживается платформой`, "objects");
      }
    });
  }

  // Неподдерживаемые поля
  if (arr(rule.operations).length > 0) warn("rule.operations не поддерживается платформой — удалите поле");
  if (arr(rule.presets).length > 0) warn("rule.presets (общие пресеты) не поддерживается платформой — задайте пресеты на объектах", "objects");
  if (rule.message) warn("rule.message не поддерживается платформой — удалите поле");
  if (rule.help) warn("rule.help не поддерживается платформой — удалите поле");

  return out;
}

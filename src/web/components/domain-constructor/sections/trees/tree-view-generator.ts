import type { YamlDocument } from "../../yaml/document";
import type { DomainSchema, TreeSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import { uniqueId } from "../entities/entity-utils";
import { validateViewId } from "../views/view-model";
import {
  allNodes,
  entityAttributes,
  entityInfo,
  fqidOf,
  resolveTree,
  shortRef,
  type ResolvedTreeNode,
} from "./tree-model";
import { cardTitle } from "../actions/action-model";
import { applyUiKit, defaultUiKitDraft, planUiKit } from "../actions/entity-ui-kit";

export type TreeViewVariant = "merged" | "splitted";
export type OrderingMode = "off" | "simple" | "multi";
export type RefreshMode = "manual" | "auto" | "all";
export type RefreshUnit = "second" | "minute" | "hour";

/** Типы, которые нельзя вывести простой колонкой дерева. */
const NOT_COLUMNABLE = new Set([
  "Table",
  "RQL",
  "Automation",
  "Configuration",
  "Variable",
]);
const NOT_SORTABLE = new Set(["id", "tenantId", "organizationId"]);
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

export const SYSTEM_COLUMN_DEFS = [
  { id: "entityName", name: "Название сущности", dataType: "String" },
  { id: "createdAt", name: "Дата создания", dataType: "Timestamp" },
  { id: "updatedAt", name: "Дата изменения", dataType: "Timestamp" },
];

export interface AttrOption {
  id: string;
  name?: string;
  dataType: string;
  kind: "own" | "inherited" | "system";
  customKind?: "Enum" | "Workflow" | "Table";
  columnable: boolean;
  sortable: boolean;
}

export interface TreeViewDraft {
  viewId: string;
  label: string;
  variant: TreeViewVariant;
  sourceFqid: string;
  selected: string[];
  expandedAttr: string | null;
  includePath: boolean;
  systemColumns: string[];
  autoSorting: boolean;
  ruleOverrides: Record<string, string>;
  defaultColumn: string | null;
  defaultDirection: "asc" | "desc";
  nodeChunkSize: number;
  ordering: OrderingMode;
  showLeaf: boolean;
  reloadOnExpand: boolean;
  reloadStrategy: "all" | "smart";
  selection: boolean;
  pagingSizes: number[];
  pagingDefault: number;
  refreshMode: RefreshMode;
  refreshEnabled: boolean;
  refreshInterval: number;
  refreshUnit: RefreshUnit;
  generateFilters: boolean;
  listMode: "existing" | "create";
  listExistingId: string;
  listNewId: string;
  listNewLabel: string;
  catalogTitle: string;
  rootText: string;
  actionWidgets: string[];
  entityViews: Record<string, string>;
  openAfter: boolean;
  generateLeafKit: boolean;
}

export interface PlannedColumn {
  key: string;
  id: string;
  attribute: string;
  label: string;
  dataType: string;
  kind: "attribute" | "system" | "path";
  expanded: boolean;
  ruleId: string | null;
  ruleToCreate: boolean;
}

export interface PlannedRule {
  id: string;
  name: string;
  by: Array<{
    entity: string;
    by: Array<{ attribute: string; direction: "asc" | "desc" }>;
  }>;
}

export interface TreeViewPlan {
  columns: PlannedColumn[];
  rules: PlannedRule[];
  bindings: Array<{ column: string; sorting: string }>;
  defaultSorting: { column: string; direction: "asc" | "desc" } | null;
  view: Record<string, unknown>;
  listView: Record<string, unknown> | null;
  issues: Array<{ severity: "error" | "warning"; message: string }>;
  leafFqid: string;
  leafCount: number;
  entityFqids: string[];
}

// ============ Атрибуты ============
export function attributeOptions(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  fqid: string,
): AttrOption[] {
  const own = new Set(
    entityInfo(schema, modelIndex, fqid).attributes.map((a) => a.id),
  );
  const customKind = (dt: string) =>
    schema.dataTypes.find((d) => d.id.toLowerCase() === dt.toLowerCase())?.kind;

  const list: AttrOption[] = entityAttributes(schema, modelIndex, fqid).map(
    (a) => {
      const ck = customKind(a.dataType) as AttrOption["customKind"];
      return {
        id: a.id,
        name: a.name,
        dataType: a.dataType,
        kind: own.has(a.id) ? "own" : "inherited",
        customKind: ck,
        columnable: !NOT_COLUMNABLE.has(a.dataType) && ck !== "Table",
        sortable:
          !NOT_SORTABLE.has(a.id) && a.dataType !== "RQL" && ck !== "Table",
      };
    },
  );

  for (const s of SYSTEM_COLUMN_DEFS) {
    list.push({
      id: s.id,
      name: s.name,
      dataType: s.dataType,
      kind: "system",
      columnable: true,
      sortable: !NOT_SORTABLE.has(s.id),
    });
  }
  return list;
}

export function pickDefaultAttributes(options: AttrOption[]): string[] {
  const usable = options.filter((o) => o.columnable && o.kind !== "system");
  const scored = usable
    .map((o, i) => {
      const hint = NAME_HINTS.indexOf(o.id);
      return { o, score: hint >= 0 ? hint : 100 + i };
    })
    .sort((a, b) => a.score - b.score);
  return scored.slice(0, 5).map((s) => s.o.id);
}

// ============ Дерево ============
export function treeNodeEntities(root: ResolvedTreeNode): string[] {
  const seen = new Set<string>();
  for (const n of allNodes(root)) if (n.entityFqid) seen.add(n.entityFqid);
  return [...seen];
}

export function leafNodes(root: ResolvedTreeNode): ResolvedTreeNode[] {
  return allNodes(root).filter((n) => n.isLeaf);
}

const writeRef = (schema: DomainSchema, fqid: string) =>
  fqid.startsWith(`${schema.metadata.id.toLowerCase()}/`)
    ? shortRef(fqid)
    : fqid;

// ============ Черновик по умолчанию ============
export function defaultDraft(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TreeSchema,
): TreeViewDraft {
  const root = resolveTree(schema, modelIndex, tree);
  const rootFqid = fqidOf(schema, tree.hierarchy?.entity ?? "");
  const options = attributeOptions(schema, modelIndex, rootFqid);
  const selected = pickDefaultAttributes(options);
  const leaves = leafNodes(root);
  const leafFqid = leaves[0]?.entityFqid ?? rootFqid;
  const usedViewIds = new Set(schema.views.map((v) => v.id));
  const viewId = uniqueId(`${tree.id}View`.slice(0, 63), usedViewIds);
  const listId = uniqueId(
    `${tree.id}Catalog`.slice(0, 63),
    new Set([...usedViewIds, viewId]),
  );
  const leafName = entityInfo(schema, modelIndex, leafFqid).name;
  const multiparent = tree.type === "multiparent";

  return {
    viewId,
    label:
      tree.name || `${entityInfo(schema, modelIndex, rootFqid).name} — дерево`,
    variant: multiparent ? "splitted" : "merged",
    sourceFqid: rootFqid,
    selected,
    expandedAttr: selected[0] ?? null,
    includePath: true,
    systemColumns: ["entityName"],
    autoSorting: true,
    ruleOverrides: {},
    defaultColumn: null,
    defaultDirection: "asc",
    nodeChunkSize: 20,
    ordering: tree.type === "orderable" ? "simple" : "off",
    showLeaf: false,
    reloadOnExpand: true,
    reloadStrategy: "smart",
    selection: true,
    pagingSizes: [20, 50, 100],
    pagingDefault: 20,
    refreshMode: "manual",
    refreshEnabled: false,
    refreshInterval: 60,
    refreshUnit: "second",
    generateFilters: true,
    listMode: "create",
    listExistingId: "",
    listNewId: listId,
    listNewLabel: leafName,
    catalogTitle: leafName,
    rootText: entityInfo(schema, modelIndex, rootFqid).name,
    actionWidgets: [],
    entityViews: {},
    openAfter: true,
    generateLeafKit: false,
  };
}

// ============ Существующие правила сортировки ============
function findRuleFor(
  schema: DomainSchema,
  tree: TreeSchema,
  fqid: string,
  attribute: string,
): string | null {
  for (const rule of tree.sorting ?? []) {
    for (const block of rule.by ?? []) {
      if (fqidOf(schema, block.entity) !== fqid) continue;
      if (
        (block.by ?? []).some((b) => b.attribute.split(".").pop() === attribute)
      )
        return rule.id;
    }
  }
  return null;
}

// ============ Кандидаты представлений и виджетов ============
export function listViewCandidates(schema: DomainSchema, fqid: string) {
  return (schema.views as any[])
    .filter(
      (v) =>
        v.type === "list" && fqidOf(schema, v.source?.entity ?? "") === fqid,
    )
    .map((v) => ({ id: v.id, label: v.label || v.id }));
}

export function navigationViewCandidates(schema: DomainSchema, fqid: string) {
  const out: Array<{ id: string; label: string; hint: string }> = [];
  for (const v of schema.views as any[]) {
    if (v.type === "list" && fqidOf(schema, v.source?.entity ?? "") === fqid) {
      out.push({ id: v.id, label: v.label || v.id, hint: "список" });
    }
    if (v.type === "entity" && fqidOf(schema, v.entity ?? "") === fqid) {
      const pools = [
        ...(Array.isArray(v.views) ? v.views : []),
        ...(Array.isArray(v.groups) ? v.groups : []),
      ];
      for (const card of pools) {
        if (card?.type === "page" && card.id) {
          out.push({
            id: String(card.id),
            label: cardTitle(card),
            hint: "карточка",
          });
        }
      }
    }
  }
  return out;
}

export function actionWidgetCandidates(
  schema: DomainSchema,
  entityFqids: string[],
) {
  const set = new Set(entityFqids);
  const out: Array<{ ref: string; label: string; entity: string }> = [];
  for (const v of schema.views as any[]) {
    if (v.type !== "entity") continue;
    const fqid = fqidOf(schema, v.entity ?? "");
    if (!set.has(fqid)) continue;
    for (const w of v.widgets ?? []) {
      if (w.type !== "action") continue;
      out.push({
        ref: `${shortRef(fqid)}.${w.id}`,
        label: w.description || w.id,
        entity: entityInfoName(schema, fqid),
      });
    }
  }
  return out;
}

const entityInfoName = (schema: DomainSchema, fqid: string) =>
  schema.entities.find((e) => fqidOf(schema, e.id) === fqid)?.name ||
  shortRef(fqid);

// ============ Планирование ============
export function planTreeView(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TreeSchema,
  draft: TreeViewDraft,
): TreeViewPlan {
  const issues: TreeViewPlan["issues"] = [];
  const root = resolveTree(schema, modelIndex, tree);
  const entityFqids = treeNodeEntities(root);
  const leaves = leafNodes(root);
  const leafFqid =
    leaves[0]?.entityFqid ?? fqidOf(schema, tree.hierarchy?.entity ?? "");
  const rootFqid = fqidOf(schema, tree.hierarchy?.entity ?? "");

  // --- ID ---
  const idErr = validateViewId(draft.viewId);
  if (idErr)
    issues.push({ severity: "error", message: `ID представления: ${idErr}` });
  if (schema.views.some((v) => v.id === draft.viewId)) {
    issues.push({
      severity: "error",
      message: "Представление с таким ID уже есть",
    });
  }

  // --- variant ---
  if (tree.type === "multiparent" && draft.variant !== "splitted") {
    issues.push({
      severity: "error",
      message: "Дерево multiparent поддерживается только вариантом «Каталог»",
    });
  }
  if (draft.variant === "splitted" && leaves.length > 1) {
    issues.push({
      severity: "error",
      message: `Каталог требует ровно один листовой узел, в дереве их ${leaves.length}`,
    });
  }
  if (draft.variant === "merged" && draft.showLeaf) {
    issues.push({
      severity: "error",
      message: "showLeaf доступен только для варианта «Каталог»",
    });
  }
  if (draft.ordering !== "off" && tree.type !== "orderable") {
    issues.push({
      severity: "error",
      message: "Упорядочивание доступно только для дерева типа orderable",
    });
  }
  if (draft.nodeChunkSize < 1 || draft.nodeChunkSize > 100) {
    issues.push({ severity: "error", message: "nodeChunkSize: от 1 до 100" });
  }

  // --- колонки ---
  const options = attributeOptions(schema, modelIndex, draft.sourceFqid);
  const byId = new Map(options.map((o) => [o.id, o]));
  const usedColIds = new Set<string>();
  const columns: PlannedColumn[] = [];
  const rules: PlannedRule[] = [];
  const usedRuleIds = new Set((tree.sorting ?? []).map((r) => r.id));

  const pushColumn = (
    key: string,
    attribute: string,
    label: string,
    dataType: string,
    kind: PlannedColumn["kind"],
    sortable: boolean,
  ) => {
    const id = uniqueId(attribute.slice(0, 63), usedColIds);
    usedColIds.add(id);
    let ruleId: string | null = null;
    let ruleToCreate = false;
    if (sortable && kind !== "path") {
      const override = draft.ruleOverrides[key];
      if (override) ruleId = override;
      else {
        ruleId = findRuleFor(schema, tree, draft.sourceFqid, attribute);
        if (!ruleId && draft.autoSorting) {
          ruleId = uniqueId(
            `sort${attribute.charAt(0).toUpperCase()}${attribute.slice(1)}`.slice(
              0,
              30,
            ),
            usedRuleIds,
          );
          usedRuleIds.add(ruleId);
          ruleToCreate = true;
          const by = entityFqids
            .filter((fqid) => {
              if (kind === "system") return true;
              return entityAttributes(schema, modelIndex, fqid).some(
                (a) => a.id === attribute,
              );
            })
            .map((fqid) => ({
              entity: writeRef(schema, fqid),
              by: [{ attribute, direction: "asc" as const }],
            }));
          if (by.length)
            rules.push({ id: ruleId, name: `По полю «${label}»`, by });
          else {
            ruleId = null;
            ruleToCreate = false;
          }
        }
      }
    }
    columns.push({
      key,
      id,
      attribute,
      label,
      dataType,
      kind,
      expanded: false,
      ruleId,
      ruleToCreate,
    });
  };

  if (draft.includePath) {
    pushColumn("__path", "id", "Путь в дереве", "String", "path", false);
  }
  for (const attrId of draft.selected) {
    const o = byId.get(attrId);
    if (!o || !o.columnable) continue;
    pushColumn(
      attrId,
      o.id,
      o.name || o.id,
      o.dataType,
      o.kind === "system" ? "system" : "attribute",
      o.sortable,
    );
  }
  for (const sysId of draft.systemColumns) {
    if (draft.selected.includes(sysId)) continue;
    const def = SYSTEM_COLUMN_DEFS.find((s) => s.id === sysId);
    if (!def) continue;
    pushColumn(`sys:${sysId}`, def.id, def.name, def.dataType, "system", true);
  }

  if (!columns.length) {
    issues.push({ severity: "error", message: "Нужна хотя бы одна колонка" });
  }

  // --- expanded: ровно одна ---
  const expandable = columns.filter((c) => c.kind !== "path");
  const expandedCol =
    expandable.find((c) => c.key === draft.expandedAttr) ?? expandable[0];
  if (expandedCol) expandedCol.expanded = true;
  else
    issues.push({
      severity: "error",
      message: "Нужна ровно одна раскрывающая колонка (не «Путь в дереве»)",
    });

  // --- sortingBy ---
  const bindings = columns
    .filter((c) => c.ruleId && c.kind !== "path")
    .map((c) => ({ column: c.id, sorting: c.ruleId! }));
  const defaultCol =
    columns.find((c) => c.id === draft.defaultColumn && c.ruleId) ??
    columns.find((c) => c.ruleId && c.kind !== "path");
  const defaultSorting = defaultCol
    ? { column: defaultCol.id, direction: draft.defaultDirection }
    : null;
  if (!bindings.length && !draft.autoSorting) {
    issues.push({
      severity: "warning",
      message:
        "Ни одна колонка не привязана к правилу сортировки — включите автосоздание правил",
    });
  }

  // --- table ---
  const table: Record<string, unknown> = {
    columns: columns.map((c) => {
      const col: Record<string, unknown> = {
        id: c.id,
        attribute: c.attribute,
        label: c.label,
      };
      if (c.kind === "path") col.control = { type: "tree_path", tree: tree.id };
      if (c.expanded) col.expanded = true;
      return col;
    }),
  };
  if (bindings.length) {
    table.sortingBy = {
      columns: bindings,
      ...(defaultSorting ? { default: defaultSorting } : {}),
    };
  }
  if (draft.selection) table.selection = true;
  if (draft.pagingSizes.length) {
    const sizes = [...new Set(draft.pagingSizes)].sort((a, b) => a - b);
    const def = sizes.includes(draft.pagingDefault)
      ? draft.pagingDefault
      : sizes[0];
    table.paging = { sizes, defaultSize: def };
    if (!sizes.includes(draft.pagingDefault)) {
      issues.push({
        severity: "warning",
        message: "Размер страницы по умолчанию заменён на первый из списка",
      });
    }
  }
  if (draft.refreshMode !== "manual") {
    table.refresh = {
      mode: draft.refreshMode,
      defaults: {
        enabled: draft.refreshEnabled,
        interval: Math.max(1, Math.round(draft.refreshInterval)),
        unit: draft.refreshUnit,
      },
    };
  }
  if (draft.generateFilters && entityFqids.length) {
    table.filter = entityFqids.map((fqid) => ({
      entity: writeRef(schema, fqid),
      attributes: { type: "all" },
      linkages: { type: "all" },
    }));
  }

  // --- list для каталога ---
  let listView: Record<string, unknown> | null = null;
  let listRef = "";
  if (draft.variant === "splitted") {
    if (draft.listMode === "existing") {
      listRef = draft.listExistingId;
      if (!listRef)
        issues.push({
          severity: "error",
          message: "Выберите списочное представление для каталога",
        });
      else if (
        !schema.views.some((v) => v.id === listRef && v.type === "list")
      ) {
        issues.push({
          severity: "error",
          message: "Списочное представление не найдено",
        });
      }
    } else {
      const lErr = validateViewId(draft.listNewId);
      if (lErr)
        issues.push({
          severity: "error",
          message: `ID списка каталога: ${lErr}`,
        });
      if (
        schema.views.some((v) => v.id === draft.listNewId) ||
        draft.listNewId === draft.viewId
      ) {
        issues.push({
          severity: "error",
          message: "ID списка каталога уже занят",
        });
      }
      const leafAttrs = attributeOptions(schema, modelIndex, leafFqid)
        .filter((o) => o.columnable && o.kind !== "system")
        .slice(0, 6);
      const listColIds = new Set<string>();
      const listColumns = leafAttrs.map((a) => {
        const cid = uniqueId(a.id.slice(0, 63), listColIds);
        listColIds.add(cid);
        return { id: cid, attribute: a.id, label: a.name || a.id };
      });
      if (!listColumns.length)
        listColumns.push({
          id: "label",
          attribute: "label",
          label: "Название",
        });
      const updatedAtId = uniqueId("updatedAt", listColIds);
      listColumns.push({
        id: updatedAtId,
        attribute: "updatedAt",
        label: "Дата изменения",
      });
      listRef = draft.listNewId;
      listView = {
        id: draft.listNewId,
        type: "list",
        ...(draft.listNewLabel ? { label: draft.listNewLabel } : {}),
        source: { type: "operational", entity: writeRef(schema, leafFqid) },
        table: {
          columns: listColumns,
          selection: true,
          paging: { sizes: [20, 50, 100], defaultSize: 20 },
        },
      };
    }
    if (!draft.catalogTitle.trim()) {
      issues.push({
        severity: "warning",
        message:
          "Не задан заголовок каталога — будет использован ID представления",
      });
    }
  }

  // --- итоговое представление ---
  const view: Record<string, unknown> = {
    id: draft.viewId,
    type: "tree",
    tree: tree.id,
    variant: draft.variant,
    ...(draft.label.trim() ? { label: draft.label.trim() } : {}),
    nodeChunkSize: clampInt(draft.nodeChunkSize, 1, 100),
  };
  if (draft.ordering !== "off" && tree.type === "orderable")
    view.ordering = draft.ordering;
  if (!draft.reloadOnExpand) view.reloadOnExpand = false;
  if (draft.reloadStrategy !== "smart")
    view.reloadStrategy = draft.reloadStrategy;

  if (draft.variant === "merged") {
    view.table = table;
  } else {
    view.list = listRef;
    if (draft.catalogTitle.trim())
      view.catalogTitle = draft.catalogTitle.trim();
    if (draft.rootText.trim()) view.rootText = draft.rootText.trim();
    if (draft.showLeaf && tree.type !== "multiparent") view.showLeaf = true;
    if (draft.showLeaf && tree.type === "multiparent") {
      issues.push({
        severity: "error",
        message: "showLeaf не поддерживается для multiparent",
      });
    }
    const nav = Object.entries(draft.entityViews).filter(([, v]) => !!v);
    if (nav.length) {
      view.views = nav.map(([fqid, viewId]) => ({
        entity: writeRef(schema, fqid),
        view: viewId,
      }));
    }
    view.table = table;
  }
  if (draft.actionWidgets.length) {
    view.actionPanel = draft.actionWidgets.map((ref) => ({ widget: ref }));
  }

  if (!entityFqids.length)
    issues.push({ severity: "error", message: "В дереве нет сущностей" });
  if (rootFqid && !entityInfo(schema, modelIndex, rootFqid).exists) {
    issues.push({
      severity: "error",
      message: "Корневая сущность дерева не найдена",
    });
  }

  return {
    columns,
    rules,
    bindings,
    defaultSorting,
    view,
    listView,
    issues,
    leafFqid,
    leafCount: leaves.length,
    entityFqids,
  };
}

const clampInt = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, Math.round(Number.isFinite(v) ? v : a)));

// ============ Применение ============
export function applyTreeView(
  doc: YamlDocument,
  treeId: string,
  plan: TreeViewPlan,
  leafKit?: { schema: DomainSchema; modelIndex: ModelIndexLike; leafFqid: string },
): { viewId: string; listId: string | null; rulesAdded: number; leafKitActions: number } {
  const trees = doc.get(["trees"]);
  const ti = Array.isArray(trees)
    ? trees.findIndex((t: any) => t?.id === treeId)
    : -1;
  let rulesAdded = 0;
  if (ti >= 0 && plan.rules.length) {
    const existing = doc.get(["trees", ti, "sorting"]);
    if (!Array.isArray(existing)) doc.set(["trees", ti, "sorting"], []);
    for (const r of plan.rules) {
      doc.appendToArray(["trees", ti, "sorting"], {
        id: r.id,
        name: r.name,
        by: r.by,
      });
      rulesAdded++;
    }
  }
  let listId: string | null = null;
  if (plan.listView) {
    doc.appendToArray(["views"], plan.listView);
    listId = String(plan.listView.id);
  }
  doc.appendToArray(["views"], plan.view);

  // Паритет с комплектом UI сущности: формы/карточки/связи-вкладки для листового узла.
  let leafKitActions = 0;
  if (leafKit?.leafFqid) {
    const entity = entityInfo(leafKit.schema, leafKit.modelIndex, leafKit.leafFqid).id || shortRef(leafKit.leafFqid);
    const kd = defaultUiKitDraft(leafKit.schema, leafKit.modelIndex, entity);
    const kp = planUiKit(leafKit.schema, leafKit.modelIndex, doc, kd);
    if (!kp.issues.some((i) => i.severity === "error")) {
      leafKitActions = applyUiKit(doc, kd, kp, leafKit.schema, leafKit.modelIndex).actions;
    }
  }

  return { viewId: String(plan.view.id), listId, rulesAdded, leafKitActions };
}

// ============ YAML превью ============
export function planToYaml(plan: TreeViewPlan): string {
  const lines: string[] = [];
  const esc = (s: string) =>
    /^[A-Za-z0-9_./-]+$/.test(s) ? s : JSON.stringify(s);
  const emit = (value: unknown, indent: number, prefix = ""): void => {
    const pad = "  ".repeat(indent);
    if (Array.isArray(value)) {
      if (!value.length) {
        lines.push(`${pad}${prefix}[]`);
        return;
      }
      if (prefix) lines.push(`${pad}${prefix}`);
      for (const item of value) {
        if (item && typeof item === "object") {
          const entries = Object.entries(item as Record<string, unknown>);
          entries.forEach(([k, v], i) => {
            const head = i === 0 ? `${pad}- ` : `${pad}  `;
            if (v && typeof v === "object") emit(v, indent + 1, `${k}:`);
            else lines.push(`${head}${k}: ${scalar(v)}`);
          });
        } else lines.push(`${pad}- ${scalar(item)}`);
      }
      return;
    }
    if (value && typeof value === "object") {
      if (prefix) lines.push(`${pad}${prefix}`);
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v && typeof v === "object") emit(v, indent + 1, `${k}:`);
        else lines.push(`${pad}${k}: ${scalar(v)}`);
      }
      return;
    }
    lines.push(`${pad}${prefix}${scalar(value)}`);
  };
  const scalar = (v: unknown): string =>
    typeof v === "string"
      ? esc(v)
      : typeof v === "boolean" || typeof v === "number"
        ? String(v)
        : "null";

  if (plan.rules.length) {
    lines.push("# новые правила сортировки в trees[].sorting");
    emit(plan.rules, 0);
    lines.push("");
  }
  if (plan.listView) {
    lines.push("# списочное представление каталога");
    emit(plan.listView, 0);
    lines.push("");
  }
  lines.push("# древовидное представление");
  emit(plan.view, 0);
  return lines.join("\n");
}

// ============ Пример значения для превью ============
export function sampleValue(
  schema: DomainSchema,
  dataType: string,
  attrId: string,
  rowLabel: string,
): string {
  const custom = schema.dataTypes.find(
    (d) => d.id.toLowerCase() === dataType.toLowerCase(),
  );
  if (custom?.kind === "Enum") {
    const v =
      (custom.values ?? []).find((x) => !x.hidden) ?? custom.values?.[0];
    return v?.name || v?.id || "—";
  }
  if (custom?.kind === "Workflow") {
    const s =
      (custom.statuses ?? []).find((x) => x.id === custom.initial) ??
      custom.statuses?.[0];
    return s?.name || s?.id || "—";
  }
  switch (dataType) {
    case "String":
    case "Text":
    case "Identifier":
      return attrId === "id" ? "a1f0c404-5cb3-11e7" : rowLabel;
    case "Integer":
      return "128";
    case "Decimal":
    case "Float":
    case "Calculation":
      return "12.5";
    case "Bool":
      return "Да";
    case "Timestamp":
      return "21.11.2026 14:32";
    case "Date":
      return "21.11.2026";
    case "Time":
      return "14:32";
    case "TimestampRange":
      return "01.11 — 21.11.2026";
    case "IpAddress":
      return "192.0.2.14";
    case "CIDR":
      return "192.0.2.0/24";
    case "MAC":
      return "00:53:00:B8:DF:B8";
    case "Uuid":
      return "a1f0c404-5cb3-11e7";
    case "URL":
      return "example.com";
    case "Reference":
      return "Связанный объект";
    case "Attachment":
      return "report.pdf";
    case "Counter":
      return "2д 14ч";
    case "Array":
      return "3 элемента";
    default:
      return rowLabel;
  }
}

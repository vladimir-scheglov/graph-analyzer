import { create } from "zustand";
import type {
  RFNode,
  RFEdge,
  RuleDefinition,
  LearningPath,
} from "../lib/types";
import type { LayoutType } from "../lib/layout";
import type {
  GeneratedBlock,
  ManifestBlockStatus,
} from "../../core/analyzer/schema-generator/types";
import type { GraphData } from "../../shared/types";
import { getInitialEdges, getInitialNodes } from "./initial";
import { computeFreshness } from "../lib/model/dependency-freshness";
import { ModelIndex } from "../../shared/model-types";

// ============ Типы состояния ============

export type PanelTab = "details" | "file" | "edge" | "entities";
export type HeatmapKey = "none" | "health" | "degree" | "entities" | "fqid";

/** Режим линий связей на карте доменов (меню «Вид»). */
export type EdgeLineMode = "smoothstep" | "bezier" | "straight";
export type ThemeName = "dark" | "light";
export type ViewMode = "list" | "graph";
export type ListGrouping = "flat" | "namespace" | "folder";
export type ListSort = "default" | "name" | "version" | "updated" | "entities";

export interface Filters {
  domain: boolean;
  broken: boolean;
  missing: boolean;
  linkage: boolean;
  fqid: boolean;
}

export interface PathMode {
  kind?: "from" | "to";
  anchorId?: string | null;
  anchorDomainId?: string;
}

export interface CycleHighlight {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
  sccCount: number;
}

export interface PathResult {
  nodes: string[];
  edges: string[];
}

export interface DiffMode {
  addedNodes: Set<string>;
  removedNodes: Set<string>;
  addedEdges: Set<string>;
  removedEdges: Set<string>;
  snapshot: any;
}

export interface NavStack {
  items: string[];
  index: number;
}

export interface ContextMenuState {
  x: number;
  y: number;
  nodeId: string;
}

export interface TooltipState {
  html: string;
  x: number;
  y: number;
  anchorX?: number;
  anchorY?: number;
}

export interface PendingFile {
  content: string;
  fqid: string | null;
  ts: number;
}

export interface TourState {
  stages: LearningPathStage[];
  index: number;
  playing: boolean;
  startedAt: number;
}

interface LearningPathStage {
  index: number;
  domains: any[];
}

export interface SnackbarState {
  message: string;
  ts: number;
}

export interface RecentEntity {
  /** FQID сущности: "domain.tld/entityid" (lowercase). */
  fqid: string;
  /** Timestamp последнего открытия. */
  openedAt: number;
}

export interface ClusterBox {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  count: number;
}

export interface WorkflowGraphTarget {
  domainId: string;
  dataTypeId: string;
}

// ============ Основной тип состояния ============

export interface GraphState {
  // Данные
  nodes: RFNode[];
  edges: RFEdge[];
  setNodes: (updater: RFNode[] | ((prev: RFNode[]) => RFNode[])) => void;
  setEdges: (updater: RFEdge[] | ((prev: RFEdge[]) => RFEdge[])) => void;
  entityCatalogOpen: boolean;
  setEntityCatalogOpen: (v: boolean) => void;

  // Тема
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;

  // Фильтры
  filters: Filters;
  setFilters: (updater: Filters | ((f: Filters) => Filters)) => void;
  namespaceFilter: string;
  setNamespaceFilter: (s: string) => void;
  isolatedOnly: boolean;
  setIsolatedOnly: (v: boolean | ((p: boolean) => boolean)) => void;
  onlyInvalid: boolean;
  setOnlyInvalid: (v: boolean) => void;
  bookmarksOnly: boolean;
  setBookmarksOnly: (v: boolean) => void;
  tagFilters: Set<string>;
  toggleTagFilter: (tag: string) => void;
  setTagFilters: (s: Set<string>) => void;
  hiddenNodeIds: Set<string>;
  hideNode: (id: string) => void;
  resetHiddenNodes: () => void;

  // Вид
  layoutType: LayoutType;
  setLayoutType: (t: LayoutType) => void;
  compact: boolean;
  setCompact: (v: boolean | ((p: boolean) => boolean)) => void;
  showGroups: boolean;
  setShowGroups: (v: boolean) => void;
  bidirectional: boolean;
  setBidirectional: (v: boolean) => void;
  showEdgeLabels: boolean;
  setShowEdgeLabels: (v: boolean) => void;
  edgeLineMode: EdgeLineMode;
  setEdgeLineMode: (m: EdgeLineMode) => void;
  clusterDepth: number;
  setClusterDepth: (n: number) => void;
  heatmap: HeatmapKey;
  setHeatmap: (h: HeatmapKey) => void;

  // Выделение и режимы
  selectedNodeId: string | null;
  setSelectedNodeId: (id: string | null) => void;
  selectedEdgeId: string | null;
  setSelectedEdgeId: (id: string | null) => void;
  focusNode: string | null;
  setFocusNode: (id: string | null) => void;
  /** Узел для центрирования при монтировании графа (переход из списка). */
  pendingCenterNodeId: string | null;
  setPendingCenterNodeId: (id: string | null) => void;
  focusDepth: number;
  setFocusDepth: (n: number) => void;
  cycleHighlight: {
    cycles: Array<{ nodeIds: Set<string>; edgeIds: Set<string> }>;
    activeIndex: number;
  } | null;

  setCycleHighlight: (
    h: {
      cycles: Array<{ nodeIds: Set<string>; edgeIds: Set<string> }>;
      activeIndex: number;
    } | null,
  ) => void;

  setActiveCycleIndex: (idx: number) => void;
  pathResult: PathResult | null;
  setPathResult: (v: PathResult | null) => void;
  pathSel: string[];
  setPathSel: (v: string[]) => void;
  pathMode: PathMode | null;
  setPathMode: (v: PathMode | null) => void;
  diffMode: DiffMode | null;
  setDiffMode: (v: DiffMode | null) => void;
  nsMode: boolean;
  setNsMode: (v: boolean | ((p: boolean) => boolean)) => void;
  topoLevelMap: Map<string, number> | null;
  setTopoLevelMap: (m: Map<string, number> | null) => void;

  // UI панели
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  sidebarCompact: boolean;
  setSidebarCompact: (v: boolean) => void;
  collapsedSections: Set<string>;
  toggleCollapsedSection: (id: string, isCollapsed: boolean) => void;
  panelOpen: boolean;
  setPanelOpen: (v: boolean) => void;
  panelTab: PanelTab;
  setPanelTab: (t: PanelTab) => void;
  panelNodeId: string | null;
  setPanelNodeId: (id: string | null) => void;
  sidePanelEnabled: boolean;
  setSidePanelEnabled: (v: boolean | ((p: boolean) => boolean)) => void;
  editorFilePath: string;
  setEditorFilePath: (s: string) => void;
  pendingFile: PendingFile | null;
  setPendingFile: (f: PendingFile | null) => void;

  // Тултипы
  tooltipsEnabled: boolean;
  setTooltipsEnabled: (v: boolean | ((p: boolean) => boolean)) => void;
  tooltip: TooltipState | null;
  setTooltip: (
    t:
      | TooltipState
      | null
      | ((prev: TooltipState | null) => TooltipState | null),
  ) => void;

  // Поиск
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
  searchQuery: string;
  setSearchQuery: (s: string) => void;
  searchIndex: number;
  setSearchIndex: (n: number) => void;

  // Модалки
  helpOpen: boolean;
  setHelpOpen: (v: boolean) => void;
  hotkeysOpen: boolean;
  setHotkeysOpen: (v: boolean) => void;
  rulesOpen: boolean;
  setRulesOpen: (v: boolean) => void;
  validationOpen: boolean;
  setValidationOpen: (v: boolean) => void;
  topoOpen: boolean;
  setTopoOpen: (v: boolean) => void;
  learningPathOpen: boolean;
  setLearningPathOpen: (v: boolean) => void;
  entityHierarchyOpen: boolean;
  setEntityHierarchyOpen: (v: boolean) => void;
  entityHierarchyInitialKey: string | null;
  setEntityHierarchyInitialKey: (k: string | null) => void;

  // Навигация
  navStack: NavStack;
  pushNav: (domainId: string) => void;
  navBack: () => void;
  navForward: () => void;

  // Закладки
  bookmarks: Set<string>;
  toggleBookmark: (nodeId: string) => void;

  // Недавно открытые сущности (LRU, max 20)
  recentEntities: RecentEntity[];
  pushRecentEntity: (fqid: string) => void;
  clearRecentEntities: () => void;

  // Недавно открытые домены (LRU, max 12) — секция «Домены» в sidebar
  recentDomains: Array<{ domainId: string; openedAt: number }>;
  pushRecentDomain: (domainId: string) => void;

  // Избранные сущности (FQID)
  entityFavorites: Set<string>;
  toggleEntityFavorite: (fqid: string) => void;

  // Правила
  rules: RuleDefinition[];
  setRules: (
    r: RuleDefinition[] | ((p: RuleDefinition[]) => RuleDefinition[]),
  ) => void;
  rulesHighlighted: boolean;
  setRulesHighlighted: (v: boolean) => void;
  showViolationsOnly: boolean;
  setShowViolationsOnly: (v: boolean) => void;

  // Валидация
  validationResults: Map<string, any> | null;
  setValidationResults: (m: Map<string, any> | null) => void;
  validationAvailable: boolean;
  setValidationAvailable: (v: boolean) => void;

  // Tour
  tour: TourState | null;
  setTour: (
    t: TourState | null | ((prev: TourState | null) => TourState | null),
  ) => void;

  // Активность
  activityPeriod: number;
  setActivityPeriod: (n: number) => void;

  // Снимки
  snapshotA: any;
  snapshotB: any;
  setSnapshotA: (s: any) => void;
  setSnapshotB: (s: any) => void;

  // Уведомления
  snackbar: SnackbarState | null;
  showSnackbar: (message: string) => void;

  // Контекстное меню
  contextMenu: ContextMenuState | null;
  setContextMenu: (m: ContextMenuState | null) => void;

  // Кластеры
  clusterBoxes: ClusterBox[];
  setClusterBoxes: (b: ClusterBox[]) => void;
  clusterGroupCount: number;
  setClusterGroupCount: (n: number) => void;

  // Служебное
  rfInstance: any | null;
  setRfInstance: (r: any) => void;
  didInitialFit: boolean;
  setDidInitialFit: (v: boolean) => void;

  // Сброс всего
  resetAll: () => void;

  attributeFinderOpen: boolean;
  setAttributeFinderOpen: (v: boolean) => void;

  linkageFinderOpen: boolean;
  setLinkageFinderOpen: (v: boolean) => void;
  /** Предзаполнение при открытии из других модалок (кросс-навигация). */
  linkageFinderInitial: {
    tab?: "search" | "chains";
    sideFqid?: string | null;
    chainFrom?: string | null;
  } | null;
  setLinkageFinderInitial: (
    v: { tab?: "search" | "chains"; sideFqid?: string | null; chainFrom?: string | null } | null,
  ) => void;

  dataTypeCatalogOpen: boolean;
  setDataTypeCatalogOpen: (v: boolean) => void;
  modelCleanupOpen: boolean;
  setModelCleanupOpen: (v: boolean) => void;
  dataRulesMapOpen: boolean;
  setDataRulesMapOpen: (v: boolean) => void;
  domainMatrixOpen: boolean;
  setDomainMatrixOpen: (v: boolean) => void;
  uiRulesAnalyzerOpen: boolean;
  setUiRulesAnalyzerOpen: (v: boolean) => void;
  rqlMapOpen: boolean;
  setRqlMapOpen: (v: boolean) => void;
  rqlSandboxOpen: boolean;
  setRqlSandboxOpen: (v: boolean) => void;
  /** M15/M16: префилл песочницы из карты RQL / правил данных. */
  rqlSandboxPrefill: {
    source: string;
    domainId?: string;
    entityFqid?: string | null;
    linkageFqid?: string | null;
    context?: "condition" | "constraint" | "expression" | "free";
  } | null;
  setRqlSandboxPrefill: (v: GraphState["rqlSandboxPrefill"]) => void;
  actionCatalogOpen: boolean;
  setActionCatalogOpen: (v: boolean) => void;
  scenarioCatalogOpen: boolean;
  setScenarioCatalogOpen: (v: boolean) => void;
  securityAuditOpen: boolean;
  setSecurityAuditOpen: (v: boolean) => void;
  mixinMapOpen: boolean;
  setMixinMapOpen: (v: boolean) => void;
  hierarchyAnalyzerOpen: boolean;
  setHierarchyAnalyzerOpen: (v: boolean) => void;

  entityCatalogInitialFqid: string | null;
  setEntityCatalogInitialFqid: (fqid: string | null) => void;

  entityMatrixOpen: boolean;
  setEntityMatrixOpen: (v: boolean) => void;

  modelDiffOpen: boolean;
  setModelDiffOpen: (v: boolean) => void;

  modelValidationOpen: boolean;
  setModelValidationOpen: (v: boolean) => void;

  glossaryOpen: boolean;
  setGlossaryOpen: (v: boolean) => void;

  entityGraphOpen: boolean;
  setEntityGraphOpen: (v: boolean) => void;

  entityGraphDomainFilter: string;
  setEntityGraphDomainFilter: (v: string) => void;
  entityGraphRankdir: "LR" | "TB";
  setEntityGraphRankdir: (v: "LR" | "TB") => void;
  entityGraphShowInheritance: boolean;
  setEntityGraphShowInheritance: (v: boolean) => void;
  entityGraphShowReferences: boolean;
  setEntityGraphShowReferences: (v: boolean) => void;
  entityGraphShowLinkages: boolean;
  setEntityGraphShowLinkages: (v: boolean) => void;
  domainSchemaOpen: boolean;
  setDomainSchemaOpen: (v: boolean) => void;
  domainSchemaDomainId: string | null;
  setDomainSchemaDomainId: (id: string | null) => void;
  domainSchemaPrefillQuery: string | null;
  setDomainSchemaPrefillQuery: (q: string | null) => void;
  domainSchemaPrefillOnlyProblematic: boolean;
  setDomainSchemaPrefillOnlyProblematic: (v: boolean) => void;
  lintOpen: boolean;
  setLintOpen: (v: boolean) => void;
  attributeMatrixOpen: boolean;
  setAttributeMatrixOpen: (v: boolean) => void;
  martinOpen: boolean;
  setMartinOpen: (v: boolean) => void;
  domainCompareOpen: boolean;
  setDomainCompareOpen: (v: boolean) => void;
  domainComparePrefillA: string | null;
  setDomainComparePrefillA: (id: string | null) => void;
  piiOpen: boolean;
  setPiiOpen: (v: boolean) => void;
  yamlViewerOpen: boolean;
  setYamlViewerOpen: (v: boolean) => void;
  yamlViewerFilePath: string | null;
  setYamlViewerFilePath: (v: string | null) => void;
  yamlViewerFqid: string | null;
  setYamlViewerFqid: (v: string | null) => void;
  yamlViewerDomainId: string | null;
  setYamlViewerDomainId: (v: string | null) => void;
  /**
   * «Намерение» — какой issue подсветить после открытия редактора.
   * Устанавливается из LintModal (или другого места) ПЕРЕД openFileInEditor,
   * сбрасывается в YamlViewerModal после jumpTo (или сразу, если строка не найдена).
   */
  yamlViewerPendingIssue: any | null;
  setYamlViewerPendingIssue: (v: any | null) => void;
  /** true — в открытом YAML-редакторе есть несохранённые изменения. */
  yamlViewerDirty: boolean;
  setYamlViewerDirty: (v: boolean) => void;
  /** Живой индекс открытого в редакторе домена (текущий YAML, не кэш /api/model). */
  yamlViewerLiveIndex: ModelIndex | null;
  setYamlViewerLiveIndex: (v: ModelIndex | null) => void;
  modelVersion: number;
  bumpModelVersion: () => void;

  viewMode: ViewMode;
  setViewMode: (m: ViewMode) => void;

  listSearchQuery: string;
  setListSearchQuery: (q: string) => void;

  listGrouping: ListGrouping;
  setListGrouping: (g: ListGrouping) => void;

  listSort: ListSort;
  setListSort: (s: ListSort) => void;

  yamlViewerPendingGeneration: {
    blocks: GeneratedBlock[];
    yamlByBlock: Record<string, string>;
    manifestStatus?: Record<string, ManifestBlockStatus>;
    replaceModified?: boolean;
    restoreOrphanedIds?: string[];
    forceReplaceIds?: string[];
  } | null;
  setYamlViewerPendingGeneration: (
    v: GraphState["yamlViewerPendingGeneration"],
  ) => void;

  generateSchemaOpen: boolean;
  setGenerateSchemaOpen: (v: boolean) => void;
  generateSchemaDomainId: string | null;
  setGenerateSchemaDomainId: (v: string | null) => void;
  generateSchemaEntityId: string | null;
  setGenerateSchemaEntityId: (v: string | null) => void;
  /** Снапшот YAML редактора на момент открытия модалки генерации (для /api/generate). */
  generateSchemaSourceYaml: string | null;
  setGenerateSchemaSourceYaml: (v: string | null) => void;

  yamlViewerPendingManifest: {
    domainId: string;
    profile: string;
    entities: Array<{
      entityId: string;
      blocks: Array<{
        blockId: string;
        hash: string;
        title: string;
        parentViewId?: string;
      }>;
      orphanedIds?: string[];
    }>;
  } | null;
  setYamlViewerPendingManifest: (
    v: GraphState["yamlViewerPendingManifest"],
  ) => void;
  generateBatchOpen: boolean;
  setGenerateBatchOpen: (v: boolean) => void;
  generateBatchDomainId: string | null;
  setGenerateBatchDomainId: (v: string | null) => void;
  sidecarOpen: boolean;
  setSidecarOpen: (v: boolean) => void;
  sidecarDomainId: string | null;
  setSidecarDomainId: (v: string | null) => void;
  yamlViewerPendingBlock: { blockId: string; parentViewId?: string } | null;
  setYamlViewerPendingBlock: (v: GraphState["yamlViewerPendingBlock"]) => void;
  yamlViewerLocked: boolean;
  setYamlViewerLocked: (v: boolean) => void;
  yamlQuickNavEnabled: boolean;
  setYamlQuickNavEnabled: (v: boolean) => void;
  yamlViewerContentSource: "draft" | "published" | "local" | null;
  setYamlViewerContentSource: (
    v: "draft" | "published" | "local" | null,
  ) => void;
  yamlHighlightUnused: boolean;
  setYamlHighlightUnused: (v: boolean) => void;
  workflowGraphTarget: WorkflowGraphTarget | null;
  setWorkflowGraphTarget: (t: WorkflowGraphTarget | null) => void;
  cheatsheetOpen: boolean;
  setCheatsheetOpen: (v: boolean) => void;
  cheatsheetInitialSection: string | null;
  setCheatsheetInitialSection: (id: string | null) => void;
  generateSchemaPrefillProfile: string | null;
  setGenerateSchemaPrefillProfile: (p: string | null) => void;

  editorTabs: string[];
  addEditorTab: (path: string) => void;
  removeEditorTab: (path: string) => void;
  clearEditorTabs: () => void;

  editorBookmarks: Record<string, number[]>;
  setEditorBookmarks: (filePath: string, lines: number[]) => void;

  publishPreviewOpen: boolean;
  setPublishPreviewOpen: (v: boolean) => void;
  publishPreviewData: any | null;
  setPublishPreviewData: (v: any | null) => void;
  publishPreviewConfirmAction: (() => void) | null;
  setPublishPreviewConfirmAction: (fn: (() => void) | null) => void;
  healthDashboardOpen: boolean;
  setHealthDashboardOpen: (v: boolean) => void;
  /** Предустановка: только этот домен (lowercase). null = все. */
  piiInitialDomain: string | null;
  setPiiInitialDomain: (v: string | null) => void;
  lintInitialDomain: string | null;
  setLintInitialDomain: (v: string | null) => void;
  /** Предустановка: только эта severity. null = все. */
  piiInitialSeverity: "critical" | "high" | "medium" | "low" | null;
  setPiiInitialSeverity: (
    v: "critical" | "high" | "medium" | "low" | null,
  ) => void;
  deletionSimulationOpen: boolean;
  setDeletionSimulationOpen: (v: boolean) => void;
  deletionSimulationFqid: string | null;
  setDeletionSimulationFqid: (fqid: string | null) => void;
  createDomainOpen: boolean;
  deleteDomainTarget: { domainId: string } | null;
  setCreateDomainOpen: (v: boolean) => void;
  setDeleteDomainTarget: (v: { domainId: string } | null) => void;
  refreshGraphFromServer: (
    index: ModelIndex | null,
    preservePositions?: boolean,
  ) => Promise<void>;
  yamlViewerPendingGoto:
    | { kind: "fqid"; fqid: string; expectedPath?: string }
    | { kind: "line"; line: number; column?: number }
    | null;
  setYamlViewerPendingGoto: (v: GraphState["yamlViewerPendingGoto"]) => void;
  /** M4: модалка анализа, из которой прыгнули в YAML — чип «Назад к …». */
  yamlViewerReturnTo: { label: string; open: string } | null;
  setYamlViewerReturnTo: (v: GraphState["yamlViewerReturnTo"]) => void;
  /** M7: отложенный переход в конструктор (когда редактор ещё не смонтирован). */
  yamlViewerPendingConstructor: { tab: string; key: string | null } | null;
  setYamlViewerPendingConstructor: (v: GraphState["yamlViewerPendingConstructor"]) => void;
  domainSchemaPrefillExpandItem: string | null;
  setDomainSchemaPrefillExpandItem: (v: string | null) => void;

  // В интерфейс состояния:
  viewGraphOpen: boolean;
  setViewGraphOpen: (v: boolean) => void;

  yamlFulltextSearchOpen: boolean;
  setYamlFulltextSearchOpen: (v: boolean) => void;

  generatedPreviewOpen: boolean;
  setGeneratedPreviewOpen: (v: boolean) => void;
  generatedPreviewData: {
    blocks: any[];
    entityId: string | null;
    domainId: string | null;
  } | null;
  setGeneratedPreviewData: (d: any) => void;

  changelogOpen: boolean;
  setChangelogOpen: (v: boolean) => void;

  onboardingWizardOpen: boolean;
  setOnboardingWizardOpen: (v: boolean) => void;
  onboardingWizardDomainId: string | null;
  setOnboardingWizardDomainId: (id: string | null) => void;
  viewGraphPrefillDomain: string | null;
  setViewGraphPrefillDomain: (v: string | null) => void;

  // Найти блок про sidebarCollapsed / sidebarCompact и добавить рядом:

  sidebarWidth: number;
  setSidebarWidth: (w: number) => void;

  hiddenSidebarSections: Set<string>;
  toggleHiddenSidebarSection: (id: string) => void;

  /** Порядок секций sidebar (пресеты «Аналитик»/«Навигатор»/«Минимум»). */
  sidebarSectionOrder: string[];
  setSidebarSectionOrder: (ids: string[]) => void;

  /** Фокус-режим: только поиск + проблемы + избранное. */
  sidebarFocusMode: boolean;
  setSidebarFocusMode: (v: boolean) => void;

  /** Сразу установить набор свёрнутых секций (для «Свернуть всё»). */
  setCollapsedSections: (ids: Set<string>) => void;

  freshnessMap: Map<string, number>;
  setFreshnessMap: (w: Map<string, number>) => void;

  editorScrollPositions: Record<string, { lineNumber: number; column: number }>;
  setEditorScrollPosition: (
    filePath: string,
    pos: { lineNumber: number; column: number },
  ) => void;
  yamlEditorThemeId: string | null;
  setYamlEditorThemeId: (id: string | null) => void;
  whatsNewOpen: boolean;
  setWhatsNewOpen: (v: boolean) => void;
}

// ============ Хелперы для чтения localStorage ============

function readBool(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "true";
  } catch {
    return fallback;
  }
}

function readString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function readNumber(key: string, fallback: number): number {
  try {
    const v = localStorage.getItem(key);
    return v ? parseInt(v, 10) : fallback;
  } catch {
    return fallback;
  }
}

function readSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function readRecentEntities(): RecentEntity[] {
  try {
    const raw = localStorage.getItem("dg-recent-entities");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x: any) =>
        x && typeof x.fqid === "string" && typeof x.openedAt === "number",
    );
  } catch {
    return [];
  }
}

/** Канонический порядок секций sidebar (id совпадают с Section id). */
export const DEFAULT_SIDEBAR_ORDER = [
  "domains",
  "project-health",
  "my-todos",
  "problems",
  "activity",
  "ratings",
  "clouds",
  "favorites",
  "news",
  "legend",
];

// ============ Updater helper ============

function applyUpdater<T>(prev: T, updater: T | ((p: T) => T)): T {
  return typeof updater === "function"
    ? (updater as (p: T) => T)(prev)
    : updater;
}

// ============ Store ============

export const useGraphStore = create<GraphState>((set, get) => ({
  // Данные
  nodes: [],
  edges: [],
  setNodes: (updater) =>
    set((s) => ({ nodes: applyUpdater(s.nodes, updater) })),
  setEdges: (updater) =>
    set((s) => ({ edges: applyUpdater(s.edges, updater) })),

  // Тема
  theme: readString("dg-theme", "dark") as ThemeName,
  setTheme: (t) => {
    try {
      localStorage.setItem("dg-theme", t);
    } catch {}
    document.documentElement.setAttribute("data-theme", t);
    set({ theme: t });
  },

  entityCatalogOpen: false,
  setEntityCatalogOpen: (v) => set({ entityCatalogOpen: v }),

  attributeFinderOpen: false,
  setAttributeFinderOpen: (v) => set({ attributeFinderOpen: v }),

  linkageFinderOpen: false,
  setLinkageFinderOpen: (v) => set({ linkageFinderOpen: v }),
  linkageFinderInitial: null,
  setLinkageFinderInitial: (v) => set({ linkageFinderInitial: v }),

  dataTypeCatalogOpen: false,
  setDataTypeCatalogOpen: (v) => set({ dataTypeCatalogOpen: v }),
  modelCleanupOpen: false,
  setModelCleanupOpen: (v) => set({ modelCleanupOpen: v }),
  dataRulesMapOpen: false,
  setDataRulesMapOpen: (v) => set({ dataRulesMapOpen: v }),
  domainMatrixOpen: false,
  setDomainMatrixOpen: (v) => set({ domainMatrixOpen: v }),
  uiRulesAnalyzerOpen: false,
  setUiRulesAnalyzerOpen: (v) => set({ uiRulesAnalyzerOpen: v }),
  rqlMapOpen: false,
  setRqlMapOpen: (v) => set({ rqlMapOpen: v }),
  rqlSandboxOpen: false,
  setRqlSandboxOpen: (v) => set({ rqlSandboxOpen: v }),
  rqlSandboxPrefill: null,
  setRqlSandboxPrefill: (v) => set({ rqlSandboxPrefill: v }),
  actionCatalogOpen: false,
  setActionCatalogOpen: (v) => set({ actionCatalogOpen: v }),
  scenarioCatalogOpen: false,
  setScenarioCatalogOpen: (v) => set({ scenarioCatalogOpen: v }),
  securityAuditOpen: false,
  setSecurityAuditOpen: (v) => set({ securityAuditOpen: v }),
  mixinMapOpen: false,
  setMixinMapOpen: (v) => set({ mixinMapOpen: v }),
  hierarchyAnalyzerOpen: false,
  setHierarchyAnalyzerOpen: (v) => set({ hierarchyAnalyzerOpen: v }),

  entityCatalogInitialFqid: null,
  setEntityCatalogInitialFqid: (fqid) =>
    set({ entityCatalogInitialFqid: fqid }),

  entityMatrixOpen: false,
  setEntityMatrixOpen: (v) => set({ entityMatrixOpen: v }),

  modelDiffOpen: false,
  setModelDiffOpen: (v) => set({ modelDiffOpen: v }),

  modelValidationOpen: false,
  setModelValidationOpen: (v) => set({ modelValidationOpen: v }),

  glossaryOpen: false,
  setGlossaryOpen: (v) => set({ glossaryOpen: v }),

  entityGraphOpen: false,
  setEntityGraphOpen: (v) => set({ entityGraphOpen: v }),

  entityGraphDomainFilter: "",
  setEntityGraphDomainFilter: (v) => set({ entityGraphDomainFilter: v }),
  entityGraphRankdir: "LR",
  setEntityGraphRankdir: (v) => set({ entityGraphRankdir: v }),
  entityGraphShowInheritance: true,
  setEntityGraphShowInheritance: (v) => set({ entityGraphShowInheritance: v }),
  entityGraphShowReferences: true,
  setEntityGraphShowReferences: (v) => set({ entityGraphShowReferences: v }),
  entityGraphShowLinkages: true,
  setEntityGraphShowLinkages: (v) => set({ entityGraphShowLinkages: v }),
  domainSchemaOpen: false,
  setDomainSchemaOpen: (v) => set({ domainSchemaOpen: v }),
  domainSchemaDomainId: null,
  setDomainSchemaDomainId: (id) => set({ domainSchemaDomainId: id }),
  domainSchemaPrefillQuery: null,
  setDomainSchemaPrefillQuery: (q) => set({ domainSchemaPrefillQuery: q }),
  domainSchemaPrefillOnlyProblematic: false,
  setDomainSchemaPrefillOnlyProblematic: (v) =>
    set({ domainSchemaPrefillOnlyProblematic: v }),
  domainSchemaPrefillExpandItem: null,
  setDomainSchemaPrefillExpandItem: (v) =>
    set({ domainSchemaPrefillExpandItem: v }),
  lintOpen: false,
  setLintOpen: (v) => set({ lintOpen: v }),
  attributeMatrixOpen: false,
  setAttributeMatrixOpen: (v) => set({ attributeMatrixOpen: v }),
  martinOpen: false,
  setMartinOpen: (v) => set({ martinOpen: v }),
  domainCompareOpen: false,
  setDomainCompareOpen: (v) => set({ domainCompareOpen: v }),
  domainComparePrefillA: null,
  setDomainComparePrefillA: (id) => set({ domainComparePrefillA: id }),
  piiOpen: false,
  setPiiOpen: (v) => set({ piiOpen: v }),
  yamlViewerOpen: false,
  setYamlViewerOpen: (v) => set({ yamlViewerOpen: v }),
  yamlViewerFilePath: null,
  setYamlViewerFilePath: (v) => set({ yamlViewerFilePath: v }),
  yamlViewerFqid: null,
  setYamlViewerFqid: (v) => set({ yamlViewerFqid: v }),
  yamlViewerDomainId: null,
  setYamlViewerDomainId: (v) => set({ yamlViewerDomainId: v }),
  yamlViewerPendingIssue: null,
  setYamlViewerPendingIssue: (v) => set({ yamlViewerPendingIssue: v }),
  yamlViewerDirty: false,
  setYamlViewerDirty: (v) => set({ yamlViewerDirty: v }),
  yamlViewerLiveIndex: null,
  setYamlViewerLiveIndex: (v) => set({ yamlViewerLiveIndex: v }),
  modelVersion: 0,
  bumpModelVersion: () => set((s) => ({ modelVersion: s.modelVersion + 1 })),
  viewMode: readString("dg-view-mode", "list") as ViewMode,
  setViewMode: (m) => {
    try {
      localStorage.setItem("dg-view-mode", m);
    } catch {}
    set((s) => ({
      viewMode: m,
      // Если переключились в list и открыт таб edge — переключаем на details
      panelTab: m === "list" && s.panelTab === "edge" ? "details" : s.panelTab,
    }));
  },

  listSearchQuery: "",
  setListSearchQuery: (q) => set({ listSearchQuery: q }),

  listGrouping: readString("dg-list-grouping", "flat") as ListGrouping,
  setListGrouping: (g) => {
    try {
      localStorage.setItem("dg-list-grouping", g);
    } catch {}
    set({ listGrouping: g });
  },

  listSort: readString("dg-list-sort", "default") as ListSort,
  setListSort: (s) => {
    try {
      localStorage.setItem("dg-list-sort", s);
    } catch {}
    set({ listSort: s });
  },

  // Закладки
  bookmarks: readSet("dg-bookmarks"),
  toggleBookmark: (nodeId) =>
    set((s) => {
      const next = new Set(s.bookmarks);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      try {
        localStorage.setItem("dg-bookmarks", JSON.stringify(Array.from(next)));
      } catch {}
      return { bookmarks: next };
    }),

  // Недавние сущности
  recentEntities: readRecentEntities(),
  pushRecentEntity: (fqid) =>
    set((s) => {
      if (!fqid || typeof fqid !== "string") return s;
      const normalized = fqid.toLowerCase();
      const filtered = s.recentEntities.filter((r) => r.fqid !== normalized);
      const next: RecentEntity[] = [
        { fqid: normalized, openedAt: Date.now() },
        ...filtered,
      ].slice(0, 20);
      try {
        localStorage.setItem("dg-recent-entities", JSON.stringify(next));
      } catch {}
      return { recentEntities: next };
    }),
  clearRecentEntities: () => {
    try {
      localStorage.removeItem("dg-recent-entities");
    } catch {}
    set({ recentEntities: [] });
  },

  // Недавние домены
  recentDomains: readJSON<Array<{ domainId: string; openedAt: number }>>(
    "dg-recent-domains",
    [],
  ).filter((x) => x && typeof x.domainId === "string"),
  pushRecentDomain: (domainId) =>
    set((s) => {
      if (!domainId || typeof domainId !== "string") return s;
      const normalized = domainId.toLowerCase();
      const filtered = s.recentDomains.filter(
        (r) => r.domainId.toLowerCase() !== normalized,
      );
      const next = [
        { domainId: normalized, openedAt: Date.now() },
        ...filtered,
      ].slice(0, 12);
      try {
        localStorage.setItem("dg-recent-domains", JSON.stringify(next));
      } catch {}
      return { recentDomains: next };
    }),

  // Избранные сущности
  entityFavorites: readSet("dg-entity-favorites"),
  toggleEntityFavorite: (fqid) =>
    set((s) => {
      if (!fqid) return s;
      const normalized = fqid.toLowerCase();
      const next = new Set(s.entityFavorites);
      if (next.has(normalized)) next.delete(normalized);
      else next.add(normalized);
      try {
        localStorage.setItem(
          "dg-entity-favorites",
          JSON.stringify(Array.from(next)),
        );
      } catch {}
      return { entityFavorites: next };
    }),

  // Фильтры
  filters: {
    domain: true,
    broken: true,
    missing: true,
    linkage: true,
    fqid: true,
  },
  setFilters: (updater) =>
    set((s) => ({ filters: applyUpdater(s.filters, updater) })),
  namespaceFilter: "",
  setNamespaceFilter: (s) => set({ namespaceFilter: s }),
  isolatedOnly: false,
  setIsolatedOnly: (v) =>
    set((s) => ({ isolatedOnly: applyUpdater(s.isolatedOnly, v) })),
  onlyInvalid: false,
  setOnlyInvalid: (v) => set({ onlyInvalid: v }),
  bookmarksOnly: false,
  setBookmarksOnly: (v) => set({ bookmarksOnly: v }),
  tagFilters: new Set<string>(),
  toggleTagFilter: (tag) =>
    set((s) => {
      const next = new Set(s.tagFilters);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return { tagFilters: next };
    }),
  setTagFilters: (s) => set({ tagFilters: s }),
  hiddenNodeIds: new Set<string>(),
  hideNode: (id) =>
    set((s) => {
      const next = new Set(s.hiddenNodeIds);
      next.add(id);
      return { hiddenNodeIds: next };
    }),
  resetHiddenNodes: () => set({ hiddenNodeIds: new Set() }),

  // Вид
  layoutType: "LR",
  setLayoutType: (t) =>
    set((s) => ({
      layoutType: t,
      // «По семействам» / «По каталогам» без рамок визуально не отличимы
      // от «LR» — пользователь ждёт кластеры и не видит их.
      // Авто-включаем рамки при выборе этих layout'ов.
      showGroups: t === "cluster" || t === "folder" ? true : s.showGroups,
    })),
  compact: false,
  setCompact: (v) => set((s) => ({ compact: applyUpdater(s.compact, v) })),
  showGroups: false,
  setShowGroups: (v) => set({ showGroups: v }),
  bidirectional: true,
  setBidirectional: (v) => set({ bidirectional: v }),
  showEdgeLabels: false,
  setShowEdgeLabels: (v) => set({ showEdgeLabels: v }),
  edgeLineMode: ((): EdgeLineMode => {
    const v = readString("dg-edge-line-mode", "smoothstep");
    return v === "bezier" || v === "straight" ? v : "smoothstep";
  })(),
  setEdgeLineMode: (m) => {
    try {
      localStorage.setItem("dg-edge-line-mode", m);
    } catch {
      /* ignore */
    }
    set({ edgeLineMode: m });
  },
  clusterDepth: 2,
  setClusterDepth: (n) => set({ clusterDepth: n }),
  heatmap: "none",
  setHeatmap: (h) => set({ heatmap: h }),

  // Выделение и режимы
  selectedNodeId: null,
  setSelectedNodeId: (id) => set({ selectedNodeId: id }),
  selectedEdgeId: null,
  setSelectedEdgeId: (id) => set({ selectedEdgeId: id }),
  focusNode: null,
  setFocusNode: (id) => set({ focusNode: id }),
  pendingCenterNodeId: null,
  setPendingCenterNodeId: (id) => set({ pendingCenterNodeId: id }),
  focusDepth: 2,
  setFocusDepth: (n) => set({ focusDepth: n }),
  cycleHighlight: null,
  setCycleHighlight: (v) => set({ cycleHighlight: v }),
  setActiveCycleIndex: (idx) =>
    set((s) => {
      if (!s.cycleHighlight) return s;
      const total = s.cycleHighlight.cycles.length;
      if (total === 0) return s;
      const next = ((idx % total) + total) % total;
      return {
        cycleHighlight: { ...s.cycleHighlight, activeIndex: next },
      };
    }),
  pathResult: null,
  setPathResult: (v) => set({ pathResult: v }),
  pathSel: [],
  setPathSel: (v) => set({ pathSel: v }),
  pathMode: null,
  setPathMode: (v) => set({ pathMode: v }),
  diffMode: null,
  setDiffMode: (v) => set({ diffMode: v }),
  nsMode: false,
  setNsMode: (v) => set((s) => ({ nsMode: applyUpdater(s.nsMode, v) })),
  topoLevelMap: null,
  setTopoLevelMap: (m) => set({ topoLevelMap: m }),

  // UI панели
  sidebarCollapsed: false,
  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  sidebarCompact: false,
  setSidebarCompact: (v) => set({ sidebarCompact: v }),
  collapsedSections: (() => {
    const DEFAULT = [
      "fqid-out",
      "incoming",
      "outgoing",
      "violations",
      "validation",
      "sonar",
      "news",
      "activity",
      "ratings",
      "clouds",
      "legend",
    ];
    try {
      const raw = localStorage.getItem("dg-collapsed-sections");
      if (raw !== null) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set<string>(arr);
      }
    } catch {
      /* ignore */
    }
    return new Set<string>(DEFAULT);
  })(),

  toggleCollapsedSection: (id, isCollapsed) =>
    set((s) => {
      const next = new Set(s.collapsedSections);
      if (isCollapsed) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(
          "dg-collapsed-sections",
          JSON.stringify(Array.from(next)),
        );
      } catch {
        /* ignore */
      }
      return { collapsedSections: next };
    }),

  setCollapsedSections: (ids) => {
    try {
      localStorage.setItem(
        "dg-collapsed-sections",
        JSON.stringify(Array.from(ids)),
      );
    } catch {
      /* ignore */
    }
    set({ collapsedSections: ids });
  },
  panelOpen: false,
  setPanelOpen: (v) => set({ panelOpen: v }),
  panelTab: "details",
  setPanelTab: (t) => set({ panelTab: t }),
  panelNodeId: null,
  setPanelNodeId: (id) => set({ panelNodeId: id }),
  sidePanelEnabled: readBool("dg-side-panel-enabled", true),
  setSidePanelEnabled: (v) => {
    const next = applyUpdater(get().sidePanelEnabled, v);
    try {
      localStorage.setItem("dg-side-panel-enabled", String(next));
    } catch {}
    set({ sidePanelEnabled: next });
  },
  editorFilePath: "",
  setEditorFilePath: (s) => set({ editorFilePath: s }),
  pendingFile: null,
  setPendingFile: (f) => set({ pendingFile: f }),

  // Тултипы
  tooltipsEnabled: readBool("dg-tooltip-enabled", true),
  setTooltipsEnabled: (v) => {
    const next = applyUpdater(get().tooltipsEnabled, v);
    try {
      localStorage.setItem("dg-tooltip-enabled", String(next));
    } catch {}
    set({ tooltipsEnabled: next });
  },
  tooltip: null,
  setTooltip: (t) =>
    set((s) => ({ tooltip: typeof t === "function" ? t(s.tooltip) : t })),

  // Поиск
  searchOpen: false,
  setSearchOpen: (v) => set({ searchOpen: v }),
  searchQuery: "",
  setSearchQuery: (s) => set({ searchQuery: s }),
  searchIndex: 0,
  setSearchIndex: (n) => set({ searchIndex: n }),

  // Модалки
  helpOpen: false,
  setHelpOpen: (v) => set({ helpOpen: v }),
  hotkeysOpen: false,
  setHotkeysOpen: (v) => set({ hotkeysOpen: v }),
  rulesOpen: false,
  setRulesOpen: (v) => set({ rulesOpen: v }),
  validationOpen: false,
  setValidationOpen: (v) => set({ validationOpen: v }),
  topoOpen: false,
  setTopoOpen: (v) => set({ topoOpen: v }),
  learningPathOpen: false,
  setLearningPathOpen: (v) => set({ learningPathOpen: v }),
  entityHierarchyOpen: false,
  setEntityHierarchyOpen: (v) => set({ entityHierarchyOpen: v }),
  entityHierarchyInitialKey: null,
  setEntityHierarchyInitialKey: (k) => set({ entityHierarchyInitialKey: k }),

  // Навигация
  navStack: { items: [], index: -1 },
  pushNav: (domainId) =>
    set((s) => {
      if (!domainId) return s;
      const trimmed = s.navStack.items.slice(0, s.navStack.index + 1);
      if (trimmed.length > 0 && trimmed[trimmed.length - 1] === domainId)
        return s;
      let next = trimmed.concat([domainId]);
      if (next.length > 50) next = next.slice(next.length - 50);
      return { navStack: { items: next, index: next.length - 1 } };
    }),
  navBack: () =>
    set((s) => {
      if (s.navStack.index <= 0) return s;
      return {
        navStack: { items: s.navStack.items, index: s.navStack.index - 1 },
      };
    }),
  navForward: () =>
    set((s) => {
      if (s.navStack.index >= s.navStack.items.length - 1) return s;
      return {
        navStack: { items: s.navStack.items, index: s.navStack.index + 1 },
      };
    }),

  // Правила
  rules: readJSON<RuleDefinition[]>("dg-rules", []),
  setRules: (r) =>
    set((s) => {
      const next = applyUpdater(s.rules, r);
      try {
        localStorage.setItem("dg-rules", JSON.stringify(next));
      } catch {}
      return { rules: next };
    }),
  rulesHighlighted: true,
  setRulesHighlighted: (v) => set({ rulesHighlighted: v }),
  showViolationsOnly: false,
  setShowViolationsOnly: (v) => set({ showViolationsOnly: v }),

  // Валидация
  validationResults: null,
  setValidationResults: (m) => set({ validationResults: m }),
  validationAvailable: false,
  setValidationAvailable: (v) => set({ validationAvailable: v }),

  // Tour
  tour: null,
  setTour: (t) =>
    set((s) => ({ tour: typeof t === "function" ? t(s.tour) : t })),

  // Активность
  activityPeriod: readNumber("dg-activity-period", 30),
  setActivityPeriod: (n) => {
    try {
      localStorage.setItem("dg-activity-period", String(n));
    } catch {}
    set({ activityPeriod: n });
  },

  // Снимки
  snapshotA: readJSON<any>("dg-snapshot-a", null),
  snapshotB: readJSON<any>("dg-snapshot-b", null),
  setSnapshotA: (s) => {
    try {
      if (s) localStorage.setItem("dg-snapshot-a", JSON.stringify(s));
      else localStorage.removeItem("dg-snapshot-a");
    } catch {}
    set({ snapshotA: s });
  },
  setSnapshotB: (s) => {
    try {
      if (s) localStorage.setItem("dg-snapshot-b", JSON.stringify(s));
      else localStorage.removeItem("dg-snapshot-b");
    } catch {}
    set({ snapshotB: s });
  },

  // Уведомления
  snackbar: null,
  showSnackbar: (message) => {
    const ts = Date.now();
    set({ snackbar: { message, ts } });
    setTimeout(() => {
      const cur = get().snackbar;
      if (cur && Date.now() - cur.ts >= 2000) set({ snackbar: null });
    }, 2100);
  },

  // Контекстное меню
  contextMenu: null,
  setContextMenu: (m) => set({ contextMenu: m }),

  // Кластеры
  clusterBoxes: [],
  setClusterBoxes: (b) => set({ clusterBoxes: b }),
  clusterGroupCount: 0,
  setClusterGroupCount: (n) => set({ clusterGroupCount: n }),

  // Служебное
  rfInstance: null,
  setRfInstance: (r) => set({ rfInstance: r }),
  didInitialFit: false,
  setDidInitialFit: (v) => set({ didInitialFit: v }),

  yamlViewerPendingGeneration: null,
  setYamlViewerPendingGeneration: (v) =>
    set({ yamlViewerPendingGeneration: v }),

  generateSchemaOpen: false,
  setGenerateSchemaOpen: (v) =>
    set(v ? { generateSchemaOpen: v } : { generateSchemaOpen: v, generateSchemaSourceYaml: null }),
  generateSchemaDomainId: null,
  setGenerateSchemaDomainId: (v) => set({ generateSchemaDomainId: v }),
  generateSchemaEntityId: null,
  setGenerateSchemaEntityId: (v) => set({ generateSchemaEntityId: v }),
  generateSchemaSourceYaml: null,
  setGenerateSchemaSourceYaml: (v) => set({ generateSchemaSourceYaml: v }),
  yamlViewerPendingManifest: null,
  setYamlViewerPendingManifest: (v) => set({ yamlViewerPendingManifest: v }),
  generateBatchOpen: false,
  setGenerateBatchOpen: (v) => set({ generateBatchOpen: v }),
  generateBatchDomainId: null,
  setGenerateBatchDomainId: (v) => set({ generateBatchDomainId: v }),
  sidecarOpen: false,
  setSidecarOpen: (v) => set({ sidecarOpen: v }),
  sidecarDomainId: null,
  setSidecarDomainId: (v) => set({ sidecarDomainId: v }),
  yamlViewerPendingBlock: null,
  setYamlViewerPendingBlock: (v) => set({ yamlViewerPendingBlock: v }),
  yamlViewerLocked: true,
  setYamlViewerLocked: (v) => set({ yamlViewerLocked: v }),
  yamlQuickNavEnabled: readBool("dg-yaml-quicknav-enabled", true),
  setYamlQuickNavEnabled: (v) => {
    try {
      localStorage.setItem("dg-yaml-quicknav-enabled", String(v));
    } catch {}
    set({ yamlQuickNavEnabled: v });
  },
  yamlViewerContentSource: null,
  setYamlViewerContentSource: (v) => set({ yamlViewerContentSource: v }),
  yamlHighlightUnused: readBool("dg-yaml-highlight-unused", true),
  setYamlHighlightUnused: (v) => {
    try {
      localStorage.setItem("dg-yaml-highlight-unused", String(v));
    } catch {}
    set({ yamlHighlightUnused: v });
  },
  workflowGraphTarget: null,
  setWorkflowGraphTarget: (t) => set({ workflowGraphTarget: t }),
  cheatsheetOpen: false,
  setCheatsheetOpen: (v) => set({ cheatsheetOpen: v }),
  cheatsheetInitialSection: null,
  setCheatsheetInitialSection: (id) => set({ cheatsheetInitialSection: id }),

  generateSchemaPrefillProfile: null,
  setGenerateSchemaPrefillProfile: (p) =>
    set({ generateSchemaPrefillProfile: p }),

  editorTabs: [],
  addEditorTab: (path) =>
    set((s) => {
      // Если вкладка уже первая — ничего не делаем
      if (s.editorTabs.includes(path)) return s;
      // Иначе ставим в начало, а из старой позиции удаляем
      return { editorTabs: [path, ...s.editorTabs.filter((t) => t !== path)] };
    }),
  removeEditorTab: (path) =>
    set((s) => ({
      editorTabs: s.editorTabs.filter((p) => p !== path),
    })),
  clearEditorTabs: () => set({ editorTabs: [] }),

  editorBookmarks: JSON.parse(
    localStorage.getItem("dg-yaml-editor-bookmarks") || "{}",
  ),
  setEditorBookmarks: (filePath, lines) =>
    set((s) => {
      const next = { ...s.editorBookmarks, [filePath]: lines };
      localStorage.setItem("dg-yaml-editor-bookmarks", JSON.stringify(next));
      return { editorBookmarks: next };
    }),

  publishPreviewOpen: false,
  setPublishPreviewOpen: (v) => set({ publishPreviewOpen: v }),
  publishPreviewData: null,
  setPublishPreviewData: (v) => set({ publishPreviewData: v }),
  publishPreviewConfirmAction: null,
  setPublishPreviewConfirmAction: (fn) =>
    set({ publishPreviewConfirmAction: fn }),
  healthDashboardOpen: false,
  setHealthDashboardOpen: (v) => set({ healthDashboardOpen: v }),
  piiInitialDomain: null,
  setPiiInitialDomain: (v) => set({ piiInitialDomain: v }),
  lintInitialDomain: null,
  setLintInitialDomain: (v) => set({ lintInitialDomain: v }),
  piiInitialSeverity: null,
  setPiiInitialSeverity: (v) => set({ piiInitialSeverity: v }),
  deletionSimulationOpen: false,
  setDeletionSimulationOpen: (v) => set({ deletionSimulationOpen: v }),
  deletionSimulationFqid: null,
  setDeletionSimulationFqid: (fqid) => set({ deletionSimulationFqid: fqid }),
  createDomainOpen: false,
  deleteDomainTarget: null as { domainId: string } | null,
  setCreateDomainOpen: (v) => set({ createDomainOpen: v }),
  setDeleteDomainTarget: (v) => set({ deleteDomainTarget: v }),

  refreshGraphFromServer: async (index, preservePositions) => {
    const res = await fetch("/api/graph", {
      method: "GET",
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`/api/graph: HTTP ${res.status}`);
    }
    const graphData = (await res.json()) as GraphData;
    const nextNodes = getInitialNodes(graphData);
    const nextEdges = getInitialEdges(graphData);

    const preserve = preservePositions === true;
    const prevNodes = get().nodes;
    const prevById = new Map(prevNodes.map((n) => [n.id, n]));

    const finalNodes = preserve
      ? nextNodes.map((n) => {
          const prev = prevById.get(n.id);
          if (!prev) return n; // новый узел — на 0,0
          return {
            ...n,
            position: { ...prev.position }, // старый узел — на месте
          };
        })
      : nextNodes;

    // Сохраняем выделение, если узел ещё существует.
    const newIds = new Set(finalNodes.map((n) => n.id));
    const keepId = (id: string | null) => (id && newIds.has(id) ? id : null);

    set({
      nodes: finalNodes,
      edges: nextEdges,
      clusterBoxes: preserve ? get().clusterBoxes : [],
      clusterGroupCount: preserve ? get().clusterGroupCount : 0,
      selectedNodeId: keepId(get().selectedNodeId),
      selectedEdgeId: keepId(get().selectedEdgeId),
      panelNodeId: keepId(get().panelNodeId),
      focusNode: keepId(get().focusNode),
      panelOpen: false,
      pathSel: [],
      pathResult: null,
      cycleHighlight: null,
      diffMode: null,
      didInitialFit: preserve ? get().didInitialFit : false,
      hiddenNodeIds: new Set(),
    });

    if (index) {
      const freshnessMap = new Map<string, number>();
      for (const domain of nextNodes) {
        const report = computeFreshness(
          index,
          domain.data.domainId,
          domain.data.version || "",
        );
        if (report.totalStaleRefs > 0) {
          freshnessMap.set(domain.data.domainId, report.totalStaleRefs);
        }
      }
      set({ freshnessMap });
    }

    // fitView — после того, как reactflow отрендерит новые nodes
    setTimeout(() => {
      const rf = get().rfInstance;
      if (!rf) return;
      try {
        rf.fitView({ duration: 400, padding: 0.15 });
      } catch {
        /* ignore */
      }
    }, 150);
  },

  yamlViewerPendingGoto: null,
  setYamlViewerPendingGoto: (v) => set({ yamlViewerPendingGoto: v }),
  yamlViewerReturnTo: null,
  setYamlViewerReturnTo: (v) => set({ yamlViewerReturnTo: v }),
  yamlViewerPendingConstructor: null,
  setYamlViewerPendingConstructor: (v) => set({ yamlViewerPendingConstructor: v }),

  viewGraphOpen: false,
  setViewGraphOpen: (v) => set({ viewGraphOpen: v }),

  yamlFulltextSearchOpen: false,
  setYamlFulltextSearchOpen: (v) => set({ yamlFulltextSearchOpen: v }),

  generatedPreviewOpen: false,
  setGeneratedPreviewOpen: (v) => set({ generatedPreviewOpen: v }),
  generatedPreviewData: null,
  setGeneratedPreviewData: (d) => set({ generatedPreviewData: d }),

  changelogOpen: false,
  setChangelogOpen: (v) => set({ changelogOpen: v }),

  onboardingWizardOpen: false,
  setOnboardingWizardOpen: (v) => set({ onboardingWizardOpen: v }),
  onboardingWizardDomainId: null,
  setOnboardingWizardDomainId: (id) => set({ onboardingWizardDomainId: id }),

  viewGraphPrefillDomain: null,
  setViewGraphPrefillDomain: (v) => set({ viewGraphPrefillDomain: v }),

  sidebarWidth: readNumber("dg-sidebar-width", 320),
  setSidebarWidth: (w) => {
    const clamped = Math.max(280, Math.min(520, w));
    try {
      localStorage.setItem("dg-sidebar-width", String(clamped));
    } catch {
      /* ignore */
    }
    set({ sidebarWidth: clamped });
  },

  hiddenSidebarSections: readSet("dg-sidebar-hidden"),
  toggleHiddenSidebarSection: (id) =>
    set((s) => {
      const next = new Set(s.hiddenSidebarSections);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(
          "dg-sidebar-hidden",
          JSON.stringify(Array.from(next)),
        );
      } catch {
        /* ignore */
      }
      return { hiddenSidebarSections: next };
    }),

  sidebarSectionOrder: (() => {
    const saved = readJSON<string[]>("dg-sidebar-order", []);
    const known = new Set(DEFAULT_SIDEBAR_ORDER);
    const valid = Array.isArray(saved)
      ? saved.filter((id) => known.has(id))
      : [];
    // Добавляем секции, которых не было в сохранённом порядке (новые).
    for (const id of DEFAULT_SIDEBAR_ORDER)
      if (!valid.includes(id)) valid.push(id);
    return valid;
  })(),
  setSidebarSectionOrder: (ids) => {
    try {
      localStorage.setItem("dg-sidebar-order", JSON.stringify(ids));
    } catch {}
    set({ sidebarSectionOrder: ids });
  },

  sidebarFocusMode: readJSON<boolean>("dg-sidebar-focus", false),
  setSidebarFocusMode: (v) => {
    try {
      localStorage.setItem("dg-sidebar-focus", JSON.stringify(v));
    } catch {}
    set({ sidebarFocusMode: v });
  },

  freshnessMap: new Map<string, number>(),
  setFreshnessMap: (v) => set({ freshnessMap: v }),

  editorScrollPositions: JSON.parse(
    localStorage.getItem("dg-yaml-editor-scroll") || "{}",
  ),
  setEditorScrollPosition: (filePath, pos) =>
    set((s) => {
      const next = { ...s.editorScrollPositions, [filePath]: pos };
      try {
        localStorage.setItem("dg-yaml-editor-scroll", JSON.stringify(next));
      } catch {}
      return { editorScrollPositions: next };
    }),
  yamlEditorThemeId: (() => {
    try {
      const v = localStorage.getItem("dg-yaml-editor-theme");
      return v && v.length > 0 ? v : null;
    } catch {
      return null;
    }
  })(),
  setYamlEditorThemeId: (id) => {
    try {
      if (id === null) localStorage.removeItem("dg-yaml-editor-theme");
      else localStorage.setItem("dg-yaml-editor-theme", id);
    } catch {
      /* ignore */
    }
    set({ yamlEditorThemeId: id });
  },
  whatsNewOpen: false,
  setWhatsNewOpen: (v) => set({ whatsNewOpen: v }),

  // Сброс всего
  resetAll: () =>
    set({
      filters: {
        domain: true,
        broken: true,
        missing: true,
        linkage: true,
        fqid: true,
      },
      namespaceFilter: "",
      tagFilters: new Set(),
      isolatedOnly: false,
      bookmarksOnly: false,
      onlyInvalid: false,
      hiddenNodeIds: new Set(),
      cycleHighlight: null,
      focusNode: null,
      pendingCenterNodeId: null,
      pathMode: null,
      pathSel: [],
      pathResult: null,
      selectedNodeId: null,
      selectedEdgeId: null,
      diffMode: null,
      rulesHighlighted: true,
      showViolationsOnly: false,
      layoutType: "LR",
      topoLevelMap: null,
    }),
}));

// ============ Селекторы для наиболее частых выборок ============

export const selectSelectedNodeId = (s: GraphState): string | null =>
  s.selectedNodeId;
export const selectFocusNode = (s: GraphState): string | null => s.focusNode;
export const selectFilters = (s: GraphState): Filters => s.filters;
export const selectNamespaceFilter = (s: GraphState): string =>
  s.namespaceFilter;
export const selectTooltipsEnabled = (s: GraphState): boolean =>
  s.tooltipsEnabled;

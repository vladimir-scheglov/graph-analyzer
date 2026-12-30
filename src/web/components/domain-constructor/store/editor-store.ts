import { create } from "zustand";
import { YamlDocument } from "../yaml/document";
import { parseDomainSchema, type ParsedDomain } from "../yaml/parser";
import type { DomainSchema, ElementKey, PathMap } from "../types";
import type { ModelIndexLike } from "../resolver/ref-resolver";
import { RefResolver } from "../resolver/ref-resolver";
import { InheritanceResolver } from "../resolver/inheritance";
import { MixinResolver } from "../resolver/mixins";
import { createCommitPipeline } from "../perf/fast-commit";
import { normalizeModelIndex } from "../resolver/model-index-safe";
import { toast } from "../ui/toast";

// ============ Снимок ============

export interface Snapshot {
  /** YAML-текст (источник истины). */
  yaml: string;
  /** Выделенный элемент (для restore selection после undo). */
  selectionKey: ElementKey | null;
  /** Timestamp — для UI. */
  ts: number;
}

const HISTORY_LIMIT = 50;

const EMPTY_SCHEMA: DomainSchema = {
  metadata: { id: "", type: "domain", version: "0.0.0", name: "" },
  metadataPath: [],
  entities: [],
  dataTypes: [],
  sequences: [],
  counterColorPatterns: [],
  linkages: [],
  trees: [],
  transitiveLinkages: [],
  actions: [],
  views: [],
  menus: [],
  medias: [],
  dataRules: [],
  uiRules: [],
  uiPresets: [],
  mixins: [],
  widgets: [],
  exchangeSettings: undefined,
};

// ============ Store ============

export interface EditorStore {
  // ---------- Состояние ----------
  initialized: boolean;
  doc: YamlDocument;
  schema: DomainSchema;
  pathMap: PathMap;
  structuralErrors: ParsedDomain["structuralErrors"];

  modelIndex: ModelIndexLike;
  isPublished: boolean;

  /** id выделенного элемента (entity:..., attribute:..., linkage:...). */
  selectionKey: ElementKey | null;
  /** id открытой вкладки. */
  activeTab: string;

  // ---------- Undo/Redo ----------
  undoStack: Snapshot[];
  redoStack: Snapshot[];
  /** Последний сохранённый yaml (для dirty-check). */
  lastCommittedYaml: string;
  onYamlChange?: (yaml: string) => void;
  commit: (fn: (doc: YamlDocument) => string | void) => void;

  // ---------- Actions ----------
  init: (args: InitArgs) => void;
  /** Изменить yaml (вызывается из DomainConstructor после commit). */
  applyYaml: (yaml: string, opts?: { pushHistory?: boolean }) => void;
  /** Отменить последнее изменение. */
  undo: () => void;
  /** Повторить отменённое. */
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  /** Выделение. */
  select: (key: ElementKey | null) => void;
  setActiveTab: (tab: string) => void;

  /** История переходов (back/forward). */
  navBack: Array<{ tab: string; key: ElementKey | null }>;
  navForward: Array<{ tab: string; key: ElementKey | null }>;
  navigate: (tab: string, key: ElementKey | null) => void;
  goBack: () => void;
  goForward: () => void;

  /** Обновить модель инсталляции без пересоздания документа (после сохранения). */
  refreshModelIndex: (modelIndex: ModelIndexLike) => void;

  /** Кросс-навигация: открыть UI-правила с фильтром по представлению. */
  pendingUiRulesView: string | null;
  requestUiRulesForView: (viewId: string) => void;
  consumePendingUiRulesView: () => string | null;

  /** Пере-парсинг после удаления из seq (pathMap сдвигается). */
  reparse: () => void;

  /** Резолверы (создаются лениво). */
  refResolver: () => RefResolver;
  inheritanceResolver: () => InheritanceResolver;
  mixinResolver: () => MixinResolver;
  revision: number;
}

interface InitArgs {
  yaml: string;
  modelIndex: ModelIndexLike;
  isPublished?: boolean;
  initialTab?: string;
  onYamlChange?: (yaml: string) => void;
}

// Кэш резолверов — по modelIndex.generatedAt (пересоздаются, когда ModelIndex обновится).
let resolverCache: {
  ref: RefResolver;
  inh: InheritanceResolver;
  mix: MixinResolver;
  modelIndexGeneratedAt: string;
} | null = null;

function getResolvers(modelIndex: ModelIndexLike) {
  if (
    resolverCache &&
    resolverCache.modelIndexGeneratedAt === modelIndex.generatedAt
  ) {
    return resolverCache;
  }
  resolverCache = {
    ref: new RefResolver(modelIndex),
    inh: new InheritanceResolver(modelIndex),
    mix: new MixinResolver(modelIndex),
    modelIndexGeneratedAt: modelIndex.generatedAt,
  };
  return resolverCache;
}

// История переходов: фиксируем позицию ДО перехода. select+setActiveTab
// в одном тике (кросс-навигация) сливаются в одну запись через microtask.
const navBase = (key: ElementKey | null): string | null =>
  key ? key.split("/")[0] : null;
let navPendingFrom: { tab: string; key: ElementKey | null } | null = null;

function noteNavigation(): void {
  if (navPendingFrom) return;
  const s = useEditorStore.getState();
  navPendingFrom = { tab: s.activeTab, key: s.selectionKey };
  queueMicrotask(() => {
    const from = navPendingFrom;
    navPendingFrom = null;
    if (!from) return;
    const st = useEditorStore.getState();
    // Переходом считаем смену секции или базового элемента (не под-вкладки).
    if (st.activeTab === from.tab && navBase(st.selectionKey) === navBase(from.key)) return;
    // Снятие выделения — не переход.
    if (st.activeTab === from.tab && st.selectionKey === null) return;
    useEditorStore.setState((s2) => ({
      navBack: [...s2.navBack, from].slice(-50),
      navForward: [],
    }));
  });
}

const pipeline = createCommitPipeline({
  serialize: (d) => d.toString(),
  onYaml: (yaml) => {
    // emitChange внутри DomainConstructor уже дебаунсит 400 мс —
    // здесь только отдаём текст наружу, никакого setState({ yaml })
    useEditorStore.getState().onYamlChange?.(yaml);
  },
  delay: 160,
});

// ============ Store ============

export const useEditorStore = create<EditorStore>((set, get) => ({
  initialized: false,
  doc: new YamlDocument(""),
  schema: EMPTY_SCHEMA,
  pathMap: new Map(),
  structuralErrors: [],
  revision: 0,
  modelIndex: normalizeModelIndex({
    generatedAt: "",
    domains: [],
    entitiesByFqid: {},
    entityChildrenByFqid: {},
    mixinsByEntityFqid: {},
    entityLinkages: [],
    dataTypes: [],
    actionsById: {},
    viewElementsByDomain: {},
    schemasByDomain: {},
    viewWidgets: [],
    viewGroups: [],
  }),
  isPublished: false,
  selectionKey: null,
  activeTab: "entities",
  undoStack: [],
  redoStack: [],
  lastCommittedYaml: "",

  init: ({
    yaml,
    modelIndex,
    isPublished = false,
    initialTab,
    onYamlChange,
  }) => {
    const doc = new YamlDocument(yaml);
    const parsed = parseDomainSchema(doc);
    navPendingFrom = null;
    set({
      initialized: true,
      doc,
      schema: parsed.schema,
      pathMap: parsed.pathMap,
      structuralErrors: parsed.structuralErrors,
      modelIndex: normalizeModelIndex(modelIndex),
      isPublished,
      selectionKey: null,
      activeTab: initialTab ?? "entities",
      undoStack: [],
      redoStack: [],
      navBack: [],
      navForward: [],
      lastCommittedYaml: yaml,
      onYamlChange,
    });
    pipeline.flush(get().doc);
  },

  commit: (fn) => {
    const { doc, schema, revision, undoStack, selectionKey } = get();
    if (!doc) return;
    if (doc.errors.length > 0) {
      toast.error(
        "YAML содержит ошибки",
        "Исправьте синтаксис в режиме «Код» — конструктор не меняет повреждённый документ.",
      );
      return;
    }
    // Снимок ДО мутации — основа undo. Пустые (no-op) коммиты в историю не пишем.
    const before = doc.toString();
    const { result, schema: nextSchema } = pipeline.apply(doc, schema, fn);
    const changed = doc.toString() !== before;
    set({
      schema: nextSchema,
      revision: revision + 1,
      ...(typeof result === "string" ? { selectionKey: result } : {}),
      ...(changed
        ? {
            undoStack: [
              ...undoStack,
              { yaml: before, selectionKey, ts: Date.now() },
            ].slice(-HISTORY_LIMIT),
            redoStack: [],
          }
        : {}),
    });
    pipeline.schedule(doc);
  },

  applyYaml: (yaml, opts) => {
    const { undoStack, selectionKey, doc, modelIndex } = get();
    const pushHistory = opts?.pushHistory ?? true;

    // Если это первое изменение — кладём «начальный» снимок в undoStack.
    const stack = pushHistory
      ? [
          ...undoStack,
          { yaml: doc.toString(), selectionKey, ts: Date.now() },
        ].slice(-HISTORY_LIMIT)
      : undoStack;

    const newDoc = new YamlDocument(yaml);
    const parsed = parseDomainSchema(newDoc);

    set({
      doc: newDoc,
      schema: parsed.schema,
      pathMap: parsed.pathMap,
      structuralErrors: parsed.structuralErrors,
      modelIndex,
      undoStack: stack,
      redoStack: pushHistory ? [] : get().redoStack,
    });

    pipeline.flush(get().doc);
  },

  undo: () => {
    const { undoStack, doc, selectionKey, redoStack } = get();
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    const current: Snapshot = {
      yaml: doc.toString(),
      selectionKey,
      ts: Date.now(),
    };

    const newDoc = new YamlDocument(last.yaml);
    const parsed = parseDomainSchema(newDoc);

    set({
      doc: newDoc,
      schema: parsed.schema,
      pathMap: parsed.pathMap,
      structuralErrors: parsed.structuralErrors,
      selectionKey: last.selectionKey,
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, current],
    });

    pipeline.flush(get().doc);
  },

  redo: () => {
    const { redoStack, doc, selectionKey, undoStack } = get();
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const current: Snapshot = {
      yaml: doc.toString(),
      selectionKey,
      ts: Date.now(),
    };

    const newDoc = new YamlDocument(next.yaml);
    const parsed = parseDomainSchema(newDoc);

    set({
      doc: newDoc,
      schema: parsed.schema,
      pathMap: parsed.pathMap,
      structuralErrors: parsed.structuralErrors,
      selectionKey: next.selectionKey,
      redoStack: redoStack.slice(0, -1),
      undoStack: [...undoStack, current].slice(-HISTORY_LIMIT),
    });

    pipeline.flush(get().doc);
  },

  canUndo: () => get().undoStack.length > 0,
  canRedo: () => get().redoStack.length > 0,

  select: (key) => {
    noteNavigation();
    set({ selectionKey: key });
  },
  setActiveTab: (tab) => {
    noteNavigation();
    set({ activeTab: tab });
  },

  navBack: [],
  navForward: [],
  navigate: (tab, key) => {
    const cur = { tab: get().activeTab, key: get().selectionKey };
    set((s) => ({
      navBack: [...s.navBack, cur].slice(-50),
      navForward: [],
      activeTab: tab,
      selectionKey: key,
    }));
  },
  goBack: () => {
    const back = get().navBack;
    if (!back.length) return;
    const prev = back[back.length - 1];
    const cur = { tab: get().activeTab, key: get().selectionKey };
    set((s) => ({
      navBack: s.navBack.slice(0, -1),
      navForward: [...s.navForward, cur],
      activeTab: prev.tab,
      selectionKey: prev.key,
    }));
  },
  goForward: () => {
    const fwd = get().navForward;
    if (!fwd.length) return;
    const next = fwd[fwd.length - 1];
    const cur = { tab: get().activeTab, key: get().selectionKey };
    set((s) => ({
      navForward: s.navForward.slice(0, -1),
      navBack: [...s.navBack, cur],
      activeTab: next.tab,
      selectionKey: next.key,
    }));
  },

  refreshModelIndex: (modelIndex) => set({ modelIndex: normalizeModelIndex(modelIndex) }),

  pendingUiRulesView: null,
  requestUiRulesForView: (viewId) => {
    noteNavigation();
    set({ pendingUiRulesView: viewId, activeTab: 'uiRules' });
  },
  consumePendingUiRulesView: () => {
    const v = get().pendingUiRulesView;
    if (v !== null) set({ pendingUiRulesView: null });
    return v;
  },

  reparse: () => {
    const { doc } = get();
    const parsed = parseDomainSchema(doc);
    set({
      schema: parsed.schema,
      pathMap: parsed.pathMap,
      structuralErrors: parsed.structuralErrors,
    });

    pipeline.flush(get().doc);
  },

  refResolver: () => getResolvers(get().modelIndex).ref,
  inheritanceResolver: () => getResolvers(get().modelIndex).inh,
  mixinResolver: () => getResolvers(get().modelIndex).mix,
}));

// ============ Селекторы ============

export const selectIsDirty = (s: EditorStore): boolean =>
  s.doc.toString() !== s.lastCommittedYaml;

export const selectSelectedEntity = (s: EditorStore) => {
  if (!s.selectionKey?.startsWith("entity:")) return null;
  const id = s.selectionKey.slice("entity:".length).split("/")[0];
  return s.schema.entities.find((e) => e.id === id) ?? null;
};

export const selectSelectedLinkage = (s: EditorStore) => {
  if (!s.selectionKey?.startsWith("linkage:")) return null;
  const id = s.selectionKey.slice("linkage:".length);
  return s.schema.linkages.find((l) => l.id === id) ?? null;
};

export { pipeline as commitPipeline };
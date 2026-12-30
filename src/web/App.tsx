import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useModelIndex } from './hooks/useModelIndex';

import { useGraphStore } from './state/useGraphStore';
import {
    readGraphData,
    readRemoteInfo,
    readRefreshCommand,
    buildInitialNodes,
    buildInitialEdges
} from './state/initial';

import {
    useGraphFilters,
    useGraphHighlight,
    useHeatmapValues,
    useVisibleNodes,
    useVisibleEdges,
    useHotkeys,
    useTooltip,
    useNavigation,
    useCommands,
    useSnapshots,
    useExports,
    useInitialFit,
    useGraphEvents,
    useNodeInteractions,
    useGraphLayout,
    useGlobalClickDelegation,
    useDependencyFreshness
} from './hooks';

import { semanticDiffTotal, semanticDiffFingerprint } from './components/modals/WhatsNewModal';
import { findCycles } from './lib/algorithms/cycles';
import { computeHealthMap } from './lib/health';
import { evaluateRules } from './lib/rules';
import { buildEntityIndex } from './lib/entities';
import { EVT_FIND_CYCLES } from './lib/events';

import { Toolbar } from './components/layout/Toolbar';
import { Sidebar } from './components/layout/Sidebar';
import { GraphArea } from './components/layout/GraphArea';
import { AppModals } from './components/layout/AppModals';

const GRAPH_DATA = readGraphData();
const REMOTE_INFO = readRemoteInfo();
const REFRESH_COMMAND = readRefreshCommand();
const PERF_THRESHOLD = 250;

export default function App() {
    const nodes = useGraphStore((s) => s.nodes);
    const edges = useGraphStore((s) => s.edges);
    const rules = useGraphStore((s) => s.rules);
    const viewMode = useGraphStore((s) => s.viewMode);

    const { loading: modelLoading } = useModelIndex();
    const [showModelLoader, setShowModelLoader] = useState(true);

    useEffect(() => {
        if (modelLoading) {
            setShowModelLoader(true);
            return;
        }
        // Модель загружена. Прячем лоадер через 2 rAF — чтобы перекрыть
        // синхронные перерисовки и эффекты, которые случаются сразу после
        // setState({ index, loading: false }).
        let raf1 = 0;
        let raf2 = 0;
        raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => setShowModelLoader(false));
        });
        return () => {
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
        };
    }, [modelLoading]);

    useDependencyFreshness();
    // ============ Инициализация (однократно) ============
    const didInit = useRef(false);
    useEffect(() => {
        if (didInit.current) return;
        didInit.current = true;

        const st = useGraphStore.getState();
        st.setNodes(buildInitialNodes(GRAPH_DATA));
        st.setEdges(buildInitialEdges(GRAPH_DATA));
        document.documentElement.setAttribute('data-theme', st.theme);
    }, []);

    const CACHE_TOAST_KEY = REMOTE_INFO?.server
        ? `dg-cache-toast-hidden:${REMOTE_INFO.server.replace(/\/+$/, '')}`
        : null;

    const [toastVisible, setToastVisible] = React.useState(() => {
        if (!REMOTE_INFO?.fromCache) return false;
        if (!CACHE_TOAST_KEY) return true;
        try {
            return localStorage.getItem(CACHE_TOAST_KEY) !== '1';
        } catch {
            return true;
        }
    });

    const [dontShowCacheToast, setDontShowCacheToast] = React.useState(false);

    const handleDontShowCacheToast = React.useCallback(
        (checked: boolean) => {
            setDontShowCacheToast(checked);
            if (!CACHE_TOAST_KEY) return;
            try {
                if (checked) localStorage.setItem(CACHE_TOAST_KEY, '1');
                else localStorage.removeItem(CACHE_TOAST_KEY);
            } catch { }
        },
        [CACHE_TOAST_KEY]
    );

    // ============ Фильтры/подсветка ============
    const {
        displayNodes,
        displayEdges,
        filteredNodes,
        filteredEdges,
        counts,
        isolatedCount,
        filteredIdsHash
    } = useGraphFilters();

    const edgesForFocus = useMemo(() => {
        const ids = new Set(filteredNodes.map((n) => n.id));
        return displayEdges.filter((e) => ids.has(e.source) && ids.has(e.target));
    }, [displayEdges, filteredNodes]);

    const highlight = useGraphHighlight(filteredEdges, edgesForFocus);

    // ============ Циклы ============
    const cyclesInfo = useMemo(
        () => findCycles(displayNodes, displayEdges),
        [displayNodes, displayEdges]
    );

    // ============ Health ============
    const healthMap = useMemo(
        () => computeHealthMap(displayNodes, displayEdges, cyclesInfo.cycleNodes),
        [displayNodes, displayEdges, cyclesInfo]
    );

    // ============ Rule violations ============
    const ruleViolations = useMemo(
        () => evaluateRules(displayEdges, displayNodes, rules),
        [displayEdges, displayNodes, rules]
    );

    const violationsByEdge = useMemo(() => {
        const m = new Map<string, any[]>();
        ruleViolations.forEach((v) => {
            if (!m.has(v.edgeId)) m.set(v.edgeId, []);
            m.get(v.edgeId)!.push(v);
        });
        return m;
    }, [ruleViolations]);

    // ============ Рёбра для рендера ============
    const edgesForRender = useMemo(() => {
        if (
            highlight &&
            (highlight.type === 'focus' || highlight.type === 'cycle' || highlight.type === 'path')
        ) {
            return edgesForFocus;
        }
        return filteredEdges;
    }, [filteredEdges, edgesForFocus, highlight]);

    // ============ Heatmap ============
    const heatmapValues = useHeatmapValues(displayNodes, displayEdges, healthMap);

    // ============ Видимые узлы/рёбра ============
    const visibleNodes = useVisibleNodes(filteredNodes, highlight, healthMap, heatmapValues);
    const visibleEdges = useVisibleEdges(edgesForRender, highlight, violationsByEdge);

    // ============ Perf mode ============
    const perfMode = useMemo(
        () => filteredEdges.length > PERF_THRESHOLD,
        [filteredEdges.length]
    );

    const showEdgeLabels = useGraphStore((s) => s.showEdgeLabels);

    const displayEdgesForRender = useMemo(() => {
        if (!perfMode) return visibleEdges;
        // Perf-режим: рёбра без маркеров и с тонким interaction-путём —
        // ~3× меньше SVG-элементов на 1000+ рёбер, зум/пан без лагов.
        // Тип линии — из настройки «Вид → Линии связей» (defaultEdgeOptions).
        // Подписи — только если пользователь включил их явно (фикс №45:
        // прежний { ...e } сохранял label и ничего не скрывал).
        return visibleEdges.map((e) => ({
            ...e,
            markerEnd: undefined,
            markerStart: undefined,
            interactionWidth: 6,
            label: showEdgeLabels ? e.label : undefined,
        }));
    }, [visibleEdges, perfMode, showEdgeLabels]);

    // ============ Хуки верхнего уровня ============
    useHotkeys();
    const tooltip = useTooltip();
    const { goto, back, forward } = useNavigation();

    const snapshots = useSnapshots(REMOTE_INFO?.server || null);

    const exportsApi = useExports({
        visibleNodes,
        visibleEdges,
        counts,
        isolatedCount,
        cyclesCount: cyclesInfo.sccs.length,
        healthMap,
        cyclesInfo
    });

    const commands = useCommands({
        filteredEdges,
        navBack: back,
        navForward: forward,
        onExportJSON: exportsApi.exportJSON,
        onExportMarkdown: exportsApi.exportMarkdown,
        onExportPNG: exportsApi.exportPNGFile
    });

    const { relayout, invalidate: invalidateLayout } = useGraphLayout({
        filteredNodes,
        filteredEdges,
        filteredIdsHash
    });

    useInitialFit(visibleNodes.length);

    const interactions = useNodeInteractions({ filteredEdges });

    useGraphEvents({ displayNodes, displayEdges });
    useGlobalClickDelegation(goto, tooltip.hide);

    // ============ Reset ============
    const handleResetAll = useCallback(() => {
        useGraphStore.getState().resetAll();
        invalidateLayout();
        setTimeout(() => {
            const rf = useGraphStore.getState().rfInstance;
            if (rf) {
                try {
                    rf.fitView({ duration: 500, padding: 0.15 });
                } catch { }
            }
        }, 200);
    }, [invalidateLayout]);

    // ============ Tour ============
    const startTour = useCallback((path: any) => {
        const st = useGraphStore.getState();
        st.setTour({
            stages: path.stages,
            index: 0,
            playing: false,
            startedAt: Date.now()
        });
        st.setSelectedNodeId(null);
        st.setFocusNode(null);
        st.setCycleHighlight(null);
        st.setPathResult(null);
        st.setPathSel([]);
    }, []);

    // ============ Списки доменов для модалок ============
    const allDomainsList = useMemo(
        () =>
            nodes
                .filter((n) => n.data.nodeType === 'domain')
                .map((n) => ({ id: n.id, domainId: n.data.domainId })),
        [nodes]
    );

    const visibleDomainsList = useMemo(
        () =>
            visibleNodes
                .filter((n) => n.data.nodeType === 'domain')
                .map((n) => ({ id: n.id, domainId: n.data.domainId })),
        [visibleNodes]
    );

    const bookmarks = useGraphStore((s) => s.bookmarks);

    const bookmarkedDomainsList = useMemo(
        () =>
            nodes
                .filter((n) => bookmarks.has(n.id) && n.data.nodeType === 'domain')
                .map((n) => ({ id: n.id, domainId: n.data.domainId })),
        [nodes, bookmarks]
    );

    const entityIndex = useMemo(() => buildEntityIndex(GRAPH_DATA.entities || []), []);

    // ============ activeFiltersCount ============
    const filters = useGraphStore((s) => s.filters);
    const namespaceFilter = useGraphStore((s) => s.namespaceFilter);
    const tagFilters = useGraphStore((s) => s.tagFilters);
    const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
    const bookmarksOnly = useGraphStore((s) => s.bookmarksOnly);
    const onlyInvalid = useGraphStore((s) => s.onlyInvalid);
    const hiddenNodeIds = useGraphStore((s) => s.hiddenNodeIds);
    const cycleHighlight = useGraphStore((s) => s.cycleHighlight);

    const activeFiltersCount = useMemo(() => {
        let c = 0;
        if (!filters.domain) c++;
        if (!filters.missing) c++;
        if (!filters.broken) c++;
        if (!filters.linkage) c++;
        if (!filters.fqid) c++;
        if (namespaceFilter.trim()) c++;
        if (tagFilters.size > 0) c++;
        if (isolatedOnly) c++;
        if (bookmarksOnly) c++;
        if (onlyInvalid) c++;
        if (hiddenNodeIds.size > 0) c++;
        return c;
    }, [
        filters,
        namespaceFilter,
        tagFilters,
        isolatedOnly,
        bookmarksOnly,
        onlyInvalid,
        hiddenNodeIds
    ]);

    useEffect(() => {
        const diff = GRAPH_DATA.cacheDiff;
        if (!diff) return;
        if (!diff.previousFetchedAt || !diff.currentFetchedAt) return;

        const total =
            diff.added.length + diff.removed.length + diff.changed.length;
        if (total === 0) return;

        const serverKey = REMOTE_INFO?.server || null;
        let ackedAt: string | null = null;
        try {
            ackedAt = localStorage.getItem(
                `dg-whatsnew-ack:${serverKey || "__local__"}`,
            );
        } catch {
            ackedAt = null;
        }

        if (ackedAt === diff.currentFetchedAt) return;
        // уже видел более свежий (после откатов кэша)
        if (ackedAt && ackedAt >= diff.currentFetchedAt) return;

        useGraphStore.getState().setWhatsNewOpen(true);
    }, []);

    // Семантические изменения модели (например, удаление сущности внутри
    // домена) не попадают в cacheDiff — проверяем их отдельно.
    useEffect(() => {
        let cancelled = false;
        fetch("/api/model/diff")
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (cancelled || !data?.diff) return;
                if (semanticDiffTotal(data.diff) === 0) return;
                const serverKey = REMOTE_INFO?.server || null;
                const fp = semanticDiffFingerprint(data.diff);
                let acked: string | null = null;
                try {
                    acked = localStorage.getItem(
                        `dg-whatsnew-ack-model:${serverKey || "__local__"}`,
                    );
                } catch {
                    acked = null;
                }
                if (acked === fp) return;
                useGraphStore.getState().setWhatsNewOpen(true);
            })
            .catch(() => { /* ignore */ });
        return () => {
            cancelled = true;
        };
    }, []);

    // ============ Рендер ============
    return (
        <div className="app">
            <Sidebar
                healthMap={healthMap}
                cyclesCount={cyclesInfo.sccs.length}
                cacheDiff={GRAPH_DATA.cacheDiff || null}
                onFitView={() => {
                    const rf = useGraphStore.getState().rfInstance;
                    if (rf) {
                        try {
                            rf.fitView({ duration: 500, padding: 0.15 });
                        } catch { }
                    }
                }}
                onExportStats={exportsApi.exportStats}
            />

            <main className="main">
                <Toolbar
                    counts={counts}
                    visibleNodesCount={visibleNodes.length}
                    visibleEdgesCount={visibleEdges.length}
                    totalNodesCount={nodes.length}
                    totalEdgesCount={edges.length}
                    activeFiltersCount={activeFiltersCount}
                    remoteInfo={REMOTE_INFO}
                    cycleHighlight={cycleHighlight}
                    ruleViolationsCount={ruleViolations.length}
                    onFindCycles={() => document.dispatchEvent(new CustomEvent(EVT_FIND_CYCLES))}
                    onStartPathFinder={() => {
                        const st = useGraphStore.getState();
                        st.setPathMode({ anchorId: null });
                        st.setPathSel([]);
                        st.setPathResult(null);
                    }}
                    onOpenTopo={() => useGraphStore.getState().setTopoOpen(true)}
                    onOpenLearningPath={() => useGraphStore.getState().setLearningPathOpen(true)}
                    onOpenRules={() => useGraphStore.getState().setRulesOpen(true)}
                    onOpenEntityHierarchy={() => {
                        const st = useGraphStore.getState();
                        st.setEntityHierarchyInitialKey(null);
                        st.setEntityHierarchyOpen(true);
                    }}
                    onOpenValidation={() => useGraphStore.getState().setValidationOpen(true)}
                    onExportJSON={exportsApi.exportJSON}
                    onExportMarkdown={exportsApi.exportMarkdown}
                    onExportPNG={exportsApi.exportPNGFile}
                    onExportMermaid={exportsApi.exportMermaidFile}
                    onSaveSnapshot={snapshots.save}
                    onLoadSnapshot={snapshots.load}
                    onClearSnapshot={snapshots.clear}
                    onSnapshotUpload={snapshots.upload}
                    onApplyLayout={relayout}
                    onResetAll={handleResetAll}
                    onRelayout={relayout}
                    onShowToast={() => setToastVisible(true)}
                    cacheDiff={GRAPH_DATA.cacheDiff || null}
                />

                <GraphArea
                    visibleNodes={visibleNodes}
                    visibleEdges={visibleEdges}
                    displayEdgesForRender={displayEdgesForRender}
                    perfMode={perfMode}
                    heatmapValues={heatmapValues}
                    interactions={interactions}
                    entities={GRAPH_DATA.entities || []}
                    entityIndex={entityIndex}
                    ruleViolations={ruleViolations}
                    onOpenEntityHierarchy={(key) => {
                        const st = useGraphStore.getState();
                        st.setEntityHierarchyInitialKey(key);
                        st.setEntityHierarchyOpen(true);
                    }}
                    onResetAll={handleResetAll}
                    healthMap={healthMap}
                />
            </main>

            <AppModals
                commands={commands}
                entities={GRAPH_DATA.entities || []}
                allDomains={allDomainsList}
                visibleDomains={visibleDomainsList}
                bookmarkedDomains={bookmarkedDomainsList}
                ruleViolations={ruleViolations}
                onStartTour={startTour}
                onContextAction={interactions.handleContextAction}
                remoteInfo={REMOTE_INFO}
                refreshCommand={REFRESH_COMMAND}
                toastVisible={toastVisible}
                onToastClose={useCallback(() => setToastVisible(false), [])}
                showDontShowAgain={!!CACHE_TOAST_KEY}
                dontShowCacheToast={dontShowCacheToast}
                onDontShowCacheToastChange={handleDontShowCacheToast}
                cacheDiff={GRAPH_DATA.cacheDiff || null}
            />

            {showModelLoader && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        zIndex: 99999,
                        background: "rgba(10, 15, 26, 0.85)",
                        backdropFilter: "blur(4px)",
                        WebkitBackdropFilter: "blur(4px)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 16,
                        color: "var(--text-200, #e2e8f0)",
                        fontFamily: "system-ui, -apple-system, sans-serif",
                    }}
                >
                    <div
                        style={{
                            width: 48,
                            height: 48,
                            border: "3px solid rgba(99, 102, 241, 0.2)",
                            borderTopColor: "var(--accent, #6366f1)",
                            borderRadius: "50%",
                            animation: "dg-spin 0.9s linear infinite",
                        }}
                    />
                    <div style={{ fontSize: 14 }}>Загрузка модели доменов…</div>
                    <div
                        style={{
                            fontSize: 11,
                            color: "var(--text-500, #64748b)",
                            textAlign: "center",
                            maxWidth: 320,
                        }}
                    >
                        Индексирование сущностей, связей и правил. Обычно занимает
                        1–2 секунды.
                    </div>
                    <style>{`@keyframes dg-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
                </div>
            )}
        </div>
    );
}
import {
    useCallback, useEffect, useMemo, useRef, useState, type FC,
} from 'react';
import ReactFlow, {
    Background, Controls, MiniMap, MarkerType,
    ReactFlowProvider, useReactFlow,
    type Node, type Edge, type Connection, type NodeChange,
} from 'reactflow';

import { useEditorStore } from '../store/editor-store';
import { buildGraph, entityMatchesSearch, type BuiltEdge } from './graph-builder';
import { layoutGraph, NODE_WIDTH, NODE_HEIGHT } from './layout';
import { EntityNode } from './EntityNode';
import { LinkageEdge } from './LinkageEdge';
import { InheritanceEdge } from './InheritanceEdge';
import { GraphToolbar } from './GraphToolbar';
import { AddLinkageModal } from '../sections/linkages/AddLinkageModal';
import type {
    GraphFilterOptions, GraphLayer, LinkageEdgeData, InheritanceEdgeData, TransitiveEdgeData,
} from './types';
import { MixinEdge } from './MixinEdge';
import { TransitiveEdge } from './TransitiveEdge';

const NODE_TYPES = { entity: EntityNode };
const EDGE_TYPES = {
    linkage: LinkageEdge,
    inheritance: InheritanceEdge,
    mixin: MixinEdge,
    transitive: TransitiveEdge,
};

const ALL_LAYERS: GraphLayer[] = ['linkages', 'inheritance', 'mixins', 'transitive'];
const ALL_LINKAGE_TYPES = ['1_1', '1_n', 'n_n'];

const KIND_LABEL: Record<GraphLayer, string> = {
    linkages: 'Связь',
    inheritance: 'Наследование',
    mixins: 'Примесь',
    transitive: 'Транзитивная',
};

const DomainGraphInner: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const currentDomainId = schema.metadata.id.toLowerCase();

    const [filter, setFilter] = useState<GraphFilterOptions>({
        layers: new Set<GraphLayer>(ALL_LAYERS),
        search: '',
        linkageTypes: new Set<string>(ALL_LINKAGE_TYPES),
        focusFqid: null,
    });
    const [direction, setDirection] = useState<'LR' | 'TB'>('LR');
    const [selectedFqid, setSelectedFqid] = useState<string | null>(null);

    const [pendingConnection, setPendingConnection] = useState<{
        sourceFqid: string;
        targetFqid: string;
    } | null>(null);

    // ============ Build + layout (P15: разделены с выделением/поиском) ============
    // Построение графа и dagre-layout — только при структурных изменениях.
    // Поиск (dimmed) и выделение узла — дешёвый map без перестроения;
    // перетаскивание узлов сохраняется между выделениями/поиском.
    const built = useMemo(
        () => buildGraph(schema, modelIndex, { ...filter, search: '' }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [schema, modelIndex, filter.layers, filter.linkageTypes, filter.focusFqid],
    );

    const positions = useMemo(
        () => layoutGraph(built.nodes, built.edges, direction).positions,
        [built, direction],
    );

    const [dragPositions, setDragPositions] = useState<Map<string, { x: number; y: number }>>(() => new Map());
    useEffect(() => {
        // Структурное перестроение/смена направления — layout заново.
        setDragPositions(new Map());
    }, [built, direction]);

    const handleNodesChange = useCallback((changes: NodeChange[]) => {
        setDragPositions((prev) => {
            let next: Map<string, { x: number; y: number }> | null = null;
            for (const ch of changes) {
                if (ch.type === 'position' && ch.position) {
                    if (!next) next = new Map(prev);
                    next.set(ch.id, ch.position);
                }
            }
            return next ?? prev;
        });
    }, []);

    const baseNodes = useMemo(() => built.nodes.map((n): Node => ({
        id: n.id,
        type: 'entity',
        position: dragPositions.get(n.id) ?? positions[n.id] ?? { x: 0, y: 0 },
        // Явные размеры — условие корректной виртуализации
        // (onlyRenderVisibleElements) на больших графах.
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        data: n.data,
        selected: false,
    })), [built, positions, dragPositions]);

    const searchQ = filter.search.trim().toLowerCase();
    const nodes = useMemo(() => baseNodes.map((n) => {
        const selected = n.id === selectedFqid;
        const d = n.data as { name: string; entityId: string; dimmed?: boolean };
        const dimmed = !!searchQ && !entityMatchesSearch(n.id, d.name, d.entityId, searchQ);
        const data = dimmed === !!d.dimmed ? n.data : { ...n.data, dimmed };
        // Сохраняем идентичность неизменённых узлов — ReactFlow не ререндерит их.
        if (selected === n.selected && data === n.data) return n;
        return { ...n, selected, data };
    }), [baseNodes, selectedFqid, searchQ]);

    const edges = useMemo(() => {
        const rfEdges: Edge[] = built.edges.map((e) => {
            const isUndirected =
                e.data.kind === 'linkage' && (e.data as LinkageEdgeData).undirected;
            return {
                id: e.id,
                source: e.source,
                target: e.target,
                type:
                    e.kind === 'linkages'
                        ? 'linkage'
                        : e.kind === 'inheritance'
                            ? 'inheritance'
                            : e.kind === 'mixins'
                                ? 'mixin'
                                : 'transitive',
                data: e.data,
                interactionWidth: 24,
                markerEnd: {
                    type: MarkerType.ArrowClosed,
                    width: 14,
                    height: 14,
                    color:
                        e.kind === 'inheritance'
                            ? 'var(--accent)'
                            : e.kind === 'mixins'
                                ? 'var(--success)'
                                : 'var(--border-hover)',
                },
                markerStart: isUndirected
                    ? {
                        type: MarkerType.ArrowClosed,
                        width: 14,
                        height: 14,
                        color: 'var(--border-hover)',
                    }
                    : undefined,
            };
        });

        return rfEdges;
    }, [built]);

    // ============ Навигация ============
    // Карта — отдельный режим редактора: переход в секцию должен ещё и
    // переключить режим «Карта» → «Конструктор» (событие слушает YamlViewerModal).
    const showSections = () => window.dispatchEvent(new Event('constructor:show-sections'));

    const openEntity = useCallback((fqid: string) => {
        const domain = fqid.split('/')[0] ?? '';
        if (domain !== currentDomainId) return;
        const entityId = fqid.split('/').slice(1).join('/');
        select(`entity:${entityId}`);
        setActiveTab('entities');
        showSections();
    }, [select, setActiveTab, currentDomainId]);

    const openEdge = useCallback((e: BuiltEdge) => {
        if (e.kind === 'linkages') {
            select(`linkage:${(e.data as LinkageEdgeData).id}`);
            setActiveTab('linkages');
        } else if (e.kind === 'inheritance') {
            const d = e.data as InheritanceEdgeData;
            const childDomain = d.childFqid.split('/')[0];
            openEntity(childDomain === currentDomainId ? d.childFqid : d.parentFqid);
            return;
        } else if (e.kind === 'mixins') {
            select(`mixin:${e.id.slice('mixin:'.length)}`);
            setActiveTab('mixins');
        } else {
            select(`transitive:${(e.data as TransitiveEdgeData).transitiveId}`);
            setActiveTab('transitiveLinkages');
        }
        showSections();
    }, [select, setActiveTab, openEntity, currentDomainId]);

    const handleNodeClick = useCallback((_: any, node: Node) => {
        setSelectedFqid(node.id);
    }, []);

    const handleNodeDoubleClick = useCallback((_: any, node: Node) => {
        openEntity(node.id);
    }, [openEntity]);

    const handleEdgeClick = useCallback((_: any, edge: Edge) => {
        const e = built.edges.find((x) => x.id === edge.id);
        if (e) openEdge(e);
    }, [built, openEdge]);

    // Клик по подписи ребра (EdgeLabelRenderer живёт вне SVG-ребра).
    useEffect(() => {
        const h = (ev: Event) => {
            const id = (ev as CustomEvent<string>).detail;
            const e = built.edges.find((x) => x.id === id);
            if (e) openEdge(e);
        };
        window.addEventListener('graph:edge-click', h);
        return () => window.removeEventListener('graph:edge-click', h);
    }, [built, openEdge]);

    // ============ Drag-to-create-link ============
    const handleConnect = useCallback((connection: Connection) => {
        if (!connection.source || !connection.target) return;
        if (connection.source === connection.target) return;
        setPendingConnection({
            sourceFqid: connection.source,
            targetFqid: connection.target,
        });
    }, []);

    /** FQID узла → значение side1/side2: свой домен — локальный ID, чужой — FQID. */
    const fqidToSideRef = useCallback(
        (fqid: string): string => {
            const node = nodes.find((n) => n.id === fqid);
            if (!node) return fqid;
            const domain = fqid.split('/')[0] ?? '';
            return domain === currentDomainId
                ? (node.data.entityId as string)
                : fqid;
        },
        [nodes, currentDomainId],
    );

    // ============ Центрирование ============
    const rfInstance = useReactFlow();
    const handleResetView = useCallback(() => {
        rfInstance.fitView({ padding: 0.15, duration: 300 });
    }, [rfInstance]);

    const centerOnNode = useCallback((fqid: string) => {
        const n = nodes.find((x) => x.id === fqid);
        if (!n) return;
        rfInstance.setCenter(
            n.position.x + NODE_WIDTH / 2,
            n.position.y + NODE_HEIGHT / 2,
            { zoom: 1, duration: 300 },
        );
    }, [nodes, rfInstance]);

    const didInitialFit = useRef(false);
    useEffect(() => {
        if (didInitialFit.current) return;
        if (nodes.length === 0) return;
        didInitialFit.current = true;
        requestAnimationFrame(() => rfInstance.fitView({ padding: 0.15 }));
    }, [nodes.length, rfInstance]);

    useEffect(() => {
        if (!didInitialFit.current) return;
        // Даём ReactFlow применить новые позиции узлов после перестроения.
        const t = setTimeout(() => rfInstance.fitView({ padding: 0.15, duration: 250 }), 60);
        return () => clearTimeout(t);
    }, [direction, filter.focusFqid]); // eslint-disable-line react-hooks/exhaustive-deps

    // ============ Панель выбранного узла ============
    const selectedNode = selectedFqid ? nodes.find((n) => n.id === selectedFqid) : null;
    const selectedEdges = useMemo(
        () => (selectedFqid ? built.edges.filter((e) => e.source === selectedFqid || e.target === selectedFqid) : []),
        [built, selectedFqid],
    );
    const nameOf = (fqid: string) =>
        nodes.find((n) => n.id === fqid)?.data.name ?? fqid.split('/').pop() ?? fqid;

    const edgeLabel = (e: BuiltEdge, outgoing: boolean): string => {
        if (e.kind === 'linkages') {
            const d = e.data as LinkageEdgeData;
            return d.nameFrom?.side1 ?? d.name ?? d.id;
        }
        if (e.kind === 'mixins') return e.id.slice('mixin:'.length);
        if (e.kind === 'transitive') return (e.data as TransitiveEdgeData).transitiveId;
        // Ребро наследования: родитель → наследник.
        return outgoing ? 'наследник' : 'родитель';
    };

    return (
        <div className="dc-graph-root">
            <GraphToolbar
                filter={filter}
                onFilterChange={setFilter}
                onResetView={handleResetView}
                direction={direction}
                onDirectionChange={setDirection}
                stats={{ nodes: nodes.length, edges: edges.length }}
                focusName={filter.focusFqid ? nameOf(filter.focusFqid) : null}
                onClearFocus={() => setFilter({ ...filter, focusFqid: null })}
            />

            <div className="dc-graph-canvas">
                <ReactFlow
                    nodes={nodes}
                    edges={edges}
                    nodeTypes={NODE_TYPES}
                    edgeTypes={EDGE_TYPES}
                    onNodesChange={handleNodesChange}
                    onNodeClick={handleNodeClick}
                    onNodeDoubleClick={handleNodeDoubleClick}
                    onEdgeClick={handleEdgeClick}
                    onPaneClick={() => setSelectedFqid(null)}
                    onConnect={handleConnect}
                    isValidConnection={(c) => c.source !== c.target}
                    connectionLineStyle={{
                        stroke: 'var(--accent)',
                        strokeWidth: 2,
                        strokeDasharray: '5 4',
                    }}
                    nodesConnectable
                    nodesDraggable
                    elementsSelectable
                    deleteKeyCode={null}
                    proOptions={{ hideAttribution: true }}
                    minZoom={0.15}
                    maxZoom={2}
                    // Виртуализация на больших графах (размеры узлов заданы выше).
                    onlyRenderVisibleElements={nodes.length > 150 || edges.length > 250}
                    fitView
                    fitViewOptions={{ padding: 0.15 }}
                >
                    <Background gap={24} size={1.2} color="var(--graph-dots)" />
                    <Controls showInteractive={false} />
                    <MiniMap
                        pannable
                        zoomable
                        nodeColor={() => 'var(--bg-700)'}
                        maskColor="rgba(0,0,0,0.5)"
                        style={{ background: 'var(--bg-800)', border: '1px solid var(--border)' }}
                    />
                </ReactFlow>

                {/* ── Легенда ── */}
                <div className="dc-graph-legend">
                    <span><i className="dc-graph-legend__line" style={{ background: 'var(--border-hover)' }} /> связь</span>
                    <span><i className="dc-graph-legend__line" style={{ background: 'var(--accent)', backgroundImage: 'repeating-linear-gradient(90deg, var(--accent) 0 3px, transparent 3px 6px)' }} /> наследование</span>
                    <span><i className="dc-graph-legend__line" style={{ background: 'var(--success)', backgroundImage: 'repeating-linear-gradient(90deg, var(--success) 0 8px, transparent 8px 12px)' }} /> примесь</span>
                    <span><i className="dc-graph-legend__line" style={{ background: 'var(--text-500)', backgroundImage: 'repeating-linear-gradient(90deg, var(--text-500) 0 2px, transparent 2px 6px)' }} /> транзитивная</span>
                    <span className="dc-graph-legend__hint">клик по ребру или подписи — открыть элемент · двойной клик по узлу — сущность · клик по соединению в панели — перейти к узлу · перетяните между узлами — новая связь</span>
                </div>

                {/* ── Панель узла ── */}
                {selectedNode && (
                    <div className="dc-graph-panel">
                        <div className="dc-graph-panel__head">
                            <b>{selectedNode.data.name}</b>
                            <button className="dc-graph-panel__close" onClick={() => setSelectedFqid(null)} title="Закрыть">×</button>
                        </div>
                        <code className="dc-graph-panel__fqid">{selectedNode.data.fqid}</code>
                        <div className="dc-graph-panel__meta">
                            <span className="dc-graph-node__badge">{selectedNode.data.attributeCount} атр.</span>
                            {selectedNode.data.kind === 'external' && (
                                <span className="dc-graph-node__badge dc-graph-node__badge--external">внешняя</span>
                            )}
                            {selectedNode.data.inherits && (
                                <span className="dc-graph-node__badge" title={selectedNode.data.inherits}>↳ наследует</span>
                            )}
                        </div>
                        <div className="dc-graph-panel__actions">
                            {selectedNode.data.kind === 'own' && (
                                <button className="dc-btn dc-btn--primary" onClick={() => openEntity(selectedNode.id)}>
                                    Открыть сущность →
                                </button>
                            )}
                            <button
                                className="dc-btn"
                                onClick={() => setFilter({
                                    ...filter,
                                    focusFqid: filter.focusFqid === selectedNode.id ? null : selectedNode.id,
                                })}
                            >
                                {filter.focusFqid === selectedNode.id ? '⌖ Сбросить фокус' : '⌖ Фокус на соседях'}
                            </button>
                        </div>
                        {selectedEdges.length > 0 && (
                            <div className="dc-graph-panel__edges">
                                <div className="dc-graph-panel__subtitle">Соединения ({selectedEdges.length})</div>
                                {selectedEdges.map((e) => {
                                    const other = e.source === selectedFqid ? e.target : e.source;
                                    const outgoing = e.source === selectedFqid;
                                    return (
                                        <div
                                            key={e.id}
                                            className="dc-graph-panel__edge"
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => { setSelectedFqid(other); centerOnNode(other); }}
                                            onKeyDown={(ev) => { if (ev.key === 'Enter') { setSelectedFqid(other); centerOnNode(other); } }}
                                            title={`${KIND_LABEL[e.kind]} · перейти к узлу на карте`}
                                        >
                                            <span className="dc-graph-panel__edgemain">
                                                <span className="dc-graph-panel__edgekind" data-kind={e.kind}>{KIND_LABEL[e.kind]}</span>
                                                <span className="dc-graph-panel__edgename" title={edgeLabel(e, outgoing)}>
                                                    <i className="dc-graph-panel__edgearrow">{outgoing ? '→' : '←'}</i>
                                                    {edgeLabel(e, outgoing)}
                                                </span>
                                                {e.kind === 'linkages' && (
                                                    <span className="dc-graph-panel__edgetype">
                                                        {(e.data as LinkageEdgeData).type === '1_1' ? '1–1' : (e.data as LinkageEdgeData).type === '1_n' ? '1–N' : 'N–N'}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="dc-graph-panel__edgeother" title={other}>◈ {nameOf(other)}</span>
                                            <button
                                                className="dc-graph-panel__edgeopen"
                                                title="Открыть элемент в секции"
                                                onClick={(ev) => { ev.stopPropagation(); openEdge(e); }}
                                            >↗</button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {nodes.length === 0 && (
                    <div className="dc-graph-empty">
                        <p>Нет элементов для отображения.</p>
                        <p className="dc-muted">Включите слои выше или сбросьте фокус.</p>
                    </div>
                )}
            </div>

            <AddLinkageModal
                open={!!pendingConnection}
                onClose={() => setPendingConnection(null)}
                presetSide1={pendingConnection ? fqidToSideRef(pendingConnection.sourceFqid) : undefined}
                presetSide2={pendingConnection ? fqidToSideRef(pendingConnection.targetFqid) : undefined}
                onCreated={(id) => {
                    setPendingConnection(null);
                    select(`linkage:${id}`);
                    setActiveTab('linkages');
                }}
                onOpenLinkage={(id) => {
                    setPendingConnection(null);
                    select(`linkage:${id}`);
                    setActiveTab('linkages');
                }}
            />
        </div>
    );
};

export const DomainGraph: FC = () => (
    <ReactFlowProvider>
        <DomainGraphInner />
    </ReactFlowProvider>
);

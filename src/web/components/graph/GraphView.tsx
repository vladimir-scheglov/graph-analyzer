import React, { useEffect, useMemo, useState } from 'react';
import ReactFlow, {
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    ReactFlowProvider,
    useReactFlow,
    useStore,
    NodeTypes
} from 'reactflow';
import { useGraphStore } from '../../state/useGraphStore';
import { DomainNode } from './DomainNode';
import { GroupsOverlay } from './GroupsOverlay';
import { Panel } from 'reactflow';
import { GraphLegend } from './GraphLegend';

const nodeTypes: NodeTypes = { domainNode: DomainNode };

// ============ Внутренний компонент — получает доступ к useReactFlow ============

interface GraphViewInnerProps {
    nodes: any[];
    edges: any[];
    onNodesChange: (changes: any) => void;
    onEdgesChange: (changes: any) => void;
    onNodeClick: (e: React.MouseEvent, node: any) => void;
    onNodeDoubleClick: (e: React.MouseEvent, node: any) => void;
    onNodeContextMenu: (e: React.MouseEvent, node: any) => void;
    onNodeMouseEnter: (e: React.MouseEvent, node: any) => void;
    onNodeMouseLeave: () => void;
    onEdgeClick: (e: React.MouseEvent, edge: any) => void;
    onEdgeMouseEnter: (e: React.MouseEvent, edge: any) => void;
    onEdgeMouseLeave: () => void;
    onPaneClick: () => void;
    onPaneContextMenu: (e: React.MouseEvent) => void;
    showGroups: boolean;
    clusterBoxes: any[];
    perfMode: boolean;
}

const GraphViewInner = React.memo(function GraphViewInner(props: GraphViewInnerProps) {
    const rf = useReactFlow();
    const setRfInstance = useGraphStore((s) => s.setRfInstance);
    const pendingCenterNodeId = useGraphStore((s) => s.pendingCenterNodeId);
    // Центрирование уже выполнено в этом маунте: fitView prop должен остаться
    // выключенным. ReactFlow синхронизирует prop в store.fitViewOnInit, и при
    // монтировании узлов (виртуализация!) отложенный initial-fit срабатывает
    // после сброса pending — перебивая центрирование вписыванием всего графа.
    const [centeredOnce, setCenteredOnce] = useState(false);

    useEffect(() => {
        setRfInstance(rf);
    }, [rf, setRfInstance]);

    // Центрирование по запросу из списка доменов («Показать на графе»).
    // Пока запрос активен, первичный fitView отключён — иначе вписывание
    // всего графа перебивает центрирование на выбранном домене.
    useEffect(() => {
        if (!pendingCenterNodeId) return;
        const node = props.nodes.find((n: any) => n.id === pendingCenterNodeId);
        if (!node) {
            useGraphStore.getState().setPendingCenterNodeId(null);
            setCenteredOnce(true);
            try { rf.fitView({ padding: 0.2 }); } catch { /* ignore */ }
            return;
        }
        // Даём ReactFlow измерить узлы и применить позиции.
        const t = setTimeout(() => {
            const st = useGraphStore.getState();
            const w = st.compact ? 42 : 300;
            const h = st.compact ? 42 : 88;
            try {
                rf.setCenter(node.position.x + w / 2, node.position.y + h / 2, {
                    zoom: 1.2,
                    duration: 500,
                });
            } catch { /* ignore */ }
            st.setPendingCenterNodeId(null);
            setCenteredOnce(true);
        }, 300);
        return () => clearTimeout(t);
    }, [pendingCenterNodeId, props.nodes, rf]);

    // При zoom < 0.5 — скрывать подписи рёбер
    const zoomClass = useStore((s) => (s.transform[2] < 0.5 ? 'hide' : 'show'));

    useEffect(() => {
        const el = document.querySelector('.graph-container');
        if (!el) return;
        el.classList.toggle('hide-labels', zoomClass === 'hide');
    }, [zoomClass]);

    // Класс perf-mode
    useEffect(() => {
        const el = document.querySelector('.graph-container');
        if (!el) return;
        el.classList.toggle('perf-mode', !!props.perfMode);
    }, [props.perfMode]);

    // Режим линий — настройка «Вид → Линии связей» (persist в localStorage).
    const edgeLineMode = useGraphStore((s) => s.edgeLineMode);
    const defaultEdgeOptions = useMemo(
        () => ({
            type: edgeLineMode === 'bezier' ? 'default' : edgeLineMode,
            animated: false
        }),
        [edgeLineMode]
    );

    return (
        <ReactFlow
            nodes={props.nodes}
            edges={props.edges}
            onNodesChange={props.onNodesChange}
            onEdgesChange={props.onEdgesChange}
            onEdgeClick={props.onEdgeClick}
            nodeTypes={nodeTypes}
            onNodeClick={props.onNodeClick}
            onNodeDoubleClick={props.onNodeDoubleClick}
            onNodeContextMenu={props.onNodeContextMenu}
            onNodeMouseEnter={props.onNodeMouseEnter}
            onNodeMouseLeave={props.onNodeMouseLeave}
            onEdgeMouseEnter={props.onEdgeMouseEnter}
            onEdgeMouseLeave={props.onEdgeMouseLeave}
            onPaneClick={props.onPaneClick}
            onPaneContextMenu={props.onPaneContextMenu}
            fitView={!pendingCenterNodeId && !centeredOnce}
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.05}
            maxZoom={4}
            proOptions={{ hideAttribution: true }}
            nodesDraggable
            nodesConnectable={false}
            elementsSelectable
            // Виртуализация на больших графах: узлы имеют явные width/height
            // (layout.ts), поэтому отсечение невидимых корректно. На малых
            // графах оставляем полный рендер — накладных расходов нет.
            onlyRenderVisibleElements={props.perfMode}
            defaultEdgeOptions={defaultEdgeOptions}
        >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--graph-dots)" />
            <Controls position="bottom-left" />
            <MiniMap
                position="bottom-right"
                nodeColor={(n: any) => {
                    const t = n.data && n.data.nodeType;
                    if (t === 'missing') return '#f59e0b';
                    if (t === 'broken') return '#ef4444';
                    return '#10b981';
                }}
                maskColor="rgba(10,14,26,0.7)"
                style={{ width: 180, height: 130 }}
            />
            <Panel position="top-right" style={{ margin: 8 }}>
                <GraphLegend />
            </Panel>
            {props.showGroups && props.clusterBoxes.length > 0 && (
                <GroupsOverlay boxes={props.clusterBoxes} />
            )}
        </ReactFlow>
    );
});

// ============ Обёртка с провайдером ============

export interface GraphViewProps extends Omit<GraphViewInnerProps, 'showGroups' | 'clusterBoxes' | 'perfMode'> {
    showGroups: boolean;
    clusterBoxes: any[];
    perfMode: boolean;
}

export function GraphView(props: GraphViewProps) {
    return (
        <ReactFlowProvider>
            <GraphViewInner {...props} />
        </ReactFlowProvider>
    );
}
import { memo } from 'react';
import {
    BaseEdge, EdgeLabelRenderer, getBezierPath,
    type EdgeProps,
} from 'reactflow';
import type { LinkageEdgeData } from './types';

export const LinkageEdge = memo(function LinkageEdge(props: EdgeProps<LinkageEdgeData>) {
    const {
        id, sourceX, sourceY, targetX, targetY,
        sourcePosition, targetPosition, data, markerEnd, selected,
    } = props;

    if (!data) return null;

    const isUndirected = !!data.undirected;

    const [path, labelX, labelY] = getBezierPath({
        sourceX, sourceY, targetX, targetY,
        sourcePosition, targetPosition,
        curvature: 0.25,
    });

    const color = data.color ? `var(--${data.color})` : 'var(--border-hover)';
    const strokeDash = isUndirected ? '6 4' : undefined;
    const width = selected ? 2.5 : 1.5;

    return (
        <>
            <BaseEdge
                id={id}
                path={path}
                markerEnd={isUndirected ? undefined : markerEnd}
                markerStart={isUndirected ? markerEnd : undefined}
                style={{ stroke: color, strokeWidth: width, strokeDasharray: strokeDash }}
            />
            <EdgeLabelRenderer>
                <div
                    className="dc-graph-edge-label nodrag nopan"
                    style={{
                        transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
                        pointerEvents: 'all',
                        cursor: 'pointer',
                    }}
                    title={`${data.name ?? data.id} · ${data.type}${data.undirected ? ' · ненаправленная' : ''}\nКлик — открыть связь`}
                    onClick={(e) => {
                        e.stopPropagation();
                        window.dispatchEvent(new CustomEvent('graph:edge-click', { detail: id }));
                    }}
                >
                    <span className="dc-graph-edge-label__type">
                        {data.type === '1_1' ? '1–1' : data.type === '1_n' ? '1–N' : 'N–N'}
                    </span>
                    {data.nameFrom?.side1 ?? data.name ?? data.id}
                </div>
            </EdgeLabelRenderer>
        </>
    );
});
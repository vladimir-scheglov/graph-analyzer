// Прямой импорт реального пакета: "dagre" — esbuild-алиас, node:test его не резолвит.
import dagre from "@dagrejs/dagre";

/** Общая раскладка графов для модалок «Граф сущностей» / «Граф views» (M5/M12). */

export interface GraphLayoutOpts {
    nodeWidth: number;
    nodeHeight: number;
    /** Расстояние между рангами dagre. */
    ranksep?: number;
    /** Базовое число итераций force (адаптивно уменьшается на больших графах). */
    forceIterations?: number;
    /** Радиус стартового кольца force. */
    forceRadius?: number;
    /** Желаемая длина ребра в force. */
    linkDistance?: number;
}

export function hueForString(s: string): number {
    let hash = 0;
    for (let i = 0; i < s.length; i++) {
        hash = (hash * 31 + s.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 360;
}

export function layoutDagre(
    nodes: any[],
    edges: any[],
    rankdir: "LR" | "TB",
    opts: GraphLayoutOpts,
): any[] {
    if (nodes.length === 0) return nodes;
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({
        rankdir,
        nodesep: 30,
        ranksep: opts.ranksep ?? 80,
        marginx: 40,
        marginy: 40,
    });
    const ids = new Set(nodes.map((n) => n.id));
    nodes.forEach((n) =>
        g.setNode(n.id, { width: opts.nodeWidth, height: opts.nodeHeight }),
    );
    edges.forEach((e) => {
        if (ids.has(e.source) && ids.has(e.target)) g.setEdge(e.source, e.target);
    });
    dagre.layout(g);
    return nodes.map((n) => {
        const pos = g.node(n.id);
        return {
            ...n,
            position: pos
                ? { x: pos.x - opts.nodeWidth / 2, y: pos.y - opts.nodeHeight / 2 }
                : { x: 0, y: 0 },
        };
    });
}

/**
 * Force-раскладка O(n²·iter). На больших графах число итераций адаптивно
 * уменьшается, чтобы не блокировать UI (M12): 200 → 100 → 60.
 */
export function layoutForce(nodes: any[], edges: any[], opts: GraphLayoutOpts): any[] {
    const n = nodes.length;
    if (n === 0) return nodes;
    const baseIter = opts.forceIterations ?? 200;
    const iterations = n > 400 ? Math.min(baseIter, 60) : n > 250 ? Math.min(baseIter, 100) : baseIter;
    const radius = opts.forceRadius ?? Math.min(900, n * 12);
    const linkDist = opts.linkDistance ?? 200;

    const pos = nodes.map((_, i) => {
        const a = (i / n) * 2 * Math.PI;
        return { x: Math.cos(a) * radius, y: Math.sin(a) * radius };
    });
    const idx = new Map<string, number>();
    nodes.forEach((nd, i) => idx.set(nd.id, i));
    const links = edges
        .map(
            (e) =>
                [idx.get(e.source), idx.get(e.target)] as [number | undefined, number | undefined],
        )
        .filter((x): x is [number, number] => x[0] != null && x[1] != null);

    for (let iter = 0; iter < iterations; iter++) {
        const fx = new Array(n).fill(0);
        const fy = new Array(n).fill(0);
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                const dx = pos[j].x - pos[i].x;
                const dy = pos[j].y - pos[i].y;
                const d2 = dx * dx + dy * dy + 0.01;
                const d = Math.sqrt(d2);
                const f = 5000 / d2;
                fx[i] -= (dx / d) * f;
                fy[i] -= (dy / d) * f;
                fx[j] += (dx / d) * f;
                fy[j] += (dy / d) * f;
            }
        }
        for (const [a, b] of links) {
            const ddx = pos[b].x - pos[a].x;
            const ddy = pos[b].y - pos[a].y;
            const dd = Math.sqrt(ddx * ddx + ddy * ddy) + 0.01;
            const ff = (dd - linkDist) * 0.02;
            fx[a] += (ddx / dd) * ff;
            fy[a] += (ddy / dd) * ff;
            fx[b] -= (ddx / dd) * ff;
            fy[b] -= (ddy / dd) * ff;
        }
        const alpha = 1 - iter / iterations;
        for (let m = 0; m < n; m++) {
            pos[m].x += fx[m] * alpha * 0.5;
            pos[m].y += fy[m] * alpha * 0.5;
        }
    }
    return nodes.map((nd, i) => ({ ...nd, position: pos[i] }));
}

export function layoutGraph(
    nodes: any[],
    edges: any[],
    layout: "LR" | "TB" | "force",
    opts: GraphLayoutOpts,
): any[] {
    if (layout === "force") return layoutForce(nodes, edges, opts);
    return layoutDagre(nodes, edges, layout, opts);
}

/** PNG/SVG-экспорт контейнера ReactFlow (html-to-image вендорен, офлайн). */
export async function exportFlowImage(
    selector: string,
    format: "png" | "svg",
    filename: string,
): Promise<void> {
    const el = document.querySelector(selector) as HTMLElement | null;
    if (!el) throw new Error("Контейнер графа не найден");
    const mod: any = await import("html-to-image");
    const bg =
        getComputedStyle(document.documentElement).getPropertyValue("--graph-bg").trim() ||
        "#0a0e1a";
    let dataUrl: string;
    if (format === "png") {
        const toPng = mod.toPng ?? mod.default?.toPng;
        if (typeof toPng !== "function") throw new Error("toPng не найден");
        dataUrl = await toPng(el, { backgroundColor: bg, pixelRatio: 2 });
    } else {
        const toSvg = mod.toSvg ?? mod.default?.toSvg;
        if (typeof toSvg !== "function") throw new Error("toSvg не найден");
        dataUrl = await toSvg(el, { backgroundColor: bg });
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${filename}-${Date.now()}.${format}`;
    a.click();
}

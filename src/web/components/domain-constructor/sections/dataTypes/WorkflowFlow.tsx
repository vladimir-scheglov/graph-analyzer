import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { createPortal } from "react-dom";
import { toast } from "../../ui/toast";
import { cx } from "../entities/ui";
import { ANY, reachableFrom, type DtRecord } from "./dt-model";
import { Seg, Spacer } from "./dt-ui";

/* ═══════════ модель ═══════════ */

interface RawNode { id: string; label: string; color: string; initial: boolean; final: boolean; hidden: boolean }
interface RawEdge { from: string; to: string }

interface PlacedNode extends RawNode { x: number; y: number; layer: number; reach: boolean; self: boolean }
interface PlacedEdge extends RawEdge { d: string; color: string; back: boolean; key: string }

interface Prefs { dir: "LR" | "TB"; gapX: number; gapY: number; curve: number }
interface Offset { dx: number; dy: number }

const KEY = "dc.dataTypes.flow";
const DEF: Prefs = { dir: "LR", gapX: 96, gapY: 30, curve: 52 };
const NW = 156;
const NH = 48;
const PAD = 30;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

const readPrefs = (): Prefs => {
    try {
        const p = JSON.parse(localStorage.getItem(KEY) || "{}");
        return {
            dir: p.dir === "TB" ? "TB" : "LR",
            gapX: clamp(Number(p.gapX) || DEF.gapX, 40, 220),
            gapY: clamp(Number(p.gapY) || DEF.gapY, 16, 140),
            curve: clamp(Number(p.curve ?? DEF.curve), 0, 100),
        };
    } catch { return DEF; }
};

/* ═══════════ раскладка ═══════════ */

interface LayoutResult { base: PlacedNode[]; real: RawEdge[]; back: Set<string>; layers: number }

function computeLayout(nodes: RawNode[], edges: RawEdge[], p: Prefs, initialId: string): LayoutResult {
    const ids = nodes.map((n) => n.id);
    const idSet = new Set(ids);
    const real = edges.filter((e) => idSet.has(e.from) && idSet.has(e.to) && e.from !== e.to);

    const out = new Map<string, string[]>();
    for (const id of ids) out.set(id, []);
    for (const e of real) out.get(e.from)!.push(e.to);

    const state = new Map<string, 0 | 1 | 2>();
    const back = new Set<string>();
    const visit = (id: string) => {
        state.set(id, 1);
        for (const to of out.get(id) ?? []) {
            const s = state.get(to) ?? 0;
            if (s === 1) back.add(`${id}>${to}`);
            else if (s === 0) visit(to);
        }
        state.set(id, 2);
    };
    for (const id of ids) if ((state.get(id) ?? 0) === 0) visit(id);

    const dag = real.filter((e) => !back.has(`${e.from}>${e.to}`));
    const dagOut = new Map<string, string[]>();
    const dagIn = new Map<string, string[]>();
    const deg = new Map<string, number>();
    for (const id of ids) { dagOut.set(id, []); dagIn.set(id, []); deg.set(id, 0); }
    for (const e of dag) {
        dagOut.get(e.from)!.push(e.to);
        dagIn.get(e.to)!.push(e.from);
        deg.set(e.to, (deg.get(e.to) ?? 0) + 1);
    }

    const layer = new Map<string, number>();
    const queue = ids.filter((id) => (deg.get(id) ?? 0) === 0);
    for (const id of queue) layer.set(id, 0);
    const left = new Map(deg);
    let qi = 0;
    while (qi < queue.length) {
        const id = queue[qi++];
        for (const to of dagOut.get(id) ?? []) {
            layer.set(to, Math.max(layer.get(to) ?? 0, (layer.get(id) ?? 0) + 1));
            left.set(to, (left.get(to) ?? 1) - 1);
            if ((left.get(to) ?? 0) === 0) queue.push(to);
        }
    }
    for (const id of ids) if (!layer.has(id)) layer.set(id, 0);

    const maxLayer = Math.max(0, ...[...layer.values()]);
    const buckets: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
    for (const id of ids) buckets[layer.get(id) ?? 0].push(id);

    const order = new Map<string, number>();
    buckets.forEach((b) => b.forEach((id, i) => order.set(id, i)));
    for (let pass = 0; pass < 3; pass++) {
        for (let L = 1; L <= maxLayer; L++) {
            const b = buckets[L];
            const bary = new Map<string, number>();
            for (const id of b) {
                const preds = (dagIn.get(id) ?? []).map((x) => order.get(x) ?? 0);
                bary.set(id, preds.length ? preds.reduce((a, c) => a + c, 0) / preds.length : (order.get(id) ?? 0));
            }
            b.sort((a, c) => (bary.get(a) ?? 0) - (bary.get(c) ?? 0));
            b.forEach((id, i) => order.set(id, i));
        }
    }

    const tallest = Math.max(1, ...buckets.map((b) => b.length));
    const spanCross = tallest * NH + (tallest - 1) * p.gapY;
    const reachSet = reachableFrom(initialId, ids, edges.map((e, i) => ({ index: i, from: e.from, to: e.to })));
    const selfSet = new Set(edges.filter((e) => e.from === e.to).map((e) => e.from));

    const base: PlacedNode[] = [];
    buckets.forEach((b, L) => {
        const cross = b.length * NH + (b.length - 1) * p.gapY;
        const offset = (spanCross - cross) / 2;
        b.forEach((id, i) => {
            const n = nodes.find((x) => x.id === id)!;
            const along = L * (NW + p.gapX);
            const cr = offset + i * (NH + p.gapY);
            base.push({
                ...n, layer: L,
                x: p.dir === "LR" ? along : cr,
                y: p.dir === "LR" ? cr : along,
                reach: reachSet.has(id) || n.initial,
                self: selfSet.has(id),
            });
        });
    });

    return { base, real, back, layers: maxLayer + 1 };
}

function routeEdges(placed: PlacedNode[], real: RawEdge[], back: Set<string>, p: Prefs): PlacedEdge[] {
    const pos = new Map(placed.map((n) => [n.id, n]));
    const k = p.curve / 100;
    const out: PlacedEdge[] = [];
    for (const e of real) {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b) continue;
        const isBack = back.has(`${e.from}>${e.to}`);
        let d: string;
        if (p.dir === "LR") {
            const x1 = a.x + NW, y1 = a.y + NH / 2;
            const x2 = b.x, y2 = b.y + NH / 2;
            if (isBack || x2 <= x1) {
                const dip = Math.max(a.y, b.y) + NH + 34 + p.gapY * 0.4;
                d = `M ${a.x + NW / 2} ${a.y + NH} C ${a.x + NW / 2} ${dip}, ${b.x + NW / 2} ${dip}, ${b.x + NW / 2} ${b.y + NH}`;
            } else {
                const dx = Math.max(28, (x2 - x1) * (0.25 + k * 0.6));
                d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
            }
        } else {
            const x1 = a.x + NW / 2, y1 = a.y + NH;
            const x2 = b.x + NW / 2, y2 = b.y;
            if (isBack || y2 <= y1) {
                const side = Math.max(a.x, b.x) + NW + 34 + p.gapX * 0.3;
                d = `M ${a.x + NW} ${a.y + NH / 2} C ${side} ${a.y + NH / 2}, ${side} ${b.y + NH / 2}, ${b.x + NW} ${b.y + NH / 2}`;
            } else {
                const dy = Math.max(24, (y2 - y1) * (0.25 + k * 0.6));
                d = `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
            }
        }
        out.push({ ...e, d, color: a.color, back: isBack, key: `${e.from}>${e.to}` });
    }
    return out;
}

/* ═══════════ компонент ═══════════ */

export const WorkflowFlow: FC<{
    record: DtRecord;
    onPick: (statusId: string) => void;
}> = ({ record, onPick }) => {
    const [prefs, setPrefs] = useState<Prefs>(readPrefs);
    const [offsets, setOffsets] = useState<Record<string, Offset>>({});
    const [view, setView] = useState({ x: PAD, y: PAD, k: 1 });
    const [hover, setHover] = useState<string | null>(null);
    const [drag, setDrag] = useState<string | null>(null);
    const [full, setFull] = useState(false);
    const [size, setSize] = useState({ w: 900, h: 400 });
    const [fitDone, setFitDone] = useState(false);

    const wrapRef = useRef<HTMLDivElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const portalRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<{
        kind: "node" | "pan"; id?: string;
        px: number; py: number; dx: number; dy: number; vx: number; vy: number; moved: boolean;
    } | null>(null);
    const kRef = useRef(1);
    const pickRef = useRef(onPick);
    kRef.current = view.k;
    pickRef.current = onPick;

    const patch = useCallback((p: Partial<Prefs>) => setPrefs((prev) => {
        const next = { ...prev, ...p };
        try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* приватный режим */ }
        return next;
    }), []);

    /* ── данные ── */
    const nodes: RawNode[] = useMemo(() => record.statuses.map((s) => ({
        id: s.id,
        label: s.name || s.id,
        color: s.color || "var(--dt-primary)",
        initial: s.id === record.initial,
        final: record.finals.includes(s.id),
        hidden: s.hidden,
    })), [record.statuses, record.initial, record.finals.join("|")]);

    const allEdges = useMemo(() => record.transitions.map((t) => ({ from: t.from, to: t.to })), [record.transitions]);
    const solid = useMemo(() => allEdges.filter((e) => e.from !== ANY && e.to !== ANY), [allEdges]);
    const wild = useMemo(() => allEdges.filter((e) => e.from === ANY || e.to === ANY), [allEdges]);

    const layout = useMemo(
        () => computeLayout(nodes, solid, prefs, record.initial),
        [nodes, solid, prefs.dir, prefs.gapX, prefs.gapY, record.initial],
    );

    const placed: PlacedNode[] = useMemo(() => layout.base.map((n) => {
        const o = offsets[n.id];
        return o ? { ...n, x: n.x + o.dx, y: n.y + o.dy } : n;
    }), [layout.base, offsets]);

    const drawn = useMemo(
        () => routeEdges(placed, layout.real, layout.back, prefs),
        [placed, layout.real, layout.back, prefs],
    );

    const bounds = useMemo(() => {
        if (!placed.length) return { x: 0, y: 0, w: NW, h: NH };
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const n of placed) {
            minX = Math.min(minX, n.x); minY = Math.min(minY, n.y);
            maxX = Math.max(maxX, n.x + NW); maxY = Math.max(maxY, n.y + NH);
        }
        return { x: minX, y: minY, w: maxX - minX, h: maxY - minY + 74 };
    }, [placed]);

    const wildPos = useMemo(() => {
        if (!wild.length || !placed.length) return null;
        return { x: bounds.x + bounds.w / 2 - NW / 2, y: bounds.y + bounds.h - 20 };
    }, [wild.length, placed.length, bounds]);

    const contentBounds = useMemo(() => {
        if (!wildPos) return bounds;
        const x = Math.min(bounds.x, wildPos.x);
        return {
            x,
            y: bounds.y,
            w: Math.max(bounds.x + bounds.w, wildPos.x + NW) - x,
            h: wildPos.y + NH - bounds.y + 10,
        };
    }, [bounds, wildPos]);

    const wildEdges = useMemo(() => {
        if (!wildPos) return [];
        const pos = new Map(placed.map((n) => [n.id, n]));
        const wx = wildPos.x + NW / 2;
        const wy = wildPos.y;
        const out: Array<{ key: string; d: string; to: string }> = [];
        wild.forEach((e, i) => {
            if (e.from === ANY) {
                const b = pos.get(e.to);
                if (!b) return;
                const tx = b.x + NW / 2, ty = b.y + NH;
                out.push({ key: `wo-${i}`, d: `M ${wx} ${wy} C ${wx} ${wy + 34}, ${tx} ${ty + 48}, ${tx} ${ty}`, to: e.to });
            } else {
                const a = pos.get(e.from);
                if (!a) return;
                const sx = a.x + NW / 2, sy = a.y + NH;
                out.push({ key: `wi-${i}`, d: `M ${sx} ${sy} C ${sx} ${sy + 48}, ${wx} ${wy + 34}, ${wx} ${wy}`, to: e.from });
            }
        });
        return out;
    }, [wild, wildPos, placed]);

    const palette = useMemo(() => {
        const set = new Set<string>();
        for (const n of placed) set.add(n.color);
        set.add("var(--dt-magenta)");
        return [...set];
    }, [placed]);

    const connected = useMemo(() => {
        if (!hover || drag) return null;
        const set = new Set<string>([hover]);
        for (const e of solid) {
            if (e.from === hover) set.add(e.to);
            if (e.to === hover) set.add(e.from);
        }
        return set;
    }, [hover, solid, drag]);

    const movedCount = Object.keys(offsets).length;
    const unreachable = placed.filter((n) => !n.reach).length;

    /* ── размеры: узел пересоздаётся при входе/выходе из портала ── */
    useLayoutEffect(() => {
        const el = wrapRef.current;
        if (!el) return;
        const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [full]);

    /* ── вписать ── */
    const fit = useCallback(() => {
        const k = clamp(Math.min(
            (size.w - PAD * 2) / Math.max(1, contentBounds.w),
            (size.h - PAD * 2) / Math.max(1, contentBounds.h),
            1.6,
        ), 0.3, 2.4);
        setView({
            k,
            x: (size.w - contentBounds.w * k) / 2 - contentBounds.x * k,
            y: (size.h - contentBounds.h * k) / 2 - contentBounds.y * k,
        });
    }, [size.w, size.h, contentBounds]);

    const fitRef = useRef(fit);
    fitRef.current = fit;

    const fitSig = `${prefs.dir}|${nodes.length}|${full ? 1 : 0}`;
    useEffect(() => { setFitDone(false); }, [fitSig]);
    useEffect(() => {
        if (fitDone || size.w < 60 || size.h < 60) return;
        const raf = requestAnimationFrame(() => { fitRef.current(); setFitDone(true); });
        return () => cancelAnimationFrame(raf);
    }, [fitDone, size.w, size.h]);

    useEffect(() => { setOffsets({}); }, [prefs.dir]);

    /* ── перетаскивание узлов и панорама: слушатели на window, не зависят от портала ── */
    useEffect(() => {
        const move = (e: PointerEvent) => {
            const d = dragRef.current;
            if (!d) return;
            const mx = e.clientX - d.px;
            const my = e.clientY - d.py;
            if (Math.abs(mx) > 3 || Math.abs(my) > 3) d.moved = true;
            if (d.kind === "pan") {
                setView((v) => ({ ...v, x: d.vx + mx, y: d.vy + my }));
            } else if (d.id) {
                const k = kRef.current || 1;
                const id = d.id;
                setOffsets((o) => ({ ...o, [id]: { dx: d.dx + mx / k, dy: d.dy + my / k } }));
            }
        };
        const up = () => {
            const d = dragRef.current;
            dragRef.current = null;
            setDrag(null);
            if (d?.kind === "node" && !d.moved && d.id) pickRef.current(d.id);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
        return () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            window.removeEventListener("pointercancel", up);
        };
    }, []);

    const onNodeDown = (e: React.PointerEvent, id: string) => {
        e.stopPropagation();
        e.preventDefault();
        const o = offsets[id] ?? { dx: 0, dy: 0 };
        dragRef.current = { kind: "node", id, px: e.clientX, py: e.clientY, dx: o.dx, dy: o.dy, vx: 0, vy: 0, moved: false };
        setDrag(id);
    };

    const onCanvasDown = (e: React.PointerEvent) => {
        if ((e.target as Element).closest?.(".wf-node")) return;
        dragRef.current = { kind: "pan", px: e.clientX, py: e.clientY, dx: 0, dy: 0, vx: view.x, vy: view.y, moved: false };
        setDrag("pan");
    };

    /* ── масштаб колесом: non-passive, переподписка при смене контейнера ── */
    useEffect(() => {
        const el = wrapRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const rect = el.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
            setView((v) => {
                const k = clamp(v.k * factor, 0.3, 2.4);
                const r = k / v.k;
                return { k, x: mx - (mx - v.x) * r, y: my - (my - v.y) * r };
            });
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [full]);

    const setZoom = (k: number) => setView((v) => {
        const kk = clamp(k, 0.3, 2.4);
        const r = kk / v.k;
        const cx0 = size.w / 2, cy0 = size.h / 2;
        return { k: kk, x: cx0 - (cx0 - v.x) * r, y: cy0 - (cy0 - v.y) * r };
    });

    /* ── полноэкранный режим ── */
    useEffect(() => {
        if (!full) return;
        portalRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            if (dragRef.current) return;
            e.stopPropagation();
            e.stopImmediatePropagation();
            setFull(false);
        };
        window.addEventListener("keydown", onKey, true);
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey, true);
            document.body.style.overflow = prev;
        };
    }, [full]);

    /* ── экспорт ── */
    const exportSvg = () => {
        const body = svgRef.current?.querySelector("#wf-content")?.innerHTML ?? "";
        const defs = svgRef.current?.querySelector("defs")?.outerHTML ?? "";
        const w = contentBounds.w + PAD * 2;
        const h = contentBounds.h + PAD * 2;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${contentBounds.x - PAD} ${contentBounds.y - PAD} ${w} ${h}" width="${w}" height="${h}" style="background:#0b1120;font-family:ui-sans-serif,system-ui,sans-serif">${defs}<g>${body}</g></svg>`;
        const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${record.id}-transitions.svg`;
        document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success("Диаграмма сохранена как SVG", "Ручные смещения узлов учтены");
    };

    const resetView = () => {
        setPrefs(DEF);
        setOffsets({});
        try { localStorage.setItem(KEY, JSON.stringify(DEF)); } catch { /* noop */ }
        setFitDone(false);
    };

    if (!nodes.length) {
        return (
            <div className="wf-empty">
                <span className="wf-empty__glyph">⇄</span>
                <b>Статусов нет</b>
                <p>Добавьте статусы и переходы — диаграмма построится автоматически.</p>
            </div>
        );
    }

    const panel = (
        <div className={cx("wf", full && "wf--full")}>
            {/* ── строка 1: параметры раскладки ── */}
            <div className="wf-controls">
                <div className="wf-controls__row wf-controls__row--params">
                    <span className="wf-rowlabel">Раскладка</span>
                    <Seg active={prefs.dir} onChange={(k) => patch({ dir: k as Prefs["dir"] })}
                        tabs={[{ key: "LR", label: "→ Слева-направо" }, { key: "TB", label: "↓ Сверху-вниз" }]} />
                    <span className="wf-sep" aria-hidden="true" />
                    <label className="wf-range"><span>Шаг X</span>
                        <input type="range" min={40} max={220} step={4} value={prefs.gapX}
                            onChange={(e) => patch({ gapX: Number(e.target.value) })} />
                        <b>{prefs.gapX}</b>
                    </label>
                    <label className="wf-range"><span>Шаг Y</span>
                        <input type="range" min={16} max={140} step={2} value={prefs.gapY}
                            onChange={(e) => patch({ gapY: Number(e.target.value) })} />
                        <b>{prefs.gapY}</b>
                    </label>
                    <label className="wf-range"><span>Изгиб</span>
                        <input type="range" min={0} max={100} step={4} value={prefs.curve}
                            onChange={(e) => patch({ curve: Number(e.target.value) })} />
                        <b>{prefs.curve}</b>
                    </label>
                    <label className="wf-range"><span>Масштаб</span>
                        <input type="range" min={30} max={240} step={5} value={Math.round(view.k * 100)}
                            onChange={(e) => setZoom(Number(e.target.value) / 100)} />
                        <b>{Math.round(view.k * 100)}%</b>
                    </label>
                </div>

                {/* ── строка 2: действия ── */}
                <div className="wf-controls__row wf-controls__row--actions">
                    <span className="wf-rowlabel">Действия</span>
                    {full && (
                        <span className="wf-title">
                            <i aria-hidden="true">⇄</i>
                            Диаграмма переходов
                            <code>{record.id}</code>
                        </span>
                    )}
                    <Spacer />
                    <button className="ent-btn ent-btn--sm" onClick={fit} title="Вписать диаграмму в область">⤢ Вписать</button>
                    <button className="ent-btn ent-btn--sm" disabled={!movedCount}
                        onClick={() => { setOffsets({}); toast.success("Ручные смещения сброшены"); }}
                        title={movedCount ? `Вернуть ${movedCount} узлов на места раскладки` : "Узлы не перемещались вручную"}>
                        ↺ Позиции{movedCount > 0 && <span className="wf-btn__n">{movedCount}</span>}
                    </button>
                    <button className="ent-btn ent-btn--sm" onClick={resetView} title="Вернуть настройки раскладки">↺ Вид</button>
                    <button className="ent-btn ent-btn--sm" onClick={exportSvg} title="Скачать диаграмму в SVG">⇩ SVG</button>
                    <button className={cx("ent-btn ent-btn--sm", full ? "ent-btn--danger" : "ent-btn--primary")}
                        onClick={() => setFull((v) => !v)}
                        title={full ? "Закрыть полноэкранный режим (Esc)" : "Открыть диаграмму на весь экран"}>
                        {full ? "✕ Закрыть" : "⛶ На весь экран"}
                    </button>
                </div>
            </div>

            <div className={cx("wf-canvas", drag === "pan" && "wf-canvas--pan")}
                ref={wrapRef} onPointerDown={onCanvasDown} onDoubleClick={fit}>
                <svg ref={svgRef} className="wf-svg wf-svg--flow"
                    width={size.w} height={size.h} role="img"
                    aria-label={`Диаграмма: ${placed.length} статусов, ${solid.length} переходов`}>
                    <defs>
                        {palette.map((c, i) => (
                            <marker key={i} id={`wf-ar-${i}`} viewBox="0 0 10 10" refX="9" refY="5"
                                markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                                <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
                            </marker>
                        ))}
                        <pattern id="wf-grid" width="26" height="26" patternUnits="userSpaceOnUse">
                            <path d="M 26 0 L 0 0 0 26" fill="none" stroke="rgba(148,163,184,.07)" strokeWidth="1" />
                        </pattern>
                        <filter id="wf-lift" x="-30%" y="-30%" width="160%" height="180%">
                            <feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#000" floodOpacity="0.55" />
                        </filter>
                    </defs>
                    <rect width={size.w} height={size.h} fill="url(#wf-grid)" />
                    <g id="wf-content" transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
                        {drawn.map((e) => {
                            const dim = connected ? !(connected.has(e.from) && connected.has(e.to)) : false;
                            const mi = palette.indexOf(e.color);
                            return (
                                <g key={e.key} opacity={dim ? 0.16 : 1}>
                                    <path d={e.d} fill="none" stroke={e.color} strokeWidth={1.7}
                                        strokeDasharray={e.back ? "7 5" : undefined}
                                        markerEnd={`url(#wf-ar-${mi})`} strokeLinecap="round" />
                                    {!e.back && (
                                        <path className="wf-edge-flow" d={e.d} fill="none" stroke={e.color}
                                            strokeWidth={2.6} strokeDasharray="5 16" strokeLinecap="round" opacity={0.85} />
                                    )}
                                </g>
                            );
                        })}

                        {wildEdges.map((e) => {
                            const dim = connected ? !connected.has(e.to) : false;
                            const mi = palette.indexOf("var(--dt-magenta)");
                            return (
                                <path key={e.key} d={e.d} fill="none" stroke="var(--dt-magenta)" strokeWidth={1.5}
                                    strokeDasharray="4 6" opacity={dim ? 0.14 : 0.75}
                                    markerEnd={`url(#wf-ar-${mi})`} strokeLinecap="round" />
                            );
                        })}

                        {wildPos && (
                            <g className="wf-node wf-node--wild" transform={`translate(${wildPos.x},${wildPos.y})`}>
                                <rect width={NW} height={NH} rx={11} fill="#16223c" stroke="var(--dt-magenta)" strokeWidth={1.4} strokeDasharray="5 4" />
                                <text x={14} y={20} fill="var(--dt-magenta)" fontSize={13} fontWeight={800}>✳ любой статус</text>
                                <text x={14} y={35} fill="#8fa0c2" fontSize={9.5}>общие переходы «*»</text>
                            </g>
                        )}

                        {placed.map((n) => {
                            const dim = connected ? !connected.has(n.id) : false;
                            const isDrag = drag === n.id;
                            const stroke = !n.reach ? "var(--dt-warning)" : n.color;
                            return (
                                <g key={n.id}
                                    className={cx("wf-node", isDrag && "wf-node--drag", offsets[n.id] && "wf-node--moved")}
                                    transform={`translate(${n.x},${n.y})`}
                                    opacity={dim ? 0.24 : n.hidden ? 0.72 : 1}
                                    filter={isDrag ? "url(#wf-lift)" : undefined}
                                    onPointerDown={(e) => onNodeDown(e, n.id)}
                                    onMouseEnter={() => { if (!drag) setHover(n.id); }}
                                    onMouseLeave={() => setHover(null)}>
                                    <rect width={NW} height={NH} rx={11} fill="#101a2e" stroke={stroke}
                                        strokeWidth={isDrag ? 2.4 : n.initial || n.final ? 2 : 1.3}
                                        strokeDasharray={!n.reach ? "6 4" : undefined} />
                                    <rect x={0} y={9} width={3.5} height={NH - 18} rx={2} fill={n.color} />
                                    {n.initial && <rect width={NW} height={NH} rx={11} fill={n.color} opacity={0.13} />}
                                    <text x={14} y={21} fill="#e8eefb" fontSize={12.5} fontWeight={650}>
                                        {clip(n.label, 17)}
                                    </text>
                                    <text x={14} y={36} fill="#5d6c8f" fontSize={9.5}
                                        fontFamily="ui-monospace, Menlo, monospace">{clip(n.id, 20)}</text>
                                    <text x={NW - 11} y={21} textAnchor="end" fontSize={12}>
                                        {n.initial && <tspan fill="var(--dt-violet)">★</tspan>}
                                        {n.final && <tspan fill="var(--dt-success)" dx={n.initial ? 4 : 0}>⚑</tspan>}
                                        {n.hidden && <tspan fill="#5d6c8f" dx={4}>◌</tspan>}
                                        {n.self && <tspan fill="#8fa0c2" dx={4}>↻</tspan>}
                                    </text>
                                    {!n.reach && <text x={NW - 11} y={37} textAnchor="end" fontSize={10} fill="var(--dt-warning)">⚠</text>}
                                    {offsets[n.id] && <circle cx={NW - 8} cy={NH - 8} r={2.6} fill="var(--dt-info)" />}
                                </g>
                            );
                        })}
                    </g>
                </svg>

                <div className="wf-hud">
                    <span><b>{placed.length}</b> статусов</span>
                    <span><b>{solid.length}</b> переходов</span>
                    <span><b>{layout.layers}</b> слоёв</span>
                    {layout.back.size > 0 && <span className="wf-hud__back"><b>{layout.back.size}</b> возвратов</span>}
                    {wild.length > 0 && <span className="wf-hud__wild"><b>{wild.length}</b> общих</span>}
                    {unreachable > 0 && <span className="wf-hud__warn"><b>{unreachable}</b> недостижимы</span>}
                    {movedCount > 0 && <span className="wf-hud__moved"><b>{movedCount}</b> сдвинуты</span>}
                </div>

                {drag && drag !== "pan" && (
                    <div className="wf-dragtip">Перетаскивание узла · позиции не сохраняются в схему</div>
                )}
            </div>

            <div className="wf-legend">
                <span><i style={{ color: "var(--dt-violet)" }}>★</i> начальный</span>
                <span><i style={{ color: "var(--dt-success)" }}>⚑</i> конечный</span>
                <span><i style={{ color: "var(--dt-faint)" }}>◌</i> скрыт</span>
                <span><i style={{ color: "var(--dt-warning)" }}>⚠</i> недостижим</span>
                <span><i style={{ color: "var(--dt-magenta)" }}>✳</i> любой статус</span>
                <span><i style={{ color: "var(--dt-info)" }}>●</i> сдвинут вручную</span>
                <span className="wf-legend__hint">
                    перетащите узел — свободная позиция · фон — панорама · колесо — масштаб ·
                    клик по узлу — строка в таблице · двойной клик по фону — вписать{full ? " · Esc — закрыть" : ""}
                </span>
            </div>
        </div>
    );

    if (!full) return panel;

    return (
        <>
            <div className="wf-away">
                <span className="wf-away__glyph">⛶</span>
                <div className="wf-away__text">
                    <b>Диаграмма открыта на весь экран</b>
                    <span>{placed.length} статусов · {solid.length} переходов · {movedCount > 0 ? `${movedCount} сдвинуты вручную` : "раскладка автоматическая"}</span>
                </div>
                <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={() => setFull(false)}>⤡ Вернуть в панель</button>
            </div>
            {typeof document !== "undefined" && createPortal(
                <div className="ent dtx dt-portal" ref={portalRef} tabIndex={-1}
                    role="dialog" aria-modal="true" aria-label="Диаграмма переходов рабочего процесса">
                    {panel}
                </div>,
                document.body,
            )}
        </>
    );
};
import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EmptyState } from '../entities/ui';
import { shortRef } from '../actions/action-model';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const HUES = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#f43f5e'];
const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); };

interface Props { viewId: string; raw: any; modelIndex?: any; schemaOverride?: any }

const MockChart: FC<{ seedKey: string; kind: string }> = ({ seedKey, kind }) => {
    const bars = HUES.map((h, i) => ({ h, v: 20 + ((hash(seedKey + i) % 80)) }));
    if (kind === 'pie_chart' || kind === 'circular') {
        let acc = 0;
        const total = bars.reduce((s, b) => s + b.v, 0);
        return (
            <svg viewBox="0 0 60 60" className="dp__chart" role="img" aria-label="Демо-диаграмма">
                {bars.map((b, i) => {
                    const start = (acc / total) * 360; acc += b.v; const end = (acc / total) * 360;
                    const large = end - start > 180 ? 1 : 0;
                    const r = 25, cx = 30, cy = 30;
                    const x1 = cx + r * Math.cos((start - 90) * Math.PI / 180), y1 = cy + r * Math.sin((start - 90) * Math.PI / 180);
                    const x2 = cx + r * Math.cos((end - 90) * Math.PI / 180), y2 = cy + r * Math.sin((end - 90) * Math.PI / 180);
                    return <path key={i} d={`M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z`} fill={b.h} opacity={0.9} />;
                })}
            </svg>
        );
    }
    return (
        <svg viewBox="0 0 180 60" className="dp__chart" role="img" aria-label="Демо-диаграмма">
            {bars.map((b, i) => <rect key={i} x={i * 30 + 4} y={60 - b.v * 0.55} width={22} height={b.v * 0.55} rx={3} fill={b.h} opacity={0.9} />)}
        </svg>
    );
};

/** Предпросмотр дашборда: сетка виджетов с демо-графиками и плитками. */
export const DashboardPreview: FC<Props> = ({ viewId, raw, schemaOverride }) => {
    const storeSchema = useEditorStore((s) => s.schema);
    const schema = schemaOverride ?? storeSchema;
    const widgets = arr(raw?.widgets);
    const cols = Number(raw?.layout?.columns) || 3;
    const actionName = (ref: string): string => {
        const a = arr(schema.actions).find((x: any) => str(x?.id) === ref);
        return str(a?.name)?.split(':')[0] || shortRef(ref);
    };
    const tiles = useMemo(() => widgets.map((w: any, i: number) => ({ w, i })), [widgets]);

    if (!raw) return <EmptyState icon="▦" title="Представление не найдено" />;
    if (!widgets.length) return <EmptyState icon="▦" title="Нет виджетов" hint="Добавьте виджеты на дашборд — предпросмотр появится здесь." />;

    return (
        <div className="dp">
            <div className="ent-hint" style={{ marginBottom: 10 }}>Предпросмотр дашборда «{str(raw?.label) || viewId}» · {widgets.length} виджетов · сетка {cols}</div>
            <div className="dp__grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {tiles.map(({ w, i }) => {
                    const t = str(w?.type);
                    const title = str(w?.name) || str(w?.label) || str(w?.id);
                    if (t === 'visualization') {
                        return (
                            <div key={i} className="dp__tile">
                                <div className="dp__tilehead">{title}</div>
                                <MockChart seedKey={str(w?.id) || String(i)} kind={str(w?.variables?.chartType)} />
                            </div>
                        );
                    }
                    if (t === 'action') {
                        return <div key={i} className="dp__tile dp__tile--action"><button className="lp__btn">{actionName(str(w?.action))}</button></div>;
                    }
                    if (t === 'card') {
                        return <div key={i} className="dp__tile dp__tile--card"><span className="dp__tileglyph">▩</span>{title}</div>;
                    }
                    return (
                        <div key={i} className="dp__tile">
                            <div className="dp__tilehead">{title}</div>
                            <div className="dp__tilebody"><span className="ent-pill">{t || 'виджет'}</span><span className="lp__hint">{str(w?.attribute) || str(w?.linkage) || ''}</span></div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
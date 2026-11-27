import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { copyText } from '../../ui/text-io';
import type { TransitiveLinkageSchema } from '../../types';
import { cx, EmptyState, Field, Kbd } from '../entities/ui';
import {
    diagnoseTree, resolveTree, type HopDiagnostic, type ResolvedNode,
} from './transitive-model';
import {
    buildHopPreviewQuery, chainPath, probeTree, queryRunnerAvailable, runPreview,
    type ProbeOutcome, type ProbeState,
} from './transitive-data';

// ============ Предпросмотр данных звена ============
export const HopPreviewPanel: FC<{
    tree: TransitiveLinkageSchema;
    node: ResolvedNode;
}> = ({ tree, node }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);

    const suggested = useMemo(
        () => buildHopPreviewQuery(schema, modelIndex, node), [schema, modelIndex, node],
    );
    const [query, setQuery] = useState(suggested);
    const [limit, setLimit] = useState(5);
    const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
    const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
    const [columns, setColumns] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const available = queryRunnerAvailable();

    useEffect(() => {
        setQuery(suggested); setState('idle'); setRows([]); setColumns([]); setError(null);
    }, [suggested, node.id]);

    useEffect(() => () => abortRef.current?.abort(), []);

    const run = async () => {
        if (!available) return;
        abortRef.current?.abort();
        const ctrl = new AbortController();
        abortRef.current = ctrl;
        setState('loading'); setError(null);
        try {
            const res = await runPreview(query, limit, ctrl.signal);
            if (ctrl.signal.aborted) return;
            setRows(res.rows); setColumns(res.columns); setState('done');
        } catch (e) {
            if (ctrl.signal.aborted) return;
            setError((e as Error).message); setState('error');
        }
    };

    const path = useMemo(() => chainPath(schema, modelIndex, tree, node), [schema, modelIndex, tree, node]);

    return (
        <div className="trn-preview">
            <div className="trn-preview__path" title={path}>{path}</div>

            {!available && (
                <div className="ent-banner">
                    Источник данных не подключён. Подключите транспорт один раз при инициализации конструктора:
                    <pre className="trn-preview__code">{`import { setTransitiveQueryRunner, createRestRunner } from './sections/transitiveLinkages/transitive-data';

setTransitiveQueryRunner(createRestRunner('/api/v1/rql'));
// или своя функция: (req, signal) => Promise<{ columns, rows }>`}</pre>
                    Запрос можно скопировать и выполнить в консоли запросов EVO.
                </div>
            )}

            <Field label="Запрос" help="Черновик RQL по целевой сущности звена. Отредактируйте под свою задачу — например, добавьте WHERE по цепочке.">
                <textarea
                    className="ent-input trn-preview__query"
                    value={query}
                    spellCheck={false}
                    rows={3}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(); }}
                />
            </Field>

            <div className="trn-preview__bar">
                <label className="trn-preview__limit">
                    строк
                    <input
                        className="ent-input"
                        type="number"
                        min={1}
                        max={50}
                        value={limit}
                        onChange={(e) => setLimit(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                    />
                </label>
                <button
                    className="ent-btn ent-btn--sm"
                    onClick={async () => {
                        const ok = await copyText(query);
                        toast[ok ? 'success' : 'error'](ok ? 'Запрос скопирован' : 'Не удалось скопировать');
                    }}
                >⧉ Копировать</button>
                <button className="ent-btn ent-btn--sm" onClick={() => setQuery(suggested)}>↺ Сбросить</button>
                <div className="ent-toolbar__spacer" />
                {state === 'loading'
                    ? <button className="ent-btn ent-btn--sm" onClick={() => abortRef.current?.abort()}>■ Прервать</button>
                    : (
                        <button className="ent-btn ent-btn--primary ent-btn--sm" disabled={!available || !query.trim()} onClick={run}>
                            ▶ Выполнить
                        </button>
                    )}
            </div>

            {state === 'loading' && <div className="trn-preview__status">Выполнение запроса…</div>}
            {state === 'error' && <div className="ent-banner ent-banner--error">Ошибка запроса: {error}</div>}
            {state === 'done' && rows.length === 0 && (
                <div className="ent-banner ent-banner--error">
                    Запрос вернул 0 строк — переход не даёт данных. Проверьте связь и её наполненность.
                </div>
            )}
            {state === 'done' && rows.length > 0 && (
                <div className="trn-preview__table ent-scroll">
                    <table className="ent-table">
                        <thead>
                            <tr>{(columns.length ? columns : Object.keys(rows[0])).map((c) => <th key={c}>{c}</th>)}</tr>
                        </thead>
                        <tbody>
                            {rows.map((r, i) => (
                                <tr key={i} className="ent-row">
                                    {(columns.length ? columns : Object.keys(r)).map((c) => (
                                        <td key={c} title={String(r[c] ?? '')}>{formatCell(r[c])}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <div className="ent-hint"><Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> — выполнить запрос</div>
        </div>
    );
};

function formatCell(v: unknown): string {
    if (v == null) return '—';
    if (typeof v === 'object') return JSON.stringify(v);
    const s = String(v);
    return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

// ============ Диагностика дерева ============
const PROBE_META: Record<ProbeState, { icon: string; label: string; cls: string }> = {
    alive: { icon: '✓', label: 'есть данные', cls: 'trn-diag__probe--alive' },
    dead: { icon: '✕', label: 'пусто', cls: 'trn-diag__probe--dead' },
    error: { icon: '?', label: 'ошибка', cls: 'trn-diag__probe--error' },
};

export const TreeDiagnosticsPanel: FC<{
    tree: TransitiveLinkageSchema;
    probes: Map<string, ProbeOutcome>;
    onProbes: (m: Map<string, ProbeOutcome>) => void;
    onSelect: (joinId: string) => void;
}> = ({ tree, probes, onProbes, onSelect }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const [running, setRunning] = useState(false);
    const [progress, setProgress] = useState({ done: 0, total: 0 });
    const abortRef = useRef<AbortController | null>(null);
    const available = queryRunnerAvailable();

    const diagnostics = useMemo(() => diagnoseTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const roots = useMemo(() => resolveTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const nodes = useMemo(() => {
        const out: ResolvedNode[] = [];
        const walk = (list: ResolvedNode[]) => { for (const n of list) { out.push(n); walk(n.children); } };
        walk(roots);
        return out;
    }, [roots]);

    useEffect(() => () => abortRef.current?.abort(), []);

    const bySeverity = (s: HopDiagnostic['severity']) => diagnostics.filter((d) => d.severity === s);
    const deadCount = [...probes.values()].filter((p) => p.state === 'dead').length;

    const run = async () => {
        if (!available || !nodes.length) return;
        abortRef.current?.abort();
        const ctrl = new AbortController();
        abortRef.current = ctrl;
        setRunning(true);
        setProgress({ done: 0, total: nodes.length });
        try {
            const res = await probeTree(schema, modelIndex, tree, (done, total) => setProgress({ done, total }), ctrl.signal);
            if (!ctrl.signal.aborted) {
                onProbes(res);
                const dead = [...res.values()].filter((p) => p.state === 'dead').length;
                toast[dead ? 'warning' : 'success'](
                    dead ? `Пустых переходов: ${dead}` : 'Все переходы содержат данные',
                    `Проверено звеньев: ${res.size}`,
                );
            }
        } catch (e) {
            toast.error('Проверка не выполнена', (e as Error).message);
        } finally {
            if (!ctrl.signal.aborted) setRunning(false);
        }
    };

    if (!nodes.length) {
        return <EmptyState icon="🩺" title="Цепочка пуста" hint="Соберите цепочку — диагностика проверит достижимость, наполненность и производительность переходов." />;
    }

    return (
        <div className="ent-rules trn-diag">
            <div className="ent-toolbar">
                {deadCount > 0 && <span className="ent-pill ent-pill--danger">✕ пустых: {deadCount}</span>}
            </div>

            {diagnostics.length === 0 && probes.size === 0 && (
                <div className="ent-banner trn-diag__ok">✓ Структурных проблем не найдено</div>
            )}

            {(['error', 'warning', 'info'] as const).map((sev) => {
                const list = bySeverity(sev);
                if (!list.length) return null;
                return (
                    <section key={sev} className="ent-compat__group">
                        <div className="ent-compat__title">
                            {sev === 'error' ? '✕ Ошибки' : sev === 'warning' ? '⚠ Предупреждения' : 'ℹ Информация'} · {list.length}
                        </div>
                        {list.map((d, i) => (
                            <div key={`${d.joinId}:${d.code}:${i}`} className={cx('ent-usage', 'trn-diag__item', `trn-diag__item--${sev}`)}>
                                <button className="trn-diag__join" onClick={() => onSelect(d.joinId)}>{d.joinId}</button>
                                <span className="ent-usage__title">{d.message}</span>
                                {d.hint && <span className="ent-usage__hint">{d.hint}</span>}
                            </div>
                        ))}
                    </section>
                );
            })}

            <section className="ent-compat__group">
                <div className="ent-compat__title">Переходы · {nodes.length}</div>
                {nodes.map((n) => {
                    const probe = probes.get(n.id);
                    const meta = probe ? PROBE_META[probe.state] : null;
                    const issues = diagnostics.filter((d) => d.joinId === n.id);
                    return (
                        <div key={n.id} className="ent-usage trn-diag__row">
                            <button className="trn-diag__join" onClick={() => onSelect(n.id)}>{n.id}</button>
                            <span className="trn-diag__path">{n.fromName} → {n.targetName}</span>
                            <code className="trn-diag__link" title={n.linkage?.fqid ?? n.join.linkage}>
                                {n.linkage?.writeRef ?? n.join.linkage ?? '—'}
                            </code>
                            {n.linkage?.external && <span className="ent-pill">{n.linkage.domainId}</span>}
                            <div className="ent-toolbar__spacer" />
                            {issues.some((d) => d.severity === 'error') && <span className="ent-pill ent-pill--danger">✕ {issues.filter((d) => d.severity === 'error').length}</span>}
                            {meta && (
                                <span className={cx('trn-diag__probe', meta.cls)} title={probe?.message ?? meta.label}>
                                    {meta.icon} {meta.label}
                                </span>
                            )}
                        </div>
                    );
                })}
            </section>
        </div>
    );
};
import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import type { TransitiveLinkageSchema } from '../../types';
import { cx, EmptyState, IssueBadge, Kbd, SearchField } from '../entities/ui';
import { ChainBuilderModal } from './ChainBuilderModal';
import { TransitiveNodeInspector } from './TransitiveNodeInspector';
import {
    allJoinIds, findResolved, flattenResolved, fqidOf, resolveTree, shortRef,
    subtreeIds, validateTransitive,
} from './transitive-model';
import {
    addJoin, isDescendant, moveJoin, normalizeJoinIds, removeJoins,
    reorderJoin, setTreeSearch,
} from './transitiveLinkages-handlers';
import { diagnoseTree } from './transitive-model';
import type { ProbeOutcome } from './transitive-data';

const DENSITY_KEY = 'dc.transitive.density';
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Props {
    tree: TransitiveLinkageSchema;
    selectedJoinId: string | null;
    onSelect: (id: string | null) => void;
    probes?: Map<string, ProbeOutcome>;
}

export const TransitiveTreeTab: FC<Props> = ({ tree, selectedJoinId, onSelect, probes }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const [query, setQuery] = useState('');
    const [folded, setFolded] = useState<Set<string>>(new Set());
    const [checked, setChecked] = useState<Set<string>>(new Set());
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const [inspectorW, setInspectorW] = useState(420);
    const [builder, setBuilder] = useState<{ parentId: string | null; start: string } | null>(null);
    const [pendingBulk, setPendingBulk] = useState(false);
    const [dragId, setDragId] = useState<string | null>(null);
    const [overId, setOverId] = useState<string | null>(null);
    const [overRoot, setOverRoot] = useState(false);

    const rowRefs = useRef(new Map<string, HTMLDivElement>());
    const splitDrag = useRef<{ x: number; w: number } | null>(null);
    const sq = parseSearchQuery(query);
    const compact = density === 'compact';

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);
    useEffect(() => { setFolded(new Set()); setChecked(new Set()); setQuery(''); }, [tree.id]);

    const roots = useMemo(() => resolveTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const validation = useMemo(() => validateTransitive(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const ids = useMemo(() => new Set(allJoinIds(tree)), [tree]);

    const matchIds = useMemo(() => {
        if (!sq.active) return null;
        const keep = new Set<string>();
        const walk = (nodes: ReturnType<typeof resolveTree>, parents: string[]) => {
            for (const n of nodes) {
                const hit = matchesQuery(sq, {
                    id: n.id,
                    names: [n.join.linkage, n.linkage?.name, n.fromName, n.targetName, n.join.description],
                });
                if (hit) { keep.add(n.id); parents.forEach((p) => keep.add(p)); }
                walk(n.children, [...parents, n.id]);
            }
        };
        walk(roots, []);
        return keep;
    }, [roots, sq]);

    const rows = useMemo(() => flattenResolved(
        roots,
        (id) => !folded.has(id) || !!matchIds,
    ).filter((n) => !matchIds || matchIds.has(n.id)), [roots, folded, matchIds]);

    const selected = selectedJoinId ? findResolved(roots, selectedJoinId) : null;

    useEffect(() => {
        if (!selectedJoinId) return;
        rowRefs.current.get(selectedJoinId)?.scrollIntoView({ block: 'nearest' });
        const chain: string[] = [];
        const find = (nodes: ReturnType<typeof resolveTree>, acc: string[]): boolean => {
            for (const n of nodes) {
                if (n.id === selectedJoinId) { chain.push(...acc); return true; }
                if (find(n.children, [...acc, n.id])) return true;
            }
            return false;
        };
        find(roots, []);
        if (chain.some((id) => folded.has(id))) {
            setFolded((prev) => { const n = new Set(prev); chain.forEach((id) => n.delete(id)); return n; });
        }
    }, [selectedJoinId, roots]); // eslint-disable-line react-hooks/exhaustive-deps

    const toggleFold = (id: string) => setFolded((prev) => {
        const n = new Set(prev);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
    });

    const parentKeys = useMemo(() => {
        const out: string[] = [];
        const walk = (nodes: ReturnType<typeof resolveTree>) => {
            for (const n of nodes) { if (n.children.length) { out.push(n.id); walk(n.children); } }
        };
        walk(roots);
        return out;
    }, [roots]);
    const allFolded = parentKeys.length > 0 && parentKeys.every((id) => folded.has(id));

    const quickAdd = (parentId: string | null) => {
        const from = parentId
            ? findResolved(roots, parentId)?.targetFqid
            : fqidOf(schema, tree.entity);
        if (!from) return;
        setBuilder({ parentId, start: from });
    };

    const addSingle = (parentId: string | null, linkage: string, side: 1 | 2) => {
        let id: string | null = null;
        commit((d) => { id = addJoin(d, tree.id, parentId, { linkage, side }); });
        if (id) { onSelect(id); toast.success('Звено добавлено'); }
    };

    const normalizeIds = () => {
        const seeds: Array<{ id: string; seed: string }> = [];
        const walk = (nodes: ReturnType<typeof resolveTree>) => {
            for (const n of nodes) {
                seeds.push({ id: n.id, seed: n.targetFqid ? shortRef(n.targetFqid) : (n.join.linkage || 'join') });
                walk(n.children);
            }
        };
        walk(roots);
        let changed = 0;
        commit((d) => { changed = normalizeJoinIds(d, tree.id, seeds); });
        toast.success(`Переименовано звеньев: ${changed}`, 'Ссылки в представлениях и действиях обновлены.');
    };

    const dropOn = (targetId: string) => {
        const src = dragId;
        setDragId(null); setOverId(null); setOverRoot(false);
        if (!src || src === targetId) return;
        if (isDescendantSafe(roots, src, targetId)) {
            toast.warning('Нельзя перенести звено внутрь собственной ветки');
            return;
        }
        commit((d) => { moveJoin(d, tree.id, src, targetId, 0); });
        setFolded((prev) => { const n = new Set(prev); n.delete(targetId); return n; });
        toast.success('Звено перенесено', 'Отмена — Ctrl+Z.');
    };

    const dropRoot = () => {
        const src = dragId;
        setDragId(null); setOverId(null); setOverRoot(false);
        if (!src) return;
        commit((d) => { moveJoin(d, tree.id, src, null, 0); });
        toast.success('Звено перенесено в корень');
    };

    const bulkIds = useMemo(() => {
        const set = new Set(checked);
        for (const id of checked) {
            const node = findResolved(roots, id);
            if (!node) continue;
            subtreeIds(node).slice(1).forEach((c) => set.delete(c));
        }
        return [...set];
    }, [checked, roots]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key === 'Escape') { onSelect(null); return; }
        if (!rows.length) return;
        const i = selectedJoinId ? rows.findIndex((r) => r.id === selectedJoinId) : -1;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const next = rows[clamp((i < 0 ? 0 : i) + (e.key === 'ArrowDown' ? 1 : -1), 0, rows.length - 1)];
            if (next) onSelect(next.id);
        }
        if (selectedJoinId && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            e.preventDefault();
            const node = findResolved(roots, selectedJoinId);
            if (!node) return;
            if (e.key === 'ArrowRight' && node.children.length) {
                setFolded((prev) => { const n = new Set(prev); n.delete(selectedJoinId); return n; });
            } else if (e.key === 'ArrowLeft') {
                if (node.children.length && !folded.has(selectedJoinId)) {
                    setFolded((prev) => new Set(prev).add(selectedJoinId));
                } else if (node.parentId) onSelect(node.parentId);
            }
        }
    };

    const diagnostics = useMemo(() => diagnoseTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const diagByJoin = useMemo(() => {
        const map = new Map<string, { errors: number; warnings: number }>();
        for (const d of diagnostics) {
            const cur = map.get(d.joinId) ?? { errors: 0, warnings: 0 };
            if (d.severity === 'error') cur.errors++;
            if (d.severity === 'warning') cur.warnings++;
            map.set(d.joinId, cur);
        }
        return map;
    }, [diagnostics]);

    const rootName = shortRef(tree.entity);

    return (
        <div
            className={cx('ent-attr', 'trn', compact && 'ent--compact', selected && 'ent-attr--selected')}
            style={{ ['--inspector-w' as never]: `${inspectorW}px` }}
        >
            <div className="ent-attr__list" onKeyDown={onKeyDown}>
                {checked.size > 0 ? (
                    <div className="ent-bulkbar">
                        <span className="ent-bulkbar__count">{checked.size} веток выбрано</span>
                        <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => setPendingBulk(true)}>
                            × Удалить ({bulkIds.length})
                        </button>
                        <div className="ent-toolbar__spacer" />
                        <button className="ent-btn ent-btn--ghost ent-btn--sm" onClick={() => setChecked(new Set())}>Снять</button>
                    </div>
                ) : (
                    <div className="ent-toolbar ent-attr__toolbar">
                        <SearchField
                            className="ent-attr__search"
                            value={query}
                            onChange={setQuery}
                            placeholder="Поиск: ID, связь, сущность…"
                            idOnlyPlaceholder="Поиск только по ID звена…"
                            allowIdOnly
                        />
                        <div className="ent-toolbar__spacer" />
                        <button
                            className="ent-btn ent-btn--sm"
                            disabled={!roots.length}
                            title="Включить поиск у всех звеньев дерева"
                            onClick={() => {
                                let n = 0;
                                commit((d) => { n = setTreeSearch(d, tree.id, true, 'both'); });
                                toast.success(`Поиск включён у ${n} звеньев`);
                            }}
                        >⌕ Поиск везде</button>
                        <button
                            className="ent-btn ent-btn--sm"
                            disabled={!roots.length}
                            title="Пересобрать ID звеньев по целевым сущностям"
                            onClick={normalizeIds}
                        >⌗ Исправить ID</button>
                        <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => quickAdd(null)}>
                            ✦ Собрать цепочку
                        </button>
                        <DensityToggle value={density} onChange={setDensity} />
                    </div>
                )}

                <div className="trn-treebar">
                    <span className="trn-treebar__root" title={tree.entity}>Корень: <b>{rootName}</b></span>
                    <span className="ent-pill">{ids.size} звеньев</span>
                    {validation.errors > 0 && <span className="ent-pill ent-pill--danger">✕ {validation.errors}</span>}
                    <div className="ent-toolbar__spacer" />
                    {parentKeys.length > 0 && (
                        <button
                            className="ent-iconbtn"
                            title={allFolded ? 'Развернуть все ветки' : 'Свернуть все ветки'}
                            onClick={() => setFolded(allFolded ? new Set() : new Set(parentKeys))}
                        >{allFolded ? '⊞' : '⊟'}</button>
                    )}
                </div>

                <div className="ent-attr__table-wrap trn-tree ent-scroll">
                    {dragId && (
                        <div
                            className={cx('ent-tree__rootdrop', overRoot && 'ent-tree__rootdrop--on')}
                            onDragOver={(e) => { e.preventDefault(); setOverRoot(true); setOverId(null); }}
                            onDragLeave={() => setOverRoot(false)}
                            onDrop={(e) => { e.preventDefault(); dropRoot(); }}
                        >↥ Отпустите здесь, чтобы сделать звено корневым</div>
                    )}

                    {rows.length === 0 && (
                        <EmptyState
                            icon="⇄"
                            title={ids.size ? 'Ничего не найдено' : 'Цепочка не построена'}
                            hint={ids.size
                                ? 'Измените поисковый запрос.'
                                : `Соберите цепочку переходов от сущности «${rootName}» — каждый шаг открывает данные следующей связанной сущности.`}
                            action={!ids.size && (
                                <button className="ent-btn ent-btn--primary" onClick={() => quickAdd(null)}>
                                    ✦ Собрать цепочку
                                </button>
                            )}
                        />
                    )}

                    {rows.map((n) => {
                        const iss = validation.nodes.get(n.id);
                        const hasKids = n.children.length > 0;
                        const open = !folded.has(n.id) || !!matchIds;
                        const bad = dragId ? (dragId === n.id || isDescendantSafe(roots, dragId, n.id)) : false;
                        return (
                            <div
                                key={n.id}
                                ref={(el) => { if (el) rowRefs.current.set(n.id, el); else rowRefs.current.delete(n.id); }}
                                className={cx(
                                    'trn-row',
                                    n.id === selectedJoinId && 'trn-row--selected',
                                    checked.has(n.id) && 'trn-row--checked',
                                    dragId === n.id && 'trn-row--dragging',
                                    overId === n.id && !bad && 'trn-row--drop',
                                    overId === n.id && bad && 'trn-row--forbidden',
                                )}
                                style={{ ['--depth' as never]: n.depth - 1 }}
                                draggable
                                onDragStart={(e) => { setDragId(n.id); e.dataTransfer.effectAllowed = 'move'; }}
                                onDragEnd={() => { setDragId(null); setOverId(null); setOverRoot(false); }}
                                onDragOver={(e) => { e.preventDefault(); setOverRoot(false); if (overId !== n.id) setOverId(n.id); }}
                                onDragLeave={() => { if (overId === n.id) setOverId(null); }}
                                onDrop={(e) => { e.preventDefault(); dropOn(n.id); }}
                                onClick={() => onSelect(n.id)}
                                title={`${n.fromName} → ${n.targetName}\n${n.join.linkage}`}
                            >
                                <span className="ent-tree__guides" aria-hidden="true" />
                                <input
                                    type="checkbox"
                                    className="ent-check trn-row__check"
                                    checked={checked.has(n.id)}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={() => setChecked((prev) => {
                                        const s = new Set(prev);
                                        if (s.has(n.id)) s.delete(n.id); else s.add(n.id);
                                        return s;
                                    })}
                                />
                                <button
                                    type="button"
                                    className={cx('ent-tree__chev', !hasKids && 'ent-tree__chev--empty')}
                                    tabIndex={hasKids ? 0 : -1}
                                    onClick={(e) => { e.stopPropagation(); if (hasKids) toggleFold(n.id); }}
                                >{hasKids ? (open ? '▾' : '▸') : ''}</button>

                                <span className="trn-row__main">
                                    <span className="trn-row__id">
                                        <Highlight text={n.id} query={sq.text} />
                                    </span>
                                    {!compact && (
                                        <span className="trn-row__hop">
                                            <span className="trn-row__from">{n.fromName}</span>
                                            <span className="trn-row__arrow">
                                                {n.sideUsed ? `→${n.sideUsed}` : '→'}
                                            </span>
                                            <span className="trn-row__link">
                                                <Highlight text={n.linkage?.name || n.join.linkage || '—'} query={sq.text} />
                                            </span>
                                            <span className="trn-row__arrow">→</span>
                                            <span className="trn-row__to">{n.targetName}</span>
                                        </span>
                                    )}
                                </span>

                                <span className="trn-row__meta">
                                    {(() => {
                                        const probe = probes?.get(n.id);
                                        if (!probe) return null;
                                        return (
                                            <span
                                                className={cx('trn-row__probe', `trn-row__probe--${probe.state}`)}
                                                title={probe.message ?? (probe.state === 'alive' ? 'Есть данные' : probe.state === 'dead' ? 'Связь пуста' : 'Ошибка проверки')}
                                            >{probe.state === 'alive' ? '✓' : probe.state === 'dead' ? '✕' : '?'}</span>
                                        );
                                    })()}
                                    {n.linkage?.external && (
                                        <span className="trn-row__ext" title={`Связь домена ${n.linkage.domainId}`}>↗</span>
                                    )}
                                    {n.join.search && n.join.search.enabled !== false && (
                                        <span className="trn-row__search" title={`Поиск: ${n.join.search.mode}`}>⌕</span>
                                    )}
                                    <IssueBadge
                                        errors={(iss?.errors.length ?? 0) + (diagByJoin.get(n.id)?.errors ?? 0)}
                                        warnings={(iss?.warnings.length ?? 0) + (diagByJoin.get(n.id)?.warnings ?? 0)}
                                    />
                                    <span className="ent-row-actions trn-row__actions">
                                        <button className="ent-iconbtn" title="Добавить дочернее звено"
                                            onClick={(e) => { e.stopPropagation(); quickAdd(n.id); }}>+</button>
                                        <button className="ent-iconbtn" title="Выше"
                                            onClick={(e) => { e.stopPropagation(); commit((d) => { reorderJoin(d, tree.id, n.id, -1); }); }}>↑</button>
                                        <button className="ent-iconbtn" title="Ниже"
                                            onClick={(e) => { e.stopPropagation(); commit((d) => { reorderJoin(d, tree.id, n.id, 1); }); }}>↓</button>
                                    </span>
                                </span>
                            </div>
                        );
                    })}
                </div>

                <div className="ent-attr__foot">
                    <span>{rows.length} из {ids.size} звеньев</span>
                    <div className="ent-toolbar__spacer" />
                    <span><Kbd>↑</Kbd><Kbd>↓</Kbd> выбор</span>
                    <span><Kbd>←</Kbd><Kbd>→</Kbd> ветки</span>
                    <span>перетащите звено на другое — смена родителя</span>
                </div>
            </div>

            <div
                className={cx('ent-split', splitDrag.current && 'ent-split--active')}
                role="separator"
                aria-orientation="vertical"
                onPointerDown={(e) => {
                    splitDrag.current = { x: e.clientX, w: inspectorW };
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                    const d = splitDrag.current;
                    if (!d) return;
                    setInspectorW(clamp(d.w + (d.x - e.clientX), 340, 700));
                }}
                onPointerUp={(e) => {
                    splitDrag.current = null;
                    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ }
                }}
            />
            <div className="ent-attr__backdrop" onClick={() => onSelect(null)} />

            <aside className="ent-inspector">
                {selected ? (
                    <TransitiveNodeInspector
                        tree={tree}
                        node={selected}
                        allIds={ids}
                        onClose={() => onSelect(null)}
                        onSelect={onSelect}
                        onAddChild={(parentId) => quickAdd(parentId)}
                        onDeleted={() => onSelect(null)}
                    />
                ) : (
                    <div className="ent-inspector__empty ent-scroll">
                        <div className="ent-inspector__empty-icon">⇄</div>
                        <h3 className="ent-inspector__empty-title">Звено цепочки</h3>
                        <p className="ent-inspector__empty-hint">
                            Выберите звено слева, чтобы настроить связь, сторону, описание и режим поиска,
                            а также увидеть доступные атрибуты следующей сущности.
                        </p>
                        <div className="ent-inspector__empty-actions">
                            <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => quickAdd(null)}>
                                ✦ Собрать цепочку
                            </button>
                        </div>
                        {validation.errors > 0 && (
                            <div className="ent-inspector__empty-issues">
                                <div className="ent-label">Проблемы дерева</div>
                                {[...validation.nodes.entries()].filter(([, v]) => v.errors.length).slice(0, 6).map(([id, v]) => (
                                    <button key={id} className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => onSelect(id)}>
                                        ✕ {id}: {v.errors[0]}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </aside>

            <ChainBuilderModal
                open={!!builder}
                treeId={tree.id}
                rootEntity={tree.entity}
                parentJoinId={builder?.parentId ?? null}
                startEntity={builder?.start ?? tree.entity}
                onClose={() => setBuilder(null)}
                onBuilt={(id) => onSelect(id)}
            />

            <ConfirmDialog
                open={pendingBulk}
                title={`Удалить ${bulkIds.length} веток?`}
                description={
                    <div className="ent">
                        <p>Выбранные звенья и все их дочерние переходы будут удалены из дерева.</p>
                        <p className="ent-hint">
                            {bulkIds.slice(0, 8).join(', ')}{bulkIds.length > 8 ? ` …и ещё ${bulkIds.length - 8}` : ''}
                        </p>
                        <p className="ent-hint">Ссылки в представлениях и действиях станут битыми. Отмена — ↶.</p>
                    </div>
                }
                onCancel={() => setPendingBulk(false)}
                onConfirm={() => {
                    let n = 0;
                    commit((d) => { n = removeJoins(d, tree.id, bulkIds); });
                    setChecked(new Set());
                    setPendingBulk(false);
                    onSelect(null);
                    toast.success(`Удалено звеньев: ${n}`, 'Отмена — Ctrl+Z.');
                }}
            />
        </div>
    );
};

function isDescendantSafe(roots: ReturnType<typeof resolveTree>, ancestorId: string, candidateId: string): boolean {
    const node = findResolved(roots, ancestorId);
    return !!node && subtreeIds(node).includes(candidateId);
}
import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import type { TreeSchema } from '../../types';
import { cx, EmptyState, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { BranchBuilderModal } from './BranchBuilderModal';
import { TreeNodeInspector } from './TreeNodeInspector';
import {
    allNodes, findNode, flattenTree, hopsBetween, isInside, parsePathKey,
    resolveTree, treeDepth, TREE_TYPES, validateTree,
    type NodePath, type ResolvedTreeNode, type TreeType,
} from './tree-model';
import { applySides, moveNode, removeNode, updateTreeField } from './trees-handlers';

const DENSITY_KEY = 'dc.trees.density';
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const INDENT = 13;
const MAX_INDENT = 7;

const SHORT_TYPE: Record<TreeType, string> = {
    ordinary: 'Обычное', orderable: 'Порядок', multiparent: 'Мульти',
};

interface Props {
    tree: TreeSchema;
    selectedKey: string | null;
    onSelect: (key: string | null) => void;
}

export const TreeHierarchyTab: FC<Props> = ({ tree, selectedKey, onSelect }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const [query, setQuery] = useState('');
    const [folded, setFolded] = useState<Set<string>>(new Set());
    const [checked, setChecked] = useState<Set<string>>(new Set());
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const [inspectorW, setInspectorW] = useState(430);
    const [builder, setBuilder] = useState<{ path: NodePath; entity: string } | null>(null);
    const [pendingBulk, setPendingBulk] = useState(false);
    const [dragKey, setDragKey] = useState<string | null>(null);
    const [overKey, setOverKey] = useState<string | null>(null);
    const [overRoot, setOverRoot] = useState(false);

    const rowRefs = useRef(new Map<string, HTMLDivElement>());
    const splitDrag = useRef<{ x: number; w: number } | null>(null);
    const sq = parseSearchQuery(query);
    const compact = density === 'compact';

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);
    useEffect(() => { setFolded(new Set()); setChecked(new Set()); setQuery(''); }, [tree.id]);

    const root = useMemo(() => resolveTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const validation = useMemo(() => validateTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const nodes = useMemo(() => allNodes(root), [root]);
    const depth = treeDepth(root);

    const keep = useMemo(() => {
        if (!sq.active) return null;
        const set = new Set<string>();
        for (const n of nodes) {
            const hit = matchesQuery(sq, {
                id: n.entityRef,
                names: [n.entityName, n.linkageRef, n.linkage?.name, n.linkage?.domainId, n.parentEntityName],
            });
            if (!hit) continue;
            set.add(n.key);
            const p = parsePathKey(n.key);
            for (let i = 0; i < p.length; i++) set.add(p.slice(0, i).join('/') || 'root');
        }
        return set;
    }, [nodes, sq]);

    const rows = useMemo(
        () => flattenTree(root, (k) => !folded.has(k) || !!keep).filter((n) => !keep || keep.has(n.key)),
        [root, folded, keep],
    );

    const selected = selectedKey ? findNode(root, selectedKey) : null;

    const chain = useMemo(() => {
        if (!selected) return [];
        const out: ResolvedTreeNode[] = [root];
        let cur = root;
        for (const idx of selected.path) {
            const next = cur.children[idx];
            if (!next) break;
            out.push(next);
            cur = next;
        }
        return out;
    }, [selected, root]);

    const siblingCount = useMemo(() => {
        if (!selected || !selected.path.length) return 1;
        const parent = findNode(root, selected.parentKey ?? 'root');
        return parent?.children.length ?? 1;
    }, [selected, root]);

    useEffect(() => {
        if (!selectedKey) return;
        rowRefs.current.get(selectedKey)?.scrollIntoView({ block: 'nearest' });
        const p = parsePathKey(selectedKey);
        const ancestors = ['root', ...p.map((_, i) => p.slice(0, i + 1).join('/'))].slice(0, -1);
        if (ancestors.some((k) => folded.has(k))) {
            setFolded((prev) => { const n = new Set(prev); ancestors.forEach((k) => n.delete(k)); return n; });
        }
    }, [selectedKey, root]); // eslint-disable-line react-hooks/exhaustive-deps

    const toggleFold = (key: string) => setFolded((prev) => {
        const n = new Set(prev);
        if (n.has(key)) n.delete(key); else n.add(key);
        return n;
    });

    const parentKeys = useMemo(() => nodes.filter((n) => n.children.length).map((n) => n.key), [nodes]);
    const allFolded = parentKeys.length > 0 && parentKeys.every((k) => folded.has(k));

    const openBuilder = (node: ResolvedTreeNode) =>
        setBuilder({ path: node.path, entity: node.entityRef || tree.hierarchy?.entity || '' });

    const fixSides = () => {
        const items: Array<{ path: NodePath; side: 1 | 2 | undefined }> = [];
        for (const n of nodes) {
            if (n.depth === 0 || !n.linkage || n.linkage.undirected) continue;
            const opts = hopsBetween(schema, modelIndex, n.parentEntityFqid ?? '', n.entityFqid);
            const best = opts.find((h) => h.writeRef === n.linkageRef && !h.inherited)
                ?? opts.find((h) => h.writeRef === n.linkageRef);
            if (!best) continue;
            items.push({ path: n.path, side: best.childSide === 2 ? undefined : best.childSide });
        }
        let changed = 0;
        commit((d) => { changed = applySides(d, tree.id, items); });
        toast[changed ? 'success' : 'info'](changed ? `Исправлено сторон: ${changed}` : 'Все стороны уже корректны');
    };

    const dropOn = (target: ResolvedTreeNode) => {
        const src = dragKey;
        setDragKey(null); setOverKey(null); setOverRoot(false);
        if (!src || src === target.key) return;
        const from = parsePathKey(src);
        if (isInside(from, target.path)) { toast.warning('Нельзя перенести узел внутрь собственной ветки'); return; }
        let next: NodePath | null = null;
        commit((d) => { next = moveNode(d, tree.id, from, target.path); });
        if (next) {
            onSelect((next as NodePath).join('/'));
            setFolded((prev) => { const n = new Set(prev); n.delete(target.key); return n; });
            toast.success('Ветка перенесена', 'Проверьте связь с новым родителем.');
        }
    };

    const dropRoot = () => {
        const src = dragKey;
        setDragKey(null); setOverKey(null); setOverRoot(false);
        if (!src) return;
        let next: NodePath | null = null;
        commit((d) => { next = moveNode(d, tree.id, parsePathKey(src), []); });
        if (next) { onSelect((next as NodePath).join('/')); toast.success('Ветка перенесена в корень'); }
    };

    const bulkPaths = useMemo(() => {
        const list = [...checked].map(parsePathKey).filter((p) => p.length);
        return list.filter((p) => !list.some((o) => o.length < p.length && isInside(o, p)));
    }, [checked]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key === 'Escape') { onSelect(null); return; }
        if (!rows.length) return;
        const i = selectedKey ? rows.findIndex((r) => r.key === selectedKey) : -1;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const next = rows[clamp((i < 0 ? 0 : i) + (e.key === 'ArrowDown' ? 1 : -1), 0, rows.length - 1)];
            if (next) onSelect(next.key);
            return;
        }
        if (!selectedKey) return;
        const node = findNode(root, selectedKey);
        if (!node) return;
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (node.children.length && folded.has(node.key)) toggleFold(node.key);
            else if (node.children[0]) onSelect(node.children[0].key);
        }
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (node.children.length && !folded.has(node.key)) toggleFold(node.key);
            else if (node.parentKey) onSelect(node.parentKey);
        }
    };

    return (
        <div
            className={cx('ent-attr', 'trn', compact && 'ent--compact', selected && 'ent-attr--selected')}
            style={{ ['--inspector-w' as never]: `${inspectorW}px` }}
        >
            <div className="ent-attr__list" onKeyDown={onKeyDown}>
                <div className="trn-bar">
                    <div className="trn-bar__group">
                        <span className="trn-bar__label">Тип</span>
                        <Segmented
                            className="trn-bar__seg"
                            active={tree.type ?? 'ordinary'}
                            onChange={(k) => commit((d) => updateTreeField(d, tree.id, 'type', k === 'ordinary' ? undefined : k))}
                            tabs={TREE_TYPES.map((t) => ({
                                key: t.value, label: `${t.glyph} ${SHORT_TYPE[t.value]}`, title: `${t.label} — ${t.hint}`,
                            }))}
                        />
                    </div>
                    <label className="trn-bar__group" title="maxDepth — максимальное количество уровней вложенности">
                        <span className="trn-bar__label">maxDepth</span>
                        <input
                            className="trn-bar__num"
                            type="number"
                            min={1}
                            value={tree.maxDepth ?? ''}
                            placeholder="∞"
                            onChange={(e) => {
                                const raw = e.target.value;
                                const n = raw === '' ? undefined : Number(raw);
                                commit((d) => updateTreeField(d, tree.id, 'maxDepth',
                                    n !== undefined && Number.isInteger(n) && n >= 1 ? n : undefined));
                            }}
                            onKeyDown={(e) => e.stopPropagation()}
                        />
                    </label>
                    <button
                        type="button"
                        className="trn-bar__root"
                        onClick={() => onSelect('root')}
                        title={`Корневая сущность: ${root.entityFqid || '—'}`}
                    >
                        <span className="trn-bar__label">Корень</span>
                        <b>{root.entityName || '—'}</b>
                    </button>
                    <div className="trn-bar__spacer" />
                    <div className="trn-bar__stats">
                        <span title="Всего узлов"><b>{nodes.length}</b> узлов</span>
                        <span title="Уровней вложенности"><b>{depth + 1}</b> ур.</span>
                        {validation.errors > 0 && <span className="trn-bar__err" title="Ошибок">✕ <b>{validation.errors}</b></span>}
                    </div>
                    {parentKeys.length > 0 && (
                        <button
                            className="ent-iconbtn"
                            title={allFolded ? 'Развернуть все ветки' : 'Свернуть все ветки'}
                            onClick={() => setFolded(allFolded ? new Set() : new Set(parentKeys))}
                        >{allFolded ? '⊞' : '⊟'}</button>
                    )}
                </div>

                {checked.size > 0 ? (
                    <div className="ent-bulkbar">
                        <span className="ent-bulkbar__count">{checked.size} веток выбрано</span>
                        <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => setPendingBulk(true)}>
                            × Удалить ({bulkPaths.length})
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
                            placeholder="Поиск: сущность, ID связи…"
                            idOnlyPlaceholder="Поиск только по ID сущности…"
                            allowIdOnly
                        />
                        <div className="ent-toolbar__spacer" />
                        <button
                            className="ent-btn ent-btn--sm"
                            disabled={nodes.length < 2}
                            title="Подобрать стороны связей по фактическим сущностям родителя и потомка"
                            onClick={fixSides}
                        >⚖ Стороны</button>
                        <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => openBuilder(selected ?? root)}>
                            ✦ Собрать ветку
                        </button>
                        <DensityToggle value={density} onChange={setDensity} />
                    </div>
                )}

                <div className="ent-attr__table-wrap trn-grid ent-scroll">
                    <div className="trn-grid__head">
                        <span className="trn-col-lvl">Ур.</span>
                        <span className="trn-col-entity">Сущность узла</span>
                        <span className="trn-col-hop">Переход от родителя</span>
                        {!compact && <span className="trn-col-rules">Правила</span>}
                        <span className="trn-col-state" />
                    </div>

                    {dragKey && (
                        <div
                            className={cx('ent-tree__rootdrop', overRoot && 'ent-tree__rootdrop--on')}
                            onDragOver={(e) => { e.preventDefault(); setOverRoot(true); setOverKey(null); }}
                            onDragLeave={() => setOverRoot(false)}
                            onDrop={(e) => { e.preventDefault(); dropRoot(); }}
                        >↥ Отпустите здесь — ветка станет дочерней для корня</div>
                    )}

                    {rows.length === 0 && (
                        <EmptyState icon="⌕" title="Ничего не найдено" hint="Измените поисковый запрос." />
                    )}

                    {rows.map((n) => {
                        const iss = validation.byNode.get(n.key);
                        const hasKids = n.children.length > 0;
                        const open = !folded.has(n.key) || !!keep;
                        const bad = dragKey ? (dragKey === n.key || isInside(parsePathKey(dragKey), n.path)) : false;
                        const isRoot = n.depth === 0;
                        const indent = Math.min(n.depth, MAX_INDENT) * INDENT;
                        return (
                            <div
                                key={n.key}
                                ref={(el) => { if (el) rowRefs.current.set(n.key, el); else rowRefs.current.delete(n.key); }}
                                className={cx(
                                    'trn-node',
                                    isRoot && 'trn-node--root',
                                    n.key === selectedKey && 'trn-node--selected',
                                    checked.has(n.key) && 'trn-node--checked',
                                    dragKey === n.key && 'trn-node--dragging',
                                    overKey === n.key && !bad && 'trn-node--drop',
                                    overKey === n.key && bad && 'trn-node--forbidden',
                                )}
                                style={{ ['--indent' as never]: `${indent}px`, ['--depth' as never]: n.depth }}
                                draggable={!isRoot}
                                onDragStart={(e) => { if (isRoot) return; setDragKey(n.key); e.dataTransfer.effectAllowed = 'move'; }}
                                onDragEnd={() => { setDragKey(null); setOverKey(null); setOverRoot(false); }}
                                onDragOver={(e) => { if (!dragKey) return; e.preventDefault(); setOverRoot(false); if (overKey !== n.key) setOverKey(n.key); }}
                                onDragLeave={() => { if (overKey === n.key) setOverKey(null); }}
                                onDrop={(e) => { e.preventDefault(); dropOn(n); }}
                                onClick={() => onSelect(n.key)}
                            >
                                <span className="trn-col-lvl">
                                    <span className={cx('trn-node__lvl', isRoot && 'trn-node__lvl--root')}>{n.depth + 1}</span>
                                </span>

                                <span className="trn-col-entity">
                                    <span className="trn-node__indent" aria-hidden="true">
                                        {n.depth > MAX_INDENT && <i className="trn-node__deep">+{n.depth - MAX_INDENT}</i>}
                                    </span>
                                    {!isRoot ? (
                                        <input
                                            type="checkbox"
                                            className="ent-check trn-node__check"
                                            checked={checked.has(n.key)}
                                            onClick={(e) => e.stopPropagation()}
                                            onChange={() => setChecked((prev) => {
                                                const s = new Set(prev);
                                                if (s.has(n.key)) s.delete(n.key); else s.add(n.key);
                                                return s;
                                            })}
                                        />
                                    ) : <span className="trn-node__check trn-node__check--spacer" />}
                                    <button
                                        type="button"
                                        className={cx('trn-node__chev', !hasKids && 'trn-node__chev--leaf')}
                                        tabIndex={hasKids ? 0 : -1}
                                        aria-label={open ? 'Свернуть' : 'Развернуть'}
                                        onClick={(e) => { e.stopPropagation(); if (hasKids) toggleFold(n.key); }}
                                    >{hasKids ? (open ? '▾' : '▸') : '·'}</button>
                                    <span className="trn-node__names">
                                        <b className="trn-node__name">
                                            <Highlight text={compact ? (n.entityRef || '—') : n.entityName} query={sq.text} />
                                        </b>
                                        {!compact && <code className="trn-node__id">{n.entityRef || '—'}</code>}
                                    </span>
                                </span>

                                <span className="trn-col-hop">
                                    {isRoot ? (
                                        <span className="trn-node__origin">корень дерева</span>
                                    ) : (
                                        <span className="trn-node__hop">
                                            <span
                                                className={cx('trn-xlink', !n.linkage && 'trn-xlink--missing', !n.matched && n.linkage && 'trn-xlink--warn')}
                                                title={n.linkage
                                                    ? `${n.linkage.fqid}\n${n.linkage.name}\nСторона узла: ${n.childSide}`
                                                    : `Связь «${n.linkageRef}» не найдена`}
                                            >
                                                <span className="trn-xlink__glyph" aria-hidden="true">{!n.linkage ? '⚠' : '⇄'}</span>
                                                {n.linkage?.external && <span className="trn-xlink__domain">{n.linkage.domainId}/</span>}
                                                <code className="trn-xlink__id"><Highlight text={n.linkageRef || '—'} query={sq.text} /></code>
                                            </span>
                                            {!compact && (
                                                <span className="trn-node__from" title={`${n.parentEntityName}\n${n.parentEntityFqid ?? ''}`}>
                                                    из <b>{n.parentEntityName}</b>
                                                </span>
                                            )}
                                        </span>
                                    )}
                                </span>

                                {!compact && (
                                    <span className="trn-col-rules">
                                        {!isRoot && (
                                            <span className="trn-tag trn-tag--side" title={`Сторона связи, на которой находится этот узел: ${n.childSide}`}>
                                                S{n.childSide}
                                            </span>
                                        )}
                                        {n.maxInstances !== undefined && (
                                            <span className="trn-tag" title={`maxInstances: ${n.maxInstances}`}>◱ {n.maxInstances}</span>
                                        )}
                                        {n.maxChildren !== undefined && (
                                            <span className="trn-tag" title={`maxChildren: ${n.maxChildren}`}>⑂ {n.maxChildren}</span>
                                        )}
                                    </span>
                                )}

                                <span className="trn-col-state">
                                    <IssueBadge errors={iss?.errors ?? 0} warnings={iss?.warnings ?? 0} />
                                    <button
                                        className="ent-iconbtn trn-node__add"
                                        title="Добавить дочерний узел"
                                        onClick={(e) => { e.stopPropagation(); openBuilder(n); }}
                                    >+</button>
                                </span>
                            </div>
                        );
                    })}
                </div>

                <div className="ent-attr__foot">
                    <span>{rows.length} из {nodes.length} узлов</span>
                    {validation.errors > 0 && <span className="ent-attr__foot-err">✕ {validation.errors} ошибок</span>}
                    <div className="ent-toolbar__spacer" />
                    <span><Kbd>↑</Kbd><Kbd>↓</Kbd> выбор</span>
                    <span><Kbd>←</Kbd><Kbd>→</Kbd> ветки</span>
                    <span>перетащите узел на другой — смена родителя</span>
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
                    setInspectorW(clamp(d.w + (d.x - e.clientX), 350, 720));
                }}
                onPointerUp={(e) => {
                    splitDrag.current = null;
                    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ }
                }}
            />
            <div className="ent-attr__backdrop" onClick={() => onSelect(null)} />

            <aside className="ent-inspector">
                {selected ? (
                    <TreeNodeInspector
                        tree={tree}
                        node={selected}
                        chain={chain}
                        siblingCount={siblingCount}
                        onClose={() => onSelect(null)}
                        onSelect={onSelect}
                        onAddChild={openBuilder}
                        onDeleted={() => onSelect(selected.parentKey ?? 'root')}
                    />
                ) : (
                    <div className="ent-inspector__empty ent-scroll">
                        <div className="ent-inspector__empty-icon">⌸</div>
                        <h3 className="ent-inspector__empty-title">Узел дерева</h3>
                        <p className="ent-inspector__empty-hint">
                            Выберите узел слева: в панели появятся путь от корня, карточка перехода
                            от родителя и настройки ограничений.
                        </p>
                        <div className="ent-inspector__empty-actions">
                            <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => openBuilder(root)}>
                                ✦ Собрать ветку
                            </button>
                        </div>
                        <div className="trn-typecard">
                            <div className="ent-label">Тип: {TREE_TYPES.find((t) => t.value === (tree.type ?? 'ordinary'))?.label}</div>
                            <div className="ent-hint">{TREE_TYPES.find((t) => t.value === (tree.type ?? 'ordinary'))?.details}</div>
                        </div>
                        {validation.errors > 0 && (
                            <div className="ent-inspector__empty-issues">
                                <div className="ent-label">Проблемы дерева</div>
                                {validation.issues.filter((i) => i.severity === 'error').slice(0, 6).map((i, k) => (
                                    <button key={k} className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => i.nodeKey && onSelect(i.nodeKey)}>
                                        ✕ {i.message}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </aside>

            <BranchBuilderModal
                open={!!builder}
                treeId={tree.id}
                parentPath={builder?.path ?? []}
                startEntity={builder?.entity ?? tree.hierarchy?.entity ?? ''}
                onClose={() => setBuilder(null)}
                onBuilt={(p) => onSelect(p.join('/'))}
            />

            <ConfirmDialog
                open={pendingBulk}
                title={`Удалить ${bulkPaths.length} веток?`}
                description={
                    <div className="ent">
                        <p>Выбранные узлы и все их дочерние переходы будут удалены из дерева.</p>
                        <p className="ent-hint">
                            {bulkPaths.map((p) => p.join('/')).slice(0, 8).join(', ')}
                            {bulkPaths.length > 8 ? ` …и ещё ${bulkPaths.length - 8}` : ''}
                        </p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingBulk(false)}
                onConfirm={() => {
                    const sorted = [...bulkPaths].sort((a, b) => b.length - a.length || b[b.length - 1] - a[a.length - 1]);
                    commit((d) => { sorted.forEach((p) => removeNode(d, tree.id, p)); });
                    setChecked(new Set());
                    setPendingBulk(false);
                    onSelect(null);
                    toast.success('Ветки удалены', 'Отмена — Ctrl+Z.');
                }}
            />
        </div>
    );
};
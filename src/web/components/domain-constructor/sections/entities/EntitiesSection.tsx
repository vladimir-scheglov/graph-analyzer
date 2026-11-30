import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { EntityDetail } from './EntityDetail';
import { AddEntityModal } from './AddEntityModal';
import { EntityWizardModal } from './EntityWizardModal';
import { EntityTree } from './EntityTree';
import { deleteEntity, updateEntityField } from './entity-handlers';
import { validateEntityAttributes } from './attribute-validation';
import { findEntityUsages, groupUsages } from './entity-usages';
import { entityFqid, isEntityPublished } from './entity-publication';
import { attrsOf, GRAPH_COLOR_HEX } from './entity-utils';
import {
    buildEntityTree, filterTreeKeys, flattenTree, parentChain, parentKeysWithChildren,
} from './entity-tree';
import { cx, IssueBadge, Kbd, SearchField } from './ui';
import { useCollapsed } from '../../ui/collapse';

export const ENT_DELETE_EVENT = 'ent:request-delete';

type StatusFilter = 'all' | 'draft' | 'issues';
type ListMode = 'list' | 'tree';

const MODE_KEY = 'dc.entities.listMode';
const DENSITY_KEY = 'dc.entities.density';

const readMode = (): ListMode => {
    try { return localStorage.getItem(MODE_KEY) === 'tree' ? 'tree' : 'list'; } catch { return 'list'; }
};

const ListIcon: FC = () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M5.5 3.5h9M5.5 8h9M5.5 12.5h9" />
        <circle cx="2.4" cy="3.5" r="1.1" />
        <circle cx="2.4" cy="8" r="1.1" />
        <circle cx="2.4" cy="12.5" r="1.1" />
    </svg>
);

const TreeIcon: FC = () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="1.2" y="1.4" width="5" height="3.2" rx="1" />
        <rect x="9.4" y="6.4" width="5.4" height="3.2" rx="1" />
        <rect x="9.4" y="11.4" width="5.4" height="3.2" rx="1" />
        <path d="M3.7 4.6v8.4h5.7M3.7 8h5.7" />
    </svg>
);

export const EntitiesSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const isPublished = useEditorStore((s) => s.isPublished);

    const [addOpen, setAddOpen] = useState(false);
    const [wizardOpen, setWizardOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState<StatusFilter>('all');
    const { collapsed, toggle: toggleList, setCollapsed } = useCollapsed('entities.list');
    const [listMode, setListMode] = useState<ListMode>(readMode);
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const [folded, setFolded] = useState<Set<string>>(new Set());
    const [pendingReparent, setPendingReparent] = useState<{
        entityId: string; parentRef: string | null; parentLabel: string;
        oldParent: string | null; published: boolean;
    } | null>(null);

    const itemRefs = useRef(new Map<string, HTMLButtonElement>());
    const sq = useMemo(() => parseSearchQuery(query), [query]);
    const compact = density === 'compact';
    // В плотном режиме фильтры по статусу скрыты — они не должны фильтровать незаметно.
    const activeStatus: StatusFilter = compact ? 'all' : status;

    const selectedId = selectionKey?.startsWith('entity:')
        ? selectionKey.slice('entity:'.length).split('/')[0]
        : null;

    const issueCounts = useMemo(() => {
        const map = new Map<string, { errors: number; warnings: number }>();
        for (const e of schema.entities) {
            let errors = 0; let warnings = 0;
            for (const v of validateEntityAttributes(e.attributes, schema).values()) {
                errors += v.errors.length; warnings += v.warnings.length;
            }
            map.set(e.id, { errors, warnings });
        }
        return map;
    }, [schema]);

    const draftIds = useMemo(() => {
        const set = new Set<string>();
        for (const e of schema.entities) {
            if (!modelIndex.entitiesByFqid?.[entityFqid(schema, e.id)]) set.add(e.id);
        }
        return set;
    }, [schema, modelIndex]);

    const errorTotal = useMemo(
        () => [...issueCounts.values()].reduce((n, v) => n + v.errors, 0), [issueCounts],
    );
    const errorEntities = useMemo(
        () => [...issueCounts.values()].filter((v) => v.errors > 0).length, [issueCounts],
    );

    const matches = (e: (typeof schema.entities)[number]) => {
        if (activeStatus === 'draft' && !draftIds.has(e.id)) return false;
        if (activeStatus === 'issues') {
            const v = issueCounts.get(e.id);
            if (!v || v.errors + v.warnings === 0) return false;
        }
        return matchesQuery(sq, { id: e.id, names: [e.name] });
    };

    const filtered = useMemo(
        () => schema.entities.filter(matches),
        [schema.entities, sq, activeStatus, draftIds, issueCounts], // eslint-disable-line react-hooks/exhaustive-deps
    );

    const tree = useMemo(() => buildEntityTree(schema, modelIndex), [schema, modelIndex]);

    const treeFilter = useMemo(() => {
        if (listMode !== 'tree') return null;
        if (!sq.active && activeStatus === 'all') return null;
        return filterTreeKeys(tree, (n) => (n.entity ? matches(n.entity) : false));
    }, [tree, listMode, sq, activeStatus, draftIds, issueCounts]); // eslint-disable-line react-hooks/exhaustive-deps

    const forcedOpen = treeFilter?.autoExpand ?? new Set<string>();
    const keep = treeFilter?.keep ?? null;

    const treeRows = useMemo(() => {
        if (listMode !== 'tree') return [];
        return flattenTree(tree.roots, (key) => forcedOpen.has(key) || !folded.has(key), keep);
    }, [tree, listMode, folded, keep, forcedOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    const treeSelectable = useMemo(
        () => treeRows.filter((n) => !n.external).map((n) => n.id), [treeRows],
    );

    const registerRef = (id: string, el: HTMLButtonElement | null) => {
        if (el) itemRefs.current.set(id, el); else itemRefs.current.delete(id);
    };

    const changeDensity = (next: Density) => {
        setDensity(next);
        if (next === 'compact') setStatus('all');
    };

    useEffect(() => {
        try { localStorage.setItem(MODE_KEY, listMode); } catch { /* noop */ }
    }, [listMode]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        const handler = (e: Event) => setPendingDelete((e as CustomEvent<string>).detail);
        window.addEventListener(ENT_DELETE_EVENT, handler);
        return () => window.removeEventListener(ENT_DELETE_EVENT, handler);
    }, []);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, listMode, density, schema.entities.length, treeRows.length]);

    useEffect(() => {
        if (listMode !== 'tree' || !selectedId) return;
        const key = tree.keyOfEntity.get(selectedId.toLowerCase());
        if (!key) return;
        const chain = parentChain(key, tree.parentOf);
        if (!chain.some((k) => folded.has(k))) return;
        setFolded((prev) => {
            const next = new Set(prev);
            chain.forEach((k) => next.delete(k));
            return next;
        });
    }, [selectedId, listMode, tree]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!selectedId) return;
        if (!filtered.some((e) => e.id === selectedId)) { setQuery(''); setStatus('all'); }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const navIds = listMode === 'list' ? filtered.map((e) => e.id) : treeSelectable;
    const shownCount = listMode === 'tree' ? treeSelectable.length : filtered.length;

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;

        if (listMode === 'tree' && selectedId && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            const key = tree.keyOfEntity.get(selectedId.toLowerCase());
            if (!key) return;
            e.preventDefault();
            const node = tree.byKey.get(key)!;
            const isOpen = !folded.has(key) && node.children.length > 0;
            if (e.key === 'ArrowRight') {
                if (node.children.length && !isOpen) {
                    setFolded((prev) => { const n = new Set(prev); n.delete(key); return n; });
                } else {
                    const kid = node.children.find((c) => !c.external);
                    if (kid) select(`entity:${kid.id}`);
                }
            } else if (isOpen) {
                setFolded((prev) => new Set(prev).add(key));
            } else {
                const parentKey = tree.parentOf.get(key);
                const parentNode = parentKey ? tree.byKey.get(parentKey) : null;
                if (parentNode && !parentNode.external) select(`entity:${parentNode.id}`);
            }
            return;
        }

        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        if (!navIds.length) return;
        const i = selectedId ? navIds.indexOf(selectedId) : -1;
        const next = navIds[Math.min(navIds.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`entity:${next}`);
    };

    const toggleNode = (key: string) => setFolded((prev) => {
        const n = new Set(prev);
        if (n.has(key)) n.delete(key); else n.add(key);
        return n;
    });

    const applyReparent = (entityId: string, parentRef: string | null) => {
        commit((d) => updateEntityField(d, entityId, 'inherits', parentRef ?? undefined));
        if (parentRef) {
            const key = tree.keyOfEntity.get(parentRef.toLowerCase()) ?? parentRef.toLowerCase();
            setFolded((prev) => { const n = new Set(prev); n.delete(key); return n; });
        }
        select(`entity:${entityId}`);
        toast.success(
            parentRef ? `Родитель «${entityId}» → ${parentRef}` : `Наследование «${entityId}» отключено`,
            'Отмена — Ctrl+Z.',
        );
    };

    const requestReparent = (entityId: string, parentRef: string | null, parentLabel: string) => {
        const ent = schema.entities.find((e) => e.id === entityId);
        if (!ent) return;
        const published = isEntityPublished(schema, modelIndex, entityId, isPublished);
        if (published || ent.inherits) {
            setPendingReparent({ entityId, parentRef, parentLabel, oldParent: ent.inherits ?? null, published });
            return;
        }
        applyReparent(entityId, parentRef);
    };

    const deleteObj = pendingDelete ? schema.entities.find((e) => e.id === pendingDelete) : null;
    const usages = useMemo(
        () => (pendingDelete ? findEntityUsages(schema, pendingDelete) : []), [schema, pendingDelete],
    );
    const breakingDelete = !!pendingDelete
        && isEntityPublished(schema, modelIndex, pendingDelete, isPublished);
    const groupedUsages = useMemo(() => groupUsages(usages), [usages]);

    const STATUS: Array<{ key: StatusFilter; label: string; n: number }> = [
        { key: 'all', label: 'Все', n: schema.entities.length },
        { key: 'draft', label: 'Новые', n: draftIds.size },
        { key: 'issues', label: 'С ошибками', n: errorEntities },
    ];

    const rootsCount = tree.roots.length;
    const foldedAll = parentKeysWithChildren(tree).every((k) => folded.has(k));

    return (
        <div className={cx('dc-section', 'ent', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список сущностей" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.entities.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Сущности</span>
                                    <span className="ent-list__count">{schema.entities.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && (
                                        <span className="ent-list__alarm" title={`${errorTotal} ошибок в разделе`}>✕ {errorTotal}</span>
                                    )}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск сущности…"
                                        idOnlyPlaceholder="Поиск только по ID сущности…"
                                        ariaLabel="Поиск сущности"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--square"
                                        title="Мастер: сущность + CRUD-набор (список, карточка, действия, меню)"
                                        aria-label="Мастер новой сущности"
                                        onClick={() => setWizardOpen(true)}
                                    >⚡</button>
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новая сущность"
                                        aria-label="Новая сущность"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего сущностей">
                                        <b>{shownCount}</b><span>/ {schema.entities.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <div className="dc-viewgroup" role="group" aria-label="Режим списка">
                                        <button
                                            type="button"
                                            className={cx('dc-viewbtn', listMode === 'list' && 'dc-viewbtn--on')}
                                            title="Список — плоский перечень сущностей"
                                            aria-label="Список"
                                            aria-pressed={listMode === 'list'}
                                            onClick={() => setListMode('list')}
                                        ><ListIcon /></button>
                                        <button
                                            type="button"
                                            className={cx('dc-viewbtn', listMode === 'tree' && 'dc-viewbtn--on')}
                                            title="Дерево — иерархия наследования"
                                            aria-label="Дерево"
                                            aria-pressed={listMode === 'tree'}
                                            onClick={() => setListMode('tree')}
                                        ><TreeIcon /></button>
                                    </div>
                                    <DensityToggle value={density} onChange={changeDensity} />
                                </div>

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span>
                                        поиск только по идентификаторам
                                    </div>
                                )}
                            </div>

                            {listMode === 'tree' && (
                                <div className="ent-tree__bar">
                                    <span>{rootsCount} {rootsCount === 1 ? 'корень' : 'корней'}</span>
                                    <span className="ent-list__spacer" />
                                    <button
                                        className="ent-iconbtn"
                                        title={foldedAll ? 'Развернуть все ветки' : 'Свернуть все ветки'}
                                        onClick={() => setFolded(foldedAll ? new Set() : new Set(parentKeysWithChildren(tree)))}
                                    >{foldedAll ? '⊞' : '⊟'}</button>
                                </div>
                            )}

                            <div className="ent-list__items ent-scroll">
                                {schema.entities.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">◈</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Нет сущностей</div>
                                        <div className="ent-empty__hint">Создайте первую сущность — основу домена.</div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>+ Новая сущность</button>
                                    </div>
                                )}

                                {schema.entities.length > 0 && listMode === 'list' && filtered.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">
                                            {sq.idOnly ? 'Ни один ID не содержит запрос.' : 'Измените поиск или фильтр.'}
                                        </div>
                                    </div>
                                )}

                                {schema.entities.length > 0 && listMode === 'tree' && treeRows.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">В дереве нет веток, подходящих под фильтр.</div>
                                    </div>
                                )}

                                {listMode === 'tree' && treeRows.length > 0 && (
                                    <EntityTree
                                        rows={treeRows}
                                        byKey={tree.byKey}
                                        parentOf={tree.parentOf}
                                        keep={keep}
                                        collapsed={folded}
                                        forcedOpen={forcedOpen}
                                        onToggle={toggleNode}
                                        selectedId={selectedId}
                                        onSelect={(id) => select(`entity:${id}`)}
                                        issueCounts={issueCounts}
                                        draftIds={draftIds}
                                        registerRef={registerRef}
                                        onReparent={requestReparent}
                                        highlight={sq.text}
                                        compact={compact}
                                    />
                                )}

                                {listMode === 'list' && filtered.map((e, i) => {
                                    const requiredCount = attrsOf(e).filter((a) =>
                                        (a.constraints ?? []).some((c) => c.kind === 'required')).length;
                                    const iss = issueCounts.get(e.id);
                                    const accent = e.graphView?.iconColor
                                        ? GRAPH_COLOR_HEX[e.graphView.iconColor]
                                        : e.kind === 'abstract' ? 'var(--ent-violet)'
                                            : e.kind === 'static' ? 'var(--ent-teal)' : 'var(--ent-primary)';
                                    return (
                                        <button
                                            key={e.id}
                                            ref={(el) => registerRef(e.id, el)}
                                            type="button"
                                            className={cx('ent-entity-item', e.id === selectedId && 'ent-entity-item--active')}
                                            style={{ ['--item-accent' as never]: accent, animationDelay: `${Math.min(i * 22, 220)}ms` }}
                                            onClick={() => select(`entity:${e.id}`)}
                                            title={`${e.name || e.id}\n${entityFqid(schema, e.id)}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={e.name || e.id} query={sq.text} />
                                                    </span>
                                                    {e.scanTarget && <span title="Цель сканирования">🎯</span>}
                                                    <IssueBadge errors={iss?.errors ?? 0} warnings={iss?.warnings ?? 0} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={e.id} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill ent-pill--accent">{attrsOf(e).length} атр.</span>
                                                    {requiredCount > 0 && <span className="ent-pill ent-pill--warn">{requiredCount} обяз.</span>}
                                                    {draftIds.has(e.id) && <span className="ent-pill ent-pill--draft">новая</span>}
                                                    {(e.identification?.length ?? 0) > 0 && <span className="ent-pill">⚯ {e.identification!.length}</span>}
                                                    {e.inherits && <span className="ent-pill">↳ {e.inherits.split('/').pop()}</span>}
                                                    {e.kind && e.kind !== 'regular' && <span className="ent-pill ent-pill--kind">{e.kind}</span>}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={iss?.errors ?? 0} warnings={iss?.warnings ?? 0} />
                                                    {e.scanTarget && <span className="ent-entity-item__flag" title="Цель сканирования">🎯</span>}
                                                    {e.inherits && <span className="ent-tree__flag" title={`Наследует ${e.inherits}`}>↳</span>}
                                                    {draftIds.has(e.id) && <span className="ent-tree__draft" title="Нет в опубликованной модели">●</span>}
                                                    <span className="ent-tree__count" title="Атрибутов">{attrsOf(e).length}</span>
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить сущность"
                                                onClick={(ev) => { ev.stopPropagation(); setPendingDelete(e.id); }}
                                            >×</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="ent-list__foot">
                                {listMode === 'tree' ? (
                                    <><Kbd>←</Kbd><Kbd>→</Kbd> ветки · перетащите узел, чтобы сменить родителя</>
                                ) : (
                                    <><Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID</>
                                )}
                            </div>
                        </>
                    )}
                </aside>

                <main className="ent-main">
                    <EntityDetail />
                </main>
            </div>

            <AddEntityModal open={addOpen} onClose={() => setAddOpen(false)} />
            <EntityWizardModal open={wizardOpen} onClose={() => setWizardOpen(false)} />

            <ConfirmDialog
                open={!!pendingReparent}
                title={pendingReparent?.parentRef
                    ? `Сменить родителя «${pendingReparent?.entityId}»?`
                    : `Убрать наследование «${pendingReparent?.entityId}»?`}
                confirmLabel="Применить"
                danger={false}
                description={
                    <div className="ent">
                        {pendingReparent?.published && (
                            <div className="ent-banner ent-banner--error">
                                Сущность опубликована: смена родителя меняет состав доступных атрибутов,
                                правил и интерфейсов для всех её объектов.
                            </div>
                        )}
                        <p>
                            {pendingReparent?.oldParent
                                ? <>Текущий родитель <b>{pendingReparent.oldParent}</b> будет заменён на <b>{pendingReparent?.parentLabel}</b>.</>
                                : <>Родителем станет <b>{pendingReparent?.parentLabel}</b>.</>}
                        </p>
                        <p className="ent-hint">
                            Атрибуты, правила, действия и интерфейсы прежнего родителя перестанут применяться.
                            Отмена — ↶ (Ctrl+Z).
                        </p>
                    </div>
                }
                onCancel={() => setPendingReparent(null)}
                onConfirm={() => {
                    if (pendingReparent) applyReparent(pendingReparent.entityId, pendingReparent.parentRef);
                    setPendingReparent(null);
                }}
            />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить сущность «${pendingDelete}»?`}
                confirmLabel={breakingDelete ? 'Всё равно удалить' : 'Удалить'}
                description={
                    <div className="ent">
                        <p>
                            Будут удалены {attrsOf(deleteObj).length ?? 0} атрибутов,
                            {' '}{deleteObj?.sorting?.length ?? 0} правил сортировки,
                            {' '}{deleteObj?.identification?.length ?? 0} правил идентификации
                            {' '}и {deleteObj?.reconciliation?.length ?? 0} правил реконсиляции.
                        </p>
                        {breakingDelete && (
                            <div className="ent-banner ent-banner--error">
                                Сущность есть в опубликованной версии домена. Её удаление несовместимо
                                с предыдущей версией — публикация будет отклонена.
                            </div>
                        )}
                        {usages.length > 0 ? (
                            <>
                                <p style={{ marginTop: 10 }}>
                                    На сущность ссылается <b>{usages.length}</b> элементов схемы — ссылки станут битыми:
                                </p>
                                <div className="ent-usage-scroll ent-scroll">
                                    {groupedUsages.map(([group, list]) => (
                                        <div key={group} className="ent-usage-group">
                                            <div className="ent-usage-group__title">{group} · {list.length}</div>
                                            {list.slice(0, 6).map((u, i) => (
                                                <div key={i} className="ent-usage">
                                                    <span className="ent-usage__title">{u.label}</span>
                                                    {u.hint && <span className="ent-usage__hint">{u.hint}</span>}
                                                </div>
                                            ))}
                                            {list.length > 6 && <div className="ent-hint">…и ещё {list.length - 6}</div>}
                                        </div>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <p className="ent-hint" style={{ marginTop: 8 }}>
                                Ссылок на сущность не найдено — удаление безопасно.
                            </p>
                        )}
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    commit((d) => deleteEntity(d, id));
                    if (selectedId === id) select(null);
                    toast.success(`Сущность «${id}» удалена`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                    setActiveTab('entities');
                }}
            />
        </div>
    );
};
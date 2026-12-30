import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useIdleMemo } from '../../perf/use-idle-memo';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField } from '../entities/ui';
import { AddTransitiveModal } from './AddTransitiveModal';
import { TransitiveDetail } from './TransitiveDetail';
import { deleteTransitive } from './transitiveLinkages-handlers';
import {
    allJoinIds, findPublishedTransitive, findTreeUsages, groupUsages,
    shortRef, transitiveIndexAvailable, treeDepth, validateTransitive,
} from './transitive-model';
import { useCollapsed } from '../../ui/collapse';

export const TRN_DELETE_EVENT = 'trn:request-delete';

type StatusFilter = 'all' | 'draft' | 'issues';
const DENSITY_KEY = 'dc.transitive.listDensity';
const EMPTY_TRANSITIVE_VALIDATION = new Map<string, ReturnType<typeof validateTransitive>>();

export const TransitiveLinkagesSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [addOpen, setAddOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState<StatusFilter>('all');
    const { collapsed, toggle: toggleList, setCollapsed } = useCollapsed('transitiveLinkages.list');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const indexReady = transitiveIndexAvailable(modelIndex);
    const activeStatus: StatusFilter = compact ? 'all' : status;

    const selectedId = selectionKey?.startsWith('transitive:')
        ? selectionKey.slice('transitive:'.length).split('/')[0]
        : null;

    // P21: валидация всех транзитивов — в idle, не блокирует коммит/ввод.
    const validationState = useIdleMemo(() => {
        const map = new Map<string, ReturnType<typeof validateTransitive>>();
        for (const t of schema.transitiveLinkages) map.set(t.id, validateTransitive(schema, modelIndex, t));
        return map;
    }, [schema, modelIndex]);
    const validation = validationState.value ?? EMPTY_TRANSITIVE_VALIDATION;

    const draftIds = useMemo(() => {
        const set = new Set<string>();
        if (!indexReady) return set;
        for (const t of schema.transitiveLinkages) {
            if (!findPublishedTransitive(schema, modelIndex, t.id)) set.add(t.id);
        }
        return set;
    }, [schema, modelIndex, indexReady]);

    const errorTotal = useMemo(
        () => [...validation.values()].reduce((n, v) => n + v.errors, 0), [validation],
    );
    const errorTrees = useMemo(
        () => [...validation.values()].filter((v) => v.errors > 0).length, [validation],
    );

    const visible = useMemo(() => schema.transitiveLinkages.filter((t) => {
        if (activeStatus === 'draft' && !draftIds.has(t.id)) return false;
        if (activeStatus === 'issues') {
            const v = validation.get(t.id);
            if (!v || v.errors + v.warnings === 0) return false;
        }
        return matchesQuery(sq, {
            id: t.id,
            names: [t.entity, t.description, ...allJoinIds(t), ...(t.joins ?? []).map((j) => j.linkage)],
        });
    }), [schema.transitiveLinkages, sq, activeStatus, draftIds, validation]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        const handler = (e: Event) => setPendingDelete((e as CustomEvent<string>).detail);
        window.addEventListener(TRN_DELETE_EVENT, handler);
        return () => window.removeEventListener(TRN_DELETE_EVENT, handler);
    }, []);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.transitiveLinkages.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((t) => t.id === selectedId)) { setQuery(''); setStatus('all'); }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((t) => t.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`transitive:${next}`);
    };

    const deleteObj = pendingDelete ? schema.transitiveLinkages.find((t) => t.id === pendingDelete) : null;
    const usages = useMemo(
        () => (deleteObj ? findTreeUsages(schema, deleteObj) : []), [schema, deleteObj],
    );
    const breaking = !!pendingDelete && !!findPublishedTransitive(schema, modelIndex, pendingDelete);

    const STATUS: Array<{ key: StatusFilter; label: string; n: number }> = [
        { key: 'all', label: 'Все', n: schema.transitiveLinkages.length },
        ...(indexReady ? [{ key: 'draft' as StatusFilter, label: 'Новые', n: draftIds.size }] : []),
        { key: 'issues', label: 'С ошибками', n: errorTrees },
    ];

    return (
        <div className={cx('dc-section', 'ent', 'trn', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список деревьев" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.transitiveLinkages.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Транзитивные связи</span>
                                    <span className="ent-list__count">{schema.transitiveLinkages.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: дерево, сущность, звено…"
                                        idOnlyPlaceholder="Поиск только по ID дерева…"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новое дерево транзитивных связей"
                                        aria-label="Новое дерево"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего">
                                        <b>{visible.length}</b><span>/ {schema.transitiveLinkages.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={(d) => { setDensity(d); if (d === 'compact') setStatus('all'); }} />
                                </div>

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам
                                    </div>
                                )}
                            </div>

                            <div className="ent-list__items ent-scroll">
                                {schema.transitiveLinkages.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">⇄</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Деревьев пока нет</div>
                                        <div className="ent-empty__hint">
                                            Транзитивные связи показывают данные объектов, связанных через цепочку
                                            отношений — например, город офиса, в котором стоит оборудование.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать дерево
                                        </button>
                                    </div>
                                )}
                                {schema.transitiveLinkages.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">Измените поиск или фильтр.</div>
                                    </div>
                                )}

                                {visible.map((t, i) => {
                                    const v = validation.get(t.id);
                                    const joins = allJoinIds(t).length;
                                    const depth = treeDepth(t);
                                    const draft = draftIds.has(t.id);
                                    return (
                                        <button
                                            key={t.id}
                                            ref={(el) => { if (el) itemRefs.current.set(t.id, el); else itemRefs.current.delete(t.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', t.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: 'var(--ent-cyan)',
                                                animationDelay: `${Math.min(i * 22, 220)}ms`,
                                            }}
                                            onClick={() => select(`transitive:${t.id}`)}
                                            title={`${t.id}\nКорень: ${t.entity}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={shortRef(t.entity)} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={v?.errors ?? 0} warnings={v?.warnings ?? 0} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={t.id} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill ent-pill--accent">{joins} звеньев</span>
                                                    {depth > 0 && <span className="ent-pill">глубина {depth}</span>}
                                                    {indexReady && (draft
                                                        ? <span className="ent-pill ent-pill--draft">новое</span>
                                                        : <span className="ent-pill ent-pill--warn">🔒 опубл.</span>)}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={v?.errors ?? 0} warnings={v?.warnings ?? 0} />
                                                    {indexReady && draft && <span className="ent-tree__draft" title="Нет в модели">●</span>}
                                                    <span className="ent-tree__count" title="Звеньев">{joins}</span>
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить дерево"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(t.id); }}
                                            >×</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="ent-list__foot">
                                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID
                            </div>
                        </>
                    )}
                </aside>

                <main className="ent-main">
                    <TransitiveDetail />
                </main>
            </div>

            <AddTransitiveModal open={addOpen} onClose={() => setAddOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить дерево «${pendingDelete}»?`}
                confirmLabel={breaking ? 'Всё равно удалить' : 'Удалить'}
                description={
                    <div className="ent">
                        <p>Будет удалено звеньев: <b>{deleteObj ? allJoinIds(deleteObj).length : 0}</b>.</p>
                        {breaking && (
                            <div className="ent-banner ent-banner--error">
                                Дерево есть в опубликованной версии домена — удаление несовместимо с предыдущей версией.
                            </div>
                        )}
                        {usages.length > 0 ? (
                            <>
                                <p style={{ marginTop: 10 }}>
                                    На звенья ссылается <b>{usages.length}</b> элементов схемы — ссылки станут битыми:
                                </p>
                                <div className="ent-usage-scroll ent-scroll">
                                    {groupUsages(usages).map(([group, list]) => (
                                        <div key={group} className="ent-usage-group">
                                            <div className="ent-usage-group__title">{group} · {list.length}</div>
                                            {list.slice(0, 6).map((u, i) => (
                                                <div key={i} className="ent-usage">
                                                    <span className="ent-usage__title">{u.title}</span>
                                                    {u.hint && <span className="ent-usage__hint">{u.hint}</span>}
                                                </div>
                                            ))}
                                            {list.length > 6 && <div className="ent-hint">…и ещё {list.length - 6}</div>}
                                        </div>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <p className="ent-hint" style={{ marginTop: 8 }}>Ссылок на звенья не найдено — удаление безопасно.</p>
                        )}
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    commit((d) => deleteTransitive(d, id));
                    if (selectedId === id) select(null);
                    toast.success(`Дерево «${id}» удалено`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                    setActiveTab('transitiveLinkages');
                }}
            />
        </div>
    );
};
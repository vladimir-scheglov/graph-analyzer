import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useIdleMemo } from '../../perf/use-idle-memo';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { AddTreeModal } from './AddTreeModal';
import { TreeDetail } from './TreeDetail';
import { deleteTree } from './trees-handlers';
import {
    allNodes, findPublishedTree, findTreeUsages, groupUsages, resolveTree,
    treeDepth, treeIndexAvailable, TREE_TYPES, typeMeta, validateTree, type TreeType,
} from './tree-model';
import { useCollapsed } from '../../ui/collapse';

export const TREE_DELETE_EVENT = 'tree:request-delete';

type TypeFilter = 'all' | TreeType;

const DENSITY_KEY = 'dc.trees.listDensity';
const EMPTY_TREE_INFO = new Map<string, {
    root: string; rootName: string; nodes: number; depth: number; leaves: number;
    validation: ReturnType<typeof validateTree>;
}>();

const SHORT_TYPE: Record<TreeType, string> = {
    ordinary: 'Обычное',
    orderable: 'Порядок',
    multiparent: 'Мульти',
};

export const TreesSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [addOpen, setAddOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const { collapsed, toggle: toggleList, setCollapsed } = useCollapsed('trees.list');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const indexReady = treeIndexAvailable(modelIndex);

    const selectedId = selectionKey?.startsWith('tree:')
        ? selectionKey.slice('tree:'.length).split('/')[0]
        : null;

    // P21: структура + валидация деревьев — в idle, не блокирует коммит/ввод.
    const infoState = useIdleMemo(() => {
        const map = new Map<string, {
            root: string; rootName: string; nodes: number; depth: number; leaves: number;
            validation: ReturnType<typeof validateTree>;
        }>();
        for (const t of schema.trees) {
            const root = resolveTree(schema, modelIndex, t);
            map.set(t.id, {
                root: t.hierarchy?.entity ?? '',
                rootName: root.entityName,
                nodes: allNodes(root).length,
                depth: treeDepth(root),
                leaves: root.leafCount,
                validation: validateTree(schema, modelIndex, t),
            });
        }
        return map;
    }, [schema, modelIndex]);
    const info = infoState.value ?? EMPTY_TREE_INFO;

    const draftIds = useMemo(() => {
        const set = new Set<string>();
        if (!indexReady) return set;
        for (const t of schema.trees) {
            if (!findPublishedTree(schema, modelIndex, t.id)) set.add(t.id);
        }
        return set;
    }, [schema, modelIndex, indexReady]);

    const counts = useMemo(() => {
        const c: Record<TypeFilter, number> = {
            all: schema.trees.length, ordinary: 0, orderable: 0, multiparent: 0,
        };
        for (const t of schema.trees) c[(t.type ?? 'ordinary') as TreeType] += 1;
        return c;
    }, [schema.trees]);

    const errorTotal = useMemo(
        () => [...info.values()].reduce((n, v) => n + v.validation.errors, 0), [info],
    );

    const visible = useMemo(() => schema.trees.filter((t) => {
        if (typeFilter !== 'all' && (t.type ?? 'ordinary') !== typeFilter) return false;
        const meta = info.get(t.id);
        return matchesQuery(sq, {
            id: t.id,
            names: [t.name, meta?.root, meta?.rootName],
        });
    }), [schema.trees, sq, typeFilter, info]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        const handler = (e: Event) => setPendingDelete((e as CustomEvent<string>).detail);
        window.addEventListener(TREE_DELETE_EVENT, handler);
        return () => window.removeEventListener(TREE_DELETE_EVENT, handler);
    }, []);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.trees.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((t) => t.id === selectedId)) { setQuery(''); setTypeFilter('all'); }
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
        if (next) select(`tree:${next}`);
    };

    const deleteObj = pendingDelete ? schema.trees.find((t) => t.id === pendingDelete) : null;
    const usages = useMemo(
        () => (pendingDelete ? findTreeUsages(schema, pendingDelete, doc) : []),
        [schema, doc, pendingDelete],
    );
    const breaking = !!pendingDelete && !!findPublishedTree(schema, modelIndex, pendingDelete);

    return (
        <div className={cx('dc-section', 'ent', 'trn', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список деревьев" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.trees.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Деревья</span>
                                    <span className="ent-list__count">{schema.trees.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: дерево, корневая сущность…"
                                        idOnlyPlaceholder="Поиск только по ID дерева…"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новое дерево связей"
                                        aria-label="Новое дерево"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего деревьев">
                                        <b>{visible.length}</b><span>/ {schema.trees.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                <div className="trn-kindbar">
                                    <span className="trn-bar__label">Тип</span>
                                    <Segmented
                                        className="trn-bar__seg trn-kindbar__seg"
                                        active={typeFilter}
                                        onChange={(k) => setTypeFilter(k as TypeFilter)}
                                        tabs={[
                                            { key: 'all', label: 'Все', count: counts.all, title: 'Все типы деревьев' },
                                            ...TREE_TYPES.map((t) => ({
                                                key: t.value,
                                                label: `${t.glyph} ${SHORT_TYPE[t.value]}`,
                                                count: counts[t.value],
                                                title: `${t.label} — ${t.hint}`,
                                            })),
                                        ]}
                                    />
                                </div>

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам
                                    </div>
                                )}
                            </div>

                            <div className="ent-list__items ent-scroll">
                                {schema.trees.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">⌸</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Деревьев пока нет</div>
                                        <div className="ent-empty__hint">
                                            Дерево задаёт иерархию сущностей — например, страна → город → офис → оборудование.
                                            На его основе строятся древовидные представления и каталоги.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать дерево
                                        </button>
                                    </div>
                                )}
                                {schema.trees.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">
                                            {sq.idOnly
                                                ? 'Ни один ID не содержит запрос.'
                                                : typeFilter !== 'all'
                                                    ? 'В выбранном типе нет деревьев под этот запрос.'
                                                    : 'Измените поисковый запрос.'}
                                        </div>
                                        {(query || typeFilter !== 'all') && (
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => { setQuery(''); setTypeFilter('all'); }}
                                            >↺ Сбросить фильтры</button>
                                        )}
                                    </div>
                                )}

                                {visible.map((t, i) => {
                                    const meta = info.get(t.id);
                                    const v = meta?.validation;
                                    const tm = typeMeta(t.type ?? 'ordinary');
                                    const draft = draftIds.has(t.id);
                                    return (
                                        <button
                                            key={t.id}
                                            ref={(el) => { if (el) itemRefs.current.set(t.id, el); else itemRefs.current.delete(t.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', t.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: `var(${tm.hue})`,
                                                animationDelay: `${Math.min(i * 22, 220)}ms`,
                                            }}
                                            onClick={() => select(`tree:${t.id}`)}
                                            title={`${t.name || t.id}\n${schema.metadata.id}/${t.id}\nКорень: ${meta?.root ?? '—'}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={t.name || t.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={v?.errors ?? 0} warnings={v?.warnings ?? 0} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={t.id} query={sq.text} />
                                                </span>
                                                <span className="lnk-item__sides">
                                                    ⌸ <Highlight text={meta?.rootName ?? '—'} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill" style={{ color: `var(${tm.hue})`, borderColor: `color-mix(in srgb, var(${tm.hue}) 45%, transparent)` }}>
                                                        {tm.glyph} {tm.label}
                                                    </span>
                                                    <span className="ent-pill ent-pill--accent">{meta?.nodes ?? 1} узлов</span>
                                                    <span className="ent-pill">глубина {(meta?.depth ?? 0) + 1}</span>
                                                    {t.maxDepth !== undefined && <span className="ent-pill">max {t.maxDepth}</span>}
                                                    {indexReady && (draft
                                                        ? <span className="ent-pill ent-pill--draft">новое</span>
                                                        : <span className="ent-pill ent-pill--warn">🔒 опубл.</span>)}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={v?.errors ?? 0} warnings={v?.warnings ?? 0} />
                                                    <span style={{ color: `var(${tm.hue})`, fontWeight: 800 }} title={tm.hint}>{tm.glyph}</span>
                                                    {indexReady && draft && <span className="ent-tree__draft" title="Нет в модели">●</span>}
                                                    <span className="ent-tree__count" title="Узлов">{meta?.nodes ?? 1}</span>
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
                    <TreeDetail />
                </main>
            </div>

            <AddTreeModal open={addOpen} onClose={() => setAddOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить дерево «${pendingDelete}»?`}
                confirmLabel={breaking ? 'Всё равно удалить' : 'Удалить'}
                description={
                    <div className="ent">
                        <p>
                            Будет удалена вся иерархия ({info.get(pendingDelete ?? '')?.nodes ?? 0} узлов)
                            {' '}и {(deleteObj?.sorting?.length ?? 0)} правил сортировки.
                        </p>
                        {breaking && (
                            <div className="ent-banner ent-banner--error">
                                Дерево есть в опубликованной версии домена — удаление несовместимо с предыдущей версией.
                            </div>
                        )}
                        {usages.length > 0 ? (
                            <>
                                <p style={{ marginTop: 10 }}>
                                    На дерево ссылается <b>{usages.length}</b> элементов схемы — ссылки станут битыми:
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
                            <p className="ent-hint" style={{ marginTop: 8 }}>Ссылок на дерево не найдено — удаление безопасно.</p>
                        )}
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    commit((d) => deleteTree(d, id));
                    if (selectedId === id) select(null);
                    toast.success(`Дерево «${id}» удалено`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                    setActiveTab('trees');
                }}
            />
        </div>
    );
};
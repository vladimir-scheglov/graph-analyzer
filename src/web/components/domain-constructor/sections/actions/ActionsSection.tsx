import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { AddActionModal } from './AddActionModal';
import { ActionDetail } from './ActionDetail';
import {
    deleteAction, normalizeActionTypes, readAction,
} from './actions-handlers';
import {
    ACTION_GROUPS, ACTION_TYPES, actionIndexAvailable, entityInfo, findActionUsages, findPublishedAction,
    fqidOf, groupUsages, isLegacyType, shortRef, typeMeta, validateAction,
    type ActionGroup, type ActionType,
} from './action-model';
import { ActionKitModal } from './ActionKitModal';
import { ActionPanelEditor } from './ActionPanelEditor';
import { ActionPanelsList } from './ActionPanelsList';
import { buildPanelContext, type PanelLocation } from './action-panels';
import { buildPlacementIndex, placementSummary } from './action-reachability';
import { useCollapsed } from '../../ui/collapse';
import { normalizeModelIndex, safeSchema } from '../../resolver/model-index-safe';

export const ACT_DELETE_EVENT = 'act:request-delete';

type GroupFilter = ActionGroup | 'all';
type TypeFilter = 'all' | ActionType;

const DENSITY_KEY = 'dc.actions.density';

export const ActionsSection: FC = () => {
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
    const [group, setGroup] = useState<GroupFilter>('all');
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const { collapsed, toggle: toggleList, setCollapsed } = useCollapsed('actions.list');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());
    const [kitOpen, setKitOpen] = useState(false);
    const placementIndex = useMemo(() => buildPlacementIndex(schema, doc), [schema, doc]);
    const placement = useMemo(() => placementSummary(schema, placementIndex), [schema, placementIndex]);
    const [mode, setMode] = useState<'actions' | 'panels'>('actions');
    const [panelKey, setPanelKey] = useState<string | null>(null);
    const actionsIndexed = useMemo(() => actionIndexAvailable(modelIndex), [modelIndex]);

    const panelCtx = useMemo(() => buildPanelContext(doc, schema), [doc, schema]);
    const panelLocation: PanelLocation | null = useMemo(
        () => panelCtx.locations.find((l) => l.key === panelKey) ?? null,
        [panelCtx, panelKey],
    );

    useEffect(() => {
        if (mode !== 'panels' || panelLocation) return;
        const first = panelCtx.locations[0];
        if (first) setPanelKey(first.key);
    }, [mode, panelLocation, panelCtx]);

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';

    const selectedId = selectionKey?.startsWith('action:')
        ? selectionKey.slice('action:'.length).split('/')[0]
        : null;

    const info = useMemo(() => {
        const map = new Map<string, {
            type: string; entity: string; entityName: string; issues: ReturnType<typeof validateAction>;
        }>();
        const s = safeSchema(schema);
        const idx = normalizeModelIndex(modelIndex);
        for (const a of s.actions) {
            const raw = readAction(doc, a.id) ?? { id: a.id, type: a.type, entity: a.entity };
            const entity = typeof raw.entity === 'string' ? raw.entity : '';
            map.set(a.id, {
                type: String(raw.type ?? ''),
                entity,
                entityName: entity ? entityInfo(s, idx, fqidOf(s, entity)).name : '',
                issues: validateAction(s, idx, raw),
            });
        }
        return map;
    }, [schema, doc, modelIndex]);

    const groupCounts = useMemo(() => {
        const c: Record<GroupFilter, number> = { all: schema.actions.length, open: 0, data: 0, auto: 0, util: 0 };
        for (const a of schema.actions) {
            const t = info.get(a.id)?.type ?? a.type;
            c[typeMeta(t).group] += 1;
        }
        return c;
    }, [schema.actions, info]);

    const typeCounts = useMemo(() => {
        const c = new Map<string, number>();
        for (const a of schema.actions) {
            const t = typeMeta(info.get(a.id)?.type ?? a.type).value;
            c.set(t, (c.get(t) ?? 0) + 1);
        }
        return c;
    }, [schema.actions, info]);

    const errorTotal = useMemo(
        () => [...info.values()].reduce((n, v) => n + v.issues.filter((i) => i.severity === 'error').length, 0),
        [info],
    );
    const legacyCount = useMemo(
        () => [...info.values()].filter((v) => isLegacyType(v.type)).length, [info],
    );

    const visible = useMemo(() => schema.actions.filter((a) => {
        const meta = info.get(a.id);
        const tm = typeMeta(meta?.type ?? a.type);
        if (group !== 'all' && tm.group !== group) return false;
        if (typeFilter !== 'all' && tm.value !== typeFilter) return false;
        return matchesQuery(sq, {
            id: a.id,
            names: [a.name, a.description, meta?.entity, meta?.entityName, tm.label],
        });
    }), [schema.actions, sq, group, typeFilter, info]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        const handler = (e: Event) => setPendingDelete((e as CustomEvent<string>).detail);
        window.addEventListener(ACT_DELETE_EVENT, handler);
        return () => window.removeEventListener(ACT_DELETE_EVENT, handler);
    }, []);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.actions.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((a) => a.id === selectedId)) {
            setQuery(''); setGroup('all'); setTypeFilter('all');
        }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((a) => a.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`action:${next}`);
    };

    const deleteMeta = pendingDelete ? info.get(pendingDelete) : null;
    const usages = useMemo(
        () => (pendingDelete ? findActionUsages(schema, pendingDelete, doc) : []), [schema, doc, pendingDelete],
    );
    const breaking = !!pendingDelete && !!findPublishedAction(schema, modelIndex, pendingDelete);
    const groupedUsages = useMemo(() => groupUsages(usages), [usages]);

    const groupTypes = group === 'all' ? [] : ACTION_TYPES.filter((t) => t.group === group);

    return (
        <div className={cx('dc-section', 'ent', 'act', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside
                    className={cx('ent-list', mode === 'panels' && 'ent-list--panels', collapsed && 'ent-list--collapsed')}
                    onKeyDown={mode === 'actions' ? onKeyDown : undefined}
                >
                    {mode === 'panels' && !collapsed ? (
                        <ActionPanelsList
                            selectedKey={panelKey}
                            onSelect={(l) => setPanelKey(l.key)}
                        />
                    ) : collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список действий" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.actions.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">{mode === 'panels' ? 'Панели' : 'Действия'}</span>
                                    <span className="ent-list__count">
                                        {mode === 'panels' ? panelCtx.locations.length : schema.actions.length}
                                    </span>
                                    
                                    {placement.orphans.length > 0 && (
                                        <span
                                            className="act-list__unreach"
                                            title={`${placement.orphans.length} действий не размещено ни в одном представлении`}
                                        >⚠ {placement.orphans.length}</span>
                                    )}
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: действие, сущность…"
                                        idOnlyPlaceholder="Поиск только по ID действия…"
                                        allowIdOnly
                                    />
                                    {mode === 'actions' && (
                                        <button
                                            className="ent-btn ent-btn--square"
                                            title="Комплект действий: действия + виджеты + подключение в панели"
                                            aria-label="Комплект действий"
                                            onClick={() => setKitOpen(true)}
                                        >✦</button>
                                    )}
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новое действие"
                                        aria-label="Новое действие"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего действий">
                                        <b>{visible.length}</b><span>/ {schema.actions.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    {legacyCount > 0 && (
                                        <button
                                            className="ent-btn ent-btn--sm"
                                            title="Заменить устаревшие имена типов на актуальные"
                                            onClick={() => {
                                                let n = 0;
                                                commit((d) => { n = normalizeActionTypes(d); });
                                                toast.success(`Исправлено типов: ${n}`, 'Отмена — Ctrl+Z.');
                                            }}
                                        >⚖ Исправить типы ({legacyCount})</button>
                                    )}
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                <div className="trn-kindbar">
                                    <span className="trn-bar__label">Группа</span>
                                    <Segmented
                                        className="trn-bar__seg trn-kindbar__seg"
                                        active={group}
                                        onChange={(k) => { setGroup(k as GroupFilter); setTypeFilter('all'); }}
                                        tabs={ACTION_GROUPS.map((g) => ({
                                            key: g.value,
                                            label: g.value === 'all' ? g.label : `${g.glyph} ${g.label}`,
                                            count: groupCounts[g.value],
                                        }))}
                                    />
                                </div>

                                {groupTypes.length > 0 && (
                                    <div className="ent-chips act-list__types">
                                        <button
                                            type="button"
                                            className={cx('ent-chip', 'ent-chip--click', typeFilter === 'all' && 'ent-chip--accent')}
                                            onClick={() => setTypeFilter('all')}
                                        >Все типы группы</button>
                                        {groupTypes.map((t) => (
                                            <button
                                                key={t.value}
                                                type="button"
                                                className={cx('ent-chip', 'ent-chip--click', typeFilter === t.value && 'ent-chip--accent')}
                                                onClick={() => setTypeFilter(t.value)}
                                                title={t.hint}
                                            >
                                                <span style={{ color: `var(${t.hue})` }}>{t.glyph}</span>
                                                {t.short}
                                                <span className="ent-chip__n">{typeCounts.get(t.value) ?? 0}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам
                                    </div>
                                )}
                            </div>

                            <div className="ent-list__items ent-scroll">
                                {schema.actions.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">▶</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Действий пока нет</div>
                                        <div className="ent-empty__hint">
                                            Действия определяют, что пользователь может сделать с объектами: открыть карточку,
                                            отредактировать, удалить, запустить сценарий или перевести статус.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать действие
                                        </button>
                                    </div>
                                )}
                                {schema.actions.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">
                                            {sq.idOnly ? 'Ни один ID не содержит запрос.' : 'Измените поиск или фильтры.'}
                                        </div>
                                        {(query || group !== 'all' || typeFilter !== 'all') && (
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => { setQuery(''); setGroup('all'); setTypeFilter('all'); }}
                                            >↺ Сбросить фильтры</button>
                                        )}
                                    </div>
                                )}

                                {visible.map((a, i) => {
                                    const meta = info.get(a.id);
                                    const tm = typeMeta(meta?.type ?? a.type);
                                    const errors = meta?.issues.filter((x) => x.severity === 'error').length ?? 0;
                                    const warnings = meta?.issues.filter((x) => x.severity === 'warning').length ?? 0;
                                    const published = !!findPublishedAction(schema, modelIndex, a.id);
                                    return (
                                        <button
                                            key={a.id}
                                            ref={(el) => { if (el) itemRefs.current.set(a.id, el); else itemRefs.current.delete(a.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', a.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: `var(${tm.hue})`,
                                                animationDelay: `${Math.min(i * 20, 200)}ms`,
                                            }}
                                            onClick={() => select(`action:${a.id}`)}
                                            title={`${a.name || a.id}\n${schema.metadata.id}/${a.id}\n${tm.label}${meta?.entity ? `\nСущность: ${meta.entity}` : ''}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={a.name || a.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={a.id} query={sq.text} />
                                                </span>
                                                {meta?.entity && (
                                                    <span className="lnk-item__sides">
                                                        ◈ <Highlight text={meta.entityName || shortRef(meta.entity)} query={sq.text} />
                                                    </span>
                                                )}
                                                <span className="ent-entity-item__badges">
                                                    <span
                                                        className="ent-pill"
                                                        style={{ color: `var(${tm.hue})`, borderColor: `color-mix(in srgb, var(${tm.hue}) 45%, transparent)` }}
                                                    >{tm.glyph} {tm.short}</span>
                                                    {actionsIndexed && (published
                                                        ? <span className="ent-pill ent-pill--warn" title="Есть в опубликованной модели">🔒 опубл.</span>
                                                        : <span className="ent-pill ent-pill--draft" title="Нет в опубликованной модели">новое</span>)}
                                                    {isLegacyType(meta?.type ?? a.type) && (
                                                        <span className="ent-pill ent-pill--danger" title="Устаревшее имя типа">⚠ тип</span>
                                                    )}
                                                    {!placementIndex.placements.get(a.id.toLowerCase())?.length && (
                                                        <span className="ent-pill ent-pill--warn" title="Не размещено в интерфейсе">⚠</span>
                                                    )}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                    <span style={{ color: `var(${tm.hue})`, fontWeight: 800 }} title={tm.label}>{tm.glyph}</span>
                                                    {actionsIndexed && !published && (
                                                        <span className="ent-tree__draft" title="Нет в опубликованной модели">●</span>
                                                    )}
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить действие"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(a.id); }}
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
                    {mode === 'panels'
                        ? <ActionPanelEditor location={panelLocation} />
                        : <ActionDetail />}
                </main>
            </div>

            <AddActionModal open={addOpen} onClose={() => setAddOpen(false)} />
            <ActionKitModal open={kitOpen} onClose={() => setKitOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить действие «${pendingDelete}»?`}
                confirmLabel={breaking ? 'Всё равно удалить' : 'Удалить'}
                description={
                    <div className="ent">
                        <p>Тип: <b>{deleteMeta ? typeMeta(deleteMeta.type).label : '—'}</b>.</p>
                        {breaking && (
                            <div className="ent-banner ent-banner--error">
                                Действие есть в опубликованной версии домена — удаление несовместимо с предыдущей версией.
                            </div>
                        )}
                        {usages.length > 0 ? (
                            <>
                                <p style={{ marginTop: 10 }}>
                                    На действие ссылается <b>{usages.length}</b> элементов схемы — ссылки станут битыми:
                                </p>
                                <div className="ent-usage-scroll ent-scroll">
                                    {groupedUsages.map(([g, list]) => (
                                        <div key={g} className="ent-usage-group">
                                            <div className="ent-usage-group__title">{g} · {list.length}</div>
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
                            <p className="ent-hint" style={{ marginTop: 8 }}>
                                Ссылок на действие не найдено — оно недоступно пользователю, удаление безопасно.
                            </p>
                        )}
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    commit((d) => deleteAction(d, id));
                    if (selectedId === id) select(null);
                    toast.success(`Действие «${id}» удалено`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                    setActiveTab('actions');
                }}
            />
        </div>
    );
};
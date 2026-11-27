import { useEffect, useMemo, useRef, useState, Component, type FC, type DependencyList, type ReactNode } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { AddViewModal } from './AddViewModal';
import { ViewDetail } from './ViewDetail';
import { deleteView, normalizeViewSchema, readView } from './view-handlers';
import {
    entityInfo, findPublishedView, findViewUsages, fqidOf, groupUsages, shortRef,
    validateView, viewIndexAvailable, VIEW_TYPES, viewTypeMeta, type ViewType,
} from './view-model';
import { useIdleMemo } from '../../perf/use-idle-memo';
import { useCollapsed, CollapseButton } from '../../ui/collapse';

export const VIEW_DELETE_EVENT = 'view:request-delete';
const DENSITY_KEY = 'dc.views.density';
type TypeFilter = 'all' | ViewType;

/* ───────────────────────── helpers ───────────────────────── */

const arrOf = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const lenOf = (v: unknown): number => (Array.isArray(v) ? v.length : 0);
const strOf = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

interface ViewMeta {
    type: string;
    entity: string;
    entityName: string;
    counts: { widgets: number; groups: number; cards: number; columns: number };
}
interface ViewAudit {
    errors: number;
    warnings: number;
    legacy: number;
    published: boolean;
}

/** Падение правой части не должно уносить список и весь редактор. */
class DetailBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
    state: { error: Error | null } = { error: null };
    static getDerivedStateFromError(error: Error) { return { error }; }
    componentDidCatch(error: Error, info: unknown) { console.error('[views] деталь упала:', error, info); }
    componentDidUpdate(prev: { resetKey: string }) {
        if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
    }
    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="ent" style={{ padding: 16 }}>
                <div className="ent-banner ent-banner--error">
                    <b>✕ Карточка представления не отрисовалась</b>
                    <div className="ent-hint" style={{ marginTop: 6 }}>{this.state.error.message || String(this.state.error)}</div>
                    <button className="ent-btn ent-btn--sm" style={{ marginTop: 10 }} onClick={() => this.setState({ error: null })}>
                        ↻ Повторить
                    </button>
                </div>
            </div>
        );
    }
}

/* ───────────────────────── section ───────────────────────── */

export const ViewsSection: FC = () => {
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
    const { collapsed, toggle: toggleList, setCollapsed } = useCollapsed('views.list');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    // Единственный источник списка. schema.views может отсутствовать —
    // раньше именно `schema.views.length` в deps ронял секцию.
    const views = useMemo<any[]>(() => arrOf((schema as any)?.views), [schema]);
    const domainId = strOf((schema as any)?.metadata?.id);
    const total = views.length;

    const sq = useMemo(() => parseSearchQuery(query), [query]);
    const compact = density === 'compact';
    const indexReady = viewIndexAvailable(modelIndex);

    const selectedId = useMemo(() => {
        const key = strOf(selectionKey);
        return key.startsWith('view:') ? key.slice('view:'.length).split('/')[0] || null : null;
    }, [selectionKey]);

    /* ── Дешёвый слой: тип / сущность / счётчики. Без обращения к doc. ── */
    const info = useMemo(() => {
        const map = new Map<string, ViewMeta>();
        const nameCache = new Map<string, string>();
        for (const v of views) {
            const id = strOf(v?.id);
            if (!id) continue;
            const type = strOf(v?.type) || 'entity';
            const entity = type === 'list' ? strOf(v?.source?.entity) : strOf(v?.entity);
            let entityName = '';
            if (entity && schema) {
                entityName = nameCache.get(entity) ?? '';
                if (!entityName) {
                    try { entityName = entityInfo(schema, modelIndex, fqidOf(schema, entity)).name || ''; }
                    catch { entityName = ''; }
                    nameCache.set(entity, entityName);
                }
            }
            map.set(id, {
                type, entity, entityName,
                counts: {
                    widgets: lenOf(v?.widgets),
                    groups: lenOf(v?.groups),
                    cards: lenOf(v?.views),
                    columns: lenOf(v?.table?.columns),
                },
            });
        }
        return map;
    }, [views, schema, modelIndex]);

    /* ── Дорогой слой: валидация + публикация. Отложенно, в idle. ── */
    const audit = useIdleMemo<Map<string, ViewAudit>>(() => {
        const map = new Map<string, ViewAudit>();
        if (!schema || !doc) return map;
        for (const v of views) {
            const id = strOf(v?.id);
            if (!id) continue;
            let errors = 0, warnings = 0, legacy = 0;
            try {
                const raw = readView(doc, id) ?? v;
                const r = validateView(schema, modelIndex, raw, doc);
                errors = r.errors; warnings = r.warnings; legacy = r.legacy;
            } catch (e) {
                console.error(`[views] validateView(${id}):`, e);
            }
            let published = false;
            if (indexReady) {
                try { published = !!findPublishedView(schema, modelIndex, id); } catch { published = false; }
            }
            map.set(id, { errors, warnings, legacy, published });
        }
        return map;
    }, [views, schema, doc, modelIndex, indexReady], 220);

    const auditMap = audit.value;

    const counts = useMemo(() => {
        const c: Record<TypeFilter, number> = {
            all: total, entity: 0, list: 0, tabs_list: 0, tree: 0, dashboard: 0, dashboard_tree: 0,
        };
        for (const v of views) {
            const t = (info.get(strOf(v?.id))?.type ?? strOf(v?.type)) as ViewType;
            if (c[t] !== undefined) c[t] += 1;
        }
        return c;
    }, [views, total, info]);

    const errorTotal = useMemo(() => {
        let n = 0;
        if (auditMap) for (const a of auditMap.values()) n += a.errors;
        return n;
    }, [auditMap]);

    const legacyTotal = useMemo(() => {
        let n = 0;
        if (auditMap) for (const a of auditMap.values()) n += a.legacy;
        return n;
    }, [auditMap]);

    const visible = useMemo(() => views.filter((v) => {
        const id = strOf(v?.id);
        const meta = info.get(id);
        if (typeFilter !== 'all' && (meta?.type ?? strOf(v?.type)) !== typeFilter) return false;
        return matchesQuery(sq, {
            id, names: [v?.label, v?.description, meta?.entity, meta?.entityName],
        });
    }), [views, sq, typeFilter, info]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        const h = (e: Event) => setPendingDelete(strOf((e as CustomEvent<string>).detail) || null);
        window.addEventListener(VIEW_DELETE_EVENT, h);
        return () => window.removeEventListener(VIEW_DELETE_EVENT, h);
    }, []);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, total]);

    const visibleRef = useRef(visible);
    visibleRef.current = visible;
    useEffect(() => {
        if (!selectedId) return;
        if (!visibleRef.current.some((v) => strOf(v?.id) === selectedId)) { setQuery(''); setTypeFilter('all'); }
    }, [selectedId]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((v) => strOf(v?.id)).filter(Boolean);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`view:${next}`);
    };

    const usages = useMemo(
        () => (pendingDelete && schema ? findViewUsages(schema, pendingDelete, doc) : []),
        [schema, doc, pendingDelete],
    );
    const breaking = useMemo(
        () => (pendingDelete && schema ? !!findPublishedView(schema, modelIndex, pendingDelete) : false),
        [schema, modelIndex, pendingDelete],
    );

    return (
        <div className={cx('dc-section', 'ent', 'vw', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <CollapseButton
                                collapsed axis="horizontal" double variant="rail"
                                onToggle={() => setCollapsed(false)}
                                title="Развернуть список"
                            />
                            <span className="ent-list__rail-count">{total}</span>
                            <span className="ent-list__rail-glyph" aria-hidden="true">▤</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Формы и представления</span>
                                    <span className="ent-list__count">{total}</span>
                                    <span className="ent-list__spacer" />
                                    {audit.pending && <span className="ent-pill" title="Идёт проверка представлений">⋯</span>}
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <CollapseButton
                                        collapsed={false} axis="horizontal" size="sm" variant="ghost" double
                                        onToggle={() => setCollapsed(true)}
                                        title="Свернуть панель"
                                    />
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search" value={query} onChange={setQuery}
                                        placeholder="Поиск: представление, сущность…"
                                        idOnlyPlaceholder="Поиск только по ID…" allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новое представление" aria-label="Новое представление"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего">
                                        <b>{visible.length}</b><span>/ {total}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    {legacyTotal > 0 && (
                                        <button
                                            className="ent-btn ent-btn--sm"
                                            title="Заменить устаревшие имена типов и полей на актуальные"
                                            onClick={() => {
                                                let n = 0;
                                                commit((d) => { n = normalizeViewSchema(d); });
                                                toast.success(`Исправлено: ${n}`, 'Отмена — Ctrl+Z.');
                                            }}
                                        >⚖ Исправить ({legacyTotal})</button>
                                    )}
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                <div className="trn-kindbar">
                                    <span className="trn-bar__label">Тип</span>
                                    <Segmented
                                        className="trn-bar__seg trn-kindbar__seg"
                                        active={typeFilter}
                                        onChange={(k) => setTypeFilter(k as TypeFilter)}
                                        tabs={[
                                            { key: 'all', label: 'Все', count: counts.all },
                                            ...VIEW_TYPES.map((t) => ({
                                                key: t.value, label: t.glyph, count: counts[t.value], title: `${t.label} — ${t.hint}`,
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
                                {total === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">▤</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Представлений пока нет</div>
                                        <div className="ent-empty__hint">
                                            Начните с формы объекта — она содержит виджеты, группы и карточки.
                                            Затем создайте список, чтобы объекты появились в меню домена.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать представление
                                        </button>
                                    </div>
                                )}
                                {total > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">Измените поиск или тип.</div>
                                        <button className="ent-btn ent-btn--sm" onClick={() => { setQuery(''); setTypeFilter('all'); }}>
                                            ↺ Сбросить
                                        </button>
                                    </div>
                                )}

                                {visible.map((v, i) => {
                                    const id = strOf(v?.id);
                                    const meta = info.get(id);
                                    const tm = viewTypeMeta(meta?.type ?? strOf(v?.type));
                                    const a = auditMap?.get(id);
                                    const published = !!a?.published;
                                    const c = meta?.counts;
                                    return (
                                        <button
                                            key={id}
                                            ref={(el) => { if (el) itemRefs.current.set(id, el); else itemRefs.current.delete(id); }}
                                            type="button"
                                            className={cx('ent-entity-item', id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: `var(${tm.hue})`,
                                                animationDelay: `${Math.min(i * 18, 200)}ms`,
                                            }}
                                            onClick={() => select(`view:${id}`)}
                                            title={`${v?.label || id}\n${domainId}/${id}\n${tm.label}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={v?.label || id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={a?.errors ?? 0} warnings={a?.warnings ?? 0} />
                                                </span>
                                                <span className="ent-entity-item__id"><Highlight text={id} query={sq.text} /></span>
                                                {meta?.entity && (
                                                    <span className="lnk-item__sides">
                                                        ◈ <Highlight text={meta.entityName || shortRef(meta.entity)} query={sq.text} />
                                                    </span>
                                                )}
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill" style={{ color: `var(${tm.hue})`, borderColor: `color-mix(in srgb, var(${tm.hue}) 45%, transparent)` }}>
                                                        {tm.glyph} {tm.short}
                                                    </span>
                                                    {tm.value === 'entity' && c && (
                                                        <>
                                                            <span className="ent-pill ent-pill--accent">{c.widgets} видж.</span>
                                                            <span className="ent-pill">{c.cards} карт.</span>
                                                        </>
                                                    )}
                                                    {(tm.value === 'list' || tm.value === 'tree') && c && (
                                                        <span className="ent-pill ent-pill--accent">{c.columns} кол.</span>
                                                    )}
                                                    {indexReady && (published
                                                        ? <span className="ent-pill ent-pill--warn">🔒 опубл.</span>
                                                        : <span className="ent-pill ent-pill--draft">новое</span>)}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={a?.errors ?? 0} warnings={a?.warnings ?? 0} />
                                                    <span style={{ color: `var(${tm.hue})`, fontWeight: 800 }} title={tm.label}>{tm.glyph}</span>
                                                    {indexReady && !published && <span className="ent-tree__draft" title="Нет в модели">●</span>}
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete" role="button" title="Удалить"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(id); }}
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
                    <DetailBoundary resetKey={strOf(selectionKey)}>
                        <ViewDetail />
                    </DetailBoundary>
                </main>
            </div>

            <AddViewModal open={addOpen} onClose={() => setAddOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить представление «${pendingDelete}»?`}
                confirmLabel={breaking ? 'Всё равно удалить' : 'Удалить'}
                description={
                    <div className="ent">
                        {breaking && (
                            <div className="ent-banner ent-banner--error">
                                Представление есть в опубликованной версии домена — удаление несовместимо с предыдущей версией.
                            </div>
                        )}
                        {usages.length > 0 ? (
                            <>
                                <p style={{ marginTop: 10 }}>
                                    На представление ссылается <b>{usages.length}</b> элементов схемы — ссылки станут битыми:
                                </p>
                                <div className="ent-usage-scroll ent-scroll">
                                    {groupUsages(usages).map(([g, list]) => (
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
                            <p className="ent-hint" style={{ marginTop: 8 }}>Ссылок не найдено — удаление безопасно.</p>
                        )}
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    commit((d) => { deleteView(d, id); });
                    if (selectedId === id) select(null);
                    toast.success(`Представление «${id}» удалено`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                    setActiveTab('views');
                }}
            />
        </div>
    );
};
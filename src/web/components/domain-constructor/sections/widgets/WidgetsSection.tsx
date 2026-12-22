import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField } from '../entities/ui';
import { AddWidgetModal } from './AddWidgetModal';
import { WidgetDetail } from './WidgetDetail';
import { deleteWidget, findWidgetUsages, validateWidget } from './widgets-handlers';
import { useCollapsed } from '../../ui/collapse';

const DENSITY_KEY = 'dc.widgets.density';

export const WidgetsSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [addOpen, setAddOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const { collapsed, setCollapsed } = useCollapsed('widgets.list');
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const selectedId = selectionKey?.startsWith('widget:')
        ? selectionKey.slice('widget:'.length).split('/')[0]
        : null;

    const allIds = useMemo(() => schema.widgets.map((w) => w.id), [schema.widgets]);
    const info = useMemo(() => {
        const map = new Map<string, {
            issues: ReturnType<typeof validateWidget>;
            usages: ReturnType<typeof findWidgetUsages>;
        }>();
        for (const w of schema.widgets) {
            map.set(w.id, { issues: validateWidget(schema, w, allIds), usages: findWidgetUsages(schema, w.id) });
        }
        return map;
    }, [schema, allIds]);

    const errorTotal = useMemo(
        () => [...info.values()].reduce((n, v) => n + v.issues.filter((i) => i.severity === 'error').length, 0),
        [info],
    );

    const visible = useMemo(() => schema.widgets.filter((w) =>
        matchesQuery(sq, { id: w.id, names: [w.label, w.description] }),
    ), [schema.widgets, sq]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.widgets.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((w) => w.id === selectedId)) setQuery('');
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((w) => w.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`widget:${next}`);
    };

    const deleteUsages = pendingDelete ? findWidgetUsages(schema, pendingDelete) : [];

    return (
        <div className={cx('dc-section', 'ent', 'seq', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список виджетов" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.widgets.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Доменные виджеты</span>
                                    <span className="ent-list__count">{schema.widgets.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: виджет…"
                                        idOnlyPlaceholder="Поиск только по ID…"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новый виджет"
                                        aria-label="Новый виджет"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего">
                                        <b>{visible.length}</b><span>/ {schema.widgets.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам
                                    </div>
                                )}
                            </div>

                            <div className="ent-list__items ent-scroll">
                                {schema.widgets.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">▦</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Доменных виджетов пока нет</div>
                                        <div className="ent-empty__hint">
                                            Переиспользуемые виджеты уровня домена (тип card):
                                            ссылаются на действие и открываются из представлений.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать виджет
                                        </button>
                                    </div>
                                )}
                                {schema.widgets.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">Измените поиск.</div>
                                        {query && (
                                            <button className="ent-btn ent-btn--sm" onClick={() => setQuery('')}>↺ Сбросить поиск</button>
                                        )}
                                    </div>
                                )}

                                {visible.map((w, i) => {
                                    const v = info.get(w.id);
                                    const errors = v?.issues.filter((x) => x.severity === 'error').length ?? 0;
                                    const warnings = v?.issues.filter((x) => x.severity === 'warning').length ?? 0;
                                    return (
                                        <button
                                            key={w.id}
                                            ref={(el) => { if (el) itemRefs.current.set(w.id, el); else itemRefs.current.delete(w.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', w.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: 'var(--ent-orange)',
                                                animationDelay: `${Math.min(i * 20, 200)}ms`,
                                            }}
                                            onClick={() => select(`widget:${w.id}`)}
                                            title={`${w.label || w.id}\nтип: ${w.type} · использований: ${v?.usages.length ?? 0}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={w.label || w.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={w.id} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill" title="Тип виджета">{w.type}</span>
                                                    {(v?.usages.length ?? 0) > 0
                                                        ? <span className="ent-pill ent-pill--kind">⚡ {v?.usages.length}</span>
                                                        : <span className="ent-pill">не используется</span>}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                    <span style={{ color: 'var(--ent-orange)', fontWeight: 800 }}>▦</span>
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить виджет"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(w.id); }}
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
                    <WidgetDetail />
                </main>
            </div>

            <AddWidgetModal open={addOpen} onClose={() => setAddOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить виджет «${pendingDelete}»?`}
                description={
                    <div className="ent">
                        {deleteUsages.length > 0 ? (
                            <p>Используется в <b>{deleteUsages.length}</b> представлениях — ссылки станут битыми.</p>
                        ) : (
                            <p>Виджет будет удалён из схемы домена.</p>
                        )}
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    commit((doc) => deleteWidget(doc, pendingDelete));
                    if (selectionKey === `widget:${pendingDelete}`) select(null);
                    toast.success(`Виджет «${pendingDelete}» удалён`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};
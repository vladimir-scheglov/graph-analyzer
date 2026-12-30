import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useIdleMemo } from '../../perf/use-idle-memo';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { AddMixinModal } from './AddMixinModal';
import { MixinWizardModal } from './MixinWizardModal';
import { MixinDetail } from './MixinDetail';
import { deleteMixin, findMixinUsages } from './mixins-handlers';
import { validateMixin } from './mixin-validation';
import { MIXIN_TYPE_META } from './mixin-model';
import { useCollapsed } from '../../ui/collapse';

type TypeFilter = 'all' | 'linkage' | 'view';

const DENSITY_KEY = 'dc.mixins.density';
const EMPTY_MIXIN_INFO = new Map<string, {
    issues: ReturnType<typeof validateMixin>;
    usages: ReturnType<typeof findMixinUsages>;
}>();

export const MixinsSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [addOpen, setAddOpen] = useState(false);
    const [wizardOpen, setWizardOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const { collapsed, setCollapsed } = useCollapsed('mixins.list');
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const selectedId = selectionKey?.startsWith('mixin:')
        ? selectionKey.slice('mixin:'.length).split('/')[0]
        : null;

    const allIds = useMemo(() => schema.mixins.map((m) => m.id), [schema.mixins]);
    // P21: валидация + usage всех примесей — в idle, не блокирует коммит/ввод.
    const infoState = useIdleMemo(() => {
        const map = new Map<string, {
            issues: ReturnType<typeof validateMixin>;
            usages: ReturnType<typeof findMixinUsages>;
        }>();
        for (const m of schema.mixins) {
            map.set(m.id, { issues: validateMixin(schema, m, allIds), usages: findMixinUsages(schema, m.id) });
        }
        return map;
    }, [schema, allIds]);
    const info = infoState.value ?? EMPTY_MIXIN_INFO;

    const errorTotal = useMemo(
        () => [...info.values()].reduce((n, v) => n + v.issues.filter((i) => i.severity === 'error').length, 0),
        [info],
    );

    const typeCounts = useMemo((): Record<TypeFilter, number> => ({
        all: schema.mixins.length,
        linkage: schema.mixins.filter((m) => m.type === 'linkage').length,
        view: schema.mixins.filter((m) => m.type === 'view').length,
    }), [schema.mixins]);

    const visible = useMemo(() => schema.mixins.filter((m) => {
        if (typeFilter !== 'all' && m.type !== typeFilter) return false;
        const entity = typeof m.entity === 'string' ? m.entity : `${m.entity?.from ?? ''} ${m.entity?.to ?? ''}`;
        return matchesQuery(sq, { id: m.id, names: [m.name, m.description, m.linkage, entity] });
    }), [schema.mixins, sq, typeFilter]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.mixins.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((m) => m.id === selectedId)) { setQuery(''); setTypeFilter('all'); }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((m) => m.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`mixin:${next}`);
    };

    const deleteUsages = pendingDelete ? findMixinUsages(schema, pendingDelete) : [];

    return (
        <div className={cx('dc-section', 'ent', 'mx', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список примесей" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.mixins.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Примеси</span>
                                    <span className="ent-list__count">{schema.mixins.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: примесь, сущность, связь…"
                                        idOnlyPlaceholder="Поиск только по ID примеси…"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новая примесь (с шаблонами)"
                                        aria-label="Новая примесь"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                    <button
                                        className="ent-btn ent-btn--square"
                                        title="Мастер примесей (пошагово: тип, цель, состав, предпросмотр)"
                                        aria-label="Мастер примесей"
                                        onClick={() => setWizardOpen(true)}
                                    >✦</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего примесей">
                                        <b>{visible.length}</b><span>/ {schema.mixins.length}</span>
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
                                            { key: 'all', label: 'Все', count: typeCounts.all },
                                            { key: 'linkage', label: '⇄ Связь', count: typeCounts.linkage },
                                            { key: 'view', label: '▦ UI', count: typeCounts.view },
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
                                {schema.mixins.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">⧉</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Примесей пока нет</div>
                                        <div className="ent-empty__hint">
                                            Встраивайте данные и UI других сущностей и доменов:
                                            через связь (объект-примесь) или напрямую в представления.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать примесь
                                        </button>
                                    </div>
                                )}
                                {schema.mixins.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">Измените поиск или фильтр.</div>
                                        {(query || typeFilter !== 'all') && (
                                            <button className="ent-btn ent-btn--sm"
                                                onClick={() => { setQuery(''); setTypeFilter('all'); }}
                                            >↺ Сбросить фильтры</button>
                                        )}
                                    </div>
                                )}

                                {visible.map((m, i) => {
                                    const v = info.get(m.id);
                                    const errors = v?.issues.filter((x) => x.severity === 'error').length ?? 0;
                                    const warnings = v?.issues.filter((x) => x.severity === 'warning').length ?? 0;
                                    const tm = MIXIN_TYPE_META[m.type];
                                    const entity = typeof m.entity === 'string'
                                        ? m.entity
                                        : `${m.entity?.from ?? '?'} → ${m.entity?.to ?? '?'}`;
                                    return (
                                        <button
                                            key={m.id}
                                            ref={(el) => { if (el) itemRefs.current.set(m.id, el); else itemRefs.current.delete(m.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', m.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: `var(${tm.hue})`,
                                                animationDelay: `${Math.min(i * 20, 200)}ms`,
                                            }}
                                            onClick={() => select(`mixin:${m.id}`)}
                                            title={`${m.name || m.id}\n${tm.label}${m.linkage ? `\nСвязь: ${m.linkage}` : ''}\n${entity}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={m.name || m.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={m.id} query={sq.text} />
                                                </span>
                                                <span className="lnk-item__sides">
                                                    {tm.glyph} <Highlight text={entity || '— сущность —'} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill" style={{ color: `var(${tm.hue})`, borderColor: `color-mix(in srgb, var(${tm.hue}) 45%, transparent)` }}>{tm.glyph} {m.type}</span>
                                                    <span className="ent-pill">▦ {m.views?.length ?? 0}</span>
                                                    {m.weight !== undefined && <span className="ent-pill" title="Вес: меньше — выше приоритет">вес {m.weight}</span>}
                                                    {(v?.usages.length ?? 0) > 0
                                                        ? <span className="ent-pill ent-pill--kind">⚡ {v?.usages.length}</span>
                                                        : <span className="ent-pill">не подключена</span>}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                    <span style={{ color: `var(${tm.hue})`, fontWeight: 800 }}>{tm.glyph}</span>
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить примесь"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(m.id); }}
                                            >×</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="ent-list__foot">
                                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID · меньше вес — выше приоритет
                            </div>
                        </>
                    )}
                </aside>

                <main className="ent-main">
                    <MixinDetail />
                </main>
            </div>

            <AddMixinModal open={addOpen} onClose={() => setAddOpen(false)} />
            <MixinWizardModal open={wizardOpen} onClose={() => setWizardOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить примесь «${pendingDelete}»?`}
                description={
                    <div className="ent">
                        {deleteUsages.length > 0 ? (
                            <p>Примесь подключена к <b>{deleteUsages.length}</b> представлениям — подключения станут битыми.</p>
                        ) : (
                            <p>Все встраиваемые представления этой примеси будут удалены.</p>
                        )}
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    commit((doc) => deleteMixin(doc, pendingDelete));
                    if (selectionKey === `mixin:${pendingDelete}`) select(null);
                    toast.success(`Примесь «${pendingDelete}» удалена`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

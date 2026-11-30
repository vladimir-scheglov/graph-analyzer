import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { AddUiRuleModal, type AddUiRulePreset } from './AddUiRuleModal';
import { UiRuleDetail } from './UiRuleDetail';
import { UiRuleTemplatesModal } from './UiRuleTemplatesModal';
import { deleteUiRule, EFFECT_META, TARGET_META } from './uiRules-handlers';
import { validateUiRule } from './uiRule-validation';
import { useCollapsed } from '../../ui/collapse';

type TargetFilter = 'all' | 'entity_view' | 'list_view';

const DENSITY_KEY = 'dc.uirules.density';

const TARGET_FILTERS: Array<{ key: TargetFilter; label: string }> = [
    { key: 'all', label: 'Все' },
    { key: 'entity_view', label: '◈ Карточка' },
    { key: 'list_view', label: '☰ Список' },
];

export const UiRulesSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [addOpen, setAddOpen] = useState(false);
    const [preset, setPreset] = useState<AddUiRulePreset | null>(null);
    const [tplOpen, setTplOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [targetFilter, setTargetFilter] = useState<TargetFilter>('all');
    const [effectFilter, setEffectFilter] = useState<string>('all');
    const [viewFilter, setViewFilter] = useState<string>('all');

    const pendingView = useEditorStore((s) => s.pendingUiRulesView);
    const consumePending = useEditorStore((s) => s.consumePendingUiRulesView);
    useEffect(() => {
        if (!pendingView) return;
        consumePending();
        setViewFilter(pendingView);
        setQuery(''); setTargetFilter('all'); setEffectFilter('all');
    }, [pendingView, consumePending]);
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const { collapsed, toggle: toggleList, setCollapsed } = useCollapsed('uirules.list');
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const selectedId = selectionKey?.startsWith('uiRule:')
        ? selectionKey.slice('uiRule:'.length).split('/')[0]
        : null;

    const allIds = useMemo(() => schema.uiRules.map((r) => r.id), [schema.uiRules]);
    const info = useMemo(() => {
        const map = new Map<string, ReturnType<typeof validateUiRule>>();
        for (const r of schema.uiRules) map.set(r.id, validateUiRule(schema, r, allIds));
        return map;
    }, [schema, allIds]);

    const errorTotal = useMemo(
        () => [...info.values()].reduce((n, v) => n + v.filter((i) => i.severity === 'error').length, 0),
        [info],
    );

    const targetCounts = useMemo(() => {
        const c: Record<TargetFilter, number> = { all: schema.uiRules.length, entity_view: 0, list_view: 0 };
        for (const r of schema.uiRules) {
            if (r.target === 'entity_view') c.entity_view += 1;
            else if (r.target === 'list_view') c.list_view += 1;
        }
        return c;
    }, [schema.uiRules]);

    const effectCounts = useMemo(() => {
        const c = new Map<string, number>();
        for (const r of schema.uiRules) c.set(r.effect, (c.get(r.effect) ?? 0) + 1);
        return c;
    }, [schema.uiRules]);

    /** Фильтр по представлению: верхний уровень entity view раскрывается в его карточки. */
    const viewFilterIds = useMemo((): Set<string> | null => {
        if (viewFilter === 'all') return null;
        const ids = new Set<string>([viewFilter]);
        const v = schema.views.find((x) => x.id === viewFilter);
        if (v?.type === 'entity') {
            for (const c of (v.views ?? []) as any[]) if (c?.id) ids.add(c.id);
        }
        return ids;
    }, [viewFilter, schema.views]);

    const viewOptions = useMemo(() => {
        const counts = new Map<string, number>();
        for (const r of schema.uiRules) counts.set(r.view, (counts.get(r.view) ?? 0) + 1);
        // верхнеуровневые представления с правилами (включая карточки entity view)
        const tops = new Map<string, number>();
        for (const v of schema.views) {
            let n = counts.get(v.id) ?? 0;
            if (v.type === 'entity') {
                for (const c of (v.views ?? []) as any[]) n += counts.get(c?.id) ?? 0;
            }
            if (n > 0) tops.set(v.id, n);
        }
        for (const [id, n] of counts) if (!tops.has(id)) tops.set(id, n);
        return [...tops.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    }, [schema.uiRules, schema.views]);

    const visible = useMemo(() => schema.uiRules.filter((r) => {
        if (targetFilter !== 'all' && r.target !== targetFilter) return false;
        if (effectFilter !== 'all' && r.effect !== effectFilter) return false;
        if (viewFilterIds && !viewFilterIds.has(r.view)) return false;
        return matchesQuery(sq, { id: r.id, names: [r.name, r.description, r.view] });
    }), [schema.uiRules, sq, targetFilter, effectFilter, viewFilterIds]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.uiRules.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((r) => r.id === selectedId)) {
            setQuery(''); setTargetFilter('all'); setEffectFilter('all'); setViewFilter('all');
        }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((r) => r.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`uiRule:${next}`);
    };

    const usedEffects = useMemo(
        () => [...effectCounts.keys()].sort(),
        [effectCounts],
    );

    return (
        <div className={cx('dc-section', 'ent', 'uir', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside
                    className={cx('ent-list', collapsed && 'ent-list--collapsed')}
                    onKeyDown={onKeyDown}
                >
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список правил" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.uiRules.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">UI-правила</span>
                                    <span className="ent-list__count">{schema.uiRules.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: правило, представление…"
                                        idOnlyPlaceholder="Поиск только по ID правила…"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--square"
                                        title="Шаблоны: типовые сценарии с готовым условием"
                                        aria-label="Шаблоны UI-правил"
                                        onClick={() => setTplOpen(true)}
                                    >⚡</button>
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новое UI-правило"
                                        aria-label="Новое UI-правило"
                                        onClick={() => { setPreset(null); setAddOpen(true); }}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего правил">
                                        <b>{visible.length}</b><span>/ {schema.uiRules.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                <div className="trn-kindbar">
                                    <span className="trn-bar__label">Цель</span>
                                    <Segmented
                                        className="trn-bar__seg trn-kindbar__seg"
                                        active={targetFilter}
                                        onChange={(k) => setTargetFilter(k as TargetFilter)}
                                        tabs={TARGET_FILTERS.map((t) => ({
                                            key: t.key, label: t.label, count: targetCounts[t.key],
                                        }))}
                                    />
                                </div>

                                {viewOptions.length > 0 && (
                                    <div className="trn-kindbar">
                                        <span className="trn-bar__label">View</span>
                                        <select
                                            className="ent-select uir-viewfilter"
                                            value={viewFilter}
                                            onChange={(e) => setViewFilter(e.target.value)}
                                            title="Показать правила только выбранного представления"
                                        >
                                            <option value="all">Все представления</option>
                                            {viewOptions.map(([id, n]) => (
                                                <option key={id} value={id}>{id} ({n})</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {usedEffects.length > 0 && (
                                    <div className="ent-chips act-list__types">
                                        <button
                                            type="button"
                                            className={cx('ent-chip', 'ent-chip--click', effectFilter === 'all' && 'ent-chip--accent')}
                                            onClick={() => setEffectFilter('all')}
                                        >Все эффекты</button>
                                        {usedEffects.map((e) => {
                                            const m = EFFECT_META[e];
                                            return (
                                                <button
                                                    key={e}
                                                    type="button"
                                                    className={cx('ent-chip', 'ent-chip--click', effectFilter === e && 'ent-chip--accent')}
                                                    onClick={() => setEffectFilter(e)}
                                                    title={m?.hint ?? e}
                                                >
                                                    <span style={{ color: `var(${m?.hue ?? '--ent-faint'})` }}>{m?.glyph ?? '◇'}</span>
                                                    {m?.short ?? e}
                                                    <span className="ent-chip__n">{effectCounts.get(e) ?? 0}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам
                                    </div>
                                )}
                            </div>

                            <div className="ent-list__items ent-scroll">
                                {schema.uiRules.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">⚡</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>UI-правил пока нет</div>
                                        <div className="ent-empty__hint">
                                            Правила динамически скрывают, показывают и переводят в режим чтения
                                            виджеты, группы и колонки представлений — по условию на RQL.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать правило
                                        </button>
                                    </div>
                                )}
                                {schema.uiRules.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">Измените поиск или фильтры.</div>
                                        {(query || targetFilter !== 'all' || effectFilter !== 'all' || viewFilter !== 'all') && (
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => { setQuery(''); setTargetFilter('all'); setEffectFilter('all'); setViewFilter('all'); }}
                                            >↺ Сбросить фильтры</button>
                                        )}
                                    </div>
                                )}

                                {visible.map((r, i) => {
                                    const issues = info.get(r.id) ?? [];
                                    const errors = issues.filter((x) => x.severity === 'error').length;
                                    const warnings = issues.filter((x) => x.severity === 'warning').length;
                                    const tm = TARGET_META[r.target];
                                    const em = EFFECT_META[r.effect];
                                    const priority = schema.uiRules.findIndex((x) => x.id === r.id) + 1;
                                    return (
                                        <button
                                            key={r.id}
                                            ref={(el) => { if (el) itemRefs.current.set(r.id, el); else itemRefs.current.delete(r.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', r.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: `var(${em?.hue ?? '--ent-primary'})`,
                                                animationDelay: `${Math.min(i * 20, 200)}ms`,
                                            }}
                                            onClick={() => select(`uiRule:${r.id}`)}
                                            title={`${r.name || r.id}\n${r.view}\n${tm?.label ?? r.target} · ${em?.label ?? r.effect}\nПриоритет: ${priority} (ниже в схеме — выше)`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={r.name || r.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={r.id} query={sq.text} />
                                                </span>
                                                <span className="lnk-item__sides">
                                                    {tm?.glyph ?? '◇'} <Highlight text={r.view || '— view —'} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span
                                                        className="ent-pill"
                                                        style={{ color: `var(${em?.hue ?? '--ent-faint'})`, borderColor: `color-mix(in srgb, var(${em?.hue ?? '--ent-faint'}) 45%, transparent)` }}
                                                        title={em?.hint}
                                                    >{em?.glyph} {em?.short ?? r.effect}</span>
                                                    <span className="ent-pill" title={tm?.hint}>{tm?.glyph} {tm?.short ?? r.target}</span>
                                                    <span className="ent-pill" title="Порядок в схеме: ниже — выше приоритет">#{priority}</span>
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                    <span style={{ color: `var(${em?.hue ?? '--ent-faint'})`, fontWeight: 800 }} title={em?.label}>{em?.glyph ?? '◇'}</span>
                                                    <span className="ent-tree__draft" title={`Приоритет ${priority}`}>#{priority}</span>
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить правило"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(r.id); }}
                                            >×</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="ent-list__foot">
                                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID · ниже в схеме — выше приоритет
                            </div>
                        </>
                    )}
                </aside>

                <main className="ent-main">
                    <UiRuleDetail />
                </main>
            </div>

            <AddUiRuleModal open={addOpen} onClose={() => { setAddOpen(false); setPreset(null); }} preset={preset} />

            <UiRuleTemplatesModal
                open={tplOpen}
                onClose={() => setTplOpen(false)}
                onPick={(t) => {
                    setPreset({ target: t.target, effect: t.effect, condition: t.condition, name: t.name });
                    setTplOpen(false);
                    setAddOpen(true);
                }}
            />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить UI-правило «${pendingDelete}»?`}
                description={
                    <div className="ent">
                        <p>Правило будет удалено из схемы домена. Скрытые им элементы интерфейса снова станут видимыми.</p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    commit((doc) => deleteUiRule(doc, pendingDelete));
                    if (selectionKey === `uiRule:${pendingDelete}`) select(null);
                    toast.success(`Правило «${pendingDelete}» удалено`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

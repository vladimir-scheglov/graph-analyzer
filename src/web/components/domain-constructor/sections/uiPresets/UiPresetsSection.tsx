import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { AddUiPresetModal } from './AddUiPresetModal';
import { UiPresetDetail } from './UiPresetDetail';
import { deleteUiPreset, findPresetUsages } from './uiPresets-handlers';
import { presetPreviewStyle, validateUiPreset } from './uiPreset-model';
import { useCollapsed } from '../../ui/collapse';

type UsageFilter = 'all' | 'used' | 'unused';

const DENSITY_KEY = 'dc.uipresets.density';

export const UiPresetsSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [addOpen, setAddOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [usageFilter, setUsageFilter] = useState<UsageFilter>('all');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const { collapsed, setCollapsed } = useCollapsed('uipresets.list');
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const selectedId = selectionKey?.startsWith('uiPreset:')
        ? selectionKey.slice('uiPreset:'.length).split('/')[0]
        : null;

    const allIds = useMemo(() => schema.uiPresets.map((p) => p.id), [schema.uiPresets]);
    const info = useMemo(() => {
        const map = new Map<string, {
            issues: ReturnType<typeof validateUiPreset>;
            usages: ReturnType<typeof findPresetUsages>;
        }>();
        for (const p of schema.uiPresets) {
            map.set(p.id, {
                issues: validateUiPreset(schema, p, allIds),
                usages: findPresetUsages(schema, p.id),
            });
        }
        return map;
    }, [schema, allIds]);

    const errorTotal = useMemo(
        () => [...info.values()].reduce((n, v) => n + v.issues.filter((i) => i.severity === 'error').length, 0),
        [info],
    );
    const unusedCount = useMemo(
        () => [...info.values()].filter((v) => v.usages.length === 0).length,
        [info],
    );

    const usageCounts = useMemo((): Record<UsageFilter, number> => ({
        all: schema.uiPresets.length,
        used: schema.uiPresets.length - unusedCount,
        unused: unusedCount,
    }), [schema.uiPresets.length, unusedCount]);

    const visible = useMemo(() => schema.uiPresets.filter((p) => {
        const v = info.get(p.id);
        if (usageFilter === 'used' && (v?.usages.length ?? 0) === 0) return false;
        if (usageFilter === 'unused' && (v?.usages.length ?? 0) > 0) return false;
        return matchesQuery(sq, { id: p.id, names: [p.name, p.description] });
    }), [schema.uiPresets, sq, usageFilter, info]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.uiPresets.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((p) => p.id === selectedId)) { setQuery(''); setUsageFilter('all'); }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((p) => p.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`uiPreset:${next}`);
    };

    const deleteUsages = pendingDelete ? findPresetUsages(schema, pendingDelete) : [];

    return (
        <div className={cx('dc-section', 'ent', 'uip', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список пресетов" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.uiPresets.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Пресеты UI</span>
                                    <span className="ent-list__count">{schema.uiPresets.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: пресет…"
                                        idOnlyPlaceholder="Поиск только по ID пресета…"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новый пресет (с шаблонами)"
                                        aria-label="Новый пресет"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего пресетов">
                                        <b>{visible.length}</b><span>/ {schema.uiPresets.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                <div className="trn-kindbar">
                                    <span className="trn-bar__label">Статус</span>
                                    <Segmented
                                        className="trn-bar__seg trn-kindbar__seg"
                                        active={usageFilter}
                                        onChange={(k) => setUsageFilter(k as UsageFilter)}
                                        tabs={[
                                            { key: 'all', label: 'Все', count: usageCounts.all },
                                            { key: 'used', label: '⚡ Используемые', count: usageCounts.used },
                                            { key: 'unused', label: 'Неиспользуемые', count: usageCounts.unused },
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
                                {schema.uiPresets.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">◆</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Пресетов пока нет</div>
                                        <div className="ent-empty__hint">
                                            Именованные наборы свойств внешнего вида: цвет, начертание,
                                            заливка, свёрнутость группы. Применяются через UI-правила.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать пресет
                                        </button>
                                    </div>
                                )}
                                {schema.uiPresets.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">Измените поиск или фильтр.</div>
                                        {(query || usageFilter !== 'all') && (
                                            <button className="ent-btn ent-btn--sm"
                                                onClick={() => { setQuery(''); setUsageFilter('all'); }}
                                            >↺ Сбросить фильтры</button>
                                        )}
                                    </div>
                                )}

                                {visible.map((p, i) => {
                                    const v = info.get(p.id);
                                    const errors = v?.issues.filter((x) => x.severity === 'error').length ?? 0;
                                    const warnings = v?.issues.filter((x) => x.severity === 'warning').length ?? 0;
                                    const propCount = p.propsArray ? p.propsArray.length : Object.keys(p.props ?? {}).length;
                                    const preview = presetPreviewStyle(p.props ?? {});
                                    return (
                                        <button
                                            key={p.id}
                                            ref={(el) => { if (el) itemRefs.current.set(p.id, el); else itemRefs.current.delete(p.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', p.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: 'var(--ent-violet)',
                                                animationDelay: `${Math.min(i * 20, 200)}ms`,
                                            }}
                                            onClick={() => select(`uiPreset:${p.id}`)}
                                            title={`${p.name || p.id}\nСвойств: ${propCount} · использований: ${v?.usages.length ?? 0}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <span className="uip-itempreview" style={preview}>Aa</span>
                                                        <Highlight text={p.name || p.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={p.id} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill">{propCount} свойств</span>
                                                    {(v?.usages.length ?? 0) > 0
                                                        ? <span className="ent-pill ent-pill--kind">⚡ {v?.usages.length}</span>
                                                        : <span className="ent-pill">не используется</span>}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                    <span style={{ color: 'var(--ent-violet)', fontWeight: 800 }}>◆</span>
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить пресет"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(p.id); }}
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
                    <UiPresetDetail />
                </main>
            </div>

            <AddUiPresetModal open={addOpen} onClose={() => setAddOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить пресет «${pendingDelete}»?`}
                description={
                    <div className="ent">
                        {deleteUsages.length > 0 ? (
                            <p>Пресет используется в <b>{deleteUsages.length}</b> местах UI-правил — ссылки станут битыми.</p>
                        ) : (
                            <p>Пресет будет удалён из схемы домена.</p>
                        )}
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    commit((doc) => deleteUiPreset(doc, pendingDelete));
                    if (selectionKey === `uiPreset:${pendingDelete}`) select(null);
                    toast.success(`Пресет «${pendingDelete}» удалён`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

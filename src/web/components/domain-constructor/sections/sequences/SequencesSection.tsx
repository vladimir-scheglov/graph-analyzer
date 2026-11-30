import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { AddSequenceModal } from './AddSequenceModal';
import { SequenceDetail } from './SequenceDetail';
import { deleteSequence, findSequenceUsages, validateSequence } from './sequences-handlers';
import { useCollapsed } from '../../ui/collapse';

type UsageFilter = 'all' | 'used' | 'unused';

const DENSITY_KEY = 'dc.sequences.density';

export const SequencesSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [addOpen, setAddOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [usageFilter, setUsageFilter] = useState<UsageFilter>('all');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const { collapsed, setCollapsed } = useCollapsed('sequences.list');
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const selectedId = selectionKey?.startsWith('sequence:')
        ? selectionKey.slice('sequence:'.length).split('/')[0]
        : null;

    const allIds = useMemo(() => schema.sequences.map((s) => s.id), [schema.sequences]);
    const info = useMemo(() => {
        const map = new Map<string, {
            issues: ReturnType<typeof validateSequence>;
            usages: ReturnType<typeof findSequenceUsages>;
        }>();
        for (const s of schema.sequences) {
            map.set(s.id, { issues: validateSequence(schema, s, allIds), usages: findSequenceUsages(schema, s.id) });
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
        all: schema.sequences.length,
        used: schema.sequences.length - unusedCount,
        unused: unusedCount,
    }), [schema.sequences.length, unusedCount]);

    const visible = useMemo(() => schema.sequences.filter((s) => {
        const v = info.get(s.id);
        if (usageFilter === 'used' && (v?.usages.length ?? 0) === 0) return false;
        if (usageFilter === 'unused' && (v?.usages.length ?? 0) > 0) return false;
        return matchesQuery(sq, { id: s.id, names: [s.name, s.description] });
    }), [schema.sequences, sq, usageFilter, info]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.sequences.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((s) => s.id === selectedId)) { setQuery(''); setUsageFilter('all'); }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((s) => s.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`sequence:${next}`);
    };

    const deleteUsages = pendingDelete ? findSequenceUsages(schema, pendingDelete) : [];

    return (
        <div className={cx('dc-section', 'ent', 'seq', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список последовательностей" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.sequences.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Последовательности</span>
                                    <span className="ent-list__count">{schema.sequences.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: последовательность…"
                                        idOnlyPlaceholder="Поиск только по ID…"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новая последовательность"
                                        aria-label="Новая последовательность"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего">
                                        <b>{visible.length}</b><span>/ {schema.sequences.length}</span>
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
                                {schema.sequences.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">№</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Последовательностей пока нет</div>
                                        <div className="ent-empty__hint">
                                            Числовые счётчики для атрибутов Identifier:
                                            значения сегмента {'{@inc}'} берутся из последовательности.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>
                                            + Создать последовательность
                                        </button>
                                    </div>
                                )}
                                {schema.sequences.length > 0 && visible.length === 0 && (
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

                                {visible.map((s, i) => {
                                    const v = info.get(s.id);
                                    const errors = v?.issues.filter((x) => x.severity === 'error').length ?? 0;
                                    const warnings = v?.issues.filter((x) => x.severity === 'warning').length ?? 0;
                                    return (
                                        <button
                                            key={s.id}
                                            ref={(el) => { if (el) itemRefs.current.set(s.id, el); else itemRefs.current.delete(s.id); }}
                                            type="button"
                                            className={cx('ent-entity-item', s.id === selectedId && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: 'var(--ent-teal)',
                                                animationDelay: `${Math.min(i * 20, 200)}ms`,
                                            }}
                                            onClick={() => select(`sequence:${s.id}`)}
                                            title={`${s.name || s.id}\nstartFrom: ${s.startFrom} · использований: ${v?.usages.length ?? 0}`}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={s.name || s.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={s.id} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill" title="Стартовое значение">от {s.startFrom}</span>
                                                    {(v?.usages.length ?? 0) > 0
                                                        ? <span className="ent-pill ent-pill--kind">⚡ {v?.usages.length}</span>
                                                        : <span className="ent-pill">не используется</span>}
                                                </span>
                                                <span className="ent-entity-item__compact">
                                                    <IssueBadge errors={errors} warnings={warnings} />
                                                    <span style={{ color: 'var(--ent-teal)', fontWeight: 800 }}>№</span>
                                                </span>
                                            </span>
                                            <span
                                                className="ent-item__delete"
                                                role="button"
                                                title="Удалить последовательность"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(s.id); }}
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
                    <SequenceDetail />
                </main>
            </div>

            <AddSequenceModal open={addOpen} onClose={() => setAddOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить последовательность «${pendingDelete}»?`}
                description={
                    <div className="ent">
                        {deleteUsages.length > 0 ? (
                            <p>Используется в <b>{deleteUsages.length}</b> атрибутах Identifier — ссылки станут битыми.</p>
                        ) : (
                            <p>Последовательность будет удалена из схемы домена.</p>
                        )}
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    commit((doc) => deleteSequence(doc, pendingDelete));
                    if (selectionKey === `sequence:${pendingDelete}`) select(null);
                    toast.success(`Последовательность «${pendingDelete}» удалена`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

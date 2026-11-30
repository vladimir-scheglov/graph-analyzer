import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { cx, EmptyState, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import { useCollapsed } from '../../ui/collapse';
import { ExchangeDomainDetail } from './ExchangeDomainDetail';
import { ExchangeEntityDetail } from './ExchangeEntityDetail';
import { enableExchange, enableEntityExchange } from './exchangeSettings-handlers';
import { validateExchange } from './exchangeSettings-model';

type Filter = 'all' | 'in' | 'out';

const DENSITY_KEY = 'dc.exchange.density';

export const ExchangeSettingsSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const { collapsed, setCollapsed } = useCollapsed('exchange.list');
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const settings = schema.exchangeSettings;
    const sq = parseSearchQuery(query);
    const compact = density === 'compact';

    const issues = useMemo(() => validateExchange(schema), [schema]);
    const issuesByScope = useMemo(() => {
        const map = new Map<string, { errors: number; warnings: number }>();
        for (const i of issues) {
            const v = map.get(i.scope) ?? { errors: 0, warnings: 0 };
            if (i.severity === 'error') v.errors += 1; else v.warnings += 1;
            map.set(i.scope, v);
        }
        return map;
    }, [issues]);

    const entitiesIn = settings?.entities ?? {};
    const rows = useMemo(() => schema.entities.map((e) => ({
        id: e.id,
        name: e.name,
        inExchange: !!entitiesIn[e.id],
        enabled: entitiesIn[e.id]?.enable !== false,
        forExport: entitiesIn[e.id]?.forExport,
    })), [schema.entities, entitiesIn]);

    const counts = useMemo((): Record<Filter, number> => ({
        all: rows.length,
        in: rows.filter((r) => r.inExchange).length,
        out: rows.filter((r) => !r.inExchange).length,
    }), [rows]);

    const visible = useMemo(() => rows.filter((r) => {
        if (filter === 'in' && !r.inExchange) return false;
        if (filter === 'out' && r.inExchange) return false;
        return matchesQuery(sq, { id: r.id, names: [r.name, r.forExport] });
    }), [rows, sq, filter]);

    const selectedEntityId = selectionKey?.startsWith('exchange:') && selectionKey !== 'exchange:domain'
        ? selectionKey.slice('exchange:'.length)
        : null;

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        if (!selectionKey?.startsWith('exchange:') || collapsed) return;
        itemRefs.current.get(selectionKey)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectionKey, collapsed, density]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const keys = ['exchange:domain', ...visible.map((r) => `exchange:${r.id}`)];
        const i = selectionKey ? keys.indexOf(selectionKey) : -1;
        const next = keys[Math.min(keys.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(next);
    };

    if (!settings) {
        return (
            <div className="dc-section ent">
                <div className="ent-main__scroll ent-scroll">
                    <EmptyState
                        icon="⇄"
                        title="Обмен данными не настроен"
                        hint="Настройки импорта/экспорта объектов пользователями: сущности, форматы даты/времени, идентификация при импорте (upsertWith), состав экспорта."
                        action={
                            <button
                                className="ent-btn ent-btn--primary"
                                onClick={() => {
                                    commit((d) => enableExchange(d));
                                    select('exchange:domain');
                                    toast.success('Обмен данными включён', 'Добавьте сущности в обмен.');
                                }}
                            >⇄ Включить обмен данными</button>
                        }
                    />
                </div>
            </div>
        );
    }

    const domainIssues = issuesByScope.get('domain') ?? { errors: 0, warnings: 0 };

    return (
        <div className={cx('dc-section', 'ent', 'exc', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{counts.in}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Обмен данными</span>
                                    <span className="ent-list__count">{counts.in}/{rows.length}</span>
                                    <span className="ent-list__spacer" />
                                    <button className="ent-iconbtn" title="Свернуть панель" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск сущности…"
                                        idOnlyPlaceholder="Поиск только по ID…"
                                        allowIdOnly
                                    />
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего сущностей">
                                        <b>{visible.length}</b><span>/ {rows.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                <div className="trn-kindbar">
                                    <span className="trn-bar__label">Обмен</span>
                                    <Segmented
                                        className="trn-bar__seg trn-kindbar__seg"
                                        active={filter}
                                        onChange={(k) => setFilter(k as Filter)}
                                        tabs={[
                                            { key: 'all', label: 'Все', count: counts.all },
                                            { key: 'in', label: '⇄ В обмене', count: counts.in },
                                            { key: 'out', label: 'Не в обмене', count: counts.out },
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
                                <button
                                    ref={(el) => { if (el) itemRefs.current.set('exchange:domain', el); else itemRefs.current.delete('exchange:domain'); }}
                                    type="button"
                                    className={cx('ent-entity-item', selectionKey === 'exchange:domain' && 'ent-entity-item--active')}
                                    style={{ ['--item-accent' as never]: 'var(--ent-cyan)' }}
                                    onClick={() => select('exchange:domain')}
                                    title="Настройки обмена уровня домена"
                                >
                                    <span className="ent-entity-item__strip" aria-hidden="true" />
                                    <span className="ent-entity-item__main">
                                        <span className="ent-entity-item__row">
                                            <span className="ent-entity-item__name">⚙ Настройки домена</span>
                                            <IssueBadge errors={domainIssues.errors} warnings={domainIssues.warnings} />
                                        </span>
                                        <span className="ent-entity-item__badges">
                                            {settings.enable === false
                                                ? <span className="ent-pill ent-pill--danger">выключен</span>
                                                : <span className="ent-pill ent-pill--draft">включён</span>}
                                            <span className="ent-pill">◈ {counts.in}</span>
                                            {Object.keys(settings.attributeFormats ?? {}).length > 0 && (
                                                <span className="ent-pill">◷ форматы</span>
                                            )}
                                        </span>
                                    </span>
                                </button>

                                {visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '24px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        {(query || filter !== 'all') && (
                                            <button className="ent-btn ent-btn--sm" onClick={() => { setQuery(''); setFilter('all'); }}>↺ Сбросить</button>
                                        )}
                                    </div>
                                )}

                                {visible.map((r, i) => {
                                    const iss = issuesByScope.get(r.id) ?? { errors: 0, warnings: 0 };
                                    return (
                                        <button
                                            key={r.id}
                                            ref={(el) => { if (el) itemRefs.current.set(`exchange:${r.id}`, el); else itemRefs.current.delete(`exchange:${r.id}`); }}
                                            type="button"
                                            className={cx('ent-entity-item', selectionKey === `exchange:${r.id}` && 'ent-entity-item--active')}
                                            style={{
                                                ['--item-accent' as never]: r.inExchange ? 'var(--ent-teal)' : 'var(--ent-faint)',
                                                animationDelay: `${Math.min(i * 20, 200)}ms`,
                                            }}
                                            onClick={() => {
                                                if (!r.inExchange) {
                                                    commit((d) => enableEntityExchange(d, r.id));
                                                }
                                                select(`exchange:${r.id}`);
                                            }}
                                            title={r.inExchange ? 'Открыть настройки обмена' : 'Клик — добавить сущность в обмен'}
                                        >
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={r.name || r.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={iss.errors} warnings={iss.warnings} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={r.id} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    {r.inExchange ? (
                                                        <>
                                                            {r.enabled
                                                                ? <span className="ent-pill ent-pill--kind">⇄ в обмене</span>
                                                                : <span className="ent-pill ent-pill--danger">выключена</span>}
                                                            {r.forExport && <span className="ent-pill">forExport: {r.forExport}</span>}
                                                        </>
                                                    ) : (
                                                        <span className="ent-pill">+ добавить</span>
                                                    )}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="ent-list__foot">
                                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · клик по сущности вне обмена добавляет её
                            </div>
                        </>
                    )}
                </aside>

                <main className="ent-main">
                    {selectedEntityId && entitiesIn[selectedEntityId] ? (
                        <ExchangeEntityDetail entityId={selectedEntityId} issues={issues} />
                    ) : (
                        <ExchangeDomainDetail issues={issues} />
                    )}
                </main>
            </div>
        </div>
    );
};

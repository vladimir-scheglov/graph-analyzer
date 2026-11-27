import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { useEffect } from 'react';
import { cx, IssueBadge, Kbd, SearchField, Segmented } from '../entities/ui';
import {
    buildPanelContext, panelGlyph, panelStats, panelTitle, resolvePanel,
    type PanelLocation,
} from './action-panels';

const DENSITY_KEY = 'dc.actionPanels.density';

type Scope = 'all' | 'list' | 'entity' | 'card';

const SCOPES: Array<{ value: Scope; label: string; hint: string }> = [
    { value: 'all', label: 'Все', hint: 'Все панели действий домена' },
    { value: 'list', label: '☰ Списки', hint: 'Тулбары списков и деревьев' },
    { value: 'entity', label: '◈ Формы', hint: 'Панели форм сущностей' },
    { value: 'card', label: '▢ Карточки', hint: 'Панели панелей, окон и страниц' },
];

interface Props {
    selectedKey: string | null;
    onSelect: (location: PanelLocation) => void;
}

export const ActionPanelsList: FC<Props> = ({ selectedKey, onSelect }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);

    const [query, setQuery] = useState('');
    const [scope, setScope] = useState<Scope>('all');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const [onlyIssues, setOnlyIssues] = useState(false);
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = parseSearchQuery(query);
    const compact = density === 'compact';
    const ctx = useMemo(() => buildPanelContext(doc, schema), [doc, schema]);

    const rows = useMemo(() => ctx.locations.map((location) => ({
        location,
        panel: resolvePanel(ctx, location),
    })).map((r) => ({ ...r, stats: panelStats(r.panel) })), [ctx]);

    const counts = useMemo(() => {
        const c: Record<Scope, number> = { all: rows.length, list: 0, entity: 0, card: 0 };
        for (const r of rows) {
            if (r.location.cardId) c.card++;
            else if (r.location.viewType === 'entity') c.entity++;
            else c.list++;
        }
        return c;
    }, [rows]);

    const issueTotal = useMemo(() => rows.reduce((n, r) => n + r.stats.errors, 0), [rows]);
    const emptyCount = useMemo(() => rows.filter((r) => r.stats.items === 0).length, [rows]);

    const visible = useMemo(() => rows.filter((r) => {
        const l = r.location;
        if (scope === 'card' && !l.cardId) return false;
        if (scope === 'entity' && (l.cardId || l.viewType !== 'entity')) return false;
        if (scope === 'list' && (l.cardId || l.viewType === 'entity')) return false;
        if (onlyIssues && r.stats.errors + r.stats.warnings === 0) return false;
        return matchesQuery(sq, {
            id: l.cardId ?? l.viewId,
            names: [l.viewLabel, l.cardLabel, l.entity, l.viewId],
        });
    }), [rows, scope, onlyIssues, sq]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        if (!selectedKey) return;
        itemRefs.current.get(selectedKey)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedKey, visible.length]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        if (!visible.length) return;
        const i = selectedKey ? visible.findIndex((r) => r.location.key === selectedKey) : -1;
        const next = visible[Math.min(visible.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) onSelect(next.location);
    };

    return (
        <div className={cx('act-plist', compact && 'ent--compact')} onKeyDown={onKeyDown}>
            <div className="ent-list__head">
                <div className="ent-list__title-row">
                    <span className="ent-list__title">Панели действий</span>
                    <span className="ent-list__count">{rows.length}</span>
                    <span className="ent-list__spacer" />
                    {issueTotal > 0 && <span className="ent-list__alarm" title={`${issueTotal} ошибок в панелях`}>✕ {issueTotal}</span>}
                </div>

                <div className="ent-list__search-row">
                    <SearchField
                        className="ent-list__search"
                        value={query}
                        onChange={setQuery}
                        placeholder="Поиск: представление, сущность…"
                        idOnlyPlaceholder="Поиск только по ID…"
                        allowIdOnly
                    />
                </div>

                <div className="ent-list__viewbar">
                    <span className="dc-resultcount" title="Показано / всего панелей">
                        <b>{visible.length}</b><span>/ {rows.length}</span>
                    </span>
                    <span className="ent-list__spacer" />
                    {emptyCount > 0 && (
                        <button
                            className={cx('ent-minichip', onlyIssues && 'ent-minichip--on')}
                            onClick={() => setOnlyIssues((v) => !v)}
                            title="Показать только панели с замечаниями"
                        >⚠ Замечания</button>
                    )}
                    <DensityToggle value={density} onChange={setDensity} />
                </div>

                <div className="trn-kindbar">
                    <span className="trn-bar__label">Область</span>
                    <Segmented
                        className="trn-bar__seg trn-kindbar__seg"
                        active={scope}
                        onChange={(k) => setScope(k as Scope)}
                        tabs={SCOPES.map((s) => ({
                            key: s.value, label: s.label, count: counts[s.value], title: s.hint,
                        }))}
                    />
                </div>

                {sq.idOnly && (
                    <div className="dc-searchmode">
                        <span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам
                    </div>
                )}
            </div>

            <div className="ent-list__items ent-scroll">
                {rows.length === 0 && (
                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                        <div className="ent-empty__icon">▦</div>
                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Панелей пока нет</div>
                        <div className="ent-empty__hint">
                            Панели действий появляются у списков, форм сущностей и карточек.
                            Создайте представление или используйте «Комплект действий».
                        </div>
                    </div>
                )}
                {rows.length > 0 && visible.length === 0 && (
                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                        <div className="ent-empty__icon">⌕</div>
                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                        <div className="ent-empty__hint">Измените поиск или область.</div>
                        <button className="ent-btn ent-btn--sm" onClick={() => { setQuery(''); setScope('all'); setOnlyIssues(false); }}>
                            ↺ Сбросить
                        </button>
                    </div>
                )}

                {visible.map(({ location, stats }, i) => {
                    const active = location.key === selectedKey;
                    const hue = location.cardId ? '--ent-violet'
                        : location.viewType === 'entity' ? '--ent-blue'
                            : location.viewType === 'tree' ? '--ent-teal' : '--ent-cyan';
                    return (
                        <button
                            key={location.key}
                            ref={(el) => { if (el) itemRefs.current.set(location.key, el); else itemRefs.current.delete(location.key); }}
                            type="button"
                            className={cx('ent-entity-item', active && 'ent-entity-item--active')}
                            style={{
                                ['--item-accent' as never]: `var(${hue})`,
                                animationDelay: `${Math.min(i * 18, 180)}ms`,
                            }}
                            onClick={() => onSelect(location)}
                            title={`${panelTitle(location)}\n${location.viewId}${location.cardId ? ` / ${location.cardId}` : ''}`}
                        >
                            <span className="ent-entity-item__strip" aria-hidden="true" />
                            <span className="ent-entity-item__main">
                                <span className="ent-entity-item__row">
                                    <span className="ent-entity-item__name">
                                        <Highlight text={panelTitle(location)} query={sq.text} />
                                    </span>
                                    <IssueBadge errors={stats.errors} warnings={stats.warnings} />
                                </span>
                                <span className="ent-entity-item__id">
                                    <Highlight text={location.cardId ?? location.viewId} query={sq.text} />
                                </span>
                                <span className="lnk-item__sides">
                                    {panelGlyph(location)} {location.entity || location.viewType}
                                </span>
                                <span className="ent-entity-item__badges">
                                    <span className="ent-pill ent-pill--accent">{stats.items} кнопок</span>
                                    {stats.groups > 0 && <span className="ent-pill">▾ {stats.groups}</span>}
                                    {stats.destructive > 0 && <span className="ent-pill ent-pill--danger">× {stats.destructive}</span>}
                                    {stats.items === 0 && <span className="ent-pill ent-pill--warn">пусто</span>}
                                </span>
                                <span className="ent-entity-item__compact">
                                    <IssueBadge errors={stats.errors} warnings={stats.warnings} />
                                    <span style={{ color: `var(${hue})`, fontWeight: 800 }}>{panelGlyph(location)}</span>
                                    <span className="ent-tree__count" title="Кнопок">{stats.items}</span>
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="ent-list__foot">
                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID
            </div>
        </div>
    );
};
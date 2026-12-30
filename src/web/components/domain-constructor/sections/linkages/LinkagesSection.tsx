import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useIdleMemo } from '../../perf/use-idle-memo';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { readDensity, writeDensity, DensityToggle, type Density } from '../../ui/density';
import { GRAPH_COLOR_HEX } from '../entities/entity-utils';
import { cx, IssueBadge, Kbd, SearchField } from '../entities/ui';
import { AddLinkageModal } from './AddLinkageModal';
import { LinkageDetail } from './LinkageDetail';
import { deleteLinkage } from './linkages-handlers';
import {
    findLinkageUsages, groupUsages, isLinkagePublished, LINKAGE_TYPES,
    shortRef, typeMeta, validateLinkage, type LinkageType,
} from './linkage-model';
import { useCollapsed } from '../../ui/collapse';

export const LNK_DELETE_EVENT = 'lnk:request-delete';

type StatusFilter = 'all' | 'draft' | 'issues';
type TypeFilter = 'all' | LinkageType;

const DENSITY_KEY = 'dc.linkages.density';
const EMPTY_LINKAGE_VALIDATION = new Map<string, ReturnType<typeof validateLinkage>>();

export const LinkagesSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [addOpen, setAddOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState<StatusFilter>('all');
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const { collapsed, toggle: toggleList, setCollapsed } = useCollapsed('linkages.list');
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const sq = useMemo(() => parseSearchQuery(query), [query]);
    const compact = density === 'compact';
    const activeStatus: StatusFilter = compact ? 'all' : status;

    const selectedId = selectionKey?.startsWith('linkage:')
        ? selectionKey.slice('linkage:'.length).split('/')[0]
        : null;

    // P21: валидация всех связей — в idle, не блокирует коммит/ввод.
    const validationState = useIdleMemo(() => {
        const map = new Map<string, ReturnType<typeof validateLinkage>>();
        for (const l of schema.linkages) map.set(l.id, validateLinkage(schema, l));
        return map;
    }, [schema]);
    const validation = validationState.value ?? EMPTY_LINKAGE_VALIDATION;

    const draftIds = useMemo(() => {
        const set = new Set<string>();
        for (const l of schema.linkages) {
            if (!isLinkagePublished(schema, modelIndex, l.id)) set.add(l.id);
        }
        return set;
    }, [schema, modelIndex]);

    const counts = useMemo(() => {
        const c: Record<TypeFilter, number> = { all: schema.linkages.length, '1_1': 0, '1_n': 0, n_n: 0 };
        for (const l of schema.linkages) c[l.type as LinkageType] += 1;
        return c;
    }, [schema.linkages]);

    const errorTotal = useMemo(
        () => [...validation.values()].reduce((n, v) => n + v.errors, 0), [validation],
    );
    const errorLinkages = useMemo(
        () => [...validation.values()].filter((v) => v.errors > 0).length, [validation],
    );

    const visible = useMemo(() => schema.linkages.filter((l) => {
        if (typeFilter !== 'all' && l.type !== typeFilter) return false;
        if (activeStatus === 'draft' && !draftIds.has(l.id)) return false;
        if (activeStatus === 'issues') {
            const v = validation.get(l.id);
            if (!v || v.errors + v.warnings === 0) return false;
        }
        return matchesQuery(sq, {
            id: l.id,
            names: [l.name, l.side1, l.side2, l.nameFrom?.side1, l.nameFrom?.side2],
        });
    }), [schema.linkages, sq, activeStatus, typeFilter, draftIds, validation]);

    const groups = useMemo(() => {
        if (typeFilter !== 'all') return [{ type: typeFilter as LinkageType, items: visible }];
        return LINKAGE_TYPES
            .map((t) => ({ type: t.value as LinkageType, items: visible.filter((l) => l.type === t.value) }))
            .filter((g) => g.items.length > 0);
    }, [visible, typeFilter]);

    const changeDensity = (next: Density) => {
        setDensity(next);
        if (next === 'compact') setStatus('all');
    };

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        const handler = (e: Event) => setPendingDelete((e as CustomEvent<string>).detail);
        window.addEventListener(LNK_DELETE_EVENT, handler);
        return () => window.removeEventListener(LNK_DELETE_EVENT, handler);
    }, []);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selectedId, collapsed, density, schema.linkages.length]);

    useEffect(() => {
        if (!selectedId) return;
        if (!visible.some((l) => l.id === selectedId)) {
            setQuery(''); setStatus('all'); setTypeFilter('all');
        }
    }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((l) => l.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (next) select(`linkage:${next}`);
    };

    const deleteObj = pendingDelete ? schema.linkages.find((l) => l.id === pendingDelete) : null;
    const usages = useMemo(
        () => (pendingDelete ? findLinkageUsages(schema, pendingDelete) : []), [schema, pendingDelete],
    );
    const breaking = !!pendingDelete && isLinkagePublished(schema, modelIndex, pendingDelete);

    const STATUS: Array<{ key: StatusFilter; label: string; n: number }> = [
        { key: 'all', label: 'Все', n: schema.linkages.length },
        { key: 'draft', label: 'Новые', n: draftIds.size },
        { key: 'issues', label: 'С ошибками', n: errorLinkages },
    ];

    return (
        <div className={cx('dc-section', 'ent', 'lnk', compact && 'ent--compact')}>
            <div className="ent-layout">
                <aside className={cx('ent-list', collapsed && 'ent-list--collapsed')} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <button className="ent-iconbtn" title="Развернуть список связей" onClick={() => setCollapsed(false)}>»</button>
                            <span className="ent-list__rail-count">{schema.linkages.length}</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Связи</span>
                                    <span className="ent-list__count">{schema.linkages.length}</span>
                                    <span className="ent-list__spacer" />
                                    {errorTotal > 0 && <span className="ent-list__alarm" title={`${errorTotal} ошибок в разделе`}>✕ {errorTotal}</span>}
                                    <button className="ent-iconbtn" title="Свернуть список" onClick={() => setCollapsed(true)}>«</button>
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField
                                        className="ent-list__search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Поиск: название, ID, сущности…"
                                        idOnlyPlaceholder="Поиск только по ID связи…"
                                        ariaLabel="Поиск связей"
                                        allowIdOnly
                                    />
                                    <button
                                        className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новая связь"
                                        aria-label="Новая связь"
                                        onClick={() => setAddOpen(true)}
                                    >+</button>
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего связей">
                                        <b>{visible.length}</b><span>/ {schema.linkages.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={changeDensity} />
                                </div>

                                <div className="ent-chips ent-list__kinds">
                                    <button
                                        type="button"
                                        className={cx('ent-chip', 'ent-chip--click', typeFilter === 'all' && 'ent-chip--accent')}
                                        onClick={() => setTypeFilter('all')}
                                    >Все типы<span className="ent-chip__n">{counts.all}</span></button>
                                    {LINKAGE_TYPES.map((t) => (
                                        <button
                                            key={t.value}
                                            type="button"
                                            className={cx('ent-chip', 'ent-chip--click', typeFilter === t.value && 'ent-chip--accent')}
                                            onClick={() => setTypeFilter(t.value)}
                                            title={t.hint}
                                        >
                                            <span style={{ color: `var(${t.hue})` }}>{t.glyph}</span>
                                            {t.label}
                                            <span className="ent-chip__n">{counts[t.value]}</span>
                                        </button>
                                    ))}
                                </div>

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span>
                                        поиск только по идентификаторам связей
                                    </div>
                                )}
                            </div>

                            <div className="ent-list__items ent-scroll">
                                {schema.linkages.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '30px 14px' }}>
                                        <div className="ent-empty__icon">⇄</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Связей пока нет</div>
                                        <div className="ent-empty__hint">
                                            Связи описывают отношения между объектами и, в отличие от ссылок, могут иметь
                                            собственные атрибуты, сортировку и поиск.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setAddOpen(true)}>+ Создать связь</button>
                                    </div>
                                )}
                                {schema.linkages.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: '28px 12px' }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">
                                            {sq.idOnly ? 'Ни один ID связи не содержит запрос.' : 'Измените поиск или фильтры.'}
                                        </div>
                                    </div>
                                )}
                                {groups.map((g) => (
                                    <div key={g.type} className="lnk-group">
                                        {typeFilter === 'all' && (
                                            <div className="lnk-group__head">
                                                <span style={{ color: `var(${typeMeta(g.type).hue})` }}>{typeMeta(g.type).glyph}</span>
                                                {typeMeta(g.type).hint}
                                                <span className="lnk-group__n">{g.items.length}</span>
                                            </div>
                                        )}
                                        {g.items.map((l, i) => {
                                            const v = validation.get(l.id);
                                            const meta = typeMeta(l.type);
                                            const accent = l.view?.iconColor
                                                ? GRAPH_COLOR_HEX[l.view.iconColor]
                                                : `var(${meta.hue})`;
                                            const attrs = l.attributes?.length ?? 0;
                                            return (
                                                <button
                                                    key={l.id}
                                                    ref={(el) => { if (el) itemRefs.current.set(l.id, el); else itemRefs.current.delete(l.id); }}
                                                    type="button"
                                                    className={cx('ent-entity-item', l.id === selectedId && 'ent-entity-item--active')}
                                                    style={{ ['--item-accent' as never]: accent, animationDelay: `${Math.min(i * 22, 220)}ms` }}
                                                    onClick={() => select(`linkage:${l.id}`)}
                                                    title={`${l.name || l.id}\n${schema.metadata.id}/${l.id}\n${l.side1} → ${l.side2}`}
                                                >
                                                    <span className="ent-entity-item__strip" aria-hidden="true" />
                                                    <span className="ent-entity-item__main">
                                                        <span className="ent-entity-item__row">
                                                            <span className="ent-entity-item__name">
                                                                <Highlight text={l.name || l.id} query={sq.text} />
                                                            </span>
                                                            {l.useForSearch && <span title="Участвует в поиске">⌕</span>}
                                                            <IssueBadge errors={v?.errors ?? 0} warnings={v?.warnings ?? 0} />
                                                        </span>
                                                        <span className="ent-entity-item__id">
                                                            <Highlight text={l.id} query={sq.text} />
                                                        </span>
                                                        <span className="lnk-item__sides">
                                                            <Highlight text={shortRef(l.side1)} query={sq.text} />
                                                            <span className="lnk-item__arrow">
                                                                {l.type === 'n_n' && l.undirected ? '⇄' : '→'}
                                                            </span>
                                                            <Highlight text={shortRef(l.side2)} query={sq.text} />
                                                        </span>
                                                        <span className="ent-entity-item__badges">
                                                            <span className="ent-pill" style={{ color: `var(${meta.hue})`, borderColor: `color-mix(in srgb, var(${meta.hue}) 45%, transparent)` }}>
                                                                {meta.glyph} {meta.label}
                                                            </span>
                                                            {attrs > 0 && <span className="ent-pill ent-pill--accent">{attrs} атр.</span>}
                                                            {(l.sorting?.length ?? 0) > 0 && <span className="ent-pill">⇅ {l.sorting!.length}</span>}
                                                            {draftIds.has(l.id)
                                                                ? <span className="ent-pill ent-pill--draft">новая</span>
                                                                : <span className="ent-pill ent-pill--warn" title="Связь есть в опубликованной модели">🔒 опубл.</span>}
                                                        </span>
                                                        <span className="ent-entity-item__compact">
                                                            <IssueBadge errors={v?.errors ?? 0} warnings={v?.warnings ?? 0} />
                                                            {l.useForSearch && <span className="ent-entity-item__flag" title="Участвует в поиске">⌕</span>}
                                                            <span style={{ color: `var(${meta.hue})`, fontWeight: 800 }} title={meta.hint}>{meta.glyph}</span>
                                                            {draftIds.has(l.id) && <span className="ent-tree__draft" title="Нет в опубликованной модели">●</span>}
                                                            <span className="ent-tree__count" title="Атрибутов связи">{attrs}</span>
                                                        </span>
                                                    </span>
                                                    <span
                                                        className="ent-item__delete"
                                                        role="button"
                                                        title="Удалить связь"
                                                        onClick={(e) => { e.stopPropagation(); setPendingDelete(l.id); }}
                                                    >×</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                ))}
                            </div>

                            <div className="ent-list__foot">
                                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID
                            </div>
                        </>
                    )}
                </aside>

                <main className="ent-main">
                    <LinkageDetail />
                </main>
            </div>

            <AddLinkageModal open={addOpen} onClose={() => setAddOpen(false)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить связь «${pendingDelete}»?`}
                confirmLabel={breaking ? 'Всё равно удалить' : 'Удалить'}
                description={
                    <div className="ent">
                        <p>
                            Будут удалены {deleteObj?.attributes?.length ?? 0} атрибутов,
                            {' '}{deleteObj?.sorting?.length ?? 0} правил сортировки
                            {' '}и {deleteObj?.searching?.length ?? 0} атрибутов поиска.
                        </p>
                        {breaking && (
                            <div className="ent-banner ent-banner--error">
                                Связь есть в опубликованной версии домена. Удаление несовместимо с предыдущей
                                версией — публикация новой версии будет отклонена.
                            </div>
                        )}
                        {usages.length > 0 ? (
                            <>
                                <p style={{ marginTop: 10 }}>
                                    На связь ссылается <b>{usages.length}</b> элементов схемы — ссылки станут битыми:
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
                            <p className="ent-hint" style={{ marginTop: 8 }}>Ссылок на связь не найдено — удаление безопасно.</p>
                        )}
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    commit((d) => deleteLinkage(d, id));
                    if (selectedId === id) select(null);
                    toast.success(`Связь «${id}» удалена`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                    setActiveTab('linkages');
                }}
            />
        </div>
    );
};
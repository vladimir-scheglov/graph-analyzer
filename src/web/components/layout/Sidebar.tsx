import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGraphStore } from '../../state/useGraphStore';
import { useSidebarStats } from '../../hooks/useSidebarStats';
import { useModelIndex } from '../../hooks/useModelIndex';
import { useNavigation } from '../../hooks/useNavigation';
import { searchSidebarModel } from '../../lib/sidebar-search';
import { annotationsStore } from '../../lib/storage/annotations';
import { MIcon } from '../common/MIcon';
import { Popover } from '../common/Popover';
import { StickyKpiHeader } from './sections/StickyKpiHeader';
import { RatingsSection } from './sections/RatingsSection';
import { CloudsSection } from './sections/CloudsSection';
import { FavoritesSection } from './sections/FavoritesSection';
import { ProjectHealthSection } from './sections/ProjectHealthSection';
import { ProblemsSection } from './sections/ProblemsSection';
import { ActivitySection } from './sections/ActivitySection';
import { NewsSection } from './sections/NewsSection';
import { LegendSection } from './sections/LegendSection';
import { DomainNavSection } from './sections/DomainNavSection';
import { SidebarMenu, type SidebarSection } from './SidebarMenu';
import { AnnotationsPanel } from '../annotations/AnnotationsPanel';
import { Section } from './Section';

export interface SidebarProps {
    healthMap: Map<string, any>;
    cyclesCount: number;
    cacheDiff: any;
    onFitView: () => void;
    onExportStats: () => void;
}

/** Метаданные секций: заголовки/иконки для меню и поиска по секциям. */
const SECTION_META: Record<string, { title: string; icon: string }> = {
    domains: { title: 'Домены', icon: 'folder' },
    'project-health': { title: 'Здоровье модели', icon: 'monitor_heart' },
    'my-todos': { title: 'Мои TODO', icon: 'push_pin' },
    problems: { title: 'Проблемы', icon: 'warning' },
    activity: { title: 'Активность', icon: 'trending_up' },
    ratings: { title: 'Требуют внимания', icon: 'priority_high' },
    clouds: { title: 'Облака', icon: 'cloud' },
    favorites: { title: 'Избранное', icon: 'star' },
    news: { title: 'Что нового', icon: 'new_releases' },
    legend: { title: 'Легенда', icon: 'palette' },
};

const FOCUS_SECTIONS = new Set(['problems', 'favorites']);

export function Sidebar(props: SidebarProps) {
    const stats = useSidebarStats(props.healthMap);
    const viewMode = useGraphStore((s) => s.viewMode);
    const validationResults = useGraphStore((s) => s.validationResults);
    const nodes = useGraphStore((s) => s.nodes);
    const sidebarCollapsed = useGraphStore((s) => s.sidebarCollapsed);
    const sidebarCompact = useGraphStore((s) => s.sidebarCompact);
    const sidebarWidth = useGraphStore((s) => s.sidebarWidth);
    const setSidebarWidth = useGraphStore((s) => s.setSidebarWidth);
    const hidden = useGraphStore((s) => s.hiddenSidebarSections);
    const collapsedSections = useGraphStore((s) => s.collapsedSections);
    const setCollapsedSections = useGraphStore((s) => s.setCollapsedSections);
    const sectionOrder = useGraphStore((s) => s.sidebarSectionOrder);
    const focusMode = useGraphStore((s) => s.sidebarFocusMode);
    const { index } = useModelIndex();
    const { goto } = useNavigation();

    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchMode, setSearchMode] = useState<'model' | 'sections'>('model');
    const [resizing, setResizing] = useState(false);
    const [todoCount, setTodoCount] = useState(0);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const asideRef = useRef<HTMLElement>(null);

    // ── Счётчик TODO для бейджа свёрнутой секции ──
    useEffect(() => {
        let alive = true;
        const load = () => {
            annotationsStore
                .list()
                .then((a) => {
                    if (alive) setTodoCount(a.length);
                })
                .catch(() => {});
        };
        load();
        const unsub = annotationsStore.subscribe(load);
        return () => {
            alive = false;
            unsub();
        };
    }, []);

    // ── Список секций для меню «скрыть» (в текущем порядке) ──
    const allSections: SidebarSection[] = useMemo(
        () =>
            sectionOrder
                .filter((id) => SECTION_META[id])
                .map((id) => ({ id, ...SECTION_META[id] })),
        [sectionOrder],
    );

    // ── Problem domains / broken refs ──
    const problemDomains = useMemo(() => {
        if (!validationResults) return [];
        const result: Array<{ node: any; count: number }> = [];
        nodes.forEach((n) => {
            const v = validationResults!.get(n.data.domainId);
            if (v && v.status === 'invalid') {
                result.push({ node: n, count: (v.diagnostics || []).length });
            }
        });
        return result.sort((a, b) => b.count - a.count).slice(0, 5);
    }, [nodes, validationResults]);

    const brokenRefsDomains = useMemo(() => {
        const result: Array<{ node: any; count: number }> = [];
        const domainIds = new Set<string>();
        nodes.forEach((n) => {
            if (n.data.nodeType === 'domain')
                domainIds.add(n.data.domainId.toLowerCase());
        });
        nodes.forEach((n) => {
            if (n.data.nodeType !== 'domain') return;
            const refs = n.data.fqidRefs || [];
            const broken = refs.filter(
                (r: any) =>
                    !domainIds.has((r.targetDomainId || '').toLowerCase()),
            );
            if (broken.length > 0) result.push({ node: n, count: broken.length });
        });
        return result.sort((a, b) => b.count - a.count).slice(0, 5);
    }, [nodes]);

    const totalEntities = useMemo(
        () =>
            nodes
                .filter((n) => n.data.nodeType === 'domain')
                .reduce((s, n) => s + (n.data.entitiesCount || 0), 0),
        [nodes],
    );

    const schemaBrokenRefs = index?.stats.unknownReferences.length ?? 0;

    const totalProblems =
        stats.counts.missing +
        stats.counts.broken +
        problemDomains.length +
        props.cyclesCount +
        schemaBrokenRefs;

    const hasProblems = totalProblems > 0 || stats.isolatedCount > 0;

    const hasNews = !!props.cacheDiff;

    // ── Поиск: по модели (домены/сущности/теги) или по заголовкам секций ──
    const q = searchQuery.trim().toLowerCase();
    const modelSearchActive = searchOpen && !!q && searchMode === 'model';
    const sectionSearchActive = searchOpen && !!q && searchMode === 'sections';

    const hits = useMemo(
        () =>
            modelSearchActive
                ? searchSidebarModel(searchQuery, nodes, index?.entitiesByFqid)
                : null,
        [modelSearchActive, searchQuery, nodes, index],
    );

    const matches = useCallback(
        (title: string) => !q || title.toLowerCase().includes(q),
        [q],
    );

    // ── Авто-фокус поиска ──
    useEffect(() => {
        if (searchOpen) {
            setTimeout(() => searchInputRef.current?.focus(), 20);
        } else {
            setSearchQuery('');
        }
    }, [searchOpen]);

    // ── Хоткей «/» — открыть поиск по модели ──
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
            const t = e.target as HTMLElement | null;
            if (
                t &&
                (t.tagName === 'INPUT' ||
                    t.tagName === 'TEXTAREA' ||
                    t.isContentEditable ||
                    t.closest('.monaco-editor'))
            ) {
                return;
            }
            e.preventDefault();
            setSearchMode('model');
            setSearchOpen(true);
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, []);

    // ── Раскрыть секцию и проскроллить к ней (KPI-плитки) ──
    const showSection = useCallback((id: string) => {
        const st = useGraphStore.getState();
        if (st.hiddenSidebarSections.has(id)) st.toggleHiddenSidebarSection(id);
        if (st.collapsedSections.has(id)) st.toggleCollapsedSection(id, true);
        requestAnimationFrame(() => {
            asideRef.current
                ?.querySelector(`[data-section="${id}"]`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }, []);

    // ── Resize ──
    const startResize = (e: React.MouseEvent) => {
        e.preventDefault();
        setResizing(true);
        const startX = e.clientX;
        const startW = sidebarWidth;

        const onMove = (ev: MouseEvent) => {
            const delta = ev.clientX - startX;
            setSidebarWidth(startW + delta);
        };
        const onUp = () => {
            setResizing(false);
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    };

    // ── Свернуть/развернуть всё ──
    const collapseAll = useCallback(() => {
        setCollapsedSections(new Set(allSections.map((s) => s.id)));
    }, [allSections, setCollapsedSections]);

    const expandAll = useCallback(() => {
        setCollapsedSections(new Set());
    }, [setCollapsedSections]);

    // ── Клик по тегу в результатах поиска — как в «Облаках» ──
    const applyTag = useCallback(
        (tag: string) => {
            const st = useGraphStore.getState();
            if (st.viewMode === 'list') {
                st.setListSearchQuery(st.listSearchQuery === tag ? '' : tag);
            } else {
                st.toggleTagFilter(tag);
            }
        },
        [],
    );

    const openEntity = useCallback((fqid: string) => {
        const st = useGraphStore.getState();
        st.setEntityCatalogInitialFqid(fqid);
        st.setEntityCatalogOpen(true);
    }, []);

    // ── Рендер секции по id (порядок из store, контекст по viewMode) ──
    const renderSection = (id: string): React.ReactNode => {
        if (hidden.has(id)) return null;
        if (focusMode && !FOCUS_SECTIONS.has(id)) return null;
        if (sectionSearchActive && !matches(SECTION_META[id]?.title || ''))
            return null;
        switch (id) {
            case 'domains':
                return <DomainNavSection />;
            case 'project-health':
                return <ProjectHealthSection />;
            case 'my-todos':
                return (
                    <Section id="my-todos" title="Мои TODO" icon="push_pin" badge={todoCount}>
                        <AnnotationsPanel />
                    </Section>
                );
            case 'problems':
                return hasProblems ? (
                    <ProblemsSection
                        isolatedCount={stats.isolatedCount}
                        cyclesCount={props.cyclesCount}
                        problemDomains={problemDomains}
                        brokenRefsDomains={brokenRefsDomains}
                        totalProblems={totalProblems}
                    />
                ) : null;
            case 'activity':
                return <ActivitySection />;
            case 'ratings':
                return (
                    <RatingsSection
                        topConnected={stats.topConnected}
                        worstHealth={stats.worstHealth}
                        brokenRefsDomains={brokenRefsDomains}
                        compact={sidebarCompact}
                    />
                );
            case 'clouds':
                return stats.namespaces.length > 0 || stats.tagCloud.length > 0 ? (
                    <CloudsSection
                        namespaces={stats.namespaces}
                        tagCloud={stats.tagCloud}
                    />
                ) : null;
            case 'favorites':
                return <FavoritesSection />;
            case 'news':
                return hasNews ? <NewsSection cacheDiff={props.cacheDiff} /> : null;
            case 'legend':
                return viewMode === 'graph' ? <LegendSection /> : null;
            default:
                return null;
        }
    };

    // ── Свёрнутый режим ──
    if (sidebarCollapsed) {
        return (
            <aside className="sidebar sidebar--collapsed">
                <button
                    className="sidebar__expand"
                    onClick={() =>
                        useGraphStore.getState().setSidebarCollapsed(false)
                    }
                    title="Развернуть панель"
                >
                    <MIcon name="chevron_right" />
                </button>
            </aside>
        );
    }

    const nothingFound =
        modelSearchActive &&
        hits &&
        hits.domains.length === 0 &&
        hits.entities.length === 0 &&
        hits.tags.length === 0;

    const sectionSearchEmpty =
        sectionSearchActive &&
        !allSections.some((s) => matches(s.title));

    return (
        <aside
            ref={asideRef}
            className={
                'sidebar' +
                (sidebarCompact ? ' sidebar--compact' : '') +
                (resizing ? ' sidebar--resizing' : '') +
                (focusMode ? ' sidebar--focus' : '')
            }
            style={{ width: sidebarWidth }}
        >
            {/* ── Header ── */}
            <div className="sidebar__header">
                <div className="sidebar__logo">
                    <MIcon name="hub" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="sidebar__title">Domains</div>
                    <div className="sidebar__subtitle">Analyzer</div>
                </div>
                <button
                    className={
                        'sidebar__icon-btn' + (searchOpen ? ' active' : '')
                    }
                    onClick={() => setSearchOpen(!searchOpen)}
                    title={searchOpen ? 'Скрыть поиск' : 'Поиск по модели (/)'}
                >
                    <MIcon name={searchOpen ? 'close' : 'search'} size="sm" />
                </button>
                <button
                    className={
                        'sidebar__icon-btn' + (focusMode ? ' active' : '')
                    }
                    onClick={() =>
                        useGraphStore.getState().setSidebarFocusMode(!focusMode)
                    }
                    title={
                        focusMode
                            ? 'Выключить фокус-режим'
                            : 'Фокус-режим: только проблемы и избранное'
                    }
                >
                    <MIcon name="center_focus_strong" size="sm" />
                </button>
                <Popover
                    width={260}
                    align="right"
                    trigger={(open) => (
                        <button
                            className={
                                'sidebar__icon-btn' + (open ? ' active' : '')
                            }
                            title="Настройки секций"
                        >
                            <MIcon name="more_horiz" size="sm" />
                        </button>
                    )}
                >
                    {(close) => (
                        <SidebarMenu
                            sections={allSections}
                            onCollapseAll={collapseAll}
                            onExpandAll={expandAll}
                            onExportStats={props.onExportStats}
                            onClose={close}
                        />
                    )}
                </Popover>
                <button
                    className="sidebar__icon-btn"
                    onClick={() =>
                        useGraphStore.getState().setSidebarCollapsed(true)
                    }
                    title="Свернуть панель"
                >
                    <MIcon name="chevron_left" size="sm" />
                </button>
            </div>

            {/* ── Поиск ── */}
            {searchOpen && (
                <div className="sidebar__search">
                    <MIcon name="search" size="sm" />
                    <input
                        ref={searchInputRef}
                        type="text"
                        placeholder={
                            searchMode === 'model'
                                ? 'Домены, сущности, теги…'
                                : 'Поиск по секциям…'
                        }
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        spellCheck={false}
                    />
                    {searchQuery && (
                        <button
                            className="sidebar__search-clear"
                            onClick={() => setSearchQuery('')}
                            title="Очистить"
                        >
                            ✕
                        </button>
                    )}
                    <button
                        className="sidebar__search-mode"
                        onClick={() =>
                            setSearchMode((m) =>
                                m === 'model' ? 'sections' : 'model',
                            )
                        }
                        title={
                            searchMode === 'model'
                                ? 'Переключить на поиск по секциям'
                                : 'Переключить на поиск по модели'
                        }
                    >
                        <MIcon
                            name={searchMode === 'model' ? 'hub' : 'view_list'}
                            size="sm"
                        />
                    </button>
                </div>
            )}

            {/* ── KPI (скрыты при поиске и в фокус-режиме) ── */}
            {!modelSearchActive && !sectionSearchActive && !focusMode && (
                <StickyKpiHeader
                    counts={stats.counts}
                    entitiesCount={totalEntities}
                    problemDomainsCount={problemDomains.length}
                    cyclesCount={props.cyclesCount}
                    schemaBrokenRefsCount={schemaBrokenRefs}
                    onShowProblems={() => showSection('problems')}
                    onShowFavorites={() => showSection('favorites')}
                />
            )}

            {/* ── Body ── */}
            <div className="sidebar__body">
                {focusMode && (
                    <div className="sidebar__focus-hint">
                        <MIcon name="center_focus_strong" size="sm" />
                        <span>Фокус: проблемы и избранное</span>
                        <button
                            onClick={() =>
                                useGraphStore.getState().setSidebarFocusMode(false)
                            }
                        >
                            Выключить
                        </button>
                    </div>
                )}

                {/* ── Результаты умного поиска ── */}
                {modelSearchActive && hits && (
                    <div className="sidebar-results">
                        {hits.domains.length > 0 && (
                            <div className="sidebar-results__group">
                                <div className="sidebar-results__title">
                                    <MIcon name="folder" size="sm" /> Домены
                                </div>
                                {hits.domains.map((d) => (
                                    <button
                                        key={d.nodeId}
                                        className="sidebar-results__item"
                                        onClick={() => goto(d.domainId)}
                                        title={d.name || d.domainId}
                                    >
                                        <span className="sidebar-results__label">
                                            {d.domainId}
                                        </span>
                                        {d.name && (
                                            <span className="sidebar-results__sub">
                                                {d.name}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                        {hits.entities.length > 0 && (
                            <div className="sidebar-results__group">
                                <div className="sidebar-results__title">
                                    <MIcon name="data_object" size="sm" /> Сущности
                                </div>
                                {hits.entities.map((e) => (
                                    <button
                                        key={e.fqid}
                                        className="sidebar-results__item"
                                        onClick={() => openEntity(e.fqid)}
                                        title={e.fqid}
                                    >
                                        <span className="sidebar-results__label">
                                            {e.entityId}
                                        </span>
                                        <span className="sidebar-results__sub">
                                            {e.domainId}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                        {hits.tags.length > 0 && (
                            <div className="sidebar-results__group">
                                <div className="sidebar-results__title">
                                    <MIcon name="label" size="sm" /> Теги
                                </div>
                                <div className="tag-cloud">
                                    {hits.tags.map((t) => (
                                        <button
                                            key={t.tag}
                                            className="tag"
                                            onClick={() => applyTag(t.tag)}
                                            title="Применить фильтр по тегу"
                                        >
                                            {t.tag}
                                            <span className="tag__count">{t.count}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {nothingFound && (
                            <div className="sidebar__empty-search">
                                <MIcon name="search_off" size="lg" />
                                <div>Ничего не найдено</div>
                                <button
                                    className="btn btn--small"
                                    onClick={() => setSearchQuery('')}
                                >
                                    Сбросить поиск
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* ── Секции в заданном порядке ── */}
                {!modelSearchActive &&
                    sectionOrder.map((id) => (
                        <React.Fragment key={id}>{renderSection(id)}</React.Fragment>
                    ))}

                {/* ── Пусто, если поиск по секциям ничего не нашёл ── */}
                {sectionSearchEmpty && (
                    <div className="sidebar__empty-search">
                        <MIcon name="search_off" size="lg" />
                        <div>Ничего не найдено</div>
                        <button
                            className="btn btn--small"
                            onClick={() => setSearchQuery('')}
                        >
                            Сбросить поиск
                        </button>
                    </div>
                )}

                {/* ── Badge «N секций скрыто» ── */}
                {hidden.size > 0 && !q && !focusMode && (
                    <div className="sidebar__hidden-hint">
                        <MIcon name="visibility_off" size="sm" />
                        <span>
                            {hidden.size}{' '}
                            {hidden.size === 1 ? 'секция скрыта' : 'секции скрыто'}
                        </span>
                        <button
                            className="sidebar__hidden-hint__show"
                            onClick={() => {
                                const st = useGraphStore.getState();
                                for (const id of Array.from(
                                    st.hiddenSidebarSections,
                                )) {
                                    st.toggleHiddenSidebarSection(id);
                                }
                            }}
                        >
                            Показать все
                        </button>
                    </div>
                )}

                {/* ── Быстрая кнопка «свернуть всё» ── */}
                {collapsedSections.size === 0 && !q && !focusMode && (
                    <button
                        className="sidebar__collapse-all-float"
                        onClick={collapseAll}
                        title="Свернуть все секции"
                    >
                        <MIcon name="unfold_less" size="sm" />
                    </button>
                )}
            </div>

            {/* ── Resizer ── */}
            <div
                className={
                    'sidebar__resizer' +
                    (resizing ? ' sidebar__resizer--active' : '')
                }
                onMouseDown={startResize}
                title="Потянуть, чтобы изменить ширину"
            />
        </aside>
    );
}

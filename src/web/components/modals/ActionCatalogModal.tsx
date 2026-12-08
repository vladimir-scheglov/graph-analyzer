import React, { useDeferredValue, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import {
    buildActionUsageIndex,
    searchActions,
    hasActiveActionFilters,
    EMPTY_ACTION_FILTERS,
    type ActionFilterState,
} from "../../lib/model/action-catalog";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, MoreButton, useOpenYaml, copyToClipboard,
} from "./analysis-ui";

export function ActionCatalogModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.actionCatalogOpen);
    const setOpen = useGraphStore((s) => s.setActionCatalogOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<ActionFilterState>(EMPTY_ACTION_FILTERS);
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [limit, setLimit] = useState(300);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const { collapsed, toggle } = useCollapsedGroups();

    const usageIndex = useMemo(() => (index ? buildActionUsageIndex(index) : new Map()), [index]);
    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? searchActions(index, effFilters, usageIndex, limit) : null),
        [index, effFilters, usageIndex, limit],
    );

    const toggleType = (v: string) => setFilters((p) => {
        const next = new Set(p.types);
        const n = v.toLowerCase();
        if (next.has(n)) next.delete(n); else next.add(n);
        return { ...p, types: next };
    });
    const setFlag = (key: "onlyUnused" | "onlyAutomation" | "onlyScenario" | "onlyBulk") =>
        setFilters((p) => ({ ...p, [key]: !p[key] }));
    const toggleExp = (key: string) => setExpanded((p) => {
        const next = new Set(p);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    return (
        <AnalysisShell
            open={open} onClose={close} icon="bolt" title="Каталог действий"
            badge={result?.total}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && result && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="id, имя, тип действия…" />
                        <div className="entity-catalog-filter-body">
                            {hasActiveActionFilters(filters) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setFilters(EMPTY_ACTION_FILTERS); setQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={filters.domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={filters.domainQuery} onChange={(v) => setFilters((p) => ({ ...p, domainQuery: v }))} />
                            </FilterGroup>
                            <FilterGroup id="types" icon="category" title="Тип действия" activeCount={filters.types.size} collapsed={collapsed.has("types")} onToggle={toggle}>
                                <Chips items={result.facets.types} onToggle={toggleType} />
                            </FilterGroup>
                            <FilterGroup id="flags" icon="tune" title="Свойства" activeCount={(filters.onlyUnused ? 1 : 0) + (filters.onlyAutomation ? 1 : 0) + (filters.onlyScenario ? 1 : 0) + (filters.onlyBulk ? 1 : 0)} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                <Flag checked={filters.onlyUnused} onChange={() => setFlag("onlyUnused")} label="Не используется" count={result.facets.flags.unused} />
                                <Flag checked={filters.onlyAutomation} onChange={() => setFlag("onlyAutomation")} label="Automation" count={result.facets.flags.automation} />
                                <Flag checked={filters.onlyScenario} onChange={() => setFlag("onlyScenario")} label="Scenario" count={result.facets.flags.scenario} />
                                <Flag checked={filters.onlyBulk} onChange={() => setFlag("onlyBulk")} label="Bulk-операции" count={result.facets.flags.bulk} />
                            </FilterGroup>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="attribute-hits">
                            {result.hits.length === 0 && <EmptyState text="Действий не найдено." />}
                            {result.hits.map((h) => {
                                const a = h.record;
                                const isExp = expanded.has(h.key);
                                const target = a.view || a.modal || a.panel || a.entity || "";
                                return (
                                    <div key={h.key} className="lf-card">
                                        <div className="lf-card__row">
                                            <button className="lf-card__id" onClick={() => openYaml(`${a.domainId}/${a.id}`, a.domainId)}>{a.id}</button>
                                            {a.name && <span className="lf-card__name">{a.name}</span>}
                                            <span className="lf-card__type">{a.type}</span>
                                            {a.operation && <span className="lf-card__badge">{a.operation}</span>}
                                            {h.usageCount === 0 && <span className="lf-card__badge lf-card__badge--warn">не используется</span>}
                                            <span className="lf-card__domain">{a.domainId}</span>
                                        </div>
                                        <div className="lf-card__row lf-card__sides">
                                            <span className="lf-card__badge">использований: {h.usageCount}</span>
                                            {a.automationId && <span className="lf-card__badge">automation: {a.automationId}</span>}
                                            {a.scenario && <span className="lf-card__badge">scenario: {a.scenario}</span>}
                                            {(a.bulkSettings?.length || 0) > 0 && <span className="lf-card__badge">bulk: {a.bulkSettings!.length}</span>}
                                            {target && <span className="lf-card__match" title={target}>→ {target}</span>}
                                            <div className="lf-card__actions">
                                                <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${a.domainId}/${a.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${a.domainId}/${a.id}`, a.domainId)}><MIcon name="code" size="sm" /></button>
                                                {h.usages.length > 0 && <button className="btn btn--icon btn--small" title="Где используется" onClick={() => toggleExp(h.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button>}
                                            </div>
                                        </div>
                                        {isExp && h.usages.length > 0 && (
                                            <div className="lf-card__details">
                                                <div className="lf-card__detail-block">
                                                    <div className="lf-card__detail-title">Где используется ({h.usageCount})</div>
                                                    {h.usages.map((u, i) => (
                                                        <button key={i} className="lf-card__usage" title={`${u.ownerFqid} — открыть в YAML`} onClick={() => openYaml(u.ownerFqid, u.domainId)}>
                                                            <span className="lf-card__usage-group">{u.group}</span>
                                                            <span className="lf-card__usage-title">{u.title}</span>
                                                            <span className="lf-card__usage-hint">{u.hint}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <MoreButton shown={result.hits.length} total={result.total} onMore={() => setLimit((l) => l + 300)} />
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
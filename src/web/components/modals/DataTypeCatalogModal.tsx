import React, { useDeferredValue, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import {
    buildDataTypeUsage,
    buildSequenceUsage,
    searchDataTypes,
    searchSequences,
    hasActiveDataTypeFilters,
    EMPTY_DATATYPE_FILTERS,
    type DataTypeFilterState,
} from "../../lib/model/datatype-catalog";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, MoreButton, useOpenYaml, copyToClipboard, AttrUsageRef,
} from "./analysis-ui";

export function DataTypeCatalogModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.dataTypeCatalogOpen);
    const setOpen = useGraphStore((s) => s.setDataTypeCatalogOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const [tab, setTab] = useState<"types" | "sequences">("types");
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<DataTypeFilterState>(EMPTY_DATATYPE_FILTERS);
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [limit, setLimit] = useState(300);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const { collapsed, toggle } = useCollapsedGroups();

    const usage = useMemo(() => (index ? buildDataTypeUsage(index) : new Map()), [index]);
    const seqUsage = useMemo(() => (index ? buildSequenceUsage(index) : new Map()), [index]);
    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? searchDataTypes(index, effFilters, usage, limit) : null),
        [index, effFilters, usage, limit],
    );
    const seqResult = useMemo(
        () => (index ? searchSequences(index, deferredQuery, deferredDomain, filters.onlyUnused, seqUsage, limit) : null),
        [index, deferredQuery, deferredDomain, filters.onlyUnused, seqUsage, limit],
    );

    const toggleKind = (v: string) => setFilters((p) => {
        const next = new Set(p.kinds);
        const n = v.toLowerCase();
        if (next.has(n)) next.delete(n); else next.add(n);
        return { ...p, kinds: next };
    });
    const toggleExp = (key: string) => setExpanded((p) => {
        const next = new Set(p);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    const badge = tab === "types" ? result?.total : seqResult?.total;

    return (
        <AnalysisShell
            open={open} onClose={close} icon="data_object" title="Каталог типов данных"
            badge={badge}
            tabs={[
                { id: "types", label: "Типы данных", icon: "data_object" },
                { id: "sequences", label: "Последовательности", icon: "linear_scale" },
            ]}
            activeTab={tab} onTab={(t) => { setTab(t as any); setLimit(300); }}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder={tab === "types" ? "id, имя типа…" : "id последовательности…"} />
                        <div className="entity-catalog-filter-body">
                            {hasActiveDataTypeFilters(filters) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setFilters(EMPTY_DATATYPE_FILTERS); setQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={filters.domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={filters.domainQuery} onChange={(v) => setFilters((p) => ({ ...p, domainQuery: v }))} />
                            </FilterGroup>
                            {tab === "types" && result && (
                                <FilterGroup id="kinds" icon="category" title="Вид типа" activeCount={filters.kinds.size} collapsed={collapsed.has("kinds")} onToggle={toggle}>
                                    <Chips items={result.facets.kinds} onToggle={toggleKind} />
                                </FilterGroup>
                            )}
                            <FilterGroup id="flags" icon="tune" title="Свойства" activeCount={(filters.onlyUnused ? 1 : 0) + (filters.onlyDuplicates ? 1 : 0)} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                <Flag checked={filters.onlyUnused} onChange={() => setFilters((p) => ({ ...p, onlyUnused: !p.onlyUnused }))} label="Не используется" count={tab === "types" ? result?.facets.flags.unused : undefined} />
                                {tab === "types" && (
                                    <Flag checked={filters.onlyDuplicates} onChange={() => setFilters((p) => ({ ...p, onlyDuplicates: !p.onlyDuplicates }))} label="Дубли в других доменах" count={result?.facets.flags.duplicates} />
                                )}
                            </FilterGroup>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="attribute-hits">
                            {tab === "types" && result && (
                                <>
                                    {result.hits.length === 0 && <EmptyState text="Ничего не найдено." />}
                                    {result.hits.map((h) => {
                                        const t = h.record;
                                        const isExp = expanded.has(h.key);
                                        const members = t.kind === "Enum" ? t.values : t.kind === "Workflow" ? t.statuses : t.columns;
                                        return (
                                            <div key={h.key} className="lf-card">
                                                <div className="lf-card__row">
                                                    <button className="lf-card__id" onClick={() => openYaml(`${t.domainId}/${t.id}`, t.domainId)}>{t.id}</button>
                                                    {t.name && <span className="lf-card__name">{t.name}</span>}
                                                    <span className="lf-card__type">{t.kind}</span>
                                                    {h.usageCount === 0 && <span className="lf-card__badge lf-card__badge--warn">не используется</span>}
                                                    {h.duplicateDomains.length > 0 && <span className="lf-card__badge" title={h.duplicateDomains.join(", ")}>дубль в {h.duplicateDomains.length} доменах</span>}
                                                    <span className="lf-card__domain">{t.domainId}</span>
                                                </div>
                                                <div className="lf-card__row lf-card__sides">
                                                    <span className="lf-card__badge">использований: {h.usageCount}</span>
                                                    {members && <span className="lf-card__badge">{t.kind === "Enum" ? "значений" : t.kind === "Workflow" ? "статусов" : "колонок"}: {members.length}</span>}
                                                    <div className="lf-card__actions">
                                                        <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${t.domainId}/${t.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                        <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${t.domainId}/${t.id}`, t.domainId)}><MIcon name="code" size="sm" /></button>
                                                        <button className="btn btn--icon btn--small" title="Подробнее" onClick={() => toggleExp(h.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button>
                                                    </div>
                                                </div>
                                                {isExp && (
                                                    <div className="lf-card__details">
                                                        {members && members.length > 0 && (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">{t.kind === "Enum" ? "Значения" : t.kind === "Workflow" ? "Статусы" : "Колонки"}</div>
                                                                <div className="lf-card__detail-line">{members.join(", ")}</div>
                                                            </div>
                                                        )}
                                                        {t.kind === "Workflow" && t.transitions && (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">Переходы ({t.transitions.length})</div>
                                                                <div className="lf-card__detail-line">{t.transitions.map((tr) => `${tr.from} → ${tr.to}`).join("; ")}</div>
                                                            </div>
                                                        )}
                                                        {h.usedBy.length > 0 && (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">Используют ({h.usageCount})</div>
                                                                {h.usedBy.map((k) => (
                                                                    <AttrUsageRef key={k} attrKey={k} index={index} onOpen={openYaml} />
                                                                ))}
                                                            </div>
                                                        )}
                                                        {h.duplicateDomains.length > 0 && (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">Дубли в доменах</div>
                                                                <div className="lf-card__detail-line">{h.duplicateDomains.join(", ")}</div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                    <MoreButton shown={result.hits.length} total={result.total} onMore={() => setLimit((l) => l + 300)} />
                                </>
                            )}

                            {tab === "sequences" && seqResult && (
                                <>
                                    {seqResult.hits.length === 0 && <EmptyState text="Ничего не найдено." />}
                                    {seqResult.hits.map((h) => {
                                        const s = h.record;
                                        const isExp = expanded.has(h.key);
                                        return (
                                            <div key={h.key} className="lf-card">
                                                <div className="lf-card__row">
                                                    <button className="lf-card__id" onClick={() => openYaml(`${s.domainId}/${s.id}`, s.domainId)}>{s.id}</button>
                                                    <span className="lf-card__type">startFrom: {s.startFrom}</span>
                                                    {h.usageCount === 0 && <span className="lf-card__badge lf-card__badge--warn">не используется</span>}
                                                    <span className="lf-card__domain">{s.domainId}</span>
                                                </div>
                                                <div className="lf-card__row lf-card__sides">
                                                    <span className="lf-card__badge">использований: {h.usageCount}</span>
                                                    <div className="lf-card__actions">
                                                        <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${s.domainId}/${s.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                        <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${s.domainId}/${s.id}`, s.domainId)}><MIcon name="code" size="sm" /></button>
                                                        {h.usedBy.length > 0 && <button className="btn btn--icon btn--small" title="Подробнее" onClick={() => toggleExp(h.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button>}
                                                    </div>
                                                </div>
                                                {isExp && h.usedBy.length > 0 && (
                                                    <div className="lf-card__details">
                                                        <div className="lf-card__detail-block">
                                                            <div className="lf-card__detail-title">Используют</div>
                                                            {h.usedBy.map((k) => (
                                                                <AttrUsageRef key={k} attrKey={k} index={index} onOpen={openYaml} />
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                    <MoreButton shown={seqResult.hits.length} total={seqResult.total} onMore={() => setLimit((l) => l + 300)} />
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import { openFileInEditor, captureModalReturn } from "../../lib/open-file";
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
    ExportMenu,
} from "./analysis-ui";

const PREFS_KEY = "dg-action-catalog-prefs";

export function ActionCatalogModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.actionCatalogOpen);
    const setOpen = useGraphStore((s) => s.setActionCatalogOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            domainQuery: "",
            types: [] as string[],
            onlyUnused: false,
            onlyAutomation: false,
            onlyScenario: false,
            onlyBulk: false,
            sortBy: "usage" as "usage" | "id" | "name" | "type",
        }),
        [],
    );
    const [sortBy, setSortBy] = useState<"usage" | "id" | "name" | "type">(prefs.sortBy);
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<ActionFilterState>({
        ...EMPTY_ACTION_FILTERS,
        domainQuery: prefs.domainQuery,
        types: new Set(prefs.types),
        onlyUnused: prefs.onlyUnused,
        onlyAutomation: prefs.onlyAutomation,
        onlyScenario: prefs.onlyScenario,
        onlyBulk: prefs.onlyBulk,
    });
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [limit, setLimit] = useState(300);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, {
            domainQuery: filters.domainQuery,
            types: Array.from(filters.types),
            onlyUnused: filters.onlyUnused,
            onlyAutomation: filters.onlyAutomation,
            onlyScenario: filters.onlyScenario,
            onlyBulk: filters.onlyBulk,
            sortBy,
        });
    }, [filters, sortBy]);

    const usageIndex = useMemo(() => (index ? buildActionUsageIndex(index) : new Map()), [index]);
    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? searchActions(index, effFilters, usageIndex, limit, sortBy) : null),
        [index, effFilters, usageIndex, limit, sortBy],
    );

    // M7: переход в конструктор к действию (отложенный — редактор может быть закрыт).
    const openInConstructor = (domainId: string, actionId: string) => {
        const st = useGraphStore.getState();
        const node = st.nodes.find(
            (n) => (n.data.domainId || "").toLowerCase() === domainId.toLowerCase(),
        );
        if (!node?.data.filePath) {
            st.showSnackbar("Файл схемы не найден");
            return;
        }
        captureModalReturn();
        close();
        st.setYamlViewerPendingConstructor({ tab: "actions", key: `action:${actionId}` });
        openFileInEditor(node.data.filePath, `${domainId}/${actionId}`, domainId);
    };

    // M3: экспорт полного результата, не видимого limit.
    const exportRows = useMemo(() => {
        if (!index) return [];
        const full = searchActions(index, effFilters, usageIndex, Number.MAX_SAFE_INTEGER, sortBy);
        return full.hits.map((h) => ({
            id: h.record.id,
            name: h.record.name || "",
            type: h.record.type,
            operation: h.record.operation || "",
            domainId: h.record.domainId,
            usageCount: h.usageCount,
            target: h.record.view || h.record.modal || h.record.panel || h.record.entity || "",
            scenario: h.record.scenario || "",
        }));
    }, [index, effFilters, usageIndex, sortBy]);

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
                        <div className="analysis-toolbar-row">
                            <label className="attribute-finder-select">
                                <span>Сортировка:</span>
                                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)}>
                                    <option value="usage">По использованиям</option>
                                    <option value="id">По id</option>
                                    <option value="name">По имени</option>
                                    <option value="type">По типу</option>
                                </select>
                            </label>
                            <ExportMenu
                                rows={exportRows}
                                columns={[
                                    { key: "id", label: "ID" },
                                    { key: "name", label: "Имя" },
                                    { key: "type", label: "Тип" },
                                    { key: "operation", label: "Операция" },
                                    { key: "domainId", label: "Домен" },
                                    { key: "usageCount", label: "Использований" },
                                    { key: "target", label: "Цель" },
                                    { key: "scenario", label: "Сценарий" },
                                ]}
                                filename="action-catalog"
                                title="Каталог действий"
                            />
                        </div>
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
                                                <button className="btn btn--icon btn--small" title="Открыть в конструкторе" onClick={() => openInConstructor(a.domainId, a.id)}><MIcon name="construction" size="sm" /></button>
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
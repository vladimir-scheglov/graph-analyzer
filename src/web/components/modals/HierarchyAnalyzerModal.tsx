import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import {
    buildHierarchyAnalysis,
    EMPTY_HIERARCHY_FILTERS,
    type HierarchyFilterState,
    type HierarchyNode,
} from "../../lib/model/hierarchy-analysis";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, useOpenYaml, copyToClipboard,
    ExportMenu,
} from "./analysis-ui";

const KIND_LABEL: Record<string, string> = { tree: "Дерево", transitive: "Транзитивная связь" };
const KIND_ICON: Record<string, string> = { tree: "account_tree", transitive: "hub" };
const PREFS_KEY = "dg-hierarchy-analyzer-prefs";

export function HierarchyAnalyzerModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.hierarchyAnalyzerOpen);
    const setOpen = useGraphStore((s) => s.setHierarchyAnalyzerOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            domainQuery: "",
            kinds: [] as string[],
            onlyBroken: false,
            onlyDeep: false,
        }),
        [],
    );
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<HierarchyFilterState>({
        ...EMPTY_HIERARCHY_FILTERS,
        domainQuery: prefs.domainQuery,
        kinds: new Set(prefs.kinds),
        onlyBroken: prefs.onlyBroken,
        onlyDeep: prefs.onlyDeep,
    });
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, {
            domainQuery: filters.domainQuery,
            kinds: Array.from(filters.kinds),
            onlyBroken: filters.onlyBroken,
            onlyDeep: filters.onlyDeep,
        });
    }, [filters]);

    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? buildHierarchyAnalysis(index, effFilters) : null),
        [index, effFilters],
    );

    const kindChips = useMemo(() => {
        if (!result) return [];
        return [
            { value: "tree", count: result.stats.trees, active: filters.kinds.has("tree") },
            { value: "transitive", count: result.stats.transitive, active: filters.kinds.has("transitive") },
        ];
    }, [result, filters.kinds]);

    const exportRows = useMemo(
        () =>
            (result?.items || []).map((it) => ({
                id: it.id,
                kind: KIND_LABEL[it.kind] || it.kind,
                type: it.type || "",
                domainId: it.domainId,
                rootEntity: it.rootEntity || "",
                depth: it.depth,
                nodes: it.nodes,
                maxDepth: it.maxDepth ?? "",
                brokenJoins: it.brokenJoins,
                entities: it.entities.length,
                linkages: it.linkages.length,
            })),
        [result],
    );

    const toggleKind = (v: string) => setFilters((p) => {
        const next = new Set(p.kinds);
        if (next.has(v)) next.delete(v); else next.add(v);
        return { ...p, kinds: next };
    });
    const toggleExp = (key: string) => setExpanded((p) => {
        const next = new Set(p);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    return (
        <AnalysisShell
            open={open} onClose={close} icon="account_tree" title="Анализатор иерархий"
            badge={result ? `${result.total} иерархий` : undefined}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && result && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="id, корневая сущность…" />
                        <div className="entity-catalog-filter-body">
                            {(filters.kinds.size > 0 || filters.onlyBroken || filters.onlyDeep || query || filters.domainQuery) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setFilters(EMPTY_HIERARCHY_FILTERS); setQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={filters.domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={filters.domainQuery} onChange={(v) => setFilters((p) => ({ ...p, domainQuery: v }))} />
                            </FilterGroup>
                            <FilterGroup id="kinds" icon="category" title="Вид" activeCount={filters.kinds.size} collapsed={collapsed.has("kinds")} onToggle={toggle}>
                                <Chips items={kindChips} onToggle={toggleKind} />
                            </FilterGroup>
                            <FilterGroup id="flags" icon="report" title="Свойства" activeCount={(filters.onlyBroken ? 1 : 0) + (filters.onlyDeep ? 1 : 0)} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                <Flag checked={filters.onlyBroken} onChange={() => setFilters((p) => ({ ...p, onlyBroken: !p.onlyBroken }))} label="Битые joins" count={result.stats.broken} />
                                <Flag checked={filters.onlyDeep} onChange={() => setFilters((p) => ({ ...p, onlyDeep: !p.onlyDeep }))} label="Глубокие (≥ 3)" />
                            </FilterGroup>
                            <FilterGroup id="stats" icon="analytics" title="Сводка" collapsed={collapsed.has("stats")} onToggle={toggle}>
                                <div className="cleanup-issue"><span className="cleanup-issue__label">Деревья / транзитивные</span><span className="attribute-finder-flag-count">{result.stats.trees} / {result.stats.transitive}</span></div>
                                <div className="cleanup-issue"><span className="cleanup-issue__label">Макс. глубина</span><span className="attribute-finder-flag-count">{result.stats.maxDepth}</span></div>
                                <div className="cleanup-issue"><span className="cleanup-issue__label">Охвачено сущностей</span><span className="attribute-finder-flag-count">{result.stats.coveredEntities}</span></div>
                            </FilterGroup>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="analysis-toolbar-row">
                            <ExportMenu
                                rows={exportRows}
                                columns={[
                                    { key: "id", label: "ID" },
                                    { key: "kind", label: "Вид" },
                                    { key: "type", label: "Тип" },
                                    { key: "domainId", label: "Домен" },
                                    { key: "rootEntity", label: "Корень" },
                                    { key: "depth", label: "Глубина" },
                                    { key: "nodes", label: "Узлов" },
                                    { key: "maxDepth", label: "maxDepth" },
                                    { key: "brokenJoins", label: "Битые joins" },
                                    { key: "entities", label: "Сущностей" },
                                    { key: "linkages", label: "Связей" },
                                ]}
                                filename="hierarchy-analysis"
                                title="Анализатор иерархий"
                            />
                        </div>
                        <div className="attribute-hits">
                            {result.items.length === 0 && <EmptyState text="Иерархий не найдено." />}
                            {result.items.map((it) => {
                                const isExp = expanded.has(it.key);
                                const overDepth = it.maxDepth !== undefined && it.depth > it.maxDepth;
                                return (
                                    <div key={it.key} className="lf-card">
                                        <div className="lf-card__row">
                                            <button className="lf-card__id" onClick={() => openYaml(`${it.domainId}/${it.id}`, it.domainId)}>{it.id}</button>
                                            <span className="lf-card__type"><MIcon name={KIND_ICON[it.kind]} size="sm" /> {KIND_LABEL[it.kind]}</span>
                                            {it.type && <span className="lf-card__badge">{it.type}</span>}
                                            <span className="lf-card__badge">глубина: {it.depth}</span>
                                            <span className="lf-card__badge">узлов: {it.nodes}</span>
                                            {it.maxDepth !== undefined && <span className={"lf-card__badge" + (overDepth ? " lf-card__badge--warn" : "")} title="Заявленная maxDepth">maxDepth: {it.maxDepth}{overDepth ? " (превышена)" : ""}</span>}
                                            {it.brokenJoins.length > 0 && <span className="lf-card__badge lf-card__badge--warn">битых joins: {it.brokenJoins.length}</span>}
                                            <span className="lf-card__domain">{it.domainId}</span>
                                        </div>
                                        <div className="lf-card__row lf-card__sides">
                                            <span className="lf-card__match">корень: {it.rootEntity || "—"}</span>
                                            <span className="lf-card__badge">сущностей: {it.entities.length}</span>
                                            <span className="lf-card__badge">связей: {it.linkages.length}</span>
                                            <div className="lf-card__actions">
                                                <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${it.domainId}/${it.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${it.domainId}/${it.id}`, it.domainId)}><MIcon name="code" size="sm" /></button>
                                                <button className="btn btn--icon btn--small" title="Подробнее" onClick={() => toggleExp(it.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button>
                                            </div>
                                        </div>
                                        {isExp && (
                                            <div className="lf-card__details">
                                                {it.brokenJoins.length > 0 && (
                                                    <div className="mixin-conflict">
                                                        <MIcon name="warning" size="sm" />
                                                        <div className="mixin-conflict__body">
                                                            <div><b>Битые joins:</b> {it.brokenJoins.join(", ")}</div>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="lf-card__detail-title">Структура иерархии</div>
                                                <div className="hier-tree">
                                                    <HierarchyTree node={it.root} domainId={it.domainId} isRoot onOpen={openYaml} />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}

function HierarchyTree({
    node, domainId, isRoot, onOpen,
}: {
    node: HierarchyNode;
    domainId: string;
    isRoot?: boolean;
    onOpen: (fqid: string, domainId?: string) => void;
}) {
    const linkFqid = node.linkage
        ? (node.linkage.includes("/") ? node.linkage : `${domainId}/${node.linkage}`)
        : null;
    return (
        <div className="hier-node">
            <div className="hier-node__row">
                {!isRoot && node.linkageLabel && (
                    <button
                        className={"hier-edge" + (node.broken ? " hier-edge--broken" : "")}
                        title={node.broken ? `Связь не найдена: ${node.linkage}` : `Связь ${node.linkage} — открыть в YAML`}
                        onClick={() => linkFqid && onOpen(linkFqid, linkFqid.split("/")[0])}
                    >
                        {node.broken && <MIcon name="warning" size="sm" />}
                        <span className="hier-edge__label">{node.linkageLabel}</span>
                        {node.side && <span className="hier-edge__side">side {node.side}</span>}
                    </button>
                )}
                <button
                    className={"hier-entity" + (isRoot ? " hier-entity--root" : "")}
                    title={node.entity || "сущность не определена"}
                    onClick={() => node.entity && onOpen(node.entity, node.entity.split("/")[0])}
                >
                    <MIcon name="table_chart" size="sm" />
                    <span>{node.entityName || "—"}</span>
                    {isRoot && <span className="hier-entity__tag">корень</span>}
                </button>
            </div>
            {node.children.length > 0 && (
                <div className="hier-children">
                    {node.children.map((c, i) => (
                        <HierarchyTree key={i} node={c} domainId={domainId} onOpen={onOpen} />
                    ))}
                </div>
            )}
        </div>
    );
}
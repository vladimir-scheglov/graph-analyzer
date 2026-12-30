import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import {
    buildRqlMap,
    EMPTY_RQL_FILTERS,
    type RqlMapFilters,
    type RqlExpression,
} from "../../lib/model/rql-map";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, MoreButton, useOpenYaml, copyToClipboard,
    ExportMenu,
} from "./analysis-ui";

const KIND_LABEL: Record<string, string> = { dataRule: "Правило данных", uiRule: "UI-правило" };
const PREFS_KEY = "dg-rql-map-prefs";

export function RqlMapModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.rqlMapOpen);
    const setOpen = useGraphStore((s) => s.setRqlMapOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            domainQuery: "",
            kinds: [] as string[],
            minComplexity: 0,
            sortBy: "complexity" as "complexity" | "domain" | "kind",
            groupBy: "none" as "none" | "domain" | "entity",
        }),
        [],
    );
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<RqlMapFilters>({
        ...EMPTY_RQL_FILTERS,
        domainQuery: prefs.domainQuery,
        kinds: new Set(prefs.kinds),
        minComplexity: prefs.minComplexity,
        sortBy: prefs.sortBy,
    });
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [limit, setLimit] = useState(400);
    const [groupBy, setGroupBy] = useState<"none" | "domain" | "entity">(prefs.groupBy);
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, {
            domainQuery: filters.domainQuery,
            kinds: Array.from(filters.kinds),
            minComplexity: filters.minComplexity,
            sortBy: filters.sortBy,
            groupBy,
        });
    }, [filters, groupBy]);

    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? buildRqlMap(index, effFilters, limit) : null),
        [index, effFilters, limit],
    );

    const kindChips = useMemo(() => {
        if (!result) return [];
        return Object.entries(result.stats.byKind)
            .map(([value, count]) => ({ value, count, active: filters.kinds.has(value) }))
            .sort((a, b) => b.count - a.count);
    }, [result, filters.kinds]);

    const toggleKind = (v: string) => setFilters((p) => {
        const next = new Set(p.kinds);
        if (next.has(v)) next.delete(v); else next.add(v);
        return { ...p, kinds: next };
    });

    const groups = useMemo(() => {
        if (!result) return [] as Array<{ key: string; label: string; items: RqlExpression[] }>;
        if (groupBy === "none") return [{ key: "__all", label: "", items: result.expressions }];
        const m = new Map<string, RqlExpression[]>();
        for (const e of result.expressions) {
            const key = groupBy === "domain" ? e.domainId : `${e.domainId}/${e.entity || "—"}`;
            const list = m.get(key);
            if (list) list.push(e);
            else m.set(key, [e]);
        }
        return [...m.entries()]
            .map(([key, items]) => ({ key, label: key, items }))
            .sort((a, b) => b.items.length - a.items.length || a.key.localeCompare(b.key));
    }, [result, groupBy]);

    // M3: полный результат (без limit) для экспорта.
    const fullResult = useMemo(
        () => (index ? buildRqlMap(index, effFilters, Number.MAX_SAFE_INTEGER) : null),
        [index, effFilters],
    );

    const exportRows = useMemo(
        () =>
            (fullResult?.expressions || []).map((e) => ({
                ownerFqid: e.ownerFqid,
                ownerId: e.ownerId,
                kind: KIND_LABEL[e.kind] || e.kind,
                field: e.field,
                entity: e.entity || "",
                domainId: e.domainId,
                complexity: e.complexity,
                functions: e.functions,
                aliases: e.aliases,
                source: e.source,
            })),
        [fullResult],
    );

    // M15: открыть выражение в RQL-песочнице (поверх карты).
    const openInSandbox = (e: RqlExpression) => {
        const st = useGraphStore.getState();
        st.setRqlSandboxPrefill({
            source: e.source,
            domainId: e.domainId,
            entityFqid: e.entity ? `${e.domainId}/${e.entity}` : null,
            context: "condition",
        });
        st.setRqlSandboxOpen(true);
    };

    const exportMd = () => {
        if (!fullResult) return;
        const lines = ["# Карта RQL", "", `Выражений: ${fullResult.total}`, ""];
        for (const e of fullResult.expressions) {
            lines.push(`## ${e.ownerFqid} · ${e.field} (сложность ${e.complexity})`);
            lines.push("```");
            lines.push(e.source);
            lines.push("```");
            lines.push("");
        }
        copyToClipboard(lines.join("\n"), "Markdown-отчёт скопирован");
    };

    return (
        <AnalysisShell
            open={open} onClose={close} icon="code" title="Карта RQL"
            badge={result ? `${result.total} выражений` : undefined}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && result && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="текст RQL, правило, сущность…" />
                        <div className="entity-catalog-filter-body">
                            {(filters.kinds.size > 0 || filters.minComplexity > 0 || query || filters.domainQuery) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setFilters(EMPTY_RQL_FILTERS); setQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={filters.domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={filters.domainQuery} onChange={(v) => setFilters((p) => ({ ...p, domainQuery: v }))} />
                            </FilterGroup>
                            <FilterGroup id="kinds" icon="rule" title="Источник" activeCount={filters.kinds.size} collapsed={collapsed.has("kinds")} onToggle={toggle}>
                                <Chips items={kindChips} onToggle={toggleKind} />
                            </FilterGroup>
                            <FilterGroup id="complexity" icon="speed" title="Сложность" activeCount={filters.minComplexity > 0 ? 1 : 0} collapsed={collapsed.has("complexity")} onToggle={toggle}>
                                <label className="attribute-finder-select">
                                    <span>Минимум:</span>
                                    <select value={filters.minComplexity} onChange={(e) => setFilters((p) => ({ ...p, minComplexity: Number(e.target.value) }))}>
                                        {[0, 1, 2, 3, 5, 8, 12].map((n) => <option key={n} value={n}>{n === 0 ? "любая" : `≥ ${n}`}</option>)}
                                    </select>
                                </label>
                                <div className="cleanup-issue"><span className="cleanup-issue__label">Максимальная</span><span className="attribute-finder-flag-count">{result.stats.maxComplexity}</span></div>
                            </FilterGroup>
                            <FilterGroup id="hotspots" icon="local_fire_department" title="Горячие точки" collapsed={collapsed.has("hotspots")} onToggle={toggle}>
                                <div className="lf-card__detail-title">Функции</div>
                                <div className="entity-catalog-chips">
                                    {result.stats.topFunctions.map((f) => (
                                        <button key={f.name} type="button" className="entity-catalog-chip" title={`Фильтр: выражения с ${f.name}()`} onClick={() => setQuery(f.name)}>
                                            <span className="entity-catalog-chip__label">{f.name}</span><span className="entity-catalog-chip__count">{f.count}</span>
                                        </button>
                                    ))}
                                </div>
                                <div className="lf-card__detail-title" style={{ marginTop: 6 }}>Алиасы</div>
                                <div className="entity-catalog-chips">
                                    {result.stats.topAliases.map((a) => (
                                        <button key={a.name} type="button" className="entity-catalog-chip" title={`Фильтр: выражения с ${a.name}`} onClick={() => setQuery(a.name)}>
                                            <span className="entity-catalog-chip__label">{a.name}</span><span className="entity-catalog-chip__count">{a.count}</span>
                                        </button>
                                    ))}
                                </div>
                            </FilterGroup>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="attribute-finder-toolbar">
                            <label className="attribute-finder-select">
                                <span>Сортировка:</span>
                                <select value={filters.sortBy} onChange={(e) => setFilters((p) => ({ ...p, sortBy: e.target.value as any }))}>
                                    <option value="complexity">По сложности</option>
                                    <option value="domain">По домену</option>
                                    <option value="kind">По источнику</option>
                                </select>
                            </label>
                            <label className="attribute-finder-select">
                                <span>Группировка:</span>
                                <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as any)}>
                                    <option value="none">Нет</option>
                                    <option value="domain">По домену</option>
                                    <option value="entity">По сущности</option>
                                </select>
                            </label>
                            <div className="attribute-finder-actions">
                                <button className="btn btn--small" onClick={exportMd} disabled={result.expressions.length === 0} title="Копировать все выражения в Markdown (с кодом)">
                                    <MIcon name="description" size="sm" /> Markdown
                                </button>
                                <ExportMenu
                                    rows={exportRows}
                                    columns={[
                                        { key: "ownerFqid", label: "Правило" },
                                        { key: "kind", label: "Источник" },
                                        { key: "field", label: "Поле" },
                                        { key: "entity", label: "Сущность" },
                                        { key: "domainId", label: "Домен" },
                                        { key: "complexity", label: "Сложность" },
                                        { key: "functions", label: "Функции" },
                                        { key: "aliases", label: "Алиасы" },
                                        { key: "source", label: "RQL" },
                                    ]}
                                    filename="rql-map"
                                    title="Карта RQL"
                                />
                            </div>
                        </div>
                        <div className="attribute-hits">
                            {result.expressions.length === 0 && <EmptyState text="RQL-выражений не найдено." />}
                            {groups.map((g) => (
                                <div key={g.key} className={groupBy === "none" ? undefined : "analysis-group"}>
                                    {groupBy !== "none" && (
                                        <div className="analysis-group__head">
                                            <span className="analysis-group__title" style={{ cursor: "default" }}>{g.label}</span>
                                            <span className="help-modal__badge">{g.items.length}</span>
                                        </div>
                                    )}
                                    {g.items.map((e) => (
                                        <div key={e.key} className="lf-card rql-expr">
                                            <div className="lf-card__row">
                                                <button className="lf-card__id" onClick={() => openYaml(e.ownerFqid, e.domainId)} title="Открыть правило в YAML">{e.ownerId}</button>
                                                <span className="lf-card__type">{KIND_LABEL[e.kind] || e.kind}</span>
                                                <span className="lf-card__badge">{e.field}</span>
                                                <span className="lf-card__badge rql-complexity" title="Эвристическая сложность">сложность: {e.complexity}</span>
                                                {e.entity && <span className="lf-card__match">{e.entity}</span>}
                                                <span className="lf-card__domain">{e.domainId}</span>
                                                <div className="lf-card__actions">
                                                    <button className="btn btn--icon btn--small" title="Открыть в RQL-песочнице" onClick={() => openInSandbox(e)}><MIcon name="science" size="sm" /></button>
                                                </div>
                                            </div>
                                            <pre className="analysis-rql rql-expr__source">{e.source}</pre>
                                            {(e.functions.length > 0 || e.aliases.length > 0) && (
                                                <div className="rql-expr__tags">
                                                    {e.functions.map((f) => <span key={"f" + f} className="rql-tag rql-tag--fn">{f}()</span>)}
                                                    {e.aliases.map((a) => <span key={"a" + a} className="rql-tag rql-tag--alias">{a}</span>)}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ))}
                            <MoreButton shown={result.expressions.length} total={result.total} onMore={() => setLimit((l) => l + 400)} />
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
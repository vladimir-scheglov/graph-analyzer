import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import {
    buildDataRulesMap,
    EMPTY_DATARULES_FILTERS,
    type DataRulesFilterState,
    type ConditionKind,
} from "../../lib/model/datarules-map";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, useOpenYaml, copyToClipboard,
    ExportMenu, MoreButton,
} from "./analysis-ui";

const CONDITION_LABEL: Record<ConditionKind, string> = {
    always: "всегда",
    never: "никогда",
    rql: "RQL",
};
const PREFS_KEY = "dg-datarules-map-prefs";

export function DataRulesMapModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.dataRulesMapOpen);
    const setOpen = useGraphStore((s) => s.setDataRulesMapOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            domainQuery: "",
            effects: [] as string[],
            targets: [] as string[],
            condition: "" as "" | ConditionKind,
            onlyConflicts: false,
        }),
        [],
    );
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<DataRulesFilterState>({
        ...EMPTY_DATARULES_FILTERS,
        domainQuery: prefs.domainQuery,
        effects: new Set(prefs.effects),
        targets: new Set(prefs.targets),
        condition: prefs.condition,
        onlyConflicts: prefs.onlyConflicts,
    });
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    // M17: не рендерим все группы разом на больших моделях.
    const [groupLimit, setGroupLimit] = useState(40);
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, {
            domainQuery: filters.domainQuery,
            effects: Array.from(filters.effects),
            targets: Array.from(filters.targets),
            condition: filters.condition,
            onlyConflicts: filters.onlyConflicts,
        });
    }, [filters]);

    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? buildDataRulesMap(index, effFilters) : null),
        [index, effFilters],
    );

    const effectChips = useMemo(() => {
        if (!result) return [];
        return Object.entries(result.stats.byEffect)
            .map(([value, count]) => ({ value, count, active: filters.effects.has(value) }))
            .sort((a, b) => b.count - a.count);
    }, [result, filters.effects]);
    const targetChips = useMemo(() => {
        if (!result) return [];
        return Object.entries(result.stats.byTarget)
            .map(([value, count]) => ({ value, count, active: filters.targets.has(value) }))
            .sort((a, b) => b.count - a.count);
    }, [result, filters.targets]);

    const exportRows = useMemo(
        () =>
            (result?.groups || []).flatMap((g) =>
                g.rules.map((h) => ({
                    id: h.record.id,
                    name: h.record.name || "",
                    entity: g.name,
                    domainId: h.record.domainId,
                    effect: h.record.effect,
                    target: h.record.target,
                    attribute: h.record.attribute || "",
                    condition: CONDITION_LABEL[h.conditionKind],
                    complexity: h.conditionKind === "rql" ? h.complexity : "",
                    source: h.conditionKind === "rql" ? String(h.record.condition || "") : "",
                })),
            ),
        [result],
    );

    const toggleSet = (key: "effects" | "targets", v: string) => setFilters((p) => {
        const next = new Set(p[key]);
        const n = v.toLowerCase();
        if (next.has(n)) next.delete(n); else next.add(n);
        return { ...p, [key]: next };
    });
    const toggleExp = (key: string) => setExpanded((p) => {
        const next = new Set(p);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    return (
        <AnalysisShell
            open={open} onClose={close} icon="rule" title="Карта правил данных"
            badge={result ? `${result.stats.total} правил` : undefined}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && result && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="id, имя, сущность…" />
                        <div className="entity-catalog-filter-body">
                            {(filters.effects.size > 0 || filters.targets.size > 0 || filters.condition || filters.onlyConflicts || query || filters.domainQuery) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setFilters(EMPTY_DATARULES_FILTERS); setQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={filters.domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={filters.domainQuery} onChange={(v) => setFilters((p) => ({ ...p, domainQuery: v }))} />
                            </FilterGroup>
                            <FilterGroup id="effects" icon="bolt" title="Эффект" activeCount={filters.effects.size} collapsed={collapsed.has("effects")} onToggle={toggle}>
                                <Chips items={effectChips} onToggle={(v) => toggleSet("effects", v)} />
                            </FilterGroup>
                            <FilterGroup id="targets" icon="ads_click" title="Target" activeCount={filters.targets.size} collapsed={collapsed.has("targets")} onToggle={toggle}>
                                <Chips items={targetChips} onToggle={(v) => toggleSet("targets", v)} />
                            </FilterGroup>
                            <FilterGroup id="condition" icon="code" title="Условие" activeCount={filters.condition ? 1 : 0} collapsed={collapsed.has("condition")} onToggle={toggle}>
                                <div className="lf-segmented">
                                    {([["", "Все"], ["always", "Всегда"], ["never", "Никогда"], ["rql", "RQL"]] as Array<[string, string]>).map(([v, l]) => (
                                        <button key={v} type="button" className={"lf-segmented__btn" + (filters.condition === v ? " active" : "")} onClick={() => setFilters((p) => ({ ...p, condition: v as any }))}>{l}</button>
                                    ))}
                                </div>
                                <div className="cleanup-issue"><span className="cleanup-issue__label">Всегда / никогда</span><span className="attribute-finder-flag-count">{result.stats.always} / {result.stats.never}</span></div>
                            </FilterGroup>
                            <FilterGroup id="flags" icon="report" title="Конфликты" activeCount={filters.onlyConflicts ? 1 : 0} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                <Flag checked={filters.onlyConflicts} onChange={() => setFilters((p) => ({ ...p, onlyConflicts: !p.onlyConflicts }))} label="Конфликт allowed + default" count={result.stats.conflicts} />
                            </FilterGroup>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="analysis-toolbar-row">
                            <ExportMenu
                                rows={exportRows}
                                columns={[
                                    { key: "id", label: "ID" },
                                    { key: "name", label: "Имя" },
                                    { key: "entity", label: "Сущность" },
                                    { key: "domainId", label: "Домен" },
                                    { key: "effect", label: "Эффект" },
                                    { key: "target", label: "Target" },
                                    { key: "attribute", label: "Атрибут" },
                                    { key: "condition", label: "Условие" },
                                    { key: "complexity", label: "Сложность" },
                                    { key: "source", label: "RQL" },
                                ]}
                                filename="datarules-map"
                                title="Карта правил данных"
                            />
                        </div>
                        <div className="attribute-hits">
                            {result.groups.length === 0 && <EmptyState text={filters.onlyConflicts ? "Конфликтов allowed + default не найдено." : "Правил не найдено."} />}
                            {result.groups.slice(0, groupLimit).map((g) => (
                                <div key={g.key} className="analysis-group">
                                    <div className="analysis-group__head">
                                        <button className="analysis-group__title" onClick={() => openYaml(`${g.domainId}/${g.name}`, g.domainId)} title="Открыть сущность в YAML">
                                            <MIcon name="table_chart" size="sm" /> {g.name}
                                        </button>
                                        <span className="lf-card__domain">{g.domainId}</span>
                                        <span className="help-modal__badge">{g.rules.length}</span>
                                        {g.conflict && <span className="lf-card__badge lf-card__badge--warn">конфликт allowed+default</span>}
                                        <span className="analysis-group__effects">
                                            {Object.entries(g.effects).map(([e, n]) => `${e}:${n}`).join(" · ")}
                                        </span>
                                    </div>
                                    {g.rules.map((h) => {
                                        const r = h.record;
                                        const isExp = expanded.has(h.key);
                                        return (
                                            <div key={h.key} className="lf-card analysis-rule">
                                                <div className="lf-card__row">
                                                    <button className="lf-card__id" onClick={() => openYaml(`${r.domainId}/${r.id}`, r.domainId)}>{r.id}</button>
                                                    {r.name && <span className="lf-card__name">{r.name}</span>}
                                                    <span className="lf-card__type">{r.effect}</span>
                                                    <span className="lf-card__badge">{r.target}</span>
                                                    <span className={"lf-card__badge analysis-cond analysis-cond--" + h.conditionKind}>{CONDITION_LABEL[h.conditionKind]}</span>
                                                    {h.conditionKind === "rql" && <span className="lf-card__badge" title="Эвристическая сложность RQL">сложность: {h.complexity}</span>}
                                                    {r.attribute && <span className="lf-card__match">атрибут: {r.attribute}</span>}
                                                    <div className="lf-card__actions">
                                                        <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${r.domainId}/${r.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                        <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${r.domainId}/${r.id}`, r.domainId)}><MIcon name="code" size="sm" /></button>
                                                        {h.conditionKind === "rql" && (
                                                            <button
                                                                className="btn btn--icon btn--small"
                                                                title="Открыть условие в RQL-песочнице"
                                                                onClick={() => {
                                                                    const st = useGraphStore.getState();
                                                                    st.setRqlSandboxPrefill({
                                                                        source: String(r.condition),
                                                                        domainId: r.domainId,
                                                                        entityFqid: r.target === "linkage" ? null : r.entity || null,
                                                                        linkageFqid: r.target === "linkage" ? r.linkage || null : null,
                                                                        context: "condition",
                                                                    });
                                                                    st.setRqlSandboxOpen(true);
                                                                }}
                                                            >
                                                                <MIcon name="science" size="sm" />
                                                            </button>
                                                        )}
                                                        <button className="btn btn--icon btn--small" title="Подробнее" onClick={() => toggleExp(h.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button>
                                                    </div>
                                                </div>
                                                {isExp && (
                                                    <div className="lf-card__details">
                                                        {h.conditionKind === "rql" && (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">Условие</div>
                                                                <pre className="analysis-rql">{String(r.condition)}</pre>
                                                            </div>
                                                        )}
                                                        {(r.effect === "allowed" || r.effect === "default") && (r.attributes?.length || r.linkages?.length || r.nested) ? (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">Значения ({r.effect})</div>
                                                                {(r.attributes || []).map((a, i) => (
                                                                    <div key={"a" + i} className="lf-card__detail-line">
                                                                        {a.attribute}: {a.value !== undefined ? JSON.stringify(a.value) : a.expression ? `RQL ${a.expression}` : a.constraint ? `constraint ${a.constraint}` : "—"}
                                                                    </div>
                                                                ))}
                                                                {(r.linkages || []).map((l, i) => (
                                                                    <div key={"l" + i} className="lf-card__detail-line">
                                                                        связь {l.linkage}{l.side ? ` (side ${l.side})` : ""}: {l.constraint ? `constraint ${l.constraint}` : l.expression ? `RQL ${l.expression}` : "—"}
                                                                        {l.min_count != null && ` · min ${l.min_count}`}{l.max_count != null && ` · max ${l.max_count}`}
                                                                    </div>
                                                                ))}
                                                                {r.nested && (
                                                                    <div className="lf-card__detail-line">
                                                                        вложенные: {r.nested.type === "table" ? `таблица (${r.nested.attributes.length} атр.)` : `массив (${r.nested.items.length} эл.)`}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : null}
                                                        {(r.message || r.help) && (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">Сообщения</div>
                                                                {r.message && <div className="lf-card__detail-line">message: {r.message}</div>}
                                                                {r.help && <div className="lf-card__detail-line">help: {r.help}</div>}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}
                            <MoreButton
                                shown={Math.min(groupLimit, result.groups.length)}
                                total={result.groups.length}
                                onMore={() => setGroupLimit((l) => l + 40)}
                            />
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
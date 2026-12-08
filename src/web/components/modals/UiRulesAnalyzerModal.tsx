import React, { useDeferredValue, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import {
    analyzeUiRules,
    EMPTY_UIRULES_FILTERS,
    type UiRulesFilterState,
} from "../../lib/model/uirules-analysis";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, useOpenYaml, copyToClipboard,
} from "./analysis-ui";

export function UiRulesAnalyzerModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.uiRulesAnalyzerOpen);
    const setOpen = useGraphStore((s) => s.setUiRulesAnalyzerOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const [tab, setTab] = useState<"rules" | "presets">("rules");
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<UiRulesFilterState>(EMPTY_UIRULES_FILTERS);
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const { collapsed, toggle } = useCollapsedGroups();

    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? analyzeUiRules(index, effFilters) : null),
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

    const presetsFiltered = useMemo(() => {
        if (!result) return [];
        const q = deferredQuery.trim().toLowerCase();
        const dq = deferredDomain.trim().toLowerCase();
        return result.presets.filter((p) => {
            if (dq && !p.record.domainId.toLowerCase().includes(dq)) return false;
            if (q && !`${p.record.id} ${p.record.name}`.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [result, deferredQuery, deferredDomain]);

    return (
        <AnalysisShell
            open={open} onClose={close} icon="tune" title="Анализатор UI-правил"
            badge={tab === "rules" ? result?.stats.total : presetsFiltered.length}
            tabs={[
                { id: "rules", label: "Правила", icon: "tune" },
                { id: "presets", label: "Пресеты", icon: "palette" },
            ]}
            activeTab={tab} onTab={(t) => setTab(t as any)}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && result && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder={tab === "rules" ? "id, имя, view…" : "id пресета…"} />
                        <div className="entity-catalog-filter-body">
                            {(filters.effects.size > 0 || filters.targets.size > 0 || filters.onlyOverlaps || query || filters.domainQuery) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setFilters(EMPTY_UIRULES_FILTERS); setQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={filters.domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={filters.domainQuery} onChange={(v) => setFilters((p) => ({ ...p, domainQuery: v }))} />
                            </FilterGroup>
                            {tab === "rules" && (
                                <>
                                    <FilterGroup id="effects" icon="visibility" title="Эффект" activeCount={filters.effects.size} collapsed={collapsed.has("effects")} onToggle={toggle}>
                                        <Chips items={effectChips} onToggle={(v) => toggleSet("effects", v)} />
                                    </FilterGroup>
                                    <FilterGroup id="targets" icon="ads_click" title="Target" activeCount={filters.targets.size} collapsed={collapsed.has("targets")} onToggle={toggle}>
                                        <Chips items={targetChips} onToggle={(v) => toggleSet("targets", v)} />
                                    </FilterGroup>
                                    <FilterGroup id="flags" icon="report" title="Проблемы" activeCount={filters.onlyOverlaps ? 1 : 0} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                        <Flag checked={filters.onlyOverlaps} onChange={() => setFilters((p) => ({ ...p, onlyOverlaps: !p.onlyOverlaps }))} label="Пересечение целей" count={result.stats.overlaps} />
                                        <div className="cleanup-issue"><span className="cleanup-issue__label">Неиспользуемых пресетов</span><span className="attribute-finder-flag-count">{result.stats.unusedPresets}</span></div>
                                    </FilterGroup>
                                </>
                            )}
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="attribute-hits">
                            {tab === "rules" && (
                                <>
                                    {result.groups.length === 0 && <EmptyState text="UI-правил не найдено." />}
                                    {result.groups.map((g) => (
                                        <div key={g.key} className="analysis-group">
                                            <div className="analysis-group__head">
                                                <button className="analysis-group__title" onClick={() => openYaml(`${g.domainId}/${g.view}`, g.domainId)} title="Открыть view в YAML">
                                                    <MIcon name="view_quilt" size="sm" /> {g.view}
                                                </button>
                                                <span className="lf-card__domain">{g.domainId}</span>
                                                <span className="help-modal__badge">{g.rules.length}</span>
                                                {g.overlap && <span className="lf-card__badge lf-card__badge--warn">пересечение целей</span>}
                                                <span className="analysis-group__effects">{Object.entries(g.effects).map(([e, n]) => `${e}:${n}`).join(" · ")}</span>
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
                                                            <span className="lf-card__badge">целей: {h.targetsCount}</span>
                                                            {h.presetRefs.length > 0 && <span className="lf-card__badge">пресетов: {h.presetRefs.length}</span>}
                                                            <div className="lf-card__actions">
                                                                <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${r.domainId}/${r.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                                <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${r.domainId}/${r.id}`, r.domainId)}><MIcon name="code" size="sm" /></button>
                                                                <button className="btn btn--icon btn--small" title="Подробнее" onClick={() => toggleExp(h.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button>
                                                            </div>
                                                        </div>
                                                        {isExp && (
                                                            <div className="lf-card__details">
                                                                {r.condition && (
                                                                    <div className="lf-card__detail-block">
                                                                        <div className="lf-card__detail-title">Условие</div>
                                                                        <pre className="analysis-rql">{r.condition}</pre>
                                                                    </div>
                                                                )}
                                                                <div className="lf-card__detail-block">
                                                                    <div className="lf-card__detail-title">Цели</div>
                                                                    <div className="lf-card__detail-line">
                                                                        {[
                                                                            ...r.widgets.map((w) => `виджет: ${w.widget}`),
                                                                            ...r.groups.map((x) => `группа: ${x.group}`),
                                                                            ...r.columns.map((c) => `колонка: ${c.column}`),
                                                                        ].join("; ") || "—"}
                                                                    </div>
                                                                </div>
                                                                {h.presetRefs.length > 0 && (
                                                                    <div className="lf-card__detail-block">
                                                                        <div className="lf-card__detail-title">Пресеты</div>
                                                                        <div className="lf-card__detail-line">{h.presetRefs.join(", ")}</div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ))}
                                </>
                            )}

                            {tab === "presets" && (
                                <>
                                    {presetsFiltered.length === 0 && <EmptyState text="Пресетов не найдено." />}
                                    {presetsFiltered.map((p) => {
                                        const isExp = expanded.has(p.key);
                                        const props = Object.entries(p.record.props || {});
                                        return (
                                            <div key={p.key} className="lf-card">
                                                <div className="lf-card__row">
                                                    <button className="lf-card__id" onClick={() => openYaml(`${p.record.domainId}/${p.record.id}`, p.record.domainId)}>{p.record.id}</button>
                                                    {p.record.name && <span className="lf-card__name">{p.record.name}</span>}
                                                    {p.usageCount === 0 && <span className="lf-card__badge lf-card__badge--warn">не используется</span>}
                                                    <span className="lf-card__badge">использований: {p.usageCount}</span>
                                                    <span className="lf-card__domain">{p.record.domainId}</span>
                                                </div>
                                                <div className="lf-card__row lf-card__sides">
                                                    <span className="lf-card__match">свойств: {props.length}</span>
                                                    <div className="lf-card__actions">
                                                        <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${p.record.domainId}/${p.record.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                        <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${p.record.domainId}/${p.record.id}`, p.record.domainId)}><MIcon name="code" size="sm" /></button>
                                                        {props.length > 0 && <button className="btn btn--icon btn--small" title="Свойства" onClick={() => toggleExp(p.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button>}
                                                    </div>
                                                </div>
                                                {isExp && props.length > 0 && (
                                                    <div className="lf-card__details">
                                                        <div className="lf-card__detail-block">
                                                            <div className="lf-card__detail-title">Свойства пресета</div>
                                                            {props.map(([k, v]) => (
                                                                <div key={k} className="lf-card__attr">
                                                                    <span className="lf-card__attr-id">{k}</span>
                                                                    <span className="lf-card__attr-name">{String(v)}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        {p.usedBy.length > 0 && (
                                                            <div className="lf-card__detail-block">
                                                                <div className="lf-card__detail-title">Используют правила</div>
                                                                <div className="lf-card__detail-line">{p.usedBy.join(", ")}</div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
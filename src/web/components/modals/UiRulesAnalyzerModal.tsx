import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import {
    analyzeUiRules,
    EMPTY_UIRULES_FILTERS,
    type UiRulesFilterState,
} from "../../lib/model/uirules-analysis";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, useOpenYaml, copyToClipboard,
    ExportMenu, AttrUsageRef, MoreButton,
} from "./analysis-ui";

const PREFS_KEY = "dg-uirules-analyzer-prefs";

export function UiRulesAnalyzerModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.uiRulesAnalyzerOpen);
    const setOpen = useGraphStore((s) => s.setUiRulesAnalyzerOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            tab: "rules" as "rules" | "presets",
            domainQuery: "",
            effects: [] as string[],
            targets: [] as string[],
            onlyOverlaps: false,
        }),
        [],
    );
    const [tab, setTab] = useState<"rules" | "presets">(prefs.tab);
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<UiRulesFilterState>({
        ...EMPTY_UIRULES_FILTERS,
        domainQuery: prefs.domainQuery,
        effects: new Set(prefs.effects),
        targets: new Set(prefs.targets),
        onlyOverlaps: prefs.onlyOverlaps,
    });
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    // M17: лимиты групп/пресетов на больших моделях.
    const [groupLimit, setGroupLimit] = useState(40);
    const [presetLimit, setPresetLimit] = useState(60);
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, {
            tab,
            domainQuery: filters.domainQuery,
            effects: Array.from(filters.effects),
            targets: Array.from(filters.targets),
            onlyOverlaps: filters.onlyOverlaps,
        });
    }, [tab, filters]);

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

    const exportRows = useMemo(() => {
        if (tab === "rules") {
            return (result?.groups || []).flatMap((g) =>
                g.rules.map((h) => ({
                    id: h.record.id,
                    name: h.record.name || "",
                    view: g.view,
                    domainId: h.record.domainId,
                    effect: h.record.effect,
                    target: h.record.target,
                    targetsCount: h.targetsCount,
                    presets: h.presetRefs,
                    condition: h.record.condition || "",
                })),
            );
        }
        return presetsFiltered.map((p) => ({
            id: p.record.id,
            name: p.record.name || "",
            domainId: p.record.domainId,
            usageCount: p.usageCount,
            propsCount: Object.keys(p.record.props || {}).length,
            usedBy: p.usedBy,
        }));
    }, [tab, result, presetsFiltered]);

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
                        <div className="analysis-toolbar-row">
                            <ExportMenu
                                rows={exportRows}
                                columns={tab === "rules" ? [
                                    { key: "id", label: "ID" },
                                    { key: "name", label: "Имя" },
                                    { key: "view", label: "View" },
                                    { key: "domainId", label: "Домен" },
                                    { key: "effect", label: "Эффект" },
                                    { key: "target", label: "Target" },
                                    { key: "targetsCount", label: "Целей" },
                                    { key: "presets", label: "Пресеты" },
                                    { key: "condition", label: "Условие" },
                                ] : [
                                    { key: "id", label: "ID" },
                                    { key: "name", label: "Имя" },
                                    { key: "domainId", label: "Домен" },
                                    { key: "usageCount", label: "Использований" },
                                    { key: "propsCount", label: "Свойств" },
                                    { key: "usedBy", label: "Используют правила" },
                                ]}
                                filename={tab === "rules" ? "uirules-analysis" : "ui-presets"}
                                title={tab === "rules" ? "Анализатор UI-правил" : "Пресеты UI"}
                            />
                        </div>
                        <div className="attribute-hits">
                            {tab === "rules" && (
                                <>
                                    {result.groups.length === 0 && <EmptyState text="UI-правил не найдено." />}
                                    {result.groups.slice(0, groupLimit).map((g) => (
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
                                                            {r.operations && r.operations.length > 0 && <span className="lf-card__badge" title={`Операции: ${r.operations.join(", ")}`}>операции: {r.operations.length}</span>}
                                                            {r.message && <span className="lf-card__badge" title={r.message}>message</span>}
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
                                                                {(r.operations?.length || r.contextViews?.length || r.contextData || r.message || r.help) ? (
                                                                    <div className="lf-card__detail-block">
                                                                        <div className="lf-card__detail-title">Контекст и сообщения</div>
                                                                        {r.operations && r.operations.length > 0 && (
                                                                            <div className="lf-card__detail-line">операции: {r.operations.join(", ")}</div>
                                                                        )}
                                                                        {r.contextViews && r.contextViews.length > 0 && (
                                                                            <div className="lf-card__detail-line">contextViews: {r.contextViews.join(", ")}</div>
                                                                        )}
                                                                        {r.contextData && (
                                                                            <div className="lf-card__detail-line">
                                                                                contextData: {r.contextData.type}
                                                                                {r.contextData.entity ? ` · ${r.contextData.entity}` : ""}
                                                                                {r.contextData.linkage ? ` · ${r.contextData.linkage}` : ""}
                                                                            </div>
                                                                        )}
                                                                        {r.message && <div className="lf-card__detail-line">message: {r.message}</div>}
                                                                        {r.help && <div className="lf-card__detail-line">help: {r.help}</div>}
                                                                    </div>
                                                                ) : null}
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
                                </>
                            )}

                            {tab === "presets" && (
                                <>
                                    {presetsFiltered.length === 0 && <EmptyState text="Пресетов не найдено." />}
                                    {presetsFiltered.slice(0, presetLimit).map((p) => {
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
                                                                {p.usedBy.map((fqid) => (
                                                                    <div key={fqid} className="lf-card__detail-line">
                                                                        <AttrUsageRef attrKey={fqid} index={index} onOpen={openYaml} />
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                    <MoreButton
                                        shown={Math.min(presetLimit, presetsFiltered.length)}
                                        total={presetsFiltered.length}
                                        onMore={() => setPresetLimit((l) => l + 60)}
                                    />
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
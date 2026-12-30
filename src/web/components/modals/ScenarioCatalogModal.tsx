import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import type { ScenarioRecord } from "../../../shared/model-types";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Flag,
    SearchInput, DomainInput, EmptyState, MoreButton, useOpenYaml, copyToClipboard,
    ExportMenu,
} from "./analysis-ui";

const PREFS_KEY = "dg-scenario-catalog-prefs";

/**
 * M24: каталог сценариев (playbooks/scripts) — сценарий → действия во всех
 * доменах, workerTag, кросс-доменность. Данные: index.scenarios.
 */
export function ScenarioCatalogModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.scenarioCatalogOpen);
    const setOpen = useGraphStore((s) => s.setScenarioCatalogOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            domainQuery: "",
            onlyCrossDomain: false,
            onlyWithWorker: false,
            sortBy: "usage" as "usage" | "id",
        }),
        [],
    );
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [domainQuery, setDomainQuery] = useState(prefs.domainQuery);
    const deferredDomain = useDeferredValue(domainQuery);
    const [onlyCrossDomain, setOnlyCrossDomain] = useState(prefs.onlyCrossDomain);
    const [onlyWithWorker, setOnlyWithWorker] = useState(prefs.onlyWithWorker);
    const [sortBy, setSortBy] = useState<"usage" | "id">(prefs.sortBy);
    const [limit, setLimit] = useState(200);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, { domainQuery, onlyCrossDomain, onlyWithWorker, sortBy });
    }, [domainQuery, onlyCrossDomain, onlyWithWorker, sortBy]);

    const scenarios: ScenarioRecord[] = index?.scenarios || [];

    const filtered = useMemo(() => {
        const q = deferredQuery.trim().toLowerCase();
        const d = deferredDomain.trim().toLowerCase();
        let list = scenarios.filter((s) => {
            if (d && !s.domains.some((x) => x.toLowerCase().includes(d))) return false;
            if (onlyCrossDomain && s.domains.length < 2) return false;
            if (onlyWithWorker && !s.actions.some((a) => a.workerTag)) return false;
            if (
                q &&
                !s.id.toLowerCase().includes(q) &&
                !s.actions.some(
                    (a) =>
                        a.actionId.toLowerCase().includes(q) ||
                        (a.actionName || "").toLowerCase().includes(q),
                )
            )
                return false;
            return true;
        });
        list = [...list].sort((a, b) =>
            sortBy === "id"
                ? a.id.localeCompare(b.id)
                : b.actions.length - a.actions.length || a.id.localeCompare(b.id),
        );
        return list;
    }, [scenarios, deferredQuery, deferredDomain, onlyCrossDomain, onlyWithWorker, sortBy]);

    const stats = useMemo(() => {
        const cross = scenarios.filter((s) => s.domains.length > 1).length;
        const workers = new Set<string>();
        for (const s of scenarios)
            for (const a of s.actions) if (a.workerTag) workers.add(a.workerTag);
        return { total: scenarios.length, cross, workers: workers.size };
    }, [scenarios]);

    const exportRows = useMemo(
        () =>
            filtered.map((s) => ({
                id: s.id,
                domains: s.domains,
                actionsCount: s.actions.length,
                crossDomain: s.domains.length > 1 ? "да" : "",
                workers: Array.from(new Set(s.actions.map((a) => a.workerTag).filter(Boolean))),
                actions: s.actions.map((a) => `${a.domainId}/${a.actionId}`),
            })),
        [filtered],
    );

    const toggleExp = (id: string) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const openActionCatalog = () => {
        const st = useGraphStore.getState();
        close();
        st.setActionCatalogOpen(true);
    };

    return (
        <AnalysisShell
            open={open}
            onClose={close}
            icon="play_circle"
            title="Каталог сценариев"
            badge={filtered.length}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="Сценарий или действие…" />
                        <div className="entity-catalog-filter-body">
                            <FilterGroup id="domain" icon="folder" title="Домен" activeCount={domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={domainQuery} onChange={setDomainQuery} />
                            </FilterGroup>
                            <FilterGroup id="flags" icon="tune" title="Свойства" activeCount={(onlyCrossDomain ? 1 : 0) + (onlyWithWorker ? 1 : 0)} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                <Flag checked={onlyCrossDomain} onChange={() => setOnlyCrossDomain(!onlyCrossDomain)} label="Кросс-доменные" count={stats.cross} />
                                <Flag checked={onlyWithWorker} onChange={() => setOnlyWithWorker(!onlyWithWorker)} label="С workerTag" />
                            </FilterGroup>
                            <div className="analysis-stats-mini">
                                <span>Всего: {stats.total}</span>
                                <span>Кросс-доменных: {stats.cross}</span>
                                <span>Worker-тегов: {stats.workers}</span>
                            </div>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="analysis-toolbar-row">
                            <label className="attribute-finder-select">
                                <span>Сортировка:</span>
                                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)}>
                                    <option value="usage">По числу действий</option>
                                    <option value="id">По id</option>
                                </select>
                            </label>
                            <button className="btn btn--small" onClick={openActionCatalog} title="Открыть каталог действий">
                                <MIcon name="bolt" size="sm" /> Действия
                            </button>
                            <ExportMenu
                                rows={exportRows}
                                columns={[
                                    { key: "id", label: "Сценарий" },
                                    { key: "domains", label: "Домены" },
                                    { key: "actionsCount", label: "Действий" },
                                    { key: "crossDomain", label: "Кросс-домен" },
                                    { key: "workers", label: "Worker-теги" },
                                    { key: "actions", label: "Действия (FQID)" },
                                ]}
                                filename="scenario-catalog"
                                title="Каталог сценариев"
                            />
                        </div>
                        <div className="attribute-hits">
                            {filtered.length === 0 && (
                                <EmptyState text={scenarios.length === 0 ? "Сценариев в модели нет." : "Ничего не найдено по фильтрам."} />
                            )}
                            {filtered.slice(0, limit).map((s) => {
                                const isExp = expanded.has(s.id);
                                const workers = Array.from(
                                    new Set(s.actions.map((a) => a.workerTag).filter(Boolean)),
                                ) as string[];
                                return (
                                    <div key={s.id} className="lf-card">
                                        <div className="lf-card__row">
                                            <button className="lf-card__id" onClick={() => toggleExp(s.id)} title="Раскрыть действия">
                                                {s.id}
                                            </button>
                                            <span className="lf-card__badge">действий: {s.actions.length}</span>
                                            <span className="lf-card__badge">доменов: {s.domains.length}</span>
                                            {s.domains.length > 1 && (
                                                <span className="lf-card__badge lf-card__badge--warn" title={s.domains.join(", ")}>кросс-домен</span>
                                            )}
                                            {workers.map((w) => (
                                                <span key={w} className="lf-card__badge" title="workerTag">
                                                    <MIcon name="memory" size="sm" /> {w}
                                                </span>
                                            ))}
                                            <div className="lf-card__actions">
                                                <button className="btn btn--icon btn--small" title="Копировать id" onClick={() => copyToClipboard(s.id)}>
                                                    <MIcon name="content_copy" size="sm" />
                                                </button>
                                                <button className="btn btn--icon btn--small" title="Раскрыть действия" onClick={() => toggleExp(s.id)}>
                                                    <MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" />
                                                </button>
                                            </div>
                                        </div>
                                        {isExp && (
                                            <div className="lf-card__details">
                                                <div className="lf-card__detail-block">
                                                    <div className="lf-card__detail-title">Домены</div>
                                                    <div className="lf-card__detail-line">{s.domains.join(", ")}</div>
                                                </div>
                                                <div className="lf-card__detail-block">
                                                    <div className="lf-card__detail-title">Действия, запускающие сценарий</div>
                                                    {s.actions.map((a, i) => (
                                                        <div key={`${a.domainId}/${a.actionId}-${i}`} className="lf-card__detail-line">
                                                            <button
                                                                className="analysis-usage-ref"
                                                                title={`Открыть ${a.domainId}/${a.actionId} в YAML`}
                                                                onClick={() => openYaml(`${a.domainId}/${a.actionId}`, a.domainId)}
                                                            >
                                                                <span className="analysis-usage-ref__name">
                                                                    {a.actionName || a.actionId}
                                                                </span>
                                                                <span className="analysis-usage-ref__domain">
                                                                    {a.domainId}
                                                                    {a.workerTag ? ` · worker: ${a.workerTag}` : ""}
                                                                </span>
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <MoreButton shown={Math.min(limit, filtered.length)} total={filtered.length} onMore={() => setLimit((l) => l + 200)} />
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}

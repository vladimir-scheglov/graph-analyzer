import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import {
    buildMixinMap,
    EMPTY_MIXIN_FILTERS,
    type MixinFilterState,
} from "../../lib/model/mixin-map";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, useOpenYaml, copyToClipboard,
    ExportMenu, MoreButton,
} from "./analysis-ui";

const PREFS_KEY = "dg-mixin-map-prefs";

export function MixinMapModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.mixinMapOpen);
    const setOpen = useGraphStore((s) => s.setMixinMapOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            domainQuery: "",
            types: [] as string[],
            onlyCrossDomain: false,
            onlyConflicts: false,
            onlyBroken: false,
            sortMode: "target" as "target" | "conflicts" | "mixins",
        }),
        [],
    );
    const [sortMode, setSortMode] = useState<"target" | "conflicts" | "mixins">(prefs.sortMode);
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<MixinFilterState>({
        ...EMPTY_MIXIN_FILTERS,
        domainQuery: prefs.domainQuery,
        types: new Set(prefs.types),
        onlyCrossDomain: prefs.onlyCrossDomain,
        onlyConflicts: prefs.onlyConflicts,
        onlyBroken: prefs.onlyBroken,
    });
    const deferredDomain = useDeferredValue(filters.domainQuery);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    // M17: лимит групп на больших моделях.
    const [groupLimit, setGroupLimit] = useState(40);
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, {
            domainQuery: filters.domainQuery,
            types: Array.from(filters.types),
            onlyCrossDomain: filters.onlyCrossDomain,
            onlyConflicts: filters.onlyConflicts,
            onlyBroken: filters.onlyBroken,
            sortMode,
        });
    }, [filters, sortMode]);

    const effFilters = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomain }),
        [filters, deferredQuery, deferredDomain],
    );
    const result = useMemo(
        () => (index ? buildMixinMap(index, effFilters) : null),
        [index, effFilters],
    );

    // M14: сортировка групп — по конфликтам / числу примесей / цели.
    const sortedGroups = useMemo(() => {
        const gs = result?.groups || [];
        if (sortMode === "conflicts") {
            const cc = (g: (typeof gs)[number]) => g.mixins.filter((m) => m.conflict).length;
            return [...gs].sort((a, b) => cc(b) - cc(a) || b.mixins.length - a.mixins.length);
        }
        if (sortMode === "mixins")
            return [...gs].sort((a, b) => b.mixins.length - a.mixins.length);
        return gs;
    }, [result, sortMode]);

    const typeChips = useMemo(() => {
        if (!result) return [];
        return Object.entries(result.stats.byType)
            .map(([value, count]) => ({ value, count, active: filters.types.has(value) }))
            .sort((a, b) => b.count - a.count);
    }, [result, filters.types]);

    const exportRows = useMemo(
        () =>
            (result?.groups || []).flatMap((g) =>
                g.mixins.map((h) => ({
                    id: h.record.id,
                    type: h.record.type,
                    changeAction: h.record.changeAction,
                    sourceDomain: h.record.domainId,
                    targetEntity: g.targetName,
                    targetDomain: g.domainId,
                    crossDomain: h.crossDomain ? "да" : "",
                    conflict: h.conflict ? (h.conflictInfo?.tabs.join("; ") || "да") : "",
                    broken: h.broken,
                    weight: h.record.weight ?? "",
                    useForChild: h.record.useForChild ? "да" : "",
                    showInHistory: h.record.showMixinInHistory ? "да" : "",
                    description: h.record.description || "",
                    addsTabs: h.adds.tabs.length,
                    addsMenu: h.adds.menu.length,
                    addsActionPanel: h.adds.actionPanel.length,
                    addsComponents: h.adds.components,
                })),
            ),
        [result],
    );

    const toggleType = (v: string) => setFilters((p) => {
        const next = new Set(p.types);
        if (next.has(v)) next.delete(v); else next.add(v);
        return { ...p, types: next };
    });
    const setFlag = (key: "onlyCrossDomain" | "onlyConflicts" | "onlyBroken") =>
        setFilters((p) => ({ ...p, [key]: !p[key] }));
    const toggleExp = (key: string) => setExpanded((p) => {
        const next = new Set(p);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    return (
        <AnalysisShell
            open={open} onClose={close} icon="extension" title="Карта примесей"
            badge={result ? `${result.total} примесей` : undefined}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && result && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="id примеси, сущность…" />
                        <div className="entity-catalog-filter-body">
                            {(filters.types.size > 0 || filters.onlyCrossDomain || filters.onlyConflicts || filters.onlyBroken || query || filters.domainQuery) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setFilters(EMPTY_MIXIN_FILTERS); setQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={filters.domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={filters.domainQuery} onChange={(v) => setFilters((p) => ({ ...p, domainQuery: v }))} />
                            </FilterGroup>
                            <FilterGroup id="types" icon="category" title="Тип примеси" activeCount={filters.types.size} collapsed={collapsed.has("types")} onToggle={toggle}>
                                <Chips items={typeChips} onToggle={toggleType} />
                            </FilterGroup>
                            <FilterGroup id="flags" icon="report" title="Свойства" activeCount={(filters.onlyCrossDomain ? 1 : 0) + (filters.onlyConflicts ? 1 : 0) + (filters.onlyBroken ? 1 : 0)} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                <Flag checked={filters.onlyCrossDomain} onChange={() => setFlag("onlyCrossDomain")} label="Кросс-доменные" count={result.stats.crossDomain} />
                                <Flag checked={filters.onlyConflicts} onChange={() => setFlag("onlyConflicts")} label="Конфликты вкладок" count={result.stats.conflicts} />
                                <Flag checked={filters.onlyBroken} onChange={() => setFlag("onlyBroken")} label="Битые ссылки" count={result.stats.broken} />
                            </FilterGroup>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="analysis-toolbar-row">
                            <label className="attribute-finder-select">
                                <span>Сортировка:</span>
                                <select value={sortMode} onChange={(e) => setSortMode(e.target.value as any)}>
                                    <option value="target">По целевой сущности</option>
                                    <option value="conflicts">По конфликтам</option>
                                    <option value="mixins">По числу примесей</option>
                                </select>
                            </label>
                            <ExportMenu
                                rows={exportRows}
                                columns={[
                                    { key: "id", label: "ID" },
                                    { key: "type", label: "Тип" },
                                    { key: "changeAction", label: "Действие" },
                                    { key: "sourceDomain", label: "Домен-источник" },
                                    { key: "targetEntity", label: "Целевая сущность" },
                                    { key: "targetDomain", label: "Домен цели" },
                                    { key: "crossDomain", label: "Кросс-домен" },
                                    { key: "conflict", label: "Конфликт вкладок" },
                                    { key: "broken", label: "Битые ссылки" },
                                    { key: "weight", label: "Вес" },
                                    { key: "useForChild", label: "Для наследников" },
                                    { key: "showInHistory", label: "В истории" },
                                    { key: "description", label: "Описание" },
                                    { key: "addsTabs", label: "Вкладок" },
                                    { key: "addsMenu", label: "Меню" },
                                    { key: "addsActionPanel", label: "ActionPanel" },
                                    { key: "addsComponents", label: "Компонентов" },
                                ]}
                                filename="mixin-map"
                                title="Карта примесей"
                            />
                        </div>
                        <div className="attribute-hits">
                            {result.groups.length === 0 && <EmptyState text="Примесей не найдено." />}
                            {sortedGroups.slice(0, groupLimit).map((g) => (
                                <div key={g.targetFqid} className="analysis-group">
                                    <div className="analysis-group__head">
                                        <button className="analysis-group__title" onClick={() => openYaml(g.targetFqid, g.domainId)} title="Открыть сущность в YAML">
                                            <MIcon name="table_chart" size="sm" /> {g.targetName}
                                        </button>
                                        <span className="lf-card__domain">{g.domainId}</span>
                                        <span className="help-modal__badge">{g.mixins.length}</span>
                                    </div>
                                    {g.mixins.map((h) => {
                                        const m = h.record;
                                        const isExp = expanded.has(h.key);
                                        const hasAdds = h.adds.tabs.length || h.adds.menu.length || h.adds.actionPanel.length || h.adds.components;
                                        return (
                                            <div key={h.key} className="lf-card analysis-rule">
                                                <div className="lf-card__row">
                                                    <button className="lf-card__id" onClick={() => openYaml(`${m.domainId}/${m.id}`, m.domainId)}>{m.id}</button>
                                                    <span className="lf-card__type">{m.type}</span>
                                                    <span className="lf-card__badge">{m.changeAction}</span>
                                                    {m.weight != null && <span className="lf-card__badge" title="Вес примеси (порядок применения)">вес: {m.weight}</span>}
                                                    {m.useForChild && <span className="lf-card__badge" title="Применяется к дочерним сущностям">для наследников</span>}
                                                    {m.showMixinInHistory && <span className="lf-card__badge" title="Показывать примесь в истории">в истории</span>}
                                                    {h.crossDomain && <span className="lf-card__badge mixin-cross" title={`Источник: ${m.domainId}`}>кросс-домен</span>}
                                                    {h.conflict && (
                                                        <span
                                                            className="lf-card__badge lf-card__badge--warn"
                                                            title={h.conflictInfo ? `Вкладки: ${h.conflictInfo.tabs.join(", ") || "—"}\nКонфликт с: ${h.conflictInfo.with.join(", ") || "—"}` : "Конфликт вкладок"}
                                                        >
                                                            конфликт вкладок{h.conflictInfo?.tabs.length ? `: ${h.conflictInfo.tabs.join(", ")}` : ""}
                                                        </span>
                                                    )}
                                                    {h.broken.length > 0 && <span className="lf-card__badge lf-card__badge--warn" title={h.broken.join("; ")}>битая ссылка</span>}
                                                    <span className="lf-card__match" title={`Источник: ${m.domainId}`}>← {m.domainId}</span>
                                                    <div className="lf-card__actions">
                                                        <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(`${m.domainId}/${m.id}`)}><MIcon name="content_copy" size="sm" /></button>
                                                        <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(`${m.domainId}/${m.id}`, m.domainId)}><MIcon name="code" size="sm" /></button>
                                                        {hasAdds ? <button className="btn btn--icon btn--small" title="Что добавляет" onClick={() => toggleExp(h.key)}><MIcon name={isExp ? "expand_less" : "expand_more"} size="sm" /></button> : null}
                                                    </div>
                                                </div>
                                                <div className="lf-card__row lf-card__sides">
                                                    {h.adds.tabs.length > 0 && <span className="lf-card__badge">вкладки: {h.adds.tabs.length}</span>}
                                                    {h.adds.menu.length > 0 && <span className="lf-card__badge">меню: {h.adds.menu.length}</span>}
                                                    {h.adds.actionPanel.length > 0 && <span className="lf-card__badge">actionPanel: {h.adds.actionPanel.length}</span>}
                                                    {h.adds.components > 0 && <span className="lf-card__badge">компоненты: {h.adds.components}</span>}
                                                    {!hasAdds && <span className="lf-card__match">ничего не добавляет</span>}
                                                </div>
                                                {h.conflictInfo && (
                                                    <div className="mixin-conflict">
                                                        <MIcon name="warning" size="sm" />
                                                        <div className="mixin-conflict__body">
                                                            <div><b>Конфликтующие вкладки:</b> {h.conflictInfo.tabs.join(", ") || "—"}</div>
                                                            <div><b>Конфликт с:</b> {h.conflictInfo.with.join(", ") || "—"}</div>
                                                        </div>
                                                    </div>
                                                )}
                                                {isExp && (
                                                    <div className="lf-card__details">
                                                        {m.description && <div className="lf-card__detail-block"><div className="lf-card__detail-title">Описание</div><div className="lf-card__detail-line">{m.description}</div></div>}
                                                        {h.adds.tabs.length > 0 && <div className="lf-card__detail-block"><div className="lf-card__detail-title">Вкладки</div><div className="lf-card__detail-line">{h.adds.tabs.join(", ")}</div></div>}
                                                        {h.adds.menu.length > 0 && <div className="lf-card__detail-block"><div className="lf-card__detail-title">Меню (действия)</div><div className="lf-card__detail-line">{h.adds.menu.join(", ")}</div></div>}
                                                        {h.adds.actionPanel.length > 0 && <div className="lf-card__detail-block"><div className="lf-card__detail-title">Панель действий</div><div className="lf-card__detail-line">{h.adds.actionPanel.join(", ")}</div></div>}
                                                        {m.type === "linkage" && m.linkageFqid && <div className="lf-card__detail-block"><div className="lf-card__detail-title">Связь</div><div className="lf-card__detail-line">{m.linkageFqid}</div></div>}
                                                        {h.broken.length > 0 && <div className="lf-card__detail-block"><div className="lf-card__detail-title">Проблемы</div><div className="lf-card__detail-line">{h.broken.join("; ")}</div></div>}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}
                            <MoreButton
                                shown={Math.min(groupLimit, sortedGroups.length)}
                                total={sortedGroups.length}
                                onMore={() => setGroupLimit((l) => l + 40)}
                            />
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
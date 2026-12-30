import React, {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import {
    searchLinkages,
    hasActiveLinkageFilters,
    EMPTY_LINKAGE_FILTERS,
    type LinkageFilterState,
    type LinkageHit,
    type LinkageSortBy,
    type LinkageSideMode,
} from "../../lib/model/linkage-search";
import {
    findEntityChains,
    reachableEntities,
    type ChainOptions,
    type ChainStep,
} from "../../lib/model/linkage-chains";
import {
    buildLinkageUsageIndex,
    getLinkageUsages,
    type LinkageUsage,
} from "../../lib/model/linkage-usages";
import {
    chainToRql,
    chainToTransitiveYaml,
    chainToTreeYaml,
} from "../../lib/model/linkage-snippets";
import type {
    EntityLinkage,
    EntityRecord,
    ModelIndex,
} from "../../../shared/model-types";
import { openFileInEditor } from "../../lib/open-file";

// ============ Вспомогательные компоненты ============

// M5: каркасные примитивы вместо локальных копий.
import { FilterGroup as Group, Flag as FlagToggle } from "./analysis-ui";

/** Поиск сущности по всей модели: id / name / домен, с ранжированием. */
function rankEntity(e: EntityRecord, ql: string): number {
    if (!ql) return 0;
    const id = e.entityId.toLowerCase();
    const name = (e.name || "").toLowerCase();
    const dom = e.domainId.toLowerCase();
    if (id === ql) return 1000;
    if (id.startsWith(ql)) return 800;
    if (name === ql) return 700;
    if (name.startsWith(ql)) return 600;
    if (id.includes(ql)) return 500;
    if (name.includes(ql)) return 400;
    if (dom.includes(ql)) return 300;
    return -1;
}

function EntityCombo({
    index,
    value,
    onChange,
    placeholder,
    reachable,
}: {
    index: ModelIndex;
    value: string | null;
    onChange: (fqid: string | null) => void;
    placeholder: string;
    /** Если задано — варианты вне множества помечаются как недостижимые. */
    reachable?: Set<string> | null;
}) {
    const [q, setQ] = useState("");
    const [openList, setOpenList] = useState(false);
    const [activeIdx, setActiveIdx] = useState(0);
    const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const selected = value ? index.entitiesByFqid[value.toLowerCase()] || null : null;

    const options = useMemo(() => {
        const ql = q.trim().toLowerCase();
        const scored: Array<{ e: EntityRecord; score: number }> = [];
        for (const e of index.entities) {
            const score = rankEntity(e, ql);
            if (score >= 0) scored.push({ e, score });
        }
        if (ql) {
            scored.sort(
                (a, b) =>
                    b.score - a.score ||
                    a.e.entityId.length - b.e.entityId.length ||
                    a.e.entityId.localeCompare(b.e.entityId),
            );
        }
        return scored.slice(0, 60).map((s) => s.e);
    }, [index, q]);

    useEffect(() => setActiveIdx(0), [q]);

    const updateRect = useCallback(() => {
        const r = wrapRef.current?.getBoundingClientRect();
        if (r) setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    }, []);

    // Портал в body: список не обрезается overflow:hidden групп фильтров.
    // Capture-фаза: React stopPropagation модалки не блокирует закрытие.
    useEffect(() => {
        if (!openList) return;
        updateRect();
        const onDown = (ev: MouseEvent) => {
            const t = ev.target as Node;
            if (!wrapRef.current?.contains(t) && !listRef.current?.contains(t)) {
                setOpenList(false);
            }
        };
        const onScroll = () => updateRect();
        document.addEventListener("mousedown", onDown, true);
        window.addEventListener("scroll", onScroll, true);
        window.addEventListener("resize", onScroll);
        return () => {
            document.removeEventListener("mousedown", onDown, true);
            window.removeEventListener("scroll", onScroll, true);
            window.removeEventListener("resize", onScroll);
        };
    }, [openList, updateRect]);

    useEffect(() => {
        listRef.current
            ?.querySelector(`[data-opt="${activeIdx}"]`)
            ?.scrollIntoView({ block: "nearest" });
    }, [activeIdx, openList]);

    const pick = (fqid: string) => {
        onChange(fqid);
        setQ("");
        setOpenList(false);
    };

    const openDropdown = () => {
        setOpenList(true);
        setTimeout(() => inputRef.current?.focus(), 0);
    };

    const listStyle: React.CSSProperties | null = rect
        ? (() => {
            const maxH = 280;
            const below = window.innerHeight - (rect.top + rect.height) - 8;
            const above = rect.top - 8;
            const flip = below < Math.min(maxH, 160) && above > below;
            const width = Math.max(rect.width, 280);
            const left = Math.min(rect.left, window.innerWidth - width - 8);
            return flip
                ? {
                    position: "fixed",
                    bottom: window.innerHeight - rect.top + 4,
                    left: Math.max(8, left),
                    width,
                    maxHeight: Math.min(maxH, above),
                    zIndex: 1000,
                }
                : {
                    position: "fixed",
                    top: rect.top + rect.height + 4,
                    left: Math.max(8, left),
                    width,
                    maxHeight: Math.min(maxH, Math.max(120, below)),
                    zIndex: 1000,
                };
        })()
        : null;

    return (
        <div className="lf-combo" ref={wrapRef}>
            {selected && !openList ? (
                <button
                    type="button"
                    className="lf-combo__value"
                    title={selected.fqid}
                    onClick={openDropdown}
                >
                    <span className="lf-combo__id">{selected.entityId}</span>
                    {reachable && !reachable.has(selected.fqid) && (
                        <span className="lf-combo__unreachable" title="Недостижима из «Откуда» при текущих настройках цепочек">
                            недостижима
                        </span>
                    )}
                    <span className="lf-combo__domain">{selected.domainId}</span>
                </button>
            ) : (
                <input
                    ref={inputRef}
                    className="entity-search-input"
                    type="text"
                    placeholder={placeholder}
                    value={q}
                    onFocus={() => setOpenList(true)}
                    onChange={(e) => {
                        setQ(e.target.value);
                        setOpenList(true);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown") {
                            e.preventDefault();
                            if (!openList) setOpenList(true);
                            setActiveIdx((i) => Math.min(i + 1, options.length - 1));
                        } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            setActiveIdx((i) => Math.max(i - 1, 0));
                        } else if (e.key === "Enter") {
                            const o = options[activeIdx];
                            if (o && openList) {
                                e.preventDefault();
                                pick(o.fqid);
                            }
                        } else if (e.key === "Escape" && openList) {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenList(false);
                        }
                    }}
                />
            )}
            {selected && (
                <button
                    type="button"
                    className="entity-search-clear"
                    onClick={() => {
                        onChange(null);
                        setQ("");
                        setOpenList(false);
                    }}
                    title="Очистить"
                >
                    ✕
                </button>
            )}
            {openList && listStyle &&
                createPortal(
                    <div className="lf-combo__list" ref={listRef} style={listStyle}>
                        {options.length === 0 && (
                            <div className="lf-combo__empty">Ничего не найдено</div>
                        )}
                        {options.map((e, i) => {
                            const isUnreachable = !!reachable && !reachable.has(e.fqid);
                            return (
                                <button
                                    key={e.fqid}
                                    data-opt={i}
                                    type="button"
                                    className={
                                        "lf-combo__opt" +
                                        (i === activeIdx ? " active" : "") +
                                        (isUnreachable ? " lf-combo__opt--unreachable" : "")
                                    }
                                    title={
                                        isUnreachable
                                            ? "Недостижима из «Откуда» при текущих настройках цепочек"
                                            : e.fqid
                                    }
                                    onMouseDown={(ev) => ev.preventDefault()}
                                    onClick={() => pick(e.fqid)}
                                    onMouseEnter={() => setActiveIdx(i)}
                                >
                                    <span className="lf-combo__id">{e.entityId}</span>
                                    <span className="lf-combo__name">{e.name}</span>
                                    {isUnreachable && (
                                        <span className="lf-combo__unreachable">недостижима</span>
                                    )}
                                    <span className="lf-combo__domain">{e.domainId}</span>
                                </button>
                            );
                        })}
                    </div>,
                    document.body,
                )}
        </div>
    );
}

const localId = (fqid: string): string => {
    const slash = fqid.lastIndexOf("/");
    return slash >= 0 ? fqid.slice(slash + 1) : fqid;
};

const domainOf = (fqid: string): string => {
    const slash = fqid.indexOf("/");
    return slash >= 0 ? fqid.slice(0, slash) : "";
};

// ============ Основная модалка ============

export function LinkageFinderModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.linkageFinderOpen);
    const setOpen = useGraphStore((s) => s.setLinkageFinderOpen);

    const [tab, setTab] = useState<"search" | "chains">("search");

    // ---- Поиск ----
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [filters, setFilters] = useState<LinkageFilterState>(EMPTY_LINKAGE_FILTERS);
    const deferredDomainQuery = useDeferredValue(filters.domainQuery);
    const [sortBy, setSortBy] = useState<LinkageSortBy>("relevance");
    const [limit, setLimit] = useState(300);
    const [activeIdx, setActiveIdx] = useState(0);
    const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
    const searchInputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    // ---- Цепочки ----
    const [chainFrom, setChainFrom] = useState<string | null>(null);
    const [chainTo, setChainTo] = useState<string | null>(null);
    const [chainOpts, setChainOpts] = useState<ChainOptions>({
        maxDepth: 4,
        maxPaths: 5,
        includeReferences: false,
        includeInheritance: false,
        directed: false,
        includeTransitive: true,
    });

    useEffect(() => {
        if (!open) return;
        const initial = useGraphStore.getState().linkageFinderInitial;
        if (initial) {
            useGraphStore.getState().setLinkageFinderInitial(null);
            if (initial.tab) setTab(initial.tab);
            if (initial.sideFqid !== undefined) {
                setFilters((prev) => ({ ...prev, sideFqid: initial.sideFqid ?? null }));
            }
            if (initial.chainFrom !== undefined) setChainFrom(initial.chainFrom ?? null);
        }
        setQuery("");
        setActiveIdx(0);
        setExpandedKeys(new Set());
        setLimit(300);
        setTimeout(() => searchInputRef.current?.focus(), 50);
    }, [open]);

    useEffect(() => {
        setLimit(300);
        setActiveIdx(0);
    }, [
        filters.types, filters.sideFqid, filters.sideMode, filters.sideIncludeDescendants,
        filters.domainQuery, filters.onlySymmetric, filters.onlyUndirected,
        filters.onlyWithAttributes, filters.onlyHiddenOnGraph, filters.onlyUseForSearch,
        filters.onlyOrphan, filters.onlyDuplicate, filters.onlyUnused,
        deferredQuery, sortBy,
    ]);

    useEffect(() => {
        listRef.current
            ?.querySelector(`[data-idx="${activeIdx}"]`)
            ?.scrollIntoView({ block: "nearest" });
    }, [activeIdx]);

    const effectiveFilters: LinkageFilterState = useMemo(
        () => ({ ...filters, query: deferredQuery, domainQuery: deferredDomainQuery }),
        [filters, deferredQuery, deferredDomainQuery],
    );

    const usageIndex = useMemo(
        () => (index ? buildLinkageUsageIndex(index) : null),
        [index],
    );

    const result = useMemo(() => {
        if (!index) return null;
        return searchLinkages(index, effectiveFilters, { limit, sortBy, usageIndex });
    }, [index, effectiveFilters, limit, sortBy, usageIndex]);

    const chainResult = useMemo(() => {
        if (!index || !chainFrom || !chainTo) return null;
        return findEntityChains(index, chainFrom, chainTo, chainOpts);
    }, [index, chainFrom, chainTo, chainOpts]);

    const reachable = useMemo(() => {
        if (!index || !chainFrom) return null;
        return reachableEntities(index, chainFrom, chainOpts);
    }, [index, chainFrom, chainOpts]);

    const hasFilters = hasActiveLinkageFilters(filters);

    // ---- Handlers ----

    const toggleGroup = useCallback((id: string) => {
        setCollapsedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    const toggleType = useCallback((value: string) => {
        setFilters((prev) => {
            const next = new Set(prev.types);
            const norm = value.toLowerCase();
            if (next.has(norm)) next.delete(norm);
            else next.add(norm);
            return { ...prev, types: next };
        });
    }, []);

    const setFlag = useCallback(
        (key:
            | "onlySymmetric"
            | "onlyUndirected"
            | "onlyWithAttributes"
            | "onlyHiddenOnGraph"
            | "onlyUseForSearch"
            | "onlyOrphan"
            | "onlyDuplicate"
            | "onlyUnused") => {
            setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
        },
        [],
    );

    const resetAll = useCallback(() => {
        setFilters(EMPTY_LINKAGE_FILTERS);
        setQuery("");
    }, []);

    const openYaml = useCallback((l: EntityLinkage) => {
        const st = useGraphStore.getState();
        const node = st.nodes.find(
            (n) => (n.data.domainId || "").toLowerCase() === l.domainId.toLowerCase(),
        );
        if (!node?.data.filePath) {
            st.showSnackbar("Файл схемы не найден");
            return;
        }
        st.setLinkageFinderOpen(false);
        openFileInEditor(node.data.filePath, `${l.domainId}/${l.id}`, l.domainId);
    }, []);

    const openEntity = useCallback((fqid: string) => {
        const st = useGraphStore.getState();
        st.setLinkageFinderOpen(false);
        st.setEntityCatalogInitialFqid(fqid);
        st.setEntityCatalogOpen(true);
    }, []);

    const openOwnerYaml = useCallback((u: LinkageUsage) => {
        const st = useGraphStore.getState();
        const node = st.nodes.find(
            (n) => (n.data.domainId || "").toLowerCase() === u.domainId.toLowerCase(),
        );
        if (!node?.data.filePath) {
            st.showSnackbar("Файл схемы не найден");
            return;
        }
        st.setLinkageFinderOpen(false);
        openFileInEditor(node.data.filePath, u.ownerFqid, u.domainId);
    }, []);

    const copyText = useCallback(async (text: string, label?: string) => {
        try {
            await navigator.clipboard.writeText(text);
            useGraphStore.getState().showSnackbar(label || `Скопировано: ${text}`);
        } catch { /* ignore */ }
    }, []);

    const copyAllVisible = useCallback(() => {
        if (!result) return;
        const text = result.hits
            .map((h) => `${h.linkage.domainId}/${h.linkage.id}`)
            .join("\n");
        copyText(text, `Скопировано: ${result.hits.length}`);
    }, [result, copyText]);

    const exportMd = useCallback(() => {
        if (!index) return;
        // M3: экспорт полного результата, не видимого limit.
        const full = searchLinkages(index, effectiveFilters, { limit: Number.MAX_SAFE_INTEGER, sortBy, usageIndex });
        const lines = [
            "| Связь | Тип | Домен | Сторона 1 | Сторона 2 |",
            "|---|---|---|---|---|",
            ...full.hits.map(
                (h) =>
                    `| \`${h.linkage.id}\` | ${h.linkage.type} | ${h.linkage.domainId} | ${h.linkage.side1Fqid} | ${h.linkage.side2Fqid} |`,
            ),
        ];
        copyText(lines.join("\n"), "Markdown скопирован в буфер");
    }, [index, effectiveFilters, sortBy, usageIndex, copyText]);

    // M8: CSV-экспорт полного результата.
    const exportCsv = useCallback(() => {
        if (!index) return;
        const full = searchLinkages(index, effectiveFilters, { limit: Number.MAX_SAFE_INTEGER, sortBy, usageIndex });
        const header = ["id", "type", "domain", "side1", "side2", "attributes", "symmetric", "undirected"];
        const esc = (v: string) => /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
        const lines = [header.join(",")];
        for (const h of full.hits) {
            const l = h.linkage;
            lines.push([
                l.id, l.type, l.domainId, l.side1Fqid, l.side2Fqid,
                String(l.attributes?.length || 0),
                l.symmetric ? "true" : "",
                l.undirected ? "true" : "",
            ].map(esc).join(","));
        }
        const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `linkages-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }, [index, effectiveFilters, sortBy, usageIndex]);

    const toggleExpanded = useCallback((key: string) => {
        setExpandedKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }, []);

    const handleSearchKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            const hits = result?.hits || [];
            if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => Math.min(i + 1, hits.length - 1));
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter") {
                const hit = hits[activeIdx];
                if (hit) {
                    e.preventDefault();
                    if (e.shiftKey) openEntity(hit.linkage.side1Fqid);
                    else openYaml(hit.linkage);
                }
            } else if (e.key === "Escape") {
                if (query) {
                    e.preventDefault();
                    setQuery("");
                } else {
                    setOpen(false);
                }
            }
        },
        [result, activeIdx, query, openYaml, openEntity, setOpen],
    );

    const chainText = useCallback(
        (steps: ChainStep[]): string =>
            steps
                .map((s, i) => {
                    const via =
                        s.kind === "linkage"
                            ? `${s.forward ? "->" : "<-"}[${s.linkage?.id}]${s.forward ? "->" : "<-"}`
                            : s.kind === "reference"
                                ? `-[attr:${s.attributeId}]->`
                                : s.kind === "transitive"
                                    ? `-[join:${s.transitiveId}]->`
                                    : "-[inherits]->";
                    return `${i === 0 ? localId(s.fromFqid) + " " : ""}${via} ${localId(s.toFqid)}`;
                })
                .join(" "),
        [],
    );

    if (!open) return null;

    const flags = result?.facets.flags;

    return (
        <div
            className="help-overlay help-overlay--fullscreen help-overlay--above-yaml"
            onMouseDown={() => setOpen(false)}
        >
            <div
                className="help-modal entity-hierarchy-modal attribute-finder-modal linkage-finder-modal"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="help-modal__header">
                    <div className="help-modal__title">
                        <MIcon name="hub" size="sm" />
                        <span className="icon-label">Поиск связей</span>
                        {tab === "search" && result && (
                            <span className="help-modal__badge">
                                {result.total}
                                {result.truncated && ` (${result.hits.length} показано)`}
                            </span>
                        )}
                        {tab === "chains" && chainResult && chainResult.paths.length > 0 && (
                            <span className="help-modal__badge">
                                {chainResult.paths.length} цепочек · мин. {chainResult.shortest}
                            </span>
                        )}
                    </div>
                    <div className="lf-tabs">
                        <button
                            className={"lf-tab" + (tab === "search" ? " active" : "")}
                            onClick={() => setTab("search")}
                        >
                            <MIcon name="search" size="sm" /> Поиск
                        </button>
                        <button
                            className={"lf-tab" + (tab === "chains" ? " active" : "")}
                            onClick={() => setTab("chains")}
                        >
                            <MIcon name="route" size="sm" /> Цепочки
                        </button>
                    </div>
                    <button className="help-modal__close" onClick={() => setOpen(false)}>
                        ✕
                    </button>
                </div>

                {loading && (
                    <div className="help-modal__body">
                        <div className="help-modal__loading">Загрузка индекса…</div>
                    </div>
                )}
                {error && (
                    <div className="help-modal__body">
                        <div style={{ color: "var(--danger)" }}>Ошибка: {error}</div>
                    </div>
                )}

                {index && result && tab === "search" && (
                    <div className="entity-hierarchy-body">
                        {/* === Левая панель: фильтры === */}
                        <div className="attribute-filters">
                            <div className="entity-search-input-wrap">
                                <span className="entity-search-icon">🔍</span>
                                <input
                                    ref={searchInputRef}
                                    className="entity-search-input"
                                    type="text"
                                    placeholder="id связи, имя, сторона, домен…"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    onKeyDown={handleSearchKeyDown}
                                    autoFocus
                                />
                                {query && (
                                    <button
                                        className="entity-search-clear"
                                        onClick={() => setQuery("")}
                                        title="Очистить (Esc)"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>

                            <div className="entity-catalog-filter-body">
                                {hasFilters && (
                                    <button
                                        className="btn btn--small attribute-finder-reset"
                                        onClick={resetAll}
                                    >
                                        <MIcon name="filter_alt_off" size="sm" />
                                        Сбросить всё
                                    </button>
                                )}

                                <Group
                                    id="side"
                                    icon="swap_horiz"
                                    title="Сторона связи"
                                    activeCount={filters.sideFqid ? 1 : 0}
                                    collapsed={collapsedGroups.has("side")}
                                    onToggle={toggleGroup}
                                >
                                    <EntityCombo
                                        index={index}
                                        value={filters.sideFqid}
                                        onChange={(fqid) =>
                                            setFilters((prev) => ({ ...prev, sideFqid: fqid }))
                                        }
                                        placeholder="Сущность на стороне…"
                                    />
                                    <div className="lf-segmented">
                                        {([
                                            ["any", "Любая"],
                                            ["side1", "Сторона 1"],
                                            ["side2", "Сторона 2"],
                                        ] as Array<[LinkageSideMode, string]>).map(([mode, label]) => (
                                            <button
                                                key={mode}
                                                type="button"
                                                className={"lf-segmented__btn" + (filters.sideMode === mode ? " active" : "")}
                                                onClick={() =>
                                                    setFilters((prev) => ({ ...prev, sideMode: mode }))
                                                }
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                    <FlagToggle
                                        checked={filters.sideIncludeDescendants}
                                        onChange={() =>
                                            setFilters((prev) => ({
                                                ...prev,
                                                sideIncludeDescendants: !prev.sideIncludeDescendants,
                                            }))
                                        }
                                        label="Учитывать наследование"
                                    />
                                </Group>

                                <Group
                                    id="domain"
                                    icon="category"
                                    title="Домен"
                                    activeCount={filters.domainQuery.trim() ? 1 : 0}
                                    collapsed={collapsedGroups.has("domain")}
                                    onToggle={toggleGroup}
                                >
                                    <div className="entity-search-input-wrap attribute-finder-ns-input">
                                        <input
                                            className="entity-search-input"
                                            type="text"
                                            placeholder="часть ID домена, напр. sgrc…"
                                            value={filters.domainQuery}
                                            onChange={(e) =>
                                                setFilters((prev) => ({
                                                    ...prev,
                                                    domainQuery: e.target.value,
                                                }))
                                            }
                                        />
                                        {filters.domainQuery && (
                                            <button
                                                className="entity-search-clear"
                                                onClick={() =>
                                                    setFilters((prev) => ({ ...prev, domainQuery: "" }))
                                                }
                                                title="Очистить"
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                </Group>

                                <Group
                                    id="types"
                                    icon="data_object"
                                    title="Тип связи"
                                    activeCount={filters.types.size}
                                    collapsed={collapsedGroups.has("types")}
                                    onToggle={toggleGroup}
                                >
                                    {result.facets.types.length === 0 ? (
                                        <div className="attribute-finder-empty-facet">Нет совпадений</div>
                                    ) : (
                                        <div className="entity-catalog-chips entity-catalog-chips--scrollable">
                                            {result.facets.types.map((it) => (
                                                <button
                                                    key={it.value}
                                                    type="button"
                                                    className={"entity-catalog-chip" + (it.active ? " active" : "")}
                                                    onClick={() => toggleType(it.value)}
                                                >
                                                    <span className="entity-catalog-chip__label">{it.value}</span>
                                                    <span className="entity-catalog-chip__count">{it.count}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </Group>

                                <Group
                                    id="flags"
                                    icon="tune"
                                    title="Свойства"
                                    activeCount={
                                        (filters.onlySymmetric ? 1 : 0) +
                                        (filters.onlyUndirected ? 1 : 0) +
                                        (filters.onlyWithAttributes ? 1 : 0) +
                                        (filters.onlyHiddenOnGraph ? 1 : 0) +
                                        (filters.onlyUseForSearch ? 1 : 0)
                                    }
                                    collapsed={collapsedGroups.has("flags")}
                                    onToggle={toggleGroup}
                                >
                                    <FlagToggle
                                        checked={filters.onlyWithAttributes}
                                        onChange={() => setFlag("onlyWithAttributes")}
                                        label="Со своими атрибутами"
                                        count={flags?.withAttributes}
                                    />
                                    <FlagToggle
                                        checked={filters.onlySymmetric}
                                        onChange={() => setFlag("onlySymmetric")}
                                        label="Симметричные"
                                        count={flags?.symmetric}
                                    />
                                    <FlagToggle
                                        checked={filters.onlyUndirected}
                                        onChange={() => setFlag("onlyUndirected")}
                                        label="Ненаправленные (n_n)"
                                        count={flags?.undirected}
                                    />
                                    <FlagToggle
                                        checked={filters.onlyUseForSearch}
                                        onChange={() => setFlag("onlyUseForSearch")}
                                        label="useForSearch"
                                        count={flags?.useForSearch}
                                    />
                                    <FlagToggle
                                        checked={filters.onlyHiddenOnGraph}
                                        onChange={() => setFlag("onlyHiddenOnGraph")}
                                        label="Скрыты на графе"
                                        count={flags?.hiddenOnGraph}
                                    />
                                </Group>

                                <Group
                                    id="problems"
                                    icon="report"
                                    title="Проблемы"
                                    activeCount={
                                        (filters.onlyOrphan ? 1 : 0) +
                                        (filters.onlyDuplicate ? 1 : 0) +
                                        (filters.onlyUnused ? 1 : 0)
                                    }
                                    collapsed={collapsedGroups.has("problems")}
                                    onToggle={toggleGroup}
                                >
                                    <FlagToggle
                                        checked={filters.onlyOrphan}
                                        onChange={() => setFlag("onlyOrphan")}
                                        label="Стороны нет в модели"
                                        count={flags?.orphan}
                                    />
                                    <FlagToggle
                                        checked={filters.onlyDuplicate}
                                        onChange={() => setFlag("onlyDuplicate")}
                                        label="Дубли между теми же сторонами"
                                        count={flags?.duplicate}
                                    />
                                    <FlagToggle
                                        checked={filters.onlyUnused}
                                        onChange={() => setFlag("onlyUnused")}
                                        label="Не используется"
                                        count={flags?.unused}
                                    />
                                </Group>
                            </div>
                        </div>

                        {/* === Правая панель: результаты === */}
                        <div className="attribute-panel">
                            <div className="attribute-finder-toolbar">
                                <label className="attribute-finder-select">
                                    <span>Сортировка:</span>
                                    <select
                                        value={sortBy}
                                        onChange={(e) => setSortBy(e.target.value as LinkageSortBy)}
                                    >
                                        <option value="relevance">По релевантности</option>
                                        <option value="id">По id</option>
                                        <option value="type">По типу</option>
                                        <option value="domain">По домену</option>
                                    </select>
                                </label>
                                <div className="attribute-finder-actions">
                                    <button
                                        className="btn btn--icon btn--small"
                                        onClick={copyAllVisible}
                                        disabled={result.hits.length === 0}
                                        title="Копировать FQID всех видимых"
                                    >
                                        <MIcon name="content_copy" size="sm" />
                                    </button>
                                    <button
                                        className="btn btn--icon btn--small"
                                        onClick={exportMd}
                                        disabled={result.hits.length === 0}
                                        title="Экспорт в Markdown (все результаты)"
                                    >
                                        <MIcon name="description" size="sm" />
                                    </button>
                                    <button
                                        className="btn btn--icon btn--small"
                                        onClick={exportCsv}
                                        disabled={result.hits.length === 0}
                                        title="Экспорт в CSV (все результаты)"
                                    >
                                        <MIcon name="table_view" size="sm" />
                                    </button>
                                </div>
                            </div>

                            <div className="attribute-hits" ref={listRef}>
                                {result.hits.length === 0 && (
                                    <div className="attribute-finder-empty">
                                        {hasFilters || query
                                            ? "Ничего не найдено. Попробуйте смягчить фильтры."
                                            : "Введите запрос или выберите фильтр слева."}
                                    </div>
                                )}
                                {result.hits.map((h, idx) => (
                                    <LinkageCard
                                        key={h.key}
                                        hit={h}
                                        idx={idx}
                                        active={idx === activeIdx}
                                        expanded={expandedKeys.has(h.key)}
                                        usages={getLinkageUsages(usageIndex, h.linkage)}
                                        onToggleExpanded={() => toggleExpanded(h.key)}
                                        onOpenYaml={() => openYaml(h.linkage)}
                                        onOpenEntity={openEntity}
                                        onOpenUsage={openOwnerYaml}
                                        onCopy={() =>
                                            copyText(`${h.linkage.domainId}/${h.linkage.id}`)
                                        }
                                        onHover={() => setActiveIdx(idx)}
                                    />
                                ))}
                                {result.truncated && (
                                    <div className="attribute-finder-more">
                                        Показано {result.hits.length} из {result.total}.{" "}
                                        <button
                                            className="btn btn--small"
                                            onClick={() => setLimit((l) => l + 300)}
                                        >
                                            Показать ещё
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {index && tab === "chains" && (
                    <div className="lf-chains">
                        <div className="lf-chains__controls">
                            <div className="lf-chains__endpoints">
                                <div className="lf-chains__endpoint">
                                    <span className="lf-chains__label">Откуда</span>
                                    <EntityCombo
                                        index={index}
                                        value={chainFrom}
                                        onChange={setChainFrom}
                                        placeholder="Начальная сущность…"
                                    />
                                </div>
                                <button
                                    className="btn btn--icon btn--small"
                                    title="Поменять местами"
                                    onClick={() => {
                                        setChainFrom(chainTo);
                                        setChainTo(chainFrom);
                                    }}
                                >
                                    <MIcon name="swap_horiz" size="sm" />
                                </button>
                                <div className="lf-chains__endpoint">
                                    <span className="lf-chains__label">Куда</span>
                                    <EntityCombo
                                        index={index}
                                        value={chainTo}
                                        onChange={setChainTo}
                                        placeholder="Конечная сущность…"
                                        reachable={reachable}
                                    />
                                </div>
                            </div>
                            <div className="lf-chains__opts">
                                <label className="attribute-finder-select">
                                    <span>Глубина:</span>
                                    <select
                                        value={chainOpts.maxDepth}
                                        onChange={(e) =>
                                            setChainOpts((o) => ({ ...o, maxDepth: Number(e.target.value) }))
                                        }
                                    >
                                        {[2, 3, 4, 5, 6, 8].map((d) => (
                                            <option key={d} value={d}>до {d} переходов</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="attribute-finder-select">
                                    <span>Цепочек:</span>
                                    <select
                                        value={chainOpts.maxPaths}
                                        onChange={(e) =>
                                            setChainOpts((o) => ({ ...o, maxPaths: Number(e.target.value) }))
                                        }
                                    >
                                        {[1, 3, 5, 10].map((n) => (
                                            <option key={n} value={n}>{n}</option>
                                        ))}
                                    </select>
                                </label>
                                <FlagToggle
                                    checked={chainOpts.includeReferences === true}
                                    onChange={() =>
                                        setChainOpts((o) => ({
                                            ...o,
                                            includeReferences: !o.includeReferences,
                                        }))
                                    }
                                    label="Reference-атрибуты"
                                />
                                <FlagToggle
                                    checked={chainOpts.includeInheritance === true}
                                    onChange={() =>
                                        setChainOpts((o) => ({
                                            ...o,
                                            includeInheritance: !o.includeInheritance,
                                        }))
                                    }
                                    label="Наследование"
                                />
                                <FlagToggle
                                    checked={chainOpts.directed === true}
                                    onChange={() =>
                                        setChainOpts((o) => ({ ...o, directed: !o.directed }))
                                    }
                                    label="Только по направлению (side1→side2)"
                                />
                                <FlagToggle
                                    checked={chainOpts.includeTransitive === true}
                                    onChange={() =>
                                        setChainOpts((o) => ({
                                            ...o,
                                            includeTransitive: !o.includeTransitive,
                                        }))
                                    }
                                    label="Транзитивные связи (одним шагом)"
                                />
                            </div>
                        </div>

                        <div className="lf-chains__results">
                            {!chainFrom || !chainTo ? (
                                <div className="attribute-finder-empty">
                                    Выберите начальную и конечную сущности — проверим, существует ли
                                    цепочка связей между ними, и покажем варианты.
                                </div>
                            ) : chainFrom === chainTo ? (
                                <div className="attribute-finder-empty">
                                    Начальная и конечная сущности совпадают.
                                </div>
                            ) : chainResult && chainResult.paths.length === 0 ? (
                                <div className="attribute-finder-empty">
                                    Цепочка не найдена (до {chainOpts.maxDepth} переходов).
                                    Попробуйте увеличить глубину, включить Reference-атрибуты или
                                    наследование.
                                </div>
                            ) : chainResult ? (
                                <>
                                    <div className="lf-chains__meta">
                                        Кратчайшая: {chainResult.shortest}{" "}
                                        {pluralSteps(chainResult.shortest || 0)} · найдено{" "}
                                        {chainResult.paths.length}
                                        {chainResult.truncated && (
                                            <span className="lf-chains__warn">
                                                {" "}· перебор ограничен (граф очень плотный)
                                            </span>
                                        )}
                                    </div>
                                    {chainResult.paths.map((p, i) => (
                                        <div key={i} className="lf-chain">
                                            <div className="lf-chain__head">
                                                <span>
                                                    Цепочка {i + 1} · {p.steps.length}{" "}
                                                    {pluralSteps(p.steps.length)}
                                                </span>
                                                <div className="lf-chain__head-actions">
                                                    <button
                                                        className="btn btn--small"
                                                        title="Скопировать RQL-шаблон запроса по цепочке"
                                                        onClick={() =>
                                                            copyText(chainToRql(index, p.steps), "RQL-шаблон скопирован")
                                                        }
                                                    >
                                                        RQL
                                                    </button>
                                                    <button
                                                        className="btn btn--small"
                                                        title="Скопировать YAML transitiveLinkages по цепочке"
                                                        onClick={() =>
                                                            copyText(
                                                                chainToTransitiveYaml(index, p.steps, `chain${i + 1}`),
                                                                "YAML-сниппет скопирован",
                                                            )
                                                        }
                                                    >
                                                        YAML
                                                    </button>
                                                    <button
                                                        className="btn btn--small"
                                                        title="Скопировать YAML trees (иерархия дерева) по цепочке"
                                                        onClick={() =>
                                                            copyText(
                                                                chainToTreeYaml(index, p.steps, `tree${i + 1}`),
                                                                "YAML дерева скопирован",
                                                            )
                                                        }
                                                    >
                                                        Дерево
                                                    </button>
                                                    <button
                                                        className="btn btn--icon btn--small"
                                                        title="Копировать цепочку текстом"
                                                        onClick={() =>
                                                            copyText(chainText(p.steps), "Цепочка скопирована")
                                                        }
                                                    >
                                                        <MIcon name="content_copy" size="sm" />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="lf-chain__steps">
                                                <ChainEntity
                                                    fqid={p.steps[0].fromFqid}
                                                    index={index}
                                                    onOpen={openEntity}
                                                />
                                                {p.steps.map((s, j) => (
                                                    <React.Fragment key={j}>
                                                        <ChainVia step={s} onOpenYaml={openYaml} onOpenEntity={openEntity} />
                                                        <ChainEntity
                                                            fqid={s.toFqid}
                                                            index={index}
                                                            onOpen={openEntity}
                                                        />
                                                    </React.Fragment>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </>
                            ) : null}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function pluralSteps(n: number): string {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "переход";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "перехода";
    return "переходов";
}

// ============ Карточка связи ============

function LinkageCard({
    hit,
    idx,
    active,
    expanded,
    usages,
    onToggleExpanded,
    onOpenYaml,
    onOpenEntity,
    onOpenUsage,
    onCopy,
    onHover,
}: {
    hit: LinkageHit;
    idx: number;
    active: boolean;
    expanded: boolean;
    usages: LinkageUsage[];
    onToggleExpanded: () => void;
    onOpenYaml: () => void;
    onOpenEntity: (fqid: string) => void;
    onOpenUsage: (u: LinkageUsage) => void;
    onCopy: () => void;
    onHover: () => void;
}) {
    const l = hit.linkage;
    const attrCount = l.attributes?.length || 0;
    const matchHint =
        hit.matchedBy === "side"
            ? "совпадение: сторона"
            : hit.matchedBy === "domain"
                ? "совпадение: домен"
                : hit.matchedBy === "attribute"
                    ? "совпадение: атрибут связи"
                    : null;

    return (
        <div
            data-idx={idx}
            className={"lf-card" + (active ? " active" : "")}
            onMouseEnter={onHover}
        >
            <div className="lf-card__row">
                <button className="lf-card__id" onClick={onOpenYaml} title="Открыть в YAML-редакторе">
                    {l.id}
                </button>
                {l.name && <span className="lf-card__name">{l.name}</span>}
                <span className="lf-card__type">{l.type}</span>
                {l.symmetric && <span className="lf-card__badge">симметричная</span>}
                {l.undirected === true && <span className="lf-card__badge">ненаправленная</span>}
                {matchHint && <span className="lf-card__match">{matchHint}</span>}
                <span className="lf-card__domain" title={l.domainId}>{l.domainId}</span>
            </div>
            <div className="lf-card__row lf-card__sides">
                <SideButton
                    fqid={l.side1Fqid}
                    entity={hit.side1Entity}
                    label="1"
                    onOpen={onOpenEntity}
                />
                <span className="lf-card__arrow">
                    {l.undirected === true ? "↔" : "→"}
                </span>
                <SideButton
                    fqid={l.side2Fqid}
                    entity={hit.side2Entity}
                    label="2"
                    onOpen={onOpenEntity}
                />
                <div className="lf-card__actions">
                    {attrCount > 0 && (
                        <span className="lf-card__badge" title="Атрибуты связи">
                            атрибуты: {attrCount}
                        </span>
                    )}
                    {(l.searching?.length || 0) > 0 && (
                        <span className="lf-card__badge">searching: {l.searching!.length}</span>
                    )}
                    {(l.sorting?.length || 0) > 0 && (
                        <span className="lf-card__badge">sorting: {l.sorting!.length}</span>
                    )}
                    {(l.excludeOnGraph === true || l.excludeOnGraph === "off") && (
                        <span className="lf-card__badge">скрыта на графе</span>
                    )}
                    <span
                        className={"lf-card__badge" + (usages.length === 0 ? " lf-card__badge--warn" : "")}
                        title={usages.length === 0 ? "Связь нигде не используется" : "Где используется — раскройте детали"}
                    >
                        использований: {usages.length}
                    </span>
                    <button className="btn btn--icon btn--small" onClick={onCopy} title="Копировать FQID">
                        <MIcon name="content_copy" size="sm" />
                    </button>
                    <button className="btn btn--icon btn--small" onClick={onOpenYaml} title="Открыть в YAML">
                        <MIcon name="code" size="sm" />
                    </button>
                    <button
                        className="btn btn--icon btn--small"
                        onClick={onToggleExpanded}
                        title={expanded ? "Свернуть детали" : "Подробнее"}
                    >
                        <MIcon name={expanded ? "expand_less" : "expand_more"} size="sm" />
                    </button>
                </div>
            </div>
            {expanded && (
                <div className="lf-card__details">
                    <div className="lf-card__detail-block">
                        <div className="lf-card__detail-title">
                            Где используется ({usages.length})
                        </div>
                        {usages.length === 0 && (
                            <div className="lf-card__detail-line">
                                Ссылок на связь не найдено (views, dataRules, деревья,
                                транзитивные связи, действия, примеси).
                            </div>
                        )}
                        {usages.map((u, i) => (
                            <button
                                key={i}
                                className="lf-card__usage"
                                title={`${u.ownerFqid} — открыть в YAML`}
                                onClick={() => onOpenUsage(u)}
                            >
                                <span className="lf-card__usage-group">{u.group}</span>
                                <span className="lf-card__usage-title">{u.title}</span>
                                <span className="lf-card__usage-hint">{u.hint}</span>
                                <span className="lf-card__usage-domain">{u.domainId}</span>
                            </button>
                        ))}
                    </div>
                    {attrCount > 0 && (
                        <div className="lf-card__detail-block">
                            <div className="lf-card__detail-title">Атрибуты связи</div>
                            {l.attributes!.map((a) => (
                                <div key={a.id} className="lf-card__attr">
                                    <span className="lf-card__attr-id">{a.id}</span>
                                    <span className="lf-card__attr-type">{a.dataType}</span>
                                    <span className="lf-card__attr-name">{a.name}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    {l.nameFrom && (l.nameFrom.side1 || l.nameFrom.side2) && (
                        <div className="lf-card__detail-block">
                            <div className="lf-card__detail-title">nameFrom</div>
                            <div className="lf-card__detail-line">
                                сторона 1: {l.nameFrom.side1 || "—"} · сторона 2: {l.nameFrom.side2 || "—"}
                            </div>
                        </div>
                    )}
                    {(l.side1Descendants?.length || l.side2Descendants?.length) ? (
                        <div className="lf-card__detail-block">
                            <div className="lf-card__detail-title">Потомки (auto-only)</div>
                            <div className="lf-card__detail-line">
                                {l.side1Descendants?.length ? `сторона 1: ${l.side1Descendants.join(", ")}` : ""}
                                {l.side1Descendants?.length && l.side2Descendants?.length ? " · " : ""}
                                {l.side2Descendants?.length ? `сторона 2: ${l.side2Descendants.join(", ")}` : ""}
                            </div>
                        </div>
                    ) : null}
                </div>
            )}
        </div>
    );
}

function SideButton({
    fqid,
    entity,
    label,
    onOpen,
}: {
    fqid: string;
    entity: EntityRecord | null;
    label: string;
    onOpen: (fqid: string) => void;
}) {
    return (
        <button
            className="lf-side"
            title={`${fqid} — открыть в каталоге сущностей`}
            onClick={() => onOpen(fqid)}
        >
            <span className="lf-side__num">{label}</span>
            <span className="lf-side__id">{localId(fqid)}</span>
            {entity?.name && <span className="lf-side__name">{entity.name}</span>}
            {!entity && <span className="lf-side__missing">нет в модели</span>}
        </button>
    );
}

// ============ Цепочки: рендер шагов ============

function ChainEntity({
    fqid,
    index,
    onOpen,
}: {
    fqid: string;
    index: ModelIndex;
    onOpen: (fqid: string) => void;
}) {
    const e = index.entitiesByFqid[fqid.toLowerCase()];
    return (
        <button
            className="lf-chain__entity"
            title={`${fqid} — открыть в каталоге сущностей`}
            onClick={() => onOpen(fqid)}
        >
            {e?.entityId || localId(fqid)}
            <span className="lf-chain__entity-domain">{domainOf(fqid)}</span>
        </button>
    );
}

function ChainVia({
    step,
    onOpenYaml,
    onOpenEntity,
}: {
    step: ChainStep;
    onOpenYaml: (l: EntityLinkage) => void;
    onOpenEntity: (fqid: string) => void;
}) {
    if (step.kind === "linkage" && step.linkage) {
        const l = step.linkage;
        return (
            <button
                className="lf-chain__via lf-chain__via--linkage"
                title={`${l.domainId}/${l.id} (${l.type}) — открыть в YAML`}
                onClick={() => onOpenYaml(l)}
            >
                <span className="lf-chain__via-arrow">{step.forward ? "→" : "←"}</span>
                <span className="lf-chain__via-label">{l.id}</span>
                <span className="lf-chain__via-type">{l.type}</span>
            </button>
        );
    }
    if (step.kind === "reference") {
        return (
            <button
                className="lf-chain__via lf-chain__via--reference"
                title={`Reference-атрибут ${step.attributeId} сущности ${step.fromFqid}`}
                onClick={() => onOpenEntity(step.fromFqid)}
            >
                <span className="lf-chain__via-arrow">⇢</span>
                <span className="lf-chain__via-label">attr: {step.attributeId}</span>
            </button>
        );
    }
    if (step.kind === "transitive") {
        return (
            <button
                className="lf-chain__via lf-chain__via--transitive"
                title={`Объявленная транзитивная связь ${step.transitiveDomainId}/${step.transitiveId} — открыть в YAML`}
                onClick={() => {
                    const st = useGraphStore.getState();
                    const node = st.nodes.find(
                        (n) =>
                            (n.data.domainId || "").toLowerCase() ===
                            (step.transitiveDomainId || "").toLowerCase(),
                    );
                    if (!node?.data.filePath) {
                        st.showSnackbar("Файл схемы не найден");
                        return;
                    }
                    st.setLinkageFinderOpen(false);
                    openFileInEditor(
                        node.data.filePath,
                        `${step.transitiveDomainId}/${step.transitiveId}`,
                        step.transitiveDomainId,
                    );
                }}
            >
                <span className="lf-chain__via-arrow">⇉</span>
                <span className="lf-chain__via-label">join: {step.transitiveId}</span>
            </button>
        );
    }
    return (
        <span className="lf-chain__via lf-chain__via--inheritance" title="Переход по наследованию (is-a)">
            <span className="lf-chain__via-arrow">⇡</span>
            <span className="lf-chain__via-label">inherits</span>
        </span>
    );
}
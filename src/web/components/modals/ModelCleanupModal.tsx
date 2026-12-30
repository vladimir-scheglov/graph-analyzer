import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { buildCleanupReport, type CleanupItem } from "../../lib/model/model-cleanup";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import { openFileInEditor, captureModalReturn } from "../../lib/open-file";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Flag,
    SearchInput, DomainInput, EmptyState, MoreButton, useOpenYaml, copyToClipboard,
    ExportMenu,
} from "./analysis-ui";

const PREFS_KEY = "dg-model-cleanup-prefs";

/** M22: секция отчёта → таб конструктора и префикс ключа выделения. */
const CONSTRUCTOR_MAP: Record<string, { tab: string; prefix: string }> = {
    dataTypes: { tab: "dataTypes", prefix: "dataType:" },
    sequences: { tab: "sequences", prefix: "sequence:" },
    views: { tab: "views", prefix: "view:" },
    actions: { tab: "actions", prefix: "action:" },
    linkages: { tab: "linkages", prefix: "linkage:" },
    uiPresets: { tab: "uiPresets", prefix: "uiPreset:" },
};

export function ModelCleanupModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.modelCleanupOpen);
    const setOpen = useGraphStore((s) => s.setModelCleanupOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    // M22: открыть неиспользуемый элемент в конструкторе.
    const openInConstructor = (it: CleanupItem) => {
        const map = CONSTRUCTOR_MAP[it.section];
        if (!map) return;
        const st = useGraphStore.getState();
        const node = st.nodes.find(
            (n) => (n.data.domainId || "").toLowerCase() === it.domainId.toLowerCase(),
        );
        if (!node?.data.filePath) {
            st.showSnackbar("Файл схемы не найден");
            return;
        }
        captureModalReturn();
        close();
        st.setYamlViewerPendingConstructor({ tab: map.tab, key: `${map.prefix}${it.id}` });
        openFileInEditor(node.data.filePath, it.fqid, it.domainId);
    };

    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, {
            domainQuery: "",
            sections: [] as string[],
            showIssues: true,
        }),
        [],
    );
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [domainQuery, setDomainQuery] = useState(prefs.domainQuery);
    const deferredDomain = useDeferredValue(domainQuery);
    const [sections, setSections] = useState<Set<string>>(new Set(prefs.sections));
    const [limit, setLimit] = useState(300);
    const [showIssues, setShowIssues] = useState(prefs.showIssues);
    const { collapsed, toggle } = useCollapsedGroups();

    useEffect(() => {
        saveModalPrefs(PREFS_KEY, {
            domainQuery,
            sections: Array.from(sections),
            showIssues,
        });
    }, [domainQuery, sections, showIssues]);

    const report = useMemo(() => (index ? buildCleanupReport(index) : null), [index]);

    const sectionCounts = useMemo(() => {
        const m = new Map<string, number>();
        for (const s of report?.sections || []) m.set(s.id, s.items.length);
        return m;
    }, [report]);

    const items = useMemo(() => {
        if (!report) return [] as CleanupItem[];
        const q = deferredQuery.trim().toLowerCase();
        const dq = deferredDomain.trim().toLowerCase();
        const out: CleanupItem[] = [];
        for (const s of report.sections) {
            if (sections.size > 0 && !sections.has(s.id)) continue;
            for (const it of s.items) {
                if (dq && !it.domainId.toLowerCase().includes(dq)) continue;
                if (q && !`${it.id} ${it.name} ${it.hint}`.toLowerCase().includes(q)) continue;
                out.push(it);
            }
        }
        return out;
    }, [report, sections, deferredQuery, deferredDomain]);

    const toggleSection = (id: string) => setSections((p) => {
        const next = new Set(p);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const sectionLabel = (id: string) => report?.sections.find((s) => s.id === id)?.label || id;
    const sectionIcon = (id: string) => report?.sections.find((s) => s.id === id)?.icon || "label";

    return (
        <AnalysisShell
            open={open} onClose={close} icon="cleaning_services" title="Чистка модели"
            badge={report ? `${report.total} неиспользуемых` : undefined}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && report && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="id, имя элемента…" />
                        <div className="entity-catalog-filter-body">
                            {(sections.size > 0 || query || domainQuery) && (
                                <button className="btn btn--small attribute-finder-reset" onClick={() => { setSections(new Set()); setQuery(""); setDomainQuery(""); }}>
                                    <MIcon name="filter_alt_off" size="sm" /> Сбросить всё
                                </button>
                            )}
                            <FilterGroup id="domain" icon="category" title="Домен" activeCount={domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={domainQuery} onChange={setDomainQuery} />
                            </FilterGroup>
                            <FilterGroup id="sections" icon="folder" title="Секции" activeCount={sections.size} collapsed={collapsed.has("sections")} onToggle={toggle}>
                                <div className="entity-catalog-chips entity-catalog-chips--scrollable">
                                    {report.sections.map((s) => (
                                        <button
                                            key={s.id}
                                            type="button"
                                            className={"entity-catalog-chip" + (sections.has(s.id) ? " active" : "")}
                                            onClick={() => toggleSection(s.id)}
                                        >
                                            <span className="entity-catalog-chip__label">{s.label}</span>
                                            <span className="entity-catalog-chip__count">{s.items.length}</span>
                                        </button>
                                    ))}
                                </div>
                            </FilterGroup>
                            <FilterGroup id="issues" icon="report" title="Проблемы структуры" activeCount={report.issues.length} collapsed={collapsed.has("issues")} onToggle={toggle}>
                                <Flag checked={showIssues} onChange={() => setShowIssues((v) => !v)} label="Показывать сводки" />
                                {report.issues.map((i) => (
                                    <div key={i.kind} className="cleanup-issue">
                                        <span className="cleanup-issue__label">{i.label}</span>
                                        <span className="attribute-finder-flag-count">{i.count}</span>
                                    </div>
                                ))}
                            </FilterGroup>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="attribute-finder-toolbar">
                            <span className="attribute-finder-toolbar__label">Неиспользуемых: {items.length}</span>
                            <div className="attribute-finder-actions">
                                <button
                                    className="btn btn--small"
                                    disabled={items.length === 0}
                                    title="Копировать текущий список в Markdown"
                                    onClick={() => {
                                        const lines = ["# Чистка модели — неиспользуемые элементы", "", `Всего: ${items.length}`, ""];
                                        for (const s of report.sections) {
                                            const group = items.filter((it) => it.section === s.id);
                                            if (!group.length) continue;
                                            lines.push(`## ${s.label} (${group.length})`);
                                            for (const it of group) lines.push(`- \`${it.fqid}\`${it.name && it.name !== it.id ? ` — ${it.name}` : ""}${it.hint ? ` (${it.hint})` : ""}`);
                                            lines.push("");
                                        }
                                        copyToClipboard(lines.join("\n"), "Markdown-список скопирован");
                                    }}
                                >
                                    <MIcon name="description" size="sm" /> Markdown
                                </button>
                                <ExportMenu
                                    rows={items.map((it) => ({
                                        section: sectionLabel(it.section),
                                        fqid: it.fqid,
                                        id: it.id,
                                        name: it.name || "",
                                        domainId: it.domainId,
                                        hint: it.hint,
                                    }))}
                                    columns={[
                                        { key: "section", label: "Секция" },
                                        { key: "fqid", label: "FQID" },
                                        { key: "name", label: "Имя" },
                                        { key: "domainId", label: "Домен" },
                                        { key: "hint", label: "Подсказка" },
                                    ]}
                                    filename="model-cleanup"
                                    title="Чистка модели — неиспользуемые элементы"
                                />
                            </div>
                        </div>
                        <div className="attribute-hits">
                            {showIssues && report.issues.length > 0 && (
                                <div className="cleanup-issues">
                                    {report.issues.map((i) => (
                                        <details key={i.kind} className="cleanup-issue-card">
                                            <summary>
                                                <MIcon name="warning" size="sm" />
                                                <span className="cleanup-issue-card__label">{i.label}</span>
                                                <span className="help-modal__badge">{i.count}</span>
                                            </summary>
                                            <div className="cleanup-issue-card__body">
                                                {i.targets.slice(0, 50).map((t, k) =>
                                                    t.fqid || t.domainId ? (
                                                        <button
                                                            key={k}
                                                            className="cleanup-issue-card__line cleanup-issue-card__line--link"
                                                            title={t.fqid ? `Открыть ${t.fqid} в YAML` : `Открыть схему ${t.domainId}`}
                                                            onClick={() => openYaml(t.fqid || t.domainId!, t.domainId)}
                                                        >
                                                            {t.text}
                                                        </button>
                                                    ) : (
                                                        <div key={k} className="cleanup-issue-card__line">{t.text}</div>
                                                    ),
                                                )}
                                                {i.targets.length > 50 && <div className="cleanup-issue-card__line">…и ещё {i.targets.length - 50}</div>}
                                            </div>
                                        </details>
                                    ))}
                                </div>
                            )}

                            {items.length === 0 && <EmptyState text="Неиспользуемых элементов не найдено — модель в порядке." />}
                            {items.slice(0, limit).map((it, i) => (
                                <div key={`${it.section}-${it.fqid}-${i}`} className="lf-card">
                                    <div className="lf-card__row">
                                        <span className="cleanup-section-badge" title={sectionLabel(it.section)}>
                                            <MIcon name={sectionIcon(it.section)} size="sm" /> {sectionLabel(it.section)}
                                        </span>
                                        <button className="lf-card__id" onClick={() => openYaml(it.fqid, it.domainId)}>{it.id}</button>
                                        {it.name && it.name !== it.id && <span className="lf-card__name">{it.name}</span>}
                                        <span className="lf-card__domain">{it.domainId}</span>
                                    </div>
                                    <div className="lf-card__row lf-card__sides">
                                        <span className="lf-card__match">{it.hint}</span>
                                        <div className="lf-card__actions">
                                            <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(it.fqid)}><MIcon name="content_copy" size="sm" /></button>
                                            <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(it.fqid, it.domainId)}><MIcon name="code" size="sm" /></button>
                                            {CONSTRUCTOR_MAP[it.section] && (
                                                <button className="btn btn--icon btn--small" title="Открыть в конструкторе" onClick={() => openInConstructor(it)}><MIcon name="construction" size="sm" /></button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                            <MoreButton shown={Math.min(limit, items.length)} total={items.length} onMore={() => setLimit((l) => l + 300)} />
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
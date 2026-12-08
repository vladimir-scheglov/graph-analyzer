import React, { useDeferredValue, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { buildCleanupReport, type CleanupItem } from "../../lib/model/model-cleanup";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Flag,
    SearchInput, DomainInput, EmptyState, MoreButton, useOpenYaml, copyToClipboard,
} from "./analysis-ui";

/** Извлечь цель перехода из строки сводки (FQID или домен). */
function cleanupJump(detail: string): { fqid: string; domainId: string } | null {
    const fq = detail.match(/[a-z0-9.-]+\/[A-Za-z0-9_-]+/i);
    if (fq) return { fqid: fq[0], domainId: fq[0].split("/")[0] };
    const dm = detail.match(/^[a-z0-9.-]+\.[a-z]{2,}/i);
    if (dm) return { fqid: dm[0], domainId: dm[0] };
    return null;
}

export function ModelCleanupModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.modelCleanupOpen);
    const setOpen = useGraphStore((s) => s.setModelCleanupOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [domainQuery, setDomainQuery] = useState("");
    const deferredDomain = useDeferredValue(domainQuery);
    const [sections, setSections] = useState<Set<string>>(new Set());
    const [limit, setLimit] = useState(300);
    const [showIssues, setShowIssues] = useState(true);
    const { collapsed, toggle } = useCollapsedGroups();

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
                                                {i.details.slice(0, 50).map((d, k) => {
                                                    const jump = cleanupJump(d);
                                                    return jump ? (
                                                        <button
                                                            key={k}
                                                            className="cleanup-issue-card__line cleanup-issue-card__line--link"
                                                            title="Открыть в YAML"
                                                            onClick={() => openYaml(jump.fqid, jump.domainId)}
                                                        >
                                                            {d}
                                                        </button>
                                                    ) : (
                                                        <div key={k} className="cleanup-issue-card__line">{d}</div>
                                                    );
                                                })}
                                                {i.details.length > 50 && <div className="cleanup-issue-card__line">…и ещё {i.details.length - 50}</div>}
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
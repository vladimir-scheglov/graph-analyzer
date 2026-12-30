import React, { useDeferredValue, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import {
    buildSecurityAudit,
    type SecurityFindingKind,
} from "../../lib/model/security-audit";
import {
    AnalysisShell, FilterGroup, useCollapsedGroups, Chips, Flag,
    SearchInput, DomainInput, EmptyState, MoreButton, useOpenYaml, copyToClipboard,
    ExportMenu,
} from "./analysis-ui";

const KIND_LABEL: Record<SecurityFindingKind, string> = {
    "pii-no-view-rule": "PII без view-правил",
    "action-no-launch-rule": "Действия без launch-правил",
    "unused-permission": "Неиспользуемые разрешения",
};

const KIND_ICON: Record<SecurityFindingKind, string> = {
    "pii-no-view-rule": "shield_lock",
    "action-no-launch-rule": "bolt",
    "unused-permission": "key_off",
};

/**
 * M25: security-audit «PII × доступ» — PII на сущностях без view-ограничений,
 * действия без launch-ограничений, неиспользуемые разрешения.
 */
export function SecurityAuditModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.securityAuditOpen);
    const setOpen = useGraphStore((s) => s.setSecurityAuditOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [domainQuery, setDomainQuery] = useState("");
    const deferredDomain = useDeferredValue(domainQuery);
    const [kinds, setKinds] = useState<Set<string>>(new Set());
    const [onlyProblems, setOnlyProblems] = useState(false);
    const [limit, setLimit] = useState(200);
    const { collapsed, toggle } = useCollapsedGroups();

    const report = useMemo(() => (index ? buildSecurityAudit(index) : null), [index]);

    const kindChips = useMemo(() => {
        if (!report) return [];
        const counts = new Map<string, number>();
        for (const f of report.findings)
            counts.set(f.kind, (counts.get(f.kind) || 0) + 1);
        return (Object.keys(KIND_LABEL) as SecurityFindingKind[])
            .filter((k) => counts.has(k))
            .map((k) => ({ value: KIND_LABEL[k], count: counts.get(k) || 0, active: kinds.has(k) }));
    }, [report, kinds]);

    const filtered = useMemo(() => {
        if (!report) return [];
        const q = deferredQuery.trim().toLowerCase();
        const d = deferredDomain.trim().toLowerCase();
        return report.findings.filter((f) => {
            if (kinds.size > 0 && !kinds.has(f.kind)) return false;
            if (onlyProblems && f.severity === "info") return false;
            if (d && !f.domainId.toLowerCase().includes(d)) return false;
            if (
                q &&
                !f.fqid.toLowerCase().includes(q) &&
                !f.title.toLowerCase().includes(q) &&
                !f.details.toLowerCase().includes(q)
            )
                return false;
            return true;
        });
    }, [report, kinds, onlyProblems, deferredDomain, deferredQuery]);

    const exportRows = useMemo(
        () =>
            filtered.map((f) => ({
                kind: KIND_LABEL[f.kind],
                severity: f.severity,
                fqid: f.fqid,
                domainId: f.domainId,
                details: f.details,
            })),
        [filtered],
    );

    const toggleKind = (label: string) => {
        const kind = (Object.keys(KIND_LABEL) as SecurityFindingKind[]).find(
            (k) => KIND_LABEL[k] === label,
        );
        if (!kind) return;
        setKinds((prev) => {
            const next = new Set(prev);
            if (next.has(kind)) next.delete(kind);
            else next.add(kind);
            return next;
        });
    };

    const openPii = (domainId: string) => {
        const st = useGraphStore.getState();
        close();
        st.setPiiInitialDomain(domainId);
        st.setPiiOpen(true);
    };

    return (
        <AnalysisShell
            open={open}
            onClose={close}
            icon="security"
            title="Security-audit: PII × доступ"
            badge={filtered.length}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && report && (
                <div className="entity-hierarchy-body">
                    <div className="attribute-filters">
                        <SearchInput value={query} onChange={setQuery} placeholder="FQID, описание…" />
                        <div className="entity-catalog-filter-body">
                            <FilterGroup id="domain" icon="folder" title="Домен" activeCount={domainQuery.trim() ? 1 : 0} collapsed={collapsed.has("domain")} onToggle={toggle}>
                                <DomainInput value={domainQuery} onChange={setDomainQuery} />
                            </FilterGroup>
                            <FilterGroup id="kinds" icon="category" title="Вид находки" activeCount={kinds.size} collapsed={collapsed.has("kinds")} onToggle={toggle}>
                                <Chips items={kindChips} onToggle={toggleKind} />
                            </FilterGroup>
                            <FilterGroup id="flags" icon="tune" title="Свойства" activeCount={onlyProblems ? 1 : 0} collapsed={collapsed.has("flags")} onToggle={toggle}>
                                <Flag checked={onlyProblems} onChange={() => setOnlyProblems(!onlyProblems)} label="Только error/warning" />
                            </FilterGroup>
                            <div className="analysis-stats-mini">
                                <span>PII без защиты: {report.stats.piiExposed}</span>
                                <span>Действий без launch: {report.stats.actionsUnrestricted}</span>
                                <span>Неисп. разрешений: {report.stats.unusedPermissions}</span>
                            </div>
                        </div>
                    </div>

                    <div className="attribute-panel">
                        <div className="analysis-toolbar-row">
                            <ExportMenu
                                rows={exportRows}
                                columns={[
                                    { key: "kind", label: "Вид" },
                                    { key: "severity", label: "Severity" },
                                    { key: "fqid", label: "FQID" },
                                    { key: "domainId", label: "Домен" },
                                    { key: "details", label: "Детали" },
                                ]}
                                filename="security-audit"
                                title="Security-audit: PII × доступ"
                            />
                        </div>
                        <div className="attribute-hits">
                            {filtered.length === 0 && (
                                <EmptyState text={report.findings.length === 0 ? "Находок нет — доступы настроены, PII под защитой." : "Ничего не найдено по фильтрам."} />
                            )}
                            {filtered.slice(0, limit).map((f, i) => (
                                <div key={`${f.kind}-${f.fqid}-${i}`} className={"lf-card security-finder security-finder--" + f.severity}>
                                    <div className="lf-card__row">
                                        <span className={"security-finder__sev security-finder__sev--" + f.severity}>
                                            <MIcon name={f.severity === "error" ? "error" : f.severity === "warning" ? "warning" : "info"} size="sm" />
                                        </span>
                                        <button className="lf-card__id" onClick={() => openYaml(f.fqid, f.domainId)} title="Открыть в YAML">
                                            {f.fqid}
                                        </button>
                                        <span className="lf-card__badge">
                                            <MIcon name={KIND_ICON[f.kind]} size="sm" /> {KIND_LABEL[f.kind]}
                                        </span>
                                        <span className="lf-card__domain">{f.domainId}</span>
                                        <div className="lf-card__actions">
                                            <button className="btn btn--icon btn--small" title="Копировать FQID" onClick={() => copyToClipboard(f.fqid)}>
                                                <MIcon name="content_copy" size="sm" />
                                            </button>
                                            {f.kind === "pii-no-view-rule" && (
                                                <button className="btn btn--icon btn--small" title="Открыть PII-атрибуты домена" onClick={() => openPii(f.domainId)}>
                                                    <MIcon name="shield_lock" size="sm" />
                                                </button>
                                            )}
                                            <button className="btn btn--icon btn--small" title="Открыть в YAML" onClick={() => openYaml(f.fqid, f.domainId)}>
                                                <MIcon name="code" size="sm" />
                                            </button>
                                        </div>
                                    </div>
                                    <div className="lf-card__row lf-card__sides">
                                        <span className="lf-card__match">{f.details}</span>
                                    </div>
                                </div>
                            ))}
                            <MoreButton shown={Math.min(limit, filtered.length)} total={filtered.length} onMore={() => setLimit((l) => l + 200)} />
                        </div>
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}

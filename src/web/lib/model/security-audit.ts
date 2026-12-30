import type { ModelIndex } from "../../../shared/model-types";

/**
 * M25: security-audit «PII × доступ».
 * Эвристики:
 *  - PII-атрибуты на сущностях без view-ограничений (accessRules);
 *  - действия без launch-ограничений;
 *  - разрешения (permissions), не используемые ни в одном accessRules.
 */

export type SecurityFindingKind =
    | "pii-no-view-rule"
    | "action-no-launch-rule"
    | "unused-permission";

export interface SecurityFinding {
    kind: SecurityFindingKind;
    severity: "error" | "warning" | "info";
    title: string;
    /** FQID сущности/действия/разрешения для перехода. */
    fqid: string;
    domainId: string;
    details: string;
}

export interface SecurityAuditReport {
    findings: SecurityFinding[];
    stats: {
        piiExposed: number;
        actionsUnrestricted: number;
        unusedPermissions: number;
    };
}

const SEV_RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function buildSecurityAudit(index: ModelIndex): SecurityAuditReport {
    const rules = index.accessRules || [];
    const entityViewCovered = new Set<string>();
    const actionLaunchCovered = new Set<string>();
    const usedPermissions = new Set<string>();
    let anyEntityView = false;
    let anyActionLaunch = false;

    for (const r of rules) {
        for (const items of [r.create, r.delete, r.edit, r.view, r.launch]) {
            for (const it of items || []) {
                if (it.kind === "permission" && it.permission)
                    usedPermissions.add(`${r.domainId}/${it.permission}`.toLowerCase());
            }
        }
        if (r.view && r.view.length > 0) {
            if (r.target === "any_entity") anyEntityView = true;
            else if (r.target === "entity" && r.entity)
                entityViewCovered.add(r.entity.toLowerCase());
        }
        if (r.launch && r.launch.length > 0) {
            if (r.target === "any_action") anyActionLaunch = true;
            else if (r.target === "action" && r.actionId)
                actionLaunchCovered.add(`${r.domainId}/${r.actionId}`.toLowerCase());
        }
    }

    const findings: SecurityFinding[] = [];

    // ── PII на сущностях без view-ограничений ──
    const piiByEntity = new Map<string, { sev: number; attrs: string[]; count: number }>();
    for (const h of index.pii?.hits || []) {
        const key = h.entityFqid.toLowerCase();
        const e = piiByEntity.get(key) || { sev: 0, attrs: [], count: 0 };
        e.sev = Math.max(e.sev, SEV_RANK[h.severity] || 0);
        e.count++;
        if (e.attrs.length < 6) e.attrs.push(h.attributeId);
        piiByEntity.set(key, e);
    }
    let piiExposed = 0;
    if (!anyEntityView) {
        for (const [fqid, e] of piiByEntity) {
            if (entityViewCovered.has(fqid)) continue;
            piiExposed++;
            findings.push({
                kind: "pii-no-view-rule",
                severity: e.sev >= 3 ? "error" : "warning",
                title: "PII без view-ограничений",
                fqid,
                domainId: fqid.split("/")[0],
                details:
                    `${e.count} PII-атрибут${e.count === 1 ? "" : "ов"} (${e.attrs.join(", ")}${e.count > 6 ? ", …" : ""}) — ` +
                    `нет accessRules target: entity с scope view`,
            });
        }
    }

    // ── Действия без launch-ограничений ──
    let actionsUnrestricted = 0;
    if (!anyActionLaunch) {
        for (const a of index.actions || []) {
            const key = `${a.domainId}/${a.id}`.toLowerCase();
            if (actionLaunchCovered.has(key)) continue;
            actionsUnrestricted++;
            findings.push({
                kind: "action-no-launch-rule",
                severity: "info",
                title: "Действие без launch-ограничений",
                fqid: `${a.domainId}/${a.id}`,
                domainId: a.domainId,
                details: `${a.type || "action"}${a.name ? ` · ${a.name}` : ""} — нет accessRules target: action с scope launch`,
            });
        }
    }

    // ── Неиспользуемые разрешения ──
    let unusedPermissions = 0;
    for (const p of index.permissions || []) {
        const key = `${p.domainId}/${p.id}`.toLowerCase();
        if (usedPermissions.has(key)) continue;
        unusedPermissions++;
        findings.push({
            kind: "unused-permission",
            severity: "info",
            title: "Разрешение не используется",
            fqid: `${p.domainId}/${p.id}`,
            domainId: p.domainId,
            details: `${p.name || p.id} — не упомянуто ни в одном accessRules (kind: permission)`,
        });
    }

    const sevOrder = { error: 0, warning: 1, info: 2 };
    findings.sort(
        (a, b) =>
            sevOrder[a.severity] - sevOrder[b.severity] ||
            a.domainId.localeCompare(b.domainId) ||
            a.fqid.localeCompare(b.fqid),
    );

    return { findings, stats: { piiExposed, actionsUnrestricted, unusedPermissions } };
}

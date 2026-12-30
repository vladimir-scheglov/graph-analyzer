import type { RFNode } from "./types";
import type { EntityRecord } from "../../shared/model-types";

export interface SidebarDomainHit {
    nodeId: string;
    domainId: string;
    name: string;
}
export interface SidebarEntityHit {
    fqid: string;
    entityId: string;
    name: string;
    domainId: string;
}
export interface SidebarTagHit {
    tag: string;
    count: number;
}
export interface SidebarSearchResult {
    domains: SidebarDomainHit[];
    entities: SidebarEntityHit[];
    tags: SidebarTagHit[];
}

const EMPTY: SidebarSearchResult = { domains: [], entities: [], tags: [] };

/**
 * Умный поиск sidebar по доменам, сущностям и тегам.
 * Ранжирование: сначала совпадения с начала строки, затем по алфавиту.
 */
export function searchSidebarModel(
    query: string,
    nodes: RFNode[],
    entitiesByFqid: Record<string, EntityRecord> | null | undefined,
): SidebarSearchResult {
    const q = query.trim().toLowerCase();
    if (!q) return EMPTY;

    const rank = (a: string, b: string): number => {
        const as = a.toLowerCase().startsWith(q) ? 0 : 1;
        const bs = b.toLowerCase().startsWith(q) ? 0 : 1;
        return as - bs || a.localeCompare(b);
    };

    const domains: SidebarDomainHit[] = nodes
        .filter((n) => n.data.nodeType === "domain")
        .filter(
            (n) =>
                n.data.domainId.toLowerCase().includes(q) ||
                (n.data.name || "").toLowerCase().includes(q),
        )
        .map((n) => ({
            nodeId: n.id,
            domainId: n.data.domainId,
            name: n.data.name || "",
        }))
        .sort((a, b) => rank(a.domainId, b.domainId))
        .slice(0, 8);

    const entities: SidebarEntityHit[] = [];
    if (entitiesByFqid) {
        for (const e of Object.values(entitiesByFqid)) {
            if (
                e.entityId.toLowerCase().includes(q) ||
                (e.name || "").toLowerCase().includes(q) ||
                e.fqid.includes(q)
            ) {
                entities.push({
                    fqid: e.fqid,
                    entityId: e.entityId,
                    name: e.name || "",
                    domainId: e.domainId,
                });
            }
        }
        entities.sort((a, b) => rank(a.entityId, b.entityId));
        entities.splice(8);
    }

    const tagCounts = new Map<string, number>();
    for (const n of nodes) {
        for (const t of n.data.tags || []) {
            const tag = String(t);
            if (tag.toLowerCase().includes(q))
                tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
        }
    }
    const tags: SidebarTagHit[] = Array.from(tagCounts.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
        .slice(0, 6);

    return { domains, entities, tags };
}

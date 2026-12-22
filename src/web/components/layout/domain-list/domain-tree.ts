import type { EnrichedDomain } from "./types";

/**
 * Дерево доменов по идентификаторам. Идентификаторы R-Vision имеют обратную
 * DNS-иерархию: `716p.risk.sgrc.rvision.ru` — специфичное имя слева, общий
 * суффикс справа. Корень дерева — правый сегмент (`ru`).
 *
 * Домен — ВСЕГДА лист внутри каталога своего префикса (идентификатор без
 * последнего сегмента): `audit.sgrc.rvision.ru` — лист в каталоге `sgrc`,
 * а `settings.audit.sgrc.rvision.ru` — лист в каталоге `audit` (дочернем
 * относительно sgrc). Цепочки каталогов с единственным дочерним каталогом и
 * без доменов схлопываются в один узел (`ru`→`rvision`→`sgrc` ⇒ `sgrc.rvision.ru`).
 */
export interface DomainTreeNode {
    segment: string;
    /** Отображаемая метка (для схлопнутых цепочек — составной суффикс). */
    label: string;
    path: string;
    children: DomainTreeNode[];
    domains: EnrichedDomain[];
    count: number;
}

export function buildDomainTree(domains: EnrichedDomain[]): DomainTreeNode[] {
    const root: DomainTreeNode = { segment: "", label: "", path: "", children: [], domains: [], count: 0 };
    const mkNode = (segment: string, path: string): DomainTreeNode => ({
        segment, label: segment, path, children: [], domains: [], count: 0,
    });
    for (const d of domains) {
        const segs = (d.domainId || "").split(".").filter(Boolean).reverse();
        if (!segs.length) continue;
        // Домен крепится к каталогу префикса (без последнего сегмента).
        const prefix = segs.length > 1 ? segs.slice(0, -1) : segs;
        let node = root;
        let path = "";
        for (const seg of prefix) {
            path = path ? `${path}/${seg}` : seg;
            let child = node.children.find((c) => c.segment === seg);
            if (!child) {
                child = mkNode(seg, path);
                node.children.push(child);
            }
            node = child;
        }
        node.domains.push(d);
    }

    const finalize = (node: DomainTreeNode): number => {
        node.children.sort((a, b) => a.segment.localeCompare(b.segment));
        node.domains.sort((a, b) => a.domainId.localeCompare(b.domainId));
        let c = node.domains.length;
        for (const ch of node.children) c += finalize(ch);
        node.count = c;
        return c;
    };
    for (const ch of root.children) finalize(ch);

    // Схлопывание: каталог без доменов с единственным дочерним каталогом
    // объединяется с ним в один узел с составной меткой-суффиксом.
    const collapse = (node: DomainTreeNode): DomainTreeNode => {
        const segs = [node.segment];
        let cur = node;
        while (cur.domains.length === 0 && cur.children.length === 1) {
            cur = cur.children[0];
            segs.push(cur.segment);
        }
        return {
            segment: segs.join("/"),
            label: segs.slice().reverse().join("."),
            path: cur.path,
            children: cur.children.map(collapse),
            domains: cur.domains,
            count: cur.count,
        };
    };
    return root.children.map(collapse);
}

/**
 * Домены в порядке обхода дерева (для клавиатурной навигации): сначала
 * дочерние каталоги, затем домены-листья узла.
 */
export function flattenDomainTree(nodes: DomainTreeNode[]): EnrichedDomain[] {
    const out: EnrichedDomain[] = [];
    const walk = (node: DomainTreeNode) => {
        for (const ch of node.children) walk(ch);
        for (const d of node.domains) out.push(d);
    };
    for (const n of nodes) walk(n);
    return out;
}

/**
 * Неймспейс домена — общий суффикс идентификатора (без специфичного первого
 * сегмента). `audit.sgrc.rvision.ru` → `sgrc.rvision.ru`.
 */
export function domainNamespace(domainId: string): string {
    const parts = (domainId || "").split(".").filter(Boolean);
    return parts.slice(1).join(".") || domainId;
}

import React, { useMemo, useState } from 'react';
import { useGraphStore } from '../../../state/useGraphStore';
import { useNavigation } from '../../../hooks/useNavigation';
import { MIcon } from '../../common/MIcon';
import { Section } from '../Section';
import { buildDomainTree, type DomainTreeNode } from '../domain-list/domain-tree';
import type { EnrichedDomain } from '../domain-list/types';
import type { RFNode } from '../../../lib/types';

/**
 * Секция «Домены»: быстрая навигация — недавние домены, поиск и дерево
 * идентификаторов (обратная DNS-иерархия). Клик → переход к домену.
 */
export function DomainNavSection() {
    const nodes = useGraphStore((s) => s.nodes);
    const recentDomains = useGraphStore((s) => s.recentDomains);
    const bookmarks = useGraphStore((s) => s.bookmarks);
    const validationResults = useGraphStore((s) => s.validationResults);
    const { goto } = useNavigation();

    const [query, setQuery] = useState('');
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

    const domainNodes = useMemo(
        () => nodes.filter((n) => n.data.nodeType === 'domain'),
        [nodes],
    );
    const byId = useMemo(
        () => new Map(domainNodes.map((n) => [n.data.domainId.toLowerCase(), n])),
        [domainNodes],
    );
    // buildDomainTree использует только domainId — лёгкая проекция без enrich.
    const tree = useMemo(
        () => buildDomainTree(domainNodes.map((n) => ({ domainId: n.data.domainId } as EnrichedDomain))),
        [domainNodes],
    );

    const q = query.trim().toLowerCase();
    const filtered = useMemo(() => {
        if (!q) return [];
        return domainNodes
            .filter(
                (n) =>
                    n.data.domainId.toLowerCase().includes(q) ||
                    (n.data.name || '').toLowerCase().includes(q),
            )
            .sort((a, b) => a.data.domainId.localeCompare(b.data.domainId))
            .slice(0, 30);
    }, [domainNodes, q]);

    const recent = useMemo(
        () =>
            recentDomains
                .map((r) => byId.get(r.domainId.toLowerCase()))
                .filter((n): n is RFNode => !!n)
                .slice(0, 6),
        [recentDomains, byId],
    );

    const isInvalid = (domainId: string): boolean =>
        validationResults?.get(domainId)?.status === 'invalid';

    const toggle = (path: string) =>
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(path)) next.delete(path);
            else next.add(path);
            return next;
        });

    const leaf = (n: RFNode, indent: number) => (
        <button
            key={n.id}
            type="button"
            className="dnav-leaf"
            style={{ paddingLeft: indent }}
            onClick={() => goto(n.data.domainId)}
            title={`${n.data.name || n.data.domainId}\n${n.data.domainId}`}
        >
            <MIcon name="description" size="sm" />
            <span className="dnav-leaf__id">{n.data.domainId}</span>
            {isInvalid(n.data.domainId) && (
                <span className="dnav-leaf__dot dnav-leaf__dot--bad" title="Невалидная схема" />
            )}
            {bookmarks.has(n.id) && (
                <MIcon name="star" size="sm" className="dnav-leaf__star" fill />
            )}
        </button>
    );

    const renderNode = (node: DomainTreeNode, depth: number): React.ReactNode => {
        const isCollapsed = collapsed.has(node.path);
        const indent = depth * 14;
        return (
            <div key={node.path}>
                <button
                    type="button"
                    className="domain-tree__node"
                    style={{ paddingLeft: indent + 6 }}
                    onClick={() => toggle(node.path)}
                    title={isCollapsed ? 'Развернуть' : 'Свернуть'}
                >
                    <MIcon name={isCollapsed ? 'chevron_right' : 'expand_more'} size="sm" />
                    <MIcon name={isCollapsed ? 'folder' : 'folder_open'} size="sm" />
                    <code className="domain-tree__segment">{node.label}</code>
                    <span className="domain-tree__count">{node.count}</span>
                </button>
                {!isCollapsed && (
                    <>
                        {node.children.map((ch) => renderNode(ch, depth + 1))}
                        {node.domains.map((d) => {
                            const n = byId.get(d.domainId.toLowerCase());
                            return n ? leaf(n, indent + 20) : null;
                        })}
                    </>
                )}
            </div>
        );
    };

    if (domainNodes.length === 0) return null;

    return (
        <Section id="domains" title="Домены" icon="folder" badge={domainNodes.length}>
            <div className="dnav">
                <div className="dnav__search">
                    <MIcon name="search" size="sm" />
                    <input
                        type="text"
                        placeholder="Поиск домена…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        spellCheck={false}
                    />
                    {query && (
                        <button className="dnav__search-clear" onClick={() => setQuery('')} title="Очистить">
                            ✕
                        </button>
                    )}
                </div>

                {q ? (
                    <div className="dnav__results">
                        {filtered.length === 0 && (
                            <div className="rank-empty">Ничего не найдено</div>
                        )}
                        {filtered.map((n) => leaf(n, 6))}
                    </div>
                ) : (
                    <>
                        {recent.length > 0 && (
                            <div className="dnav__recent">
                                <div className="dnav__label">Недавние</div>
                                {recent.map((n) => leaf(n, 6))}
                            </div>
                        )}
                        <div className="dnav__label">Все домены</div>
                        <div className="dnav-tree">{tree.map((n) => renderNode(n, 0))}</div>
                    </>
                )}

                <button
                    type="button"
                    className="dnav__open-list"
                    onClick={() => useGraphStore.getState().setViewMode('list')}
                    title="Открыть полный список доменов с фильтрами"
                >
                    <MIcon name="table_rows" size="sm" />
                    Список доменов
                </button>
            </div>
        </Section>
    );
}

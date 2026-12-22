import { useState } from "react";
import { MIcon } from "../../common/MIcon";
import { DomainListRow } from "./DomainListRow";
import type { EnrichedDomain } from "./types";
import type { DomainTreeNode } from "./domain-tree";

interface DomainTreeViewProps {
    nodes: DomainTreeNode[];
    panelNodeId: string | null;
    focusedId: string | null;
    compact: boolean;
    onSelect: (d: EnrichedDomain) => void;
}

/**
 * Древовидное представление доменов по идентификаторам (обратная DNS-иерархия).
 * Каждый узел — каталог-неймспейс; домены — всегда листья внутри каталога
 * своего префикса. Дочерние каталоги идут выше доменов-листьев.
 */
export function DomainTreeView({ nodes, panelNodeId, focusedId, compact, onSelect }: DomainTreeViewProps) {
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const toggle = (path: string) =>
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(path)) next.delete(path);
            else next.add(path);
            return next;
        });

    const renderRow = (d: EnrichedDomain, indent: number) => (
        <div key={d.node.id} style={{ paddingLeft: indent }}>
            <DomainListRow
                domain={d}
                isActive={panelNodeId === d.node.id}
                isFocused={focusedId === d.node.id}
                compact={compact}
                onSelect={() => onSelect(d)}
            />
        </div>
    );

    const renderNode = (node: DomainTreeNode, depth: number) => {
        const isCollapsed = collapsed.has(node.path);
        const indent = depth * 18;
        return (
            <div key={node.path} className="domain-tree__branch">
                <button
                    type="button"
                    className="domain-tree__node"
                    style={{ paddingLeft: indent + 8 }}
                    onClick={() => toggle(node.path)}
                    title={isCollapsed ? "Развернуть" : "Свернуть"}
                >
                    <MIcon name={isCollapsed ? "chevron_right" : "expand_more"} size="sm" />
                    <MIcon name={isCollapsed ? "folder" : "folder_open"} size="sm" />
                    <code className="domain-tree__segment">{node.label}</code>
                    <span className="domain-tree__count">{node.count}</span>
                </button>
                {!isCollapsed && (
                    <>
                        {node.children.map((ch) => renderNode(ch, depth + 1))}
                        {node.domains.map((d) => renderRow(d, indent + 18))}
                    </>
                )}
            </div>
        );
    };

    return <div className="domain-tree">{nodes.map((n) => renderNode(n, 0))}</div>;
}

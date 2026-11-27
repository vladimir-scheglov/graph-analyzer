import { useMemo, useState, type FC } from 'react';
import { Highlight } from '../../ui/search';
import { GRAPH_COLOR_HEX } from './entity-utils';
import { cx, IssueBadge } from './ui';
import { isDescendantOf, type EntityTreeNode } from './entity-tree';

interface Props {
    rows: EntityTreeNode[];
    byKey: Map<string, EntityTreeNode>;
    parentOf: Map<string, string | null>;
    keep: Set<string> | null;
    collapsed: Set<string>;
    forcedOpen: Set<string>;
    onToggle: (key: string) => void;
    selectedId: string | null;
    onSelect: (id: string) => void;
    issueCounts: Map<string, { errors: number; warnings: number }>;
    draftIds: Set<string>;
    registerRef: (id: string, el: HTMLButtonElement | null) => void;
    onReparent: (entityId: string, parentRef: string | null, parentLabel: string) => void;
    /** Текст поискового запроса для подсветки совпадений. */
    highlight?: string;
    /** Плотный режим: только идентификатор, без цветной точки, крупный шеврон. */
    compact?: boolean;
}

const accentOf = (node: EntityTreeNode): string => {
    if (node.external) return 'var(--ent-faint)';
    const e = node.entity!;
    if (e.graphView?.iconColor) return GRAPH_COLOR_HEX[e.graphView.iconColor] ?? 'var(--ent-primary)';
    if (e.kind === 'abstract') return 'var(--ent-violet)';
    if (e.kind === 'static') return 'var(--ent-teal)';
    return 'var(--ent-primary)';
};

/** Если имени нет, name === id — показываем FQID, чтобы не дублировать строку. */
const secondaryOf = (node: EntityTreeNode): string =>
    (node.name === node.id ? node.fqid : node.id);

export const EntityTree: FC<Props> = ({
    rows, byKey, parentOf, keep, collapsed, forcedOpen, onToggle,
    selectedId, onSelect, issueCounts, draftIds, registerRef, onReparent,
    highlight = '', compact = false,
}) => {
    const [dragKey, setDragKey] = useState<string | null>(null);
    const [overKey, setOverKey] = useState<string | null>(null);
    const [overRoot, setOverRoot] = useState(false);

    const childCount = useMemo(() => {
        const map = new Map<string, number>();
        for (const [key, node] of byKey) {
            map.set(key, keep ? node.children.filter((c) => keep.has(c.key)).length : node.children.length);
        }
        return map;
    }, [byKey, keep]);

    const dropState = (target: EntityTreeNode): 'ok' | 'bad' | 'same' => {
        if (!dragKey) return 'bad';
        if (target.key === dragKey) return 'bad';
        if (isDescendantOf(target.key, dragKey, parentOf)) return 'bad';
        if ((parentOf.get(dragKey) ?? null) === target.key) return 'same';
        return 'ok';
    };

    const finish = () => { setDragKey(null); setOverKey(null); setOverRoot(false); };

    const dropOn = (target: EntityTreeNode) => {
        const state = dropState(target);
        const source = dragKey ? byKey.get(dragKey) : null;
        finish();
        if (!source?.entity || state !== 'ok') return;
        onReparent(source.entity.id, target.external ? target.fqid : target.id, target.name);
    };

    const dropOnRoot = () => {
        const source = dragKey ? byKey.get(dragKey) : null;
        const had = dragKey ? !!parentOf.get(dragKey) : false;
        finish();
        if (!source?.entity || !had) return;
        onReparent(source.entity.id, null, '— без родителя —');
    };

    return (
        <div className={cx('ent-tree', compact && 'ent-tree--compact')}>
            {dragKey && (
                <div
                    className={cx('ent-tree__rootdrop', overRoot && 'ent-tree__rootdrop--on')}
                    onDragOver={(e) => { e.preventDefault(); setOverRoot(true); setOverKey(null); }}
                    onDragLeave={() => setOverRoot(false)}
                    onDrop={(e) => { e.preventDefault(); dropOnRoot(); }}
                >
                    ↥ Отпустите здесь, чтобы убрать наследование
                </div>
            )}

            {rows.map((node) => {
                const kids = childCount.get(node.key) ?? 0;
                const open = kids > 0 && (forcedOpen.has(node.key) || !collapsed.has(node.key));
                const selected = !node.external && node.id === selectedId;
                const iss = node.entity ? issueCounts.get(node.entity.id) : undefined;
                const state = dragKey ? dropState(node) : null;
                const idText = compact ? node.id : secondaryOf(node);
                const fullTitle = `${node.name}\n${node.fqid}`;

                return (
                    <div
                        key={node.key}
                        className={cx(
                            'ent-tree__row',
                            selected && 'ent-tree__row--selected',
                            node.external && 'ent-tree__row--external',
                            dragKey === node.key && 'ent-tree__row--dragging',
                            overKey === node.key && state === 'ok' && 'ent-tree__row--drop',
                            overKey === node.key && state === 'bad' && 'ent-tree__row--forbidden',
                            overKey === node.key && state === 'same' && 'ent-tree__row--same',
                        )}
                        style={{ ['--depth' as never]: node.depth, ['--node-accent' as never]: accentOf(node) }}
                        draggable={!node.external}
                        onDragStart={(e) => {
                            if (node.external) return;
                            setDragKey(node.key);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', node.id);
                        }}
                        onDragEnd={finish}
                        onDragOver={(e) => {
                            if (!dragKey) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = dropState(node) === 'ok' ? 'move' : 'none';
                            setOverRoot(false);
                            if (overKey !== node.key) setOverKey(node.key);
                        }}
                        onDragLeave={() => { if (overKey === node.key) setOverKey(null); }}
                        onDrop={(e) => { e.preventDefault(); dropOn(node); }}
                        title={node.external
                            ? `${node.fqid} — сущность домена ${node.domain}${node.missing ? ' (нет в модели)' : ''}`
                            : `${node.name}\n${node.fqid}${node.circular ? '\n⚠ цикл наследования' : ''}`}
                    >
                        <span className="ent-tree__guides" aria-hidden="true" />

                        <button
                            type="button"
                            className={cx('ent-tree__chev', kids === 0 && 'ent-tree__chev--empty')}
                            tabIndex={kids > 0 ? 0 : -1}
                            aria-label={open ? 'Свернуть' : 'Развернуть'}
                            aria-expanded={kids > 0 ? open : undefined}
                            onClick={(e) => { e.stopPropagation(); if (kids > 0) onToggle(node.key); }}
                        >{kids > 0 ? (open ? '▾' : '▸') : ''}</button>

                        {node.external ? (
                            <span className="ent-tree__main ent-tree__main--static" title={fullTitle}>
                                {!compact && (
                                    <span className="ent-tree__name"><Highlight text={node.name} query={highlight} /></span>
                                )}
                                <span className="ent-tree__id"><Highlight text={idText} query={highlight} /></span>
                            </span>
                        ) : (
                            <button
                                type="button"
                                ref={(el) => registerRef(node.id, el)}
                                className="ent-tree__main"
                                title={fullTitle}
                                onClick={() => onSelect(node.id)}
                            >
                                {!compact && (
                                    <span className="ent-tree__name"><Highlight text={node.name} query={highlight} /></span>
                                )}
                                <span className="ent-tree__id"><Highlight text={idText} query={highlight} /></span>
                            </button>
                        )}

                        <span className="ent-tree__meta">
                            {node.circular && (
                                <span className="ent-tree__flag ent-tree__flag--bad" title="Цикл наследования — узел поднят в корень">↻</span>
                            )}
                            {node.missing && (
                                <span className="ent-tree__flag" title="Сущность не найдена в модели инсталляции">⚠</span>
                            )}
                            {node.external ? (
                                <span className="ent-tree__domain" title={`Домен ${node.domain}`}>{node.domain}</span>
                            ) : (
                                <>
                                    <IssueBadge errors={iss?.errors ?? 0} warnings={iss?.warnings ?? 0} />
                                    {draftIds.has(node.id) && (
                                        <span className="ent-tree__draft" title="Нет в опубликованной модели">●</span>
                                    )}
                                    <span className="ent-tree__count" title="Атрибутов">{node.entity!.attributes.length}</span>
                                </>
                            )}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};
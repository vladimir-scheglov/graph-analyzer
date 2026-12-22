import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { cx, EmptyState } from '../entities/ui';
import { entityAttributes, fqidOf, shortRef } from '../actions/action-model';
import { resolveTree, allNodes, type ResolvedTreeNode } from '../trees/tree-model';
import { sampleValue } from '../trees/tree-view-generator';
import { CardPreviewDrawer, resolveCardTargets, type CardTarget } from './CardPreviewDrawer';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const low = (v: unknown): string => str(v).trim().toLowerCase();

interface Props { viewId: string; raw: any; modelIndex?: any; schemaOverride?: any }

interface FlatNode { node: ResolvedTreeNode; label: string }

/** Живой предпросмотр дерева «как в системе»: иерархия с отступами и раскрытием
 *  узлов, колонки с демо-данными, клик по строке открывает карточку справа. */
export const TreePreview: FC<Props> = ({ viewId, raw, modelIndex, schemaOverride }) => {
    const storeSchema = useEditorStore((s) => s.schema);
    const schema = schemaOverride ?? storeSchema;
    const revision = useEditorStore((s) => (s as any).revision ?? 0);
    const [seed] = useState(1);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [inited, setInited] = useState(false);
    const [targets, setTargets] = useState<CardTarget[] | null>(null);

    const treeId = str(raw?.source?.tree) || str(raw?.tree);
    const tree = useMemo(() => arr(schema.trees).find((t: any) => str(t?.id) === treeId) ?? null, [schema, treeId]);
    const root = useMemo(() => (tree ? resolveTree(schema, modelIndex, tree) : null), [schema, modelIndex, tree, revision]);

    // Раскрыть все уровни по умолчанию (виден последний уровень иерархии).
    useEffect(() => {
        if (!root || inited) return;
        const set = new Set<string>();
        const walk = (n: ResolvedTreeNode) => { if (n.children.length) set.add(n.key); n.children.forEach(walk); };
        walk(root);
        setExpanded(set);
        setInited(true);
    }, [root, inited]);

    const columns = arr(raw?.table?.columns).filter((c: any) => c?.layout?.visible !== false && !c?.automatic);
    const restCols = columns.slice(1);
    const selection = raw?.table?.selection !== false;
    const paging = raw?.table?.paging;
    const panelWidgets = arr(raw?.actionPanel).map((p: any) => (typeof p === 'string' ? p : str(p?.widget)));
    const tableActionIds = useMemo(() => {
        const ids: string[] = [];
        for (const a of arr(raw?.table?.actions)) { if (a?.action) ids.push(str(a.action)); for (const m of arr(a?.menu)) if (m?.action) ids.push(str(m.action)); }
        return [...new Set(ids)];
    }, [raw]);

    const flat = useMemo<FlatNode[]>(() => {
        if (!root) return [];
        const out: FlatNode[] = [];
        const walk = (n: ResolvedTreeNode) => {
            const label = String(sampleValue(schema, 'String', 'name', `${n.key}:${seed}`));
            out.push({ node: n, label: `${n.entityName} · ${label}` });
            if (expanded.has(n.key)) n.children.forEach(walk);
        };
        walk(root);
        return out;
    }, [root, expanded, schema, seed]);

    const attrCache = useMemo(() => {
        const m = new Map<string, Map<string, any>>();
        for (const f of flat) {
            const fq = f.node.entityFqid;
            if (!m.has(fq)) m.set(fq, new Map(entityAttributes(schema, modelIndex, fq).map((a: any) => [low(a.id), a])));
        }
        return m;
    }, [flat, schema, modelIndex]);

    const splitted = str(raw?.variant) === 'splitted';
    const rootSearching = useMemo(() => {
        if (!root) return false;
        const re = arr(schema.entities).find((e: any) => fqidOf(schema, str(e?.id)) === root.entityFqid);
        return arr(re?.searching).length > 0;
    }, [schema, root]);
    const leaf = useMemo(() => (root ? allNodes(root).find((n) => n.isLeaf) ?? root : null), [root]);
    const leafAttrs = useMemo(() => (leaf ? entityAttributes(schema, modelIndex, leaf.entityFqid).filter((a: any) => !a.system).slice(0, 4) : []), [schema, modelIndex, leaf]);
    const leafRows = useMemo(() => {
        if (!leaf) return [];
        const out: Array<Record<string, string>> = [];
        for (let r = 0; r < 6; r++) {
            const row: Record<string, string> = {};
            for (const a of leafAttrs) row[a.id] = String(sampleValue(schema, a.dataType, a.id, `${leaf.key}:${r}:${seed}`));
            out.push(row);
        }
        return out;
    }, [leaf, leafAttrs, schema, seed]);

    if (!raw) return <EmptyState icon="▤" title="Представление не найдено" />;
    if (!root) return <EmptyState icon="⌸" title="Дерево не найдено" hint="У представления не задано дерево (source.tree)." />;

    const toggle = (key: string) => setExpanded((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
    const openRow = (n: ResolvedTreeNode) => {
        const t = resolveCardTargets(schema, n.entityRef || shortRef(n.entityFqid), tableActionIds);
        setTargets(t);
    };
    const actionName = (ref: string): string => {
        const a = arr(schema.actions).find((x: any) => str(x?.id) === ref);
        return str(a?.name)?.split(':')[0] || shortRef(ref);
    };

    return (
        <div className={cx('lp', targets && 'lp--split')}>
            <div className="lp__main">
                <div className="lp__toolbar">
                    <span className="ent-hint">Предпросмотр дерева «{str(raw?.label) || viewId}» · {flat.length} узлов</span>
                </div>
                <div className={cx('lp__frames', splitted && 'lp__frames--split')}>
                <div className="lp__frame">
                    <div className="lp__bar">
                        {panelWidgets.length ? panelWidgets.map((w, i) => <span key={`${w}:${i}`} className="lp__btn">{actionName(w)}</span>) : <span className="lp__hint">Экшен-панель пуста</span>}
                        {rootSearching && <input className="ent-input lp__actionsearch" placeholder="⌕ Поиск…" readOnly tabIndex={-1} />}
                    </div>
                    <div className="lp__tablewrap">
                        <table className="lp__table">
                            <thead>
                                <tr>
                                    {selection && <th className="lp__sel" />}
                                    <th>{str(columns[0]?.label) || 'Наименование'}</th>
                                    {restCols.map((c: any) => <th key={str(c?.id)}>{str(c?.label) || str(c?.attribute) || str(c?.id)}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {flat.map(({ node, label }) => (
                                    <tr key={node.key} className={cx(tableActionIds.length > 0 && 'lp__row--click')} onClick={() => openRow(node)}>
                                        {selection && <td className="lp__sel" onClick={(e) => e.stopPropagation()}><input type="checkbox" readOnly checked={false} /></td>}
                                        <td>
                                            <span className="lp__tree" style={{ paddingLeft: node.depth * 18 }}>
                                                <span className="lp__grip" title="Перетаскивание">＝</span>
                                                {node.children.length ? (
                                                    <button className="lp__expander" onClick={(e) => { e.stopPropagation(); toggle(node.key); }} title={expanded.has(node.key) ? 'Свернуть' : 'Развернуть'}>
                                                        {expanded.has(node.key) ? '⊟' : '⊞'}
                                                    </button>
                                                ) : <span className="lp__expander lp__expander--leaf" />}
                                                <span className="lp__treelabel">{label}</span>
                                            </span>
                                        </td>
                                        {restCols.map((c: any) => {
                                            const aid = str(c?.attribute);
                                            const a = attrCache.get(node.entityFqid)?.get(low(aid));
                                            return <td key={str(c?.id)}>{String(sampleValue(schema, a?.dataType ?? 'String', aid || str(c?.id), `${node.key}:${seed}`))}</td>;
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="lp__foot">
                        <span className="lp__hint">Всего записей: 86</span>
                        {paging && <span className="lp__hint">стр. 1 из 9 · {str(paging?.defaultSize ?? paging?.sizes?.[0])} на странице</span>}
                        <span className="lp__hint">{tableActionIds.length ? 'клик по строке → карточка' : 'клик по строке: карточка не настроена'}</span>
                    </div>
                </div>
                {splitted && leaf && (
                    <div className="lp__frame">
                        <div className="lp__bar"><span className="lp__hint">Каталог · {leaf.entityName}</span></div>
                        <div className="lp__tablewrap">
                            <table className="lp__table">
                                <thead><tr>{leafAttrs.map((a: any) => <th key={a.id}>{a.name || a.id}</th>)}</tr></thead>
                                <tbody>
                                    {leafRows.map((row, r) => <tr key={r}>{leafAttrs.map((a: any) => <td key={a.id}>{row[a.id]}</td>)}</tr>)}
                                </tbody>
                            </table>
                        </div>
                        <div className="lp__foot"><span className="lp__hint">Листовой узел: {leaf.entityName}</span></div>
                    </div>
                )}
                </div>
            </div>
            {targets && <CardPreviewDrawer targets={targets} onClose={() => setTargets(null)} modelIndex={modelIndex} />}
        </div>
    );
};
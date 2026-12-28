import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { cx, EmptyState } from '../entities/ui';
import { entityAttributes, fqidOf, isSystemAttr, shortRef } from '../actions/action-model';
import { sampleValue } from '../trees/tree-view-generator';
import { CardPreviewDrawer, resolveCardTargets } from './CardPreviewDrawer';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const low = (v: unknown): string => str(v).trim().toLowerCase();
const numOr = (v: unknown): number | undefined => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : undefined; };

interface Props { viewId: string; raw: any; modelIndex?: any; schemaOverride?: any; mixinIds?: Set<string> }

/** Живой предпросмотр списка «как в системе»: экшен-панель, фильтр-бар, таблица
 *  с демо-данными по dataType и шириной колонок, сортировка, выделение, paging.
 *  Клик по строке открывает справа карточку из экшенов таблицы. */
export const ListPreview: FC<Props> = ({ viewId, raw, modelIndex, schemaOverride, mixinIds }) => {
    const storeSchema = useEditorStore((s) => s.schema);
    const schema = schemaOverride ?? storeSchema;
    const isMixinId = (ref: unknown) => !!mixinIds?.size && mixinIds.has(low(str(ref)));
    const revision = useEditorStore((s) => (s as any).revision ?? 0);
    const [seed] = useState(1);
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [drawer, setDrawer] = useState(false);
    const [sort, setSort] = useState<{ col: string; dir: 'asc' | 'desc' } | null>(null);

    const entityRef = str(raw?.source?.entity) || str(raw?.entity);
    const fqid = entityRef ? fqidOf(schema, entityRef) : '';
    const attrs = useMemo(() => (fqid ? entityAttributes(schema, modelIndex, fqid) : []), [schema, modelIndex, fqid, revision]);
    const attrById = useMemo(() => new Map(attrs.map((a: any) => [low(a.id), a])), [attrs]);
    const rawEntity = useMemo(() => arr(schema.entities).find((e: any) => fqidOf(schema, str(e?.id)) === fqid) ?? null, [schema, fqid]);
    const sortingIds = useMemo(() => new Set(arr(rawEntity?.sorting).map((s: any) => low(str(s?.id)))), [rawEntity]);

    const columns = arr(raw?.table?.columns).filter((c: any) => c?.layout?.visible !== false && !c?.automatic);
    const selection = raw?.table?.selection !== false;
    const paging = raw?.table?.paging;
    const refresh = raw?.table?.refresh;
    const filterAttrs = arr(raw?.table?.filter?.attributes?.use).map((u: any) => str(u?.attribute)).filter(Boolean);
    const filterAll = str(raw?.table?.filter?.attributes?.type) === 'all';
    const sortDefault = raw?.table?.sortingBy?.default;
    const panelWidgets = arr(raw?.actionPanel).map((p: any) => (typeof p === 'string' ? p : str(p?.widget)));

    const problems = useMemo(() => {
        const out: string[] = [];
        for (const c of columns) {
            const aid = str(c?.attribute);
            if (aid && !c?.join && !c?.aggregate && !isSystemAttr(aid) && !attrById.has(low(aid))) out.push(`Колонка «${str(c?.id)}»: атрибут «${aid}» не найден у сущности`);
        }
        for (const a of filterAttrs) if (!isSystemAttr(a) && !attrById.has(low(a))) out.push(`Фильтр «${a}»: атрибут не найден у сущности`);
        for (const b of arr(raw?.table?.sortingBy?.columns)) {
            if (b?.sorting && !sortingIds.has(low(str(b.sorting)))) out.push(`Сортировка колонки «${str(b?.column)}»: правило «${str(b.sorting)}» не найдено в sorting сущности`);
        }
        return out;
    }, [columns, filterAttrs, attrById, raw, sortingIds]);
    const badCols = useMemo(() => new Set(columns.filter((c: any) => c?.attribute && !c?.join && !c?.aggregate && !isSystemAttr(str(c.attribute)) && !attrById.has(low(str(c.attribute)))).map((c: any) => str(c?.id))), [columns, attrById]);

    const tableActionIds = useMemo(() => {
        const ids: string[] = [];
        for (const a of arr(raw?.table?.actions)) {
            if (a?.action) ids.push(str(a.action));
            for (const m of arr(a?.menu)) if (m?.action) ids.push(str(m.action));
        }
        return [...new Set(ids)];
    }, [raw]);
    const targets = useMemo(() => resolveCardTargets(schema, entityRef, tableActionIds), [schema, entityRef, tableActionIds]);

    const actionName = (ref: string): string => {
        for (const v of arr(schema.views)) {
            if (v?.type !== 'entity') continue;
            const w = arr(v.widgets).find((x: any) => str(x?.id) === ref);
            if (w) {
                const a = arr(schema.actions).find((x: any) => str(x?.id) === str(w?.action));
                return str(w?.label) || str(a?.name)?.split(':')[0] || shortRef(ref);
            }
        }
        const a = arr(schema.actions).find((x: any) => str(x?.id) === ref);
        return str(a?.name)?.split(':')[0] || shortRef(ref);
    };

    const rows = useMemo(() => {
        const out: Array<Record<string, string>> = [];
        const n = paging?.defaultSize ? Math.min(Number(paging.defaultSize), 8) : 6;
        for (let r = 0; r < n; r++) {
            const row: Record<string, string> = {};
            for (const c of columns) {
                const aid = str(c?.attribute);
                const a = attrById.get(low(aid));
                row[str(c?.id)] = String(sampleValue(schema, a?.dataType ?? 'String', aid || str(c?.id), `строка ${r + 1}:${seed}`));
            }
            out.push(row);
        }
        return out;
    }, [schema, columns, attrById, paging, seed]);

    const activeSort = sort ?? (sortDefault?.column ? { col: str(sortDefault.column), dir: (str(sortDefault.direction) === 'desc' ? 'desc' : 'asc') as 'asc' | 'desc' } : null);
    const viewRows = useMemo(() => {
        let out = rows.map((r, i) => ({ r, i }));
        if (activeSort) {
            const { col, dir } = activeSort;
            out = [...out].sort((a, b) => {
                const av = a.r[col] ?? '', bv = b.r[col] ?? '';
                const an = Number(av), bn = Number(bv);
                const cmp = Number.isFinite(an) && Number.isFinite(bn) ? an - bn : String(av).localeCompare(String(bv), 'ru');
                return dir === 'desc' ? -cmp : cmp;
            });
        }
        return out;
    }, [rows, activeSort]);

    const clickSort = (colId: string) => setSort((prev) => {
        const cur = prev ?? (sortDefault?.column ? { col: str(sortDefault.column), dir: str(sortDefault.direction) === 'desc' ? 'desc' : 'asc' } : null);
        if (cur?.col !== colId) return { col: colId, dir: 'asc' };
        return { col: colId, dir: cur.dir === 'asc' ? 'desc' : 'asc' };
    });

    if (!raw) return <EmptyState icon="▤" title="Представление не найдено" />;

    const toggleRow = (r: number) => setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(r)) next.delete(r); else next.add(r);
        return next;
    });
    const openRow = () => { if (targets.length) setDrawer(true); };
    const colWidth = (c: any): number | undefined => numOr(c?.layout?.width?.default);

    return (
        <div className={cx('lp', drawer && 'lp--split')}>
            <div className="lp__main">
                <div className="lp__toolbar">
                    <span className="ent-hint">Предпросмотр «{str(raw?.label) || viewId}» · демо-данные{targets.length ? ' · клик по строке → карточка' : ''}</span>
                </div>
                {problems.length > 0 && (
                    <div className="lp__problems">
                        <b>⚠ Проблемы конфигурации ({problems.length})</b>
                        <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
                    </div>
                )}
                <div className="lp__frame">
                    <div className="lp__bar">
                        {panelWidgets.length ? panelWidgets.map((w, i) => <span key={`${w}:${i}`} className={cx("lp__btn", isMixinId(w) && "fp-mixin")}>{actionName(w)}{isMixinId(w) && <span className="fp-mixin-badge">примесь</span>}</span>) : <span className="lp__hint">Экшен-панель пуста</span>}
                        {arr(rawEntity?.searching).length > 0 && <input className="ent-input lp__actionsearch" placeholder="⌕ Поиск…" readOnly tabIndex={-1} />}
                    </div>
                    <div className="lp__filterbar">
                        <span className="lp__filtericon">⚲</span>
                        {filterAll ? <span className="lp__hint">Все атрибуты доступны как фильтры</span>
                            : filterAttrs.length ? filterAttrs.map((a) => <span key={a} className="lp__chip">{attrById.get(low(a))?.name || a}</span>)
                                : <span className="lp__hint">Фильтры не настроены</span>}
                    </div>
                    <div className="lp__tablewrap">
                        <table className="lp__table">
                            <thead>
                                <tr>
                                    {selection && <th className="lp__sel"><input type="checkbox" readOnly checked={selected.size === rows.length && rows.length > 0} /></th>}
                                    {columns.map((c: any) => {
                                        const isSorted = activeSort?.col === str(c?.id);
                                        const w = colWidth(c);
                                        return (
                                            <th key={str(c?.id)} className={cx("lp__th--sortable", isMixinId(c?.id) && "fp-mixin")} style={w ? { width: w, minWidth: w } : undefined} onClick={() => clickSort(str(c?.id))} title={isMixinId(c?.id) ? "Колонка добавлена примесью" : "Сортировка"}>
                                                {str(c?.label) || attrById.get(low(str(c?.attribute)))?.name || str(c?.attribute) || str(c?.id)}
                                                {isMixinId(c?.id) && <span className="fp-mixin-badge">примесь</span>}
                                                {badCols.has(str(c?.id)) && <span className="lp__warn" title="Атрибут не найден у сущности">⚠</span>}
                                                {isSorted && <span className="lp__sort">{activeSort?.dir === 'desc' ? '↓' : '↑'}</span>}
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody>
                                {viewRows.map(({ r: row, i: r }) => (
                                    <tr key={r} className={cx(targets.length > 0 && 'lp__row--click', selected.has(r) && 'lp__row--sel')} onClick={openRow}>
                                        {selection && <td className="lp__sel" onClick={(e) => { e.stopPropagation(); toggleRow(r); }}><input type="checkbox" readOnly checked={selected.has(r)} /></td>}
                                        {columns.map((c: any) => { const w = colWidth(c); return <td key={str(c?.id)} className={cx(isMixinId(c?.id) && "lp__cell--mixin")} style={w ? { maxWidth: w } : undefined}>{row[str(c?.id)]}</td>; })}
                                    </tr>
                                ))}
                                {!columns.length && <tr><td className="lp__hint" style={{ padding: 16 }}>Колонки не настроены</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <div className="lp__foot">
                        <span className="lp__hint">Всего записей: 141</span>
                        {paging && <span className="lp__hint">стр. 1 из 15 · {str(paging?.defaultSize ?? paging?.sizes?.[0])} на странице</span>}
                        {refresh && <span className="lp__hint">⟳ автообновление</span>}
                        {targets.length ? <span className="lp__hint">клик по строке → {targets.length > 1 ? 'меню карточек' : shortRef(targets[0].cardId)}</span> : <span className="lp__hint">клик по строке: карточка не настроена</span>}
                    </div>
                </div>
            </div>
            {drawer && <CardPreviewDrawer targets={targets} onClose={() => setDrawer(false)} modelIndex={modelIndex} />}
        </div>
    );
};
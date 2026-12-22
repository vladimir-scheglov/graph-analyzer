import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { cx, EmptyState, InlineText, Segmented, useRowDrag } from '../entities/ui';
import { ControlFields, RefPicker, Row, SectionCard, ToggleRow } from './view-ui';
import { IconButton, IconGrip } from '../../ui/icon-button';
import { Icon } from '../../ui/icons';
import {
    controlsFor, entityAttributes, fqidOf, isLegacyControlType, normalizeControlType,
    readInherit, SYSTEM_VIEW_ATTRS, validateView, type ControlContext,
} from './view-model';
import {
    addAggregateColumn, addColumn, listMove, listRemove, listSet,
    setAutomaticColumns, setColumnWidth, setInherit, toggleExpanded, updateViewPath,
} from './view-handlers';
import { resolveLinkage } from '../transitiveLinkages/transitive-model';

/* ═══════════ утилиты ═══════════ */

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const low = (v: unknown): string => str(v).trim().toLowerCase();
const numOr = (v: unknown): number | undefined => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : undefined;
};
const SYSTEM_SET = new Set<string>(Array.from((SYSTEM_VIEW_ATTRS as unknown as Iterable<string>) ?? []).map(low));

function uniqueId(seed: string, used: Set<string>): string {
    const base = seed.replace(/[^A-Za-z0-9_.:#@$-]/g, '_').slice(0, 60) || 'column';
    let id = base; let n = 2;
    while (used.has(id)) id = `${base}_${n++}`;
    return id;
}

interface Attr { id: string; name: string; dataType: string }

function attrsOfFqid(schema: any, mi: any, fqid: string): Attr[] {
    if (!fqid) return [];
    const out = new Map<string, Attr>();
    const seen = new Set<string>();

    const localRec = (fq: string) => {
        const localId = fq.split('/').pop() ?? '';
        const domain = fq.split('/')[0] ?? '';
        const cur = low(schema?.metadata?.id);
        if (domain && domain !== cur) return null;
        return arr(schema?.entities).find((x: any) => low(x?.id) === localId) ?? null;
    };

    const visit = (fq: string) => {
        const key = low(fq);
        if (!key || seen.has(key)) return;
        seen.add(key);
        const rec = localRec(key) ?? (mi as any)?.entitiesByFqid?.[key];
        if (!rec) return;
        // свои атрибуты приоритетнее родительских
        for (const a of arr(rec.attributes)) {
            const id = str(a?.id);
            if (id && !out.has(low(id))) {
                out.set(low(id), { id, name: str(a?.name) || id, dataType: str(a?.dataType) || 'String' });
            }
        }
        const parent = rec.inherits ?? rec.extends;
        const refs = Array.isArray(parent) ? parent : parent ? [parent] : [];
        for (const p of refs) {
            const ref = str(p);
            if (!ref) continue;
            visit(ref.includes('/') ? ref : `${key.split('/')[0]}/${ref}`);
        }
    };

    visit(fqid);
    for (const sys of Array.from((SYSTEM_VIEW_ATTRS as unknown as Iterable<string>) ?? [])) {
        if (!out.has(low(sys))) out.set(low(sys), { id: str(sys), name: str(sys), dataType: 'String' });
    }
    return [...out.values()];
}

function entityLabel(schema: any, mi: any, fqid: string): string {
    if (!fqid) return '';
    const rec = (mi as any)?.entitiesByFqid?.[low(fqid)];
    if (rec?.name) return str(rec.name);
    const localId = low(fqid).split('/').pop();
    const e = arr(schema?.entities).find((x: any) => low(x?.id) === localId);
    return str(e?.name) || str(fqid.split('/').pop());
}

function rootEntity(schema: any, raw: any): string {
    const t = str(raw?.type);
    const src = raw?.source;
    if (t === 'tree') {
        const tid = str(src?.tree) || str(raw?.tree);
        const tree = arr(schema?.trees).find((x: any) => low(x?.id) === low(tid));
        return str(tree?.hierarchy?.entity) || str(src?.entity);
    }
    return str(src?.entity) || str(raw?.entity);
}

function linkageRefOf(v: unknown): string {
    return typeof v === 'object' && v ? str((v as any).id) : str(v);
}

function oppositeSide(schema: any, mi: any, linkageRef: string, fromFqid: string, side?: number): string | null {
    const l = resolveLinkage(schema, mi, linkageRef);
    if (!l) return null;
    if (side === 1) return str(l.side2Fqid) || null;
    if (side === 2) return str(l.side1Fqid) || null;
    const s1 = low(l.side1Fqid), s2 = low(l.side2Fqid), f = low(fromFqid);
    if (s1 === f) return str(l.side2Fqid) || null;
    if (s2 === f) return str(l.side1Fqid) || null;
    return str(l.side2Fqid) || null;
}

interface JoinInfo {
    id: string;
    origin: 'source' | 'transitive';
    depth: number;
    linkage: string;
    linkageAttrs: Attr[];
    targetFqid: string | null;
    treeId?: string;
    problem?: string;
}

function buildJoins(schema: any, mi: any, raw: any): JoinInfo[] {
    const out: JoinInfo[] = [];
    const seen = new Set<string>();
    const rootRef = rootEntity(schema, raw);
    const rootFq = rootRef ? fqidOf(schema, rootRef) : '';

    const pack = (
        id: string, origin: 'source' | 'transitive', depth: number,
        lref: string, target: string | null, treeId?: string,
    ): JoinInfo => {
        const l = resolveLinkage(schema, mi, lref);
        return {
            id, origin, depth, linkage: lref,
            linkageAttrs: arr(l?.attributes).map((a: any) => ({
                id: str(a?.id), name: str(a?.name) || str(a?.id), dataType: str(a?.dataType) || 'String',
            })).filter((a) => !!a.id),
            targetFqid: target,
            treeId,
            problem: !lref ? 'Не указана связь' : !l ? `Связь «${lref}» не найдена` : !target ? 'Не определена целевая сущность' : undefined,
        };
    };

    for (const j of arr(raw?.source?.joins)) {
        const id = str(j?.id);
        if (!id || seen.has(low(id))) continue;
        seen.add(low(id));
        const lref = linkageRefOf(j?.linkage);
        const explicit = str(j?.entity);
        const side = Number(j?.side);
        // join.entity — СВОЯ сторона (сущность записи); цель — противоположная сторона.
        const target = explicit
            ? oppositeSide(schema, mi, lref, fqidOf(schema, explicit), side === 1 || side === 2 ? side : undefined)
            : oppositeSide(schema, mi, lref, rootFq, side === 1 || side === 2 ? side : undefined);
        out.push(pack(id, 'source', 1, lref, target));
    }

    for (const t of arr(schema?.transitiveLinkages)) {
        const walk = (nodes: any[], fromFq: string, depth: number) => {
            for (const j of nodes) {
                const id = str(j?.id);
                const lref = linkageRefOf(j?.linkage);
                const explicit = str(j?.entity);
                const side = Number(j?.side);
                const target = explicit
                    ? oppositeSide(schema, mi, lref, fqidOf(schema, explicit), side === 1 || side === 2 ? side : undefined)
                    : oppositeSide(schema, mi, lref, fromFq, side === 1 || side === 2 ? side : undefined);
                if (id && !seen.has(low(id))) {
                    seen.add(low(id));
                    out.push(pack(id, 'transitive', depth, lref, target, str(t?.id)));
                }
                walk(arr(j?.joins), target ?? fromFq, depth + 1);
            }
        };
        walk(arr(t?.joins), fqidOf(schema, str(t?.entity)), 1);
    }
    return out;
}

const FALLBACK_CONTROLS = ['text', 'text_area', 'bool_text', 'switch', 'checkbox', 'tag', 'level', 'link'];

/* ═══════════ бейдж звена ═══════════ */

const JoinBadge: FC<{
    joinId: string; info?: JoinInfo; aggregate: boolean;
    targetName: string; onOpen?: () => void;
}> = ({ joinId, info, aggregate, targetName, onOpen }) => (
    <button
        type="button"
        className="vcl-joinbadge"
        data-tone={!info || info.problem ? 'bad' : info.origin}
        data-clickable={onOpen ? true : undefined}
        title={info?.problem ?? `${info?.origin === 'source' ? 'source.joins' : `дерево ${info?.treeId}`} · связь ${info?.linkage || '—'}`}
        onClick={onOpen}
        disabled={!onOpen}
    >
        <span className="vcl-joinbadge__ico"><Icon name={aggregate ? 'sigma' : info?.origin === 'transitive' ? 'join' : 'link'} /></span>
        <span className="vcl-joinbadge__id">{joinId}</span>
        {info?.origin === 'transitive' && <span className="vcl-joinbadge__depth">↳{info.depth}</span>}
        {targetName && (
            <>
                <span className="vcl-joinbadge__arrow">→</span>
                <span className="vcl-joinbadge__target">{targetName}</span>
            </>
        )}
        {(!info || info.problem) && <span className="vcl-joinbadge__warn"><Icon name="alert" /></span>}
    </button>
);

/* ═══════════ вкладка ═══════════ */

type ColFilter = 'all' | 'own' | 'join' | 'transitive' | 'issues';
interface Props { viewId: string; raw: Record<string, unknown> }
interface Issue { severity: 'error' | 'warning'; message: string; selectKey?: string }

export const ViewColumnsTab: FC<Props> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<ColFilter>('all');
    const [openIdx, setOpenIdx] = useState<number | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; index: number; label: string } | null>(null);

    const rowRefs = useRef(new Map<number, HTMLDivElement>());
    const regRow = (i: number) => (el: HTMLDivElement | null) => {
        if (el) rowRefs.current.set(i, el); else rowRefs.current.delete(i);
    };
    const scrollToRow = (i: number) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const el = rowRefs.current.get(i);
            if (!el) return;
            el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
            el.classList.remove('vcl-flash');
            void el.offsetWidth;
            el.classList.add('vcl-flash');
            window.setTimeout(() => el.classList.remove('vcl-flash'), 1500);
        }));
    };

    const type = str(raw.type);
    const isTree = type === 'tree';
    const table = (raw.table as Record<string, any> | undefined) ?? {};
    const columns = arr(table.columns);
    const colIdSet = useMemo(() => new Set(columns.map((c: any) => str(c?.id)).filter(Boolean)), [columns]);

    const rootRef = rootEntity(schema, raw);
    const rootFqid = rootRef ? fqidOf(schema, rootRef) : '';
    const rootAttrs = useMemo(() => attrsOfFqid(schema, modelIndex, rootFqid), [schema, modelIndex, rootFqid]);

    const joins = useMemo(() => buildJoins(schema, modelIndex, raw), [schema, modelIndex, raw]);
    const joinById = useMemo(() => new Map(joins.map((j) => [low(j.id), j])), [joins]);
    const joinOptions = useMemo(() => joins.map((j) => ({
        value: j.id, label: j.id,
        hint: `${j.linkage || '—'}${j.targetFqid ? ` → ${entityLabel(schema, modelIndex, j.targetFqid)}` : ''}`,
        group: j.origin === 'source' ? 'Присоединённые связи (source.joins)' : `Транзитивные · ${j.treeId}`,
        badge: j.origin === 'source' ? 'join' : `↳${j.depth}`,
    })), [joins, schema, modelIndex]);

    const targetAttrsCache = useMemo(() => {
        const m = new Map<string, Attr[]>();
        for (const j of joins) if (j.targetFqid) m.set(low(j.id), attrsOfFqid(schema, modelIndex, j.targetFqid));
        return m;
    }, [joins, schema, modelIndex]);

    /* ── проблемы: только вкладка «Столбцы», разделённые по колонкам и по представлению ── */
    const { byColumn, viewLevel, colErrors, colWarnings } = useMemo(() => {
        let issues: Issue[] = [];
        try {
            const v = validateView(schema, modelIndex, raw, doc);
            issues = arr(v?.issues).filter((i: any) => i?.tab === 'columns');
        } catch (e) { console.error('[columns] validateView:', e); }

        const byCol = new Map<string, Issue[]>();
        const level: Issue[] = [];
        for (const iss of issues) {
            const m = String(iss.message ?? '').match(/«([^»]+)»/);
            const id = m?.[1];
            if (id && colIdSet.has(id)) byCol.set(id, [...(byCol.get(id) ?? []), iss]);
            else level.push(iss);
        }
        return {
            byColumn: byCol,
            viewLevel: level,
            colErrors: issues.filter((i) => i.severity === 'error').length,
            colWarnings: issues.filter((i) => i.severity === 'warning').length,
        };
    }, [schema, modelIndex, raw, doc, colIdSet]);

    /** Дополнительные проверки, которых нет в общем валидаторе: цель звена и её атрибуты. */
    const extraIssues = useMemo(() => {
        const m = new Map<string, Issue[]>();
        const push = (id: string, iss: Issue) => m.set(id, [...(m.get(id) ?? []), iss]);
        for (const c of columns) {
            const id = str(c?.id);
            const jid = str(c?.join);
            if (!jid) continue;
            const info = joinById.get(low(jid));
            if (!info) { push(id, { severity: 'error', message: `Столбец «${id}»: звено «${jid}» не найдено` }); continue; }
            if (info.problem) push(id, { severity: 'warning', message: `Столбец «${id}»: ${info.problem}` });
            const a = str(c?.attribute);
            const la = str(c?.linkageAttribute);
            if (a && info.targetFqid) {
                const list = targetAttrsCache.get(low(jid)) ?? [];
                if (list.length && !list.some((x) => x.id === a) && !SYSTEM_SET.has(low(a))) {
                    push(id, {
                        severity: 'error',
                        message: `Столбец «${id}»: атрибут «${a}» не найден у «${entityLabel(schema, modelIndex, info.targetFqid)}» (цель звена «${jid}»)`,
                    });
                }
            }
            if (la && !info.linkageAttrs.some((x) => x.id === la)) {
                push(id, { severity: 'error', message: `Столбец «${id}»: атрибут связи «${la}» не найден в «${info.linkage}»` });
            }
        }
        return m;
    }, [columns, joinById, targetAttrsCache, schema, modelIndex]);

    const issuesOf = (id: string): Issue[] => {
        const seen = new Set<string>();
        const out: Issue[] = [];
        for (const iss of [...(byColumn.get(id) ?? []), ...(extraIssues.get(id) ?? [])]) {
            const key = `${iss.severity}|${iss.message}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(iss);
        }
        return out;
    };

    const rootAttrOptions = useMemo(() => rootAttrs.map((a) => ({
        value: a.id, label: a.name, hint: `${a.id} · ${a.dataType}`,
        group: SYSTEM_SET.has(low(a.id)) ? 'Системные' : 'Атрибуты сущности', badge: a.dataType,
    })), [rootAttrs]);

    const autoNode: any = table.automaticColumns ?? table.automatic
        ?? (!Array.isArray(table.columns) && table.columns && typeof table.columns === 'object' ? table.columns : null);
    const autoCfg = autoNode
        ? { type: (str(autoNode.type) || 'all') as 'all' | 'only' | 'except', only: arr(autoNode.only), except: arr(autoNode.except) }
        : null;

    const inherits = str(raw.inherits);
    const inh = useMemo(() => {
        try { return (readInherit as any)(table.columns) ?? { mode: undefined, except: [] }; }
        catch { return { mode: undefined, except: [] as any[] }; }
    }, [table.columns]);

    const rows = useMemo(() => {
        const q = low(query);
        return columns
            .map((c: any, i: number) => ({ c, i, id: str(c?.id), join: str(c?.join) }))
            .filter(({ c, id, join }) => {
                if (q && !low(id).includes(q) && !low(c?.label).includes(q)
                    && !low(c?.attribute).includes(q) && !low(join).includes(q)) return false;
                const info = join ? joinById.get(low(join)) : undefined;
                if (filter === 'own') return !join;
                if (filter === 'join') return !!join && info?.origin === 'source';
                if (filter === 'transitive') return info?.origin === 'transitive';
                if (filter === 'issues') return issuesOf(id).length > 0;
                return true;
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [columns, query, filter, joinById, byColumn, extraIssues]);

    const drag = useRowDrag(
        (f, t) => commit((d) => { listMove(d, viewId, ['table', 'columns'], rows[f].i, rows[t].i); }),
        rows.length > 1 && filter === 'all' && !query,
    );

    const counts = useMemo(() => ({
        all: columns.length,
        own: columns.filter((c: any) => !c?.join).length,
        join: columns.filter((c: any) => !!c?.join && joinById.get(low(c.join))?.origin === 'source').length,
        transitive: columns.filter((c: any) => joinById.get(low(c?.join))?.origin === 'transitive').length,
        issues: columns.filter((c: any) => issuesOf(str(c?.id)).length > 0).length,
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [columns, joinById, byColumn, extraIssues]);

    const expandedCount = columns.filter((c: any) => c?.expanded).length;
    const setCol = (i: number, field: string, value: unknown) =>
        commit((d) => { listSet(d, viewId, ['table', 'columns'], i, field, value); });
    const setColPath = (i: number, path: (string | number)[], value: unknown) =>
        commit((d) => { updateViewPath(d, viewId, ['table', 'columns', i, ...path], value); });

    const controlsForDataType = (dataType: string): string[] => {
        const set = new Set<string>();
        try {
            const r = (controlsFor as any)(dataType, { entity: rootFqid, view: raw } as unknown as ControlContext);
            if (Array.isArray(r)) for (const x of r) set.add(typeof x === 'string' ? x : str(x?.value));
        } catch { /* fallback ниже */ }
        if (!set.size) {
            for (const v of arr(schema?.views)) {
                for (const c of arr(v?.table?.columns)) {
                    const t = str(c?.control?.type);
                    if (t) set.add(normalizeControlType(t));
                }
            }
            for (const t of FALLBACK_CONTROLS) set.add(t);
        }
        set.add('tree_path');
        return [...set].filter(Boolean);
    };

    const addAndScroll = (kind: 'column' | 'aggregate') => {
        setQuery(''); setFilter('all');
        const at = columns.length;
        commit((d) => {
            if (kind === 'aggregate') addAggregateColumn(d, viewId, joinOptions[0]?.value ?? '');
            else addColumn(d, viewId, isTree, rootAttrs[0]?.id ?? '');
        });
        setOpenIdx(at);
        scrollToRow(at);
        toast.success(kind === 'aggregate' ? 'Столбец-счётчик добавлен' : 'Столбец добавлен', 'Настройте атрибут и ширину ниже.');
    };

    const sbColumns = arr(table.sortingBy?.columns);
    const affectedBindings = pendingDelete
        ? sbColumns.filter((x: any) => str(x?.column) === pendingDelete.id).length : 0;
    const isDefaultSorting = pendingDelete
        ? str(table.sortingBy?.default?.column) === pendingDelete.id
        || str(table.sortingBy?.defaults?.column) === pendingDelete.id
        : false;

    const confirmDelete = () => {
        if (!pendingDelete) return;
        const { id, index } = pendingDelete;
        commit((d) => {
            listRemove(d, viewId, ['table', 'columns'], index);
            const nextSb = sbColumns.filter((x: any) => str(x?.column) !== id);
            if (nextSb.length !== sbColumns.length) {
                updateViewPath(d, viewId, ['table', 'sortingBy', 'columns'], nextSb.length ? nextSb : undefined);
            }
            if (str(table.sortingBy?.default?.column) === id) updateViewPath(d, viewId, ['table', 'sortingBy', 'default'], undefined);
            if (str(table.sortingBy?.defaults?.column) === id) updateViewPath(d, viewId, ['table', 'sortingBy', 'defaults'], undefined);
        });
        setOpenIdx(null);
        setPendingDelete(null);
        toast.success(`Столбец «${id}» удалён`, affectedBindings ? `Снято привязок сортировки: ${affectedBindings}` : 'Отмена — Ctrl+Z');
    };

    /* ═══════════ render ═══════════ */

    return (
        <div className="vcl">
            <SectionCard title="Автоматический сбор столбцов" tone="--ent-teal" hint="Столбцы могут собираться из атрибутов сущности автоматически">
                {!autoCfg ? (
                    <div className="vcl-autooff">
                        <span className="ent-hint">Автосбор выключен — столбцы задаются вручную.</span>
                        <button className="ent-btn ent-btn--sm" onClick={() => commit((d) => setAutomaticColumns(d, viewId, { type: 'all', attributes: [], visible: true }))}>
                            ＋ Включить автосбор
                        </button>
                    </div>
                ) : (
                    <>
                        <Row label="Набор атрибутов">
                            <Segmented
                                active={autoCfg.type}
                                onChange={(k) => commit((d) => setAutomaticColumns(d, viewId, {
                                    type: k as 'all' | 'only' | 'except',
                                    attributes: (k === 'only' ? autoCfg.only : autoCfg.except).map((x: any) => x.attribute),
                                    visible: autoNode?.layout?.visible !== false,
                                }))}
                                tabs={[
                                    { key: 'all', label: 'Все' },
                                    { key: 'only', label: 'Только', count: autoCfg.only.length || null },
                                    { key: 'except', label: 'Кроме', count: autoCfg.except.length || null },
                                ]}
                            />
                        </Row>
                        <ToggleRow
                            label="Видимы по умолчанию"
                            checked={autoNode?.layout?.visible !== false}
                            onChange={(v) => commit((d) => setAutomaticColumns(d, viewId, {
                                type: autoCfg.type,
                                attributes: (autoCfg.type === 'only' ? autoCfg.only : autoCfg.except).map((x: any) => x.attribute),
                                visible: v,
                            }))}
                        />
                        {autoCfg.type !== 'all' && (
                            <div className="vcl-attrlist ent-scroll">
                                {rootAttrOptions.map((o) => {
                                    const list = (autoCfg.type === 'only' ? autoCfg.only : autoCfg.except).map((x: any) => x.attribute);
                                    const on = list.includes(o.value);
                                    return (
                                        <label key={o.value} className={cx('vcl-attrrow', on && 'vcl-attrrow--on')}>
                                            <input
                                                type="checkbox" checked={on}
                                                onChange={() => {
                                                    const next = on ? list.filter((x) => x !== o.value) : [...list, o.value];
                                                    commit((d) => setAutomaticColumns(d, viewId, {
                                                        type: autoCfg.type, attributes: next, visible: autoNode?.layout?.visible !== false,
                                                    }));
                                                }}
                                            />
                                            <span>{o.label}</span><code>{o.hint}</code>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                        <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => commit((d) => setAutomaticColumns(d, viewId, null))}>
                            × Отключить автосбор
                        </button>
                    </>
                )}
            </SectionCard>

            {inherits && (
                <SectionCard title="Наследование столбцов" tone="--ent-violet" hint={`Родитель: ${inherits}`}>
                    <Segmented
                        active={inh.mode ?? 'append'}
                        onChange={(k) => commit((d) => setInherit(d, viewId, ['table', 'columns'], k as any))}
                        tabs={[
                            { key: 'append', label: 'Дополнять' },
                            { key: 'override', label: 'Переопределить' },
                            { key: 'except', label: 'Кроме', count: arr(inh.except).length || null },
                        ]}
                    />
                </SectionCard>
            )}

            <SectionCard
                title="Столбцы"
                tone="--ent-blue"
                hint={isTree ? 'В варианте merged ровно один столбец должен быть раскрывающим' : 'Порядок записей определяет порядок столбцов в таблице'}
                extra={(
                    <div className="vw-card__actions">
                        {joinOptions.length > 0 && (
                            <button className="ent-btn ent-btn--sm" title="Столбец с количеством связанных объектов" onClick={() => addAndScroll('aggregate')}>
                                ∑ Агрегация
                            </button>
                        )}
                        <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => addAndScroll('column')}>+ Столбец</button>
                    </div>
                )}
            >
                <div className="vcl-bar">
                    <input
                        className="vcl-search" value={query} onChange={(e) => setQuery(e.target.value)}
                        placeholder="Поиск: id, заголовок, атрибут, звено…"
                    />
                    <Segmented
                        active={filter} onChange={(k) => setFilter(k as ColFilter)}
                        tabs={[
                            { key: 'all', label: 'Все', count: counts.all },
                            { key: 'own', label: 'Свои', count: counts.own },
                            { key: 'join', label: 'Join', count: counts.join },
                            { key: 'transitive', label: 'Транзитивные', count: counts.transitive },
                            { key: 'issues', label: 'Проблемные', count: counts.issues },
                        ]}
                    />
                    <div className="ent-toolbar__spacer" />
                    <span className="vcl-scope" title="Проблемы только этой вкладки">
                        {colErrors > 0 && <span className="vcl-scope__err">✕ {colErrors}</span>}
                        {colWarnings > 0 && <span className="vcl-scope__warn">⚠ {colWarnings}</span>}
                        {colErrors + colWarnings === 0 && <span className="vcl-scope__ok">✓ чисто</span>}
                    </span>
                </div>

                {/* Проблемы уровня представления — не привязаны к конкретной колонке */}
                {viewLevel.length > 0 && (
                    <div className="vcl-viewissues">
                        <div className="vcl-viewissues__head">Проблемы набора столбцов</div>
                        {viewLevel.map((iss, k) => (
                            <div key={k} className={cx('vcl-issue', `vcl-issue--${iss.severity}`)}>
                                <span>{iss.severity === 'error' ? '✕' : '⚠'}</span>
                                <span>{iss.message}</span>
                            </div>
                        ))}
                    </div>
                )}

                {isTree && str(raw.variant) === 'merged' && expandedCount !== 1 && (
                    <div className="vcl-note vcl-note--warn">Раскрывающих столбцов: {expandedCount}. Для merged нужен ровно один.</div>
                )}

                {columns.length === 0 && !autoCfg && (
                    <EmptyState icon="▦" title="Столбцов нет" hint="Добавьте столбцы вручную или включите автоматический сбор по атрибутам сущности." />
                )}
                {columns.length > 0 && rows.length === 0 && (
                    <div className="vcl-note">
                        Ничего не найдено · <button className="vcl-link" onClick={() => { setQuery(''); setFilter('all'); }}>сбросить</button>
                    </div>
                )}

                <div className="vcl-list ent-scroll">
                    {rows.map(({ c, i, id, join }, ri) => {
                        if (c && ('automatic' in c || 'inherit' in c)) {
                            return (
                                <div key={`marker-${i}`} className="vcl-marker">
                                    <span className="vcl-marker__glyph">{'automatic' in c ? '⚙' : '↳'}</span>
                                    <span>{'automatic' in c ? `Автосбор · ${str(c.automatic?.type)}` : `Наследование · ${str(c.inherit?.type)}`}</span>
                                    <div className="ent-toolbar__spacer" />
                                    <IconButton icon="arrowUp" size="sm" label="Выше" disabled={i === 0}
                                        onClick={() => commit((d) => { listMove(d, viewId, ['table', 'columns'], i, Math.max(0, i - 1)); })} />
                                    <IconButton icon="arrowDown" size="sm" label="Ниже" disabled={i === columns.length - 1}
                                        onClick={() => commit((d) => { listMove(d, viewId, ['table', 'columns'], i, Math.min(columns.length - 1, i + 1)); })} />
                                </div>
                            );
                        }

                        const info = join ? joinById.get(low(join)) : undefined;
                        const aggregate = !!c?.aggregate;
                        const attrId = str(c?.attribute);
                        const linkageAttrId = str(c?.linkageAttribute);
                        const targetFqid = join ? info?.targetFqid ?? null : rootFqid || null;
                        const targetAttrs = join ? (targetAttrsCache.get(low(join)) ?? []) : rootAttrs;
                        const targetName = targetFqid ? entityLabel(schema, modelIndex, targetFqid) : '';
                        const attr = targetAttrs.find((a) => a.id === attrId) ?? rootAttrs.find((a) => a.id === attrId);
                        const dataType = attr?.dataType ?? 'String';
                        const ctl = str(c?.control?.type);
                        const width = c?.layout?.width ?? {};
                        const visible = c?.layout?.visible !== false;
                        const issues = issuesOf(id);
                        const errN = issues.filter((x) => x.severity === 'error').length;
                        const warnN = issues.length - errN;
                        const open = openIdx === i;
                        const controlChoices = controlsForDataType(dataType);

                        const attrOptions = [
                            ...targetAttrs.map((a) => ({
                                value: a.id, label: a.name, hint: `${a.id} · ${a.dataType}`,
                                group: SYSTEM_SET.has(low(a.id)) ? 'Системные' : `Атрибуты · ${targetName || 'сущность'}`,
                                badge: a.dataType,
                            })),
                        ];
                        const linkageAttrOptions = (info?.linkageAttrs ?? []).map((a) => ({
                            value: a.id, label: a.name, hint: `${a.id} · ${a.dataType}`,
                            group: `Атрибуты связи · ${info?.linkage}`, badge: a.dataType,
                        }));

                        return (
                            <div key={id || `idx${i}`} className="vcl-item" ref={regRow(i)}>
                                <div
                                    className={cx('vcl-row', drag.rowClass(ri), open && 'vcl-row--open')}
                                    {...drag.row(ri)}
                                    data-join={join ? (info?.origin ?? 'source') : undefined}
                                    data-join-bad={(!!join && (!info || !!info.problem)) || undefined}
                                    data-aggregate={aggregate || undefined}
                                    data-hidden={!visible || undefined}
                                    data-expanded={!!c?.expanded || undefined}
                                    data-problem={issues.length ? (errN ? 'error' : 'warning') : undefined}
                                >
                                    <span className="vcl-row__ord">{i + 1}</span>

                                    <div className="vcl-row__main">
                                        <div className="vcl-row__top">
                                            <span className="vcl-row__label">{str(c?.label) || attr?.name || id || `#${i + 1}`}</span>
                                            <code className="vcl-row__id">{id}</code>
                                            {!visible && <span className="ent-pill">скрыт</span>}
                                            {isTree && c?.expanded && <span className="ent-pill ent-pill--accent">раскрытие</span>}
                                            {ctl && <span className={cx('ent-pill', isLegacyControlType(ctl) && 'ent-pill--danger')}>{normalizeControlType(ctl)}</span>}
                                        </div>
                                        <div className="vcl-row__meta">
                                            {join
                                                ? <JoinBadge
                                                    joinId={join} info={info} aggregate={aggregate} targetName={targetName}
                                                    onOpen={info?.treeId ? () => select(`transitive:${info.treeId}`) : undefined}
                                                />
                                                : <span className="vcl-own">{attrId || '—'}</span>}
                                            {aggregate && <span className="vcl-agg">∑ {str(c?.aggregate?.type) || 'count'}</span>}
                                            {join && attrId && <span className="vcl-own">{attrId}</span>}
                                            {linkageAttrId && <span className="vcl-own vcl-own--link">⇄ {linkageAttrId}</span>}
                                            {dataType && <span className="vcl-dt">{dataType}</span>}
                                        </div>
                                    </div>

                                    <div className="vcl-actions" role="group" aria-label="Действия со столбцом">
                                        {issues.length > 0 && (
                                            <IconButton
                                                icon="alert" intent={errN ? 'danger' : 'amber'} badge={issues.length}
                                                label={`${errN ? `${errN} ошибок` : ''}${errN && warnN ? ', ' : ''}${warnN ? `${warnN} предупреждений` : ''} — открыть`}
                                                onClick={() => setOpenIdx(open ? null : i)}
                                            />
                                        )}
                                        <span className="vcl-actions__sep" aria-hidden="true" />
                                        {isTree && (
                                            <IconButton
                                                icon={c?.expanded ? 'collapse' : 'expand'} intent="cyan" active={!!c?.expanded}
                                                label={c?.expanded ? 'Снять раскрывающий столбец' : 'Сделать раскрывающим столбцом'}
                                                onClick={() => commit((d) => { toggleExpanded(d, viewId, i); })}
                                            />
                                        )}
                                        {join && (
                                            <IconButton
                                                icon={aggregate ? 'sigma' : 'join'} intent={aggregate ? 'amber' : 'violet'} active
                                                label={aggregate ? 'Агрегат по звену' : `Значение через звено · ${targetName || '?'}`}
                                                onClick={() => setOpenIdx(open ? null : i)}
                                            />
                                        )}
                                        <IconButton
                                            icon={visible ? 'eye' : 'eyeOff'} intent={visible ? 'default' : 'amber'} active={!visible}
                                            label={visible ? 'Видим по умолчанию — скрыть' : 'Скрыт по умолчанию — показать'}
                                            onClick={() => setColPath(i, ['layout', 'visible'], visible ? false : undefined)}
                                        />
                                        <IconButton
                                            icon="settings" intent="accent" active={open}
                                            label={open ? 'Свернуть настройки столбца' : 'Атрибут, звено, контрол и ширина'}
                                            onClick={() => setOpenIdx(open ? null : i)}
                                        />
                                        <IconButton
                                            icon="copy" intent="success" label="Дублировать столбец"
                                            onClick={() => {
                                                const used = new Set(columns.map((x: any) => str(x?.id)).filter(Boolean));
                                                const copy = { ...c, id: uniqueId(`${id || 'column'}_copy`, used) };
                                                commit((d) => {
                                                    updateViewPath(d, viewId, ['table', 'columns'], [...columns.slice(0, i + 1), copy, ...columns.slice(i + 1)]);
                                                });
                                                setOpenIdx(i + 1);
                                                scrollToRow(i + 1);
                                            }}
                                        />
                                        <span className="vcl-actions__sep vcl-actions__sep--danger" aria-hidden="true" />
                                        <IconButton
                                            icon="trash" intent="danger" label="Удалить столбец"
                                            onClick={() => setPendingDelete({ id, index: i, label: str(c?.label) || id })}
                                        />
                                        <span className="vcl-actions__sep" aria-hidden="true" />
                                        <IconGrip handleProps={drag.handle(ri) as Record<string, unknown>} />
                                    </div>
                                </div>

                                {open && (
                                    <div className="vcl-settings">
                                        {issues.length > 0 && (
                                            <div className="vcl-issues">
                                                {issues.map((iss, k) => (
                                                    <div key={k} className={cx('vcl-issue', `vcl-issue--${iss.severity}`)}>
                                                        <span>{iss.severity === 'error' ? '✕' : '⚠'}</span>
                                                        <span>{iss.message}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <Row label="ID столбца">
                                            <InlineText
                                                mono value={id}
                                                validate={(v) => {
                                                    if (!v) return 'ID обязателен';
                                                    if (v.length > 63) return 'Не более 63 символов';
                                                    if (columns.some((x: any, xi: number) => xi !== i && str(x?.id) === v)) return 'Такой ID уже есть';
                                                    return null;
                                                }}
                                                onCommit={(v) => { if (v !== id) { setCol(i, 'id', v); setOpenIdx(i); } }}
                                            />
                                        </Row>

                                        <Row label="Название столбца">
                                            <InlineText value={str(c?.label)} placeholder={attr?.name || id} onCommit={(v) => setCol(i, 'label', v || undefined)} />
                                        </Row>

                                        <Row label="Звено (join)" hint="Атрибут берётся из связанной сущности через source.joins или транзитивную связь">
                                            <RefPicker
                                                value={join} options={joinOptions} glyph="↳"
                                                placeholder="Без звена — атрибут своей сущности"
                                                onChange={(v) => commit((d) => {
                                                    listSet(d, viewId, ['table', 'columns'], i, 'join', v || undefined);
                                                    listSet(d, viewId, ['table', 'columns'], i, 'attribute', undefined);
                                                    listSet(d, viewId, ['table', 'columns'], i, 'linkageAttribute', undefined);
                                                    if (!v) listSet(d, viewId, ['table', 'columns'], i, 'aggregate', undefined);
                                                })}
                                            />
                                        </Row>

                                        {join && info && (
                                            <div className={cx('vcl-target', info.problem && 'vcl-target--bad')}>
                                                <span className="vcl-target__ico"><Icon name="join" /></span>
                                                <span className="vcl-target__text">
                                                    Атрибуты берутся из <b>{targetName || '—'}</b>
                                                    <code>{info.targetFqid ?? 'цель не определена'}</code>
                                                </span>
                                                {info.problem && <span className="vcl-target__warn">{info.problem}</span>}
                                            </div>
                                        )}

                                        {!aggregate && (
                                            <Row label="Атрибут" hint={join ? `Сущность звена: ${targetName || '—'}` : 'Атрибут сущности представления'}>
                                                <RefPicker
                                                    value={attrId} options={attrOptions} glyph="▦"
                                                    placeholder={targetAttrs.length ? 'Атрибут сущности' : 'Атрибуты не найдены'}
                                                    onChange={(v) => commit((d) => {
                                                        listSet(d, viewId, ['table', 'columns'], i, 'attribute', v || undefined);
                                                        if (v) listSet(d, viewId, ['table', 'columns'], i, 'linkageAttribute', undefined);
                                                    })}
                                                />
                                            </Row>
                                        )}

                                        {!aggregate && join && linkageAttrOptions.length > 0 && (
                                            <Row label="Атрибут связи" hint="Вместо атрибута сущности — значение из attributes[] самой связи">
                                                <RefPicker
                                                    value={linkageAttrId} options={linkageAttrOptions} glyph="⇄"
                                                    placeholder="Не используется"
                                                    onChange={(v) => commit((d) => {
                                                        listSet(d, viewId, ['table', 'columns'], i, 'linkageAttribute', v || undefined);
                                                        if (v) listSet(d, viewId, ['table', 'columns'], i, 'attribute', undefined);
                                                    })}
                                                />
                                            </Row>
                                        )}

                                        {aggregate && (
                                            <Row label="Агрегация" hint="Количество связанных объектов; атрибут в такой колонке игнорируется">
                                                <span className="vcl-agg">∑ {str(c?.aggregate?.type) || 'count'}</span>
                                            </Row>
                                        )}

                                        <Row label="Элемент управления">
                                            <RefPicker
                                                value={ctl}
                                                options={[
                                                    { value: '', label: 'По умолчанию', hint: 'Выбирается по типу атрибута', group: '' },
                                                    ...controlChoices.map((t) => ({
                                                        value: t, label: normalizeControlType(t),
                                                        hint: isLegacyControlType(t) ? 'устаревший тип' : t,
                                                        group: t === 'tree_path' ? 'Специальные' : isLegacyControlType(t) ? 'Устаревшие' : 'Допустимые',
                                                        badge: t === 'tree_path' ? 'tree' : undefined,
                                                    })),
                                                ]}
                                                glyph="▣" placeholder="По умолчанию"
                                                onChange={(v) => setColPath(i, ['control'], v ? { ...(c?.control ?? {}), type: v } : undefined)}
                                            />
                                        </Row>

                                        <ControlFields control={c?.control} onSet={(f, v) => setColPath(i, ['control', f], v)} />

                                        {dataType === 'Counter' && (
                                            <Row label="Цветовая схема">
                                                <RefPicker
                                                    value={str(c?.counterColorPattern)} glyph="◐" placeholder="По умолчанию"
                                                    options={arr((schema as any)?.counterColorPatterns).map((p: any) => ({
                                                        value: str(p.id), label: str(p.id), hint: `${p.yellow} / ${p.red}`, group: 'Схемы',
                                                    }))}
                                                    onChange={(v) => setCol(i, 'counterColorPattern', v || undefined)}
                                                />
                                            </Row>
                                        )}

                                        {attr?.dataType === 'Table' && (
                                            <Row label="Вложенные атрибуты" hint="Атрибуты таблицы выводятся как отдельные подстолбцы">
                                                <InlineText
                                                    value={arr(c?.use).map((x: any) => x.attribute).join(', ')}
                                                    placeholder="attr1, attr2"
                                                    onCommit={(v) => setCol(i, 'use', v ? v.split(',').map((s) => ({ attribute: s.trim() })).filter((x) => x.attribute) : undefined)}
                                                />
                                            </Row>
                                        )}

                                        <Row label="Ширина">
                                            <div className="vcl-width">
                                                {(['default', 'min', 'max'] as const).map((k) => (
                                                    <label key={k} className="vcl-width__field">
                                                        <span>{k === 'default' ? 'По умолчанию' : k === 'min' ? 'Минимум' : 'Максимум'}</span>
                                                        <input
                                                            key={`${k}:${numOr(width[k]) ?? ''}`}
                                                            type="number" className="vcl-input vcl-input--num" min={1}
                                                            defaultValue={numOr(width[k]) ?? ''}
                                                            onKeyDown={(e) => e.stopPropagation()}
                                                            onBlur={(e) => commit((d) => setColumnWidth(d, viewId, i, k, e.target.value === '' ? undefined : Number(e.target.value)))}
                                                        />
                                                        <i>px</i>
                                                    </label>
                                                ))}
                                            </div>
                                        </Row>

                                        <ToggleRow
                                            label="Видим по умолчанию" checked={visible}
                                            onChange={(v) => setColPath(i, ['layout', 'visible'], v ? undefined : false)}
                                        />

                                        {!isTree && (
                                            <Row label="Действия в ячейке" hint="Кнопки, появляющиеся при наведении на ячейку">
                                                <div className="vcl-cellactions">
                                                    {arr(c?.actions).map((a: any, ai: number) => (
                                                        <div key={ai} className="vcl-cellaction">
                                                            <RefPicker
                                                                value={str(a?.action)} glyph="▶" placeholder="Действие"
                                                                options={arr((schema as any)?.actions).map((x: any) => ({
                                                                    value: str(x.id), label: str(x.name) || str(x.id), hint: str(x.type), group: 'Действия домена',
                                                                }))}
                                                                onChange={(v) => setColPath(i, ['actions', ai, 'action'], v || undefined)}
                                                            />
                                                            <InlineText
                                                                value={str(a?.control?.icon)} placeholder="iconsEdit"
                                                                onCommit={(v) => setColPath(i, ['actions', ai, 'control'], { type: 'regular_button', icon: v || undefined })}
                                                            />
                                                            <IconButton
                                                                icon="trash" intent="danger" size="sm" label="Убрать действие"
                                                                onClick={() => setCol(i, 'actions', arr(c?.actions).filter((_: any, k: number) => k !== ai))}
                                                            />
                                                        </div>
                                                    ))}
                                                    <button
                                                        className="ent-btn ent-btn--sm"
                                                        onClick={() => setCol(i, 'actions', [...arr(c?.actions), { control: { type: 'regular_button', icon: 'iconsEdit' } }])}
                                                    >+ Действие</button>
                                                </div>
                                            </Row>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="ent-hint">
                    Всего столбцов: {columns.length}
                    {autoCfg ? ' + автосбор' : ''}
                    {inh.mode ? ' + наследование' : ''}
                    {counts.join + counts.transitive > 0 ? ` · через звенья: ${counts.join + counts.transitive}` : ''}
                </div>
            </SectionCard>

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить столбец «${pendingDelete?.id ?? ''}»?`}
                confirmLabel="Удалить столбец"
                description={(
                    <div className="ent">
                        <p style={{ marginTop: 8 }}>
                            Столбец <b>{pendingDelete?.label}</b> будет удалён из таблицы представления.
                            Данные сущности не затрагиваются.
                        </p>
                        {affectedBindings > 0 && (
                            <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                                Привязок сортировки к этому столбцу: <b>{affectedBindings}</b> — будут сняты автоматически.
                                {isDefaultSorting && ' Столбец назначен сортировкой по умолчанию — настройка будет очищена.'}
                            </div>
                        )}
                        <p className="ent-hint" style={{ marginTop: 10 }}>Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                )}
                onCancel={() => setPendingDelete(null)}
                onConfirm={confirmDelete}
            />
        </div>
    );
};

export { SYSTEM_VIEW_ATTRS };
export type { ControlContext };
import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { cx, EmptyState, InlineText, useRowDrag } from '../entities/ui';
import { RefPicker, SectionCard } from './view-ui';
import { IconButton, IconGrip } from '../../ui/icon-button';
import { Icon } from '../../ui/icons';
import { fqidOf } from './view-model';
import { updateViewPath } from './view-handlers';
import { allLinkages, resolveLinkage, shortRef } from '../transitiveLinkages/transitive-model';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const low = (v: unknown): string => str(v).trim().toLowerCase();

function uniqueId(seed: string, used: Set<string>): string {
    const base = seed.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 28) || 'join';
    let id = base; let n = 2;
    while (used.has(id)) id = `${base}${n++}`;
    return id;
}

const linkageRefOf = (v: unknown): { ref: string; form: 'string' | 'object' } =>
    typeof v === 'object' && v ? { ref: str((v as any).id), form: 'object' } : { ref: str(v), form: 'string' };

function rootEntityOf(schema: any, raw: any): string {
    const src = raw?.source;
    if (str(raw?.type) === 'tree') {
        const tid = str(src?.tree) || str(raw?.tree);
        const tree = arr(schema?.trees).find((t: any) => low(t?.id) === low(tid));
        return str(tree?.hierarchy?.entity) || str(src?.entity);
    }
    return str(src?.entity) || str(raw?.entity);
}

function entityName(schema: any, mi: any, fqid: string): string {
    if (!fqid) return '';
    const rec = (mi as any)?.entitiesByFqid?.[low(fqid)];
    if (rec?.name) return str(rec.name);
    const localId = low(fqid).split('/').pop();
    const e = arr(schema?.entities).find((x: any) => low(x?.id) === localId);
    return str(e?.name) || str(fqid.split('/').pop());
}

/** Как записать сущность в YAML: свой домен — локальный id, чужой — полный FQID. */
function writeEntityRef(schema: any, mi: any, fqid: string): string {
    const l = low(fqid);
    if (!l) return '';
    const [domain, local] = l.includes('/') ? [l.slice(0, l.indexOf('/')), l.slice(l.indexOf('/') + 1)] : ['', l];
    const current = low(schema?.metadata?.id);
    const rec = (mi as any)?.entitiesByFqid?.[l];
    const originalId = str(rec?.entityId ?? rec?.id)
        || str(arr(schema?.entities).find((x: any) => low(x?.id) === local)?.id) || local;
    if (!domain || domain === current) return originalId;
    return `${str(rec?.domainId) || domain}/${originalId}`;
}

interface JoinRow {
    index: number;
    id: string;
    linkageRef: string;
    form: 'string' | 'object';
    entity: string;
    side?: 1 | 2;
    description: string;
    targetFqid: string | null;
    targetName: string;
    linkageName: string;
    usedBy: number;
    problem?: string;
}

interface Props { viewId: string; raw: Record<string, unknown> }

export const ViewSourceJoins: FC<Props> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const [openIdx, setOpenIdx] = useState<number | null>(null);
    const [query, setQuery] = useState('');
    const [showTransitive, setShowTransitive] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<JoinRow | null>(null);

    const isTree = str(raw.type) === 'tree';
    const rootRef = rootEntityOf(schema, raw);
    const rootFqid = rootRef ? fqidOf(schema, rootRef) : '';
    const source = (raw.source as Record<string, any> | undefined) ?? {};
    const joinsRaw = arr(source.joins);

    const usage = useMemo(() => {
        const m = new Map<string, number>();
        for (const c of arr((raw.table as any)?.columns)) {
            const j = low(c?.join);
            if (j) m.set(j, (m.get(j) ?? 0) + 1);
        }
        for (const f of arr((raw.table as any)?.filter?.linkages?.use)) {
            const j = low(f?.join);
            if (j) m.set(j, (m.get(j) ?? 0) + 1);
        }
        return m;
    }, [raw]);

    const rows = useMemo<JoinRow[]>(() => joinsRaw.map((j: any, index: number) => {
        const { ref, form } = linkageRefOf(j?.linkage);
        const l = resolveLinkage(schema, modelIndex, ref);
        const explicit = str(j?.entity);
        const side = Number(j?.side) === 1 || Number(j?.side) === 2 ? (Number(j?.side) as 1 | 2) : undefined;
        let target: string | null = null;
        if (explicit) target = fqidOf(schema, explicit);
        else if (l) {
            const s1 = low(l.side1Fqid), s2 = low(l.side2Fqid);
            if (side === 1) target = str(l.side2Fqid);
            else if (side === 2) target = str(l.side1Fqid);
            else if (s1 === low(rootFqid)) target = str(l.side2Fqid);
            else if (s2 === low(rootFqid)) target = str(l.side1Fqid);
            else target = str(l.side2Fqid) || null;
        }
        const id = str(j?.id);
        return {
            index, id, linkageRef: ref, form, entity: explicit, side,
            description: str(j?.description),
            targetFqid: target,
            targetName: target ? entityName(schema, modelIndex, target) : '',
            linkageName: str(l?.name) || str(l?.id) || ref,
            usedBy: usage.get(low(id)) ?? 0,
            problem: !ref ? 'не выбрана связь' : !l ? 'связь не найдена' : !target ? 'цель не определена' : undefined,
        };
    }), [joinsRaw, schema, modelIndex, rootFqid, usage]);

    const visible = useMemo(() => {
        const q = low(query);
        if (!q) return rows;
        return rows.filter((r) => low(r.id).includes(q) || low(r.linkageRef).includes(q)
            || low(r.targetName).includes(q) || low(r.entity).includes(q));
    }, [rows, query]);

    const transitiveCount = useMemo(() => {
        let n = 0;
        const walk = (nodes: any[]) => nodes.forEach((j) => { if (j?.id) n++; walk(arr(j?.joins)); });
        for (const t of arr(schema?.transitiveLinkages)) {
            if (!rootFqid || fqidOf(schema, str(t?.entity)) === rootFqid) walk(arr(t?.joins));
        }
        return n;
    }, [schema, rootFqid]);

    const linkageOptions = useMemo(() => {
        const seen = new Set<string>();
        const out: any[] = [];
        for (const l of allLinkages(schema, modelIndex) as any[]) {
            const ref = str(l?.writeRef ?? l?.id ?? '');
            if (!ref || seen.has(low(ref))) continue;
            seen.add(low(ref));
            out.push({
                value: ref, label: str(l?.name) || str(l?.id) || ref,
                hint: `${shortRef(str(l?.side1Fqid))} ↔ ${shortRef(str(l?.side2Fqid))}`,
                group: l?.external ? `Внешние · ${l?.domainId}` : l?.inDraft ? 'Связи домена' : 'Связи модели',
                badge: str(l?.type),
            });
        }
        return out;
    }, [schema, modelIndex]);

    const entityOptionsFor = (linkageRef: string) => {
        const l = (allLinkages(schema, modelIndex) as any[]).find(
            (x) => low(x?.writeRef ?? x?.id) === low(linkageRef) || low(x?.id) === low(linkageRef),
        );
        if (!l) return [];
        const sides = [str(l.side1Fqid), str(l.side2Fqid)].filter(Boolean).map(low);
        const current = low(schema?.metadata?.id);
        return sides.map((f) => ({
            value: writeEntityRef(schema, modelIndex, f),
            label: entityName(schema, modelIndex, f),
            hint: f,
            group: f.split('/')[0] === current ? 'Стороны связи' : `Внешний домен · ${f.split('/')[0]}`,
            badge: f.split('/')[0] === current ? 'side' : 'FQID',
        }));
    };

    const write = (next: any[]) => commit((d) => {
        const src = d.get(['views', arr(d.get(['views'])).findIndex((v: any) => str(v?.id) === viewId), 'source']);
        if (!src || typeof src !== 'object') {
            updateViewPath(d, viewId, ['source'], isTree
                ? { type: 'operational', tree: str(raw.tree) || undefined, joins: next }
                : { type: 'operational', joins: next });
        } else {
            updateViewPath(d, viewId, ['source', 'joins'], next.length ? next : undefined);
        }
    });

    const patchRow = (index: number, patch: Record<string, unknown>) => {
        const next = joinsRaw.slice();
        const node = { ...(next[index] ?? {}) };
        for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === '') delete node[k]; else node[k] = v;
        }
        next[index] = node;
        write(next);
    };

    const setLinkage = (index: number, ref: string) => {
        const cur = linkageRefOf(joinsRaw[index]?.linkage);
        patchRow(index, { linkage: cur.form === 'object' ? { id: ref } : ref });
    };

    const addJoin = () => {
        const used = new Set(joinsRaw.map((j: any) => str(j?.id)).filter(Boolean));
        const id = uniqueId('join', used);
        write([...joinsRaw, { id, linkage: '' }]);
        setOpenIdx(joinsRaw.length);
        toast.success(`Звено «${id}» добавлено`, 'Выберите связь.');
    };

    /** Авто-звенья из иерархии дерева: children[].linkage + entity ребёнка. */
    const buildFromTree = () => {
        const tid = str(source.tree) || str(raw.tree);
        const tree = arr(schema?.trees).find((t: any) => low(t?.id) === low(tid));
        if (!tree) { toast.error('Дерево не найдено'); return; }
        const used = new Set(joinsRaw.map((j: any) => str(j?.id)).filter(Boolean));
        const existing = new Set(joinsRaw.map((j: any) => `${low(linkageRefOf(j?.linkage).ref)}|${low(j?.entity)}`));
        const added: any[] = [];
        const walk = (node: any) => {
            for (const ch of arr(node?.children)) {
                const lref = str(ch?.linkage);
                const ent = str(ch?.entity);
                const key = `${low(lref)}|${low(ent)}`;
                if (lref && ent && !existing.has(key)) {
                    existing.add(key);
                    const id = uniqueId(`${ent.split('/').pop()}Link`, used);
                    used.add(id);
                    added.push({ id, linkage: lref, entity: ent });
                }
                walk(ch);
            }
        };
        walk(tree.hierarchy);
        if (!added.length) { toast.success('Новых звеньев не найдено', 'Все связи иерархии уже добавлены.'); return; }
        write([...joinsRaw, ...added]);
        toast.success(`Добавлено звеньев: ${added.length}`, 'Из иерархии дерева.');
    };

    const drag = useRowDrag(
        (f, t) => {
            const next = joinsRaw.slice();
            const [n] = next.splice(visible[f].index, 1);
            next.splice(visible[t].index, 0, n);
            write(next);
        },
        visible.length > 1 && !query,
    );

    const confirmDelete = () => {
        if (!pendingDelete) return;
        const { id, index } = pendingDelete;
        commit((d) => {
            const next = joinsRaw.filter((_: any, i: number) => i !== index);
            updateViewPath(d, viewId, ['source', 'joins'], next.length ? next : undefined);
            const cols = arr((raw.table as any)?.columns);
            if (cols.some((c: any) => str(c?.join) === id)) {
                updateViewPath(d, viewId, ['table', 'columns'], cols.map((c: any) => {
                    if (str(c?.join) !== id) return c;
                    const copy = { ...c }; delete copy.join; delete copy.aggregate; return copy;
                }));
            }
        });
        setPendingDelete(null);
        setOpenIdx(null);
        toast.success(`Звено «${id}» удалено`, pendingDelete.usedBy ? `Очищено столбцов: ${pendingDelete.usedBy}` : 'Отмена — Ctrl+Z');
    };

    return (
        <SectionCard
            title="Звенья связей"
            tone="--ent-cyan"
            hint="source.joins открывает атрибуты связанных сущностей в столбцах и фильтрах"
            extra={(
                <div className="vw-card__actions">
                    {isTree && (
                        <button className="ent-btn ent-btn--sm" title="Создать звенья из связей иерархии дерева" onClick={buildFromTree}>
                            ⌸ Из иерархии
                        </button>
                    )}
                    <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={addJoin}>+ Звено</button>
                </div>
            )}
        >
            <div className="vsj-bar">
                <span className="vsj-root" title={rootFqid}>
                    <Icon name="join" />
                    <span>{entityName(schema, modelIndex, rootFqid) || shortRef(rootRef) || 'сущность не задана'}</span>
                </span>
                <span className="vsj-count">{rows.length} звеньев</span>
                {transitiveCount > 0 && (
                    <button
                        className={cx('vsj-transbtn', showTransitive && 'vsj-transbtn--on')}
                        onClick={() => setShowTransitive((v) => !v)}
                        title="Транзитивные звенья доступны в столбцах напрямую — заводить их здесь не нужно"
                    >
                        ↳ {transitiveCount} транзитивных {showTransitive ? '▴' : '▾'}
                    </button>
                )}
                <div className="ent-toolbar__spacer" />
                {rows.length > 6 && (
                    <input
                        className="vsj-search" value={query} onChange={(e) => setQuery(e.target.value)}
                        placeholder="Поиск звена…"
                    />
                )}
            </div>

            {showTransitive && (
                <div className="vsj-transitive">
                    Транзитивные звенья объявлены в разделе «Транзитивные связи» и уже доступны
                    в поле <code>join</code> столбцов. Дублировать их в <code>source.joins</code> не требуется.
                </div>
            )}

            {rows.length === 0 && (
                <EmptyState
                    icon="⇄"
                    title="Звеньев нет"
                    hint={isTree
                        ? 'Нажмите «Из иерархии» — звенья соберутся из связей дерева автоматически.'
                        : 'Добавьте звено, чтобы выводить атрибуты связанных объектов в столбцах.'}
                />
            )}

            <div className="vsj-list">
                {visible.map((r, ri) => {
                    const open = openIdx === r.index;
                    return (
                        <div key={r.id || `i${r.index}`} className="vsj-item">
                            <div
                                className={cx('vsj-row', open && 'vsj-row--open', r.problem && 'vsj-row--bad', drag.rowClass(ri))}
                                {...drag.row(ri)}
                            >
                                <span className="vsj-ord">{r.index + 1}</span>
                                <code className="vsj-id" title={r.id}>{r.id}</code>
                                <span className="vsj-link" title={r.linkageRef || 'связь не выбрана'}>
                                    {r.linkageName || '— связь не выбрана —'}
                                </span>
                                <span className="vsj-arrow">→</span>
                                <span className={cx('vsj-target', !r.targetName && 'vsj-target--empty')}>
                                    {r.targetName || 'цель не определена'}
                                </span>
                                {r.usedBy > 0 && <span className="vsj-use" title={`${r.usedBy} столбцов используют звено`}>{r.usedBy}</span>}
                                {r.problem && <span className="vsj-warn" title={r.problem}><Icon name="alert" /></span>}
                                <div className="vsj-actions">
                                    <IconButton
                                        icon="settings" size="sm" intent="accent" active={open}
                                        label={open ? 'Свернуть' : 'Связь, целевая сущность, сторона'}
                                        onClick={() => setOpenIdx(open ? null : r.index)}
                                    />
                                    <IconButton
                                        icon="trash" size="sm" intent="danger" label="Удалить звено"
                                        onClick={() => setPendingDelete(r)}
                                    />
                                    <IconGrip handleProps={drag.handle(ri) as Record<string, unknown>} />
                                </div>
                            </div>

                            {open && (
                                <div className="vsj-panel">
                                    <div className="vsj-field">
                                        <label>ID звена</label>
                                        <InlineText
                                            mono value={r.id}
                                            validate={(v) => {
                                                if (!v) return 'ID обязателен';
                                                if (!/^[A-Za-z][A-Za-z0-9_]{0,29}$/.test(v)) return 'Латиница, цифры, _, до 30 символов';
                                                if (joinsRaw.some((j: any, i: number) => i !== r.index && str(j?.id) === v)) return 'Такой ID уже есть';
                                                return null;
                                            }}
                                            onCommit={(v) => {
                                                if (v === r.id) return;
                                                commit((d) => {
                                                    const next = joinsRaw.slice();
                                                    next[r.index] = { ...next[r.index], id: v };
                                                    updateViewPath(d, viewId, ['source', 'joins'], next);
                                                    const cols = arr((raw.table as any)?.columns);
                                                    if (cols.some((c: any) => str(c?.join) === r.id)) {
                                                        updateViewPath(d, viewId, ['table', 'columns'],
                                                            cols.map((c: any) => str(c?.join) === r.id ? { ...c, join: v } : c));
                                                    }
                                                });
                                                toast.success(`Звено переименовано в «${v}»`);
                                            }}
                                        />
                                    </div>

                                    <div className="vsj-field">
                                        <label>Связь</label>
                                        <RefPicker
                                            value={r.linkageRef} options={linkageOptions} glyph="⇄"
                                            placeholder="Выберите связь" title={`Связь звена ${r.id}`}
                                            onChange={(v) => setLinkage(r.index, v)}
                                        />
                                    </div>

                                    <div className="vsj-field">
                                        <label>Целевая сущность</label>
                                        <RefPicker
                                            value={r.entity} options={entityOptionsFor(r.linkageRef)} glyph="◈"
                                            placeholder="Определяется автоматически"
                                            title="Полиморфная цель звена"
                                            onChange={(v) => patchRow(r.index, { entity: v || undefined })}
                                        />
                                    </div>

                                    <div className="vsj-field vsj-field--narrow">
                                        <label>Сторона</label>
                                        <div className="vsj-side">
                                            {[undefined, 1, 2].map((s) => (
                                                <button
                                                    key={String(s)}
                                                    className={cx('vsj-sidebtn', r.side === s && 'vsj-sidebtn--on')}
                                                    onClick={() => patchRow(r.index, { side: s })}
                                                >{s === undefined ? 'Авто' : `Сторона ${s}`}</button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="vsj-field vsj-field--wide">
                                        <label>Описание</label>
                                        <InlineText
                                            value={r.description} placeholder="Что означает этот переход (видно только в схеме)"
                                            onCommit={(v) => patchRow(r.index, { description: v || undefined })}
                                        />
                                    </div>

                                    <div className="vsj-field vsj-field--wide">
                                        <label>Форма записи</label>
                                        <button
                                            className="vsj-formbtn"
                                            onClick={() => patchRow(r.index, {
                                                linkage: r.form === 'object' ? r.linkageRef : { id: r.linkageRef },
                                            })}
                                        >
                                            {r.form === 'object' ? 'linkage: { id }' : 'linkage: строка'} → переключить
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить звено «${pendingDelete?.id ?? ''}»?`}
                confirmLabel="Удалить звено"
                description={(
                    <div className="ent">
                        <p style={{ marginTop: 8 }}>
                            Связь <b>{pendingDelete?.linkageName}</b> перестанет быть доступной в столбцах этого представления.
                        </p>
                        {!!pendingDelete?.usedBy && (
                            <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                                Столбцов используют звено: <b>{pendingDelete.usedBy}</b> — поле <code>join</code> будет очищено.
                            </div>
                        )}
                        <p className="ent-hint" style={{ marginTop: 10 }}>Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                )}
                onCancel={() => setPendingDelete(null)}
                onConfirm={confirmDelete}
            />
        </SectionCard>
    );
};
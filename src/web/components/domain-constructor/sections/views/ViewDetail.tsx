import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { copyText, downloadText, safeFileName } from '../../ui/text-io';
import { cx, EmptyState, Field, InlineText, IssueList } from '../entities/ui';
import { IconButton } from '../../ui/icon-button';
import { RefPicker } from '../../ui/picker';
import { useClickOutside } from '../../ui/use-click-outside';
import { ViewMainTab } from './ViewMainTab';
import { ViewColumnsTab } from './ViewColumnsTab';
import { ViewTableTab } from './ViewTableTab';
import { EntityWidgetsTab } from './EntityWidgetsTab';
import { EntityGroupsTab } from './EntityGroupsTab';
import { EntityCardsTab } from './EntityCardsTab';
import { ViewUsagesTab } from './ViewUsagesTab';
import { EntityStructureWorkspace } from './structure/EntityStructureWorkspace';
import { FormPreview } from './structure/FormPreview';
import { ListPreview } from './ListPreview';
import { TreePreview } from './TreePreview';
import { TabsListPreview } from './TabsListPreview';
import { DashboardPreview } from './DashboardPreview';
import { Row, SectionCard } from './view-ui';
import {
    entityInfo, exportViewAsJson, exportViewAsYaml, findPublishedView, findViewUsages,
    fqidOf, TAB_LABELS, tabsForView, validateView, validateViewId, viewFqid,
    viewIndexAvailable, viewTypeMeta, type ViewTab, type ViewType,
} from './view-model';
import { duplicateView, readView, renameView, updateViewPath } from './view-handlers';
import { allLinkages, resolveLinkage, shortRef } from '../transitiveLinkages/transitive-model';
import { VIEW_DELETE_EVENT } from './ViewsSection';
import { CollapseButton, useCollapsed } from '../../ui/collapse';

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

/* ═══════════════ Звенья связей дерева ═══════════════ */

const TreeSourceJoins: FC<{ viewId: string; raw: Record<string, unknown> }> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const [openIdx, setOpenIdx] = useState<number | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; index: number; used: number } | null>(null);
    const [folded, setFolded] = useState(false);

    const source = (raw.source as Record<string, any> | undefined) ?? {};
    const joinsRaw = arr(source.joins);
    const treeId = str(source.tree) || str(raw.tree);
    const tree = arr((schema as any).trees).find((t: any) => low(t?.id) === low(treeId));
    const rootRef = str(tree?.hierarchy?.entity);
    const rootFqid = rootRef ? fqidOf(schema, rootRef) : '';

    const usage = useMemo(() => {
        const m = new Map<string, number>();
        for (const c of arr((raw.table as any)?.columns)) {
            const j = low(c?.join); if (j) m.set(j, (m.get(j) ?? 0) + 1);
        }
        return m;
    }, [raw]);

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
                group: l?.external ? `Внешние · ${l?.domainId}` : l?.inDraft ? 'Связи домена' : 'Модель инсталляции',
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
        const current = low((schema as any)?.metadata?.id);
        return [str(l.side1Fqid), str(l.side2Fqid)].filter(Boolean).map((f) => {
            const fl = low(f);
            const foreign = fl.split('/')[0] !== current;
            return {
                value: foreign ? f : str(arr((schema as any).entities).find((e: any) => low(e?.id) === fl.split('/').pop())?.id) || fl.split('/').pop(),
                label: entityInfo(schema, modelIndex, fl).name || shortRef(fl),
                hint: fl,
                group: foreign ? `Внешний домен · ${fl.split('/')[0]}` : 'Стороны связи',
                badge: foreign ? 'FQID' : 'side',
            };
        });
    };

    const rows = useMemo(() => joinsRaw.map((j: any, index: number) => {
        const { ref, form } = linkageRefOf(j?.linkage);
        const l = resolveLinkage(schema, modelIndex, ref);
        const explicit = str(j?.entity);
        const side = Number(j?.side) === 1 || Number(j?.side) === 2 ? Number(j?.side) : undefined;
        let target = '';
        if (explicit) target = fqidOf(schema, explicit);
        else if (l) {
            const s1 = low(l.side1Fqid), s2 = low(l.side2Fqid);
            target = side === 1 ? s2 : side === 2 ? s1 : s1 === low(rootFqid) ? s2 : s2 === low(rootFqid) ? s1 : s2;
        }
        const id = str(j?.id);
        return {
            index, id, ref, form, entity: explicit, side,
            description: str(j?.description),
            targetName: target ? entityInfo(schema, modelIndex, target).name : '',
            linkageName: str(l?.name) || str(l?.id) || ref,
            used: usage.get(low(id)) ?? 0,
            problem: !ref ? 'не выбрана связь' : !l ? 'связь не найдена' : !target ? 'цель не определена' : '',
        };
    }), [joinsRaw, schema, modelIndex, rootFqid, usage]);

    const write = (next: any[]) => commit((d) => {
        const vi = arr(d.get(['views'])).findIndex((v: any) => str(v?.id) === viewId);
        if (vi < 0) return;
        const src = d.get(['views', vi, 'source']);
        if (!src || typeof src !== 'object') {
            updateViewPath(d, viewId, ['source'], { type: 'operational', tree: treeId || undefined, joins: next });
        } else {
            updateViewPath(d, viewId, ['source', 'joins'], next.length ? next : undefined);
        }
    });

    const patch = (index: number, p: Record<string, unknown>) => {
        const next = joinsRaw.slice();
        const node = { ...(next[index] ?? {}) };
        for (const [k, v] of Object.entries(p)) { if (v === undefined || v === '') delete node[k]; else node[k] = v; }
        next[index] = node;
        write(next);
    };

    const addJoin = () => {
        const used = new Set(joinsRaw.map((j: any) => str(j?.id)).filter(Boolean));
        const id = uniqueId('join', used);
        write([...joinsRaw, { id, linkage: '' }]);
        setOpenIdx(joinsRaw.length);
        setFolded(false);
        toast.success(`Звено «${id}» добавлено`, 'Выберите связь.');
    };

    const buildFromHierarchy = () => {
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
        if (!added.length) { toast.success('Новых звеньев нет', 'Все связи иерархии уже добавлены.'); return; }
        write([...joinsRaw, ...added]);
        setFolded(false);
        toast.success(`Добавлено звеньев: ${added.length}`, 'Из иерархии дерева.');
    };

    return (
        <SectionCard
            title="Звенья связей"
            tone="--ent-cyan"
            hint="source.joins открывает атрибуты связанных сущностей в столбцах дерева"
            extra={(
                <div className="vw-card__actions">
                    <button className="ent-btn ent-btn--sm" onClick={buildFromHierarchy} title="Создать звенья из связей иерархии дерева">⌸ Из иерархии</button>
                    <button className="ent-btn ent-btn--sm" onClick={() => setFolded((v) => !v)}>{folded ? '▾ Показать' : '▴ Свернуть'}</button>
                    <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={addJoin}>+ Звено</button>
                </div>
            )}
        >
            <div className="vsj-bar">
                <span className="vsj-root">◈ {entityInfo(schema, modelIndex, rootFqid).name || shortRef(rootRef) || 'сущность не задана'}</span>
                <span className="vsj-count">{rows.length} звеньев</span>
                {treeId && <span className="vsj-count">дерево {treeId}</span>}
            </div>

            {!folded && rows.length === 0 && (
                <EmptyState icon="⇄" title="Звеньев нет" hint="Нажмите «Из иерархии» — звенья соберутся из связей дерева автоматически." />
            )}

            {!folded && (
                <div className="vsj-list">
                    {rows.map((r) => {
                        const open = openIdx === r.index;
                        return (
                            <div key={r.id || `i${r.index}`} className="vsj-item">
                                <div className={cx('vsj-row', open && 'vsj-row--open', r.problem && 'vsj-row--bad')}>
                                    <span className="vsj-ord">{r.index + 1}</span>
                                    <code className="vsj-id">{r.id}</code>
                                    <span className="vsj-link">{r.linkageName || '— связь не выбрана —'}</span>
                                    <span className="vsj-arrow">→</span>
                                    <span className={cx('vsj-target', !r.targetName && 'vsj-target--empty')}>{r.targetName || 'цель не определена'}</span>
                                    {r.used > 0 && <span className="vsj-use">{r.used}</span>}
                                    <div className="vsj-actions">
                                        <IconButton icon="settings" size="sm" intent="accent" active={open}
                                            label={open ? 'Свернуть' : 'Связь, цель, сторона'}
                                            onClick={() => setOpenIdx(open ? null : r.index)} />
                                        <IconButton icon="trash" size="sm" intent="danger" label="Удалить звено"
                                            onClick={() => setPendingDelete({ id: r.id, index: r.index, used: r.used })} />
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
                                                value={r.ref} options={linkageOptions} glyph="⇄"
                                                placeholder="Выберите связь" title={`Связь звена ${r.id}`}
                                                onChange={(v) => patch(r.index, { linkage: r.form === 'object' ? { id: v } : v })}
                                            />
                                        </div>
                                        <div className="vsj-field">
                                            <label>Целевая сущность</label>
                                            <RefPicker
                                                value={r.entity} options={entityOptionsFor(r.ref).map(item => ({ ...item, value: item.value ?? '' }))} glyph="◈"
                                                placeholder="Определяется автоматически" title="Цель звена"
                                                onChange={(v) => patch(r.index, { entity: v || undefined })}
                                            />
                                        </div>
                                        <div className="vsj-field vsj-field--narrow">
                                            <label>Сторона</label>
                                            <div className="vsj-side">
                                                {[undefined, 1, 2].map((s) => (
                                                    <button key={String(s)} className={cx('vsj-sidebtn', r.side === s && 'vsj-sidebtn--on')}
                                                        onClick={() => patch(r.index, { side: s })}>{s === undefined ? 'Авто' : `Сторона ${s}`}</button>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="vsj-field vsj-field--wide">
                                            <label>Описание</label>
                                            <InlineText value={r.description} placeholder="Что означает этот переход"
                                                onCommit={(v) => patch(r.index, { description: v || undefined })} />
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить звено «${pendingDelete?.id ?? ''}»?`}
                confirmLabel="Удалить звено"
                description={(
                    <div className="ent">
                        <p style={{ marginTop: 8 }}>Связь перестанет быть доступной в столбцах дерева.</p>
                        {!!pendingDelete?.used && (
                            <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                                Столбцов используют звено: <b>{pendingDelete.used}</b> — поле <code>join</code> будет очищено.
                            </div>
                        )}
                        <p className="ent-hint" style={{ marginTop: 10 }}>Отменить — ↶ (Ctrl+Z).</p>
                    </div>
                )}
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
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
                    toast.success(`Звено «${id}» удалено`, 'Отмена — Ctrl+Z');
                }}
            />
        </SectionCard>
    );
};

/* ═══════════════ Гейт ═══════════════ */

export const ViewDetail: FC = () => {
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const viewId = useMemo(() => {
        const k = typeof selectionKey === 'string' ? selectionKey : '';
        return k.startsWith('view:') ? k.slice(5).split('/')[0] || null : null;
    }, [selectionKey]);

    if (!viewId) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState icon="▤" title="Выберите представление слева"
                    hint="Формы описывают интерфейс объекта. Списки, деревья, дашборды и навигация — интерфейсы уровня домена." />
            </div>
        );
    }
    return <ViewDetailBody key={viewId} viewId={viewId} />;
};

/* ═══════════════ Тело: все хуки до первого return ═══════════════ */

const ViewDetailBody: FC<{ viewId: string }> = ({ viewId }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const requestUiRulesForView = useEditorStore((s) => s.requestUiRulesForView);

    const [tab, setTab] = useState<ViewTab>('main');
    const [exportOpen, setExportOpen] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.view`);
    const exportRef = useClickOutside<HTMLDivElement>(exportOpen, () => setExportOpen(false));

    const raw = useMemo(() => readView(doc, viewId), [doc, schema, viewId]);
    const type = String(raw?.type ?? 'list') as ViewType;
    const tabs = useMemo(() => tabsForView(type), [type]);


    useEffect(() => { setTab('main'); }, [viewId]);
    useEffect(() => { if (!tabs.includes(tab)) setTab('main'); }, [tabs, tab]);

    const validation = useMemo(() => (raw ? validateView(schema, modelIndex, raw, doc) : null), [schema, modelIndex, raw, doc]);
    const usages = useMemo(() => (schema ? findViewUsages(schema, viewId, doc) : []), [schema, doc, viewId]);
    const yaml = useMemo(() => (tab === 'yaml' ? exportViewAsYaml(doc, viewId) : ''), [doc, schema, viewId, tab]);
    const takenIds = useMemo(
        () => new Set(arr((schema as any)?.views).filter((v) => v?.id !== viewId).map((v) => str(v?.id))),
        [schema, viewId],
    );
    const uiRulesCount = useMemo(() => {
        const ids = new Set<string>([viewId]);
        const v = arr((schema as any)?.views).find((x) => x?.id === viewId);
        if (v?.type === 'entity') {
            for (const c of arr(v.views)) if (c?.id) ids.add(c.id);
        }
        return arr((schema as any)?.uiRules).filter((r) => ids.has(str(r?.view))).length;
    }, [schema, viewId]);

    /* ── ВСЕ ХУКИ ВЫШЕ ── */

    if (!raw) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState icon="▤" title={`Представление «${viewId}» не найдено`}
                    hint="Узел ещё не записан в документ схемы или был удалён. Отмена — Ctrl+Z." />
            </div>
        );
    }

    const meta = viewTypeMeta(type);
    const entity = type === 'list' ? str((raw.source as any)?.entity) : str(raw.entity);
    const entityName = entity ? entityInfo(schema, modelIndex, fqidOf(schema, entity)).name : '';
    const indexed = viewIndexAvailable(modelIndex);
    const published = !!findPublishedView(schema, modelIndex, viewId);
    const errors = validation?.errors ?? 0;
    const tabIssues = validation?.issues.filter((i) => i.tab === tab) ?? [];
    const showTreeJoins = type === 'tree' && str(raw.variant) !== 'splitted';

    const doExport = async (kind: 'yaml-copy' | 'yaml-file' | 'json-copy' | 'json-file') => {
        setExportOpen(false);
        const isJson = kind.startsWith('json');
        const text = isJson ? exportViewAsJson(doc, viewId) : exportViewAsYaml(doc, viewId);
        if (kind.endsWith('copy')) {
            const ok = await copyText(text);
            toast[ok ? 'success' : 'error'](ok ? `${isJson ? 'JSON' : 'YAML'} скопирован` : 'Не удалось скопировать');
        } else {
            downloadText(`${safeFileName(viewId)}.${isJson ? 'json' : 'yaml'}`, text, isJson ? 'application/json' : 'application/yaml');
        }
    };

    const countFor = (t: ViewTab): number | null => {
        if (t === 'widgets') return arr(raw.widgets).length;
        if (t === 'groups') return arr(raw.groups).length;
        if (t === 'cards') return arr(raw.views).length;
        if (t === 'columns') return arr((raw.table as any)?.columns).length;
        if (t === 'usages') return usages.length;
        return null;
    };

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar"
                        style={{ background: `linear-gradient(135deg, var(${meta.hue}), var(--ent-primary), var(--ent-violet))` }}>{meta.glyph}</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {str(raw.label) || viewId}
                            <span className="ent-pill" style={{ color: `var(${meta.hue})`, borderColor: `color-mix(in srgb, var(${meta.hue}) 45%, transparent)` }} title={meta.hint}>
                                {meta.glyph} {meta.label}
                            </span>
                            {entity && <span className="ent-pill ent-pill--accent">{entityName}</span>}
                            {indexed && (published
                                ? <span className="ent-pill ent-pill--warn" title="Есть в опубликованной модели">🔒 опубликовано</span>
                                : <span className="ent-pill ent-pill--draft">новое</span>)}
                            {errors > 0 && <span className="ent-pill ent-pill--danger">✕ {errors}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <button type="button" className="ent-header__fqid" title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(viewFqid(schema, viewId));
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}>{viewFqid(schema, viewId)} ⧉</button>
                            <span> · использований: {usages.length}</span>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button className="ent-btn ent-btn--sm" title="Создать копию со всей структурой"
                            onClick={() => {
                                let newId: string | null = null;
                                commit((d) => { newId = duplicateView(d, viewId); });
                                if (newId) { select(`view:${newId}`); toast.success(`Создана копия «${newId}»`); }
                            }}>⧉ Дублировать</button>
                        {(type === 'entity' || type === 'list') && (
                            <button
                                className="ent-btn ent-btn--sm"
                                title="UI-правила, действующие на это представление"
                                onClick={() => requestUiRulesForView(viewId)}
                            >⚡ Правила{uiRulesCount > 0 ? ` (${uiRulesCount})` : ''}</button>
                        )}
                        <div className="dt-pop-wrap" ref={exportRef}>
                            <button className="ent-btn ent-btn--sm" aria-haspopup="menu" aria-expanded={exportOpen}
                                onClick={() => setExportOpen((v) => !v)}>⇩ Экспорт ▾</button>
                            {exportOpen && (
                                <div className="dt-pop" role="menu">
                                    <button onClick={() => doExport('yaml-copy')}>Скопировать YAML</button>
                                    <button onClick={() => doExport('yaml-file')}>Скачать .yaml</button>
                                    <button onClick={() => doExport('json-copy')}>Скопировать JSON</button>
                                    <button onClick={() => doExport('json-file')}>Скачать .json</button>
                                </div>
                            )}
                        </div>
                        <button className="ent-btn ent-btn--danger ent-btn--sm"
                            onClick={() => window.dispatchEvent(new CustomEvent(VIEW_DELETE_EVENT, { detail: viewId }))}>× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку — больше места контенту'}
                        />
                    </div>
                </div>

                <div className="lnk-meta">
                    <Field label="ID представления"
                        help={<>View ID, до 63 символов. При переименовании обновятся ссылки в меню, действиях, вкладках,
                            деревьях, виджетах связей, UI-правилах и примесях{usages.length ? ` (${usages.length})` : ''}.</>}>
                        <InlineText mono value={viewId}
                            validate={(v) => {
                                const e = validateViewId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Представление с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === viewId) return;
                                let refs = 0;
                                commit((d) => { refs = renameView(d, schema, viewId, v); });
                                select(`view:${v}`);
                                toast.success(`ID изменён на «${v}»`, refs ? `Обновлено ссылок: ${refs}` : undefined);
                            }} />
                    </Field>
                    <Field label="Лейбл" help="Название в интерфейсе. Для карточек объекта поддерживает подстановки {attrId}.">
                        <InlineText value={str(raw.label)} placeholder="Отображаемое имя"
                            onCommit={(v) => commit((d) => { updateViewPath(d, viewId, ['label'], v || undefined); })} />
                    </Field>
                </div>

                <nav className="ent-tabs">
                    {tabs.map((t) => (
                        <button key={t} className={cx('ent-tab', tab === t && 'ent-tab--active')} onClick={() => setTab(t)}>
                            {TAB_LABELS[t]}
                            {countFor(t) !== null && <span className="ent-tab__count">{countFor(t)}</span>}
                            {!!validation?.byTab[t] && <span className="ent-tab__dot" title={`${validation.byTab[t]} проблем`} />}
                        </button>
                    ))}
                </nav>
            </header>

            {tab !== 'yaml' && tabIssues.length > 0 && (
                <div className="vw-issues">
                    <IssueList
                        issues={tabIssues.map((i) => ({ severity: i.severity, message: i.message }))}
                        onJump={(i) => { const k = tabIssues[i]?.selectKey; if (k) select(k); }}
                    />
                </div>
            )}

            {tab === 'yaml' ? (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView fill code={yaml} title={`Представление ${viewId}`}
                        filename={`${safeFileName(viewId)}.yaml`}
                        emptyHint="Представление ещё не записано в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')} />
                </div>
            ) : (
                <div className="ent-main__scroll ent-scroll" key={`${viewId}:${tab}`}>
                    {tab === 'main' && (
                        <>
                            <ViewMainTab viewId={viewId} raw={raw} />
                            {showTreeJoins && <TreeSourceJoins viewId={viewId} raw={raw} />}
                        </>
                    )}
                    {tab === 'structure' && (
                        <EntityStructureWorkspace viewId={viewId} onSelect={select} modelIndex={modelIndex} />
                    )}
                    {tab === 'preview' && (type === 'entity'
                        ? <FormPreview viewId={viewId} onSelect={select} modelIndex={modelIndex} />
                        : type === 'tree'
                            ? <TreePreview viewId={viewId} raw={raw} modelIndex={modelIndex} />
                            : type === 'tabs_list'
                                ? <TabsListPreview viewId={viewId} raw={raw} modelIndex={modelIndex} />
                                : (type === 'dashboard' || type === 'dashboard_tree')
                                    ? <DashboardPreview viewId={viewId} raw={raw} modelIndex={modelIndex} />
                                    : <ListPreview viewId={viewId} raw={raw} modelIndex={modelIndex} />)}
                    {tab === 'columns' && <ViewColumnsTab viewId={viewId} raw={raw} />}
                    {tab === 'table' && <ViewTableTab viewId={viewId} raw={raw} />}
                    {tab === 'widgets' && <EntityWidgetsTab viewId={viewId} raw={raw} />}
                    {tab === 'groups' && <EntityGroupsTab viewId={viewId} raw={raw} />}
                    {tab === 'cards' && <EntityCardsTab viewId={viewId} raw={raw} />}
                    {tab === 'usages' && <ViewUsagesTab viewId={viewId} />}
                </div>
            )}
        </>
    );
};
import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { LinkageSchema } from '../../types';
import { AttributeForm, type InspectorTab } from '../entities/AttributeForm';
import { DataTypePicker } from '../entities/DataTypePicker';
import { attrRequired, suggestId } from '../entities/entity-utils';
import {
    deleteAttribute, deleteAttributesBatch, duplicateAttribute, moveAttribute,
    renameAttribute, toggleRequired, updateAttributePath, validateDataId,
} from '../entities/entity-handlers';
import { cx, EmptyState, InlineText, IssueBadge, Kbd, SearchField, useRowDrag } from '../entities/ui';
import {
    addLinkageAttribute, setLinkageAttributeSearchable,
} from './linkages-handlers';
import { validateLinkageAttributes } from './linkage-model';
import { LinkageAttributeTools } from './LinkageAttributeTools';
import { matchesQuery, parseSearchQuery } from '../../ui/search';

type FlagFilter = 'all' | 'required' | 'searchable' | 'issues';

const FLAGS: Array<{ key: FlagFilter; label: string }> = [
    { key: 'all', label: 'Все' },
    { key: 'required', label: 'Обязательные' },
    { key: 'searchable', label: 'Для поиска' },
    { key: 'issues', label: 'С проблемами' },
];

const COLS = 9;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const LinkageAttributesTab: FC<{ linkage: LinkageSchema }> = ({ linkage }) => {
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const schema = useEditorStore((s) => s.schema);

    const [query, setQuery] = useState('');
    const [flag, setFlag] = useState<FlagFilter>('all');
    const [checked, setChecked] = useState<Set<string>>(new Set());
    const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
    const [flashId, setFlashId] = useState<string | null>(null);
    const [inspectorTab, setInspectorTab] = useState<InspectorTab>('main');
    const [inspectorW, setInspectorW] = useState(400);
    const [qaName, setQaName] = useState('');
    const [qaType, setQaType] = useState('String');
    const sq = useMemo(() => parseSearchQuery(query), [query]);

    const qaRef = useRef<HTMLInputElement>(null);
    const flashTimer = useRef<number | undefined>(undefined);
    const rowRefs = useRef(new Map<string, HTMLTableRowElement>());
    const splitDrag = useRef<{ x: number; w: number } | null>(null);

    useEffect(() => () => window.clearTimeout(flashTimer.current), []);
    useEffect(() => {
        setQuery(''); setFlag('all'); setChecked(new Set()); setQaName(''); setPendingDelete(null);
    }, [linkage.id]);

    const attrs = linkage.attributes ?? [];
    const selectedAttrId = selectionKey?.startsWith(`linkage:${linkage.id}/attribute:`)
        ? selectionKey.slice(`linkage:${linkage.id}/attribute:`.length)
        : null;
    const selected = selectedAttrId ? attrs.find((a) => a.id === selectedAttrId) ?? null : null;

    const validation = useMemo(
        () => validateLinkageAttributes(linkage, schema), [linkage, schema],
    );
    const existingIds = useMemo(() => new Set(attrs.map((a) => a.id)), [linkage]); // eslint-disable-line react-hooks/exhaustive-deps
    const issueTotal = useMemo(
        () => [...validation.values()].reduce((n, v) => n + v.errors.length, 0), [validation],
    );

    const visible = useMemo(() => {
        return attrs.map((attr, index) => ({ attr, index })).filter(({ attr }) => {
            const v = validation.get(attr.id);
            if (flag === 'required' && !attrRequired(attr)) return false;
            if (flag === 'searchable' && attr.searchable === false) return false;
            if (flag === 'issues' && !(v && (v.errors.length || v.warnings.length))) return false;
            return matchesQuery(sq, { id: attr.id, names: [attr.name, attr.dataType] });
        });
    }, [attrs, sq, flag, validation]);

    const drag = useRowDrag(
        (from, to) => commit((d) => moveAttribute(d, 'linkage', linkage.id, from, to)),
        !sq.active && flag === 'all',
    );

    const keyOf = (id: string) => `linkage:${linkage.id}/attribute:${id}`;
    const selectAttr = (id: string) => select(keyOf(id));

    useEffect(() => {
        if (!selectedAttrId) return;
        rowRefs.current.get(selectedAttrId)?.scrollIntoView({ block: 'nearest' });
    }, [selectedAttrId]);

    const navKeys = visible.map(({ attr }) => attr.id);
    const navigate = (dir: -1 | 1) => {
        if (!selectedAttrId || !navKeys.length) return;
        const i = navKeys.indexOf(selectedAttrId);
        const next = navKeys[clamp((i < 0 ? 0 : i) + dir, 0, navKeys.length - 1)];
        if (next) selectAttr(next);
    };

    const flash = (id: string | null) => {
        if (!id) return;
        window.clearTimeout(flashTimer.current);
        setFlashId(id);
        flashTimer.current = window.setTimeout(() => setFlashId(null), 900);
    };

    const qaSuggestedId = qaName.trim() ? suggestId(qaName, 'camel', existingIds) : '';
    const quickAdd = () => {
        const name = qaName.trim();
        if (!name || !qaSuggestedId) return;
        const id = qaSuggestedId;
        commit((d) => addLinkageAttribute(d, linkage.id, { id, dataType: qaType, name }));
        setQaName('');
        selectAttr(id);
        flash(id);
        qaRef.current?.focus();
    };

    const toggleSet = (set: Set<string>, id: string): Set<string> => {
        const n = new Set(set);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
    };
    const allChecked = visible.length > 0 && visible.every(({ attr }) => checked.has(attr.id));

    const bulkRequired = (on: boolean) => commit((d) => {
        attrs.forEach((a) => {
            if (checked.has(a.id) && attrRequired(a) !== on) toggleRequired(d, 'linkage', linkage.id, a.id);
        });
    });
    const bulkSearchable = (on: boolean) => commit((d) => {
        attrs.forEach((a) => {
            if (checked.has(a.id)) setLinkageAttributeSearchable(d, linkage.id, a.id, on);
        });
    });
    const bulkDuplicate = () => {
        const ids = [...checked];
        let last: string | null = null;
        commit((d) => { ids.forEach((id) => { last = duplicateAttribute(d, 'linkage', linkage.id, id); }); });
        setChecked(new Set());
        if (last) { selectAttr(last); flash(last); }
        toast.success(`Создано копий: ${ids.length}`);
    };

    const confirmDelete = () => {
        const ids = pendingDelete;
        if (!ids) return;
        const remaining = attrs.filter((a) => !ids.includes(a.id));
        commit((d) => {
            deleteAttributesBatch(d, 'linkage', linkage.id, ids);
            const searching = (d.get(['linkages', d.get(['linkages']) ? 0 : 0]) as any);
            void searching;
        });
        setChecked((prev) => { const n = new Set(prev); ids.forEach((id) => n.delete(id)); return n; });
        if (selectedAttrId && ids.includes(selectedAttrId)) {
            const next = remaining[0]?.id;
            select(next ? keyOf(next) : `linkage:${linkage.id}`);
        }
        setPendingDelete(null);
        toast.success(ids.length > 1 ? `Удалено атрибутов: ${ids.length}` : `Атрибут «${ids[0]}» удалён`, 'Отмена — Ctrl+Z.');
    };

    const onListKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
        if (e.key === 'Escape') {
            if (!inField) { select(`linkage:${linkage.id}`); e.preventDefault(); }
            return;
        }
        if (inField) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!selectedAttrId) { if (navKeys[0]) selectAttr(navKeys[0]); return; }
            navigate(e.key === 'ArrowDown' ? 1 : -1);
        }
        if ((e.key === 'd' || e.key === 'D') && (e.metaKey || e.ctrlKey) && selected) {
            e.preventDefault();
            let nid: string | null = null;
            commit((d) => { nid = duplicateAttribute(d, 'linkage', linkage.id, selected.id); });
            if (nid) { selectAttr(nid); flash(nid); }
        }
        if (e.key === 'Delete' && selected) { e.preventDefault(); setPendingDelete([selected.id]); }
    };

    const selectedIndex = selected ? attrs.findIndex((a) => a.id === selected.id) : -1;

    return (
        <div
            className={cx('ent-attr', selectedAttrId && 'ent-attr--selected')}
            style={{ ['--inspector-w' as never]: `${inspectorW}px` }}
        >
            <div className="ent-attr__list" onKeyDown={onListKeyDown}>
                {checked.size > 0 ? (
                    <div className="ent-bulkbar">
                        <span className="ent-bulkbar__count">{checked.size} выбрано</span>
                        <button className="ent-btn ent-btn--sm" onClick={() => bulkRequired(true)}>REQ вкл</button>
                        <button className="ent-btn ent-btn--sm" onClick={() => bulkRequired(false)}>REQ выкл</button>
                        <button className="ent-btn ent-btn--sm" onClick={() => bulkSearchable(true)}>⌕ вкл</button>
                        <button className="ent-btn ent-btn--sm" onClick={() => bulkSearchable(false)}>⌕ выкл</button>
                        <button className="ent-btn ent-btn--sm" onClick={bulkDuplicate}>⧉ Дублировать</button>
                        <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => setPendingDelete([...checked])}>× Удалить</button>
                        <div className="ent-toolbar__spacer" />
                        <button className="ent-btn ent-btn--ghost ent-btn--sm" onClick={() => setChecked(new Set())}>Снять</button>
                    </div>
                ) : (
                    <div className="ent-toolbar ent-attr__toolbar">
                        <SearchField
                            className="ent-attr__search"
                            value={query}
                            onChange={setQuery}
                            placeholder="Поиск: название, ID, тип…"
                            idOnlyPlaceholder="Поиск только по ID атрибута…"
                            ariaLabel="Поиск атрибутов связи"
                            allowIdOnly
                        />
                        <div className="ent-chips">
                            {FLAGS.map((f) => (
                                <button
                                    key={f.key}
                                    type="button"
                                    className={cx('ent-chip', 'ent-chip--click', flag === f.key && 'ent-chip--accent')}
                                    onClick={() => setFlag(f.key)}
                                >
                                    {f.label}
                                    {f.key === 'issues' && issueTotal > 0 && <span className="ent-chip__n">{issueTotal}</span>}
                                </button>
                            ))}
                        </div>
                        <div className="ent-toolbar__spacer" />
                        <LinkageAttributeTools
                            linkage={linkage}
                            onApplied={(id) => { selectAttr(id); flash(id); }}
                        />
                        <button
                            className="ent-btn ent-btn--primary ent-btn--sm"
                            onClick={() => { qaRef.current?.focus(); qaRef.current?.scrollIntoView({ block: 'nearest' }); }}
                        >+ Атрибут</button>
                    </div>
                )}

                <div className="ent-attr__table-wrap ent-scroll">
                    <table className="ent-table ent-table--attrs">
                        <colgroup>
                            <col className="ent-col-check" />
                            <col className="ent-col-drag" />
                            <col className="ent-col-name" />
                            <col className="ent-col-id" />
                            <col className="ent-col-type" />
                            <col className="ent-col-flags" />
                            <col className="ent-col-cons" />
                            <col className="ent-col-status ent-col-status--wide" />
                            <col className="ent-col-actions" />
                        </colgroup>
                        <thead>
                            <tr>
                                <th className="ent-cell-check">
                                    <input
                                        type="checkbox"
                                        className="ent-check"
                                        checked={allChecked}
                                        onChange={() => setChecked(allChecked ? new Set() : new Set(visible.map((v) => v.attr.id)))}
                                        title="Выбрать все видимые"
                                    />
                                </th>
                                <th />
                                <th>Название</th>
                                <th>ID</th>
                                <th>Тип</th>
                                <th>Флаги</th>
                                <th title="Ограничения">Огр.</th>
                                <th>Статус</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {attrs.length === 0 && (
                                <tr>
                                    <td colSpan={COLS}>
                                        <EmptyState
                                            icon="▦"
                                            title="У связи нет атрибутов"
                                            hint="Атрибуты связи описывают свойства самого отношения: вес, период действия, источник данных. Они доступны в виджетах связей, фильтрации и поиске."
                                        />
                                    </td>
                                </tr>
                            )}
                            {attrs.length > 0 && visible.length === 0 && (
                                <tr><td colSpan={COLS}><EmptyState icon="⌕" title="Ничего не найдено" hint="Измените поиск или фильтры." /></td></tr>
                            )}

                            {visible.map(({ attr, index }) => {
                                const v = validation.get(attr.id);
                                const isReq = attrRequired(attr);
                                const searchable = attr.searchable !== false;
                                const consCount = attr.constraints?.length ?? 0;
                                const issueTitle = v ? [...v.errors, ...v.warnings].map((i) => i.message).join('\n') : '';
                                return (
                                    <tr
                                        key={`${attr.id}-${index}`}
                                        ref={(el) => { if (el) rowRefs.current.set(attr.id, el); else rowRefs.current.delete(attr.id); }}
                                        onPointerDownCapture={() => selectAttr(attr.id)}
                                        className={cx(
                                            'ent-row',
                                            attr.id === selectedAttrId && 'ent-row--selected',
                                            checked.has(attr.id) && 'ent-row--checked',
                                            flashId === attr.id && 'ent-row--flash',
                                            drag.rowClass(index),
                                        )}
                                        {...drag.row(index)}
                                    >
                                        <td className="ent-cell-check">
                                            <input
                                                type="checkbox"
                                                className="ent-check"
                                                checked={checked.has(attr.id)}
                                                onChange={() => setChecked((prev) => toggleSet(prev, attr.id))}
                                            />
                                        </td>
                                        <td><span {...drag.handle(index)}>⋮⋮</span></td>
                                        <td>
                                            <InlineText
                                                value={attr.name ?? ''}
                                                placeholder="—"
                                                onCommit={(val) => commit((d) => updateAttributePath(d, 'linkage', linkage.id, attr.id, ['name'], val))}
                                            />
                                        </td>
                                        <td>
                                            <InlineText
                                                mono
                                                value={attr.id}
                                                validate={(val) => {
                                                    const err = validateDataId(val);
                                                    if (err) return err;
                                                    if (val !== attr.id && existingIds.has(val)) return 'ID уже используется';
                                                    return null;
                                                }}
                                                onCommit={(val) => {
                                                    commit((d) => renameAttribute(d, 'linkage', linkage.id, attr.id, val));
                                                    selectAttr(val);
                                                    setChecked((prev) => prev.has(attr.id) ? toggleSet(toggleSet(prev, attr.id), val) : prev);
                                                }}
                                            />
                                        </td>
                                        <td>
                                            <DataTypePicker
                                                compact
                                                mode="linkage"
                                                value={attr.dataType}
                                                onChange={(val) => commit((d) => updateAttributePath(d, 'linkage', linkage.id, attr.id, ['dataType'], val))}
                                            />
                                        </td>
                                        <td>
                                            <div className="ent-flagcell">
                                                <button
                                                    className={cx('ent-flagchip', isReq && 'ent-flagchip--on-req')}
                                                    title={isReq ? 'Обязательное — снять' : 'Сделать обязательным'}
                                                    onClick={() => commit((d) => toggleRequired(d, 'linkage', linkage.id, attr.id))}
                                                >REQ</button>
                                                <button
                                                    className={cx('ent-flagchip', searchable && 'ent-flagchip--on-search')}
                                                    title={searchable ? 'Доступен для поиска — выключить' : 'Недоступен для поиска — включить'}
                                                    onClick={() => commit((d) => setLinkageAttributeSearchable(d, linkage.id, attr.id, !searchable))}
                                                >⌕</button>
                                            </div>
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className={cx('ent-consbtn', consCount > 0 && 'ent-consbtn--on')}
                                                title="Ограничения — открыть свойства"
                                                onClick={() => { selectAttr(attr.id); setInspectorTab('constraints'); }}
                                            >{consCount > 0 ? consCount : '⚙'}</button>
                                        </td>
                                        <td className="ent-cell-status">
                                            <span className="ent-statuscell" title={issueTitle || undefined}>
                                                <IssueBadge errors={v?.errors.length ?? 0} warnings={v?.warnings.length ?? 0} />
                                            </span>
                                        </td>
                                        <td>
                                            <div className="ent-row-actions">
                                                <button
                                                    className="ent-iconbtn"
                                                    title="Дублировать (Ctrl+D)"
                                                    onClick={() => {
                                                        let nid: string | null = null;
                                                        commit((d) => { nid = duplicateAttribute(d, 'linkage', linkage.id, attr.id); });
                                                        if (nid) { selectAttr(nid); flash(nid); }
                                                    }}
                                                >⧉</button>
                                                <button
                                                    className="ent-iconbtn ent-iconbtn--danger"
                                                    title="Удалить (Delete)"
                                                    onClick={() => setPendingDelete([attr.id])}
                                                >×</button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}

                            <tr className="ent-quickadd">
                                <td className="ent-cell-check" />
                                <td style={{ color: 'var(--ent-faint)' }}>+</td>
                                <td>
                                    <input
                                        ref={qaRef}
                                        className="ent-inline"
                                        placeholder="Название нового атрибута… (Enter — добавить)"
                                        value={qaName}
                                        onChange={(e) => setQaName(e.target.value)}
                                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') quickAdd(); }}
                                    />
                                </td>
                                <td><span className="ent-quickadd__ghost">{qaSuggestedId || 'auto-id'}</span></td>
                                <td><DataTypePicker compact mode="linkage" value={qaType} onChange={setQaType} /></td>
                                <td colSpan={4}>
                                    <button className="ent-quickadd__plus" disabled={!qaName.trim()} onClick={quickAdd} title="Добавить атрибут">+</button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div className="ent-attr__foot">
                    <span>{visible.length} из {attrs.length} атрибутов</span>
                    {issueTotal > 0 && <span className="ent-attr__foot-err">✕ {issueTotal} ошибок</span>}
                    <div className="ent-toolbar__spacer" />
                    <span><Kbd>↑</Kbd><Kbd>↓</Kbd> выбор</span>
                    <span><Kbd>Ctrl</Kbd>+<Kbd>D</Kbd> копия</span>
                    <span><Kbd>Del</Kbd> удалить</span>
                    <span><Kbd>Esc</Kbd> снять</span>
                </div>
            </div>

            <div
                className={cx('ent-split', splitDrag.current && 'ent-split--active')}
                role="separator"
                aria-orientation="vertical"
                title="Потяните, чтобы изменить ширину панели свойств"
                onPointerDown={(e) => {
                    splitDrag.current = { x: e.clientX, w: inspectorW };
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                    const d = splitDrag.current;
                    if (!d) return;
                    setInspectorW(clamp(d.w + (d.x - e.clientX), 320, 680));
                }}
                onPointerUp={(e) => {
                    splitDrag.current = null;
                    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ }
                }}
            />

            <div className="ent-attr__backdrop" onClick={() => select(`linkage:${linkage.id}`)} />

            <aside className="ent-inspector">
                {selected ? (
                    <AttributeForm
                        ownerType="linkage"
                        ownerId={linkage.id}
                        attribute={selected}
                        mode="edit"
                        hideReadonly
                        tab={inspectorTab}
                        onTabChange={setInspectorTab}
                        index={selectedIndex}
                        total={attrs.length}
                        onNavigate={navigate}
                        onClose={() => select(`linkage:${linkage.id}`)}
                        onRenamed={(oldId, newId) => {
                            selectAttr(newId);
                            setChecked((prev) => prev.has(oldId) ? toggleSet(toggleSet(prev, oldId), newId) : prev);
                        }}
                    />
                ) : (
                    <div className="ent-inspector__empty ent-scroll">
                        <div className="ent-inspector__empty-icon">⚙</div>
                        <h3 className="ent-inspector__empty-title">Свойства атрибута связи</h3>
                        <p className="ent-inspector__empty-hint">
                            Кликните строку слева — панель останется на месте. Доступны типы, ограничения,
                            идентификаторы и ссылки; флаг «только чтение» для атрибутов связи не применяется.
                        </p>
                        <div className="ent-inspector__empty-actions">
                            <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => qaRef.current?.focus()}>
                                + Новый атрибут
                            </button>
                        </div>
                        {issueTotal > 0 && (
                            <button
                                className="ent-btn ent-btn--danger ent-btn--sm ent-inspector__empty-issues"
                                onClick={() => setFlag('issues')}
                            >✕ Показать {issueTotal} ошибок</button>
                        )}
                    </div>
                )}
            </aside>

            <ConfirmDialog
                open={!!pendingDelete}
                title={pendingDelete && pendingDelete.length > 1
                    ? `Удалить ${pendingDelete.length} атрибутов?`
                    : `Удалить атрибут «${pendingDelete?.[0]}»?`}
                description={
                    <div className="ent">
                        <p>
                            Данные этого поля во всех экземплярах связи будут потеряны.
                            Ссылки в виджетах связей, столбцах, фильтрах, сортировке и поиске станут битыми.
                        </p>
                        {pendingDelete && pendingDelete.length > 1 && (
                            <p className="ent-hint">
                                {pendingDelete.slice(0, 8).join(', ')}
                                {pendingDelete.length > 8 ? ` …и ещё ${pendingDelete.length - 8}` : ''}
                            </p>
                        )}
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={confirmDelete}
            />
        </div>
    );
};
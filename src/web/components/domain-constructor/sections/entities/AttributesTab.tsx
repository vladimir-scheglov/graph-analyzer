import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { EntitySchema } from '../../types';
import {
    addAttribute, changeAttributeType, deleteAttributesBatch, duplicateAttribute,
    moveAttribute, renameAttribute, toggleRequired, updateAttributePath, validateDataId,
} from './entity-handlers';
import { attrRequired, suggestId } from './entity-utils';
import { useInheritedAttributes } from './use-inherited-attributes';
import { AttributeForm, type InspectorTab } from './AttributeForm';
import { ImportAttributesModal } from './ImportAttributesModal';
import { DataTypePicker } from './DataTypePicker';
import { validateEntityAttributes } from './attribute-validation';
import { findAttributeUsages, useUsageCounts } from './use-attribute-usages';
import {
    cx, EmptyState, InlineText, IssueBadge, Kbd, SearchField, TypeBadge, useRowDrag,
} from './ui';
import { AttributeTemplatesModal } from './AttributeTemplatesModal';
import { ParentAttributesDialog } from './ParentAttributesDialog';
import { useAttributeOverrides, useParentChain } from './use-inherited-attributes';
import { matchesQuery, parseSearchQuery } from '../../ui/search';

type FlagFilter = 'all' | 'required' | 'readonly' | 'issues' | 'unused';

const FLAGS: Array<{ key: FlagFilter; label: string }> = [
    { key: 'all', label: 'Все' },
    { key: 'required', label: 'Обязательные' },
    { key: 'readonly', label: 'Только чтение' },
    { key: 'issues', label: 'С проблемами' },
    { key: 'unused', label: 'Не используются' },
];

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const COLS = 9;

export const AttributesTab: FC<{ entity: EntitySchema }> = ({ entity }) => {
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const inherited = useInheritedAttributes(entity, modelIndex);

    const [query, setQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [flagFilter, setFlagFilter] = useState<FlagFilter>('all');
    const [checked, setChecked] = useState<Set<string>>(new Set());
    const [importOpen, setImportOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
    const [flashId, setFlashId] = useState<string | null>(null);
    const [inspectorTab, setInspectorTab] = useState<InspectorTab>('main');
    const [inspectorW, setInspectorW] = useState(400);
    const [qaName, setQaName] = useState('');
    const [qaType, setQaType] = useState('String');

    const qaRef = useRef<HTMLInputElement>(null);
    const flashTimer = useRef<number | undefined>(undefined);
    const rowRefs = useRef(new Map<string, HTMLTableRowElement>());
    const splitDrag = useRef<{ x: number; w: number } | null>(null);
    const sq = useMemo(() => parseSearchQuery(query), [query]);

    useEffect(() => () => window.clearTimeout(flashTimer.current), []);
    useEffect(() => {
        setQuery(''); setTypeFilter(''); setFlagFilter('all');
        setChecked(new Set()); setQaName(''); setPendingDelete(null);
    }, [entity.id]);

    const selectedAttrId = selectionKey?.startsWith(`entity:${entity.id}/attribute:`)
        ? selectionKey.slice(`entity:${entity.id}/attribute:`.length)
        : null;
    const ownAttr = selectedAttrId ? entity.attributes.find((a) => a.id === selectedAttrId) ?? null : null;
    const inheritedAttr = selectedAttrId ? inherited.find((x) => x.attr.id === selectedAttrId) ?? null : null;

    const validation = useMemo(
        () => validateEntityAttributes(entity.attributes, schema),
        [entity.attributes, schema],
    );
    const usageCounts = useUsageCounts(schema, entity.id);
    const existingIds = useMemo(() => new Set(entity.attributes.map((a) => a.id)), [entity.attributes]);
    const usedTypes = useMemo(
        () => [...new Set(entity.attributes.map((a) => a.dataType))].sort(),
        [entity.attributes],
    );

    const visibleOwn = useMemo(() => {
        return entity.attributes
            .map((attr, index) => ({ attr, index }))
            .filter(({ attr }) => {
                const v = validation.get(attr.id);
                if (typeFilter && attr.dataType !== typeFilter) return false;
                if (flagFilter === 'required' && !attrRequired(attr)) return false;
                if (flagFilter === 'readonly' && !attr.readonly) return false;
                if (flagFilter === 'issues' && !(v && (v.errors.length || v.warnings.length))) return false;
                if (flagFilter === 'unused' && (usageCounts.get(attr.id) ?? 0) > 0) return false;
                if (!matchesQuery(sq, { id: attr.id, names: [attr.name, attr.dataType] })) return false;
                return true;
            });
    }, [entity.attributes, sq, typeFilter, flagFilter, validation, usageCounts]);

    const visibleInherited = useMemo(() => {
        const q = query.trim().toLowerCase();
        return inherited.filter(({ attr }) => {
            if (typeFilter && attr.dataType !== typeFilter) return false;
            if (flagFilter !== 'all') return false;
            if (!q) return true;
            return attr.id.toLowerCase().includes(q) || (attr.name ?? '').toLowerCase().includes(q);
        });
    }, [inherited, query, typeFilter, flagFilter]);

    const issueTotal = useMemo(() => {
        let n = 0;
        for (const v of validation.values()) n += v.errors.length;
        return n;
    }, [validation]);

    const filtered = !!sq.active || !!typeFilter || flagFilter !== 'all';
    const drag = useRowDrag(
        (from, to) => commit((d) => moveAttribute(d, 'entity', entity.id, from, to)),
        !filtered,
    );

    const keyOf = (id: string) => `entity:${entity.id}/attribute:${id}`;
    const selectAttr = (id: string) => select(keyOf(id));

    useEffect(() => {
        if (!selectedAttrId) return;
        rowRefs.current.get(selectedAttrId)?.scrollIntoView({ block: 'nearest' });
    }, [selectedAttrId]);

    const navKeys = [
        ...visibleOwn.map(({ attr }) => attr.id),
        ...visibleInherited.map(({ attr }) => attr.id),
    ];
    const navigate = (dir: -1 | 1) => {
        if (!selectedAttrId || navKeys.length === 0) return;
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

    const onListKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
        if (e.key === 'Escape') {
            if (!inField) { select(`entity:${entity.id}`); e.preventDefault(); }
            return;
        }
        if (inField) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!selectedAttrId) { if (navKeys[0]) selectAttr(navKeys[0]); return; }
            navigate(e.key === 'ArrowDown' ? 1 : -1);
        }
        if ((e.key === 'd' || e.key === 'D') && (e.metaKey || e.ctrlKey) && ownAttr) {
            e.preventDefault();
            let nid: string | null = null;
            commit((d) => { nid = duplicateAttribute(d, 'entity', entity.id, ownAttr.id); });
            if (nid) { selectAttr(nid); flash(nid); }
        }
        if (e.key === 'Delete' && ownAttr) {
            e.preventDefault();
            setPendingDelete([ownAttr.id]);
        }
    };

    const changeType = (attrId: string, current: string, next: string) => {
        if (next === current) return;
        const attr = entity.attributes.find((a) => a.id === attrId);
        const hadConfig = !!(attr?.entity || attr?.item || attr?.template || attr?.sequence
            || attr?.calculation || attr?.comments || attr?.constraints?.length);
        commit((d) => changeAttributeType(d, 'entity', entity.id, attrId, next));
        if (hadConfig) {
            toast.info(`Тип «${attrId}» → ${next}`, 'Несовместимые настройки очищены. Отмена — Ctrl+Z.');
        }
    };

    const qaSuggestedId = qaName.trim() ? suggestId(qaName, 'camel', existingIds) : '';
    const quickAdd = () => {
        const name = qaName.trim();
        if (!name || !qaSuggestedId) return;
        const id = qaSuggestedId;
        commit((d) => addAttribute(d, 'entity', entity.id, { id, dataType: qaType, name }));
        setQaName('');
        selectAttr(id);
        flash(id);
        qaRef.current?.focus();
    };

    const toggleCheck = (id: string) => setChecked((prev) => {
        const n = new Set(prev);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
    });
    const allVisibleChecked = visibleOwn.length > 0 && visibleOwn.every(({ attr }) => checked.has(attr.id));
    const toggleAllVisible = () => setChecked(allVisibleChecked
        ? new Set()
        : new Set(visibleOwn.map(({ attr }) => attr.id)));

    const bulkRequired = (on: boolean) => commit((d) => {
        entity.attributes.forEach((a) => {
            if (checked.has(a.id) && attrRequired(a) !== on) toggleRequired(d, 'entity', entity.id, a.id);
        });
    });
    const bulkReadonly = (on: boolean) => commit((d) => {
        entity.attributes.forEach((a) => {
            if (checked.has(a.id)) updateAttributePath(d, 'entity', entity.id, a.id, ['readonly'], on ? true : undefined);
        });
    });
    const bulkDuplicate = () => {
        const ids = [...checked];
        let last: string | null = null;
        commit((d) => { ids.forEach((id) => { last = duplicateAttribute(d, 'entity', entity.id, id); }); });
        setChecked(new Set());
        if (last) { selectAttr(last); flash(last); }
        toast.success(`Создано копий: ${ids.length}`);
    };

    const confirmDelete = () => {
        const ids = pendingDelete;
        if (!ids) return;
        const remaining = entity.attributes.filter((a) => !ids.includes(a.id));
        commit((d) => deleteAttributesBatch(d, 'entity', entity.id, ids));
        setChecked((prev) => { const n = new Set(prev); ids.forEach((id) => n.delete(id)); return n; });
        if (selectedAttrId && ids.includes(selectedAttrId)) {
            const next = remaining[0]?.id;
            select(next ? keyOf(next) : `entity:${entity.id}`);
        }
        setPendingDelete(null);
        toast.success(ids.length > 1 ? `Удалено атрибутов: ${ids.length}` : `Атрибут «${ids[0]}» удалён`, 'Отмена — Ctrl+Z.');
    };

    const deleteUsageTotal = (pendingDelete ?? [])
        .reduce((sum, id) => sum + findAttributeUsages(schema, entity.id, id).length, 0);

    const toggleSet = (set: Set<string>, id: string): Set<string> => {
        const n = new Set(set);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
    };

    const [templatesOpen, setTemplatesOpen] = useState(false);
    const [parentOpen, setParentOpen] = useState(false);
    const overrides = useAttributeOverrides(entity, modelIndex);
    const parentChain = useParentChain(entity, modelIndex);
    const driftCount = useMemo(
        () => [...overrides.values()].filter((o) => o.fields.length > 0).length,
        [overrides],
    );

    const ownIndex = ownAttr ? entity.attributes.findIndex((a) => a.id === ownAttr.id) : -1;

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
                        <button className="ent-btn ent-btn--sm" onClick={() => bulkReadonly(true)}>RO вкл</button>
                        <button className="ent-btn ent-btn--sm" onClick={() => bulkReadonly(false)}>RO выкл</button>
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
                            ariaLabel="Поиск атрибутов"
                            allowIdOnly
                        />
                        <select
                            className="ent-select ent-select--inline"
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            title="Фильтр по типу данных"
                        >
                            <option value="">Все типы</option>
                            {usedTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                        <div className="ent-chips">
                            {FLAGS.map((f) => (
                                <button
                                    key={f.key}
                                    type="button"
                                    className={cx('ent-chip', 'ent-chip--click', flagFilter === f.key && 'ent-chip--accent')}
                                    onClick={() => setFlagFilter(f.key)}
                                >
                                    {f.label}
                                    {f.key === 'issues' && issueTotal > 0 && <span className="ent-chip__n">{issueTotal}</span>}
                                </button>
                            ))}
                        </div>
                        <div className="ent-toolbar__spacer" />
                        {parentChain.length > 0 && (
                            <button
                                className={cx('ent-btn', 'ent-btn--sm', driftCount > 0 && 'ent-btn--warn')}
                                onClick={() => setParentOpen(true)}
                                title="Посмотреть набор атрибутов родителя и расхождения"
                            >
                                ⇱ Родитель
                                {driftCount > 0 && <span className="ent-btn__badge">⇄ {driftCount}</span>}
                            </button>
                        )}
                        <button
                            className="ent-btn ent-btn--sm"
                            onClick={() => setTemplatesOpen(true)}
                            title="Готовые наборы полей: адрес, контакты, вложения, сеть и другие"
                        >✦ Шаблоны</button>
                        <button
                            className="ent-btn ent-btn--primary ent-btn--sm"
                            onClick={() => { qaRef.current?.focus(); qaRef.current?.scrollIntoView({ block: 'nearest' }); }}
                        >+ Атрибут</button>
                        <button
                            className="ent-btn ent-btn--sm ent-btn--icon"
                            onClick={() => setImportOpen(true)}
                            title="Вставить таблицу из ТЗ, Excel или JSON"
                            aria-label="Вставить атрибуты из буфера"
                        >⇪</button>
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
                                        checked={allVisibleChecked}
                                        onChange={toggleAllVisible}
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
                            {entity.attributes.length === 0 && inherited.length === 0 && (
                                <tr>
                                    <td colSpan={COLS}>
                                        <EmptyState
                                            icon="▦"
                                            title="Атрибутов пока нет"
                                            hint="Добавьте первое поле строкой быстрого добавления ниже или вставьте целый список из ТЗ — конструктор сам придумает ID и подберёт типы."
                                            action={
                                                <button className="ent-btn ent-btn--primary" onClick={() => setImportOpen(true)}>
                                                    ⇪ Вставить список полей
                                                </button>
                                            }
                                        />
                                    </td>
                                </tr>
                            )}

                            {entity.attributes.length > 0 && visibleOwn.length === 0 && (
                                <tr>
                                    <td colSpan={COLS}>
                                        <EmptyState icon="⌕" title="Ничего не найдено" hint="Измените поиск или фильтры." />
                                    </td>
                                </tr>
                            )}

                            {visibleOwn.map(({ attr, index }) => {
                                const v = validation.get(attr.id);
                                const isReq = attrRequired(attr);
                                const isSelected = attr.id === selectedAttrId;
                                const noReadonly = attr.dataType === 'Counter' || attr.dataType === 'Identifier';
                                const consCount = attr.constraints?.length ?? 0;
                                const unused = (usageCounts.get(attr.id) ?? 0) === 0;
                                const issueTitle = v
                                    ? [...v.errors, ...v.warnings].map((i) => i.message).join('\n')
                                    : '';
                                return (
                                    <tr
                                        key={`${attr.id}-${index}`}
                                        ref={(el) => { if (el) rowRefs.current.set(attr.id, el); else rowRefs.current.delete(attr.id); }}
                                        onPointerDownCapture={() => selectAttr(attr.id)}
                                        className={cx(
                                            'ent-row',
                                            isSelected && 'ent-row--selected',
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
                                                onChange={() => toggleCheck(attr.id)}
                                            />
                                        </td>
                                        <td><span {...drag.handle(index)}>⋮⋮</span></td>
                                        <td>
                                            <InlineText
                                                value={attr.name ?? ''}
                                                placeholder="—"
                                                onCommit={(val) => commit((d) => updateAttributePath(d, 'entity', entity.id, attr.id, ['name'], val))}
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
                                                    commit((d) => renameAttribute(d, 'entity', entity.id, attr.id, val));
                                                    selectAttr(val);
                                                    setChecked((prev) => prev.has(attr.id) ? toggleSet(toggleSet(prev, attr.id), val) : prev);
                                                }}
                                            />
                                        </td>
                                        <td>
                                            <DataTypePicker
                                                compact
                                                value={attr.dataType}
                                                onChange={(val) => changeType(attr.id, attr.dataType, val)}
                                            />
                                        </td>
                                        <td>
                                            <div className="ent-flagcell">
                                                <button
                                                    className={cx('ent-flagchip', isReq && 'ent-flagchip--on-req')}
                                                    title={isReq ? 'Обязательное — снять' : 'Сделать обязательным'}
                                                    onClick={() => commit((d) => toggleRequired(d, 'entity', entity.id, attr.id))}
                                                >REQ</button>
                                                <button
                                                    className={cx('ent-flagchip', attr.readonly && 'ent-flagchip--on-ro')}
                                                    disabled={noReadonly}
                                                    title={noReadonly ? 'Неприменимо для этого типа' : attr.readonly ? 'Только чтение — снять' : 'Только для чтения'}
                                                    onClick={() => commit((d) => updateAttributePath(d, 'entity', entity.id, attr.id, ['readonly'], attr.readonly ? undefined : true))}
                                                >RO</button>
                                            </div>
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className={cx('ent-consbtn', consCount > 0 && 'ent-consbtn--on')}
                                                title="Ограничения — открыть свойства"
                                                onClick={() => { selectAttr(attr.id); setInspectorTab('constraints'); }}
                                            >
                                                {consCount > 0 ? consCount : '⚙'}
                                            </button>
                                        </td>
                                        <td className="ent-cell-status">
                                            <span className="ent-statuscell" title={issueTitle || undefined}>
                                                <IssueBadge errors={v?.errors.length ?? 0} warnings={v?.warnings.length ?? 0} />
                                                {(() => {
                                                    const ov = overrides.get(attr.id);
                                                    if (!ov) return null;
                                                    return ov.fields.length === 0 ? (
                                                        <span className="ent-pill ent-pill--override" title={`Переопределён, совпадает с ${ov.fromName}`}>↩</span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="ent-pill ent-pill--diff ent-pill--btn"
                                                            title={`${ov.fields.length} расхождений с ${ov.fromName}:\n${ov.fields.map((f) => `${f.label}: ${f.ownText} → ${f.parentText}`).join('\n')}`}
                                                            onClick={() => { selectAttr(attr.id); setInspectorTab('inherit'); }}
                                                        >⇄{ov.fields.length}</button>
                                                    );
                                                })()}
                                                {unused && !overrides.has(attr.id) && (
                                                    <span className="ent-unused" title="Атрибут не используется в интерфейсе, правилах и действиях">
                                                        не исп.
                                                    </span>
                                                )}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="ent-row-actions">
                                                <button
                                                    className="ent-iconbtn"
                                                    title="Дублировать (Ctrl+D)"
                                                    onClick={() => {
                                                        let nid: string | null = null;
                                                        commit((d) => { nid = duplicateAttribute(d, 'entity', entity.id, attr.id); });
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
                                <td><DataTypePicker compact value={qaType} onChange={setQaType} /></td>
                                <td colSpan={4}>
                                    <button className="ent-quickadd__plus" disabled={!qaName.trim()} onClick={quickAdd} title="Добавить атрибут">+</button>
                                </td>
                            </tr>

                            {visibleInherited.length > 0 && (
                                <>
                                    <tr className="ent-grouprow ent-row-sep">
                                        <td colSpan={COLS}>
                                            <span className="ent-grouprow__inner ent-row-sep__glyph">
                                                Унаследовано ({visibleInherited.length}) — только чтение
                                                {overrides.size > 0 && <span className="ent-pill ent-pill--override">↩ {overrides.size} переопределено</span>}
                                                <span style={{ flex: 1 }} />
                                                <button className="ent-btn ent-btn--sm" onClick={() => setParentOpen(true)}>
                                                    Смотреть набор родителя →
                                                </button>
                                            </span>
                                        </td>
                                    </tr>
                                    {visibleInherited.map(({ attr, from }) => (
                                        <tr
                                            key={`inh-${attr.id}`}
                                            ref={(el) => { if (el) rowRefs.current.set(attr.id, el); else rowRefs.current.delete(attr.id); }}
                                            onPointerDownCapture={() => selectAttr(attr.id)}
                                            className={cx('ent-row', 'ent-row--inherited', from && "ent-row--inherited-src", attr.id === selectedAttrId && 'ent-row--selected')}
                                        >
                                            <td className="ent-cell-check" />
                                            <td style={{ color: 'var(--ent-faint)' }}>🔒</td>
                                            <td className="ent-inherited-name">{attr.name || <span className="ent-hint">—</span>}</td>
                                            <td><code className="ent-inline ent-inline--mono ent-inline--static">{attr.id}</code></td>
                                            <td><TypeBadge type={attr.dataType} /></td>
                                            <td>
                                                <div className="ent-flagcell">
                                                    {attrRequired(attr) && <span className="ent-flagchip ent-flagchip--on-req">REQ</span>}
                                                    {attr.readonly && <span className="ent-flagchip ent-flagchip--on-ro">RO</span>}
                                                </div>
                                            </td>
                                            <td>
                                                {(attr.constraints?.length ?? 0) > 0 && (
                                                    <span className="ent-consbtn ent-consbtn--on">{attr.constraints!.length}</span>
                                                )}
                                            </td>
                                            <td><span className="ent-hint" title={`От: ${from}`}>{from.split('/').pop()}</span></td>
                                        </tr>
                                    ))}
                                </>
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="ent-attr__foot">
                    <span>{visibleOwn.length} из {entity.attributes.length} атрибутов</span>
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

            <div className="ent-attr__backdrop" onClick={() => select(`entity:${entity.id}`)} />

            <aside className="ent-inspector">
                {ownAttr ? (
                    <AttributeForm
                        ownerType="entity"
                        ownerId={entity.id}
                        attribute={ownAttr}
                        mode="edit"
                        tab={inspectorTab}
                        onTabChange={setInspectorTab}
                        index={ownIndex}
                        total={entity.attributes.length}
                        onNavigate={navigate}
                        onClose={() => select(`entity:${entity.id}`)}
                        onRenamed={(oldId, newId) => {
                            selectAttr(newId);
                            setChecked((prev) => prev.has(oldId) ? toggleSet(toggleSet(prev, oldId), newId) : prev);
                        }}
                        parent={overrides.get(ownAttr.id)
                            ? {
                                attr: overrides.get(ownAttr.id)!.parent,
                                from: overrides.get(ownAttr.id)!.from,
                                fromName: overrides.get(ownAttr.id)!.fromName,
                            }
                            : undefined}
                        onOpenParent={() => setParentOpen(true)}
                        onReverted={() => select(`entity:${entity.id}`)}
                    />
                ) : inheritedAttr ? (
                    <AttributeForm
                        ownerType="entity"
                        ownerId={entity.id}
                        attribute={inheritedAttr.attr}
                        mode="inherited"
                        inheritedFrom={inheritedAttr.from}
                        tab={inspectorTab}
                        onTabChange={setInspectorTab}
                        onClose={() => select(`entity:${entity.id}`)}
                    />
                ) : (
                    <div className="ent-inspector__empty ent-scroll">
                        <div className="ent-inspector__empty-icon">⚙</div>
                        <h3 className="ent-inspector__empty-title">Свойства атрибута</h3>
                        <p className="ent-inspector__empty-hint">
                            Кликните любую строку слева — панель останется на месте, даже если атрибутов сотни.
                            Работают стрелки <Kbd>↑</Kbd> <Kbd>↓</Kbd>.
                        </p>
                        <div className="ent-inspector__empty-actions">
                            <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => qaRef.current?.focus()}>
                                + Новый атрибут
                            </button>
                            <button className="ent-btn ent-btn--sm" onClick={() => setImportOpen(true)}>⇪ Из буфера</button>
                        </div>
                        {issueTotal > 0 && (
                            <button
                                className="ent-btn ent-btn--danger ent-btn--sm ent-inspector__empty-issues"
                                onClick={() => setFlagFilter('issues')}
                            >
                                ✕ Показать {issueTotal} ошибок
                            </button>
                        )}
                    </div>
                )}
            </aside>

            <ImportAttributesModal
                open={importOpen}
                entityId={entity.id}
                existingIds={existingIds}
                onClose={() => setImportOpen(false)}
            />

            <AttributeTemplatesModal
                open={templatesOpen}
                entity={entity}
                onClose={() => setTemplatesOpen(false)}
                onApplied={(firstId) => { selectAttr(firstId); setFlashId(firstId); window.setTimeout(() => setFlashId(null), 900); }}
            />

            <ParentAttributesDialog
                open={parentOpen}
                entity={entity}
                onClose={() => setParentOpen(false)}
                onInspect={(attrId, tab) => { selectAttr(attrId); setInspectorTab(tab); }}
                onOpenParent={(id) => select(`entity:${id}`)}
            />

            <ConfirmDialog
                open={!!pendingDelete}
                title={pendingDelete && pendingDelete.length > 1
                    ? `Удалить ${pendingDelete.length} атрибутов?`
                    : `Удалить атрибут «${pendingDelete?.[0]}»?`}
                description={
                    <div className="ent">
                        <p>
                            {deleteUsageTotal > 0
                                ? `На эти атрибуты есть ${deleteUsageTotal} ссылок в интерфейсе, правилах и действиях — они станут битыми.`
                                : 'Ссылок на эти атрибуты не найдено — удаление безопасно.'}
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
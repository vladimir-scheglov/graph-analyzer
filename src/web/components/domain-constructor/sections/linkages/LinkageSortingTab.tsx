import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { LinkageSchema } from '../../types';
import { validateDataId } from '../entities/entity-handlers';
import { cx, EmptyState, Field, InlineText, IssueList, Switch, useRowDrag } from '../entities/ui';
import {
    addLinkageSorting, addLinkageSortingBy, moveLinkageSorting, moveLinkageSortingBy,
    removeLinkageSorting, removeLinkageSortingBy, updateLinkageSortingByField,
    updateLinkageSortingField,
} from './linkages-handlers';
import { LINKAGE_SORTING_SYSTEM, validateLinkage } from './linkage-model';

export const LinkageSortingTab: FC<{ linkage: LinkageSchema }> = ({ linkage }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const [pendingDelete, setPendingDelete] = useState<number | null>(null);
    const [flashId, setFlashId] = useState<string | null>(null);

    const rules = linkage.sorting ?? [];
    const attrs = linkage.attributes ?? [];
    const ruleIds = useMemo(() => new Set(rules.map((r) => r.id)), [linkage]); // eslint-disable-line react-hooks/exhaustive-deps
    const issues = useMemo(
        () => validateLinkage(schema, linkage).issues.filter((i) => i.tab === 'sorting'),
        [schema, linkage],
    );

    const options = useMemo(() => [
        ...attrs
            .filter((a) => !['RQL', 'Table', 'Array'].includes(a.dataType))
            .map((a) => ({ id: a.id, label: `${a.name || a.id} · ${a.dataType}` })),
        ...LINKAGE_SORTING_SYSTEM.map((s) => ({ id: s.id, label: `${s.name} · системный` })),
    ], [attrs]);

    const drag = useRowDrag(
        (from, to) => commit((d) => moveLinkageSorting(d, linkage.id, from, to)), true,
    );

    const create = () => {
        let id: string | null = null;
        commit((d) => { id = addLinkageSorting(d, linkage.id); });
        if (id) {
            setFlashId(id);
            window.setTimeout(() => setFlashId(null), 900);
            toast.success(`Правило «${id}» создано`);
        }
    };

    return (
        <div className="ent-rules">
            <div className="ent-toolbar">
                <span className="ent-toolbar__meta">
                    Правила задают наборы атрибутов для сортировки связей в виджетах и списках.
                    Без правил связи сортируются по времени создания.
                </span>
                <div className="ent-toolbar__spacer" />
                <button className="ent-btn ent-btn--primary" onClick={create}>+ Правило сортировки</button>
            </div>

            {issues.length > 0 && <IssueList issues={issues} />}

            {rules.length === 0 ? (
                <EmptyState
                    icon="⇅"
                    title="Правил сортировки нет"
                    hint="Создайте правило — например «По весу» (weight ↓) или «Сначала новые» (createdAt ↓). Индексацию включайте только для больших объёмов данных."
                    action={<button className="ent-btn ent-btn--primary" onClick={create}>+ Создать правило</button>}
                />
            ) : (
                rules.map((rule, ri) => (
                    <div
                        key={`${rule.id}-${ri}`}
                        className={cx('ent-sortrule', flashId === rule.id && 'ent-row--flash', drag.rowClass(ri))}
                        {...drag.row(ri)}
                    >
                        <SortingRuleCard
                            linkageId={linkage.id}
                            index={ri}
                            rule={rule}
                            ruleIds={ruleIds}
                            options={options}
                            handleProps={drag.handle(ri)}
                            onDelete={() => setPendingDelete(ri)}
                        />
                    </div>
                ))
            )}

            <ConfirmDialog
                open={pendingDelete !== null}
                title={`Удалить правило «${pendingDelete !== null ? rules[pendingDelete]?.id : ''}»?`}
                description={
                    <div className="ent">
                        <p>Столбцы виджетов и списков, привязанные к этому правилу, потеряют настройку сортировки.</p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (pendingDelete === null) return;
                    commit((d) => removeLinkageSorting(d, linkage.id, pendingDelete));
                    toast.success('Правило удалено');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

const SortingRuleCard: FC<{
    linkageId: string;
    index: number;
    rule: { id: string; name?: string; createIndex?: boolean; by: Array<{ attribute: string; direction?: 'asc' | 'desc' }> };
    ruleIds: Set<string>;
    options: Array<{ id: string; label: string }>;
    handleProps: Record<string, unknown>;
    onDelete: () => void;
}> = ({ linkageId, index, rule, ruleIds, options, handleProps, onDelete }) => {
    const commit = useEditorStore((s) => s.commit);
    const byDrag = useRowDrag(
        (f, t) => commit((d) => moveLinkageSortingBy(d, linkageId, index, f, t)), true,
    );
    const used = new Set((rule.by ?? []).map((b) => b.attribute));
    const addable = options.filter((o) => !used.has(o.id));

    return (
        <>
            <div className="ent-sortrule__head">
                <span {...(handleProps as any)}>⋮⋮</span>
                <span className="ent-sortrule__id">
                    <InlineText
                        mono
                        value={rule.id}
                        validate={(v) => {
                            const err = validateDataId(v);
                            if (err) return err;
                            if (v !== rule.id && ruleIds.has(v)) return 'ID уже используется';
                            return null;
                        }}
                        onCommit={(v) => commit((d) => updateLinkageSortingField(d, linkageId, index, 'id', v))}
                    />
                </span>
                <div style={{ flex: 1, minWidth: 150 }}>
                    <InlineText
                        value={rule.name ?? ''}
                        placeholder="Название правила (напр. «По весу»)"
                        onCommit={(v) => commit((d) => updateLinkageSortingField(d, linkageId, index, 'name', v || undefined))}
                    />
                </div>
                <Switch
                    small
                    checked={!!rule.createIndex}
                    onChange={(v) => commit((d) => updateLinkageSortingField(d, linkageId, index, 'createIndex', v ? true : undefined))}
                    label="Создать индекс"
                />
                <button className="ent-iconbtn ent-iconbtn--danger" title="Удалить правило" onClick={onDelete}>×</button>
            </div>

            {(rule.by ?? []).length === 0 && (
                <div className="ent-banner">Добавьте хотя бы один атрибут — правило с пустым списком невалидно.</div>
            )}

            {(rule.by ?? []).map((b, bi) => (
                <div key={bi} className={cx('ent-byrow', byDrag.rowClass(bi))} {...byDrag.row(bi)}>
                    <span {...byDrag.handle(bi)}>⋮⋮</span>
                    <span className="ent-byrow__num">{bi + 1}</span>
                    <select
                        className="ent-select"
                        style={{ flex: 1 }}
                        value={b.attribute}
                        onChange={(e) => commit((d) => updateLinkageSortingByField(d, linkageId, index, bi, 'attribute', e.target.value))}
                    >
                        <option value="">— атрибут —</option>
                        {b.attribute && !options.some((o) => o.id === b.attribute) && (
                            <option value={b.attribute}>{b.attribute} ⚠</option>
                        )}
                        {options.map((o) => (
                            <option key={o.id} value={o.id} disabled={used.has(o.id) && o.id !== b.attribute}>{o.label}</option>
                        ))}
                    </select>
                    <button
                        className="ent-dirbtn"
                        title="Направление сортировки"
                        onClick={() => commit((d) => updateLinkageSortingByField(
                            d, linkageId, index, bi, 'direction', b.direction === 'desc' ? 'asc' : 'desc',
                        ))}
                    >{b.direction === 'desc' ? '↓ по убыванию' : '↑ по возрастанию'}</button>
                    <button
                        className="ent-iconbtn ent-iconbtn--danger"
                        title="Убрать атрибут"
                        onClick={() => commit((d) => removeLinkageSortingBy(d, linkageId, index, bi))}
                    >×</button>
                </div>
            ))}

            {addable.length > 0 && (
                <Field label="Добавить атрибут в правило">
                    <select
                        className="ent-select ent-select--inline"
                        value=""
                        onChange={(e) => {
                            if (e.target.value) commit((d) => addLinkageSortingBy(d, linkageId, index, e.target.value));
                        }}
                    >
                        <option value="">+ выбрать атрибут…</option>
                        {addable.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                </Field>
            )}
        </>
    );
};
import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { EntitySchema, MergeStrategyType, SourcePriorityItem } from '../../types';
import {
    addReconciliationRule, addSource, ensureReconciliationDefault,
    moveReconciliationRule, moveSource, removeReconciliationDefault,
    removeReconciliationRule, removeSource, setMergeStrategy,
    setReconciliationAttribute, updateSource, validateReconciliation, type RuleIssue,
} from './entity-rules-handlers';
import { buildAttributeOptions, AttributeSelect, attrTypeOf, type AttrOption } from './attribute-options';
import { cx, EmptyState, InlineText, IssueList, useRowDrag } from './ui';
import { useCommitVoid } from "./commit-void";

const STRATEGIES: Array<{ value: MergeStrategyType; label: string; hint: string }> = [
    { value: 'replace', label: 'Замена значения', hint: 'Значение перезаписывается по приоритету источника' },
    { value: 'array_merge', label: 'Объединение уникальных', hint: 'Только для Массива' },
    { value: 'array_concat', label: 'Конкатенация', hint: 'Только для Массива' },
    { value: 'earliest_date', label: 'Самая ранняя дата', hint: 'Timestamp / Date / Time' },
    { value: 'latest_date', label: 'Самая поздняя дата', hint: 'Timestamp / Date / Time' },
];

function strategyAllowed(type: MergeStrategyType, dataType?: string): boolean {
    if (!dataType) return true;
    if (type === 'array_merge' || type === 'array_concat') return dataType === 'Array';
    if (type === 'earliest_date' || type === 'latest_date') {
        return ['Timestamp', 'Date', 'Time'].includes(dataType);
    }
    return true;
}

interface Props {
    entity: EntitySchema;
    onOpenIdentification?: () => void;
}

export const ReconciliationTab: FC<Props> = ({ entity, onOpenIdentification }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);

    const rules = entity.reconciliation ?? [];
    const identificationCount = entity.identification?.length ?? 0;
    const [pendingDelete, setPendingDelete] = useState<number | null>(null);
    const [newAttr, setNewAttr] = useState('');
    const mutate = useCommitVoid();

    const options = useMemo(
        () => buildAttributeOptions(entity, schema, modelIndex),
        [entity, schema, modelIndex],
    );
    const issues = useMemo(
        () => validateReconciliation(rules, options, identificationCount > 0),
        [rules, options, identificationCount],
    );
    const drag = useRowDrag((f, t) => mutate((d) => moveReconciliationRule(d, entity.id, f, t)), true);

    const attrRules = rules
        .map((r, i) => ({ r, i }))
        .filter((x): x is { r: Extract<typeof x.r, { attribute: string }>; i: number } => 'attribute' in x.r);
    const defaultEntry = rules.map((r, i) => ({ r, i })).find((x) => 'default' in x.r);
    const usedAttrs = new Set(attrRules.map((x) => x.r.attribute));
    const addable = options.filter((o) => !usedAttrs.has(o.value));
    const globalIssues = issues.filter((i) => !i.path?.length);
    const issuesFor = (i: number): RuleIssue[] => issues.filter((x) => x.path?.[0] === i);

    const addRule = () => {
        const attr = newAttr || addable[0]?.value;
        if (!attr) return;
        mutate((d) => {
            addReconciliationRule(d, entity.id, attr);
            ensureReconciliationDefault(d, entity.id);
        });
        setNewAttr('');
        toast.success(`Атрибут «${attr}» добавлен в реконсиляцию`);
    };

    return (
        <div className="ent-rules">
            <div className="ent-toolbar">
                <span className="ent-toolbar__meta">
                    Источники перечисляются по убыванию приоритета. Значение не перезаписывается на <code>null</code>.
                    Для всех неописанных атрибутов работает правило по умолчанию.
                </span>
                <div className="ent-toolbar__spacer" />
                {onOpenIdentification && (
                    <button className="ent-btn ent-btn--sm" onClick={onOpenIdentification}>
                        ← Идентификация
                    </button>
                )}
            </div>

            <IssueList issues={globalIssues} />

            {rules.length === 0 ? (
                <EmptyState
                    icon="⇶"
                    title="Правила реконсиляции не заданы"
                    hint="По умолчанию значения атрибутов перезаписываются по мере поступления данных от источников. Настройте приоритеты, чтобы управлять агрегацией."
                    action={
                        <button
                            className="ent-btn ent-btn--primary"
                            disabled={options.length === 0}
                            onClick={() => mutate((d) => ensureReconciliationDefault(d, entity.id))}
                        >
                            + Правило по умолчанию
                        </button>
                    }
                />
            ) : (
                <>
                    {attrRules.map(({ r, i }) => {
                        const dataType = attrTypeOf(options, r.attribute);
                        const current = r.mergeStrategy?.type;
                        return (
                            <section key={`${r.attribute}-${i}`} className={cx('ent-recon', drag.rowClass(i))} {...drag.row(i)}>
                                <header className="ent-recon__head">
                                    <span {...drag.handle(i)}>⋮⋮</span>
                                    <div className="ent-recon__attr">
                                        <AttributeSelect
                                            value={r.attribute}
                                            options={options.filter((o) => !usedAttrs.has(o.value) || o.value === r.attribute)}
                                            onChange={(v) => mutate((d) => setReconciliationAttribute(d, entity.id, i, v))}
                                        />
                                    </div>
                                    <select
                                        className="ent-select ent-select--inline ent-recon__strategy"
                                        value={current ?? ''}
                                        onChange={(e) => mutate((d) => setMergeStrategy(d, entity.id, i, (e.target.value || undefined) as MergeStrategyType | undefined))}
                                        title="Стратегия слияния значений"
                                    >
                                        <option value="">Стратегия: по приоритету</option>
                                        {current && !strategyAllowed(current, dataType) && (
                                            <option value={current}>{STRATEGIES.find((s) => s.value === current)?.label} ⚠</option>
                                        )}
                                        {STRATEGIES.filter((s) => strategyAllowed(s.value, dataType)).map((s) => (
                                            <option key={s.value} value={s.value} title={s.hint}>{s.label}</option>
                                        ))}
                                    </select>
                                    {dataType && <span className="ent-pill">{dataType}</span>}
                                    <div className="ent-toolbar__spacer" />
                                    <button
                                        className="ent-iconbtn ent-iconbtn--danger"
                                        title="Удалить правило атрибута"
                                        onClick={() => setPendingDelete(i)}
                                    >×</button>
                                </header>

                                <IssueList issues={issuesFor(i)} />

                                <SourcePriorityEditor
                                    entityId={entity.id}
                                    target={i}
                                    items={r.sourcePriority ?? []}
                                />
                            </section>
                        );
                    })}

                    {defaultEntry && 'default' in defaultEntry.r ? (
                        <section className="ent-recon ent-recon--default">
                            <header className="ent-recon__head">
                                <span className="ent-recon__badge">default</span>
                                <b>Все атрибуты без отдельного правила</b>
                                <div className="ent-toolbar__spacer" />
                                <button
                                    className="ent-iconbtn ent-iconbtn--danger"
                                    title="Удалить правило по умолчанию"
                                    onClick={() => {
                                        mutate((d) => removeReconciliationDefault(d, entity.id));
                                        toast.success('Правило по умолчанию удалено', 'Список станет невалидным без default — отмена Ctrl+Z.');
                                    }}
                                >×</button>
                            </header>
                            <IssueList issues={issuesFor(defaultEntry.i)} />
                            <SourcePriorityEditor
                                entityId={entity.id}
                                target="default"
                                items={defaultEntry.r.default ?? []}
                            />
                        </section>
                    ) : (
                        <div className="ent-banner">
                            ⚠ Список должен заканчиваться правилом по умолчанию.
                            <button
                                className="ent-btn ent-btn--sm ent-banner__action"
                                        onClick={() => mutate((d) => ensureReconciliationDefault(d, entity.id))}
                            >
                                + Добавить default
                            </button>
                        </div>
                    )}

                    <div className="ent-recon__add">
                        <select
                            className="ent-select ent-select--inline"
                            value={newAttr}
                            onChange={(e) => setNewAttr(e.target.value)}
                            disabled={addable.length === 0}
                        >
                            <option value="">{addable.length ? '— выберите атрибут —' : 'Все атрибуты уже описаны'}</option>
                            {addable.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        <button className="ent-btn ent-btn--primary" disabled={addable.length === 0} onClick={addRule}>
                            + Правило атрибута
                        </button>
                    </div>
                </>
            )}

            <ConfirmDialog
                open={pendingDelete !== null}
                title="Удалить правило атрибута?"
                description={
                    <div className="ent">
                        <p>Атрибут перейдёт под действие правила по умолчанию.</p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (pendingDelete === null) return;
                    mutate((d) => removeReconciliationRule(d, entity.id, pendingDelete));
                    toast.success('Правило удалено');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

// ============ Приоритеты источников ============
const SourcePriorityEditor: FC<{
    entityId: string;
    target: number | 'default';
    items: SourcePriorityItem[];
}> = ({ entityId, target, items }) => {
    const mutate = useCommitVoid();
    const commit = useEditorStore((s) => s.commit);
    const [draft, setDraft] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const drag = useRowDrag(
        (f, t) => mutate((d) => moveSource(d, entityId, target, f, t)),
        true,
    );
    const hasStar = items.some((s) => s.source === '*');

    const add = (value: string) => {
        const v = value.trim();
        if (!v) return;
        if (items.some((s) => s.source === v)) { toast.warning('Такой источник уже добавлен'); return; }
        mutate((d) => addSource(d, entityId, target, v));
        setDraft('');
        inputRef.current?.focus();
    };

    return (
        <div className="ent-src">
            <div className="ent-src__label">Приоритет источников</div>
            {items.length === 0 && <div className="ent-hint">Источники не заданы — правило невалидно.</div>}
            {items.map((s, si) => (
                <div key={si} className={cx('ent-srcrow', s.source === '*' && 'ent-srcrow--star', drag.rowClass(si))} {...drag.row(si)}>
                    <span {...drag.handle(si)}>⋮⋮</span>
                    <span className="ent-srcrow__num">{si + 1}</span>
                    {s.source === '*' ? (
                        <span className="ent-srcrow__star">✳ все остальные источники</span>
                    ) : (
                        <InlineText
                            value={s.source}
                            placeholder="имя источника"
                                onCommit={(v) => mutate((d) => updateSource(d, entityId, target, si, v))}
                        />
                    )}
                    <div className="ent-toolbar__spacer" />
                    <button
                        className="ent-iconbtn ent-iconbtn--danger"
                        title="Удалить источник"
                        onClick={() => mutate((d) => removeSource(d, entityId, target, si))}
                    >×</button>
                </div>
            ))}
            <div className="ent-src__add">
                <input
                    ref={inputRef}
                    className="ent-inline"
                    placeholder="Имя источника… (Enter — добавить)"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') add(draft); }}
                />
                <button className="ent-btn ent-btn--sm" disabled={!draft.trim()} onClick={() => add(draft)}>+ Источник</button>
                <button
                    className="ent-btn ent-btn--sm"
                    disabled={hasStar}
                    title={hasStar ? '«*» уже добавлен' : 'Учитывать все неуказанные источники с низким приоритетом'}
                    onClick={() => add('*')}
                >✳ Все остальные</button>
            </div>
        </div>
    );
};
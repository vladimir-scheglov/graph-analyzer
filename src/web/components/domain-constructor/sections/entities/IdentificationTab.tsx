import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { EntitySchema, IdentificationNode } from '../../types';
import {
    addIdentificationNode, addIdentificationRule, moveIdentificationNode,
    moveIdentificationRule, removeIdentificationNode, removeIdentificationRule,
    setIdentificationFilter, setIdentificationGroupOp, updateIdentificationNodeAttribute,
    updateIdentificationRuleField, validateIdentification, type RuleIssue,
} from './entity-rules-handlers';
import { buildAttributeOptions, AttributeSelect, type AttrOption } from './attribute-options';
import { validateDataId } from './entity-handlers';
import {
    cx, EmptyState, Field, InlineText, IssueList, Kbd, Switch, useRowDrag,
} from './ui';

interface Props {
    entity: EntitySchema;
    onOpenReconciliation?: () => void;
    onOpenAttributes?: () => void;
}

export const IdentificationTab: FC<Props> = ({ entity, onOpenReconciliation, onOpenAttributes }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);

    const rules = entity.identification ?? [];
    const [openFilter, setOpenFilter] = useState<Set<string>>(new Set());
    const [pendingDelete, setPendingDelete] = useState<number | null>(null);
    const [flashId, setFlashId] = useState<string | null>(null);

    const options = useMemo(
        () => buildAttributeOptions(entity, schema, modelIndex),
        [entity, schema, modelIndex],
    );
    const issues = useMemo(() => validateIdentification(rules, options), [rules, options]);
    const ruleIds = useMemo(() => new Set(rules.map((r) => r.id)), [rules]);
    const drag = useRowDrag((f, t) => commit((d) => moveIdentificationRule(d, entity.id, f, t)), true);

    const issuesFor = (ri: number): RuleIssue[] => issues.filter((i) => i.path?.[0] === ri);
    const errorCount = issues.filter((i) => i.severity === 'error').length;

    const createRule = () => {
        let id: string | null = null;
        commit((d) => { id = addIdentificationRule(d, entity.id); });
        if (id) {
            setFlashId(id);
            window.setTimeout(() => setFlashId(null), 900);
            toast.success(`Правило «${id}» создано`);
        }
    };

    const toggleFilter = (id: string) => setOpenFilter((prev) => {
        const n = new Set(prev);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
    });

    return (
        <div className="ent-rules">
            <div className="ent-toolbar">
                <span className="ent-toolbar__meta">
                    Правила проверяются сверху вниз, между правилами работает <b>ИЛИ</b>.
                    Дубликаты во входящих данных фильтруются, затем сравниваются с объектами в базе.
                </span>
                <div className="ent-toolbar__spacer" />
                {onOpenReconciliation && (
                    <button className="ent-btn ent-btn--sm" onClick={onOpenReconciliation}>
                        Реконсиляция →
                    </button>
                )}
                <button
                    className="ent-btn ent-btn--primary"
                    onClick={createRule}
                    disabled={entity.attributes.length === 0}
                    title={entity.attributes.length === 0 ? 'Сначала добавьте атрибуты сущности' : undefined}
                >
                    + Правило идентификации
                </button>
            </div>

            {errorCount > 0 && (
                <div className="ent-banner ent-banner--error">
                    ✕ {errorCount} ошибок в правилах идентификации — публикация схемы будет отклонена.
                </div>
            )}

            {entity.attributes.length === 0 ? (
                <EmptyState
                    icon="⚯"
                    title="Сначала опишите атрибуты"
                    hint="Идентификация сравнивает объекты по значениям атрибутов — добавьте хотя бы один атрибут сущности."
                    action={onOpenAttributes && (
                        <button className="ent-btn ent-btn--primary" onClick={onOpenAttributes}>Перейти к атрибутам</button>
                    )}
                />
            ) : rules.length === 0 ? (
                <EmptyState
                    icon="⚯"
                    title="Правил идентификации нет"
                    hint="Без них каждый полученный объект считается уникальным и записывается в базу отдельно. Правило задаёт набор атрибутов, по которым система ищет дубликаты."
                    action={<button className="ent-btn ent-btn--primary" onClick={createRule}>+ Создать правило</button>}
                />
            ) : (
                rules.map((rule, ri) => {
                    const rIssues = issuesFor(ri);
                    const filterOpen = openFilter.has(rule.id) || !!rule.filter;
                    return (
                        <section
                            key={`${rule.id}-${ri}`}
                            className={cx('ent-idrule', flashId === rule.id && 'ent-row--flash', drag.rowClass(ri))}
                            {...drag.row(ri)}
                        >
                            <header className="ent-idrule__head">
                                <span {...drag.handle(ri)}>⋮⋮</span>
                                <span className="ent-depth" title="Приоритет правила">#{ri + 1}</span>
                                <div className="ent-idrule__id">
                                    <InlineText
                                        mono
                                        value={rule.id}
                                        validate={(v) => {
                                            const err = validateDataId(v);
                                            if (err) return err;
                                            if (v !== rule.id && ruleIds.has(v)) return 'ID уже используется';
                                            return null;
                                        }}
                                        onCommit={(v) => commit((d) => updateIdentificationRuleField(d, entity.id, ri, 'id', v))}
                                    />
                                </div>
                                <Switch
                                    small
                                    checked={!!rule.caseSensitive}
                                    onChange={(v) => commit((d) => updateIdentificationRuleField(d, entity.id, ri, 'caseSensitive', v ? true : undefined))}
                                    label="Учитывать регистр"
                                />
                                <div className="ent-toolbar__spacer" />
                                <button
                                    className={cx('ent-btn', 'ent-btn--sm', filterOpen && 'ent-btn--active-soft')}
                                    onClick={() => toggleFilter(rule.id)}
                                    title="VRL-правило первичной фильтрации данных"
                                >
                                    {rule.filter ? 'VRL ✓' : 'VRL-фильтр'}
                                </button>
                                <button
                                    className="ent-iconbtn ent-iconbtn--danger"
                                    title="Удалить правило"
                                    onClick={() => setPendingDelete(ri)}
                                >×</button>
                            </header>

                            <IssueList issues={rIssues} />

                            {filterOpen && (
                                <Field
                                    label="VRL-фильтр"
                                    hint="Возвращает true/false. Сначала фильтруются входящие данные, затем данные из базы — и только потом выполняется дедупликация."
                                >
                                    <InlineText
                                        mono
                                        multiline
                                        value={rule.filter ?? ''}
                                        placeholder='.severity != "info"'
                                        onCommit={(v) => commit((d) => setIdentificationFilter(d, entity.id, ri, v))}
                                    />
                                </Field>
                            )}

                            <div className="ent-idtree">
                                <NodeList
                                    entityId={entity.id}
                                    ruleIdx={ri}
                                    nodes={rule.rule ?? []}
                                    path={[]}
                                    depth={1}
                                    options={options}
                                />
                            </div>
                        </section>
                    );
                })
            )}

            <div className="ent-hint ent-rules__foot">
                <Kbd>И</Kbd> / <Kbd>ИЛИ</Kbd> группируют условия; максимум три уровня вложенности.
                На одном уровне атрибут может встречаться только один раз. Атрибуты типа Массив не поддерживаются.
            </div>

            <ConfirmDialog
                open={pendingDelete !== null}
                title={`Удалить правило «${pendingDelete !== null ? rules[pendingDelete]?.id : ''}»?`}
                description={
                    <div className="ent">
                        <p>Правило перестанет участвовать в поиске дубликатов. Уже сохранённые объекты не изменятся.</p>
                        {(entity.reconciliation?.length ?? 0) > 0 && (entity.identification?.length ?? 0) === 1 && (
                            <p className="ent-error">
                                Это последнее правило идентификации — настроенная реконсиляция станет невалидной.
                            </p>
                        )}
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (pendingDelete === null) return;
                    commit((d) => removeIdentificationRule(d, entity.id, pendingDelete));
                    toast.success('Правило удалено', 'Отмена — Ctrl+Z.');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

// ============ Рекурсивное дерево условий ============
const NodeList: FC<{
    entityId: string;
    ruleIdx: number;
    nodes: IdentificationNode[];
    path: (string | number)[];
    depth: number;
    options: AttrOption[];
}> = ({ entityId, ruleIdx, nodes, path, depth, options }) => {
    const commit = useEditorStore((s) => s.commit);
    const drag = useRowDrag(
        (f, t) => commit((d) => moveIdentificationNode(d, entityId, ruleIdx, path, f, t)),
        true,
    );
    const canNest = depth < 3;

    const addNode = (kind: 'attribute' | 'and' | 'or') => {
        const used = new Set(
            nodes.filter((n): n is { attribute: string } => 'attribute' in n).map((n) => n.attribute),
        );
        const first = options.find((o) => o.dataType !== 'Array' && !used.has(o.value))?.value ?? '';
        commit((d) => addIdentificationNode(d, entityId, ruleIdx, path, kind, first));
    };

    return (
        <div className={cx('ent-idlist', depth > 1 && 'ent-idlist--nested')}>
            {nodes.length === 0 && (
                <div className="ent-hint ent-idlist__empty">Условия не заданы — добавьте атрибут или группу.</div>
            )}

            {nodes.map((node, ni) => {
                const nodePath = [...path, ni];
                if ('attribute' in node) {
                    const opt = options.find((o) => o.value === node.attribute);
                    const invalid = !!node.attribute && (!opt || opt.dataType === 'Array');
                    return (
                        <div key={ni} className={cx('ent-idleaf', drag.rowClass(ni))} {...drag.row(ni)}>
                            <span {...drag.handle(ni)}>⋮⋮</span>
                            <span className="ent-idleaf__eq">=</span>
                            <AttributeSelect
                                value={node.attribute}
                                options={options.filter((o) => o.dataType !== 'Array' || o.value === node.attribute)}
                                onChange={(v) => commit((d) => updateIdentificationNodeAttribute(d, entityId, ruleIdx, nodePath, v))}
                            />
                            {invalid && (
                                <span className="ent-pill ent-pill--warn" title="Атрибут не найден или имеет тип Массив">⚠</span>
                            )}
                            <button
                                className="ent-iconbtn ent-iconbtn--danger"
                                title="Удалить условие"
                                onClick={() => commit((d) => removeIdentificationNode(d, entityId, ruleIdx, nodePath))}
                            >×</button>
                        </div>
                    );
                }

                const op: 'and' | 'or' = 'or' in node ? 'or' : 'and';
                const children = (node as any)[op] as IdentificationNode[];
                return (
                    <div key={ni} className={cx('ent-idgroup', `ent-idgroup--${op}`, drag.rowClass(ni))} {...drag.row(ni)}>
                        <div className="ent-idgroup__head">
                            <span {...drag.handle(ni)}>⋮⋮</span>
                            <div className="ent-seg ent-seg--mini">
                                {(['and', 'or'] as const).map((o) => (
                                    <button
                                        key={o}
                                        type="button"
                                        className={cx('ent-seg__btn', op === o && 'ent-seg__btn--on')}
                                        onClick={() => commit((d) => setIdentificationGroupOp(d, entityId, ruleIdx, nodePath, o))}
                                    >
                                        {o === 'and' ? 'И' : 'ИЛИ'}
                                    </button>
                                ))}
                            </div>
                            <span className="ent-depth" title="Уровень вложенности">ур. {depth + 1}</span>
                            <span className="ent-hint">{children?.length ?? 0} условий</span>
                            <div className="ent-toolbar__spacer" />
                            <button
                                className="ent-iconbtn ent-iconbtn--danger"
                                title="Удалить группу"
                                onClick={() => commit((d) => removeIdentificationNode(d, entityId, ruleIdx, nodePath))}
                            >×</button>
                        </div>
                        <NodeList
                            entityId={entityId}
                            ruleIdx={ruleIdx}
                            nodes={children ?? []}
                            path={[...nodePath, op]}
                            depth={depth + 1}
                            options={options}
                        />
                    </div>
                );
            })}

            <div className="ent-idlist__add">
                <button className="ent-btn ent-btn--sm" onClick={() => addNode('attribute')}>+ Атрибут</button>
                <button className="ent-btn ent-btn--sm" disabled={!canNest} onClick={() => addNode('and')} title={canNest ? undefined : 'Достигнут предел вложенности (3 уровня)'}>+ Группа И</button>
                <button className="ent-btn ent-btn--sm" disabled={!canNest} onClick={() => addNode('or')} title={canNest ? undefined : 'Достигнут предел вложенности (3 уровня)'}>+ Группа ИЛИ</button>
            </div>
        </div>
    );
};
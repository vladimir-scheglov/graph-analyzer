import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { TreeSchema } from '../../types';
import {
    cx, EmptyState, Field, InlineText, IssueList, useRowDrag,
} from '../entities/ui';
import {
    fqidOf, resolveTree, shortRef, sortingOptions, treeEntities, validateTree, validateTreeId,
} from './tree-model';
import {
    addSortingAttribute, addSortingEntity, addSortingRule, autoFillSorting,
    moveSortingAttribute, moveSortingRule, removeSortingAttribute, removeSortingEntity,
    removeSortingRule, updateSortingAttributeField, updateSortingRuleField,
} from './trees-handlers';

export const TreeSortingTab: FC<{ tree: TreeSchema }> = ({ tree }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const [pendingDelete, setPendingDelete] = useState<number | null>(null);
    const [flashId, setFlashId] = useState<string | null>(null);

    const root = useMemo(() => resolveTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const entities = useMemo(() => treeEntities(root), [root]);
    const rules = tree.sorting ?? [];
    const ruleIds = useMemo(() => new Set(rules.map((r) => r.id)), [tree]); // eslint-disable-line react-hooks/exhaustive-deps
    const issues = useMemo(
        () => validateTree(schema, modelIndex, tree).issues.filter((i) => i.tab === 'sorting'),
        [schema, modelIndex, tree],
    );

    const drag = useRowDrag(
        (from, to) => commit((d) => moveSortingRule(d, tree.id, from, to)), true,
    );

    const autoPlan = useMemo(() => entities.map((e) => {
        const opts = sortingOptions(schema, modelIndex, e.fqid);
        const preferred = ['label', 'name', 'title', 'commonName']
            .filter((id) => opts.some((o) => o.id === id));
        const attrs = preferred.length ? preferred : opts.slice(0, 1).map((o) => o.id);
        return { entity: e.fqid.startsWith(`${schema.metadata.id.toLowerCase()}/`) ? shortRef(e.fqid) : e.fqid, attributes: attrs, name: `По названию · ${e.name}` };
    }).filter((p) => p.attributes.length), [entities, schema, modelIndex]);

    const create = () => {
        let id: string | null = null;
        const first = entities[0];
        commit((d) => {
            id = addSortingRule(d, tree.id,
                first ? (first.fqid.startsWith(`${schema.metadata.id.toLowerCase()}/`) ? shortRef(first.fqid) : first.fqid) : undefined,
                first ? sortingOptions(schema, modelIndex, first.fqid).slice(0, 1).map((o) => o.id) : []);
        });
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
                    Правила задают наборы атрибутов для сортировки узлов каждой сущности дерева.
                    Без правил узлы сортируются по времени создания.
                </span>
                <div className="ent-toolbar__spacer" />
                {autoPlan.length > 0 && (
                    <button
                        className="ent-btn ent-btn--sm"
                        title="Создать правила по всем сущностям дерева"
                        onClick={() => {
                            let n = 0;
                            commit((d) => { n = autoFillSorting(d, tree.id, autoPlan); });
                            toast.success(`Создано правил: ${n}`);
                        }}
                    >✦ Заполнить по дереву ({autoPlan.length})</button>
                )}
                <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={create}>+ Правило</button>
            </div>

            {issues.length > 0 && <IssueList issues={issues} />}

            {rules.length === 0 ? (
                <EmptyState
                    icon="⇅"
                    title="Правил сортировки нет"
                    hint="Создайте правило и укажите для каждой сущности дерева список атрибутов с направлением сортировки."
                    action={<button className="ent-btn ent-btn--primary" onClick={create}>+ Создать правило</button>}
                />
            ) : (
                rules.map((rule, ri) => (
                    <div
                        key={`${rule.id}-${ri}`}
                        className={cx('ent-sortrule', flashId === rule.id && 'ent-row--flash', drag.rowClass(ri))}
                        {...drag.row(ri)}
                    >
                        <div className="ent-sortrule__head">
                            <span {...(drag.handle(ri) as any)}>⋮⋮</span>
                            <span className="ent-sortrule__id">
                                <InlineText
                                    mono
                                    value={rule.id}
                                    validate={(v) => {
                                        const err = validateTreeId(v);
                                        if (err) return err;
                                        if (v !== rule.id && ruleIds.has(v)) return 'ID уже используется';
                                        return null;
                                    }}
                                    onCommit={(v) => commit((d) => updateSortingRuleField(d, tree.id, ri, 'id', v))}
                                />
                            </span>
                            <div style={{ flex: 1, minWidth: 150 }}>
                                <InlineText
                                    value={rule.name ?? ''}
                                    placeholder="Название правила (напр. «По наименованию»)"
                                    onCommit={(v) => commit((d) => updateSortingRuleField(d, tree.id, ri, 'name', v || undefined))}
                                />
                            </div>
                            <span className="ent-pill">{(rule.by ?? []).length} сущностей</span>
                            <button className="ent-iconbtn ent-iconbtn--danger" title="Удалить правило" onClick={() => setPendingDelete(ri)}>×</button>
                        </div>

                        {(rule.by ?? []).length === 0 && (
                            <div className="ent-banner">Добавьте хотя бы одну сущность — правило с пустым списком невалидно.</div>
                        )}

                        {(rule.by ?? []).map((b, bi) => (
                            <EntitySortingBlock
                                key={`${b.entity}-${bi}`}
                                treeId={tree.id}
                                ruleIndex={ri}
                                blockIndex={bi}
                                entity={b.entity}
                                by={b.by ?? []}
                                entities={entities}
                            />
                        ))}

                        {entities.length > (rule.by ?? []).length && (
                            <Field label="Добавить сущность в правило">
                                <select
                                    className="ent-select ent-select--inline"
                                    value=""
                                    onChange={(e) => {
                                        if (!e.target.value) return;
                                        const fqid = e.target.value;
                                        const ref = fqid.startsWith(`${schema.metadata.id.toLowerCase()}/`) ? shortRef(fqid) : fqid;
                                        const attrs = sortingOptions(schema, modelIndex, fqid).slice(0, 1).map((o) => o.id);
                                        commit((d) => addSortingEntity(d, tree.id, ri, ref, attrs));
                                    }}
                                >
                                    <option value="">+ выбрать сущность дерева…</option>
                                    {entities
                                        .filter((e) => !(rule.by ?? []).some((b) => fqidOf(schema, b.entity) === e.fqid))
                                        .map((e) => <option key={e.fqid} value={e.fqid}>{e.name} · {shortRef(e.fqid)}</option>)}
                                </select>
                            </Field>
                        )}
                    </div>
                ))
            )}

            <ConfirmDialog
                open={pendingDelete !== null}
                title={`Удалить правило «${pendingDelete !== null ? rules[pendingDelete]?.id : ''}»?`}
                description={
                    <div className="ent">
                        <p>Столбцы древовидных представлений, привязанные к этому правилу, потеряют настройку сортировки.</p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (pendingDelete === null) return;
                    commit((d) => removeSortingRule(d, tree.id, pendingDelete));
                    toast.success('Правило удалено');
                    setPendingDelete(null);
                }}
            />
        </div>
    );
};

const EntitySortingBlock: FC<{
    treeId: string;
    ruleIndex: number;
    blockIndex: number;
    entity: string;
    by: Array<{ attribute: string; direction?: 'asc' | 'desc' }>;
    entities: Array<{ fqid: string; name: string }>;
}> = ({ treeId, ruleIndex, blockIndex, entity, by, entities }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const fqid = fqidOf(schema, entity);
    const options = useMemo(() => sortingOptions(schema, modelIndex, fqid), [schema, modelIndex, fqid]);
    const used = new Set(by.map((x) => x.attribute));
    const addable = options.filter((o) => !used.has(o.id));
    const drag = useRowDrag(
        (f, t) => commit((d) => moveSortingAttribute(d, treeId, ruleIndex, blockIndex, f, t)), true,
    );
    const known = entities.some((e) => e.fqid === fqid);

    return (
        <div className="trn-sortblock">
            <div className="trn-sortblock__head">
                <span className="trn-sortblock__glyph">⌸</span>
                <b>{entities.find((e) => e.fqid === fqid)?.name || shortRef(entity) || '—'}</b>
                <code>{entity || '—'}</code>
                {!known && <span className="ent-pill ent-pill--danger">нет в дереве</span>}
                <div className="ent-toolbar__spacer" />
                <span className="ent-pill">{by.length} атр.</span>
                <button
                    className="ent-iconbtn ent-iconbtn--danger"
                    title="Убрать сущность из правила"
                    onClick={() => commit((d) => removeSortingEntity(d, treeId, ruleIndex, blockIndex))}
                >×</button>
            </div>

            {by.length === 0 && (
                <div className="ent-banner">Добавьте хотя бы один атрибут — пустой список невалиден.</div>
            )}

            {by.map((x, xi) => (
                <div key={xi} className={cx('ent-byrow', drag.rowClass(xi))} {...drag.row(xi)}>
                    <span {...(drag.handle(xi) as any)}>⋮⋮</span>
                    <span className="ent-byrow__num">{xi + 1}</span>
                    <select
                        className="ent-select"
                        style={{ flex: 1 }}
                        value={x.attribute}
                        onChange={(e) => commit((d) => updateSortingAttributeField(d, treeId, ruleIndex, blockIndex, xi, 'attribute', e.target.value))}
                    >
                        <option value="">— атрибут —</option>
                        {x.attribute && !options.some((o) => o.id === x.attribute) && (
                            <option value={x.attribute}>{x.attribute} ⚠</option>
                        )}
                        {options.map((o) => (
                            <option key={o.id} value={o.id} disabled={used.has(o.id) && o.id !== x.attribute}>{o.label}</option>
                        ))}
                    </select>
                    <button
                        className="ent-dirbtn"
                        title="Направление сортировки"
                        onClick={() => commit((d) => updateSortingAttributeField(
                            d, treeId, ruleIndex, blockIndex, xi, 'direction', x.direction === 'desc' ? 'asc' : 'desc',
                        ))}
                    >{x.direction === 'desc' ? '↓ по убыванию' : '↑ по возрастанию'}</button>
                    <button
                        className="ent-iconbtn ent-iconbtn--danger"
                        title="Убрать атрибут"
                        onClick={() => commit((d) => removeSortingAttribute(d, treeId, ruleIndex, blockIndex, xi))}
                    >×</button>
                </div>
            ))}

            {addable.length > 0 && (
                <select
                    className="ent-select ent-select--inline"
                    style={{ marginTop: 8 }}
                    value=""
                    onChange={(e) => {
                        if (e.target.value) commit((d) => addSortingAttribute(d, treeId, ruleIndex, blockIndex, e.target.value));
                    }}
                >
                    <option value="">+ добавить атрибут…</option>
                    {addable.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
            )}
        </div>
    );
};
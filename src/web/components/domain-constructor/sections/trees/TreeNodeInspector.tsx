import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { AnchoredLayer } from '../../ui/anchored-layer';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { EntitySelect } from '../../ui/EntitySelect';
import { toast } from '../../ui/toast';
import { Highlight, parseSearchQuery } from '../../ui/search';
import type { TreeSchema } from '../../types';
import { cx, Field, FormSection, InlineText, IssueList, Kbd, Segmented } from '../entities/ui';
import { availableTreeHops, hopsBetween, shortRef, type ResolvedTreeNode } from './tree-model';
import {
    duplicateSubtree, removeNode, reorderNode, updateNodeField, updateRootEntity,
} from './trees-handlers';

interface Props {
    tree: TreeSchema;
    node: ResolvedTreeNode;
    chain: ResolvedTreeNode[];
    siblingCount: number;
    onClose: () => void;
    onSelect: (key: string) => void;
    onAddChild: (node: ResolvedTreeNode) => void;
    onDeleted: () => void;
}

const NumField: FC<{
    value: number | undefined; placeholder: string; onCommit: (v: number | undefined) => void;
}> = ({ value, placeholder, onCommit }) => (
    <input
        className="ent-input"
        type="number"
        min={1}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => {
            const raw = e.target.value;
            if (raw === '') { onCommit(undefined); return; }
            const n = Number(raw);
            onCommit(Number.isInteger(n) && n >= 1 ? n : undefined);
        }}
        onKeyDown={(e) => e.stopPropagation()}
    />
);

export const TreeNodeInspector: FC<Props> = ({
    tree, node, chain, siblingCount, onClose, onSelect, onAddChild, onDeleted,
}) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const [pendingDelete, setPendingDelete] = useState(false);
    const [pendingEntity, setPendingEntity] = useState<string | null>(null);

    const isRoot = node.depth === 0;
    const set = (field: string, value: unknown) =>
        commit((d) => updateNodeField(d, tree.id, node.path, field, value));

    const between = useMemo(
        () => (node.parentEntityFqid && node.entityFqid
            ? hopsBetween(schema, modelIndex, node.parentEntityFqid, node.entityFqid)
            : []),
        [schema, modelIndex, node.parentEntityFqid, node.entityFqid],
    );

    const autoPick = () => {
        const exact = between.find((h) => !h.inherited) ?? between[0];
        if (!exact) {
            toast.warning('Связь не найдена', `Между «${node.parentEntityName}» и «${node.entityName}» нет направленной связи.`);
            return;
        }
        commit((d) => {
            updateNodeField(d, tree.id, node.path, 'linkage', exact.writeRef);
            updateNodeField(d, tree.id, node.path, 'side', exact.childSide === 2 ? undefined : exact.childSide);
        });
        toast.success(`Связь «${exact.linkage.id}» подобрана`, `Сторона узла: ${exact.childSide}.`);
    };

    const applyEntity = (value: string) => {
        if (isRoot) commit((d) => updateRootEntity(d, tree.id, value));
        else set('entity', value);
        toast.success('Сущность узла обновлена');
    };

    const requestEntity = (value: string | null) => {
        if (!value) return;
        const cur = isRoot ? tree.hierarchy?.entity : node.entityRef;
        if (value === cur) return;
        if (node.children.length) { setPendingEntity(value); return; }
        applyEntity(value);
    };

    const move = (dir: -1 | 1) => {
        const target = node.index + dir;
        if (target < 0 || target >= siblingCount) return;
        let ok = false;
        commit((d) => { ok = reorderNode(d, tree.id, node.path, dir); });
        if (ok) onSelect([...node.path.slice(0, -1), target].join('/'));
    };

    const problems = [
        ...(node.entityExists ? [] : [{ severity: 'error' as const, message: `Сущность «${node.entityRef}» не найдена` }]),
        ...(!isRoot && !node.linkage ? [{ severity: 'error' as const, message: `Связь «${node.linkageRef}» не найдена ни в схеме, ни в модели` }] : []),
        ...(!isRoot && node.linkage?.undirected ? [{ severity: 'error' as const, message: 'Ненаправленная связь в дереве не поддерживается' }] : []),
        ...(!isRoot && node.linkage && !node.linkage.undirected && !node.matched
            ? [{
                severity: 'error' as const,
                message: node.matchedViaInheritance
                    ? 'Стороны совпадают только через наследование — в деревьях нужно точное совпадение'
                    : `Сторона ${node.parentSide} связи не совпадает с родителем «${node.parentEntityName}»`,
            }] : []),
    ];

    const linkTitle = node.linkage
        ? [
            node.linkage.fqid,
            node.linkage.name,
            `Тип: ${node.linkage.type}${node.linkage.undirected ? ' · ненаправленная' : ''}`,
            node.linkage.external ? `Домен: ${node.linkage.domainId}` : null,
        ].filter(Boolean).join('\n')
        : `Связь «${node.linkageRef || '—'}» не найдена ни в схеме домена, ни в модели инсталляции`;

    const fromTitle = [
        'Родительский узел',
        node.parentEntityName,
        node.parentEntityFqid ?? '—',
        `Сторона связи: ${node.parentSide}`,
    ].join('\n');

    const toTitle = [
        'Текущий узел дерева',
        node.entityName,
        node.entityFqid || '—',
        `Сторона связи: ${node.childSide}`,
    ].join('\n');

    return (
        <div className="ent-inspector__inner">
            <header className="ent-inspector__head ent-inspector__head--row">
                <div className="ent-inspector__title">
                    <span className="ent-inspector__id">{node.entityName}</span>
                </div>
                <button className="ent-iconbtn" style={{ marginLeft: 'auto' }} title="Закрыть панель" onClick={onClose}>×</button>
            </header>

            <div className="ent-inspector__body ent-scroll">
                {chain.length > 1 && (
                    <nav className="trn-crumbs" aria-label="Путь от корня">
                        {chain.map((c, i) => (
                            <span key={c.key} className="trn-crumbs__item">
                                {i > 0 && <span className="trn-crumbs__sep" aria-hidden="true">›</span>}
                                <button
                                    type="button"
                                    className={cx('trn-crumbs__btn', c.key === node.key && 'trn-crumbs__btn--on')}
                                    onClick={() => onSelect(c.key)}
                                    title={`${c.entityName}\n${c.entityFqid}`}
                                >{c.entityName}</button>
                            </span>
                        ))}
                    </nav>
                )}

                {isRoot ? (
                    <div className="trn-xcard trn-xcard--root">
                        <span className="trn-xcard__glyph trn-xcard__glyph--root" aria-hidden="true">⌸</span>
                        <div className="trn-xcard__rootbody">
                            <span className="trn-xcard__rootrole">Начальная точка обхода</span>
                            <span className="trn-xcard__rootname" title={`${node.entityName}\n${node.entityFqid || '—'}`}>
                                {node.entityName}
                            </span>
                            <code className="trn-xcard__rootid">{node.entityFqid || '—'}</code>
                        </div>
                    </div>
                ) : (
                    <div className={cx(
                        'trn-xcard',
                        !node.linkage && 'trn-xcard--bad',
                        node.linkage && !node.matched && 'trn-xcard--warn',
                    )}>
                        <div className="trn-xcard__head" title={linkTitle}>
                            <span className="trn-xcard__glyph" aria-hidden="true">{node.linkage ? '⇄' : '⚠'}</span>
                            <span className="trn-xcard__link">
                                <code className="trn-xcard__linkid">{node.linkageRef || '—'}</code>
                                {node.linkage?.name && node.linkage.name !== node.linkageRef && (
                                    <span className="trn-xcard__linkname">{node.linkage.name}</span>
                                )}
                            </span>
                            {node.linkage?.external && (
                                <span className="trn-xcard__ext" title={`Связь домена ${node.linkage.domainId}`}>↗</span>
                            )}
                            <span className="trn-xcard__type">
                                {node.linkage ? node.linkage.type.replace('_', '–') : 'нет связи'}
                            </span>
                        </div>

                        <div className="trn-xcard__sides">
                            <div className="trn-xside" title={fromTitle}>
                                <span className="trn-xside__badge">S{node.parentSide}</span>
                                <span className="trn-xside__role">родитель</span>
                                <span className="trn-xside__name">{node.parentEntityName}</span>
                            </div>
                            <div className="trn-xcard__flow" aria-hidden="true">↓</div>
                            <div className="trn-xside trn-xside--to" title={toTitle}>
                                <span className="trn-xside__badge trn-xside__badge--to">S{node.childSide}</span>
                                <span className="trn-xside__role">этот узел</span>
                                <span className="trn-xside__name">{node.entityName}</span>
                            </div>
                        </div>

                        {node.linkage && !node.matched && (
                            <div className="trn-xcard__note">
                                {node.matchedViaInheritance
                                    ? 'Совпадение только через наследование — деревья требуют точной стороны'
                                    : 'Стороны связи не совпадают с узлами дерева — подберите связь или сторону'}
                            </div>
                        )}
                    </div>
                )}

                {problems.length > 0 && <IssueList issues={problems} />}

                <FormSection title="Сущность узла" icon="⌸">
                    <Field
                        label="Сущность"
                        help={isRoot
                            ? 'Сущность верхнего уровня. Смена корня делает дочерние переходы недостижимыми.'
                            : 'Должна точно совпадать со стороной связи, на которой находится этот узел.'}
                    >
                        <EntitySelect
                            value={(isRoot ? tree.hierarchy?.entity : node.entityRef) || null}
                            onChange={requestEntity}
                            allowOtherDomains={false}
                            placeholder="— выберите сущность —"
                        />
                        <div className="ent-hint">
                            <code>{node.entityFqid || '—'}</code>
                            {node.entityKind !== 'regular' && ` · вид: ${node.entityKind}`}
                        </div>
                    </Field>
                </FormSection>

                {!isRoot && (
                    <FormSection
                        title="Переход от родителя"
                        icon="⇄"
                        extra={(
                            <button
                                className="ent-linkbtn"
                                disabled={!between.length}
                                title="Подобрать связь между родителем и этим узлом"
                                onClick={autoPick}
                            >⚡ Подобрать</button>
                        )}
                    >
                        <div className="ent-grid ent-grid--1">
                            <Field label="Связь" help="Доступны направленные связи, у которых одна сторона совпадает с родительской сущностью. Ненаправленные связи в деревьях запрещены.">
                                <TreeHopPicker
                                    parentFqid={node.parentEntityFqid ?? ''}
                                    value={node.linkageRef}
                                    childSide={node.childSide}
                                    onPick={(ref, side, target) => {
                                        commit((d) => {
                                            updateNodeField(d, tree.id, node.path, 'linkage', ref);
                                            updateNodeField(d, tree.id, node.path, 'side', side === 2 ? undefined : side);
                                            if (!node.entityRef && target) updateNodeField(d, tree.id, node.path, 'entity', shortRef(target));
                                        });
                                    }}
                                />
                                {node.linkage && <div className="ent-hint"><code>{node.linkage.fqid}</code></div>}
                            </Field>

                            <Field label="Сторона этого узла" help="Сторона связи, на которой находится ТЕКУЩАЯ сущность. По умолчанию 2 — родитель на стороне 1.">
                                <Segmented
                                    className="ent-seg--wide"
                                    active={node.sideExplicit ? String(node.childSide) : 'auto'}
                                    onChange={(k) => set('side', k === 'auto' ? undefined : Number(k))}
                                    tabs={[
                                        { key: 'auto', label: 'Авто (2)', title: 'Родитель на стороне 1, узел на стороне 2' },
                                        { key: '1', label: 'Сторона 1', title: node.linkage ? shortRef(node.linkage.side1Fqid) : 'Сторона 1' },
                                        { key: '2', label: 'Сторона 2', title: node.linkage ? shortRef(node.linkage.side2Fqid) : 'Сторона 2' },
                                    ]}
                                />
                            </Field>
                        </div>
                    </FormSection>
                )}

                <FormSection
                    title="Ограничения"
                    icon="⚖"
                    hint="maxInstances — сколько объектов сущности в узле; maxChildren — сколько дочерних узлов у одного родителя."
                >
                    <div className="ent-grid">
                        <Field label="maxInstances" help="Целое ≥ 1. Для одной сущности задаётся только в одном узле дерева.">
                            <NumField value={node.maxInstances} placeholder="без ограничения" onCommit={(v) => set('maxInstances', v)} />
                        </Field>
                        <Field label="maxChildren" help="Целое ≥ 1. Ограничивает число дочерних узлов через указанную связь.">
                            <NumField value={node.maxChildren} placeholder="без ограничения" onCommit={(v) => set('maxChildren', v)} />
                        </Field>
                    </div>
                </FormSection>

                <FormSection title="Действия" icon="⚙">
                    <div className="trn-actgrid">
                        <button className="ent-btn ent-btn--sm" onClick={() => onAddChild(node)}>+ Дочерний узел</button>
                        {!isRoot && (
                            <>
                                {(siblingCount > 1) && (
                                    <>
                                        <button
                                            className="ent-btn ent-btn--sm"
                                            disabled={node.index === 0}
                                            title="Поднять среди соседних узлов"
                                            onClick={() => move(-1)}
                                        >↑ Выше</button>
                                        <button
                                            className="ent-btn ent-btn--sm"
                                            disabled={node.index >= siblingCount - 1}
                                            title="Опустить среди соседних узлов"
                                            onClick={() => move(1)}
                                        >↓ Ниже</button>
                                    </>

                                )}
                                <button
                                    className="ent-btn ent-btn--sm"
                                    onClick={() => {
                                        let next: number[] | null = null;
                                        commit((d) => { next = duplicateSubtree(d, tree.id, node.path); });
                                        if (next) { onSelect((next as number[]).join('/')); toast.success('Ветка продублирована'); }
                                    }}
                                >⧉ Дублировать</button>
                                <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => setPendingDelete(true)}>
                                    × Удалить ветку
                                </button>
                            </>
                        )}
                    </div>
                    {isRoot && <div className="ent-hint">Корневой узел удалить нельзя — удалите дерево целиком.</div>}
                </FormSection>
            </div>

            <footer className="ent-inspector__foot">
                <span className="ent-inspector__foot-hint"><Kbd>Esc</Kbd> снять выбор · <Kbd>←</Kbd><Kbd>→</Kbd> ветки</span>
            </footer>

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить узел «${node.entityName}»?`}
                description={
                    <div className="ent">
                        <p>Ветка будет удалена вместе со всеми дочерними узлами ({node.leafCount} листьев).</p>
                        <p className="ent-hint">Представления, ссылающиеся на дерево, потеряют эти уровни. Отмена — ↶.</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => removeNode(d, tree.id, node.path));
                    setPendingDelete(false);
                    onDeleted();
                    toast.success('Ветка удалена', 'Отмена — Ctrl+Z.');
                }}
            />

            <ConfirmDialog
                open={!!pendingEntity}
                title="Сменить сущность узла?"
                confirmLabel="Сменить"
                description={
                    <div className="ent">
                        <p>
                            У узла {node.children.length} дочерних переходов, построенных от «{node.entityName}».
                            После смены сущности они станут недостижимыми.
                        </p>
                        <p className="ent-hint">Проверьте связи дочерних узлов. Отмена — ↶.</p>
                    </div>
                }
                onCancel={() => setPendingEntity(null)}
                onConfirm={() => { if (pendingEntity) applyEntity(pendingEntity); setPendingEntity(null); }}
            />
        </div>
    );
};

const TreeHopPicker: FC<{
    parentFqid: string;
    value: string;
    childSide: 1 | 2;
    onPick: (writeRef: string, childSide: 1 | 2, targetFqid: string) => void;
}> = ({ parentFqid, value, childSide, onPick }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [showInherited, setShowInherited] = useState(false);
    const anchorRef = useRef<HTMLButtonElement | null>(null);
    const sq = parseSearchQuery(query);

    const all = useMemo(() => availableTreeHops(schema, modelIndex, parentFqid), [schema, modelIndex, parentFqid]);
    const inheritedCount = all.filter((h) => h.inherited).length;
    const filtered = useMemo(() => all.filter((h) => {
        if (!showInherited && h.inherited) return false;
        if (!sq.active) return true;
        if (sq.idOnly) return h.linkage.id.toLowerCase().includes(sq.text);
        return h.linkage.id.toLowerCase().includes(sq.text)
            || h.linkage.name.toLowerCase().includes(sq.text)
            || h.linkage.domainId.toLowerCase().includes(sq.text)
            || h.targetName.toLowerCase().includes(sq.text);
    }), [all, sq, showInherited]);

    const current = all.find((h) => h.writeRef === value && h.childSide === childSide)
        ?? all.find((h) => h.writeRef === value);
    const unknown = !!value && !current;

    return (
        <div className="dtp">
            <button
                ref={anchorRef}
                type="button"
                className={cx('dtp__trigger', 'dtp__trigger--stack', open && 'dtp__trigger--open', unknown && 'dtp__trigger--invalid')}
                onClick={() => setOpen((v) => !v)}
                title={current ? `${current.linkage.fqid}\nСторона узла: ${current.childSide}` : undefined}
            >
                <span className="dtp__glyph">{current ? current.linkage.type.replace('_', '–') : '⚠'}</span>
                <span className="dtp__stack">
                    <span className="dtp__value">{current ? (current.linkage.name || current.linkage.id) : (value || '— выберите связь —')}</span>
                    <span className="dtp__sub">
                        {current ? `${current.linkage.fqid} · → ${current.targetName}` : 'направленная связь от родительской сущности'}
                    </span>
                </span>
                <span className="dtp__arrow">{open ? '▴' : '▾'}</span>
            </button>

            <AnchoredLayer
                open={open}
                anchorRef={anchorRef}
                onClose={() => setOpen(false)}
                minWidth={360}
                maxWidth={480}
                preferredHeight={420}
                role="dialog"
                ariaLabel="Связь узла дерева"
            >
                <div className="dcs-head">
                    <span className="dcs-head__title">Направленные переходы</span>
                    <span className="dcs-head__count">{filtered.length}</span>
                    {inheritedCount > 0 && (
                        <button
                            type="button"
                            className={cx('trn-hopfilter', showInherited && 'trn-hopfilter--on')}
                            onClick={() => setShowInherited((v) => !v)}
                            title="Связи, совпадающие через наследование — в деревьях это ошибка"
                        >наследуемые</button>
                    )}
                    <button type="button" className="dcs-head__close" onClick={() => setOpen(false)}>×</button>
                </div>
                <div className="dcs-search">
                    <svg className="dcs-search__svg" viewBox="0 0 20 20" aria-hidden="true">
                        <circle cx="8.6" cy="8.6" r="5.6" /><path d="M12.9 12.9 L17.4 17.4" />
                    </svg>
                    <input
                        data-layer-autofocus
                        className="dcs-search__input"
                        placeholder="Поиск связи, домена или сущности… (# — только ID)"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setOpen(false); }}
                    />
                </div>
                <div className="dcs-list" role="listbox">
                    {filtered.length === 0 && <div className="dcs-empty">Нет направленных связей из этой сущности</div>}
                    {filtered.map((h) => {
                        const selected = h.writeRef === value && h.childSide === childSide;
                        return (
                            <div
                                key={`${h.linkage.fqid}:${h.childSide}`}
                                role="option"
                                aria-selected={selected}
                                className={cx('dcs-opt', selected && 'dcs-opt--selected')}
                                title={`${h.linkage.fqid}\n${h.linkage.name}\nСторона узла: ${h.childSide}`}
                                onPointerDown={(e) => {
                                    e.preventDefault(); e.stopPropagation();
                                    onPick(h.writeRef, h.childSide, h.targetFqid);
                                    setOpen(false);
                                }}
                            >
                                <span className="dcs-opt__check">{selected ? '✓' : ''}</span>
                                <span className="dtp__optglyph">{h.linkage.type.replace('_', '–')}</span>
                                <span className="dcs-opt__body dcs-opt__body--stack">
                                    <span className="dcs-opt__name">
                                        <Highlight text={h.linkage.name || h.linkage.id} query={sq.text} />
                                        <span className="dtp__opttarget">→ <Highlight text={h.targetName} query={sq.text} /></span>
                                    </span>
                                    {h.linkage.name && (
                                        <span className="dcs-opt__id dcs-opt__id--block">
                                            {h.linkage.external ? `${h.linkage.domainId}/` : ''}
                                            <Highlight text={h.linkage.id} query={sq.text} />
                                        </span>
                                    )}
                                </span>
                                <span className="dcs-opt__flag">сторона {h.childSide}</span>
                                {h.inherited && <span className="dcs-opt__flag dcs-opt__flag--warn">⚠</span>}
                                {h.linkage.external && <span className="dcs-opt__flag dcs-opt__flag--ext">↗</span>}
                            </div>
                        );
                    })}
                </div>
                <div className="dcs-foot">
                    <span>Сторона узла проставляется автоматически · ненаправленные связи скрыты</span>
                </div>
            </AnchoredLayer>
        </div>
    );
};
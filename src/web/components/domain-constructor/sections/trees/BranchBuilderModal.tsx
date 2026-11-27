import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { matchesQuery, parseSearchQuery } from '../../ui/search';
import { cx, EmptyState, Field, SearchField, Switch } from '../entities/ui';
import { appendBranch, type NewNodeData } from './trees-handlers';
import {
    availableTreeHops, entityInfo, fqidOf, shortRef, type NodePath,
} from './tree-model';

interface Step extends NewNodeData { label: string; targetName: string }

interface Props {
    open: boolean;
    treeId: string;
    parentPath: NodePath;
    startEntity: string;
    onClose: () => void;
    onBuilt?: (path: NodePath) => void;
}

export const BranchBuilderModal: FC<Props> = ({
    open, treeId, parentPath, startEntity, onClose, onBuilt,
}) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const [steps, setSteps] = useState<Step[]>([]);
    const [query, setQuery] = useState('');
    const [exactOnly, setExactOnly] = useState(true);
    const [withLimits, setWithLimits] = useState(false);

    useEffect(() => {
        if (!open) return;
        setSteps([]); setQuery(''); setExactOnly(true); setWithLimits(false);
    }, [open, parentPath.join('/'), startEntity]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const currentFqid = steps.length
        ? fqidOf(schema, steps[steps.length - 1].entity)
        : fqidOf(schema, startEntity);
    const currentName = entityInfo(schema, modelIndex, currentFqid).name;
    const sq = parseSearchQuery(query);

    const hops = useMemo(() => availableTreeHops(schema, modelIndex, currentFqid).filter((h) => {
        if (exactOnly && h.inherited) return false;
        if (!sq.active) return true;
        if (sq.idOnly) return h.linkage.id.toLowerCase().includes(sq.text);
        return matchesQuery(sq, {
            id: h.linkage.id,
            names: [h.linkage.name, h.linkage.domainId, h.targetName],
        });
    }), [schema, modelIndex, currentFqid, sq, exactOnly]);

    const inheritedCount = useMemo(
        () => availableTreeHops(schema, modelIndex, currentFqid).filter((h) => h.inherited).length,
        [schema, modelIndex, currentFqid],
    );

    if (!open) return null;

    const build = () => {
        if (!steps.length) return;
        let res = { created: 0, lastPath: null as NodePath | null };
        commit((d) => {
            res = appendBranch(d, treeId, parentPath, steps.map((s) => ({
                entity: s.entity,
                linkage: s.linkage,
                side: s.side,
                ...(withLimits ? { maxChildren: 100 } : {}),
            })));
        });
        toast.success(`Узлов добавлено: ${res.created}`, 'Стороны связей подобраны автоматически.');
        if (res.lastPath) onBuilt?.(res.lastPath);
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--xl trn-builder" onClick={(e) => e.stopPropagation()}>
                <header className="ent-tpl__head">
                    <div>
                        <h3 className="ent-modal__title" style={{ margin: 0 }}>Сборка ветки дерева</h3>
                        <div className="ent-hint">
                            Каждый шаг добавляет дочерний узел. Сторона связи и сущность потомка
                            подставляются автоматически так, чтобы стороны точно совпали с родителем.
                        </div>
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                <div className="trn-builder__path">
                    <span className="trn-builder__node trn-builder__node--root">
                        {entityInfo(schema, modelIndex, fqidOf(schema, startEntity)).name}
                    </span>
                    {steps.map((s, i) => (
                        <span key={i} className="trn-builder__hop">
                            <span className="trn-builder__arrow" title={`${s.linkage} · сторона ${s.side}`}>
                                ↳ {s.label}
                            </span>
                            <span className="trn-builder__node">{s.targetName}</span>
                        </span>
                    ))}
                    {steps.length > 0 && (
                        <button className="ent-btn ent-btn--sm" onClick={() => setSteps((p) => p.slice(0, -1))}>
                            ↶ Отменить шаг
                        </button>
                    )}
                </div>

                <div className="trn-builder__body">
                    <div className="trn-builder__pick">
                        <div className="trn-builder__pickhead">
                            <span className="ent-label">Уровень {steps.length + 1} · родитель</span>
                            <b className="trn-builder__current">{currentName}</b>
                            <span className="ent-pill">{hops.length} переходов</span>
                            <div className="ent-toolbar__spacer" />
                            {inheritedCount > 0 && (
                                <button
                                    className={cx('trn-hopfilter', !exactOnly && 'trn-hopfilter--on')}
                                    onClick={() => setExactOnly((v) => !v)}
                                    title="Показать связи, совпадающие только через наследование (в деревьях это ошибка валидации)"
                                >наследуемые ({inheritedCount})</button>
                            )}
                        </div>
                        <SearchField value={query} onChange={setQuery} placeholder="Поиск связи или сущности…" allowIdOnly />
                        <div className="trn-builder__hops ent-scroll">
                            {hops.length === 0 && (
                                <EmptyState
                                    icon="⌸"
                                    title="Нет доступных переходов"
                                    hint={`Из «${currentName}» нет направленных связей с точным совпадением стороны. Завершите ветку или включите показ наследуемых.`}
                                />
                            )}
                            {hops.map((h) => (
                                <button
                                    key={`${h.linkage.fqid}:${h.childSide}`}
                                    type="button"
                                    className={cx('trn-hopcard', h.inherited && 'trn-hopcard--warn')}
                                    onClick={() => setSteps((prev) => [...prev, {
                                        entity: h.linkage.external || h.targetFqid.startsWith(`${schema.metadata.id.toLowerCase()}/`)
                                            ? shortRef(h.targetFqid) : h.targetFqid,
                                        linkage: h.writeRef,
                                        side: h.childSide,
                                        label: h.linkage.nameFrom[h.childSide === 1 ? 'side1' : 'side2'] || h.linkage.name,
                                        targetName: h.targetName,
                                    }])}
                                >
                                    <span className="trn-hopcard__type">{h.linkage.type.replace('_', '–')}</span>
                                    <span className="trn-hopcard__main">
                                        <span className="trn-hopcard__name">{h.linkage.name}</span>
                                        <code className="trn-hopcard__id">
                                            {h.linkage.external ? `${h.linkage.domainId}/` : ''}{h.linkage.id}
                                        </code>
                                    </span>
                                    <span className="trn-hopcard__target">
                                        ↳ {h.targetName}
                                        <span className="ent-pill">сторона {h.childSide}</span>
                                        {h.inherited && <span className="ent-pill ent-pill--warn">наследуется</span>}
                                        {h.linkage.external && <span className="ent-pill ent-pill--accent">↗</span>}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <aside className="trn-builder__side">
                        <Field label="Ограничения узлов" full>
                            <Switch
                                checked={withLimits}
                                onChange={setWithLimits}
                                label="Задать maxChildren = 100 создаваемым узлам"
                            />
                        </Field>
                        <div className="trn-builder__summary">
                            <div className="ent-label">Итоговая ветка</div>
                            <div className="trn-builder__chain">
                                {shortRef(startEntity)}
                                {steps.map((s, i) => <span key={i}> ↳ {shortRef(s.entity)}</span>)}
                            </div>
                            <div className="ent-hint">
                                {steps.length === 0
                                    ? 'Выберите хотя бы один переход.'
                                    : `Будет создано узлов: ${steps.length}. Стороны связей проставятся автоматически.`}
                            </div>
                        </div>
                    </aside>
                </div>

                <footer className="ent-modal__actions">
                    <span className="ent-hint">Шагов: {steps.length}</span>
                    <span style={{ flex: 1 }} />
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className={cx('ent-btn', 'ent-btn--primary')} disabled={!steps.length} onClick={build}>
                        Создать ветку{steps.length ? ` (${steps.length})` : ''}
                    </button>
                </footer>
            </div>
        </div>
    );
};
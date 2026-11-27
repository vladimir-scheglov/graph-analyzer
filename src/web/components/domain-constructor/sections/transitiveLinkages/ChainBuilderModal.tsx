import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { matchesQuery, parseSearchQuery } from '../../ui/search';
import { cx, EmptyState, Field, SearchField, Segmented, Switch } from '../entities/ui';
import { appendChain } from './transitiveLinkages-handlers';
import {
    availableHops, entityInfo, entityName, fqidOf, SEARCH_MODES, shortRef, type SearchMode,
} from './transitive-model';

interface Step { ref: string; side: 1 | 2; target: string; label: string; external: boolean }

interface Props {
    open: boolean;
    treeId: string;
    rootEntity: string;
    parentJoinId: string | null;
    startEntity: string;
    onClose: () => void;
    onBuilt?: (firstId: string) => void;
}

export const ChainBuilderModal: FC<Props> = ({
    open, treeId, rootEntity, parentJoinId, startEntity, onClose, onBuilt,
}) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const [steps, setSteps] = useState<Step[]>([]);
    const [query, setQuery] = useState('');
    const [withSearch, setWithSearch] = useState(true);
    const [mode, setMode] = useState<SearchMode>('both');
    const [onlyLocal, setOnlyLocal] = useState(false);

    useEffect(() => {
        if (!open) return;
        setSteps([]); setQuery(''); setWithSearch(true); setMode('both'); setOnlyLocal(false);
    }, [open, parentJoinId, startEntity]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const currentFqid = steps.length ? steps[steps.length - 1].target : fqidOf(schema, startEntity);
    const currentName = entityName(schema, modelIndex, currentFqid);
    const sq = parseSearchQuery(query);

    const hops = useMemo(() => availableHops(schema, modelIndex, currentFqid).filter((h) => {
        if (onlyLocal && h.linkage.external) return false;
        if (!sq.active) return true;
        if (sq.idOnly) return h.linkage.id.toLowerCase().includes(sq.text);
        return matchesQuery(sq, {
            id: h.linkage.id,
            names: [h.linkage.name, h.linkage.domainId, h.targetName],
        });
    }), [schema, modelIndex, currentFqid, sq, onlyLocal]);

    if (!open) return null;

    const build = () => {
        if (!steps.length) return;
        let res = { created: 0, firstId: null as string | null };
        commit((d) => {
            res = appendChain(
                d, treeId, parentJoinId,
                steps.map((s) => ({ linkage: s.ref, side: s.side })),
                withSearch ? mode : null,
            );
        });
        toast.success(`Звеньев добавлено: ${res.created}`, withSearch ? `Поиск включён (${mode})` : undefined);
        if (res.firstId) onBuilt?.(res.firstId);
        onClose();
    };

    const rootInfo = entityInfo(schema, modelIndex, fqidOf(schema, rootEntity));

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--xl trn-builder" onClick={(e) => e.stopPropagation()}>
                <header className="ent-tpl__head">
                    <div>
                        <h3 className="ent-modal__title" style={{ margin: 0 }}>Сборка цепочки связей</h3>
                        <div className="ent-hint">
                            Каждый шаг — переход по связи к следующей сущности. Доступны связи текущего домена
                            и связи из модели инсталляции, достижимые с учётом наследования.
                        </div>
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                <div className="trn-builder__path">
                    <span className="trn-builder__node trn-builder__node--root">{rootInfo.name}</span>
                    {parentJoinId && <span className="trn-builder__arrow">↳ {parentJoinId}</span>}
                    {steps.map((s, i) => (
                        <span key={i} className="trn-builder__hop">
                            <span className="trn-builder__arrow" title={`${s.ref} · сторона ${s.side}`}>
                                → {s.label}{s.external && ' ↗'}
                            </span>
                            <span className="trn-builder__node">{entityName(schema, modelIndex, s.target)}</span>
                        </span>
                    ))}
                    {steps.length > 0 && (
                        <button className="ent-btn ent-btn--sm" onClick={() => setSteps((p) => p.slice(0, -1))}>↶ Отменить шаг</button>
                    )}
                </div>

                <div className="trn-builder__body">
                    <div className="trn-builder__pick">
                        <div className="trn-builder__pickhead">
                            <span className="ent-label">Шаг {steps.length + 1} · из</span>
                            <b className="trn-builder__current">{currentName}</b>
                            <span className="ent-pill">{hops.length} вариантов</span>
                            <div className="ent-toolbar__spacer" />
                            <button
                                className={cx('trn-hopfilter', onlyLocal && 'trn-hopfilter--on')}
                                onClick={() => setOnlyLocal((v) => !v)}
                                title="Скрыть связи других доменов"
                            >только свои</button>
                        </div>
                        <SearchField value={query} onChange={setQuery} placeholder="Поиск связи, домена или сущности…" allowIdOnly />
                        <div className="trn-builder__hops ent-scroll">
                            {hops.length === 0 && (
                                <EmptyState
                                    icon="⇄"
                                    title="Нет доступных связей"
                                    hint={`Из сущности «${currentName}» больше некуда переходить. Завершите цепочку или отмените шаг.`}
                                />
                            )}
                            {hops.map((h) => (
                                <button
                                    key={`${h.linkage.fqid}:${h.side}`}
                                    type="button"
                                    className="trn-hopcard"
                                    onClick={() => setSteps((prev) => [...prev, {
                                        ref: h.writeRef,
                                        side: h.side,
                                        target: h.targetFqid,
                                        label: h.linkage.nameFrom[h.side === 1 ? 'side1' : 'side2'] || h.linkage.name,
                                        external: h.linkage.external,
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
                                        → {h.targetName}
                                        {h.symmetric && <span className="ent-pill ent-pill--warn">сторона {h.side}</span>}
                                        {h.linkage.external && <span className="ent-pill ent-pill--accent">↗</span>}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <aside className="trn-builder__side">
                        <Field label="Поиск по цепочке" full>
                            <Switch checked={withSearch} onChange={setWithSearch} label="Включить search у создаваемых звеньев" />
                        </Field>
                        {withSearch && (
                            <Field label="Режим поиска" full help="Определяет, какие атрибуты попадут в поисковый индекс звена.">
                                <Segmented
                                    className="ent-seg--wide"
                                    active={mode}
                                    onChange={(k) => setMode(k as SearchMode)}
                                    tabs={SEARCH_MODES.map((m) => ({ key: m.value, label: m.label, title: m.hint }))}
                                />
                            </Field>
                        )}
                        <div className="trn-builder__summary">
                            <div className="ent-label">Итоговая цепочка</div>
                            <div className="trn-builder__chain">
                                {shortRef(startEntity)}{steps.map((s, i) => <span key={i}> → {shortRef(s.target)}</span>)}
                            </div>
                            <div className="ent-hint">
                                {steps.length === 0
                                    ? 'Выберите хотя бы одно звено.'
                                    : `Будет создано звеньев: ${steps.length}. Идентификаторы сгенерируются автоматически.`}
                            </div>
                        </div>
                    </aside>
                </div>

                <footer className="ent-modal__actions">
                    <span className="ent-hint">Шагов: {steps.length}</span>
                    <span style={{ flex: 1 }} />
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className={cx('ent-btn', 'ent-btn--primary')} disabled={!steps.length} onClick={build}>
                        Создать цепочку{steps.length ? ` (${steps.length})` : ''}
                    </button>
                </footer>
            </div>
        </div>
    );
};
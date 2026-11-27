import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import type { TransitiveLinkageSchema } from '../../types';
import { cx, EmptyState, SearchField, TypeBadge } from '../entities/ui';
import { matchesQuery, parseSearchQuery } from '../../ui/search';
import { type ResolvedNode } from './transitive-model';
import {
    applyColumns, columnSources, columnsPreviewYaml, listViewOptions, planColumns,
} from './column-generator';

interface Props {
    open: boolean;
    tree: TransitiveLinkageSchema;
    node: ResolvedNode;
    onClose: () => void;
    onApplied?: (viewId: string) => void;
}

export const ColumnGeneratorModal: FC<Props> = ({ open, tree, node, onClose, onApplied }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const views = useMemo(() => listViewOptions(schema, tree.entity), [schema, tree.entity]);
    const sources = useMemo(() => columnSources(schema, modelIndex, node), [schema, modelIndex, node]);

    const [viewId, setViewId] = useState('');
    const [query, setQuery] = useState('');
    const [picked, setPicked] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!open) return;
        setViewId(views[0]?.id ?? '');
        setQuery('');
        setPicked(new Set(sources.filter((s) => s.origin === 'entity').slice(0, 4).map((s) => `${s.origin}:${s.id}`)));
    }, [open, node.id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const sq = parseSearchQuery(query);
    const filtered = useMemo(
        () => sources.filter((s) => matchesQuery(sq, { id: s.id, names: [s.name, s.dataType] })),
        [sources, sq],
    );

    const plan = useMemo(() => {
        if (!viewId) return [];
        const chosen = sources.filter((s) => picked.has(`${s.origin}:${s.id}`));
        return planColumns(schema, viewId, node, chosen);
    }, [schema, viewId, node, sources, picked]);

    const fresh = plan.filter((c) => !c.exists);

    if (!open) return null;

    const toggle = (key: string) => setPicked((prev) => {
        const n = new Set(prev);
        if (n.has(key)) n.delete(key); else n.add(key);
        return n;
    });

    const apply = () => {
        if (!viewId || !fresh.length) return;
        let added = 0;
        commit((d) => { added = applyColumns(d, viewId, fresh); });
        toast.success(`Колонок добавлено: ${added}`, `Представление ${viewId} · join: ${node.id}`);
        onApplied?.(viewId);
        onClose();
    };

    const grouped = (['entity', 'linkage'] as const)
        .map((origin) => ({ origin, list: filtered.filter((s) => s.origin === origin) }))
        .filter((g) => g.list.length);

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--xl ent-tpl" onClick={(e) => e.stopPropagation()}>
                <header className="ent-tpl__head">
                    <div>
                        <h3 className="ent-modal__title" style={{ margin: 0 }}>Колонки из звена «{node.id}»</h3>
                        <div className="ent-hint">
                            Атрибуты целевой сущности и связи превращаются в колонки списка с полем
                            {' '}<code>join: {node.id}</code>. Существующие пары «join + атрибут» пропускаются.
                        </div>
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                {views.length === 0 ? (
                    <EmptyState
                        icon="▤"
                        title="Нет подходящих представлений"
                        hint={`Цепочка применима в списочных представлениях с источником «${tree.entity}». Создайте такое представление в разделе «Представления».`}
                    />
                ) : (
                    <div className="ent-tpl__body trn-cols">
                        <aside className="ent-tpl__catalog ent-scroll">
                            <div className="trn-cols__view">
                                <label className="ent-label">Представление</label>
                                <select className="ent-select" value={viewId} onChange={(e) => setViewId(e.target.value)}>
                                    {views.map((v) => (
                                        <option key={v.id} value={v.id}>{v.label} · {v.columns} колонок</option>
                                    ))}
                                </select>
                            </div>
                            <SearchField value={query} onChange={setQuery} placeholder="Поиск атрибута…" allowIdOnly />
                            <div className="trn-cols__groups">
                                {grouped.map((g) => (
                                    <div key={g.origin} className="trn-cols__group">
                                        <div className="ent-label">
                                            {g.origin === 'entity' ? `Сущность · ${node.targetName}` : 'Атрибуты связи'}
                                        </div>
                                        {g.list.map((s) => {
                                            const key = `${s.origin}:${s.id}`;
                                            const planned = plan.find((p) => p.key === key);
                                            return (
                                                <label key={key} className={cx('trn-cols__item', picked.has(key) && 'trn-cols__item--on')}>
                                                    <input
                                                        type="checkbox"
                                                        className="ent-check"
                                                        checked={picked.has(key)}
                                                        onChange={() => toggle(key)}
                                                    />
                                                    <TypeBadge type={s.dataType} compact />
                                                    <span className="trn-cols__name">
                                                        <span>{s.name || s.id}</span>
                                                        <code>{s.id}</code>
                                                    </span>
                                                    {planned?.exists && <span className="ent-pill ent-pill--warn">уже есть</span>}
                                                </label>
                                            );
                                        })}
                                    </div>
                                ))}
                                {grouped.length === 0 && <div className="ent-hint">Ничего не найдено.</div>}
                            </div>
                        </aside>

                        <section className="ent-tpl__preview trn-cols__preview">
                            <div className="ent-label">Будет добавлено колонок: {fresh.length}</div>
                            {fresh.length === 0 ? (
                                <div className="ent-hint">Выберите атрибуты слева. Уже существующие колонки не дублируются.</div>
                            ) : (
                                <>
                                    <div className="trn-cols__list ent-scroll">
                                        {fresh.map((c) => (
                                            <div key={c.key} className="trn-cols__row">
                                                <TypeBadge type={c.dataType} compact />
                                                <span className="trn-cols__rowmain">
                                                    <span className="trn-cols__rowlabel">{c.label}</span>
                                                    <code className="trn-cols__rowid">{c.id}</code>
                                                </span>
                                                <span className="ent-pill">{c.origin === 'entity' ? 'сущность' : 'связь'}</span>
                                            </div>
                                        ))}
                                    </div>
                                    <pre className="trn-cols__yaml ent-scroll">{columnsPreviewYaml(fresh)}</pre>
                                </>
                            )}
                        </section>
                    </div>
                )}

                <footer className="ent-modal__actions">
                    <span className="ent-hint">
                        {plan.length - fresh.length > 0 && `Пропущено существующих: ${plan.length - fresh.length}. `}
                        Целевое представление: {viewId || '—'}
                    </span>
                    <span style={{ flex: 1 }} />
                    {viewId && (
                        <button
                            className="ent-btn"
                            onClick={() => { select(`view:${viewId}`); setActiveTab('views'); onClose(); }}
                        >Открыть представление</button>
                    )}
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!fresh.length} onClick={apply}>
                        Добавить {fresh.length ? `${fresh.length} колонок` : ''}
                    </button>
                </footer>
            </div>
        </div>
    );
};
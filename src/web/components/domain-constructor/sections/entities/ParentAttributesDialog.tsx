import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import type { EntitySchema } from '../../types';
import {
    overrideAttributeFromParent, pullAttributeAll,
} from './entity-handlers';
import { attrRequired } from './entity-utils';
import { diffAttributes } from './attribute-diff';
import { useParentChain } from './use-inherited-attributes';
import { cx, EmptyState, SearchField, TypeBadge } from './ui';

interface Props {
    open: boolean;
    entity: EntitySchema;
    onClose: () => void;
    onInspect: (attrId: string, tab: 'main' | 'inherit') => void;
    onOpenParent: (entityId: string) => void;
}

export const ParentAttributesDialog: FC<Props> = ({
    open, entity, onClose, onInspect, onOpenParent,
}) => {
    const commit = useEditorStore((s) => s.commit);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const chain = useParentChain(entity, modelIndex);

    const [level, setLevel] = useState(0);
    const [query, setQuery] = useState('');

    useEffect(() => {
        if (!open) return;
        setLevel(0); setQuery('');
    }, [open, entity.id]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const ownMap = useMemo(
        () => new Map(entity.attributes.map((a) => [a.id, a])),
        [entity.attributes],
    );

    const active = chain[Math.min(level, Math.max(0, chain.length - 1))];

    const rows = useMemo(() => {
        if (!active) return [];
        const q = query.trim().toLowerCase();
        return active.attributes
            .filter((a) => !q
                || a.id.toLowerCase().includes(q)
                || (a.name ?? '').toLowerCase().includes(q)
                || a.dataType.toLowerCase().includes(q))
            .map((attr) => {
                const own = ownMap.get(attr.id);
                return {
                    attr,
                    own,
                    fields: own ? diffAttributes(own, attr) : [],
                };
            });
    }, [active, query, ownMap]);

    const stats = useMemo(() => {
        if (!active) return { total: 0, overridden: 0, drifted: 0 };
        let overridden = 0; let drifted = 0;
        for (const a of active.attributes) {
            const own = ownMap.get(a.id);
            if (!own) continue;
            overridden++;
            if (diffAttributes(own, a).length > 0) drifted++;
        }
        return { total: active.attributes.length, overridden, drifted };
    }, [active, ownMap]);

    if (!open) return null;

    const override = (attrId: string) => {
        const attr = active?.attributes.find((a) => a.id === attrId);
        if (!attr || !active) return;
        let id: string | null = null;
        commit((d) => { id = overrideAttributeFromParent(d, entity.id, attr, active.fqid); });
        if (!id) { toast.warning('Атрибут уже переопределён'); return; }
        toast.success(`Атрибут «${id}» переопределён`, 'Теперь он принадлежит этой сущности. Отмена — Ctrl+Z.');
        onInspect(id, 'inherit');
        onClose();
    };

    const pull = (attrId: string) => {
        const attr = active?.attributes.find((a) => a.id === attrId);
        if (!attr || !active) return;
        commit((d) => { pullAttributeAll(d, entity.id, attrId, attr, active.fqid); });
        toast.success(`«${attrId}» выровнен по родителю`, 'Отмена — Ctrl+Z.');
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--xl ent-parent" onClick={(e) => e.stopPropagation()}>
                <header className="ent-tpl__head">
                    <div>
                        <h3 className="ent-modal__title" style={{ margin: 0 }}>Атрибуты родителя</h3>
                        <div className="ent-hint">
                            Полный набор полей родительской цепочки — без перехода к другой сущности.
                            Переопределённые поля сравниваются с текущей версией родителя.
                        </div>
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                {chain.length === 0 ? (
                    <EmptyState
                        icon="↳"
                        title="У сущности нет родителя"
                        hint="Задайте поле «Родитель» на вкладке «Обзор и настройки», чтобы наследовать атрибуты, правила и интерфейсы."
                    />
                ) : (
                    <>
                        <div className="ent-parent__chain">
                            <span className="ent-parent__self">{entity.name || entity.id}</span>
                            {chain.map((link, i) => (
                                <span key={link.fqid} className="ent-parent__link">
                                    <span className="ent-flow__arrow">↳</span>
                                    <button
                                        type="button"
                                        className={cx('ent-parent__chip', i === level && 'ent-parent__chip--on')}
                                        onClick={() => setLevel(i)}
                                        title={link.fqid}
                                    >
                                        {link.name}
                                        <span className="ent-parent__chipsrc">{link.source === 'draft' ? 'черновик' : 'модель'}</span>
                                    </button>
                                </span>
                            ))}
                        </div>

                        <div className="ent-parent__bar">
                            <SearchField value={query} onChange={setQuery} placeholder="Поиск по названию, ID, типу…" />
                            <span className="ent-pill ent-pill--accent">{stats.total} полей</span>
                            {stats.overridden > 0 && <span className="ent-pill ent-pill--override">↩ {stats.overridden} переопределено</span>}
                            {stats.drifted > 0 && <span className="ent-pill ent-pill--diff">⇄ {stats.drifted} с расхождениями</span>}
                            <span style={{ flex: 1 }} />
                            {active?.local && (
                                <button className="ent-btn ent-btn--sm" onClick={() => { onOpenParent(active.id); onClose(); }}>
                                    Открыть {active.id} →
                                </button>
                            )}
                        </div>

                        <div className="ent-parent__table ent-scroll">
                            <table className="ent-table">
                                <thead>
                                    <tr>
                                        <th>Название</th>
                                        <th style={{ width: 190 }}>ID</th>
                                        <th style={{ width: 130 }}>Тип</th>
                                        <th style={{ width: 78 }}>Флаги</th>
                                        <th style={{ width: 56 }}>Огр.</th>
                                        <th style={{ width: 150 }}>Состояние</th>
                                        <th style={{ width: 116 }} />
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.length === 0 && (
                                        <tr><td colSpan={7}><EmptyState icon="⌕" title="Ничего не найдено" /></td></tr>
                                    )}
                                    {rows.map(({ attr, own, fields }) => (
                                        <tr key={attr.id} className="ent-row">
                                            <td>{attr.name || <span className="ent-hint">—</span>}</td>
                                            <td><code className="ent-inline ent-inline--mono ent-inline--static">{attr.id}</code></td>
                                            <td><TypeBadge type={attr.dataType} /></td>
                                            <td>
                                                <div className="ent-flagcell">
                                                    {attrRequired(attr) && <span className="ent-flagchip ent-flagchip--on-req">REQ</span>}
                                                    {attr.readonly && <span className="ent-flagchip ent-flagchip--on-ro">RO</span>}
                                                </div>
                                            </td>
                                            <td>
                                                {(attr.constraints?.length ?? 0) > 0
                                                    ? <span className="ent-consbtn ent-consbtn--on">{attr.constraints!.length}</span>
                                                    : <span className="ent-hint">—</span>}
                                            </td>
                                            <td>
                                                {!own
                                                    ? <span className="ent-pill">унаследован</span>
                                                    : fields.length === 0
                                                        ? <span className="ent-pill ent-pill--override">↩ совпадает</span>
                                                        : (
                                                            <button
                                                                type="button"
                                                                className="ent-pill ent-pill--diff ent-pill--btn"
                                                                title={fields.map((f) => `${f.label}: ${f.ownText} → ${f.parentText}`).join('\n')}
                                                                onClick={() => onInspect(attr.id, 'inherit')}
                                                            >⇄ {fields.length} расхождений</button>
                                                        )}
                                            </td>
                                            <td>
                                                <div className="ent-row-actions">
                                                    {!own ? (
                                                        <button
                                                            className="ent-btn ent-btn--sm"
                                                            title="Создать собственную копию поля"
                                                            onClick={() => override(attr.id)}
                                                        >↙ Переопределить</button>
                                                    ) : (
                                                        <>
                                                            <button
                                                                className="ent-iconbtn"
                                                                title="Открыть расхождения"
                                                                onClick={() => { onInspect(attr.id, 'inherit'); onClose(); }}
                                                            >⇄</button>
                                                            <button
                                                                className="ent-iconbtn"
                                                                title="Подтянуть все значения родителя"
                                                                disabled={fields.length === 0}
                                                                onClick={() => pull(attr.id)}
                                                            >↓</button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}

                <footer className="ent-modal__actions">
                    <span className="ent-hint">
                        Родительские поля доступны в атрибутах сущности как унаследованные — их нельзя изменить здесь,
                        только переопределить локально.
                    </span>
                    <span style={{ flex: 1 }} />
                    <button className="ent-btn ent-btn--primary" onClick={onClose}>Готово</button>
                </footer>
            </div>
        </div>
    );
};
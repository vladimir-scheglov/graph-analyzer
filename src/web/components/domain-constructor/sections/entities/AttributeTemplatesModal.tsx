import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import type { EntitySchema } from '../../types';
import {
    ATTRIBUTE_TEMPLATES, applyTemplatePlan, planTemplates, type AttributeTemplate,
} from './attribute-templates';
import { constraintsFmt } from './attribute-diff';
import { useParentAttributeIndex } from './use-inherited-attributes';
import { cx, SearchField, TypeBadge } from './ui';

interface Props {
    open: boolean;
    entity: EntitySchema;
    onClose: () => void;
    onApplied?: (firstId: string) => void;
}

export const AttributeTemplatesModal: FC<Props> = ({ open, entity, onClose, onApplied }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const parentIndex = useParentAttributeIndex(entity, modelIndex);

    const [query, setQuery] = useState('');
    const [picked, setPicked] = useState<Set<string>>(new Set(['address']));
    const [prefix, setPrefix] = useState('');
    const [unchecked, setUnchecked] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!open) return;
        setQuery(''); setPrefix(''); setUnchecked(new Set());
        setPicked(new Set(['address']));
    }, [open, entity.id]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const catalog = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return ATTRIBUTE_TEMPLATES;
        return ATTRIBUTE_TEMPLATES.filter((t) =>
            t.title.toLowerCase().includes(q)
            || t.summary.toLowerCase().includes(q)
            || t.tags.join(' ').toLowerCase().includes(q)
            || t.attributes.some((a) => a.id.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)));
    }, [query]);

    const chosen: AttributeTemplate[] = useMemo(
        () => ATTRIBUTE_TEMPLATES.filter((t) => picked.has(t.id)),
        [picked],
    );

    const ownIds = useMemo(() => new Set(entity.attributes.map((a) => a.id)), [entity.attributes]);
    const parentIds = useMemo(() => new Set(parentIndex.keys()), [parentIndex]);
    const typeIds = useMemo(
        () => new Map(schema.dataTypes.map((d) => [d.id.toLowerCase(), d.kind])),
        [schema.dataTypes],
    );

    const plan = useMemo(
        () => planTemplates(chosen, { ownIds, parentIds, typeIds, prefix }),
        [chosen, ownIds, parentIds, typeIds, prefix],
    );

    const selected = useMemo(
        () => new Set(plan.attributes.filter((a) => !unchecked.has(a.key)).map((a) => a.key)),
        [plan, unchecked],
    );

    if (!open) return null;

    const toggleTemplate = (id: string) => setPicked((prev) => {
        const n = new Set(prev);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
    });

    const toggleRow = (key: string) => setUnchecked((prev) => {
        const n = new Set(prev);
        if (n.has(key)) n.delete(key); else n.add(key);
        return n;
    });

    const apply = () => {
        if (selected.size === 0) return;
        let res = { added: 0, createdTypes: 0, firstId: null as string | null };
        commit((d) => { res = applyTemplatePlan(d, entity.id, plan, selected); });
        toast.success(
            `Добавлено атрибутов: ${res.added}`,
            res.createdTypes > 0 ? `Создано пользовательских типов: ${res.createdTypes}` : 'Отмена — Ctrl+Z.',
        );
        if (res.firstId) onApplied?.(res.firstId);
        onClose();
    };

    const newTypes = plan.types.filter((t) => t.status === 'new');

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--xl ent-tpl" onClick={(e) => e.stopPropagation()}>
                <header className="ent-tpl__head">
                    <div>
                        <h3 className="ent-modal__title" style={{ margin: 0 }}>Шаблоны наборов атрибутов</h3>
                        <div className="ent-hint">
                            Готовые группы полей с корректными типами и ограничениями. Можно выбрать несколько наборов
                            и добавить префикс к ID — например, <code>billing</code> для второго адреса.
                        </div>
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                <div className="ent-tpl__body">
                    <aside className="ent-tpl__catalog ent-scroll">
                        <SearchField value={query} onChange={setQuery} placeholder="Поиск набора или поля…" />
                        <div className="ent-tpl__cards">
                            {catalog.length === 0 && <div className="ent-hint">Ничего не найдено.</div>}
                            {catalog.map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    className={cx('ent-tpl__card', picked.has(t.id) && 'ent-tpl__card--on')}
                                    style={{ ['--tpl-hue' as never]: `var(${t.hue})` }}
                                    onClick={() => toggleTemplate(t.id)}
                                >
                                    <span className="ent-tpl__icon" aria-hidden="true">{t.icon}</span>
                                    <span className="ent-tpl__cardbody">
                                        <span className="ent-tpl__cardtitle">
                                            {t.title}
                                            {picked.has(t.id) && <span className="ent-tpl__check">✓</span>}
                                        </span>
                                        <span className="ent-tpl__cardsum">{t.summary}</span>
                                        <span className="ent-tpl__tags">
                                            {t.tags.map((tag) => <span key={tag} className="ent-tpl__tag">{tag}</span>)}
                                        </span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </aside>

                    <section className="ent-tpl__preview">
                        <div className="ent-tpl__prefix">
                            <label className="ent-label">Префикс ID</label>
                            <input
                                className="ent-input"
                                value={prefix}
                                placeholder="без префикса"
                                spellCheck={false}
                                onChange={(e) => setPrefix(e.target.value)}
                                onKeyDown={(e) => e.stopPropagation()}
                            />
                            <span className="ent-hint">
                                {prefix.trim()
                                    ? <>Пример: <code>{plan.attributes[0]?.id ?? '—'}</code></>
                                    : 'Поля добавятся с исходными ID; занятые будут переименованы.'}
                            </span>
                        </div>

                        {plan.types.length > 0 && (
                            <div className="ent-tpl__types">
                                {plan.types.map((t) => (
                                    <div key={t.spec.id} className={cx('ent-tpl__type', `ent-tpl__type--${t.status}`)}>
                                        <span className="ent-tpl__typeglyph">{t.spec.kind === 'Enum' ? '≡' : t.spec.kind === 'Workflow' ? '⇄' : '▦'}</span>
                                        <b>{t.spec.id}</b>
                                        <span className="ent-hint">{t.spec.name}</span>
                                        <span className="ent-tpl__typestatus">
                                            {t.status === 'new' ? 'будет создан'
                                                : t.status === 'exists' ? 'уже есть — используется'
                                                    : `конфликт: в схеме это ${typeIds.get(t.spec.id.toLowerCase())}`}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="ent-tpl__rows ent-scroll">
                            {plan.attributes.length === 0 && (
                                <div className="ent-empty" style={{ padding: '40px 16px' }}>
                                    <div className="ent-empty__icon">✦</div>
                                    <div className="ent-empty__title">Выберите набор слева</div>
                                    <div className="ent-empty__hint">
                                        Можно отметить сразу несколько — например «Адрес» и «Контакты» для карточки контрагента.
                                    </div>
                                </div>
                            )}
                            {plan.attributes.map((a) => {
                                const on = selected.has(a.key);
                                const cons = [
                                    ...(a.spec.required ? [{ kind: 'required' } as const] : []),
                                    ...(a.spec.constraints ?? []),
                                ];
                                return (
                                    <label key={a.key} className={cx('ent-tpl__row', !on && 'ent-tpl__row--off')}>
                                        <input
                                            type="checkbox"
                                            className="ent-check"
                                            checked={on}
                                            onChange={() => toggleRow(a.key)}
                                        />
                                        <span className="ent-tpl__rowmain">
                                            <span className="ent-tpl__rowname">{a.spec.name}</span>
                                            <code className="ent-tpl__rowid">{a.id}</code>
                                        </span>
                                        <TypeBadge type={a.spec.dataType} />
                                        <span className="ent-tpl__rowcons">
                                            {a.spec.readonly && <span className="ent-pill ent-pill--warn">RO</span>}
                                            {a.spec.item && <span className="ent-pill">элемент: {a.spec.item.dataType}</span>}
                                            {cons.length > 0 && <span className="ent-tpl__constext">{constraintsFmt(cons)}</span>}
                                        </span>
                                        <span className={cx('ent-tpl__rowstatus', `ent-tpl__rowstatus--${a.status}`)}>
                                            {a.status === 'new' ? 'новое' : a.status === 'renamed' ? `переименован с ${a.baseId}` : 'ID занят'}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    </section>
                </div>

                <footer className="ent-modal__actions">
                    <span className="ent-hint">
                        {selected.size} полей · {newTypes.length} новых типов
                        {plan.attributes.some((a) => a.status !== 'new') && ' · часть ID будет переименована'}
                    </span>
                    <span style={{ flex: 1 }} />
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={selected.size === 0} onClick={apply}>
                        Добавить {selected.size > 0 ? `${selected.size} полей` : ''}
                    </button>
                </footer>
            </div>
        </div>
    );
};
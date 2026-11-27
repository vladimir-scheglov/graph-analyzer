import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import type { LinkageSchema } from '../../types';
import { addType as addDataType } from '../dataTypes/dt-handlers';
import { suggestId } from '../entities/entity-utils';
import { constraintsFmt } from '../entities/attribute-diff';
import { cx, SearchField, TypeBadge } from '../entities/ui';
import { useClickOutside } from '../../ui/use-click-outside';
import {
    addLinkageAttributesBatch, normalizeLinkageAttributeIds, type NewLinkageAttribute,
} from './linkages-handlers';

interface Template {
    id: string;
    title: string;
    icon: string;
    hue: string;
    summary: string;
    tags: string[];
    dataTypes?: Array<{ id: string; kind: 'Enum' | 'Workflow'; name: string; extra: Record<string, unknown> }>;
    attributes: NewLinkageAttribute[];
}

const TEMPLATES: Template[] = [
    {
        id: 'period', title: 'Период действия', icon: '◷', hue: '--ent-violet',
        summary: 'Даты начала и окончания отношения плюс интервал для фильтрации по периоду.',
        tags: ['время', '3 поля'],
        attributes: [
            { id: 'validFrom', dataType: 'Timestamp', name: 'Действует с' },
            { id: 'validTo', dataType: 'Timestamp', name: 'Действует по' },
            { id: 'activePeriod', dataType: 'TimestampRange', name: 'Период действия' },
        ],
    },
    {
        id: 'score', title: 'Оценка отношения', icon: '#', hue: '--ent-amber',
        summary: 'Вес связи, достоверность и признак подтверждения — для взвешенных графов.',
        tags: ['аналитика', '3 поля'],
        attributes: [
            { id: 'weight', dataType: 'Integer', name: 'Вес связи', constraints: [{ kind: 'range', min: 0, max: 100 }] },
            { id: 'confidence', dataType: 'Integer', name: 'Достоверность, %', constraints: [{ kind: 'range', min: 0, max: 100 }] },
            { id: 'isVerified', dataType: 'Bool', name: 'Подтверждено' },
        ],
    },
    {
        id: 'source', title: 'Источник данных', icon: '⇥', hue: '--ent-cyan',
        summary: 'Откуда получено отношение: система, внешний идентификатор и дата обновления.',
        tags: ['интеграция', '3 поля'],
        attributes: [
            { id: 'sourceSystem', dataType: 'String', name: 'Система-источник', constraints: [{ kind: 'length', max: 120 }] },
            { id: 'externalId', dataType: 'String', name: 'ID во внешней системе', constraints: [{ kind: 'length', max: 64 }, { kind: 'unique' }] },
            { id: 'sourceUpdatedAt', dataType: 'Timestamp', name: 'Обновлено в источнике' },
        ],
    },
    {
        id: 'priority', title: 'Приоритет', icon: '≡', hue: '--ent-magenta',
        summary: 'Создаёт перечисление LinkPriority и атрибут приоритета отношения.',
        tags: ['классификация', '2 поля', '+ Enum'],
        dataTypes: [{
            id: 'LinkPriority', kind: 'Enum', name: 'Приоритет связи',
            extra: {
                values: [
                    { id: 'low', name: 'Низкий' }, { id: 'medium', name: 'Средний' },
                    { id: 'high', name: 'Высокий' }, { id: 'critical', name: 'Критический' },
                ],
                view: [
                    { value: 'low', color: '#22C55E' }, { value: 'medium', color: '#EAB308' },
                    { value: 'high', color: '#F97316' }, { value: 'critical', color: '#EF4444' },
                ],
            },
        }],
        attributes: [
            { id: 'priority', dataType: 'LinkPriority', name: 'Приоритет', required: true },
            { id: 'priorityNote', dataType: 'String', name: 'Обоснование приоритета', constraints: [{ kind: 'length', max: 240 }] },
        ],
    },
    {
        id: 'state', title: 'Статус отношения', icon: '⇄', hue: '--ent-teal',
        summary: 'Создаёт рабочий процесс LinkState со статусами и переходами.',
        tags: ['процесс', '2 поля', '+ Workflow'],
        dataTypes: [{
            id: 'LinkState', kind: 'Workflow', name: 'Состояние связи',
            extra: {
                statuses: [
                    { id: 'active', name: 'Активна' }, { id: 'suspended', name: 'Приостановлена' },
                    { id: 'closed', name: 'Закрыта' },
                ],
                initial: 'active',
                finals: ['closed'],
                transitions: [
                    { from: 'active', to: 'suspended' }, { from: 'active', to: 'closed' },
                    { from: 'suspended', to: 'active' }, { from: 'suspended', to: 'closed' },
                ],
                view: [
                    { status: 'active', color: '#22C55E' },
                    { status: 'suspended', color: '#EAB308' },
                    { status: 'closed', color: '#64748B' },
                ],
            },
        }],
        attributes: [
            { id: 'state', dataType: 'LinkState', name: 'Состояние' },
            { id: 'stateChangedAt', dataType: 'Timestamp', name: 'Дата смены состояния' },
        ],
    },
    {
        id: 'evidence', title: 'Подтверждение', icon: '📎', hue: '--ent-orange',
        summary: 'Файл-подтверждение с ограничением по типу и размеру и текстовый комментарий.',
        tags: ['файлы', '2 поля'],
        attributes: [
            {
                id: 'evidence', dataType: 'Attachment', name: 'Подтверждающий файл',
                constraints: [
                    { kind: 'mime_types', mimeTypes: ['application/pdf', 'image/png', 'image/jpeg'] },
                    { kind: 'size', max: '4MB' },
                ],
            },
            { id: 'evidenceNote', dataType: 'Text', name: 'Комментарий', comments: true },
        ],
    },
];

export const LinkageAttributeTools: FC<{
    linkage: LinkageSchema;
    onApplied?: (firstId: string) => void;
}> = ({ linkage, onApplied }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [picked, setPicked] = useState<Set<string>>(new Set(['period']));
    const [prefix, setPrefix] = useState('');
    const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
    const toolsRef = useClickOutside<HTMLDivElement>(open, () => setOpen(false));

    const existing = useMemo(
        () => new Set((linkage.attributes ?? []).map((a) => a.id)), [linkage],
    );
    const customKinds = useMemo(
        () => new Map(schema.dataTypes.map((d) => [d.id.toLowerCase(), d.kind])), [schema.dataTypes],
    );

    const catalog = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return TEMPLATES;
        return TEMPLATES.filter((t) =>
            t.title.toLowerCase().includes(q) || t.summary.toLowerCase().includes(q)
            || t.tags.join(' ').includes(q)
            || t.attributes.some((a) => a.id.toLowerCase().includes(q) || (a.name ?? '').toLowerCase().includes(q)));
    }, [query]);

    const plan = useMemo(() => {
        const used = new Set(existing);
        const rows: Array<{ key: string; tpl: string; spec: NewLinkageAttribute; id: string; renamed: boolean }> = [];
        const types = new Map<string, { spec: NonNullable<Template['dataTypes']>[number]; status: 'new' | 'exists' | 'conflict' }>();
        for (const t of TEMPLATES.filter((x) => picked.has(x.id))) {
            for (const spec of t.dataTypes ?? []) {
                if (types.has(spec.id)) continue;
                const kind = customKinds.get(spec.id.toLowerCase());
                types.set(spec.id, { spec, status: !kind ? 'new' : kind === spec.kind ? 'exists' : 'conflict' });
            }
            for (const spec of t.attributes) {
                const p = prefix.trim().replace(/[^A-Za-z0-9_]/g, '');
                const baseId = p
                    ? `${p.charAt(0).toLowerCase()}${p.slice(1)}${spec.id.charAt(0).toUpperCase()}${spec.id.slice(1)}`
                    : spec.id;
                const id = suggestId(baseId, 'camel', used);
                used.add(id);
                rows.push({ key: `${t.id}:${spec.id}`, tpl: t.title, spec, id, renamed: id !== baseId });
            }
        }
        return { rows, types: [...types.values()] };
    }, [picked, prefix, existing, customKinds]);

    const selectedKeys = useMemo(
        () => new Set(plan.rows.filter((r) => !unchecked.has(r.key)).map((r) => r.key)),
        [plan, unchecked],
    );

    const badIds = useMemo(() => {
        const seen = new Set<string>();
        let n = 0;
        for (const a of linkage.attributes ?? []) {
            if (!/^[A-Za-z][A-Za-z0-9_]{1,29}$/.test(a.id) || seen.has(a.id)) n++;
            seen.add(a.id);
        }
        return n;
    }, [linkage]);

    const apply = () => {
        const items = plan.rows.filter((r) => selectedKeys.has(r.key)).map((r) => ({ ...r.spec, id: r.id }));
        if (!items.length) return;
        let added = 0; let created = 0;
        commit((d) => {
            for (const t of plan.types) {
                if (t.status !== 'new') continue;
                addDataType(d, { id: t.spec.id, kind: t.spec.kind, name: t.spec.name, extra: t.spec.extra });
                created++;
            }
            added = addLinkageAttributesBatch(d, linkage.id, items);
        });
        toast.success(
            `Добавлено атрибутов: ${added}`,
            created ? `Создано пользовательских типов: ${created}` : 'Отмена — Ctrl+Z.',
        );
        onApplied?.(items[0].id);
        setOpen(false);
        setUnchecked(new Set());
    };

    const fixIds = () => {
        let n = 0;
        commit((d) => { n = normalizeLinkageAttributeIds(d, linkage.id); });
        toast.success(`Исправлено ID: ${n}`, 'Ссылки в поиске и сортировке обновлены.');
    };

    return (
        <div className="ent-tools lnk-tools" ref={toolsRef}>
            <button className="ent-btn ent-btn--sm" onClick={() => setOpen((v) => !v)} title="Готовые наборы атрибутов связи">
                ✦ Шаблоны
            </button>
            <button
                className={cx('ent-btn', 'ent-btn--sm', badIds > 0 && 'ent-btn--warn')}
                disabled={badIds === 0}
                onClick={fixIds}
                title={badIds ? 'Транслитерировать некорректные и повторяющиеся ID' : 'Все ID корректны и уникальны'}
            >⌗ Исправить ID{badIds > 0 ? ` (${badIds})` : ''}</button>

            {open && (
                <div className="ent-modal-backdrop lnk-tools__backdrop" onClick={() => setOpen(false)}>
                    <div className="ent-modal ent-modal--xl ent-tpl" onClick={(e) => e.stopPropagation()}>
                        <header className="ent-tpl__head">
                            <div>
                                <h3 className="ent-modal__title" style={{ margin: 0 }}>Шаблоны атрибутов связи</h3>
                                <div className="ent-hint">
                                    Готовые группы полей с корректными типами и ограничениями. Атрибуты связи
                                    не поддерживают массивы, таблицы и флаг «только чтение».
                                </div>
                            </div>
                            <button className="ent-iconbtn" onClick={() => setOpen(false)} aria-label="Закрыть">×</button>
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
                                            onClick={() => setPicked((prev) => {
                                                const n = new Set(prev);
                                                if (n.has(t.id)) n.delete(t.id); else n.add(t.id);
                                                return n;
                                            })}
                                        >
                                            <span className="ent-tpl__icon" aria-hidden="true">{t.icon}</span>
                                            <span className="ent-tpl__cardbody">
                                                <span className="ent-tpl__cardtitle">
                                                    {t.title}{picked.has(t.id) && <span className="ent-tpl__check">✓</span>}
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
                                        {prefix.trim() ? <>Пример: <code>{plan.rows[0]?.id ?? '—'}</code></> : 'Занятые ID будут переименованы.'}
                                    </span>
                                </div>

                                {plan.types.length > 0 && (
                                    <div className="ent-tpl__types">
                                        {plan.types.map((t) => (
                                            <div key={t.spec.id} className={cx('ent-tpl__type', `ent-tpl__type--${t.status}`)}>
                                                <span className="ent-tpl__typeglyph">{t.spec.kind === 'Enum' ? '≡' : '⇄'}</span>
                                                <b>{t.spec.id}</b>
                                                <span className="ent-hint">{t.spec.name}</span>
                                                <span className="ent-tpl__typestatus">
                                                    {t.status === 'new' ? 'будет создан'
                                                        : t.status === 'exists' ? 'уже есть — используется'
                                                            : 'конфликт вида типа'}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="ent-tpl__rows ent-scroll">
                                    {plan.rows.length === 0 && (
                                        <div className="ent-empty" style={{ padding: '40px 16px' }}>
                                            <div className="ent-empty__icon">✦</div>
                                            <div className="ent-empty__title">Выберите набор слева</div>
                                            <div className="ent-empty__hint">Можно отметить несколько наборов сразу.</div>
                                        </div>
                                    )}
                                    {plan.rows.map((r) => {
                                        const on = selectedKeys.has(r.key);
                                        const cons = [
                                            ...(r.spec.required ? [{ kind: 'required' } as const] : []),
                                            ...(r.spec.constraints ?? []),
                                        ];
                                        return (
                                            <label key={r.key} className={cx('ent-tpl__row', !on && 'ent-tpl__row--off')}>
                                                <input
                                                    type="checkbox"
                                                    className="ent-check"
                                                    checked={on}
                                                    onChange={() => setUnchecked((prev) => {
                                                        const n = new Set(prev);
                                                        if (n.has(r.key)) n.delete(r.key); else n.add(r.key);
                                                        return n;
                                                    })}
                                                />
                                                <span className="ent-tpl__rowmain">
                                                    <span className="ent-tpl__rowname">{r.spec.name}</span>
                                                    <code className="ent-tpl__rowid">{r.id}</code>
                                                </span>
                                                <TypeBadge type={r.spec.dataType} />
                                                <span className="ent-tpl__rowcons">
                                                    {cons.length > 0 && <span className="ent-tpl__constext">{constraintsFmt(cons)}</span>}
                                                </span>
                                                <span className={cx('ent-tpl__rowstatus', r.renamed ? 'ent-tpl__rowstatus--renamed' : 'ent-tpl__rowstatus--new')}>
                                                    {r.renamed ? 'переименован' : 'новое'}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </section>
                        </div>

                        <footer className="ent-modal__actions">
                            <span className="ent-hint">
                                {selectedKeys.size} полей · {plan.types.filter((t) => t.status === 'new').length} новых типов
                            </span>
                            <span style={{ flex: 1 }} />
                            <button className="ent-btn" onClick={() => setOpen(false)}>Отмена</button>
                            <button className="ent-btn ent-btn--primary" disabled={selectedKeys.size === 0} onClick={apply}>
                                Добавить {selectedKeys.size > 0 ? `${selectedKeys.size} полей` : ''}
                            </button>
                        </footer>
                    </div>
                </div>
            )}
        </div>
    );
};
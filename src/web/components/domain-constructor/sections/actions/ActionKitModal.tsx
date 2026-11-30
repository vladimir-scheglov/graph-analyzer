import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { matchesQuery, parseSearchQuery } from '../../ui/search';
import { cx, Field, SearchField, Segmented, Switch, TypeBadge } from '../entities/ui';
import { entityInfo, entityOptions, fqidOf, shortRef } from './action-model';
import {
    applyKit, defaultKitOptions, entityFormAttrs, findEntityView, findListView,
    kitToYaml, planKit, type KitOptions,
} from './action-kit';
import { RefPicker } from './ActionEditors';

interface Props {
    open: boolean;
    presetEntity?: string;
    onClose: () => void;
    onCreated?: (actionId: string) => void;
}

type PreviewTab = 'plan' | 'yaml' | 'checks';
type Preset = 'crud' | 'read' | 'remove' | 'custom';

const PRESETS: Array<{ value: Preset; label: string; hint: string }> = [
    { value: 'crud', label: 'Полный CRUD', hint: 'Создание, просмотр, удаление, массовое удаление' },
    { value: 'read', label: 'Только просмотр', hint: 'Открытие панели объекта' },
    { value: 'remove', label: 'Только удаление', hint: 'Удаление и массовое удаление' },
];

const ROLES: Array<{ key: keyof KitOptions; label: string; hint: string; glyph: string }> = [
    { key: 'create', label: 'Создать', hint: 'open_modal · operation: create', glyph: '+' },
    { key: 'edit', label: 'Изменить', hint: 'open_modal · operation: edit', glyph: '✎' },
    { key: 'open', label: 'Открыть панель', hint: 'open_panel', glyph: '▤' },
    { key: 'remove', label: 'Удалить', hint: 'remove', glyph: '×' },
    { key: 'bulkRemove', label: 'Массовое удаление', hint: 'bulk · operation: remove', glyph: '⋮≡' },
];

export const ActionKitModal: FC<Props> = ({ open, presetEntity, onClose, onCreated }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [opt, setOpt] = useState<KitOptions | null>(null);
    const [tab, setTab] = useState<PreviewTab>('plan');
    const [attrQuery, setAttrQuery] = useState('');
    const [attrMode, setAttrMode] = useState<'form' | 'panel'>('form');
    const [preset, setPreset] = useState<Preset>('crud');

    useEffect(() => {
        if (!open) return;
        const entity = presetEntity ?? schema.entities[0]?.id ?? '';
        setOpt(defaultKitOptions(schema, modelIndex, entity));
        setTab('plan'); setAttrQuery(''); setAttrMode('form'); setPreset('crud');
    }, [open, presetEntity]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const entities = useMemo(() => entityOptions(schema, modelIndex), [schema, modelIndex]);
    const attrs = useMemo(
        () => (opt ? entityFormAttrs(schema, modelIndex, opt.entity) : []), [schema, modelIndex, opt?.entity],
    );
    const plan = useMemo(
        () => (opt ? planKit(schema, modelIndex, doc, opt) : null), [schema, modelIndex, doc, opt],
    );
    const yaml = useMemo(() => (plan && opt ? kitToYaml(plan, opt) : ''), [plan, opt]);

    const sq = parseSearchQuery(attrQuery);
    const filteredAttrs = useMemo(
        () => attrs.filter((a) => matchesQuery(sq, { id: a.id, names: [a.name, a.dataType] })),
        [attrs, sq],
    );

    if (!open || !opt || !plan) return null;

    const set = <K extends keyof KitOptions>(key: K, value: KitOptions[K]) =>
        setOpt((prev) => (prev ? { ...prev, [key]: value } : prev));

    const changeEntity = (entity: string) => {
        const next = defaultKitOptions(schema, modelIndex, entity);
        setOpt({ ...next, create: opt.create, edit: opt.edit, open: opt.open, remove: opt.remove, bulkRemove: opt.bulkRemove });
    };

    const applyPreset = (p: Preset) => {
        setPreset(p);
        if (p === 'crud') setOpt({ ...opt, create: true, edit: false, open: true, remove: true, bulkRemove: true });
        if (p === 'read') setOpt({ ...opt, create: false, edit: false, open: true, remove: false, bulkRemove: false });
        if (p === 'remove') setOpt({ ...opt, create: false, edit: false, open: false, remove: true, bulkRemove: true });
    };

    const toggleAttr = (id: string) => {
        const key = attrMode === 'form' ? 'formAttrs' : 'panelAttrs';
        const list = opt[key];
        set(key, list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
    };

    const errors = plan.issues.filter((i) => i.severity === 'error');
    const warnings = plan.issues.filter((i) => i.severity === 'warning');
    const canApply = errors.length === 0;
    const selectedAttrs = attrMode === 'form' ? opt.formAttrs : opt.panelAttrs;
    const total = plan.counts.actions + plan.counts.widgets + plan.counts.cards + plan.counts.wires;

    const entityViews = (schema.views as any[]).filter((v) => v.type === 'entity');
    const listViews = (schema.views as any[]).filter((v) => v.type === 'list');

    const apply = () => {
        if (!canApply) return;
        let res = { actions: 0, widgets: 0, cards: 0, wires: 0, firstActionId: null as string | null };
        commit((d) => { res = applyKit(d, opt, plan); });
        toast.success(
            `Комплект создан: ${res.actions} действий`,
            [
                res.widgets ? `виджетов: ${res.widgets}` : null,
                res.cards ? `элементов формы: ${res.cards}` : null,
                res.wires ? `подключений: ${res.wires}` : null,
            ].filter(Boolean).join(' · ') || 'всё уже существовало',
        );
        if (res.firstActionId) {
            onCreated?.(res.firstActionId);
            select(`action:${res.firstActionId}`);
            setActiveTab('actions');
        }
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--xl act-kit" onClick={(e) => e.stopPropagation()}>
                <header className="tvg__head">
                    <div className="tvg__headmain">
                        <span className="tvg__glyph" aria-hidden="true">✦</span>
                        <div>
                            <h3 className="ent-modal__title" style={{ margin: 0 }}>Комплект действий сущности</h3>
                            <div className="ent-hint">
                                Одним шагом: действия, виджеты действий и подключение в панели формы и списка.
                                Существующие элементы переиспользуются — дубликаты не создаются.
                            </div>
                        </div>
                    </div>
                    <div className="tvg__headstats">
                        <span className="ent-pill ent-pill--accent">{plan.counts.actions} действий</span>
                        <span className="ent-pill">{plan.counts.widgets} виджетов</span>
                        <span className="ent-pill">{plan.counts.wires} подключений</span>
                        {errors.length > 0 && <span className="ent-pill ent-pill--danger">✕ {errors.length}</span>}
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                <div className="tvg__body">
                    <div className="tvg__controls ent-scroll">
                        <div className="act-kit__section">
                            <div className="ent-grid">
                                <Field label="Сущность" help="Комплект создаётся для одной сущности. Форма и список определяются автоматически.">
                                    <RefPicker
                                        value={opt.entity}
                                        options={entities}
                                        glyph="◈"
                                        placeholder="Сущность"
                                        onChange={changeEntity}
                                    />
                                </Field>
                                <Field label="Префикс ID" help="Префикс идентификаторов действий и виджетов, например incident_create.">
                                    <input
                                        className="ent-input"
                                        style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                                        value={opt.prefix}
                                        onChange={(e) => { set('prefix', e.target.value); setPreset('custom'); }}
                                        onKeyDown={(e) => e.stopPropagation()}
                                    />
                                </Field>
                            </div>
                            <div className="act-kit__presets">
                                {PRESETS.map((p) => (
                                    <button
                                        key={p.value}
                                        type="button"
                                        className={cx('ent-minichip', preset === p.value && 'ent-minichip--on')}
                                        title={p.hint}
                                        onClick={() => applyPreset(p.value)}
                                    >{p.label}</button>
                                ))}
                            </div>
                            <div className="act-kit__roles">
                                {ROLES.map((r) => {
                                    const on = opt[r.key] as boolean;
                                    return (
                                        <button
                                            key={String(r.key)}
                                            type="button"
                                            className={cx('act-kit__role', on && 'act-kit__role--on')}
                                            title={r.hint}
                                            onClick={() => { set(r.key as any, !on as any); setPreset('custom'); }}
                                        >
                                            <span className="act-kit__roleglyph">{r.glyph}</span>
                                            <span className="act-kit__rolebody">
                                                <b>{r.label}</b>
                                                <code>{r.hint}</code>
                                            </span>
                                            <span className="act-kit__rolecheck">{on ? '✓' : ''}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="act-kit__section">
                            <div className="ent-label">Размещение</div>
                            <div className="act-kit__switches">
                                <Switch small checked={opt.createWidgets} onChange={(v) => set('createWidgets', v)} label="Создавать виджеты действий" />
                                <Switch small checked={opt.wireEntity} onChange={(v) => set('wireEntity', v)} label="В панель формы" />
                                <Switch small checked={opt.wireList} onChange={(v) => set('wireList', v)} label="В панель списка" />
                                <Switch small checked={opt.createCards} onChange={(v) => set('createCards', v)} label="Создавать карточки, если нет" />
                            </div>
                            <div className="ent-grid">
                                <Field label="Форма сущности">
                                    <select
                                        className="ent-select"
                                        value={opt.entityViewId}
                                        onChange={(e) => { set('entityViewId', e.target.value); set('createEntityView', !e.target.value); }}
                                    >
                                        <option value="">— создать новую —</option>
                                        {entityViews.map((v) => (
                                            <option key={v.id} value={v.id}>
                                                {v.label || v.id} · {shortRef(String(v.entity ?? ''))}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                                <Field label="Список">
                                    <select
                                        className="ent-select"
                                        value={opt.listViewId}
                                        onChange={(e) => { set('listViewId', e.target.value); set('createListView', !e.target.value); }}
                                    >
                                        <option value="">— создать новый —</option>
                                        {listViews.map((v) => (
                                            <option key={v.id} value={v.id}>
                                                {v.label || v.id} · {shortRef(String(v.source?.entity ?? ''))}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                            </div>
                            {(!opt.entityViewId || !opt.listViewId) && (
                                <div className="act-kit__create">
                                    {!opt.entityViewId && (
                                        <Switch small checked={opt.createEntityView} onChange={(v) => set('createEntityView', v)} label="Создать форму сущности" />
                                    )}
                                    {!opt.listViewId && (
                                        <Switch small checked={opt.createListView} onChange={(v) => set('createListView', v)} label="Создать списочное представление" />
                                    )}
                                </div>
                            )}
                        </div>

                        {opt.createCards && (
                            <div className="act-kit__section">
                                <div className="act-kit__attrhead">
                                    <span className="ent-label">Атрибуты карточек</span>
                                    <Segmented
                                        active={attrMode}
                                        onChange={(k) => setAttrMode(k as 'form' | 'panel')}
                                        tabs={[
                                            { key: 'form', label: 'Форма', count: opt.formAttrs.length },
                                            { key: 'panel', label: 'Панель', count: opt.panelAttrs.length },
                                        ]}
                                    />
                                </div>
                                <SearchField value={attrQuery} onChange={setAttrQuery} placeholder="Поиск атрибута…" allowIdOnly />
                                <div className="act-kit__attrs ent-scroll">
                                    {filteredAttrs.length === 0 && <div className="ent-hint">Нет подходящих атрибутов.</div>}
                                    {filteredAttrs.map((a) => {
                                        const on = selectedAttrs.includes(a.id);
                                        return (
                                            <label key={a.id} className={cx('act-kit__attr', on && 'act-kit__attr--on')}>
                                                <input type="checkbox" className="ent-check" checked={on} onChange={() => toggleAttr(a.id)} />
                                                <TypeBadge type={a.dataType} compact />
                                                <span className="act-kit__attrname">
                                                    <span>{a.name || a.id}</span>
                                                    <code>{a.id}</code>
                                                </span>
                                                {a.required && <span className="ent-pill ent-pill--warn">обяз.</span>}
                                            </label>
                                        );
                                    })}
                                </div>
                                <div className="ent-hint">
                                    Обязательные атрибуты должны попасть в форму создания — иначе публикация будет отклонена.
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="tvg__preview">
                        <nav className="tvg__tabs">
                            {([
                                { key: 'plan', label: 'Состав' },
                                { key: 'yaml', label: 'YAML' },
                                { key: 'checks', label: `Проверки${errors.length ? ` · ${errors.length}` : ''}` },
                            ] as Array<{ key: PreviewTab; label: string }>).map((t) => (
                                <button
                                    key={t.key}
                                    className={cx('tvg__tab', tab === t.key && 'tvg__tab--on')}
                                    onClick={() => setTab(t.key)}
                                >{t.label}</button>
                            ))}
                            <div className="ent-toolbar__spacer" />
                            <button
                                className="ent-btn ent-btn--sm"
                                onClick={() => { setOpt(defaultKitOptions(schema, modelIndex, opt.entity)); setPreset('crud'); }}
                            >↺ Сброс</button>
                        </nav>

                        <div className="tvg__previewbody ent-scroll">
                            {tab === 'plan' && (
                                <div className="act-kit__plan">
                                    <PlanGroup title="Действия" items={plan.actions.map((a) => ({
                                        key: a.key, label: a.name, id: a.id, badge: a.type, exists: a.exists,
                                    }))} />
                                    <PlanGroup title="Виджеты действий" items={plan.widgets.map((w) => ({
                                        key: w.key, label: w.label, id: w.id, badge: w.target === 'list' ? 'список' : 'форма', exists: w.exists,
                                    }))} />
                                    {plan.cards.length > 0 && (
                                        <PlanGroup title="Карточки" items={plan.cards.map((c) => ({
                                            key: c.key, label: c.label, id: c.id, badge: c.type, exists: c.exists,
                                        }))} />
                                    )}
                                    {plan.attrWidgets.length > 0 && (
                                        <PlanGroup title="Виджеты атрибутов" items={plan.attrWidgets.map((w) => ({
                                            key: w.id, label: w.attribute, id: w.id, badge: 'attribute', exists: w.exists,
                                        }))} />
                                    )}
                                    <PlanGroup title="Подключение в панели" items={plan.wires.map((w) => ({
                                        key: w.key, label: w.targetLabel, id: w.widgetId, badge: 'actionPanel', exists: w.exists,
                                    }))} />
                                    {(plan.entityView.create || plan.listView?.create) && (
                                        <PlanGroup title="Новые представления" items={[
                                            ...(plan.entityView.create ? [{ key: 'ev', label: 'Форма сущности', id: plan.entityView.id, badge: 'entity', exists: false }] : []),
                                            ...(plan.listView?.create ? [{ key: 'lv', label: 'Список', id: plan.listView.id, badge: 'list', exists: false }] : []),
                                        ]} />
                                    )}
                                    {total === 0 && (
                                        <div className="act-kit__nothing">
                                            ✓ Всё уже существует — комплект полностью собран, изменений не требуется.
                                        </div>
                                    )}
                                </div>
                            )}
                            {tab === 'yaml' && <pre className="tvg__yaml">{yaml}</pre>}
                            {tab === 'checks' && (
                                <div className="tvg-checks">
                                    {plan.issues.length === 0 && (
                                        <div className="tvg-checks__ok">✓ Комплект согласован: карточки найдены, панели определены.</div>
                                    )}
                                    {plan.issues.map((i, k) => (
                                        <div key={k} className={cx('tvg-check', `tvg-check--${i.severity === 'info' ? 'warning' : i.severity}`)}>
                                            <span>{i.severity === 'error' ? '✕' : i.severity === 'warning' ? '⚠' : 'ℹ'}</span>
                                            <span>{i.message}</span>
                                        </div>
                                    ))}
                                    <div className="tvg-checks__facts">
                                        <div><span>Сущность</span><b>{entityInfo(schema, modelIndex, fqidOf(schema, opt.entity)).name}</b></div>
                                        <div><span>Форма</span><b>{plan.entityView.id || '—'}</b></div>
                                        <div><span>Список</span><b>{plan.listView?.id || '—'}</b></div>
                                        <div><span>Новых элементов</span><b>{total}</b></div>
                                        <div><span>Переиспользовано</span><b>
                                            {plan.actions.filter((a) => a.exists).length + plan.widgets.filter((w) => w.exists).length + plan.wires.filter((w) => w.exists).length}
                                        </b></div>
                                        <div><span>Предупреждений</span><b>{warnings.length}</b></div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <footer className="tvg__foot">
                    <span className="ent-hint">
                        Будет создано: {plan.counts.actions} действий · {plan.counts.widgets} виджетов · {plan.counts.wires} подключений
                    </span>
                    <div className="ent-toolbar__spacer" />
                    {!canApply && <span className="tvg__gate">Исправьте ошибки на вкладке «Проверки»</span>}
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canApply} onClick={apply}>
                        Создать комплект
                    </button>
                </footer>
            </div>
        </div>
    );
};

const PlanGroup: FC<{
    title: string;
    items: Array<{ key: string; label: string; id: string; badge: string; exists: boolean }>;
}> = ({ title, items }) => {
    if (!items.length) return null;
    return (
        <section className="act-kit__group">
            <div className="ent-compat__title">
                {title} · {items.length}
                {items.some((i) => !i.exists) && (
                    <span className="ent-pill ent-pill--accent">+{items.filter((i) => !i.exists).length}</span>
                )}
            </div>
            {items.map((i) => (
                <div key={i.key} className={cx('act-kit__item', i.exists && 'act-kit__item--exists')}>
                    <span className="act-kit__itemmark">{i.exists ? '↺' : '+'}</span>
                    <span className="act-kit__itemlabel">{i.label}</span>
                    <code className="act-kit__itemid">{i.id}</code>
                    <span className="ent-pill">{i.badge}</span>
                    {i.exists && <span className="ent-hint">есть</span>}
                </div>
            ))}
        </section>
    );
};
import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { matchesQuery, parseSearchQuery } from '../../ui/search';
import { cx, Field, FormSection, SearchField, Segmented, Switch, TypeBadge } from '../entities/ui';
import { entityInfo, entityOptions, fqidOf, shortRef } from './action-model';
import { entityFormAttrs } from './action-kit';
import {
    applyUiKit, defaultUiKitDraft, entityLinkageCandidates, planUiKit, uiKitToYaml,
    type EntityKitDraft, type LinkageTabDraft,
} from './entity-ui-kit';
import { RefPicker } from './ActionEditors';
import { KitPreview } from './KitPreview';

interface Props {
    open: boolean;
    presetEntity?: string;
    onClose: () => void;
    onCreated?: (actionId: string) => void;
}

type PreviewTab = 'plan' | 'preview' | 'yaml' | 'checks';
type Preset = 'crud' | 'full' | 'read' | 'custom';

const PRESETS: Array<{ value: Preset; label: string; hint: string }> = [
    { value: 'crud', label: 'CRUD', hint: 'Создание, редактирование, панель, удаление' },
    { value: 'full', label: 'Полный UI', hint: 'CRUD + полноэкранная карточка + список + связи-вкладки' },
    { value: 'read', label: 'Просмотр', hint: 'Открытие панели и карточки, список' },
];

const ROLES: Array<{ key: keyof EntityKitDraft; label: string; hint: string; glyph: string }> = [
    { key: 'create', label: 'Создать', hint: 'open_modal · create', glyph: '+' },
    { key: 'edit', label: 'Изменить', hint: 'open_modal · edit', glyph: '✎' },
    { key: 'open', label: 'Панель', hint: 'open_panel', glyph: '▤' },
    { key: 'openPage', label: 'Карточка', hint: 'open_page', glyph: '▣' },
    { key: 'remove', label: 'Удалить', hint: 'remove', glyph: '×' },
    { key: 'bulkRemove', label: 'Массовое удаление', hint: 'bulk · remove', glyph: '⋮≡' },
];

export const ActionKitModal: FC<Props> = ({ open, presetEntity, onClose, onCreated }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [draft, setDraft] = useState<EntityKitDraft | null>(null);
    const [tab, setTab] = useState<PreviewTab>('plan');
    const [attrQuery, setAttrQuery] = useState('');
    const [attrMode, setAttrMode] = useState<'form' | 'view'>('form');
    const [preset, setPreset] = useState<Preset>('crud');

    useEffect(() => {
        if (!open) return;
        const entity = presetEntity ?? schema.entities[0]?.id ?? '';
        setDraft(defaultUiKitDraft(schema, modelIndex, entity));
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
        () => (draft ? entityFormAttrs(schema, modelIndex, draft.entity) : []), [schema, modelIndex, draft?.entity],
    );
    const plan = useMemo(
        () => (draft ? planUiKit(schema, modelIndex, doc, draft) : null), [schema, modelIndex, doc, draft],
    );
    const yaml = useMemo(
        () => (plan && draft ? uiKitToYaml(plan, draft, schema, modelIndex) : ''), [plan, draft, schema, modelIndex],
    );

    const sq = parseSearchQuery(attrQuery);
    const filteredAttrs = useMemo(
        () => attrs.filter((a) => matchesQuery(sq, { id: a.id, names: [a.name, a.dataType] })), [attrs, sq],
    );

    if (!open || !draft || !plan) return null;

    const set = <K extends keyof EntityKitDraft>(key: K, value: EntityKitDraft[K]) =>
        setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    const markCustom = () => setPreset('custom');

    const changeEntity = (entity: string) => {
        const next = defaultUiKitDraft(schema, modelIndex, entity);
        setDraft({ ...next, create: draft.create, edit: draft.edit, open: draft.open, openPage: draft.openPage, remove: draft.remove, bulkRemove: draft.bulkRemove });
        markCustom();
    };

    const applyPreset = (p: Preset) => {
        setPreset(p);
        if (p === 'crud') setDraft({ ...draft, create: true, edit: true, open: true, openPage: false, remove: true, bulkRemove: true, createPage: false });
        if (p === 'full') setDraft({ ...draft, create: true, edit: true, open: true, openPage: true, remove: true, bulkRemove: true, createPage: true, createListView: true, panelTabs: true });
        if (p === 'read') setDraft({ ...draft, create: false, edit: false, open: true, openPage: true, remove: false, bulkRemove: false, createPage: true, createModal: false });
    };

    const toggleAttr = (id: string) => {
        const key = attrMode === 'form' ? 'formAttrs' : 'viewAttrs';
        const list = draft[key];
        set(key, list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
        markCustom();
    };

    const setTab2 = (i: number, patch: Partial<LinkageTabDraft>) => {
        set('linkageTabs', draft.linkageTabs.map((t, k) => (k === i ? { ...t, ...patch } : t)));
        markCustom();
    };

    const errors = plan.issues.filter((i) => i.severity === 'error');
    const warnings = plan.issues.filter((i) => i.severity === 'warning');
    const canApply = errors.length === 0;
    const selectedAttrs = attrMode === 'form' ? draft.formAttrs : draft.viewAttrs;
    const total = plan.counts.actions + plan.counts.widgets + plan.counts.groups + plan.counts.cards + plan.counts.wires;

    const entityViews = (schema.views as any[]).filter((v) => v.type === 'entity');
    const listViews = (schema.views as any[]).filter((v) => v.type === 'list');

    const apply = () => {
        if (!canApply) return;
        let res = { actions: 0, widgets: 0, groups: 0, cards: 0, wires: 0, firstActionId: null as string | null };
        commit((d) => { res = applyUiKit(d, draft, plan, schema, modelIndex); });
        toast.success(
            `Комплект UI создан: ${res.actions} действий`,
            [
                res.widgets ? `виджетов: ${res.widgets}` : null,
                res.groups ? `групп: ${res.groups}` : null,
                res.cards ? `карточек: ${res.cards}` : null,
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
                            <h3 className="ent-modal__title" style={{ margin: 0 }}>Комплект UI сущности</h3>
                            <div className="ent-hint">
                                Действия, формы создания/редактирования/просмотра, карточки (панель/окно/полноэкранная),
                                группы и связи-вкладки, список с фильтрами/сортировкой/paging и экшен-панелью.
                                Существующие элементы переиспользуются.
                            </div>
                        </div>
                    </div>
                    <div className="tvg__headstats">
                        <span className="ent-pill ent-pill--accent">{plan.counts.actions} действий</span>
                        <span className="ent-pill">{plan.counts.widgets} виджетов</span>
                        <span className="ent-pill">{plan.counts.cards} карточек</span>
                        {errors.length > 0 && <span className="ent-pill ent-pill--danger">✕ {errors.length}</span>}
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                <div className="tvg__body">
                    <div className="tvg__controls ent-scroll">
                        <FormSection title="Сущность и действия" icon="◈">
                            <div className="ent-grid">
                                <Field label="Сущность" help="Комплект создаётся для одной сущности. Форма и список определяются автоматически.">
                                    <RefPicker value={draft.entity} options={entities} glyph="◈" placeholder="Сущность" onChange={changeEntity} />
                                </Field>
                                <Field label="Префикс ID" help="Префикс идентификаторов элементов, например audit_create.">
                                    <input
                                        className="ent-input" style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                                        value={draft.prefix}
                                        onChange={(e) => { set('prefix', e.target.value); markCustom(); }}
                                        onKeyDown={(e) => e.stopPropagation()}
                                    />
                                </Field>
                            </div>
                            <div className="act-kit__presets">
                                {PRESETS.map((p) => (
                                    <button key={p.value} type="button" className={cx('ent-minichip', preset === p.value && 'ent-minichip--on')} title={p.hint} onClick={() => applyPreset(p.value)}>{p.label}</button>
                                ))}
                            </div>
                            <div className="act-kit__roles">
                                {ROLES.map((r) => {
                                    const on = draft[r.key] as boolean;
                                    return (
                                        <button key={String(r.key)} type="button" className={cx('act-kit__role', on && 'act-kit__role--on')} title={r.hint}
                                            onClick={() => { set(r.key as any, !on as any); markCustom(); }}>
                                            <span className="act-kit__roleglyph">{r.glyph}</span>
                                            <span className="act-kit__rolebody"><b>{r.label}</b><code>{r.hint}</code></span>
                                            <span className="act-kit__rolecheck">{on ? '✓' : ''}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </FormSection>

                        <FormSection title="Формы и карточки" icon="▣" hint="Карточки panel (меню + вкладки), modal (форма), page (полноэкранная).">
                            <div className="act-kit__switches">
                                <Switch small checked={draft.createCards} onChange={(v) => { set('createCards', v); markCustom(); }} label="Создавать формы и карточки" />
                                <Switch small checked={draft.createPanel} onChange={(v) => { set('createPanel', v); markCustom(); }} label="Панель (panel)" />
                                <Switch small checked={draft.createModal} onChange={(v) => { set('createModal', v); markCustom(); }} label="Окно создания/правки (modal)" />
                                <Switch small checked={draft.createPage} onChange={(v) => { set('createPage', v); markCustom(); }} label="Полноэкранная (page)" />
                                <Switch small checked={draft.cardMenu} onChange={(v) => { set('cardMenu', v); markCustom(); }} label="Меню карточки (изменить/удалить)" />
                                <Switch small checked={draft.panelTabs} onChange={(v) => { set('panelTabs', v); markCustom(); }} label="Связи как вкладки" />
                            </div>
                            <Field label="Форма сущности" hint="Представление type: entity, куда добавляются виджеты/группы/карточки.">
                                <select className="ent-select" value={draft.entityViewId}
                                    onChange={(e) => { set('entityViewId', e.target.value); set('createEntityView', !e.target.value); markCustom(); }}>
                                    <option value="">— создать новую —</option>
                                    {entityViews.map((v) => (
                                        <option key={v.id} value={v.id}>{v.label || v.id} · {shortRef(String(v.entity ?? ''))}</option>
                                    ))}
                                </select>
                            </Field>
                            {!draft.entityViewId && (
                                <Switch small checked={draft.createEntityView} onChange={(v) => set('createEntityView', v)} label="Создать форму сущности" />
                            )}
                        </FormSection>

                        {draft.createCards && (
                            <FormSection title="Атрибуты" icon="✎" hint="Атрибуты формы создания/редактирования и просмотра. Обязательные должны быть в форме создания.">
                                <div className="act-kit__attrhead">
                                    <Segmented active={attrMode} onChange={(k) => setAttrMode(k as 'form' | 'view')}
                                        tabs={[{ key: 'form', label: 'Форма', count: draft.formAttrs.length }, { key: 'view', label: 'Просмотр', count: draft.viewAttrs.length }]} />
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
                                                <span className="act-kit__attrname"><span>{a.name || a.id}</span><code>{a.id}</code></span>
                                                {a.required && <span className="ent-pill ent-pill--warn">обяз.</span>}
                                            </label>
                                        );
                                    })}
                                </div>
                            </FormSection>
                        )}

                        {draft.createCards && draft.panelTabs && (
                            <FormSection title="Связи-вкладки" icon="⇄" hint="Виджеты связей (table/multi_select) как вкладки карточки.">
                                {draft.linkageTabs.length === 0 && <div className="ent-hint">У сущности нет связей.</div>}
                                <div className="act-kit__links">
                                    {draft.linkageTabs.map((t, i) => (
                                        <div key={`${t.linkage}:${t.side}`} className={cx('act-kit__link', t.enabled && 'act-kit__link--on')}>
                                            <input type="checkbox" className="ent-check" checked={t.enabled} onChange={(e) => setTab2(i, { enabled: e.target.checked })} />
                                            <div className="act-kit__linkbody">
                                                <b>{t.label}</b>
                                                <code>{t.linkage} · сторона {t.side} → {t.otherEntity}</code>
                                            </div>
                                            <select className="ent-select ent-select--sm" value={t.control} disabled={!t.enabled}
                                                onChange={(e) => setTab2(i, { control: e.target.value as 'table' | 'multi_select' })}>
                                                <option value="table">table</option>
                                                <option value="multi_select">multi_select</option>
                                            </select>
                                        </div>
                                    ))}
                                </div>
                            </FormSection>
                        )}

                        <FormSection title="Список" icon="☰" hint="Колонки, сортировка (из sorting сущности), фильтры, paging, обновление, выделение, клик по строке.">
                            <div className="act-kit__switches">
                                <Switch small checked={draft.createListView} onChange={(v) => { set('createListView', v); markCustom(); }} label="Создать список" />
                                <Switch small checked={draft.listSorting} onChange={(v) => set('listSorting', v)} label="Сортировка" />
                                <Switch small checked={draft.listPaging} onChange={(v) => set('listPaging', v)} label="Paging" />
                                <Switch small checked={draft.listSelection} onChange={(v) => set('listSelection', v)} label="Выделение строк" />
                                <Switch small checked={draft.rowClick} onChange={(v) => set('rowClick', v)} label="Клик → открытие карточки" />
                                <Switch small checked={draft.listRefresh} onChange={(v) => set('listRefresh', v)} label="Автообновление" />
                            </div>
                            <Field label="Списочное представление">
                                <select className="ent-select" value={draft.listViewId}
                                    onChange={(e) => { set('listViewId', e.target.value); set('createListView', !e.target.value); markCustom(); }}>
                                    <option value="">— создать новый —</option>
                                    {listViews.map((v) => (
                                        <option key={v.id} value={v.id}>{v.label || v.id} · {shortRef(String(v.source?.entity ?? ''))}</option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Колонки и фильтры" hint="Отметьте атрибуты: ✓ колонка, ⚲ фильтр.">
                                <div className="act-kit__attrs act-kit__attrs--short ent-scroll">
                                    {attrs.map((a) => {
                                        const col = draft.listColumns.includes(a.id);
                                        const flt = draft.listFilters.includes(a.id);
                                        return (
                                            <div key={a.id} className="act-kit__attr act-kit__attr--row">
                                                <label className="act-kit__attrcheck">
                                                    <input type="checkbox" className="ent-check" checked={col}
                                                        onChange={() => { set('listColumns', col ? draft.listColumns.filter((x) => x !== a.id) : [...draft.listColumns, a.id]); markCustom(); }} />
                                                    <TypeBadge type={a.dataType} compact />
                                                    <span className="act-kit__attrname"><span>{a.name || a.id}</span><code>{a.id}</code></span>
                                                </label>
                                                <button type="button" className={cx('ent-minichip', flt && 'ent-minichip--on')} title="Фильтр списка"
                                                    onClick={() => { set('listFilters', flt ? draft.listFilters.filter((x) => x !== a.id) : [...draft.listFilters, a.id]); markCustom(); }}>⚲</button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </Field>
                            {draft.listPaging && (
                                <Field label="Размеры страниц">
                                    <input className="ent-input" value={draft.pagingSizes.join(', ')}
                                        onChange={(e) => { const sizes = e.target.value.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0); set('pagingSizes', sizes.length ? sizes : [10, 50, 100]); set('pagingDefault', sizes[0] ?? 10); }}
                                        onKeyDown={(e) => e.stopPropagation()} />
                                </Field>
                            )}
                        </FormSection>

                        <FormSection title="Экшен-панель" icon="⌁" hint="Куда подключить виджеты действий.">
                            <div className="act-kit__switches">
                                <Switch small checked={draft.createWidgets} onChange={(v) => { set('createWidgets', v); markCustom(); }} label="Создавать виджеты действий" />
                                <Switch small checked={draft.wireEntity} onChange={(v) => set('wireEntity', v)} label="В панель формы" />
                                <Switch small checked={draft.wireList} onChange={(v) => set('wireList', v)} label="В панель списка" />
                                <Switch small checked={draft.wireCard} onChange={(v) => set('wireCard', v)} label="В панель карточки" />
                            </div>
                        </FormSection>
                    </div>

                    <div className="tvg__preview">
                        <nav className="tvg__tabs">
                            {([
                                { key: 'plan', label: 'Состав' },
                                { key: 'preview', label: 'Предпросмотр' },
                                { key: 'yaml', label: 'YAML' },
                                { key: 'checks', label: `Проверки${errors.length ? ` · ${errors.length}` : ''}` },
                            ] as Array<{ key: PreviewTab; label: string }>).map((t) => (
                                <button key={t.key} className={cx('tvg__tab', tab === t.key && 'tvg__tab--on')} onClick={() => setTab(t.key)}>{t.label}</button>
                            ))}
                            <div className="ent-toolbar__spacer" />
                            <button className="ent-btn ent-btn--sm" onClick={() => { setDraft(defaultUiKitDraft(schema, modelIndex, draft.entity)); setPreset('crud'); }}>↺ Сброс</button>
                        </nav>

                        <div className="tvg__previewbody ent-scroll">
                            {tab === 'plan' && (
                                <div className="act-kit__plan">
                                    <PlanGroup title="Действия" items={plan.actions.map((a) => ({ key: a.key, label: a.name, id: a.id, badge: a.type, exists: a.exists }))} />
                                    <PlanGroup title="Виджеты атрибутов" items={plan.attrWidgets.map((w) => ({ key: w.id, label: w.attribute, id: w.id, badge: 'attribute', exists: w.exists }))} />
                                    <PlanGroup title="Виджеты связей" items={plan.linkageWidgets.map((w) => ({ key: w.id, label: w.label, id: w.id, badge: `${w.control} · side ${w.side}`, exists: w.exists }))} />
                                    <PlanGroup title="Группы (блоки/формы/вкладки)" items={plan.groups.map((g) => ({ key: g.id, label: g.label, id: g.id, badge: g.type, exists: g.exists }))} />
                                    <PlanGroup title="Карточки" items={plan.cards.map((c) => ({ key: c.id, label: c.label, id: c.id, badge: c.type, exists: c.exists }))} />
                                    <PlanGroup title="Виджеты действий" items={plan.actionWidgets.map((w) => ({ key: w.id, label: w.label, id: w.id, badge: 'action', exists: w.exists }))} />
                                    <PlanGroup title="Подключение в панели" items={plan.wires.map((w) => ({ key: w.key, label: w.targetLabel, id: w.widgetId, badge: 'actionPanel', exists: w.exists }))} />
                                    {plan.list && (
                                        <PlanGroup title="Список" items={[{ key: 'list', label: `${plan.list.columns.length} колонок · ${plan.list.filters.length} фильтров`, id: plan.list.id, badge: plan.list.create ? 'list · новый' : 'list', exists: plan.list.exists }]} />
                                    )}
                                    {total === 0 && <div className="act-kit__nothing">✓ Всё уже существует — комплект полностью собран, изменений не требуется.</div>}
                                </div>
                            )}
                            {tab === 'preview' && <KitPreview plan={plan} draft={draft} schema={schema} modelIndex={modelIndex} />}
                            {tab === 'yaml' && <pre className="tvg__yaml">{yaml}</pre>}
                            {tab === 'checks' && (
                                <div className="tvg-checks">
                                    {plan.issues.length === 0 && <div className="tvg-checks__ok">✓ Комплект согласован: карточки найдены, панели определены.</div>}
                                    {plan.issues.map((i, k) => (
                                        <div key={k} className={cx('tvg-check', `tvg-check--${i.severity === 'info' ? 'warning' : i.severity}`)}>
                                            <span>{i.severity === 'error' ? '✕' : i.severity === 'warning' ? '⚠' : 'ℹ'}</span>
                                            <span>{i.message}</span>
                                        </div>
                                    ))}
                                    <div className="tvg-checks__facts">
                                        <div><span>Сущность</span><b>{entityInfo(schema, modelIndex, fqidOf(schema, draft.entity)).name}</b></div>
                                        <div><span>Форма</span><b>{plan.entityView.id || '—'}</b></div>
                                        <div><span>Список</span><b>{plan.list?.id || '—'}</b></div>
                                        <div><span>Новых элементов</span><b>{total}</b></div>
                                        <div><span>Предупреждений</span><b>{warnings.length}</b></div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <footer className="tvg__foot">
                    <span className="ent-hint">
                        Будет создано: {plan.counts.actions} действий · {plan.counts.widgets} виджетов · {plan.counts.groups} групп · {plan.counts.cards} карточек · {plan.counts.wires} подключений
                    </span>
                    <div className="ent-toolbar__spacer" />
                    {!canApply && <span className="tvg__gate">Исправьте ошибки на вкладке «Проверки»</span>}
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canApply} onClick={apply}>Создать комплект</button>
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
                {items.some((i) => !i.exists) && <span className="ent-pill ent-pill--accent">+{items.filter((i) => !i.exists).length}</span>}
            </div>
            {items.map((i) => (
                <div key={i.key} className={cx('act-kit__item', i.exists && 'act-kit__item--exists')}>
                    <span className="act-kit__itemmark">{i.exists ? '↺' : '+'}</span>
                    <span className="act-kit__itemlabel">{i.label}</span>
                    <code className="act-kit__itemid">{i.id}</code>
                    <span className="ent-pill">{i.badge}</span>
                </div>
            ))}
        </section>
    );
};
import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { SchemaSelect, type SchemaSelectOption } from '../../ui/SchemaSelect';
import { ViewSelect } from '../../ui/ViewSelect';
import type { DomainSchema, MixinSchema, MixinViewSchema } from '../../types';
import { InlineText, Segmented } from '../entities/ui';
import {
    addChangeDeleteItem, addNestedAddItem, addReplaceItem, findMixinIndex,
    nestedAddKey, removeChangeDeleteItem, removeNestedAddItem, removeReplaceItem,
    setChangeAddPosition, setMixinViewMode, setMixinViewType, setNestedAddPosition,
    setReplaceScalar, setFromView, updateChangeDeleteItem, updateMixinViewField,
    updateNestedAddItem, updateReplaceItem, type NestedAddGroup,
} from './mixins-handlers';
import { MIXIN_VIEW_TYPES, resolveMixinViewContext } from './mixin-model';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

interface Opt { value: string; label: string; hint?: string }

const toOptions = (items: Array<{ id: string; type?: string; label?: string }>): SchemaSelectOption[] =>
    items.map((x) => ({
        value: x.id, name: x.label && x.label !== x.id ? x.label : x.id,
        id: x.id, domain: '', hint: x.type,
    }));

/** Плоский список ссылок (delete / replace / components). */
const RefList: FC<{
    title: string;
    items: any[];
    refKey: string;
    options: Opt[];
    withLabel?: boolean;
    onAdd: () => void;
    onRemove: (i: number) => void;
    onChange: (i: number, field: string, value: string) => void;
}> = ({ title, items, refKey, options, withLabel, onAdd, onRemove, onChange }) => (
    <div className="mx-reflist">
        <div className="mx-reflist__head">
            <span className="ent-label">{title} ({items.length})</span>
            <button className="ent-btn ent-btn--sm" onClick={onAdd}>+ элемент</button>
        </div>
        {items.map((it, i) => (
            <div key={i} className="mx-reflist__row">
                <SchemaSelect
                    value={String(it?.[refKey] ?? '') || null}
                    onChange={(v) => onChange(i, refKey, v ?? '')}
                    options={toOptions(options.map((o) => ({ id: o.value, label: o.label, type: o.hint })))}
                    currentDomainId=""
                    placeholder={`— ${refKey} —`}
                    title={title}
                    ariaLabel={title}
                />
                {withLabel && (
                    <input
                        className="ent-input mx-reflist__label"
                        value={String(it?.label ?? '')}
                        placeholder="label"
                        onChange={(e) => onChange(i, 'label', e.target.value)}
                    />
                )}
                <button className="ent-iconbtn ent-iconbtn--danger" onClick={() => onRemove(i)}>×</button>
            </div>
        ))}
    </div>
);

/** Позиция вставки: top / end / after. */
const Position: FC<{
    value: any;
    options: Opt[];
    onChange: (p: { type: string; after?: string } | undefined) => void;
}> = ({ value, options, onChange }) => (
    <div className="mx-position">
        <span className="ent-hint">Позиция:</span>
        <Segmented
            active={value?.type ?? 'none'}
            onChange={(k) => onChange(k === 'none' ? undefined : { type: k, ...(k === 'after' && value?.after ? { after: value.after } : {}) })}
            tabs={[
                { key: 'none', label: '—' },
                { key: 'top', label: 'В начало' },
                { key: 'end', label: 'В конец' },
                { key: 'after', label: 'После' },
            ]}
        />
        {value?.type === 'after' && (
            <SchemaSelect
                value={value?.after ?? null}
                onChange={(v) => onChange({ type: 'after', after: v ?? undefined })}
                options={toOptions(options.map((o) => ({ id: o.value, label: o.label, type: o.hint })))}
                currentDomainId=""
                placeholder="— после элемента —"
                title="После элемента"
                ariaLabel="После элемента"
            />
        )}
    </div>
);

/** Вложенная группа add: { tabs: { tabs: [...], position } } и т.п. */
const NestedAdd: FC<{
    mixinId: string; viewIdx: number;
    group: NestedAddGroup;
    title: string;
    items: any[];
    options: Opt[];
    positionOptions: Opt[];
    withLabel?: boolean;
    position: any;
}> = ({ mixinId, viewIdx, group, title, items, options, positionOptions, withLabel, position }) => {
    const commit = useEditorStore((s) => s.commit);
    const key = nestedAddKey(group);
    return (
        <div className="mx-nested">
            <RefList
                title={title}
                items={items}
                refKey={key}
                options={options}
                withLabel={withLabel}
                onAdd={() => commit((d) => addNestedAddItem(d, mixinId, viewIdx, group, { [key]: '' }))}
                onRemove={(i) => commit((d) => removeNestedAddItem(d, mixinId, viewIdx, group, i))}
                onChange={(i, f, v) => commit((d) => updateNestedAddItem(d, mixinId, viewIdx, group, i, f, v))}
            />
            <Position
                value={position}
                options={positionOptions}
                onChange={(p) => commit((d) => setNestedAddPosition(d, mixinId, viewIdx, group, p))}
            />
        </div>
    );
};

/** Компоненты {widget} / {block} для tab и form. */
const Components: FC<{
    items: any[];
    widgets: Opt[];
    blocks: Opt[];
    onAdd: (kind: 'widget' | 'block') => void;
    onRemove: (i: number) => void;
    onChange: (i: number, item: Record<string, unknown>) => void;
}> = ({ items, widgets, blocks, onAdd, onRemove, onChange }) => (
    <div className="mx-reflist">
        <div className="mx-reflist__head">
            <span className="ent-label">Компоненты ({items.length})</span>
            <button className="ent-btn ent-btn--sm" onClick={() => onAdd('widget')}>+ виджет</button>
            <button className="ent-btn ent-btn--sm" onClick={() => onAdd('block')}>+ блок</button>
        </div>
        {items.map((it, i) => {
            const kind: 'widget' | 'block' = it?.block !== undefined ? 'block' : 'widget';
            const opts = kind === 'widget' ? widgets : blocks;
            return (
                <div key={i} className="mx-reflist__row">
                    <Segmented
                        active={kind}
                        onChange={(k) => onChange(i, k === 'widget' ? { widget: '' } : { block: '' })}
                        tabs={[{ key: 'widget', label: '▦' }, { key: 'block', label: '⊞' }]}
                    />
                    <SchemaSelect
                        value={String(it?.[kind] ?? '') || null}
                        onChange={(v) => onChange(i, { [kind]: v ?? '' })}
                        options={toOptions(opts.map((o) => ({ id: o.value, label: o.label, type: o.hint })))}
                        currentDomainId=""
                        placeholder={`— ${kind} —`}
                        title="Компонент"
                        ariaLabel="Компонент"
                    />
                    <button className="ent-iconbtn ent-iconbtn--danger" onClick={() => onRemove(i)}>×</button>
                </div>
            );
        })}
    </div>
);

interface Props {
    mixin: MixinSchema;
    viewIdx: number;
    view: MixinViewSchema;
    onRemove: () => void;
    /** Схема домена целевой сущности (для кросс-доменных примесей). */
    targetSchema?: DomainSchema;
}

export const MixinViewEditor: FC<Props> = ({ mixin, viewIdx, view, onRemove, targetSchema }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const domain = schema.metadata.id.toLowerCase();
    const targetDomainId = (targetSchema ?? schema).metadata.id.toLowerCase();
    const type = view.type;
    const isViewMixin = mixin.type === 'view';
    const mode: 'change' | 'replace' = view.replace !== undefined ? 'replace' : 'change';
    const add = view.change?.add ?? {};
    const del = view.change?.delete ?? {};
    const replace = view.replace ?? {};

    const ctx = useMemo(() => resolveMixinViewContext(schema, mixin, view, targetSchema), [schema, mixin, view, targetSchema]);
    const opts = (items: Array<{ id: string; type?: string; label?: string }>): Opt[] =>
        items.map((x) => ({ value: x.id, label: x.label && x.label !== x.id ? x.label : x.id, hint: x.type }));

    const sourceTabs = opts(ctx.sourceGroups.filter((g) => g.type === 'tab'));
    const targetTabs = opts(ctx.targetGroups.filter((g) => g.type === 'tab'));
    const sourceWidgets = opts(ctx.sourceWidgets);
    const targetWidgets = opts(ctx.targetWidgets);
    const sourceGroups = opts(ctx.sourceGroups);
    const targetGroups = opts(ctx.targetGroups);
    const actions = opts(ctx.actions.map((a) => ({ id: a.id, label: a.name })));
    const columns = useMemo((): Opt[] => {
        const list = schema.views.find((v) => v.id === view.to?.list);
        return arr((list?.table as any)?.columns).filter((c) => c?.id)
            .map((c) => ({ value: c.id, label: c.label ?? c.attribute ?? c.id, hint: c.attribute }));
    }, [schema.views, view.to?.list]);

    const setPath = (path: readonly (string | number)[], value: unknown) =>
        commit((d) => updateMixinViewField(d, mixin.id, viewIdx, path, value));

    const sourceViewOptions = useMemo((): SchemaSelectOption[] =>
        schema.views.filter((v) => v.type === 'entity').map((v) => ({
            value: v.id, name: v.label || v.id, id: v.id, domain,
            hint: `${v.entity ?? ''}${v.isMixin ? ' · isMixin' : ''}`,
        })), [schema.views, domain]);

    const scalarPicker = (field: 'form' | 'list' | 'block', value: string, options: Opt[], title: string) => (
        <div className="mx-field">
            <span className="ent-label">{title}</span>
            {field === 'list' ? (
                <ViewSelect value={value || null} onChange={(v) => setPath(['change', 'add', 'list'], v ?? undefined)} filterType={['list']} allowOtherDomains={false} />
            ) : (
                <SchemaSelect
                    value={value || null}
                    onChange={(v) => setPath(['change', 'add', field], v ?? undefined)}
                    options={toOptions(options.map((o) => ({ id: o.value, label: o.label, type: o.hint })))}
                    currentDomainId={domain}
                    placeholder={`— ${title.toLowerCase()} —`}
                    title={title}
                    ariaLabel={title}
                />
            )}
        </div>
    );

    return (
        <div className="ent-constraint mx-view">
            <div className="ent-constraint__head">
                <span className="ent-constraint__kind">{MIXIN_VIEW_TYPES.find((t) => t.value === type)?.glyph ?? '▦'}</span>
                <InlineText
                    mono
                    value={String(view.id ?? '')}
                    placeholder="id представления"
                    onCommit={(v) => setPath(['id'], v || undefined)}
                />
                <select
                    className="ent-select mx-view__type"
                    value={type}
                    onChange={(e) => commit((d) => setMixinViewType(d, mixin.id, viewIdx, e.target.value as any))}
                >
                    {MIXIN_VIEW_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.glyph} {t.label} ({t.value})</option>
                    ))}
                </select>
                {isViewMixin && (
                    <Segmented
                        active={mode}
                        onChange={(k) => commit((d) => setMixinViewMode(d, mixin.id, viewIdx, k as 'change' | 'replace'))}
                        tabs={[
                            { key: 'change', label: 'Изменение', title: 'change: добавление и удаление элементов' },
                            { key: 'replace', label: 'Замена', title: 'replace: замена элементов целиком' },
                        ]}
                    />
                )}
                <div className="ent-toolbar__spacer" />
                <button className="ent-iconbtn ent-iconbtn--danger" title="Удалить представление примеси" onClick={onRemove}>×</button>
            </div>

            <div className="mx-view__body">
                <div className="mx-field">
                    <span className="ent-label">Куда (to.{type})</span>
                    {type === 'panel' || type === 'page' ? (
                        <SchemaSelect
                            value={typeof view.to?.[type] === 'string' ? (view.to as any)[type] : null}
                            onChange={(v) => setPath(['to', type], v ?? undefined)}
                            options={ctx.innerCards.map((c) => ({ value: c.id, name: c.label && c.label !== c.id ? c.label : c.id, id: c.id, domain: targetDomainId, hint: c.type }))}
                            currentDomainId={targetDomainId}
                            placeholder="— карточка целевой сущности —"
                            title="Целевая карточка"
                            ariaLabel="Целевая карточка"
                        />
                    ) : type === 'list' ? (
                        <SchemaSelect
                            value={typeof view.to?.list === 'string' ? view.to.list : null}
                            onChange={(v) => setPath(['to', 'list'], v ?? undefined)}
                            options={ctx.lists.map((l) => ({ value: l.id, name: l.label && l.label !== l.id ? l.label : l.id, id: l.id, domain: targetDomainId, hint: 'list' }))}
                            currentDomainId={targetDomainId}
                            placeholder="— целевой список —"
                            title="Целевой список"
                            ariaLabel="Целевой список"
                        />
                    ) : (
                        <SchemaSelect
                            value={typeof view.to?.[type] === 'string' ? (view.to as any)[type] : null}
                            onChange={(v) => setPath(['to', type], v ?? undefined)}
                            options={toOptions((type === 'tab' ? ctx.targetGroups.filter((g) => g.type === 'tab') : ctx.targetGroups)
                                .map((g) => ({ id: g.id, label: g.label, type: g.type })))}
                            currentDomainId={domain}
                            placeholder="— группа целевого представления —"
                            title="Целевая группа"
                            ariaLabel="Целевая группа"
                        />
                    )}
                </div>

                {isViewMixin && type !== 'list' && (
                    <div className="mx-field">
                        <span className="ent-label">Откуда (fromView)</span>
                        <SchemaSelect
                            value={view.fromView || null}
                            onChange={(v) => commit((d) => setFromView(d, mixin.id, viewIdx, v ?? ''))}
                            options={sourceViewOptions}
                            currentDomainId={domain}
                            placeholder="— исходное представление (isMixin) —"
                            title="Исходное представление"
                            ariaLabel="Исходное представление"
                        />
                    </div>
                )}

                {/* ============ change.add ============ */}
                {mode === 'change' && (
                    <div className="mx-section">
                        <div className="mx-section__title">Добавление (change.add)</div>
                        {type === 'panel' && (
                            <>
                                <NestedAdd mixinId={mixin.id} viewIdx={viewIdx} group="tabs" title="Вкладки"
                                    items={arr(add.tabs?.tabs)} options={sourceTabs} positionOptions={targetGroups}
                                    withLabel position={add.tabs?.position} />
                                <NestedAdd mixinId={mixin.id} viewIdx={viewIdx} group="menu" title="Меню"
                                    items={arr(add.menu?.menu)} options={actions} positionOptions={actions}
                                    withLabel position={add.menu?.position} />
                            </>
                        )}
                        {type === 'page' && (
                            <>
                                {scalarPicker('block', String(add.block ?? ''), sourceGroups, 'Блок')}
                                <NestedAdd mixinId={mixin.id} viewIdx={viewIdx} group="tabs" title="Вкладки"
                                    items={arr(add.tabs?.tabs)} options={sourceTabs} positionOptions={targetGroups}
                                    withLabel position={add.tabs?.position} />
                                <NestedAdd mixinId={mixin.id} viewIdx={viewIdx} group="actionPanel" title="Панель действий"
                                    items={arr(add.actionPanel?.actionPanel)} options={sourceWidgets.filter((w) => w.hint === 'action')}
                                    positionOptions={targetWidgets} withLabel position={add.actionPanel?.position} />
                            </>
                        )}
                        {type === 'form' && (
                            <>
                                {scalarPicker('form', String(add.form ?? ''), sourceGroups.filter((g) => g.hint === 'form'), 'Форма-источник')}
                                <Position value={add.position} options={targetWidgets}
                                    onChange={(p) => commit((d) => setChangeAddPosition(d, mixin.id, viewIdx, p))} />
                            </>
                        )}
                        {type === 'tab' && (
                            <>
                                <Components
                                    items={arr(add.components)} widgets={sourceWidgets} blocks={sourceGroups}
                                    onAdd={(kind) => setPath(['change', 'add', 'components', arr(add.components).length], kind === 'widget' ? { widget: '' } : { block: '' })}
                                    onRemove={(i) => commit((d) => {
                                        d.doc.deleteIn(['mixins', findMixinIndex(d, mixin.id), 'views', viewIdx, 'change', 'add', 'components', i]);
                                    })}
                                    onChange={(i, item) => setPath(['change', 'add', 'components', i], item)}
                                />
                                <Position value={add.position} options={targetWidgets}
                                    onChange={(p) => setPath(['change', 'add', 'position'], p)} />
                            </>
                        )}
                        {type === 'list' && (
                            <>
                                {scalarPicker('list', String(add.list ?? ''), [], 'Список-источник')}
                                <Position value={add.position} options={columns}
                                    onChange={(p) => setPath(['change', 'add', 'position'], p)} />
                            </>
                        )}
                    </div>
                )}

                {/* ============ change.delete ============ */}
                {mode === 'change' && isViewMixin && (
                    <div className="mx-section">
                        <div className="mx-section__title">Удаление (change.delete)</div>
                        {type === 'panel' && (
                            <>
                                <RefList title="Вкладки" items={arr(del.tabs)} refKey="tab" options={targetTabs}
                                    onAdd={() => commit((d) => addChangeDeleteItem(d, mixin.id, viewIdx, 'tabs', { tab: '' }))}
                                    onRemove={(i) => commit((d) => removeChangeDeleteItem(d, mixin.id, viewIdx, 'tabs', i))}
                                    onChange={(i, f, v) => commit((d) => updateChangeDeleteItem(d, mixin.id, viewIdx, 'tabs', i, f, v))} />
                                <RefList title="Меню" items={arr(del.menu)} refKey="action" options={actions}
                                    onAdd={() => commit((d) => addChangeDeleteItem(d, mixin.id, viewIdx, 'menu', { action: '' }))}
                                    onRemove={(i) => commit((d) => removeChangeDeleteItem(d, mixin.id, viewIdx, 'menu', i))}
                                    onChange={(i, f, v) => commit((d) => updateChangeDeleteItem(d, mixin.id, viewIdx, 'menu', i, f, v))} />
                            </>
                        )}
                        {type === 'page' && (
                            <>
                                <RefList title="Панель действий" items={arr(del.actionPanel)} refKey="widget" options={targetWidgets}
                                    onAdd={() => commit((d) => addChangeDeleteItem(d, mixin.id, viewIdx, 'actionPanel', { widget: '' }))}
                                    onRemove={(i) => commit((d) => removeChangeDeleteItem(d, mixin.id, viewIdx, 'actionPanel', i))}
                                    onChange={(i, f, v) => commit((d) => updateChangeDeleteItem(d, mixin.id, viewIdx, 'actionPanel', i, f, v))} />
                                <RefList title="Вкладки" items={arr(del.tabs)} refKey="tab" options={targetTabs}
                                    onAdd={() => commit((d) => addChangeDeleteItem(d, mixin.id, viewIdx, 'tabs', { tab: '' }))}
                                    onRemove={(i) => commit((d) => removeChangeDeleteItem(d, mixin.id, viewIdx, 'tabs', i))}
                                    onChange={(i, f, v) => commit((d) => updateChangeDeleteItem(d, mixin.id, viewIdx, 'tabs', i, f, v))} />
                            </>
                        )}
                        {(type === 'form' || type === 'tab') && (
                            <Components
                                items={arr(del.components)} widgets={targetWidgets} blocks={targetGroups}
                                onAdd={(kind) => commit((d) => addChangeDeleteItem(d, mixin.id, viewIdx, 'components', kind === 'widget' ? { widget: '' } : { block: '' }))}
                                onRemove={(i) => commit((d) => removeChangeDeleteItem(d, mixin.id, viewIdx, 'components', i))}
                                onChange={(i, item) => setPath(['change', 'delete', 'components', i], item)}
                            />
                        )}
                        {type === 'list' && (
                            <>
                                <RefList title="Панель действий" items={arr(del.actionPanel)} refKey="widget" options={targetWidgets}
                                    onAdd={() => commit((d) => addChangeDeleteItem(d, mixin.id, viewIdx, 'actionPanel', { widget: '' }))}
                                    onRemove={(i) => commit((d) => removeChangeDeleteItem(d, mixin.id, viewIdx, 'actionPanel', i))}
                                    onChange={(i, f, v) => commit((d) => updateChangeDeleteItem(d, mixin.id, viewIdx, 'actionPanel', i, f, v))} />
                                <RefList title="Колонки" items={arr(del.columns)} refKey="column" options={columns}
                                    onAdd={() => commit((d) => addChangeDeleteItem(d, mixin.id, viewIdx, 'columns', { column: '' }))}
                                    onRemove={(i) => commit((d) => removeChangeDeleteItem(d, mixin.id, viewIdx, 'columns', i))}
                                    onChange={(i, f, v) => commit((d) => updateChangeDeleteItem(d, mixin.id, viewIdx, 'columns', i, f, v))} />
                            </>
                        )}
                    </div>
                )}

                {/* ============ replace ============ */}
                {mode === 'replace' && isViewMixin && (
                    <div className="mx-section">
                        <div className="mx-section__title">Замена (replace)</div>
                        {type === 'panel' && (
                            <>
                                <RefList title="Вкладки" items={arr(replace.tabs)} refKey="tab" options={sourceTabs}
                                    onAdd={() => commit((d) => addReplaceItem(d, mixin.id, viewIdx, 'tabs', { tab: '' }))}
                                    onRemove={(i) => commit((d) => removeReplaceItem(d, mixin.id, viewIdx, 'tabs', i))}
                                    onChange={(i, f, v) => commit((d) => updateReplaceItem(d, mixin.id, viewIdx, 'tabs', i, f, v))} />
                                <RefList title="Меню" items={arr(replace.menu)} refKey="action" options={actions}
                                    onAdd={() => commit((d) => addReplaceItem(d, mixin.id, viewIdx, 'menu', { action: '' }))}
                                    onRemove={(i) => commit((d) => removeReplaceItem(d, mixin.id, viewIdx, 'menu', i))}
                                    onChange={(i, f, v) => commit((d) => updateReplaceItem(d, mixin.id, viewIdx, 'menu', i, f, v))} />
                            </>
                        )}
                        {type === 'page' && (
                            <>
                                <div className="mx-field">
                                    <span className="ent-label">Блок</span>
                                    <SchemaSelect
                                        value={String(replace.block ?? '') || null}
                                        onChange={(v) => commit((d) => setReplaceScalar(d, mixin.id, viewIdx, 'block', v ?? ''))}
                                        options={toOptions(ctx.sourceGroups.map((g) => ({ id: g.id, label: g.label, type: g.type })))}
                                        currentDomainId={domain} placeholder="— блок-источник —" title="Блок" ariaLabel="Блок"
                                    />
                                </div>
                                <RefList title="Вкладки" items={arr(replace.tabs)} refKey="tab" options={sourceTabs}
                                    onAdd={() => commit((d) => addReplaceItem(d, mixin.id, viewIdx, 'tabs', { tab: '' }))}
                                    onRemove={(i) => commit((d) => removeReplaceItem(d, mixin.id, viewIdx, 'tabs', i))}
                                    onChange={(i, f, v) => commit((d) => updateReplaceItem(d, mixin.id, viewIdx, 'tabs', i, f, v))} />
                                <RefList title="Панель действий" items={arr(replace.actionPanel)} refKey="widget" options={sourceWidgets}
                                    onAdd={() => commit((d) => addReplaceItem(d, mixin.id, viewIdx, 'actionPanel', { widget: '' }))}
                                    onRemove={(i) => commit((d) => removeReplaceItem(d, mixin.id, viewIdx, 'actionPanel', i))}
                                    onChange={(i, f, v) => commit((d) => updateReplaceItem(d, mixin.id, viewIdx, 'actionPanel', i, f, v))} />
                            </>
                        )}
                        {type === 'form' && (
                            <div className="mx-field">
                                <span className="ent-label">Форма</span>
                                <SchemaSelect
                                    value={String(replace.form ?? '') || null}
                                    onChange={(v) => commit((d) => setReplaceScalar(d, mixin.id, viewIdx, 'form', v ?? ''))}
                                    options={toOptions(ctx.sourceGroups.filter((g) => g.type === 'form').map((g) => ({ id: g.id, label: g.label, type: g.type })))}
                                    currentDomainId={domain} placeholder="— форма-источник —" title="Форма" ariaLabel="Форма"
                                />
                            </div>
                        )}
                        {type === 'tab' && (
                            <Components
                                items={arr(replace.components)} widgets={sourceWidgets} blocks={sourceGroups}
                                onAdd={(kind) => commit((d) => addReplaceItem(d, mixin.id, viewIdx, 'components', kind === 'widget' ? { widget: '' } : { block: '' }))}
                                onRemove={(i) => commit((d) => removeReplaceItem(d, mixin.id, viewIdx, 'components', i))}
                                onChange={(i, item) => setPath(['replace', 'components', i], item)}
                            />
                        )}
                        {type === 'list' && (
                            <div className="mx-field">
                                <span className="ent-label">Список</span>
                                <ViewSelect
                                    value={String(replace.list ?? '') || null}
                                    onChange={(v) => commit((d) => setReplaceScalar(d, mixin.id, viewIdx, 'list', v ?? ''))}
                                    filterType={['list']} allowOtherDomains={false}
                                />
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

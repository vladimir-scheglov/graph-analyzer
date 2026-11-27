import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { cx, EmptyState, InlineText, Segmented, Switch, useRowDrag } from '../entities/ui';
import { RefPicker, Row, SectionCard, Stepper, ToggleRow } from './view-ui';
import {
    entityInfo, entityOptionsFor, fqidOf, shortRef, VIEW_TYPES, viewTypeMeta,
} from './view-model';
import {
    addView, listAdd, listMove, listRemove, listSet, panelAdd, panelList,
    availableWidgets, uid, updateViewPath, viewBase,
} from './view-handlers';
import { EntityStructureWorkspace } from './structure/EntityStructureWorkspace';
import { ViewJoinsEditor } from './ViewJoinsEditor';
import { ViewSourceJoins } from './ViewSourceJoins';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

interface Props { viewId: string; raw: Record<string, unknown> }

export const ViewMainTab: FC<Props> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const type = str(raw.type);
    const meta = viewTypeMeta(type);
    const set = (path: readonly (string | number)[], value: unknown) =>
        commit((d) => updateViewPath(d, viewId, path, value));

    const entities = useMemo(() => entityOptionsFor(schema, modelIndex), [schema, modelIndex]);
    const listViews = useMemo(
        () => (schema.views as any[]).filter((v) => v.type === 'list')
            .map((v) => ({ value: v.id, label: v.label || v.id, hint: v.id, group: 'Списки', badge: shortRef(String(v.source?.entity ?? '')) })),
        [schema.views],
    );
    const viewOptions = useMemo(
        () => (schema.views as any[]).filter((v) => ['list', 'tree'].includes(v.type))
            .map((v) => ({ value: v.id, label: v.label || v.id, hint: v.id, group: v.type === 'tree' ? 'Деревья' : 'Списки', badge: v.type })),
        [schema.views],
    );

    const inheritsOptions = useMemo(
        () => (schema.views as any[]).filter((v) => v.type === type && v.id !== viewId)
            .map((v) => ({ value: v.id, label: v.label || v.id, hint: v.id, group: 'Текущий домен', badge: v.type })),
        [schema.views, type, viewId],
    );

    const widgetOptions = useMemo(
        () => availableWidgets(doc, schema, viewId, ['action']).map((w) => ({
            value: w.value, label: w.label, hint: w.hint, group: w.group, badge: w.badge,
        })),
        [doc, schema, viewId],
    );

    const panel = panelList(doc, viewId, ['actionPanel']);
    const panelDrag = useRowDrag(
        (f, t) => commit((d) => listMove(d, viewId, ['actionPanel'], f, t)), panel.length > 1,
    );

    return (
        <div className="vw-main">
            <SectionCard title="Тип и назначение" hint={meta.details} tone={meta.hue}>
                <div className="vw-typegrid">
                    {VIEW_TYPES.map((t) => (
                        <button
                            key={t.value} type="button"
                            className={cx('vw-typebtn', t.value === type && 'vw-typebtn--on')}
                            style={{ ['--t-hue' as never]: `var(${t.hue})` }}
                            title={`${t.label} — ${t.hint}`}
                            onClick={() => {
                                if (t.value === type) return;
                                toast.warning('Тип представления нельзя изменить',
                                    'Создайте новое представление нужного типа и перенесите настройки — структура типов несовместима.');
                            }}
                        >
                            <span className="vw-typebtn__glyph">{t.glyph}</span>
                            <span className="vw-typebtn__label">{t.short}</span>
                        </button>
                    ))}
                </div>
                <div className="ent-grid ent-grid--1" style={{ marginTop: 12 }}>
                    <Row label="Описание">
                        <InlineText
                            multiline value={str(raw.description)} placeholder="Назначение представления (видно только в схеме)"
                            onCommit={(v) => set(['description'], v || undefined)}
                        />
                    </Row>
                    {['entity', 'list'].includes(type) && (
                        <Row label="Наследовать из" hint="Виджеты, группы, карточки, столбцы и панель действий наследуются от родительского представления">
                            <RefPicker
                                value={str(raw.inherits)} options={inheritsOptions} glyph="↳"
                                placeholder="Родительское представление"
                                onChange={(v) => set(['inherits'], v || undefined)}
                            />
                        </Row>
                    )}
                </div>
            </SectionCard>

            {/* ---------- Сущность ---------- */}
            {meta.needsEntity && (
                <SectionCard title="◈ Сущность" hint="Объекты этой сущности отображаются в представлении">
                    <Row label="Сущность">
                        <RefPicker
                            value={type === 'list' ? str((raw.source as any)?.entity) : str(raw.entity)}
                            options={entities} glyph="◈" placeholder="Сущность"
                            onChange={(v) => {
                                if (type === 'list') set(['source'], { type: 'operational', entity: v });
                                else set(['entity'], v);
                            }}
                        />
                    </Row>

                    {(type === 'list' || (type === 'tree' && str(raw.variant) !== 'splitted')) && (
                        <ViewSourceJoins viewId={viewId} raw={raw} />
                    )}
                </SectionCard>
            )}

            {/* ---------- Панель действий ---------- */}
            {['list', 'tree'].includes(type) && (
                <SectionCard
                    title="Панель действий" tone="--ent-green"
                    hint="Порядок записей определяет последовательность кнопок над таблицей"
                    extra={<span className="ent-pill ent-pill--accent">{panel.length}</span>}
                >
                    {panel.length === 0 && <div className="ent-hint">Кнопок нет. Добавьте виджет действия ниже.</div>}
                    {panel.map((ref, i) => (
                        <div key={`${ref}-${i}`} className={cx('vw-item', panelDrag.rowClass(i))} {...panelDrag.row(i)}>
                            <span className="vw-item__ord">{i + 1}</span>
                            <span className="ent-drag" {...(panelDrag.handle(i) as any)}>⋮⋮</span>
                            <span className="vw-item__glyph">▶</span>
                            <span className="vw-item__label">{ref}</span>
                            <div className="ent-toolbar__spacer" />
                            <button
                                className="ent-iconbtn ent-iconbtn--danger" title="Убрать из панели"
                                onClick={() => commit((d) => listRemove(d, viewId, ['actionPanel'], i))}
                            >×</button>
                        </div>
                    ))}
                    <div className="vw-addrow">
                        <RefPicker
                            value="" options={widgetOptions.filter((w) => !panel.includes(w.value))}
                            glyph="▦" placeholder="Виджет действия"
                            onChange={(v) => { if (v) commit((d) => panelAdd(d, viewId, ['actionPanel'], v)); }}
                        />
                    </div>
                </SectionCard>
            )}

            {/* ---------- Дерево ---------- */}
            {type === 'tree' && <TreeSettings viewId={viewId} raw={raw} set={set} listViews={listViews} />}

            {/* ---------- Вкладки со списками ---------- */}
            {type === 'tabs_list' && <TabsListSettings viewId={viewId} raw={raw} listViews={listViews} />}

            {/* ---------- Дашборд ---------- */}
            {type === 'dashboard' && <DashboardSettings viewId={viewId} raw={raw} set={set} />}

            {/* ---------- Навигация ---------- */}
            {type === 'dashboard_tree' && <NavTreeSettings viewId={viewId} raw={raw} viewOptions={viewOptions} />}

            {type === 'entity' && (
                <EntityStructureWorkspace viewId={viewId} onSelect={select} modelIndex={modelIndex} />
            )}
        </div>
    );
};

// ============ Дерево ============
const TreeSettings: FC<{
    viewId: string; raw: Record<string, unknown>;
    set: (p: readonly (string | number)[], v: unknown) => void;
    listViews: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
}> = ({ viewId, raw, set, listViews }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const tree = schema.trees.find((t) => t.id === str(raw.tree));
    const variant = str(raw.variant) || 'merged';
    const ordering = raw.ordering;
    const orderingOn = typeof ordering === 'object' ? !!(ordering as any)?.enabled : !!ordering;

    return (
        <>
            <SectionCard title="Дерево и вариант" tone="--ent-green" hint="Вариант определяет, будет ли дерево объединено с таблицей или разделено на каталог">
                <Row label="Дерево">
                    <RefPicker
                        value={str(raw.tree)} glyph="⌸" placeholder="Дерево связей"
                        options={schema.trees.map((t) => ({
                            value: t.id, label: t.name || t.id, hint: t.id, group: 'Деревья домена', badge: t.type,
                        }))}
                        onChange={(v) => set(['tree'], v)}
                    />
                </Row>
                <Row label="Вариант">
                    <Segmented
                        active={variant}
                        onChange={(k) => {
                            set(['variant'], k);
                            if (k === 'merged') { set(['list'], undefined); set(['showLeaf'], undefined); }
                            else set(['showLeaf'], undefined);
                        }}
                        tabs={[
                            { key: 'merged', label: '≡ Дерево в списке' },
                            { key: 'splitted', label: '▥ Каталог' },
                        ]}
                    />
                </Row>
                {tree?.type === 'multiparent' && variant !== 'splitted' && (
                    <div className="ent-banner ent-banner--error">Дерево multiparent поддерживается только каталогом.</div>
                )}
                <Row label="Узлов за раз">
                    <Stepper
                        value={typeof raw.nodeChunkSize === 'number' ? raw.nodeChunkSize : 20}
                        min={1} max={100} step={5}
                        onChange={(v) => set(['nodeChunkSize'], v)}
                    />
                </Row>
                <ToggleRow
                    label="Упорядочивание узлов" checked={orderingOn}
                    onChange={(v) => set(['ordering'], v ? true : undefined)}
                    hint={tree && tree.type !== 'orderable' ? 'Дерево не orderable — включение приведёт к ошибке валидации' : 'Пользователь сможет менять порядок узлов'}
                />
                <Row label="Перезагрузка">
                    <Segmented
                        active={str(raw.reloadStrategy) || 'smart'}
                        onChange={(k) => set(['reloadStrategy'], k === 'smart' ? undefined : k)}
                        tabs={[{ key: 'smart', label: 'Умная' }, { key: 'all', label: 'Полная' }]}
                    />
                </Row>
                <ToggleRow
                    label="Перезагружать при раскрытии узла" checked={raw.reloadOnExpand === true}
                    onChange={(v) => set(['reloadOnExpand'], v ? true : undefined)}
                />
            </SectionCard>

            {variant === 'splitted' && (
                <SectionCard title="Каталог" tone="--ent-teal" hint="Список объектов листового узла отображается в отдельном окне">
                    <Row label="Список листьев">
                        <RefPicker
                            value={str(raw.list)} options={listViews} glyph="☰" placeholder="Списочное представление"
                            onChange={(v) => set(['list'], v)}
                        />
                    </Row>
                    <Row label="Заголовок каталога">
                        <InlineText value={str(raw.catalogTitle)} placeholder="Объекты" onCommit={(v) => set(['catalogTitle'], v || undefined)} />
                    </Row>
                    <Row label="Название корня">
                        <InlineText value={str(raw.rootText)} placeholder="Все объекты" onCommit={(v) => set(['rootText'], v || undefined)} />
                    </Row>
                    <ToggleRow
                        label="Показывать листовые объекты в дереве" checked={raw.showLeaf === true}
                        onChange={(v) => set(['showLeaf'], v ? true : undefined)}
                        hint={tree?.type === 'multiparent' ? 'Не поддерживается для multiparent' : undefined}
                    />
                </SectionCard>
            )}

            <SectionCard title="Переходы по узлам" hint="Для каждой сущности дерева можно задать представление, открывающееся по клику">
                <EntityViewMap viewId={viewId} raw={raw} />
            </SectionCard>
        </>
    );
};

const EntityViewMap: FC<{ viewId: string; raw: Record<string, unknown> }> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const items = arr(raw.views);
    const entities = useMemo(() => entityOptionsFor(schema, modelIndex), [schema, modelIndex]);
    const targets = useMemo(
        () => (schema.views as any[]).filter((v) => ['list', 'tree'].includes(v.type))
            .map((v) => ({ value: v.id, label: v.label || v.id, hint: v.id, group: v.type === 'tree' ? 'Деревья' : 'Списки', badge: v.type })),
        [schema.views],
    );
    const drag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['views'], f, t)), items.length > 1);

    return (
        <div className="vw-sub">
            {items.map((x: any, i: number) => (
                <div key={i} className={cx('vw-item', 'vw-item--wide', drag.rowClass(i))} {...drag.row(i)}>
                    <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                    <div className="vw-item__pick">
                        <RefPicker value={str(x?.entity)} options={entities} glyph="◈" placeholder="Сущность"
                            onChange={(v) => commit((d) => listSet(d, viewId, ['views'], i, 'entity', v))} />
                    </div>
                    <span className="vw-item__arrow">→</span>
                    <div className="vw-item__pick">
                        <RefPicker value={str(x?.view)} options={targets} glyph="▤" placeholder="Представление"
                            onChange={(v) => commit((d) => listSet(d, viewId, ['views'], i, 'view', v))} />
                    </div>
                    <button className="ent-iconbtn ent-iconbtn--danger"
                        onClick={() => commit((d) => listRemove(d, viewId, ['views'], i))}>×</button>
                </div>
            ))}
            <button className="ent-btn ent-btn--sm" onClick={() => commit((d) => { listAdd(d, viewId, ['views'], { entity: '', view: '' }); })}>
                + Переход
            </button>
        </div>
    );
};

// ============ Вкладки со списками ============
const TabsListSettings: FC<{
    viewId: string; raw: Record<string, unknown>;
    listViews: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
}> = ({ viewId, raw, listViews }) => {
    const commit = useEditorStore((s) => s.commit);
    const tabs = arr(raw.tabs);
    const drag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['tabs'], f, t)), tabs.length > 1);
    return (
        <SectionCard title="Вкладки" tone="--ent-teal" hint="Порядок вкладок соответствует порядку в списке" extra={<span className="ent-pill ent-pill--accent">{tabs.length}</span>}>
            {tabs.length === 0 && <EmptyState icon="▥" title="Вкладок нет" hint="Добавьте списочные представления — они появятся как вкладки раздела." />}
            {tabs.map((t: any, i: number) => (
                <div key={i} className={cx('vw-item', 'vw-item--wide', drag.rowClass(i))} {...drag.row(i)}>
                    <span className="vw-item__ord">{i + 1}</span>
                    <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                    <div className="vw-item__pick">
                        <RefPicker value={str(t?.view)} options={listViews} glyph="☰" placeholder="Списочное представление"
                            onChange={(v) => commit((d) => listSet(d, viewId, ['tabs'], i, 'view', v))} />
                    </div>
                    <input
                        className="ent-inline vw-item__labelinput" defaultValue={str(t?.label)} placeholder="Название вкладки"
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => commit((d) => listSet(d, viewId, ['tabs'], i, 'label', e.target.value || undefined))}
                    />
                    <button
                        className={cx('ent-flagchip', raw.defaultTab === t?.view && t?.view && 'ent-flagchip--on-ro')}
                        title="Открывать по умолчанию"
                        onClick={() => commit((d) => updateViewPath(d, viewId, ['defaultTab'], raw.defaultTab === t.view ? undefined : t.view))}
                    >★</button>
                    <button className="ent-iconbtn ent-iconbtn--danger"
                        onClick={() => commit((d) => listRemove(d, viewId, ['tabs'], i))}>×</button>
                </div>
            ))}
            <button className="ent-btn ent-btn--sm" onClick={() => commit((d) => { listAdd(d, viewId, ['tabs'], { view: '' }); })}>+ Вкладка</button>
        </SectionCard>
    );
};

// ============ Дашборд ============
const DashboardSettings: FC<{
    viewId: string; raw: Record<string, unknown>;
    set: (p: readonly (string | number)[], v: unknown) => void;
}> = ({ viewId, raw, set }) => {
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);
    const widgets = arr(raw.widgets);
    const layout = (raw.layout as any) ?? {};
    const drag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['widgets'], f, t)), widgets.length > 1);
    const options = useMemo(() => {
        const list = doc.get(['widgets']);
        return (Array.isArray(list) ? list : []).map((w: any) => ({
            value: String(w.id), label: String(w.label || w.name || w.id), hint: String(w.id),
            group: 'Доменные виджеты', badge: String(w.type ?? 'card'),
        }));
    }, [doc]);

    return (
        <>
            <SectionCard title="Сетка" tone="--ent-violet">
                <Row label="Колонок">
                    <Stepper value={typeof layout.columns === 'number' ? layout.columns : 3} min={1} max={12}
                        onChange={(v) => set(['layout'], { ...layout, type: 'grid', columns: v })} />
                </Row>
            </SectionCard>
            <SectionCard title="Плитки" hint="Каждый виджет-карточка запускает своё действие" extra={<span className="ent-pill ent-pill--accent">{widgets.length}</span>}>
                {widgets.map((w: any, i: number) => {
                    const ref = typeof w?.widget === 'string' ? w.widget : str(w?.widget?.id);
                    return (
                        <div key={i} className={cx('vw-item', drag.rowClass(i))} {...drag.row(i)}>
                            <span className="vw-item__ord">{i + 1}</span>
                            <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                            <span className="vw-item__glyph">▩</span>
                            <span className="vw-item__label">{ref || '—'}</span>
                            <div className="ent-toolbar__spacer" />
                            <button className="ent-iconbtn ent-iconbtn--danger"
                                onClick={() => commit((d) => listRemove(d, viewId, ['widgets'], i))}>×</button>
                        </div>
                    );
                })}
                <div className="vw-addrow">
                    <RefPicker value="" options={options} glyph="▩" placeholder="Доменный виджет"
                        onChange={(v) => { if (v) commit((d) => { listAdd(d, viewId, ['widgets'], { widget: v }); }); }} />
                </div>
            </SectionCard>
        </>
    );
};

// ============ Навигационное дерево ============
const NavTreeSettings: FC<{
    viewId: string; raw: Record<string, unknown>;
    viewOptions: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
}> = ({ viewId, raw, viewOptions }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const entities = useMemo(() => entityOptionsFor(schema, modelIndex), [schema, modelIndex]);

    const Node: FC<{ nodes: any[]; path: (string | number)[]; depth: number }> = ({ nodes, path, depth }) => (
        <div className="vw-nav" style={{ ['--depth' as never]: depth }}>
            {nodes.map((n: any, i: number) => {
                const p = [...path, i];
                return (
                    <div key={i} className="vw-nav__node">
                        <div className="vw-nav__row">
                            <span className="vw-nav__lvl">{depth + 1}</span>
                            <div className="vw-item__pick">
                                <RefPicker value={str(n?.view)} options={viewOptions} glyph="▤" placeholder="Представление"
                                    onChange={(v) => commit((d) => updateViewPath(d, viewId, [...p, 'view'], v || undefined))} />
                            </div>
                            <input
                                className="ent-inline vw-item__labelinput" defaultValue={str(n?.label)} placeholder="Название узла"
                                onKeyDown={(e) => e.stopPropagation()}
                                onBlur={(e) => commit((d) => updateViewPath(d, viewId, [...p, 'label'], e.target.value || undefined))}
                            />
                            <button className="ent-iconbtn" title="Добавить дочерний узел"
                                onClick={() => commit((d) => { listAdd(d, viewId, [...p, 'children'], { view: '' }); })}>+</button>
                            <button className="ent-iconbtn ent-iconbtn--danger"
                                onClick={() => commit((d) => listRemove(d, viewId, path, i))}>×</button>
                        </div>
                        <div className="vw-nav__auto">
                            <span className="ent-label">Авто-дерево</span>
                            <RefPicker
                                value={str(n?.autoTree?.entity)} options={entities} glyph="◈" placeholder="Сущность-родитель"
                                onChange={(v) => commit((d) => updateViewPath(d, viewId, [...p, 'autoTree'], v ? { entity: v } : undefined))}
                            />
                        </div>
                        {arr(n?.children).length > 0 && <Node nodes={arr(n.children)} path={[...p, 'children']} depth={depth + 1} />}
                    </div>
                );
            })}
        </div>
    );

    return (
        <SectionCard
            title="Дерево навигации" tone="--ent-magenta"
            hint="Узел ссылается на список или дашборд; авто-дерево строит ветку по наследникам сущности"
            extra={<button className="ent-btn ent-btn--sm" onClick={() => commit((d) => { listAdd(d, viewId, ['tree'], { view: '' }); })}>+ Корневой узел</button>}
        >
            {arr(raw.tree).length === 0
                ? <EmptyState icon="⌘" title="Дерево пусто" hint="Добавьте корневой узел и укажите представление." />
                : <Node nodes={arr(raw.tree)} path={['tree']} depth={0} />}
        </SectionCard>
    );
};

export { addView, entityInfo };
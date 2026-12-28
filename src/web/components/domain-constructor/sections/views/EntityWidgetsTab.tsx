import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { cx, EmptyState, Field, InlineText, IssueBadge, Kbd, SearchField, Segmented, Switch, useRowDrag } from '../entities/ui';
import { ControlFields, RefPicker, Row, ToggleRow } from './view-ui';
import {
    ACTION_CONTROLS, controlsFor, entityAttributes, fqidOf, linkageControlsFor,
    normalizeWidgetType, resolveLinkage, shortRef, WIDGET_TYPES, widgetMeta, type WidgetType,
} from './view-model';
import {
    addWidget, availableWidgets, duplicateSub, listAdd, listMove, listRemove, listSet,
    removeSub, renameSub, updateSub,
} from './view-handlers';
import { TypePicker } from '../../ui/picker';
import { CreateRuleFromWidgetsModal } from '../uiRules/CreateRuleFromWidgetsModal';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Props { viewId: string; raw: Record<string, unknown> }

export const EntityWidgetsTab: FC<Props> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);

    const [query, setQuery] = useState('');
    const [group, setGroup] = useState<string>('all');
    const [checked, setChecked] = useState<Set<string>>(new Set());
    const [ruleModalOpen, setRuleModalOpen] = useState(false);
    const [inspectorW, setInspectorW] = useState(430);
    const splitDrag = useRef<{ x: number; w: number } | null>(null);
    const rowRefs = useRef(new Map<string, HTMLDivElement>());

    const widgets = arr(raw.widgets);
    const entity = str(raw.entity);
    const sq = parseSearchQuery(query);

    const selectedId = selectionKey?.startsWith(`view:${viewId}/widget:`)
        ? selectionKey.slice(`view:${viewId}/widget:`.length) : null;
    const selected = selectedId ? widgets.find((w: any) => w?.id === selectedId) ?? null : null;

    const groups = useMemo(() => ['all', ...new Set(WIDGET_TYPES.map((w) => w.group))], []);
    const visible = useMemo(() => widgets.filter((w: any) => {
        const m = widgetMeta(str(w?.type));
        if (group !== 'all' && m.group !== group) return false;
        return matchesQuery(sq, { id: str(w?.id), names: [str(w?.description), str(w?.label), m.label, str(w?.attribute)] });
    }), [widgets, group, sq]);

    const drag = useRowDrag(
        (f, t) => commit((d) => {
            const from = widgets.findIndex((w: any) => w?.id === visible[f]?.id);
            const to = widgets.findIndex((w: any) => w?.id === visible[t]?.id);
            if (from >= 0 && to >= 0) listMove(d, viewId, ['widgets'], from, to);
        }),
        visible.length > 1 && !sq.active && group === 'all',
    );

    useEffect(() => {
        if (!selectedId) return;
        rowRefs.current.get(selectedId)?.scrollIntoView({ block: 'nearest' });
    }, [selectedId]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key === 'Escape') { select(`view:${viewId}`); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const ids = visible.map((w: any) => w.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[clamp((i < 0 ? 0 : i) + (e.key === 'ArrowDown' ? 1 : -1), 0, ids.length - 1)];
        if (next) select(`view:${viewId}/widget:${next}`);
    };

    return (
        <div
            className={cx('ent-attr', 'vw-split', selected && 'ent-attr--selected')}
            style={{ ['--inspector-w' as never]: `${inspectorW}px` }}
        >
            <div className="ent-attr__list" onKeyDown={onKeyDown}>
                <div className="ent-toolbar ent-attr__toolbar">
                    <input
                        type="checkbox"
                        className="ent-check"
                        title="Выбрать все видимые виджеты"
                        checked={visible.length > 0 && visible.every((w: any) => checked.has(w.id))}
                        onChange={(e) => {
                            const next = new Set(checked);
                            for (const w of visible) {
                                if (e.target.checked) next.add(w.id); else next.delete(w.id);
                            }
                            setChecked(next);
                        }}
                    />
                    <SearchField className="ent-attr__search" value={query} onChange={setQuery}
                        placeholder="Поиск виджета…" allowIdOnly />
                    <div className="ent-toolbar__spacer" />
                    {checked.size > 0 && (
                        <>
                            <button
                                className="ent-btn ent-btn--sm"
                                title="Создать UI-правило для выбранных виджетов"
                                onClick={() => setRuleModalOpen(true)}
                            >⚡ Правило ({checked.size})</button>
                            <button
                                className="ent-iconbtn"
                                title="Снять выбор"
                                onClick={() => setChecked(new Set())}
                            >✕</button>
                        </>
                    )}
                    <button
                        className="ent-btn ent-btn--primary ent-btn--sm"
                        onClick={() => {
                            let id: string | null = null;
                            commit((d) => { id = addWidget(d, viewId, 'attribute'); });
                            if (id) select(`view:${viewId}/widget:${id}`);
                        }}
                    >+ Виджет</button>
                </div>
                <div className="trn-kindbar vw-kindbar">
                    <span className="trn-bar__label">Группа</span>
                    <Segmented
                        className="trn-bar__seg trn-kindbar__seg" active={group} onChange={setGroup}
                        tabs={groups.map((g) => ({
                            key: g, label: g === 'all' ? 'Все' : g,
                            count: g === 'all' ? widgets.length : widgets.filter((w: any) => widgetMeta(str(w?.type)).group === g).length,
                        }))}
                    />
                </div>

                <div className="ent-attr__table-wrap vw-list ent-scroll">
                    {visible.length === 0 && (
                        <EmptyState icon="▦" title="Виджетов нет" hint="Виджеты — элементы интерфейса объекта: атрибуты, действия, связи, аналитика." />
                    )}
                    {visible.map((w: any, i: number) => {
                        const m = widgetMeta(str(w?.type));
                        return (
                            <div
                                key={w.id}
                                ref={(el) => { if (el) rowRefs.current.set(w.id, el); else rowRefs.current.delete(w.id); }}
                                className={cx('vw-row2', w.id === selectedId && 'vw-row2--selected', drag.rowClass(i))}
                                style={{ ['--it-hue' as never]: `var(${m.hue})` }}
                                onClick={() => select(`view:${viewId}/widget:${w.id}`)}
                                {...drag.row(i)}
                            >
                                <input
                                    type="checkbox"
                                    className="ent-check vw-row2__check"
                                    title="Выбрать для UI-правила"
                                    checked={checked.has(w.id)}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) => {
                                        const next = new Set(checked);
                                        if (e.target.checked) next.add(w.id); else next.delete(w.id);
                                        setChecked(next);
                                    }}
                                />
                                <span className="vw-row2__ord">{widgets.indexOf(w) + 1}</span>
                                <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                                <span className="vw-row2__glyph">{m.glyph}</span>
                                <span className="vw-row2__main">
                                    <b><Highlight text={str(w.description) || str(w.label) || w.id} query={sq.text} /></b>
                                    <code><Highlight text={w.id} query={sq.text} /></code>
                                </span>
                                <span className="ent-pill" style={{ color: `var(${m.hue})`, borderColor: `color-mix(in srgb, var(${m.hue}) 45%, transparent)` }}>{m.label}</span>
                                <span className="vw-row2__actions">
                                    <button className="ent-iconbtn" title="Дублировать"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            let nid: string | null = null;
                                            commit((d) => { nid = duplicateSub(d, viewId, 'widgets', w.id); });
                                            if (nid) select(`view:${viewId}/widget:${nid}`);
                                        }}>⧉</button>
                                    <button className="ent-iconbtn ent-iconbtn--danger" title="Удалить"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            commit((d) => removeSub(d, viewId, 'widgets', w.id));
                                            if (selectedId === w.id) select(`view:${viewId}`);
                                            toast.success('Виджет удалён', 'Отмена — Ctrl+Z.');
                                        }}>×</button>
                                </span>
                            </div>
                        );
                    })}
                </div>
                <div className="ent-attr__foot">
                    <span>{visible.length} из {widgets.length}</span>
                    <div className="ent-toolbar__spacer" />
                    <span><Kbd>↑</Kbd><Kbd>↓</Kbd> выбор · <Kbd>Esc</Kbd> снять</span>
                </div>
            </div>

            <div
                className="ent-split" role="separator" aria-orientation="vertical"
                onPointerDown={(e) => { splitDrag.current = { x: e.clientX, w: inspectorW }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { const d = splitDrag.current; if (d) setInspectorW(clamp(d.w + (d.x - e.clientX), 350, 720)); }}
                onPointerUp={(e) => { splitDrag.current = null; try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ } }}
            />
            <div className="ent-attr__backdrop" onClick={() => select(`view:${viewId}`)} />

            <aside className="ent-inspector">
                {selected ? (
                    <WidgetInspector
                        viewId={viewId} entity={entity} widget={selected}
                        onClose={() => select(`view:${viewId}`)}
                    />
                ) : (
                    <div className="ent-inspector__empty ent-scroll">
                        <div className="ent-inspector__empty-icon">▦</div>
                        <h3 className="ent-inspector__empty-title">Виджет</h3>
                        <p className="ent-inspector__empty-hint">
                            Выберите виджет слева, чтобы настроить тип, привязку к атрибуту, действию или связи
                            и элемент управления.
                        </p>
                        <div className="vw-typecatalog">
                            {WIDGET_TYPES.map((t) => (
                                <button
                                    key={t.value} className="vw-typecatalog__item"
                                    style={{ ['--t-hue' as never]: `var(${t.hue})` }}
                                    title={t.hint}
                                    onClick={() => {
                                        let id: string | null = null;
                                        commit((d) => { id = addWidget(d, viewId, t.value); });
                                        if (id) select(`view:${viewId}/widget:${id}`);
                                    }}
                                >
                                    <span>{t.glyph}</span><b>{t.label}</b>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </aside>

            <CreateRuleFromWidgetsModal
                open={ruleModalOpen}
                onClose={() => setRuleModalOpen(false)}
                viewId={viewId}
                widgetIds={[...checked]}
            />
        </div>
    );
};

// ============ Инспектор виджета ============
const WidgetInspector: FC<{
    viewId: string; entity: string; widget: any; onClose: () => void;
}> = ({ viewId, entity, widget, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const type = normalizeWidgetType(str(widget.type));
    const meta = widgetMeta(str(widget.type));
    const set = (path: readonly (string | number)[], value: unknown) =>
        commit((d) => updateSub(d, viewId, 'widgets', widget.id, path, value));

    const attrs = useMemo(
        () => (entity ? entityAttributes(schema, modelIndex, fqidOf(schema, entity)) : []),
        [schema, modelIndex, entity],
    );
    const attr = attrs.find((a) => a.id === str(widget.attribute));
    const dataType = attr?.dataType ?? 'String';

    const linkageOptions = useMemo(() => schema.linkages.map((l) => ({
        value: l.id, label: l.name || l.id, hint: l.id, group: 'Связи домена',
        badge: `${l.type.replace('_', '–')}${l.undirected ? ' ⇄' : ''}`,
    })), [schema.linkages]);

    const actionOptions = useMemo(() => schema.actions.map((a) => ({
        value: a.id, label: a.name || a.id, hint: a.id, group: 'Действия', badge: a.type,
    })), [schema.actions]);

    const joinOptions = useMemo(() => {
        const out: Array<{ value: string; label: string; hint: string; group: string; badge: string }> = [];
        for (const t of schema.transitiveLinkages) {
            if (entity && fqidOf(schema, t.entity) !== fqidOf(schema, entity)) continue;
            const walk = (js: any[], d: number) => js.forEach((j) => {
                if (j?.id) out.push({ value: j.id, label: j.id, hint: str(j.linkage), group: `Уровень ${d}`, badge: `↳${d}` });
                walk(arr(j?.joins), d + 1);
            });
            walk(arr(t.joins), 1);
        }
        return out;
    }, [schema.transitiveLinkages, entity, schema]);

    const listOptions = useMemo(() => (schema.views as any[]).filter((v) => v.type === 'list')
        .map((v) => ({ value: v.id, label: v.label || v.id, hint: v.id, group: 'Списки', badge: shortRef(str(v.source?.entity)) })), [schema.views]);

    const linkage = resolveLinkage(schema, modelIndex, str(widget.linkage));
    const side: 1 | 2 = widget.side === 1 ? 1 : 2;
    const ctlType = str(widget.control?.type);

    return (
        <div className="ent-inspector__inner">
            <header className="ent-inspector__head ent-inspector__head--row">
                <div className="ent-inspector__title">
                    <span className="ent-inspector__id">{str(widget.description) || widget.id}</span>
                    <span className="ent-inspector__sub">{meta.label} · {widget.id}</span>
                </div>
                <button className="ent-iconbtn" onClick={onClose} title="Закрыть">×</button>
            </header>

            <div className="ent-inspector__body ent-scroll">
                <div className="vw-inspsec">
                    <Row label="ID">
                        <InlineText mono value={widget.id} onCommit={(v) => {
                            if (v === widget.id) return;
                            let n = 0;
                            commit((d) => { n = renameSub(d, viewId, 'widgets', widget.id, v); });
                            toast.success(`ID изменён на «${v}»`, n ? `Обновлено ссылок: ${n}` : undefined);
                        }} />
                    </Row>
                    <Row label="Тип">
                        <TypePicker
                            value={type}
                            types={WIDGET_TYPES}
                            title="Тип виджета"
                            onChange={(v) => set(['type'], v)}
                        />
                    </Row>
                    <Row label="Описание">
                        <InlineText value={str(widget.description)} placeholder="Назначение виджета" onCommit={(v) => set(['description'], v || undefined)} />
                    </Row>
                    <Row label="Лейбл">
                        <InlineText value={str(widget.label)} placeholder="Название в интерфейсе" onCommit={(v) => set(['label'], v || undefined)} />
                    </Row>
                </div>

                {/* ---------- Атрибут ---------- */}
                {type === 'attribute' && (
                    <div className="vw-inspsec">
                        <Row label="Атрибут">
                            <RefPicker
                                value={str(widget.attribute)} glyph="▦" placeholder="Атрибут сущности"
                                options={[
                                    ...attrs.map((a) => ({ value: a.id, label: a.name || a.id, hint: a.id, group: 'Атрибуты', badge: a.dataType })),
                                    ...['id', 'label', 'entityName', 'entityId', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'organizationId', 'version']
                                        .map((s) => ({ value: s, label: s, hint: 'системный', group: 'Системные', badge: 'system' })),
                                ]}
                                onChange={(v) => set(['attribute'], v)}
                            />
                        </Row>
                        <Row label="Элемент управления">
                            <RefPicker
                                value={ctlType} glyph="⌘" placeholder="Автоматически"
                                options={[
                                    { value: '', label: 'Автоматически', hint: 'по типу атрибута', group: 'По умолчанию' },
                                    ...['form', 'inline', 'readonly', 'view'].flatMap((ctx) =>
                                        controlsFor(dataType, ctx as any).map((c) => ({
                                            value: c, label: c, hint: ctx, group: `Контекст: ${ctx}`, badge: dataType,
                                        }))),
                                ].filter((o, i, a) => a.findIndex((x) => x.value === o.value) === i)}
                                onChange={(v) => set(['control'], v ? { ...(widget.control ?? {}), type: v } : undefined)}
                            />
                        </Row>
                        <ControlFields control={widget.control} onSet={(f, v) => set(['control', f], v)} />
                        <ToggleRow label="Доступен для редактирования" checked={widget.control?.editable !== false}
                            onChange={(v) => set(['control', 'editable'], v ? undefined : false)} />
                        {dataType === 'Counter' && (
                            <Row label="Цветовая схема">
                                <RefPicker
                                    value={str(widget.counterColorPattern)} glyph="◐" placeholder="По умолчанию"
                                    options={schema.counterColorPatterns.map((p) => ({ value: p.id, label: p.id, hint: `${p.yellow} / ${p.red}`, group: 'Схемы' }))}
                                    onChange={(v) => set(['counterColorPattern'], v || undefined)}
                                />
                            </Row>
                        )}
                        {dataType === 'Array' && (
                            <Row label="Высота ячейки (строк)">
                                <input key={`rh:${widget.rowHeight ?? ''}`} className="ent-inline" type="number" defaultValue={widget.rowHeight ?? ''}
                                    onKeyDown={(e) => e.stopPropagation()}
                                    onBlur={(e) => set(['rowHeight'], e.target.value === '' ? undefined : Number(e.target.value))} />
                            </Row>
                        )}
                    </div>
                )}

                {/* ---------- Действие ---------- */}
                {type === 'action' && (
                    <div className="vw-inspsec">
                        <Row label="Режим">
                            <Segmented
                                active={Array.isArray(widget.actions) ? 'many' : 'one'}
                                onChange={(k) => {
                                    if (k === 'one') { set(['actions'], undefined); set(['action'], ''); }
                                    // Пустой массив setOrDelete удаляет — начинаем с одного пустого элемента.
                                    else { set(['action'], undefined); set(['actions'], [{ action: '' }]); }
                                }}
                                tabs={[{ key: 'one', label: 'Одно' }, { key: 'many', label: 'Группа', count: arr(widget.actions).length || null }]}
                            />
                        </Row>
                        {!Array.isArray(widget.actions) ? (
                            <Row label="Действие">
                                <RefPicker value={str(widget.action)} options={actionOptions} glyph="▶" placeholder="Действие"
                                    onChange={(v) => set(['action'], v)} />
                            </Row>
                        ) : (
                            <div className="vw-sub">
                                {arr(widget.actions).map((a: any, i: number) => (
                                    <div key={i} className="vw-item">
                                        <span className="vw-item__ord">{i + 1}</span>
                                        <div className="vw-item__pick">
                                            <RefPicker value={str(a?.action)} options={actionOptions} glyph="▶" placeholder="Действие"
                                                onChange={(v) => commit((d) => updateSub(d, viewId, 'widgets', widget.id, ['actions', i, 'action'], v))} />
                                        </div>
                                        <button className="ent-iconbtn ent-iconbtn--danger"
                                            onClick={() => commit((d) => updateSub(d, viewId, 'widgets', widget.id, ['actions'],
                                                arr(widget.actions).filter((_: any, j: number) => j !== i)))}>×</button>
                                    </div>
                                ))}
                                <button className="ent-btn ent-btn--sm"
                                    onClick={() => set(['actions'], [...arr(widget.actions), { action: '' }])}>+ Действие</button>
                            </div>
                        )}
                        <Row label="Элемент управления">
                            <RefPicker
                                value={ctlType || 'regular_button'} glyph="⌘" placeholder="Кнопка"
                                options={ACTION_CONTROLS.map((c) => ({ value: c, label: c, hint: '', group: 'Управление' }))}
                                onChange={(v) => set(['control'], { ...(widget.control ?? {}), type: v })}
                            />
                        </Row>
                        <ControlFields control={widget.control} onSet={(f, v) => set(['control', f], v)} />
                    </div>
                )}

                {/* ---------- Связь ---------- */}
                {type === 'linkage' && (
                    <div className="vw-inspsec">
                        <Row label="Связь">
                            <RefPicker value={str(widget.linkage)} options={linkageOptions} glyph="⇄" placeholder="Связь"
                                onChange={(v) => set(['linkage'], v)} />
                        </Row>
                        <Row label="Сторона">
                            <Segmented
                                active={String(side)} onChange={(k) => set(['side'], Number(k))}
                                tabs={[{ key: '1', label: 'Сторона 1' }, { key: '2', label: 'Сторона 2' }]}
                            />
                        </Row>
                        <Row label="Редактор">
                            <RefPicker
                                value={ctlType || 'multi_select'} glyph="⌘" placeholder="Авто"
                                options={(linkage ? linkageControlsFor(linkage.type, side, linkage.undirected) : ['multi_select', 'table'])
                                    .map((c) => ({ value: c, label: c, hint: '', group: 'Допустимые' }))}
                                onChange={(v) => set(['control'], { ...(widget.control ?? {}), type: v })}
                            />
                        </Row>
                        {['table', 'list', 'tree'].includes(ctlType) && (
                            <>
                                <Row label="Список для добавления">
                                    <RefPicker value={str(widget.control?.addLinksView)} options={listOptions} glyph="☰" placeholder="Списочное представление"
                                        onChange={(v) => set(['control', 'addLinksView'], v || undefined)} />
                                </Row>
                                <Row label="Режим отображения">
                                    <Segmented
                                        active={str(widget.control?.displayMode) || 'auto'}
                                        onChange={(k) => set(['control', 'displayMode'], k === 'auto' ? undefined : k)}
                                        tabs={[{ key: 'auto', label: 'Переключатель' }, { key: 'flat', label: 'Плоский' }, { key: 'grouped', label: 'Группы' }]}
                                    />
                                </Row>
                                <ToggleRow label="Только чтение" checked={widget.control?.readonly === true}
                                    onChange={(v) => set(['control', 'readonly'], v ? true : undefined)} />
                                <SimpleColumnList
                                    columns={arr(widget.control?.columns)}
                                    onAdd={() => set(['control', 'columns'], [...arr(widget.control?.columns), { id: `col${arr(widget.control?.columns).length + 1}`, attribute: '' }])}
                                    onRemove={(i) => set(['control', 'columns'], arr(widget.control?.columns).filter((_: any, j: number) => j !== i))}
                                    onSet={(i, f, v) => set(['control', 'columns', i, f], v)}
                                    onMove={(f, t) => commit((d) => {
                                        const next = [...arr(widget.control?.columns)];
                                        const [x] = next.splice(f, 1); next.splice(t, 0, x);
                                        updateSub(d, viewId, 'widgets', widget.id, ['control', 'columns'], next);
                                    })}
                                    attrOptions={attrs.map((a) => ({ value: a.id, label: a.name || a.id, hint: a.id, group: 'Атрибуты связанной сущности', badge: a.dataType }))}
                                    joinOptions={joinOptions}
                                />
                            </>
                        )}
                        {arr(widget.attributes).length > 0 || !['table', 'list', 'tree'].includes(ctlType) ? (
                            <div className="vw-sub">
                                <span className="ent-label">Атрибуты связи</span>
                                {arr(widget.attributes).map((a: any, i: number) => (
                                    <div key={i} className="vw-item">
                                        <InlineText mono value={str(a?.attribute)} placeholder="атрибут связи"
                                            onCommit={(v) => set(['attributes', i, 'attribute'], v)} />
                                        <InlineText value={str(a?.label)} placeholder="Название"
                                            onCommit={(v) => set(['attributes', i, 'label'], v || undefined)} />
                                        <button className="ent-iconbtn ent-iconbtn--danger"
                                            onClick={() => set(['attributes'], arr(widget.attributes).filter((_: any, j: number) => j !== i))}>×</button>
                                    </div>
                                ))}
                                <button className="ent-btn ent-btn--sm"
                                    onClick={() => set(['attributes'], [...arr(widget.attributes), { attribute: '' }])}>+ Атрибут связи</button>
                            </div>
                        ) : null}
                    </div>
                )}

                {/* ---------- Транзитивная связь ---------- */}
                {type === 'join' && (
                    <div className="vw-inspsec">
                        <Row label="Звено цепочки">
                            <RefPicker value={str(widget.joinId)} options={joinOptions} glyph="↳" placeholder="Звено"
                                onChange={(v) => set(['joinId'], v)} />
                        </Row>
                        <Row label="Что показывать">
                            <Segmented
                                active={widget.aggregate ? 'count' : widget.linkageAttribute ? 'linkAttr' : 'attr'}
                                onChange={(k) => {
                                    if (k === 'count') { set(['attribute'], undefined); set(['linkageAttribute'], undefined); set(['aggregate'], { type: 'count' }); }
                                    if (k === 'attr') { set(['aggregate'], undefined); set(['linkageAttribute'], undefined); set(['openView'], undefined); }
                                    if (k === 'linkAttr') { set(['aggregate'], undefined); set(['attribute'], undefined); set(['openView'], undefined); }
                                }}
                                tabs={[{ key: 'attr', label: 'Атрибут' }, { key: 'linkAttr', label: 'Атрибут связи' }, { key: 'count', label: 'Количество' }]}
                            />
                        </Row>
                        {!widget.aggregate && !widget.linkageAttribute && (
                            <Row label="Атрибут">
                                <InlineText mono value={str(widget.attribute)} placeholder="name" onCommit={(v) => set(['attribute'], v || undefined)} />
                            </Row>
                        )}
                        {widget.linkageAttribute !== undefined && !widget.aggregate && (
                            <Row label="Атрибут связи">
                                <InlineText mono value={str(widget.linkageAttribute)} placeholder="weight" onCommit={(v) => set(['linkageAttribute'], v || undefined)} />
                            </Row>
                        )}
                        {widget.aggregate && (
                            <>
                                <Row label="Условие (RQL)">
                                    <InlineText multiline mono value={str(widget.aggregate?.condition)} placeholder="@link.weight > 100"
                                        onCommit={(v) => set(['aggregate', 'condition'], v || undefined)} />
                                </Row>
                                <Row label="Переход в список">
                                    <RefPicker value={str(widget.openView)} options={actionOptions.filter((o) => o.badge === 'open_list')}
                                        glyph="▶" placeholder="Действие open_list" onChange={(v) => set(['openView'], v || undefined)} />
                                </Row>
                            </>
                        )}
                    </div>
                )}

                {/* ---------- Группировка связанных ---------- */}
                {type === 'linked_objects_groups' && (
                    <div className="vw-inspsec">
                        <div className="vw-sub">
                            <span className="ent-label">Связи</span>
                            {arr(widget.linkages).map((l: any, i: number) => (
                                <div key={i} className="vw-item vw-item--wide">
                                    <div className="vw-item__pick">
                                        <RefPicker value={str(l?.linkage)} options={linkageOptions} glyph="⇄" placeholder="Связь"
                                            onChange={(v) => set(['linkages', i, 'linkage'], v)} />
                                    </div>
                                    <Segmented
                                        active={l?.side === 1 || l?.side === 2 ? String(l.side) : 'auto'}
                                        onChange={(k) => set(['linkages', i, 'side'], k === 'auto' ? undefined : Number(k))}
                                        tabs={[{ key: 'auto', label: 'Авто' }, { key: '1', label: 'S1' }, { key: '2', label: 'S2' }]}
                                    />
                                    <button className="ent-iconbtn ent-iconbtn--danger"
                                        onClick={() => set(['linkages'], arr(widget.linkages).filter((_: any, j: number) => j !== i))}>×</button>
                                </div>
                            ))}
                            <button className="ent-btn ent-btn--sm" onClick={() => set(['linkages'], [...arr(widget.linkages), { linkage: '' }])}>+ Связь</button>
                        </div>
                        <div className="vw-sub">
                            <span className="ent-label">Транзитивные звенья</span>
                            {arr(widget.joins).map((j: any, i: number) => (
                                <div key={i} className="vw-item">
                                    <div className="vw-item__pick">
                                        <RefPicker value={str(j?.join)} options={joinOptions} glyph="↳" placeholder="Звено"
                                            onChange={(v) => set(['joins', i, 'join'], v)} />
                                    </div>
                                    <button className="ent-iconbtn ent-iconbtn--danger"
                                        onClick={() => set(['joins'], arr(widget.joins).filter((_: any, k: number) => k !== i))}>×</button>
                                </div>
                            ))}
                            <button className="ent-btn ent-btn--sm" onClick={() => set(['joins'], [...arr(widget.joins), { join: '' }])}>+ Звено</button>
                        </div>
                        <Row label="Группировка">
                            <InlineText
                                value={arr(widget.groupingBy).map((x: any) => x.attribute).join(', ')}
                                placeholder="entityName, name"
                                onCommit={(v) => set(['groupingBy'], v ? v.split(',').map((s) => ({ attribute: s.trim() })).filter((x) => x.attribute) : [])}
                            />
                        </Row>
                        <SimpleColumnList
                            columns={arr(widget.control?.columns)}
                            onAdd={() => set(['control'], { type: 'table', columns: [...arr(widget.control?.columns), { id: `col${arr(widget.control?.columns).length + 1}`, attribute: '' }] })}
                            onRemove={(i) => set(['control', 'columns'], arr(widget.control?.columns).filter((_: any, j: number) => j !== i))}
                            onSet={(i, f, v) => set(['control', 'columns', i, f], v)}
                            onMove={(f, t) => {
                                const next = [...arr(widget.control?.columns)];
                                const [x] = next.splice(f, 1); next.splice(t, 0, x);
                                set(['control', 'columns'], next);
                            }}
                            attrOptions={[
                                ...arr(widget.groupingBy).map((g: any) => ({ value: g.attribute, label: g.attribute, hint: 'группировка', group: 'Группировка', badge: 'group' })),
                                { value: 'totalCount', label: 'Общее количество', hint: 'системный', group: 'Системные', badge: 'count' },
                                { value: 'entityName', label: 'Название сущности', hint: 'системный', group: 'Системные', badge: 'system' },
                            ]}
                        />
                    </div>
                )}

                {/* ---------- История ---------- */}
                {(type === 'history' || type === 'runs_history') && (
                    <div className="vw-inspsec">
                        <Row label="Хранилище (ID)">
                            <InlineText mono value={str(widget.eventStorageId)} placeholder="uuid хранилища"
                                onCommit={(v) => { set(['eventStorageId'], v || undefined); if (v) set(['eventStorageName'], undefined); }} />
                        </Row>
                        <Row label="Хранилище (имя)">
                            <InlineText value={str(widget.eventStorageName)} placeholder="Имя хранилища"
                                onCommit={(v) => { set(['eventStorageName'], v || undefined); if (v) set(['eventStorageId'], undefined); }} />
                        </Row>
                        <ToggleRow label="Кастомное хранилище истории" checked={widget.isCustomStorage === true}
                            onChange={(v) => set(['isCustomStorage'], v ? true : undefined)} />
                        {type === 'runs_history' && (
                            <Row label="Сценарии">
                                <div className="vw-inline">
                                    <Segmented
                                        active={widget.scenarios?.include ? 'include' : widget.scenarios?.exclude ? 'exclude' : 'all'}
                                        onChange={(k) => set(['scenarios'], k === 'all' ? undefined : { [k]: [] })}
                                        tabs={[{ key: 'all', label: 'Все' }, { key: 'include', label: 'Только' }, { key: 'exclude', label: 'Кроме' }]}
                                    />
                                    {widget.scenarios && (
                                        <InlineText
                                            value={arr(widget.scenarios.include ?? widget.scenarios.exclude).map((x: any) => x.scenario).join(', ')}
                                            placeholder="scenario1, scenario2"
                                            onCommit={(v) => {
                                                const key = widget.scenarios.include ? 'include' : 'exclude';
                                                set(['scenarios', key], v ? v.split(',').map((s) => ({ scenario: s.trim() })).filter((x) => x.scenario) : []);
                                            }}
                                        />
                                    )}
                                </div>
                            </Row>
                        )}
                    </div>
                )}

                {/* ---------- Прочие типы ---------- */}
                {type === 'conversation' && (
                    <div className="vw-inspsec">
                        <Row label="Связь с Message">
                            <RefPicker value={str(widget.linkage)} options={linkageOptions} glyph="⇄" placeholder="Связь"
                                onChange={(v) => set(['linkage'], v)} />
                        </Row>
                        <Row label="Транспорты">
                            <InlineText
                                value={arr(widget.conversationTransports).map((x: any) => x.uriSchema).join(', ')}
                                placeholder="int, mail-to"
                                onCommit={(v) => set(['conversationTransports'], v ? v.split(',').map((s) => ({ uriSchema: s.trim() })).filter((x) => x.uriSchema) : undefined)}
                            />
                        </Row>
                    </div>
                )}
                {type === 'calculation' && (
                    <div className="vw-inspsec">
                        <Row label="Схема расчёта">
                            <InlineText mono value={str(widget.calculationSchema)} placeholder="domain.calculations"
                                onCommit={(v) => set(['calculationSchema'], v)} />
                        </Row>
                        <Row label="Тип отображения">
                            <RefPicker
                                value={str(widget.control?.type)} glyph="⌘" placeholder="Автоматически"
                                options={['text', 'date', 'time', 'integer', 'decimal', 'float', 'bool_text', 'level', 'tag', 'url', 'counter']
                                    .map((c) => ({ value: c, label: c, hint: '', group: 'Управление' }))}
                                onChange={(v) => set(['control'], v ? { ...(widget.control ?? {}), type: v } : undefined)}
                            />
                        </Row>
                        <ControlFields control={widget.control} onSet={(f, v) => set(['control', f], v)} />
                    </div>
                )}
                {type === 'visualization' && (
                    <div className="vw-inspsec">
                        <Row label="Имя">
                            <InlineText mono value={str(widget.name)} placeholder="chartName" onCommit={(v) => set(['name'], v)} />
                        </Row>
                        <Row label="Тип диаграммы">
                            <RefPicker
                                value={str(widget.variables?.chartType)} glyph="◔" placeholder="Тип"
                                options={['BAR_CHART', 'LINE_CHART', 'PIE_CHART', 'STACKED_BAR_CHART', 'TABLE', 'TOTAL']
                                    .map((c) => ({ value: c, label: c, hint: '', group: 'Диаграммы' }))}
                                onChange={(v) => set(['variables', 'chartType'], v)}
                            />
                        </Row>
                        <Row label="RQL-запрос">
                            <InlineText multiline mono value={str(widget.variables?.rql)} placeholder="SELECT …"
                                onCommit={(v) => set(['variables', 'rql'], v)} />
                        </Row>
                        <Row label="Лимит строк">
                            <input key={`lm:${widget.variables?.limit ?? ''}`} className="ent-inline" type="number" defaultValue={widget.variables?.limit ?? ''}
                                onKeyDown={(e) => e.stopPropagation()}
                                onBlur={(e) => set(['variables', 'limit'], e.target.value === '' ? undefined : Number(e.target.value))} />
                        </Row>
                    </div>
                )}
                {type === 'diagram' && (
                    <div className="vw-inspsec">
                        <Row label="Сущность источника">
                            <InlineText mono value={str(widget.source?.entity)} placeholder="Entity"
                                onCommit={(v) => set(['source'], { type: 'operational', entity: v, query: str(widget.source?.query) })} />
                        </Row>
                        <Row label="RQL-запрос">
                            <InlineText multiline mono value={str(widget.source?.query)} placeholder="id = @doc.id"
                                onCommit={(v) => set(['source', 'query'], v)} />
                        </Row>
                        <Row label="Тип диаграммы">
                            <RefPicker
                                value={str(widget.control?.type)} glyph="◧" placeholder="Тип"
                                options={['results', 'table', 'histogram', 'graphics', 'circular'].map((c) => ({ value: c, label: c, hint: '', group: 'Диаграммы' }))}
                                onChange={(v) => set(['control', 'type'], v)}
                            />
                        </Row>
                    </div>
                )}
                {type === 'linkage_list' && (
                    <div className="vw-inspsec">
                        <Row label="Правила">
                            <Segmented
                                active={widget.rules?.includes ? 'includes' : widget.rules?.excludes ? 'excludes' : 'all'}
                                onChange={(k) => set(['rules'], k === 'all' ? undefined : { [k]: [] })}
                                tabs={[{ key: 'all', label: 'Все связи' }, { key: 'includes', label: 'Включение' }, { key: 'excludes', label: 'Исключение' }]}
                            />
                        </Row>
                        {widget.rules && (
                            <div className="vw-sub">
                                {arr(widget.rules.includes ?? widget.rules.excludes).map((r: any, i: number) => {
                                    const key = widget.rules.includes ? 'includes' : 'excludes';
                                    return (
                                        <div key={i} className="vw-filterlink">
                                            <div className="vw-item vw-item--wide">
                                                <InlineText mono value={str(r?.id)} placeholder="domain.id"
                                                    onCommit={(v) => set(['rules', key, i, 'id'], v)} />
                                                <button className="ent-iconbtn ent-iconbtn--danger"
                                                    onClick={() => set(['rules', key], arr(widget.rules[key]).filter((_: any, j: number) => j !== i))}>×</button>
                                            </div>
                                            <div className="vw-filterlink__attrs">
                                                <span className="ent-label">Только</span>
                                                <InlineText value={arr(r?.only).join(', ')} placeholder="linkage1, linkage2"
                                                    onCommit={(v) => { set(['rules', key, i, 'only'], v ? v.split(',').map((s) => s.trim()).filter(Boolean) : undefined); set(['rules', key, i, 'except'], undefined); }} />
                                                <span className="ent-label">Кроме</span>
                                                <InlineText value={arr(r?.except).join(', ')} placeholder="linkage3"
                                                    onCommit={(v) => { set(['rules', key, i, 'except'], v ? v.split(',').map((s) => s.trim()).filter(Boolean) : undefined); set(['rules', key, i, 'only'], undefined); }} />
                                            </div>
                                        </div>
                                    );
                                })}
                                <button className="ent-btn ent-btn--sm"
                                    onClick={() => {
                                        const key = widget.rules.includes ? 'includes' : 'excludes';
                                        set(['rules', key], [...arr(widget.rules[key]), { id: '' }]);
                                    }}>+ Домен</button>
                            </div>
                        )}
                    </div>
                )}
                {type === 'template_editor' && (
                    <div className="vw-inspsec">
                        {(['nameAttributeId', 'contentAttributeId', 'textFormatAttributeId', 'entityAttributeId'] as const).map((f) => (
                            <Row key={f} label={f}>
                                <InlineText mono value={str(widget[f])} placeholder="атрибут" onCommit={(v) => set([f], v || undefined)} />
                            </Row>
                        ))}
                    </div>
                )}
                {(type === 'comments' || type === 'addressBook') && (
                    <div className="vw-inspsec">
                        <div className="ent-hint">Тип «{meta.label}» не требует дополнительных настроек.</div>
                    </div>
                )}
            </div>

            <footer className="ent-inspector__foot">
                <span className="ent-inspector__foot-hint"><Kbd>Esc</Kbd> снять выбор · <Kbd>↑</Kbd><Kbd>↓</Kbd> виджеты</span>
            </footer>
        </div>
    );
};

// ============ Список столбцов виджета ============
const SimpleColumnList: FC<{
    columns: any[];
    attrOptions: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
    joinOptions?: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
    onAdd: () => void; onRemove: (i: number) => void;
    onSet: (i: number, field: string, value: unknown) => void;
    onMove: (from: number, to: number) => void;
}> = ({ columns, attrOptions, joinOptions, onAdd, onRemove, onSet, onMove }) => {
    const drag = useRowDrag(onMove, columns.length > 1);
    return (
        <div className="vw-sub">
            <span className="ent-label">Столбцы таблицы</span>
            {columns.map((c: any, i: number) => (
                <div key={i} className={cx('vw-item', 'vw-item--wide', 'vw-item--stacked', drag.rowClass(i))} {...drag.row(i)}>
                    <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                    <div className="vw-item__stack">
                        <input key={`id:${str(c?.id)}`} className="ent-inline ent-inline--mono vw-item__id" defaultValue={str(c?.id)}
                            onKeyDown={(e) => e.stopPropagation()} onBlur={(e) => onSet(i, 'id', e.target.value)} />
                        <div className="vw-item__pick">
                            <RefPicker value={str(c?.attribute ?? c?.linkageAttribute)} options={attrOptions} glyph="▦" placeholder="Атрибут"
                                onChange={(v) => onSet(i, 'attribute', v)} />
                        </div>
                        {joinOptions && (
                            <div className="vw-item__pick">
                                <RefPicker value={str(c?.join)} options={joinOptions} glyph="↳" placeholder="Без связи"
                                    onChange={(v) => onSet(i, 'join', v || undefined)} />
                            </div>
                        )}
                    </div>
                    <button className="ent-iconbtn ent-iconbtn--danger" onClick={() => onRemove(i)}>×</button>
                </div>
            ))}
            <button className="ent-btn ent-btn--sm" onClick={onAdd}>+ Столбец</button>
        </div>
    );
};

export { Field, IssueBadge, Switch, availableWidgets, listAdd, listRemove, doc as _doc };
declare const doc: any;
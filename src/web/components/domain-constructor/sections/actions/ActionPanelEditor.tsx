import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { AnchoredLayer } from '../../ui/anchored-layer';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { copyText } from '../../ui/text-io';
import { cx, EmptyState, Field, InlineText, IssueBadge, Kbd, Segmented, Switch, useRowDrag } from '../entities/ui';
import { RefPicker } from './ActionEditors';
import {
    addableWidgets, addPanelItem, applyPanelOrder, buildPanelContext, exportPanelYaml,
    groupDestructive, groupPanelItems, panelGlyph, panelSubtitle, panelTitle,
    removePanelItem, reorderPanelItem, resolvePanel, setWidgetLabel, sortedOrder,
    ungroupPanelItem, type PanelItem, type PanelLocation,
} from './action-panels';

type Density = 'compact' | 'normal';
type LabelMode = 'full' | 'icons';
type Align = 'left' | 'right' | 'split';
type Surface = 'dark' | 'light';

interface Props { location: PanelLocation | null }

const Stepper: FC<{ value: number; min: number; max: number; onChange: (v: number) => void }> = ({
    value, min, max, onChange,
}) => (
    <div className="tvg-stepper">
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>−</button>
        <input
            type="number"
            value={value}
            min={min}
            max={max}
            onChange={(e) => {
                const n = Number(e.target.value);
                onChange(Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min);
            }}
            onKeyDown={(e) => e.stopPropagation()}
        />
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>+</button>
    </div>
);

export const ActionPanelEditor: FC<Props> = ({ location }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [density, setDensity] = useState<Density>('normal');
    const [labels, setLabels] = useState<LabelMode>('full');
    const [rowsSelected, setRowsSelected] = useState(true);
    const [align, setAlign] = useState<Align>('split');
    const [overflow, setOverflow] = useState(6);
    const [dimDisabled, setDimDisabled] = useState(true);
    const [surface, setSurface] = useState<Surface>('dark');
    const [checked, setChecked] = useState<Set<number>>(new Set());
    const [expanded, setExpanded] = useState<Set<number>>(new Set());
    const [pendingRemove, setPendingRemove] = useState<number | null>(null);
    const [groupLabel, setGroupLabel] = useState('Действия');
    const [groupOpen, setGroupOpen] = useState(false);

    useEffect(() => {
        setChecked(new Set()); setExpanded(new Set()); setPendingRemove(null);
    }, [location?.key]);

    const ctx = useMemo(() => buildPanelContext(doc, schema), [doc, schema]);
    const panel = useMemo(
        () => (location ? resolvePanel(ctx, location) : null), [ctx, location],
    );
    const addable = useMemo(
        () => (location ? addableWidgets(ctx, location) : []), [ctx, location],
    );

    const drag = useRowDrag(
        (from, to) => commit((d) => reorderPanelItem(d, location!.path, from, to)),
        !!location && (panel?.items.length ?? 0) > 1,
    );

    if (!location || !panel) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="▦"
                    title="Выберите панель действий"
                    hint="Панель определяет порядок и группировку кнопок в тулбаре списка, формы или карточки. Перетаскивайте элементы, объединяйте их в выпадающие группы и проверяйте результат на живом превью."
                />
            </div>
        );
    }

    const items = panel.items;
    const errors = panel.issues.filter((i) => i.severity === 'error');
    const warnings = panel.issues.filter((i) => i.severity === 'warning');
    const infos = panel.issues.filter((i) => i.severity === 'info');
    const destructiveIdx = items.filter((i) => i.destructive && i.actions.length).map((i) => i.index);
    const order = sortedOrder(items);
    const orderDirty = order.some((v, i) => v !== i);

    const doSort = () => {
        commit((d) => applyPanelOrder(d, location.path, sortedOrder(resolvePanel(buildPanelContext(d, schema), location).items)));
        setChecked(new Set());
        toast.success('Порядок приведён к сценарию', 'Создание слева, удаление справа. Отмена — Ctrl+Z.');
    };

    const doGroup = () => {
        const idx = [...checked].sort((a, b) => a - b);
        let res = { widgetId: null as string | null, grouped: 0 };
        commit((d) => {
            const c = buildPanelContext(d, schema);
            res = groupPanelItems(c, location, idx, groupLabel);
        });
        if (res.grouped) {
            toast.success(`Сгруппировано кнопок: ${res.grouped}`, `Создан виджет ${res.widgetId}`);
            setChecked(new Set());
            setGroupOpen(false);
        } else {
            toast.warning('Нужно минимум два действия', 'Выберите элементы, содержащие действия.');
        }
    };

    const doGroupDestructive = () => {
        let res = { widgetId: null as string | null, grouped: 0 };
        commit((d) => {
            const c = buildPanelContext(d, schema);
            res = groupDestructive(c, location);
        });
        if (res.grouped) toast.success(`Разрушающие объединены: ${res.grouped}`, `Виджет ${res.widgetId}`);
        else toast.info('Нечего объединять', 'В панели меньше двух разрушающих кнопок.');
    };

    const doUngroup = (index: number) => {
        let res = { created: 0, inserted: 0 };
        commit((d) => {
            const c = buildPanelContext(d, schema);
            res = ungroupPanelItem(c, location, index);
        });
        if (res.inserted) {
            toast.success(`Разгруппировано: ${res.inserted} кнопок`, res.created ? `Создано виджетов: ${res.created}` : undefined);
        }
    };

    const copyYaml = async () => {
        const ok = await copyText(exportPanelYaml(ctx, location));
        toast[ok ? 'success' : 'error'](ok ? 'YAML панели скопирован' : 'Не удалось скопировать');
    };

    const fixFor = (fix?: string, index?: number) => {
        if (fix === 'sort') return <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={doSort}>⚖ Упорядочить</button>;
        if (fix === 'ungroup' && index !== undefined) {
            return <button className="ent-btn ent-btn--sm" onClick={() => doUngroup(index)}>↔ Разгруппировать</button>;
        }
        if (fix === 'group-destructive') {
            return <button className="ent-btn ent-btn--sm" onClick={doGroupDestructive}>▾ Сгруппировать удаление</button>;
        }
        return null;
    };

    return (
        <div className="apn">
            <header className="apn__head">
                <span className="apn__glyph" aria-hidden="true">{panelGlyph(location)}</span>
                <div className="apn__titles">
                    <h2 className="apn__title">{panelTitle(location)}</h2>
                    <div className="apn__sub">
                        {panelSubtitle(location)}
                        {location.entity && <> · <b>{location.entity}</b></>}
                    </div>
                </div>
                <div className="apn__stats">
                    <span className="ent-pill ent-pill--accent">{items.length} кнопок</span>
                    <span className="ent-pill">{items.reduce((n, i) => n + i.actions.length, 0)} действий</span>
                    {panel.issues.length > 0 && <IssueBadge errors={errors.length} warnings={warnings.length} />}
                </div>
                <button
                    className="ent-btn ent-btn--sm"
                    onClick={() => { select(location.selectKey); setActiveTab('views'); }}
                    title="Открыть представление в разделе «Формы»"
                >↗ Представление</button>
                <button className="ent-btn ent-btn--sm" onClick={copyYaml} title="Скопировать YAML панели">⧉ YAML</button>
            </header>

            {/* ---------- Живое превью тулбара ---------- */}
            <div className={cx('apn__preview', surface === 'light' && 'apn__preview--light')}>
                <div className="apn__previewlabel">
                    <span className="ent-label">Превью тулбара</span>
                    <span className="apn__previewhint">
                        {rowsSelected ? 'строки выделены' : 'ничего не выделено'} · {labels === 'full' ? 'с подписями' : 'только иконки'}
                    </span>
                </div>
                <ToolbarPreview
                    items={items}
                    density={density}
                    labels={labels}
                    rowsSelected={rowsSelected}
                    align={align}
                    overflow={overflow}
                    dimDisabled={dimDisabled}
                />
                <div className="apn__controls">
                    <div className="apn__ctl">
                        <span className="apn__ctlname">Плотность</span>
                        <Segmented
                            active={density}
                            onChange={(k) => setDensity(k as Density)}
                            tabs={[{ key: 'normal', label: 'Обычная' }, { key: 'compact', label: 'Плотная' }]}
                        />
                    </div>
                    <div className="apn__ctl">
                        <span className="apn__ctlname">Подписи</span>
                        <Segmented
                            active={labels}
                            onChange={(k) => setLabels(k as LabelMode)}
                            tabs={[{ key: 'full', label: 'Текст' }, { key: 'icons', label: 'Иконки' }]}
                        />
                    </div>
                    <div className="apn__ctl">
                        <span className="apn__ctlname">Выравнивание</span>
                        <Segmented
                            active={align}
                            onChange={(k) => setAlign(k as Align)}
                            tabs={[{ key: 'left', label: '←' }, { key: 'split', label: '↔' }, { key: 'right', label: '→' }]}
                        />
                    </div>
                    <div className="apn__ctl">
                        <span className="apn__ctlname">Лимит кнопок</span>
                        <Stepper value={overflow} min={2} max={12} onChange={setOverflow} />
                    </div>
                    <div className="apn__ctl">
                        <span className="apn__ctlname">Фон</span>
                        <Segmented
                            active={surface}
                            onChange={(k) => setSurface(k as Surface)}
                            tabs={[{ key: 'dark', label: 'Тёмный' }, { key: 'light', label: 'Светлый' }]}
                        />
                    </div>
                    <div className="apn__ctl apn__ctl--switch">
                        <Switch small checked={rowsSelected} onChange={setRowsSelected} label="Строки выделены" />
                    </div>
                    <div className="apn__ctl apn__ctl--switch">
                        <Switch small checked={dimDisabled} onChange={setDimDisabled} label="Показывать неактивные" />
                    </div>
                    <div className="apn__ctlspacer" />
                    <button
                        className={cx('ent-btn', 'ent-btn--sm', orderDirty && 'ent-btn--primary')}
                        disabled={!orderDirty}
                        title="Создание → редактирование → просмотр → автоматизация → массовые → удаление"
                        onClick={doSort}
                    >⚖ Упорядочить</button>
                    <button
                        className="ent-btn ent-btn--sm"
                        disabled={destructiveIdx.length < 2}
                        title="Объединить все разрушающие кнопки в одну группу"
                        onClick={doGroupDestructive}
                    >▾ Сгруппировать удаление</button>
                </div>
            </div>

            <div className="apn__body ent-scroll">
                {/* ---------- Проверки ---------- */}
                {panel.issues.length > 0 && (
                    <section className="apn__checks">
                        <div className="ent-compat__title">
                            Проверка панели · {errors.length ? `✕ ${errors.length}` : ''} {warnings.length ? `⚠ ${warnings.length}` : ''} {infos.length ? `ℹ ${infos.length}` : ''}
                        </div>
                        {[...errors, ...warnings, ...infos].map((i, k) => (
                            <div key={k} className={cx('apn__check', `apn__check--${i.severity}`)}>
                                <span className="apn__checkicon">{i.severity === 'error' ? '✕' : i.severity === 'warning' ? '⚠' : 'ℹ'}</span>
                                <div className="apn__checkbody">
                                    <span className="apn__checkmsg">{i.message}</span>
                                    {i.hint && <span className="ent-hint">{i.hint}</span>}
                                </div>
                                {i.index !== undefined && (
                                    <button
                                        className="ent-btn ent-btn--sm"
                                        onClick={() => {
                                            setChecked(new Set([i.index!]));
                                            document.getElementById(`apn-item-${i.index}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                                        }}
                                    >Показать</button>
                                )}
                                {fixFor(i.fix, i.index)}
                            </div>
                        ))}
                    </section>
                )}

                {/* ---------- Массовые операции ---------- */}
                {checked.size > 0 && (
                    <div className="ent-bulkbar apn__bulk">
                        <span className="ent-bulkbar__count">{checked.size} выбрано</span>
                        <button
                            className="ent-btn ent-btn--sm ent-btn--primary"
                            disabled={checked.size < 2}
                            onClick={() => setGroupOpen(true)}
                        >▾ Сгруппировать</button>
                        <button
                            className="ent-btn ent-btn--sm"
                            onClick={() => {
                                const idx = [...checked].sort((a, b) => b - a);
                                commit((d) => { idx.forEach((i) => removePanelItem(d, location.path, i)); });
                                setChecked(new Set());
                                toast.success(`Удалено из панели: ${idx.length}`, 'Виджеты остались в форме. Отмена — Ctrl+Z.');
                            }}
                        >× Убрать из панели</button>
                        <div className="ent-toolbar__spacer" />
                        <button className="ent-btn ent-btn--ghost ent-btn--sm" onClick={() => setChecked(new Set())}>Снять</button>
                    </div>
                )}

                {/* ---------- Список элементов ---------- */}
                <section className="apn__list">
                    <div className="apn__listhead">
                        <span className="ent-label">Порядок кнопок</span>
                        <span className="ent-hint">перетащите за ⋮⋮ — порядок в списке = порядок в тулбаре</span>
                        <div className="ent-toolbar__spacer" />
                        {items.length > 1 && (
                            <button
                                className="ent-btn ent-btn--sm"
                                onClick={() => {
                                    const reversed = items.map((_, i) => items.length - 1 - i);
                                    commit((d) => applyPanelOrder(d, location.path, reversed));
                                }}
                                title="Обратить порядок"
                            >⇅ Обратить</button>
                        )}
                    </div>

                    {items.length === 0 && (
                        <EmptyState
                            icon="▦"
                            title="Панель пуста"
                            hint="Кнопки не отображаются. Добавьте виджеты действий ниже — порядок и группировку можно настроить сразу."
                        />
                    )}

                    {items.map((it) => {
                        const isOpen = expanded.has(it.index);
                        const groupable = it.actions.length > 0;
                        return (
                            <div key={`${it.widgetRef}-${it.index}`} id={`apn-item-${it.index}`}>
                                <div
                                    className={cx(
                                        'apn__item',
                                        it.missing && 'apn__item--missing',
                                        it.destructive && 'apn__item--danger',
                                        checked.has(it.index) && 'apn__item--checked',
                                        drag.rowClass(it.index),
                                    )}
                                    style={{ ['--it-hue' as never]: `var(${it.hue})` }}
                                    {...drag.row(it.index)}
                                >
                                    <span className="apn__ord">{it.index + 1}</span>
                                    <span className="ent-drag" {...(drag.handle(it.index) as any)}>⋮⋮</span>
                                    <input
                                        type="checkbox"
                                        className="ent-check"
                                        checked={checked.has(it.index)}
                                        disabled={!groupable}
                                        onChange={() => setChecked((prev) => {
                                            const n = new Set(prev);
                                            if (n.has(it.index)) n.delete(it.index); else n.add(it.index);
                                            return n;
                                        })}
                                    />
                                    <span className="apn__itemglyph" aria-hidden="true">{it.missing ? '⚠' : it.glyph}</span>

                                    <div className="apn__itemmain">
                                        <div className="apn__itemlabel">
                                            {it.widgetId && !it.isDomain ? (
                                                <InlineText
                                                    value={it.label}
                                                    placeholder="Подпись кнопки"
                                                    onCommit={(v) => {
                                                        let ok = false;
                                                        commit((d) => {
                                                            const c = buildPanelContext(d, schema);
                                                            const p = resolvePanel(c, location);
                                                            ok = setWidgetLabel(c, location, p.items[it.index], v);
                                                        });
                                                        if (!ok) toast.warning('Подпись нельзя изменить', 'Виджет не найден в форме сущности.');
                                                    }}
                                                />
                                            ) : (
                                                <span className="apn__itemstatic">{it.label}</span>
                                            )}
                                            {it.isGroup && <span className="ent-pill ent-pill--accent">группа · {it.actions.length}</span>}
                                            {it.destructive && <span className="ent-pill ent-pill--danger">удаление</span>}
                                            {it.needsSelection && <span className="ent-pill" title="Активна только при выделенных строках">выбор</span>}
                                        </div>
                                        <div className="apn__itemmeta">
                                            <code>{it.widgetRef || '—'}</code>
                                            {it.widgetType && <span className="ent-hint">· {it.widgetType}</span>}
                                            {it.isDomain && <span className="ent-hint">· доменный виджет</span>}
                                            {it.actions.length === 1 && (
                                                <span className="apn__itemtype" style={{ color: `var(${it.actions[0].hue})` }}>
                                                    {it.actions[0].glyph} {it.actions[0].type}
                                                    {it.actions[0].operation ? ` · ${it.actions[0].operation}` : ''}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <span className="apn__rank" title={`Сценарный приоритет: ${it.rank}`}>{it.rank}</span>

                                    <div className="apn__itemactions">
                                        {it.isGroup && (
                                            <button
                                                className="ent-iconbtn"
                                                title={isOpen ? 'Свернуть состав' : 'Показать состав группы'}
                                                onClick={() => setExpanded((prev) => {
                                                    const n = new Set(prev);
                                                    if (n.has(it.index)) n.delete(it.index); else n.add(it.index);
                                                    return n;
                                                })}
                                            >{isOpen ? '▴' : '▾'}</button>
                                        )}
                                        {it.isGroup && (
                                            <button className="ent-iconbtn" title="Разгруппировать в отдельные кнопки" onClick={() => doUngroup(it.index)}>↔</button>
                                        )}
                                        {it.widgetViewId && (
                                            <button
                                                className="ent-iconbtn"
                                                title="Открыть виджет в форме"
                                                onClick={() => { select(`view:${it.widgetViewId}/widget:${it.widgetId}`); setActiveTab('views'); }}
                                            >↗</button>
                                        )}
                                        <button
                                            className="ent-iconbtn ent-iconbtn--danger"
                                            title="Убрать из панели"
                                            onClick={() => setPendingRemove(it.index)}
                                        >×</button>
                                    </div>
                                </div>

                                {it.isGroup && isOpen && (
                                    <div className="apn__group">
                                        {it.actions.map((a, ai) => (
                                            <div key={`${a.actionId}-${ai}`} className="apn__groupitem">
                                                <span className="apn__groupord">{ai + 1}</span>
                                                <span className="apn__itemglyph" style={{ color: `var(${a.hue})` }}>{a.glyph}</span>
                                                <span className="apn__groupname">{a.label}</span>
                                                <code>{a.actionId}</code>
                                                {a.destructive && <span className="ent-pill ent-pill--danger">удаление</span>}
                                                <div className="ent-toolbar__spacer" />
                                                <button
                                                    className="ent-btn ent-btn--sm"
                                                    onClick={() => { select(`action:${a.actionId}`); setActiveTab('actions'); }}
                                                >Действие</button>
                                            </div>
                                        ))}
                                        <div className="ent-hint apn__grouphint">
                                            Порядок внутри группы задаётся в виджете <code>{it.widgetId}</code> — разгруппируйте,
                                            чтобы поменять последовательность кнопок.
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </section>

                {/* ---------- Добавление ---------- */}
                <section className="apn__add">
                    <div className="ent-label">Добавить кнопку</div>
                    {addable.length === 0 ? (
                        <div className="ent-hint">
                            Все виджеты действий формы уже в панели. Создайте новое действие или виджет в разделе «Формы».
                        </div>
                    ) : (
                        <div className="apn__addrow">
                            <RefPicker
                                value=""
                                options={addable.map((w) => ({
                                    value: w.value, label: w.label, hint: w.hint, badge: w.badge, group: w.group,
                                }))}
                                glyph="▦"
                                placeholder="Виджет действия"
                                onChange={(v) => {
                                    if (!v) return;
                                    commit((d) => addPanelItem(d, location.path, v));
                                    toast.success('Кнопка добавлена в конец панели', 'Перетащите её на нужное место.');
                                }}
                            />
                            <span className="ent-hint">{addable.length} доступно</span>
                        </div>
                    )}
                </section>

                <div className="ent-hint apn__foot">
                    <Kbd>⋮⋮</Kbd> перетаскивание · <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> отмена ·
                    порядок и группировка сохраняются в <code>actionPanel</code> представления
                </div>
            </div>

            <ConfirmDialog
                open={pendingRemove !== null}
                title="Убрать кнопку из панели?"
                confirmLabel="Убрать"
                description={
                    <div className="ent">
                        <p>
                            Элемент «{pendingRemove !== null ? items[pendingRemove]?.label : ''}» исчезнет из тулбара.
                            Виджет и действие останутся в схеме — их можно вернуть в панель позже.
                        </p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingRemove(null)}
                onConfirm={() => {
                    if (pendingRemove === null) return;
                    commit((d) => removePanelItem(d, location.path, pendingRemove));
                    setChecked(new Set());
                    setPendingRemove(null);
                    toast.success('Кнопка убрана из панели', 'Отмена — Ctrl+Z.');
                }}
            />

            <ConfirmDialog
                open={groupOpen}
                title={`Сгруппировать ${checked.size} кнопок`}
                confirmLabel="Сгруппировать"
                danger={false}
                description={
                    <div className="ent">
                        <p className="ent-hint">
                            Будет создан виджет действия с выпадающим списком. Выбранные элементы заменятся
                            одной кнопкой на позиции первого из них.
                        </p>
                        <Field label="Подпись группы">
                            <InlineText value={groupLabel} onCommit={setGroupLabel} placeholder="Действия" />
                        </Field>
                        <div className="apn__grouppreview">
                            {[...checked].sort((a, b) => a - b).map((i) => items[i]).filter(Boolean).map((it) => (
                                <div key={it.index} className="apn__grouppreviewitem">
                                    <span style={{ color: `var(${it.hue})` }}>{it.glyph}</span>
                                    {it.label}
                                    {it.actions.length > 1 && <span className="ent-pill">+{it.actions.length - 1}</span>}
                                </div>
                            ))}
                        </div>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setGroupOpen(false)}
                onConfirm={doGroup}
            />
        </div>
    );
};

// ============ Превью тулбара ============
const ToolbarPreview: FC<{
    items: PanelItem[];
    density: Density;
    labels: LabelMode;
    rowsSelected: boolean;
    align: Align;
    overflow: number;
    dimDisabled: boolean;
}> = ({ items, density, labels, rowsSelected, align, overflow, dimDisabled }) => {
    const live = items.filter((it) => !it.missing);
    const enabled = (it: PanelItem) => !it.needsSelection || rowsSelected;
    const visibleAll = dimDisabled ? live : live.filter(enabled);
    const head = visibleAll.slice(0, overflow);
    const tail = visibleAll.slice(overflow);

    const primary = align === 'split' ? head.filter((it) => it.rank <= 16) : [];
    const rest = align === 'split' ? head.filter((it) => it.rank > 16) : head;

    if (!live.length) {
        return (
            <div className="apn-toolbar apn-toolbar--empty">
                <span className="apn-toolbar__emptytext">Панель пуста — кнопок не будет</span>
            </div>
        );
    }

    return (
        <div
            className={cx(
                'apn-toolbar',
                density === 'compact' && 'apn-toolbar--compact',
                labels === 'icons' && 'apn-toolbar--icons',
                `apn-toolbar--${align}`,
            )}
        >
            <div className="apn-toolbar__side apn-toolbar__side--left">
                {(align === 'split' ? primary : rest).map((it) => (
                    <PreviewButton key={it.index} item={it} enabled={enabled(it)} labels={labels} />
                ))}
            </div>
            {align === 'split' && <div className="apn-toolbar__gap" />}
            <div className="apn-toolbar__side apn-toolbar__side--right">
                {align === 'split' && primary.map((it) => (
                    <PreviewButton key={`r-${it.index}`} item={it} enabled={enabled(it)} labels={labels} />
                ))}
                {tail.length > 0 && <OverflowButton items={tail} labels={labels} rowsSelected={rowsSelected} />}
            </div>
        </div>
    );
};

const PreviewButton: FC<{
    item: PanelItem;
    enabled: boolean;
    labels: LabelMode;
    inMenu?: boolean;
}> = ({ item, enabled, labels, inMenu }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLButtonElement | null>(null);
    const primary = item.rank <= 16;

    const cls = cx(
        'apn-btn',
        primary && 'apn-btn--primary',
        item.destructive && 'apn-btn--danger',
        !enabled && 'apn-btn--off',
        inMenu && 'apn-btn--menu',
    );

    if (!item.isGroup) {
        return (
            <button
                type="button"
                className={cls}
                style={{ ['--b-hue' as never]: `var(${item.hue})` }}
                disabled={!enabled}
                title={`${item.label}${item.needsSelection && !enabled ? '\nВыделите объекты в списке' : ''}`}
            >
                <span className="apn-btn__glyph" aria-hidden="true">{item.glyph}</span>
                {labels === 'full' && <span className="apn-btn__label">{item.label}</span>}
            </button>
        );
    }

    return (
        <>
            <button
                ref={ref}
                type="button"
                className={cx(cls, open && 'apn-btn--open')}
                style={{ ['--b-hue' as never]: `var(${item.hue})` }}
                disabled={!enabled}
                onClick={() => setOpen((v) => !v)}
                title={`${item.label} · ${item.actions.length} действий`}
            >
                <span className="apn-btn__glyph" aria-hidden="true">{item.actions[0]?.glyph ?? '▦'}</span>
                {labels === 'full' && <span className="apn-btn__label">{item.label}</span>}
                <span className="apn-btn__caret" aria-hidden="true">▾</span>
            </button>
            <AnchoredLayer
                open={open}
                anchorRef={ref}
                onClose={() => setOpen(false)}
                minWidth={220}
                maxWidth={320}
                preferredHeight={300}
                autoFocusSelector={null}
                role="menu"
                ariaLabel={item.label}
            >
                <div className="apn-menu">
                    <div className="apn-menu__title">{item.label}</div>
                    {item.actions.map((a, i) => (
                        <div
                            key={`${a.actionId}-${i}`}
                            className={cx('apn-menu__item', a.destructive && 'apn-menu__item--danger')}
                        >
                            <span className="apn-menu__glyph" style={{ color: `var(${a.hue})` }}>{a.glyph}</span>
                            <span className="apn-menu__label">{a.label}</span>
                            {a.destructive && <span className="apn-menu__mark">✕</span>}
                        </div>
                    ))}
                </div>
            </AnchoredLayer>
        </>
    );
};

const OverflowButton: FC<{ items: PanelItem[]; labels: LabelMode; rowsSelected: boolean }> = ({
    items, labels, rowsSelected,
}) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLButtonElement | null>(null);
    return (
        <>
            <button
                ref={ref}
                type="button"
                className={cx('apn-btn', 'apn-btn--overflow', open && 'apn-btn--open')}
                onClick={() => setOpen((v) => !v)}
                title={`Ещё ${items.length} действий`}
            >
                <span className="apn-btn__glyph" aria-hidden="true">⋯</span>
                {labels === 'full' && <span className="apn-btn__label">{items.length}</span>}
            </button>
            <AnchoredLayer
                open={open}
                anchorRef={ref}
                onClose={() => setOpen(false)}
                minWidth={230}
                maxWidth={330}
                preferredHeight={320}
                autoFocusSelector={null}
                role="menu"
                ariaLabel="Остальные действия"
            >
                <div className="apn-menu">
                    <div className="apn-menu__title">Не поместилось · {items.length}</div>
                    {items.map((it) => (
                        <div
                            key={it.index}
                            className={cx('apn-menu__item', it.destructive && 'apn-menu__item--danger', it.needsSelection && !rowsSelected && 'apn-menu__item--off')}
                        >
                            <span className="apn-menu__glyph" style={{ color: `var(${it.hue})` }}>{it.glyph}</span>
                            <span className="apn-menu__label">{it.label}</span>
                            {it.isGroup && <span className="apn-menu__mark">{it.actions.length}</span>}
                        </div>
                    ))}
                </div>
            </AnchoredLayer>
        </>
    );
};
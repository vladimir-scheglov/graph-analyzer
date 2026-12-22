import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { cx, EmptyState, InlineText, Kbd, Segmented, useRowDrag } from '../entities/ui';
import { RefPicker, Row, ToggleRow } from './view-ui';
import { CARD_TYPES, cardMeta, cardTitle, groupMeta, readInherit, type CardType } from './view-model';
import {
    addCard, availableWidgets, duplicateSub, listAdd, listMove, listRemove, listSet,
    panelAdd, removeSub, renameSub, setInherit, updateSub,
} from './view-handlers';
import { TypePicker } from '../../ui/picker';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const refOf = (v: unknown): string => (typeof v === 'string' ? v : str((v as any)?.id));

interface Props { viewId: string; raw: Record<string, unknown> }

export const EntityCardsTab: FC<Props> = ({ viewId, raw }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const [inspectorW, setInspectorW] = useState(470);
    const splitDrag = useRef<{ x: number; w: number } | null>(null);

    const cards = arr(raw.views);
    const groups = arr(raw.groups);
    const selectedId = selectionKey?.startsWith(`view:${viewId}/card:`)
        ? selectionKey.slice(`view:${viewId}/card:`.length) : null;
    const selected = selectedId ? cards.find((c: any) => c?.id === selectedId) ?? null : null;
    const drag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['views'], f, t)), cards.length > 1);

    const groupOptions = useMemo(() => groups.map((g: any) => ({
        value: g.id, label: str(g.label) || g.id, hint: g.id, group: groupMeta(str(g.type)).label, badge: str(g.type),
    })), [groups]);
    const widgetOptions = useMemo(() => availableWidgets(doc, schema, viewId, ['action'])
        .map((w) => ({ value: w.value, label: w.label, hint: w.hint, group: w.group, badge: w.badge })), [doc, schema, viewId]);
    const actionOptions = useMemo(() => schema.actions.map((a) => ({
        value: a.id, label: a.name || a.id, hint: a.id, group: 'Действия', badge: a.type,
    })), [schema.actions]);
    const menuOptions = useMemo(() => {
        const out: Array<{ value: string; label: string; hint: string; group: string }> = [];
        const menus = doc.get(['menus']);
        (Array.isArray(menus) ? menus : []).forEach((m: any) => {
            if (m?.type === 'root_menu') out.push({ value: m.id, label: str(m.label) || m.id, hint: m.id, group: 'Корневые разделы' });
            arr(m?.items).forEach((it: any) => out.push({
                value: it.id, label: `${str(m.label) || m.id} · ${str(it.label) || it.id}`, hint: it.id, group: 'Подразделы',
            }));
        });
        return out;
    }, [doc, schema]);

    return (
        <div className={cx('ent-attr', 'vw-split', selected && 'ent-attr--selected')}
            style={{ ['--inspector-w' as never]: `${inspectorW}px` }}>
            <div className="ent-attr__list">
                <div className="ent-toolbar ent-attr__toolbar">
                    <span className="ent-toolbar__meta">Карточки — панель, модальное окно и полноэкранная страница объекта</span>
                    <div className="ent-toolbar__spacer" />
                    <button className="ent-btn ent-btn--primary ent-btn--sm"
                        onClick={() => {
                            let id: string | null = null;
                            commit((d) => { id = addCard(d, viewId, 'panel'); });
                            if (id) select(`view:${viewId}/card:${id}`);
                        }}>+ Карточка</button>
                </div>
                <div className="ent-attr__table-wrap vw-list ent-scroll">
                    {cards.length === 0 && (
                        <EmptyState icon="▢" title="Карточек нет" hint="Сначала создайте группы с виджетами, затем соберите из них карточку." />
                    )}
                    {cards.map((c: any, i: number) => {
                        const m = cardMeta(str(c.type));
                        return (
                            <div key={c.id}
                                className={cx('vw-row2', c.id === selectedId && 'vw-row2--selected', drag.rowClass(i))}
                                style={{ ['--it-hue' as never]: `var(${m.hue})` }}
                                onClick={() => select(`view:${viewId}/card:${c.id}`)}
                                {...drag.row(i)}
                            >
                                <span className="vw-row2__ord">{i + 1}</span>
                                <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                                <span className="vw-row2__glyph">{m.glyph}</span>
                                <span className="vw-row2__main">
                                    <b>{cardTitle(c)}</b>
                                    <code>{c.id}</code>
                                </span>
                                <span className="ent-pill" style={{ color: `var(${m.hue})`, borderColor: `color-mix(in srgb, var(${m.hue}) 45%, transparent)` }}>{m.label}</span>
                                <span className="vw-row2__actions">
                                    <button className="ent-iconbtn" title="Дублировать"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            let nid: string | null = null;
                                            commit((d) => { nid = duplicateSub(d, viewId, 'views', c.id); });
                                            if (nid) select(`view:${viewId}/card:${nid}`);
                                        }}>⧉</button>
                                    <button className="ent-iconbtn ent-iconbtn--danger"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            commit((d) => removeSub(d, viewId, 'views', c.id));
                                            if (selectedId === c.id) select(`view:${viewId}`);
                                            toast.success('Карточка удалена', 'Отмена — Ctrl+Z.');
                                        }}>×</button>
                                </span>
                            </div>
                        );
                    })}
                </div>
                <div className="ent-attr__foot"><span>{cards.length} карточек</span></div>
            </div>

            <div className="ent-split" role="separator" aria-orientation="vertical"
                onPointerDown={(e) => { splitDrag.current = { x: e.clientX, w: inspectorW }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { const d = splitDrag.current; if (d) setInspectorW(clamp(d.w + (d.x - e.clientX), 370, 780)); }}
                onPointerUp={(e) => { splitDrag.current = null; try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ } }} />
            <div className="ent-attr__backdrop" onClick={() => select(`view:${viewId}`)} />

            <aside className="ent-inspector">
                {selected ? (
                    <CardInspector
                        viewId={viewId} card={selected} cards={cards}
                        groupOptions={groupOptions} widgetOptions={widgetOptions}
                        actionOptions={actionOptions} menuOptions={menuOptions}
                        onClose={() => select(`view:${viewId}`)}
                    />
                ) : (
                    <div className="ent-inspector__empty ent-scroll">
                        <div className="ent-inspector__empty-icon">▢</div>
                        <h3 className="ent-inspector__empty-title">Карточка объекта</h3>
                        <p className="ent-inspector__empty-hint">
                            Панель открывается по клику на объект, окно — действием создания или редактирования,
                            страница — по маршруту пункта меню.
                        </p>
                        <div className="vw-typecatalog">
                            {CARD_TYPES.map((t) => (
                                <button key={t.value} className="vw-typecatalog__item"
                                    style={{ ['--t-hue' as never]: `var(${t.hue})` }} title={t.hint}
                                    onClick={() => {
                                        let id: string | null = null;
                                        commit((d) => { id = addCard(d, viewId, t.value); });
                                        if (id) select(`view:${viewId}/card:${id}`);
                                    }}>
                                    <span>{t.glyph}</span><b>{t.label}</b>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </aside>
        </div>
    );
};

const CardInspector: FC<{
    viewId: string; card: any; cards: any[];
    groupOptions: any[]; widgetOptions: any[]; actionOptions: any[]; menuOptions: any[];
    onClose: () => void;
}> = ({ viewId, card, cards, groupOptions, widgetOptions, actionOptions, menuOptions, onClose }) => {
    const commit = useEditorStore((s) => s.commit);
    const type = str(card.type) as CardType;
    const meta = cardMeta(type);
    const ci = cards.findIndex((c: any) => c.id === card.id);
    const set = (p: readonly (string | number)[], v: unknown) =>
        commit((d) => updateSub(d, viewId, 'views', card.id, p, v));

    const tabs = arr(card.tabs);
    const tabInh = readInherit(tabs);
    const menu = arr(card.menu);
    const menuInh = readInherit(menu);
    const panel = arr(card.actionPanel);
    const panelInh = readInherit(panel);

    const tabDrag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['views', ci, 'tabs'], f, t)), tabs.length > 1);
    const menuDrag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['views', ci, 'menu'], f, t)), menu.length > 1);
    const panelDrag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['views', ci, 'actionPanel'], f, t)), panel.length > 1);

    const tabOptions = groupOptions.filter((g) => g.badge === 'tab');
    const blockOptions = groupOptions.filter((g) => ['block', 'tabs', 'resizable_block_pair'].includes(g.badge));
    const formOptions = groupOptions.filter((g) => g.badge === 'form');

    return (
        <div className="ent-inspector__inner">
            <header className="ent-inspector__head ent-inspector__head--row">
                <div className="ent-inspector__title">
                    <span className="ent-inspector__id">{cardTitle(card)}</span>
                    <span className="ent-inspector__sub">{meta.label} · {card.id}</span>
                </div>
                <button className="ent-iconbtn" onClick={onClose}>×</button>
            </header>

            <div className="ent-inspector__body ent-scroll">
                <div className="vw-inspsec">
                    <Row label="ID">
                        <InlineText mono value={card.id} onCommit={(v) => {
                            if (v === card.id) return;
                            let n = 0;
                            commit((d) => { n = renameSub(d, viewId, 'views', card.id, v); });
                            toast.success(`ID изменён на «${v}»`, n ? `Обновлено ссылок: ${n}` : undefined);
                        }} />
                    </Row>
                    <Row label="Тип">
                        <TypePicker
                            value={type}
                            types={CARD_TYPES}
                            title="Тип карточки"
                            onChange={(v) => set(['type'], v)}
                        />
                    </Row>
                    <Row label="Лейбл" hint="Поддерживает подстановки {attrId}">
                        <InlineText value={str(card.label)} placeholder="{name}" onCommit={(v) => set(['label'], v || undefined)} />
                    </Row>
                    <Row label="Описание">
                        <InlineText value={str(card.description)} placeholder="Название в конструкторе" onCommit={(v) => set(['description'], v || undefined)} />
                    </Row>
                    {type !== 'modal' && (
                        <Row label="Наследовать из">
                            <RefPicker value={str(card.inherits)} glyph="↳" placeholder="Родительская карточка"
                                options={cards.filter((c: any) => c.type === type && c.id !== card.id)
                                    .map((c: any) => ({ value: c.id, label: cardTitle(c), hint: c.id, group: 'Карточки формы' }))}
                                onChange={(v) => set(['inherits'], v || undefined)} />
                        </Row>
                    )}
                </div>

                {/* ---------- Панель ---------- */}
                {type === 'panel' && (
                    <>
                        <RefListSection
                            title="Вкладки" hint="Порядок определяет последовательность вкладок"
                            items={tabs} inh={tabInh} hasParent={!!str(card.inherits)}
                            options={tabOptions} glyph="⊟" field="tab"
                            onMode={(m) => commit((d) => setInherit(d, viewId, ['views', ci, 'tabs'], m))}
                            onAdd={() => commit((d) => { listAdd(d, viewId, ['views', ci, 'tabs'], { tab: '' }); })}
                            onRemove={(i) => commit((d) => listRemove(d, viewId, ['views', ci, 'tabs'], i))}
                            onSet={(i, v) => commit((d) => listSet(d, viewId, ['views', ci, 'tabs'], i, 'tab', v))}
                            onMove={(f, t) => commit((d) => listMove(d, viewId, ['views', ci, 'tabs'], f, t))}
                            drag={tabDrag} withLabel
                            onLabel={(i, v) => commit((d) => listSet(d, viewId, ['views', ci, 'tabs'], i, 'label', v || undefined))}
                        />
                        <RefListSection
                            title="Меню панели" hint="Действия в выпадающем меню карточки"
                            items={menu} inh={menuInh} hasParent={!!str(card.inherits)}
                            options={actionOptions} glyph="▶" field="action"
                            onMode={(m) => commit((d) => setInherit(d, viewId, ['views', ci, 'menu'], m))}
                            onAdd={() => commit((d) => { listAdd(d, viewId, ['views', ci, 'menu'], { action: '' }); })}
                            onRemove={(i) => commit((d) => listRemove(d, viewId, ['views', ci, 'menu'], i))}
                            onSet={(i, v) => commit((d) => listSet(d, viewId, ['views', ci, 'menu'], i, 'action', v))}
                            onMove={(f, t) => commit((d) => listMove(d, viewId, ['views', ci, 'menu'], f, t))}
                            drag={menuDrag} withLabel
                            onLabel={(i, v) => commit((d) => listSet(d, viewId, ['views', ci, 'menu'], i, 'label', v || undefined))}
                        />
                        <ActionRefSection
                            title="Нижняя секция" hint="Кнопки под содержимым панели"
                            items={arr(card.footer)} options={actionOptions}
                            onAdd={() => set(['footer'], [...arr(card.footer), { action: '' }])}
                            onRemove={(i) => set(['footer'], arr(card.footer).filter((_: any, j: number) => j !== i))}
                            onSet={(i, f, v) => set(['footer', i, f], v)}
                            behavior
                        />
                        <ActionRefSection
                            title="При открытии (onView)" hint="Действия set_attribute_value, вызываемые автоматически"
                            items={arr(card.onView)} options={actionOptions.filter((o) => o.badge === 'set_attribute_value')}
                            onAdd={() => set(['onView'], [...arr(card.onView), { action: '' }])}
                            onRemove={(i) => set(['onView'], arr(card.onView).filter((_: any, j: number) => j !== i))}
                            onSet={(i, f, v) => set(['onView', i, f], v)}
                        />
                    </>
                )}

                {/* ---------- Окно ---------- */}
                {type === 'modal' && (
                    <>
                        <div className="vw-inspsec">
                            <Row label="Форма">
                                <RefPicker value={str(card.form)} options={formOptions} glyph="▣" placeholder="Группа типа form"
                                    onChange={(v) => set(['form'], v)} />
                            </Row>
                        </div>
                        <div className="vw-inspsec">
                            <div className="vw-sub__head">
                                <span className="ent-label">Кнопки окна</span>
                                <div className="ent-toolbar__spacer" />
                                <button className="ent-btn ent-btn--sm"
                                    onClick={() => set(['buttons'], [...arr(card.buttons), { type: 'submit', label: '' }])}>+ Кнопка</button>
                            </div>
                            {arr(card.buttons).map((b: any, i: number) => (
                                <div key={i} className="vw-item vw-item--wide">
                                    <span className="vw-item__ord">{i + 1}</span>
                                    <Segmented
                                        active={str(b?.type) || 'submit'}
                                        onChange={(k) => set(['buttons', i, 'type'], k)}
                                        tabs={[{ key: 'submit', label: 'Отправка' }, { key: 'close', label: 'Закрытие' }]}
                                    />
                                    <input key={`lbl:${str(b?.label)}`} className="ent-inline vw-item__labelinput" defaultValue={str(b?.label)} placeholder="Название"
                                        onKeyDown={(e) => e.stopPropagation()}
                                        onBlur={(e) => set(['buttons', i, 'label'], e.target.value || undefined)} />
                                    <button className="ent-iconbtn ent-iconbtn--danger"
                                        onClick={() => set(['buttons'], arr(card.buttons).filter((_: any, j: number) => j !== i))}>×</button>
                                </div>
                            ))}
                        </div>
                        <ActionRefSection
                            title="Нижняя секция" hint="Только сценарии и автоматизации"
                            items={arr(card.footer)} options={actionOptions.filter((o) => ['scenario', 'automation'].includes(o.badge))}
                            onAdd={() => set(['footer'], [...arr(card.footer), { action: '', behavior: 'run' }])}
                            onRemove={(i) => set(['footer'], arr(card.footer).filter((_: any, j: number) => j !== i))}
                            onSet={(i, f, v) => set(['footer', i, f], v)}
                            behavior
                        />
                    </>
                )}

                {/* ---------- Страница ---------- */}
                {type === 'page' && (
                    <>
                        <div className="vw-inspsec">
                            <Row label="Пункт меню" hint="Определяет маршрут страницы и подсветку меню">
                                <RefPicker value={str(card.menuItem)} options={menuOptions} glyph="☰" placeholder="Пункт меню"
                                    onChange={(v) => set(['menuItem'], v)} />
                            </Row>
                            <Row label="Наполнение">
                                <Segmented
                                    active={str(card.block) ? 'block' : 'tabs'}
                                    onChange={(k) => {
                                        if (k === 'block') { set(['tabs'], undefined); set(['block'], ''); }
                                        else { set(['block'], undefined); set(['tabs'], []); }
                                    }}
                                    tabs={[{ key: 'block', label: 'Блок' }, { key: 'tabs', label: 'Вкладки' }]}
                                />
                            </Row>
                            {str(card.block) !== '' && card.block !== undefined && (
                                <Row label="Блок">
                                    <RefPicker value={str(card.block)} options={blockOptions} glyph="▭" placeholder="Группа типа block"
                                        onChange={(v) => set(['block'], v)} />
                                </Row>
                            )}
                        </div>

                        {card.block === undefined && (
                            <RefListSection
                                title="Вкладки страницы" items={tabs} inh={tabInh} hasParent={!!str(card.inherits)}
                                options={tabOptions} glyph="⊟" field="tab"
                                onMode={(m) => commit((d) => setInherit(d, viewId, ['views', ci, 'tabs'], m))}
                                onAdd={() => commit((d) => { listAdd(d, viewId, ['views', ci, 'tabs'], { tab: '' }); })}
                                onRemove={(i) => commit((d) => listRemove(d, viewId, ['views', ci, 'tabs'], i))}
                                onSet={(i, v) => commit((d) => listSet(d, viewId, ['views', ci, 'tabs'], i, 'tab', v))}
                                onMove={(f, t) => commit((d) => listMove(d, viewId, ['views', ci, 'tabs'], f, t))}
                                drag={tabDrag} withLabel
                                onLabel={(i, v) => commit((d) => listSet(d, viewId, ['views', ci, 'tabs'], i, 'label', v || undefined))}
                            />
                        )}

                        <RefListSection
                            title="Панель действий" hint="Кнопки над содержимым страницы"
                            items={panel} inh={panelInh} hasParent={!!str(card.inherits)}
                            options={widgetOptions} glyph="▦" field="widget"
                            onMode={(m) => commit((d) => setInherit(d, viewId, ['views', ci, 'actionPanel'], m))}
                            onAdd={() => commit((d) => panelAdd(d, viewId, ['views', ci, 'actionPanel'], widgetOptions[0]?.value ?? ''))}
                            onRemove={(i) => commit((d) => listRemove(d, viewId, ['views', ci, 'actionPanel'], i))}
                            onSet={(i, v) => commit((d) => listSet(d, viewId, ['views', ci, 'actionPanel'], i, 'widget', v))}
                            onMove={(f, t) => commit((d) => listMove(d, viewId, ['views', ci, 'actionPanel'], f, t))}
                            drag={panelDrag}
                        />

                        <div className="vw-inspsec">
                            <ToggleRow label="Закреплённый блок" checked={!!card.pinnedView}
                                onChange={(v) => set(['pinnedView'], v ? { block: '', position: 'top' } : undefined)} />
                            {card.pinnedView && (
                                <>
                                    <Row label="Блок">
                                        <RefPicker value={str(card.pinnedView.block)} options={blockOptions.filter((o) => o.badge === 'block')}
                                            glyph="▭" placeholder="Блок" onChange={(v) => set(['pinnedView', 'block'], v)} />
                                    </Row>
                                    <Row label="Позиция">
                                        <Segmented active={str(card.pinnedView.position) || 'top'}
                                            onChange={(k) => set(['pinnedView', 'position'], k)}
                                            tabs={[{ key: 'top', label: 'Сверху' }, { key: 'bottom', label: 'Снизу' }]} />
                                    </Row>
                                    {(['height', 'minHeight', 'maxHeight'] as const).map((f) => (
                                        <Row key={f} label={f}>
                                            <InlineText value={str(card.pinnedView[f])} placeholder="30%"
                                                onCommit={(v) => set(['pinnedView', f], v || undefined)} />
                                        </Row>
                                    ))}
                                </>
                            )}
                        </div>

                        <ActionRefSection
                            title="При открытии (onView)" items={arr(card.onView)}
                            options={actionOptions.filter((o) => o.badge === 'set_attribute_value')}
                            onAdd={() => set(['onView'], [...arr(card.onView), { action: '' }])}
                            onRemove={(i) => set(['onView'], arr(card.onView).filter((_: any, j: number) => j !== i))}
                            onSet={(i, f, v) => set(['onView', i, f], v)}
                        />
                    </>
                )}
            </div>

            <footer className="ent-inspector__foot">
                <span className="ent-inspector__foot-hint"><Kbd>Esc</Kbd> снять выбор</span>
            </footer>
        </div>
    );
};

// ============ Список ссылок с наследованием ============
const RefListSection: FC<{
    title: string; hint?: string; items: any[];
    inh: { mode: any; except: any[] }; hasParent: boolean;
    options: any[]; glyph: string; field: string;
    onMode: (m: any) => void; onAdd: () => void; onRemove: (i: number) => void;
    onSet: (i: number, v: string) => void; onMove: (f: number, t: number) => void;
    drag: ReturnType<typeof useRowDrag>;
    withLabel?: boolean; onLabel?: (i: number, v: string) => void;
}> = ({ title, hint, items, inh, hasParent, options, glyph, field, onMode, onAdd, onRemove, onSet, drag, withLabel, onLabel }) => (
    <div className="vw-inspsec">
        <div className="vw-sub__head">
            <span className="ent-label">{title}</span>
            <span className="ent-pill ent-pill--accent">{items.filter((x) => !(x && 'inherit' in x)).length}</span>
            <div className="ent-toolbar__spacer" />
            <button className="ent-btn ent-btn--sm" onClick={onAdd}>+</button>
        </div>
        {hint && <div className="ent-hint">{hint}</div>}
        {hasParent && (
            <Segmented
                active={inh.mode ?? 'append'} onChange={onMode}
                tabs={[{ key: 'append', label: 'Дополнять' }, { key: 'override', label: 'Переопределить' }, { key: 'except', label: 'Кроме' }]}
            />
        )}
        {items.map((x: any, i: number) => {
            if (x && 'inherit' in x) {
                return (
                    <div key={`inh-${i}`} className="vw-marker">
                        <span className="vw-marker__glyph">↳</span>
                        <span>Наследование · {str(x.inherit?.type)}</span>
                    </div>
                );
            }
            return (
                <div key={i} className={cx('vw-item', 'vw-item--wide', 'vw-item--stacked', drag.rowClass(i))} {...drag.row(i)}>
                    <span className="vw-item__ord">{i + 1}</span>
                    <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                    <div className="vw-item__stack">
                        <div className="vw-item__pick">
                            <RefPicker value={refOf(x?.[field])} options={options} glyph={glyph} placeholder="—"
                                onChange={(v) => onSet(i, v)} />
                        </div>
                        {withLabel && onLabel && (
                            <input key={`lbl:${str(x?.label)}`} className="ent-inline vw-item__labelinput" defaultValue={str(x?.label)} placeholder="Название"
                                onKeyDown={(e) => e.stopPropagation()} onBlur={(e) => onLabel(i, e.target.value)} />
                        )}
                    </div>
                    <button className="ent-iconbtn ent-iconbtn--danger" onClick={() => onRemove(i)}>×</button>
                </div>
            );
        })}
    </div>
);

const ActionRefSection: FC<{
    title: string; hint?: string; items: any[]; options: any[];
    onAdd: () => void; onRemove: (i: number) => void;
    onSet: (i: number, field: string, v: unknown) => void; behavior?: boolean;
}> = ({ title, hint, items, options, onAdd, onRemove, onSet, behavior }) => (
    <div className="vw-inspsec">
        <div className="vw-sub__head">
            <span className="ent-label">{title}</span>
            <div className="ent-toolbar__spacer" />
            <button className="ent-btn ent-btn--sm" onClick={onAdd}>+</button>
        </div>
        {hint && <div className="ent-hint">{hint}</div>}
        {items.map((x: any, i: number) => (
            <div key={i} className="vw-item vw-item--wide">
                <span className="vw-item__ord">{i + 1}</span>
                <div className="vw-item__pick">
                    <RefPicker value={str(x?.action)} options={options} glyph="▶" placeholder="Действие"
                        onChange={(v) => onSet(i, 'action', v)} />
                </div>
                {behavior && (
                    <Segmented
                        active={str(x?.behavior) || 'run'} onChange={(k) => onSet(i, 'behavior', k)}
                        tabs={[{ key: 'run', label: 'run' }, { key: 'run_close', label: 'close' }, { key: 'run_submit', label: 'submit' }]}
                    />
                )}
                <button className="ent-iconbtn ent-iconbtn--danger" onClick={() => onRemove(i)}>×</button>
            </div>
        ))}
    </div>
);
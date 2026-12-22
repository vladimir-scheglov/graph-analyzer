import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { cx, EmptyState, InlineText, Kbd, Segmented, useRowDrag } from '../entities/ui';
import { RefPicker, Row, ToggleRow } from './view-ui';
import { GROUP_TYPES, groupMeta, readInherit, type GroupType } from './view-model';
import {
    addComponent, addGroup, availableWidgets, duplicateSub, listMove,
    removeSub, renameSub, setComponent, setInherit, updateSub,
} from './view-handlers';
import { TypePicker } from '../../ui/picker';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Props { viewId: string; raw: Record<string, unknown> }

export const EntityGroupsTab: FC<Props> = ({ viewId, raw }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const [inspectorW, setInspectorW] = useState(460);
    const splitDrag = useRef<{ x: number; w: number } | null>(null);

    const groups = arr(raw.groups);
    const selectedId = selectionKey?.startsWith(`view:${viewId}/group:`)
        ? selectionKey.slice(`view:${viewId}/group:`.length) : null;
    const selected = selectedId ? groups.find((g: any) => g?.id === selectedId) ?? null : null;

    const drag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['groups'], f, t)), groups.length > 1);

    const groupOptions = useMemo(() => groups.map((g: any) => ({
        value: g.id, label: str(g.label) || g.id, hint: g.id, group: groupMeta(str(g.type)).label, badge: str(g.type),
    })), [groups]);

    const widgetOptions = useMemo(
        () => availableWidgets(doc, schema, viewId).map((w) => ({
            value: w.value, label: w.label, hint: w.hint, group: w.group, badge: w.badge,
        })),
        [doc, schema, viewId],
    );

    return (
        <div className={cx('ent-attr', 'vw-split', selected && 'ent-attr--selected')}
            style={{ ['--inspector-w' as never]: `${inspectorW}px` }}>
            <div className="ent-attr__list">
                <div className="ent-toolbar ent-attr__toolbar">
                    <span className="ent-toolbar__meta">Группы объединяют виджеты в блоки, вкладки и формы</span>
                    <div className="ent-toolbar__spacer" />
                    <button className="ent-btn ent-btn--primary ent-btn--sm"
                        onClick={() => {
                            let id: string | null = null;
                            commit((d) => { id = addGroup(d, viewId, 'block'); });
                            if (id) select(`view:${viewId}/group:${id}`);
                        }}>+ Группа</button>
                </div>
                <div className="ent-attr__table-wrap vw-list ent-scroll">
                    {groups.length === 0 && (
                        <EmptyState icon="⊞" title="Групп нет" hint="Создайте блок с виджетами, затем вкладку с блоком — и добавьте вкладку на карточку." />
                    )}
                    {groups.map((g: any, i: number) => {
                        const m = groupMeta(str(g.type));
                        const comps = arr(g.components).filter((c: any) => !(c && 'inherit' in c));
                        return (
                            <div key={g.id}
                                className={cx('vw-row2', g.id === selectedId && 'vw-row2--selected', drag.rowClass(i))}
                                style={{ ['--it-hue' as never]: `var(${m.hue})` }}
                                onClick={() => select(`view:${viewId}/group:${g.id}`)}
                                {...drag.row(i)}
                            >
                                <span className="vw-row2__ord">{i + 1}</span>
                                <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                                <span className="vw-row2__glyph">{m.glyph}</span>
                                <span className="vw-row2__main">
                                    <b>{str(g.label) || str(g.description) || g.id}</b>
                                    <code>{g.id}</code>
                                </span>
                                <span className="ent-pill" style={{ color: `var(${m.hue})`, borderColor: `color-mix(in srgb, var(${m.hue}) 45%, transparent)` }}>{m.label}</span>
                                <span className="ent-pill ent-pill--accent">{comps.length}</span>
                                <span className="vw-row2__actions">
                                    <button className="ent-iconbtn" title="Дублировать"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            let nid: string | null = null;
                                            commit((d) => { nid = duplicateSub(d, viewId, 'groups', g.id); });
                                            if (nid) select(`view:${viewId}/group:${nid}`);
                                        }}>⧉</button>
                                    <button className="ent-iconbtn ent-iconbtn--danger"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            commit((d) => removeSub(d, viewId, 'groups', g.id));
                                            if (selectedId === g.id) select(`view:${viewId}`);
                                            toast.success('Группа удалена', 'Отмена — Ctrl+Z.');
                                        }}>×</button>
                                </span>
                            </div>
                        );
                    })}
                </div>
                <div className="ent-attr__foot">
                    <span>{groups.length} групп</span>
                    <div className="ent-toolbar__spacer" />
                    <span>порядок групп не влияет на интерфейс — важен порядок компонентов</span>
                </div>
            </div>

            <div className="ent-split" role="separator" aria-orientation="vertical"
                onPointerDown={(e) => { splitDrag.current = { x: e.clientX, w: inspectorW }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { const d = splitDrag.current; if (d) setInspectorW(clamp(d.w + (d.x - e.clientX), 360, 760)); }}
                onPointerUp={(e) => { splitDrag.current = null; try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* noop */ } }} />
            <div className="ent-attr__backdrop" onClick={() => select(`view:${viewId}`)} />

            <aside className="ent-inspector">
                {selected ? (
                    <GroupInspector
                        viewId={viewId} group={selected} groups={groups}
                        groupOptions={groupOptions} widgetOptions={widgetOptions}
                        onClose={() => select(`view:${viewId}`)}
                    />
                ) : (
                    <div className="ent-inspector__empty ent-scroll">
                        <div className="ent-inspector__empty-icon">⊞</div>
                        <h3 className="ent-inspector__empty-title">Группа виджетов</h3>
                        <p className="ent-inspector__empty-hint">
                            Блок собирает виджеты, вкладка — блоки, форма — поля окна. Группа вкладок и блок из двух
                            секций используются в полноэкранной карточке.
                        </p>
                        <div className="vw-typecatalog">
                            {GROUP_TYPES.map((t) => (
                                <button key={t.value} className="vw-typecatalog__item"
                                    style={{ ['--t-hue' as never]: `var(${t.hue})` }} title={t.hint}
                                    onClick={() => {
                                        let id: string | null = null;
                                        commit((d) => { id = addGroup(d, viewId, t.value); });
                                        if (id) select(`view:${viewId}/group:${id}`);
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

const GroupInspector: FC<{
    viewId: string; group: any; groups: any[];
    groupOptions: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
    widgetOptions: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
    onClose: () => void;
}> = ({ viewId, group, groups, groupOptions, widgetOptions, onClose }) => {
    const commit = useEditorStore((s) => s.commit);
    const type = str(group.type) as GroupType;
    const meta = groupMeta(type);
    const comps = arr(group.components);
    const inh = readInherit(comps);
    const layout = group.layout ?? {};
    const set = (p: readonly (string | number)[], v: unknown) =>
        commit((d) => updateSub(d, viewId, 'groups', group.id, p, v));

    const drag = useRowDrag(
        (f, t) => commit((d) => {
            const gi = groups.findIndex((g: any) => g.id === group.id);
            if (gi >= 0) listMove(d, viewId, ['groups', gi, 'components'], f, t);
        }),
        comps.length > 1,
    );

    const allowed = meta.components;
    const blockOptions = groupOptions.filter((o) =>
        type === 'tabs' ? o.badge === 'tab'
            : type === 'resizable_block_pair' ? ['block', 'tabs'].includes(o.badge)
                : ['block', 'tabs', 'resizable_block_pair'].includes(o.badge));

    const gi = groups.findIndex((g: any) => g.id === group.id);

    return (
        <div className="ent-inspector__inner">
            <header className="ent-inspector__head ent-inspector__head--row">
                <div className="ent-inspector__title">
                    <span className="ent-inspector__id">{str(group.label) || group.id}</span>
                    <span className="ent-inspector__sub">{meta.label} · {group.id}</span>
                </div>
                <button className="ent-iconbtn" onClick={onClose}>×</button>
            </header>

            <div className="ent-inspector__body ent-scroll">
                <div className="vw-inspsec">
                    <Row label="ID">
                        <InlineText mono value={group.id} onCommit={(v) => {
                            if (v === group.id) return;
                            let n = 0;
                            commit((d) => { n = renameSub(d, viewId, 'groups', group.id, v); });
                            toast.success(`ID изменён на «${v}»`, n ? `Обновлено ссылок: ${n}` : undefined);
                        }} />
                    </Row>
                    <Row label="Тип">
                        <TypePicker
                            value={type}
                            types={GROUP_TYPES}
                            title="Тип группы"
                            onChange={(v) => set(['type'], v)}
                        />
                    </Row>
                    {(type === 'block' || type === 'tab' || type === 'tabs') && (
                        <Row label="Лейбл">
                            <InlineText value={str(group.label)} placeholder="Название в интерфейсе" onCommit={(v) => set(['label'], v || undefined)} />
                        </Row>
                    )}
                    <Row label="Описание">
                        <InlineText value={str(group.description)} placeholder="Назначение группы" onCommit={(v) => set(['description'], v || undefined)} />
                    </Row>
                    {['block', 'tab', 'form'].includes(type) && (
                        <Row label="Наследовать из">
                            <RefPicker
                                value={str(group.inherits)} glyph="↳" placeholder="Родительская группа"
                                options={groupOptions.filter((o) => o.badge === type && o.value !== group.id)}
                                onChange={(v) => set(['inherits'], v || undefined)}
                            />
                        </Row>
                    )}
                </div>

                {type === 'block' && (
                    <div className="vw-inspsec">
                        <ToggleRow label="Сворачивающийся блок" checked={layout.expandable === true}
                            onChange={(v) => set(['layout', 'expandable'], v ? true : undefined)}
                            hint="Для сворачивающегося блока обязателен лейбл" />
                        <Row label="Направление">
                            <Segmented active={str(layout.direction) || 'column'}
                                onChange={(k) => set(['layout', 'direction'], k)}
                                tabs={[{ key: 'column', label: 'Вертикально' }, { key: 'row', label: 'Горизонтально' }]} />
                        </Row>
                    </div>
                )}

                {(type === 'tabs' || type === 'resizable_block_pair') && (
                    <div className="vw-inspsec">
                        {(['height', 'minHeight', 'maxHeight'] as const).map((f) => (
                            <Row key={f} label={f} hint="Например 30% или 240px">
                                <InlineText value={str(layout[f])} placeholder="auto" onCommit={(v) => set(['layout', f], v || undefined)} />
                            </Row>
                        ))}
                        {type === 'resizable_block_pair' && (
                            <Row label="Ширина левой секции, %">
                                <input key={`sr:${layout.sizeRatio?.left ?? ''}`} className="ent-inline" type="number" min={1} max={99}
                                    defaultValue={layout.sizeRatio?.left ?? ''}
                                    onKeyDown={(e) => e.stopPropagation()}
                                    onBlur={(e) => set(['layout', 'sizeRatio'], e.target.value === '' ? undefined : { left: Number(e.target.value) })} />
                            </Row>
                        )}
                    </div>
                )}

                <div className="vw-inspsec">
                    <div className="vw-sub__head">
                        <span className="ent-label">Компоненты</span>
                        <span className="ent-pill ent-pill--accent">{comps.filter((c: any) => !(c && 'inherit' in c)).length}</span>
                        <div className="ent-toolbar__spacer" />
                        {meta.fixed && <span className="ent-hint">ровно {meta.fixed}</span>}
                    </div>

                    {str(group.inherits) && (
                        <Segmented
                            active={inh.mode ?? 'append'}
                            onChange={(k) => commit((d) => setInherit(d, viewId, ['groups', gi, 'components'], k as any))}
                            tabs={[{ key: 'append', label: 'Дополнять' }, { key: 'override', label: 'Переопределить' }, { key: 'except', label: 'Кроме' }]}
                        />
                    )}

                    {comps.map((c: any, i: number) => {
                        if (c && 'inherit' in c) {
                            return (
                                <div key={`inh-${i}`} className="vw-marker">
                                    <span className="vw-marker__glyph">↳</span>
                                    <span>Наследование · {str(c.inherit?.type)}</span>
                                    <div className="ent-toolbar__spacer" />
                                    <button className="ent-iconbtn" onClick={() => commit((d) => listMove(d, viewId, ['groups', gi, 'components'], i, Math.max(0, i - 1)))}>↑</button>
                                    <button className="ent-iconbtn" onClick={() => commit((d) => listMove(d, viewId, ['groups', gi, 'components'], i, Math.min(comps.length - 1, i + 1)))}>↓</button>
                                </div>
                            );
                        }
                        const kind: 'widget' | 'block' | 'tab' = c?.widget !== undefined ? 'widget' : c?.tab !== undefined ? 'tab' : 'block';
                        const ref = typeof c[kind] === 'string' ? c[kind] : str(c[kind]?.id);
                        return (
                            <div key={i} className={cx('vw-item', 'vw-item--wide', 'vw-item--stacked', drag.rowClass(i))} {...drag.row(i)}>
                                <span className="vw-item__ord">{i + 1}</span>
                                <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                                <div className="vw-item__stack">
                                    <Segmented
                                        active={kind}
                                        onChange={(k) => commit((d) => setComponent(d, viewId, group.id, i, k as any, ''))}
                                        tabs={allowed.map((a) => ({ key: a, label: a === 'widget' ? '▦' : a === 'tab' ? '⊟' : '▭', title: a }))}
                                    />
                                    <div className="vw-item__pick">
                                        <RefPicker
                                            value={ref} glyph={kind === 'widget' ? '▦' : '▭'}
                                            options={kind === 'widget' ? widgetOptions : blockOptions.filter((o) => o.value !== group.id)}
                                            placeholder={kind === 'widget' ? 'Виджет' : 'Группа'}
                                            onChange={(v) => commit((d) => setComponent(d, viewId, group.id, i, kind, v))}
                                        />
                                    </div>
                                </div>
                                <button className="ent-iconbtn ent-iconbtn--danger"
                                    onClick={() => commit((d) => {
                                        const next = comps.filter((_: any, j: number) => j !== i);
                                        updateSub(d, viewId, 'groups', group.id, ['components'], next.length ? next : undefined);
                                    })}>×</button>
                            </div>
                        );
                    })}

                    {(!meta.fixed || comps.length < meta.fixed) && (
                        <div className="vw-addbtns">
                            {allowed.map((a) => (
                                <button key={a} className="ent-btn ent-btn--sm"
                                    onClick={() => commit((d) => addComponent(d, viewId, group.id, a))}>
                                    + {a === 'widget' ? 'Виджет' : a === 'tab' ? 'Вкладка' : 'Блок'}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <footer className="ent-inspector__foot">
                <span className="ent-inspector__foot-hint"><Kbd>Esc</Kbd> снять выбор · порядок компонентов = порядок в интерфейсе</span>
            </footer>
        </div>
    );
};
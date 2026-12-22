import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { cx, EmptyState, InlineText, Segmented, Switch, useRowDrag } from '../entities/ui';
import { RefPicker, Row, SectionCard, Stepper, ToggleRow } from './view-ui';
import { entityAttributes, fqidOf, resolveLinkage, shortRef } from './view-model';
import {
    ensureContextMenu, listAdd, listMove, listRemove, listSet,
    setFilterMode, setPaging, setRowAction, setSortingDefault, updateViewPath,
} from './view-handlers';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

interface Props { viewId: string; raw: Record<string, unknown> }

export const ViewTableTab: FC<Props> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const isTree = str(raw.type) === 'tree';
    const table = (raw.table as any) ?? {};
    const entity = str((raw.source as any)?.entity);
    const set = (p: readonly (string | number)[], v: unknown) => updateViewPathCommit(commit, viewId, p, v);

    const attrs = useMemo(
        () => (entity ? entityAttributes(schema, modelIndex, fqidOf(schema, entity)) : []),
        [schema, modelIndex, entity],
    );
    const attrOptions = useMemo(() => [
        ...attrs.map((a) => ({ value: a.id, label: a.name || a.id, hint: a.id, group: 'Атрибуты', badge: a.dataType })),
        ...['label', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'entityName', 'organizationId']
            .map((s) => ({ value: s, label: s, hint: 'системный', group: 'Системные', badge: 'system' })),
    ], [attrs]);

    const columns = arr(table.columns).filter((c: any) => c?.id);
    const sortingBy = table.sortingBy ?? {};
    const sortCols = arr(sortingBy.columns);
    const def = sortingBy.default ?? sortingBy.defaults;
    const paging = table.paging ?? {};
    const refresh = table.refresh ?? {};
    const actions = arr(table.actions);
    const rowClick = actions.find((a: any) => a?.type === 'row_click');
    const rowDbl = actions.find((a: any) => a?.type === 'row_double_click');
    const ctxMenu = actions.find((a: any) => a?.type === 'row_context_menu');

    const actionOptions = useMemo(
        () => schema.actions.map((a) => ({ value: a.id, label: a.name || a.id, hint: a.id, group: 'Действия', badge: a.type })),
        [schema.actions],
    );
    const sortRuleOptions = useMemo(() => {
        if (isTree) {
            const tree = schema.trees.find((t) => t.id === str(raw.tree));
            return arr(tree?.sorting).map((s: any) => ({ value: s.id, label: s.name || s.id, hint: s.id, group: 'Правила дерева', badge: 'tree' }));
        }
        const own = schema.entities.find((e) => e.id === entity);
        return arr(own?.sorting).map((s: any) => ({ value: s.id, label: s.name || s.id, hint: s.id, group: 'Правила сущности', badge: 'entity' }));
    }, [isTree, schema, raw.tree, entity]);

    const sortDrag = useRowDrag((f, t) => commit((d) => listMove(d, viewId, ['table', 'sortingBy', 'columns'], f, t)), sortCols.length > 1);
    const menuDrag = useRowDrag(
        (f, t) => commit((d) => {
            const i = actions.findIndex((a: any) => a?.type === 'row_context_menu');
            if (i >= 0) listMove(d, viewId, ['table', 'actions', i, 'menu'], f, t);
        }),
        arr(ctxMenu?.menu).length > 1,
    );

    return (
        <div className="vw-table">
            {/* ---------- Поведение ---------- */}
            <SectionCard title="Поведение таблицы" tone="--ent-blue">
                <ToggleRow label="Множественный выбор строк" checked={table.selection === true}
                    onChange={(v) => set(['table', 'selection'], v ? true : undefined)}
                    hint="Нужен для массовых действий на панели" />
                <Row label="Сообщение при пустой таблице">
                    <InlineText value={str(table.empty?.message)} placeholder="Нет данных"
                        onCommit={(v) => set(['table', 'empty'], v ? { message: v } : undefined)} />
                </Row>
                <Row label="Одиночный клик">
                    <RefPicker value={str(rowClick?.action)} options={actionOptions} glyph="▶" placeholder="Без действия"
                        onChange={(v) => commit((d) => setRowAction(d, viewId, 'row_click', v || undefined))} />
                </Row>
                <Row label="Двойной клик">
                    <RefPicker value={str(rowDbl?.action)} options={actionOptions} glyph="▶" placeholder="Без действия"
                        onChange={(v) => commit((d) => setRowAction(d, viewId, 'row_double_click', v || undefined))} />
                </Row>
                <ToggleRow label="Контекстное меню по правому клику" checked={!!ctxMenu}
                    onChange={(v) => commit((d) => ensureContextMenu(d, viewId, v))}
                    hint="Не более 7 действий; массовые действия недоступны" />
                {ctxMenu && (
                    <div className="vw-sub">
                        {arr(ctxMenu.menu).map((m: any, i: number) => (
                            <div key={i} className={cx('vw-item', 'vw-item--wide', menuDrag.rowClass(i))} {...menuDrag.row(i)}>
                                <span className="vw-item__ord">{i + 1}</span>
                                <span className="ent-drag" {...(menuDrag.handle(i) as any)}>⋮⋮</span>
                                <div className="vw-item__pick">
                                    <RefPicker
                                        value={str(m?.action)} options={actionOptions.filter((o) => o.badge !== 'bulk' && o.badge !== 'tree_bulk')}
                                        glyph="▶" placeholder="Действие"
                                        onChange={(v) => commit((d) => {
                                            const ai = actions.findIndex((a: any) => a?.type === 'row_context_menu');
                                            listSet(d, viewId, ['table', 'actions', ai, 'menu'], i, 'action', v);
                                        })}
                                    />
                                </div>
                                <input
                                    key={`lbl:${str(m?.label)}`}
                                    className="ent-inline vw-item__labelinput" defaultValue={str(m?.label)} placeholder="Название пункта"
                                    onKeyDown={(e) => e.stopPropagation()}
                                    onBlur={(e) => commit((d) => {
                                        const ai = actions.findIndex((a: any) => a?.type === 'row_context_menu');
                                        listSet(d, viewId, ['table', 'actions', ai, 'menu'], i, 'label', e.target.value || undefined);
                                    })}
                                />
                                <button className="ent-iconbtn ent-iconbtn--danger"
                                    onClick={() => commit((d) => {
                                        const ai = actions.findIndex((a: any) => a?.type === 'row_context_menu');
                                        listRemove(d, viewId, ['table', 'actions', ai, 'menu'], i);
                                    })}>×</button>
                            </div>
                        ))}
                        {arr(ctxMenu.menu).length < 7 && (
                            <button className="ent-btn ent-btn--sm"
                                onClick={() => commit((d) => {
                                    const ai = actions.findIndex((a: any) => a?.type === 'row_context_menu');
                                    listAdd(d, viewId, ['table', 'actions', ai, 'menu'], { action: '' });
                                })}>+ Пункт меню</button>
                        )}
                    </div>
                )}
            </SectionCard>

            {/* ---------- Сортировка ---------- */}
            <SectionCard
                title="Сортировка" tone="--ent-teal"
                hint="Привязка столбцов к правилам сортировки сущности или дерева"
                extra={<button className="ent-btn ent-btn--sm" onClick={() => commit((d) => { listAdd(d, viewId, ['table', 'sortingBy', 'columns'], { column: '', sorting: '' }); })}>+ Правило</button>}
            >
                {sortCols.length === 0 && <div className="ent-hint">Правил нет — объекты сортируются по времени создания.</div>}
                {sortCols.map((c: any, i: number) => (
                    <div key={i} className={cx('vw-item', 'vw-item--wide', sortDrag.rowClass(i))} {...sortDrag.row(i)}>
                        <span className="ent-drag" {...(sortDrag.handle(i) as any)}>⋮⋮</span>
                        <div className="vw-item__pick">
                            <RefPicker
                                value={str(c?.column)} glyph="▦" placeholder="Столбец"
                                options={columns.map((x: any) => ({ value: x.id, label: str(x.label) || x.id, hint: x.id, group: 'Столбцы' }))}
                                onChange={(v) => commit((d) => listSet(d, viewId, ['table', 'sortingBy', 'columns'], i, 'column', v))}
                            />
                        </div>
                        <span className="vw-item__arrow">→</span>
                        <div className="vw-item__pick">
                            <RefPicker
                                value={str(c?.sorting)} glyph="⇅" placeholder="Правило сортировки" options={sortRuleOptions}
                                onChange={(v) => commit((d) => listSet(d, viewId, ['table', 'sortingBy', 'columns'], i, 'sorting', v))}
                            />
                        </div>
                        <button className="ent-iconbtn ent-iconbtn--danger"
                            onClick={() => commit((d) => listRemove(d, viewId, ['table', 'sortingBy', 'columns'], i))}>×</button>
                    </div>
                ))}
                <div className="vw-sortdefault">
                    <span className="vw-sortdefault__label">По умолчанию</span>
                    <div className="vw-inline">
                        <RefPicker
                            value={str(def?.column)} glyph="▦" placeholder="Не задано"
                            options={sortCols.filter((c: any) => c?.column).map((c: any) => ({ value: c.column, label: c.column, hint: c.sorting, group: 'Привязанные столбцы' }))}
                            onChange={(v) => commit((d) => setSortingDefault(d, viewId, v || undefined, def?.direction))}
                        />
                        <button
                            className="ent-dirbtn" disabled={!def?.column}
                            onClick={() => commit((d) => setSortingDefault(d, viewId, def?.column, def?.direction === 'desc' ? 'asc' : 'desc'))}
                        >{def?.direction === 'desc' ? '↓ убыв.' : '↑ возр.'}</button>
                    </div>
                </div>
            </SectionCard>

            {/* ---------- Фильтрация ---------- */}
            {!isTree && <FilterSection viewId={viewId} raw={raw} attrOptions={attrOptions} entity={entity} />}
            {isTree && <TreeFilterSection viewId={viewId} raw={raw} />}

            {/* ---------- Пагинация ---------- */}
            <SectionCard title="Пагинация" tone="--ent-amber">
                <div className="vw-sizes">
                    {arr(paging.sizes).map((s: number) => (
                        <span key={s} className={cx('ent-chip', 'ent-chip--click', s === paging.defaultSize && 'ent-chip--accent')}>
                            <button
                                type="button" className="vw-sizes__pick"
                                title="Сделать размером по умолчанию"
                                onClick={() => commit((d) => setPaging(d, viewId, arr(paging.sizes), s))}
                            >{s}{s === paging.defaultSize ? ' ★' : ''}</button>
                            <button
                                type="button" className="ent-chip__x"
                                onClick={() => commit((d) => setPaging(d, viewId, arr(paging.sizes).filter((x) => x !== s), paging.defaultSize))}
                            >×</button>
                        </span>
                    ))}
                    <button
                        className="ent-btn ent-btn--sm"
                        onClick={() => {
                            const next = [10, 20, 50, 100, 200, 500].find((n) => !arr(paging.sizes).includes(n));
                            if (next) commit((d) => setPaging(d, viewId, [...arr(paging.sizes), next], paging.defaultSize ?? next));
                        }}
                    >+ Размер</button>
                </div>
                {!arr(paging.sizes).length && <div className="ent-hint">Без пагинации выводятся все строки таблицы.</div>}
            </SectionCard>

            {/* ---------- Обновление ---------- */}
            <SectionCard title="Обновление данных" tone="--ent-green">
                <Row label="Режим">
                    <Segmented
                        active={str(refresh.mode) || 'manual'}
                        onChange={(k) => set(['table', 'refresh', 'mode'], k)}
                        tabs={[{ key: 'manual', label: 'Вручную' }, { key: 'auto', label: 'Авто' }, { key: 'all', label: 'Оба' }]}
                    />
                </Row>
                {['auto', 'all'].includes(str(refresh.mode)) && (
                    <>
                        <ToggleRow label="Автообновление включено по умолчанию" checked={refresh.defaults?.enabled === true}
                            onChange={(v) => set(['table', 'refresh', 'defaults', 'enabled'], v)} />
                        <Row label="Интервал">
                            <div className="vw-inline">
                                <Stepper
                                    value={typeof refresh.defaults?.interval === 'number' ? refresh.defaults.interval : 60}
                                    min={1} max={3600} step={5}
                                    onChange={(v) => set(['table', 'refresh', 'defaults', 'interval'], v)}
                                />
                                <Segmented
                                    active={str(refresh.defaults?.unit) || 'second'}
                                    onChange={(k) => set(['table', 'refresh', 'defaults', 'unit'], k)}
                                    tabs={[{ key: 'second', label: 'сек' }, { key: 'minute', label: 'мин' }, { key: 'hour', label: 'ч' }]}
                                />
                            </div>
                        </Row>
                    </>
                )}
            </SectionCard>
        </div>
    );
};

const updateViewPathCommit = (
    commit: (fn: (d: any) => void) => void, viewId: string,
    path: readonly (string | number)[], value: unknown,
) => commit((d) => updateViewPath(d, viewId, path, value));

// ============ Фильтр списка ============
const FilterSection: FC<{
    viewId: string; raw: Record<string, unknown>; entity: string;
    attrOptions: Array<{ value: string; label: string; hint: string; group: string; badge: string }>;
}> = ({ viewId, raw, entity, attrOptions }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const filter = ((raw.table as any)?.filter ?? {}) as any;
    const attrMode = str(filter.attributes?.type) || 'all';
    const linkMode = str(filter.linkages?.type) || 'all';

    const joinOptions = useMemo(() => {
        const out: Array<{ value: string; label: string; hint: string; group: string; badge: string }> = [];
        arr((raw.source as any)?.joins).forEach((j: any) => {
            if (j?.id) out.push({ value: j.id, label: j.id, hint: str(j.linkage), group: 'Присоединённые', badge: 'join' });
        });
        for (const t of schema.transitiveLinkages) {
            if (entity && fqidOf(schema, t.entity) !== fqidOf(schema, entity)) continue;
            const walk = (js: any[], d: number) => js.forEach((j) => {
                if (j?.id) out.push({ value: j.id, label: j.id, hint: str(j.linkage), group: `Транзитивные · ${d}`, badge: `↳${d}` });
                walk(arr(j?.joins), d + 1);
            });
            walk(arr(t.joins), 1);
        }
        return out;
    }, [raw, schema, entity]);

    const linkageOptions = useMemo(
        () => schema.linkages.map((l) => ({
            value: l.id, label: l.name || l.id, hint: l.id, group: 'Связи домена',
            badge: `${l.type.replace('_', '–')}${l.undirected ? ' ⇄' : ''}`,
        })),
        [schema.linkages],
    );

    return (
        <SectionCard title="Фильтрация" tone="--ent-cyan" hint="Данные, доступные пользователю в фильтре списка">
            <Row label="Атрибуты">
                <Segmented
                    active={attrMode}
                    onChange={(k) => commit((d) => setFilterMode(d, viewId, 'attributes', k as 'all' | 'specific'))}
                    tabs={[{ key: 'all', label: 'Все' }, { key: 'specific', label: 'Выбранные', count: arr(filter.attributes?.use).length || null }]}
                />
            </Row>
            {attrMode === 'specific' && (
                <div className="vw-sub">
                    {arr(filter.attributes?.use).map((u: any, i: number) => (
                        <div key={i} className="vw-item">
                            <div className="vw-item__pick">
                                <RefPicker value={str(u?.attribute)} options={attrOptions} glyph="▦" placeholder="Атрибут"
                                    onChange={(v) => commit((d) => listSet(d, viewId, ['table', 'filter', 'attributes', 'use'], i, 'attribute', v))} />
                            </div>
                            <button className="ent-iconbtn ent-iconbtn--danger"
                                onClick={() => commit((d) => listRemove(d, viewId, ['table', 'filter', 'attributes', 'use'], i))}>×</button>
                        </div>
                    ))}
                    <button className="ent-btn ent-btn--sm"
                        onClick={() => commit((d) => { listAdd(d, viewId, ['table', 'filter', 'attributes', 'use'], { attribute: '' }); })}>+ Атрибут</button>
                </div>
            )}

            <Row label="Связи">
                <Segmented
                    active={linkMode}
                    onChange={(k) => commit((d) => setFilterMode(d, viewId, 'linkages', k as 'all' | 'specific'))}
                    tabs={[{ key: 'all', label: 'Все' }, { key: 'specific', label: 'Выбранные', count: arr(filter.linkages?.use).length || null }]}
                />
            </Row>
            {linkMode === 'specific' && (
                <div className="vw-sub">
                    {arr(filter.linkages?.use).map((u: any, i: number) => (
                        <div key={i} className="vw-filterlink">
                            <div className="vw-item vw-item--wide">
                                <Segmented
                                    active={u && typeof u === 'object' && 'join' in u ? 'join' : 'linkage'}
                                    onChange={(k) => commit((d) => {
                                        listSet(d, viewId, ['table', 'filter', 'linkages', 'use'], i, 'join', k === 'join' ? '' : undefined);
                                        listSet(d, viewId, ['table', 'filter', 'linkages', 'use'], i, 'linkage', k === 'linkage' ? '' : undefined);
                                    })}
                                    tabs={[{ key: 'linkage', label: 'Связь' }, { key: 'join', label: 'Транзитивная' }]}
                                />
                                <div className="vw-item__pick">
                                    <RefPicker
                                        value={str(u?.join ?? u?.linkage)} glyph="⇄"
                                        options={u?.join !== undefined ? joinOptions : linkageOptions}
                                        placeholder={u?.join !== undefined ? 'Звено цепочки' : 'Связь'}
                                        onChange={(v) => commit((d) => listSet(d, viewId, ['table', 'filter', 'linkages', 'use'], i, u?.join !== undefined ? 'join' : 'linkage', v))}
                                    />
                                </div>
                                <button className="ent-iconbtn ent-iconbtn--danger"
                                    onClick={() => commit((d) => listRemove(d, viewId, ['table', 'filter', 'linkages', 'use'], i))}>×</button>
                            </div>
                            <div className="vw-filterlink__attrs">
                                <span className="ent-label">Атрибуты связи</span>
                                <InlineText
                                    value={arr(u?.attributes ?? u?.link_attributes).map((x: any) => x.attribute).join(', ')}
                                    placeholder="weight, createdAt"
                                    onCommit={(v) => commit((d) => {
                                        listSet(d, viewId, ['table', 'filter', 'linkages', 'use'], i, 'attributes',
                                            v ? v.split(',').map((s) => ({ attribute: s.trim() })).filter((x) => x.attribute) : undefined);
                                        listSet(d, viewId, ['table', 'filter', 'linkages', 'use'], i, 'link_attributes', undefined);
                                    })}
                                />
                                <span className="ent-label">Атрибуты связанной сущности</span>
                                <InlineText
                                    value={arr(u?.linkedEntity).map((x: any) => x.attribute).join(', ')}
                                    placeholder="name, address"
                                    onCommit={(v) => commit((d) => listSet(d, viewId, ['table', 'filter', 'linkages', 'use'], i, 'linkedEntity',
                                        v ? v.split(',').map((s) => ({ attribute: s.trim() })).filter((x) => x.attribute) : undefined))}
                                />
                            </div>
                        </div>
                    ))}
                    <button className="ent-btn ent-btn--sm"
                        onClick={() => commit((d) => { listAdd(d, viewId, ['table', 'filter', 'linkages', 'use'], { linkage: '' }); })}>+ Связь</button>
                </div>
            )}
        </SectionCard>
    );
};

// ============ Фильтр дерева ============
const TreeFilterSection: FC<{ viewId: string; raw: Record<string, unknown> }> = ({ viewId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const filters = arr((raw.table as any)?.filter);
    const tree = schema.trees.find((t) => t.id === str(raw.tree));
    const entities = useMemo(() => {
        const out: string[] = [];
        const walk = (n: any) => { if (!n) return; if (n.entity) out.push(String(n.entity)); arr(n.children).forEach(walk); };
        walk(tree?.hierarchy);
        return [...new Set(out)];
    }, [tree]);
    const attrOptsFor = (ref: string) => {
        const e = schema.entities.find((x) => fqidOf(schema, x.id) === fqidOf(schema, ref));
        return arr(e?.attributes).map((a: any) => ({ value: str(a.id), label: str(a.name) || str(a.id), hint: str(a.id), group: 'Атрибуты', badge: str(a.dataType) }));
    };
    const linkageOptions = useMemo(() => schema.linkages.map((l) => ({ value: l.id, label: l.name || l.id, hint: l.id, group: 'Связи домена', badge: l.type })), [schema.linkages]);

    return (
        <SectionCard
            title="Фильтрация по сущностям дерева" tone="--ent-cyan"
            hint="Для каждой сущности дерева задаются доступные атрибуты и связи"
            extra={<button className="ent-btn ent-btn--sm" onClick={() => commit((d) => { listAdd(d, viewId, ['table', 'filter'], { entity: entities[0] ?? '', attributes: { type: 'all' }, linkages: { type: 'all' } }); })}>+ Сущность</button>}
        >
            {filters.length === 0 && <EmptyState icon="⚲" title="Фильтры не заданы" hint="По умолчанию доступны все атрибуты и связи всех сущностей дерева." />}
            {filters.map((f: any, i: number) => (
                <div key={i} className="vw-filterlink">
                    <div className="vw-item vw-item--wide">
                        <div className="vw-item__pick">
                            <RefPicker
                                value={str(f?.entity)} glyph="◈" placeholder="Сущность дерева"
                                options={entities.map((e) => ({ value: e, label: shortRef(e), hint: e, group: 'Сущности дерева' }))}
                                onChange={(v) => commit((d) => listSet(d, viewId, ['table', 'filter'], i, 'entity', v))}
                            />
                        </div>
                        <button className="ent-iconbtn ent-iconbtn--danger"
                            onClick={() => commit((d) => listRemove(d, viewId, ['table', 'filter'], i))}>×</button>
                    </div>
                    <div className="vw-filterlink__attrs">
                        <Row label="Атрибуты">
                            <Segmented
                                active={str(f?.attributes?.type) || 'all'}
                                onChange={(k) => commit((d) => updateViewPath(d, viewId, ['table', 'filter', i, 'attributes'],
                                    k === 'all' ? { type: 'all' } : { type: 'specific', use: arr(f?.attributes?.use) }))}
                                tabs={[{ key: 'all', label: 'Все' }, { key: 'specific', label: 'Выбранные', count: arr(f?.attributes?.use).length || null }]}
                            />
                        </Row>
                        {str(f?.attributes?.type) === 'specific' && (
                            <div className="vw-sub">
                                {arr(f?.attributes?.use).map((u: any, k: number) => (
                                    <div key={k} className="vw-item">
                                        <div className="vw-item__pick">
                                            <RefPicker value={str(u?.attribute)} options={attrOptsFor(str(f?.entity))} glyph="▦" placeholder="Атрибут"
                                                onChange={(v) => commit((d) => listSet(d, viewId, ['table', 'filter', i, 'attributes', 'use'], k, 'attribute', v))} />
                                        </div>
                                        <button className="ent-iconbtn ent-iconbtn--danger"
                                            onClick={() => commit((d) => listRemove(d, viewId, ['table', 'filter', i, 'attributes', 'use'], k))}>×</button>
                                    </div>
                                ))}
                                <button className="ent-btn ent-btn--sm"
                                    onClick={() => commit((d) => { listAdd(d, viewId, ['table', 'filter', i, 'attributes', 'use'], { attribute: '' }); })}>+ Атрибут</button>
                            </div>
                        )}
                        <Row label="Связи">
                            <Segmented
                                active={str(f?.linkages?.type) || 'all'}
                                onChange={(k) => commit((d) => updateViewPath(d, viewId, ['table', 'filter', i, 'linkages'],
                                    k === 'all' ? { type: 'all' } : { type: 'specific', use: arr(f?.linkages?.use) }))}
                                tabs={[{ key: 'all', label: 'Все' }, { key: 'specific', label: 'Выбранные', count: arr(f?.linkages?.use).length || null }]}
                            />
                        </Row>
                        {str(f?.linkages?.type) === 'specific' && (
                            <div className="vw-sub">
                                {arr(f?.linkages?.use).map((u: any, k: number) => (
                                    <div key={k} className="vw-item">
                                        <div className="vw-item__pick">
                                            <RefPicker value={str(u?.linkage)} options={linkageOptions} glyph="⇄" placeholder="Связь"
                                                onChange={(v) => commit((d) => listSet(d, viewId, ['table', 'filter', i, 'linkages', 'use'], k, 'linkage', v))} />
                                        </div>
                                        <button className="ent-iconbtn ent-iconbtn--danger"
                                            onClick={() => commit((d) => listRemove(d, viewId, ['table', 'filter', i, 'linkages', 'use'], k))}>×</button>
                                    </div>
                                ))}
                                <button className="ent-btn ent-btn--sm"
                                    onClick={() => commit((d) => { listAdd(d, viewId, ['table', 'filter', i, 'linkages', 'use'], { linkage: '' }); })}>+ Связь</button>
                            </div>
                        )}
                    </div>
                </div>
            ))}
        </SectionCard>
    );
};

export { Switch, resolveLinkage };
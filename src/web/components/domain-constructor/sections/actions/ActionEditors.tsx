import { useMemo, useRef, useState, type FC, type ReactNode } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { AnchoredLayer } from '../../ui/anchored-layer';
import { toast } from '../../ui/toast';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { cx, Field, InlineText, Segmented, Switch, useRowDrag } from '../entities/ui';
import {
    attributeOptions, entityOptions, HOOK_KEYS, widgetOptions,
    type RefOption,
} from './action-model';
import {
    addBulkSetting, addUseItem, addValue, moveBulkSetting, moveUseItem, moveValue,
    removeBulkSetting, removeParam, removeUseItem, removeValue, renameParam,
    setHookEnabled, setParam, setUseType, updateBulkSettingEntity, updateHookField,
    updateUseItem, updateValueField, type UseKind,
} from './actions-handlers';

// ============ Универсальный пикер ссылки ============
export const RefPicker: FC<{
    value: string;
    options: RefOption[];
    onChange: (v: string) => void;
    placeholder?: string;
    glyph?: string;
    emptyHint?: string;
    disabled?: boolean;
    invalid?: boolean;
}> = ({ value, options, onChange, placeholder = '— выберите —', glyph = '◈', emptyHint, disabled, invalid }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const anchorRef = useRef<HTMLButtonElement | null>(null);
    const sq = parseSearchQuery(query);

    const filtered = useMemo(() => options.filter((o) => matchesQuery(sq, {
        id: o.value, names: [o.label, o.hint, o.badge, o.group],
    })), [options, sq]);

    const groups = useMemo(() => {
        const map = new Map<string, RefOption[]>();
        for (const o of filtered) {
            const g = o.group ?? 'Прочее';
            const a = map.get(g);
            if (a) a.push(o); else map.set(g, [o]);
        }
        return [...map.entries()];
    }, [filtered]);

    const current = options.find((o) => o.value === value);
    const missing = !!value && !current;

    return (
        <div className="dtp">
            <button
                ref={anchorRef}
                type="button"
                disabled={disabled}
                className={cx('dtp__trigger', open && 'dtp__trigger--open', (missing || invalid) && 'dtp__trigger--invalid')}
                onClick={() => setOpen((v) => !v)}
                title={current ? `${current.label}\n${current.value}` : value || placeholder}
            >
                <span className="dtp__glyph">{missing ? '⚠' : glyph}</span>
                <span className="dtp__value">{current ? current.label : (value || placeholder)}</span>
                {current?.badge && <span className="dtp__kind">{current.badge}</span>}
                <span className="dtp__arrow">{open ? '▴' : '▾'}</span>
            </button>

            <AnchoredLayer
                open={open}
                anchorRef={anchorRef}
                onClose={() => setOpen(false)}
                minWidth={340}
                maxWidth={480}
                preferredHeight={400}
                role="dialog"
                ariaLabel={placeholder}
            >
                <div className="dcs-head">
                    <span className="dcs-head__title">{placeholder}</span>
                    <span className="dcs-head__count">{filtered.length}</span>
                    {value && (
                        <button
                            type="button"
                            className="trn-hopfilter"
                            onClick={() => { onChange(''); setOpen(false); }}
                        >очистить</button>
                    )}
                    <button type="button" className="dcs-head__close" onClick={() => setOpen(false)}>×</button>
                </div>
                <div className="dcs-search">
                    <svg className="dcs-search__svg" viewBox="0 0 20 20" aria-hidden="true">
                        <circle cx="8.6" cy="8.6" r="5.6" /><path d="M12.9 12.9 L17.4 17.4" />
                    </svg>
                    <input
                        data-layer-autofocus
                        className="dcs-search__input"
                        placeholder="Поиск… (# — только по ID)"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setOpen(false); }}
                    />
                </div>
                <div className="dcs-list" role="listbox">
                    {filtered.length === 0 && (
                        <div className="dcs-empty">{emptyHint ?? 'Ничего не найдено'}</div>
                    )}
                    {groups.map(([group, list]) => (
                        <div key={group} className="act-pickgroup">
                            <div className="act-pickgroup__title">{group} · {list.length}</div>
                            {list.map((o) => {
                                const selected = o.value === value;
                                return (
                                    <div
                                        key={`${group}:${o.value}`}
                                        role="option"
                                        aria-selected={selected}
                                        className={cx('dcs-opt', selected && 'dcs-opt--selected')}
                                        title={`${o.label}\n${o.value}`}
                                        onPointerDown={(e) => {
                                            e.preventDefault(); e.stopPropagation();
                                            onChange(o.value); setOpen(false);
                                        }}
                                    >
                                        <span className="dcs-opt__check">{selected ? '✓' : ''}</span>
                                        <span className="dcs-opt__body">
                                            <span className="dcs-opt__name"><Highlight text={o.label} query={sq.text} /></span>
                                            <span className="dcs-opt__id"><Highlight text={o.hint || o.value} query={sq.text} /></span>
                                        </span>
                                        {o.badge && <span className="dcs-opt__flag">{o.badge}</span>}
                                        {o.warn && <span className="dcs-opt__flag dcs-opt__flag--warn">⚠ {o.warn}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </AnchoredLayer>
        </div>
    );
};

export const Row: FC<{ label: string; children: ReactNode; hint?: string }> = ({ label, children, hint }) => (
    <div className="act-row">
        <span className="act-row__label" title={hint}>{label}</span>
        <div className="act-row__control">{children}</div>
    </div>
);

// ============ set_attribute_value ============
export const ValuesEditor: FC<{ actionId: string; entity: string; values: any[] }> = ({
    actionId, entity, values,
}) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const options = useMemo(
        () => attributeOptions(schema, modelIndex, entity, (a) => !a.system && a.dataType === 'Bool'),
        [schema, modelIndex, entity],
    );
    const used = new Set(values.map((v) => v?.attribute).filter(Boolean));
    const addable = options.filter((o) => !used.has(o.value));
    const drag = useRowDrag((f, t) => commit((d) => moveValue(d, actionId, f, t)), true);

    if (!entity) return <div className="ent-banner ent-banner--error">Сначала выберите сущность действия.</div>;

    return (
        <div className="act-use">
            {values.length === 0 && (
                <div className="ent-hint">Значений нет. Добавьте логический атрибут — он будет переключён при вызове действия.</div>
            )}
            {values.map((v, i) => (
                <div key={i} className={cx('act-userow', drag.rowClass(i))} {...drag.row(i)}>
                    <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                    <span className="ent-byrow__num">{i + 1}</span>
                    <div className="act-userow__pick">
                        <RefPicker
                            value={String(v?.attribute ?? '')}
                            options={options}
                            glyph="◐"
                            placeholder="Атрибут типа Булево"
                            emptyHint="У сущности нет атрибутов типа Булево"
                            onChange={(nv) => commit((d) => updateValueField(d, actionId, i, 'attribute', nv))}
                        />
                    </div>
                    <Switch
                        small
                        checked={v?.value !== false}
                        onChange={(nv) => commit((d) => updateValueField(d, actionId, i, 'value', nv))}
                        label={v?.value !== false ? 'true' : 'false'}
                    />
                    <button
                        className="ent-iconbtn ent-iconbtn--danger"
                        title="Убрать значение"
                        onClick={() => commit((d) => removeValue(d, actionId, i))}
                    >×</button>
                </div>
            ))}
            {addable.length > 0 && (
                <button
                    className="ent-btn ent-btn--sm"
                    onClick={() => commit((d) => addValue(d, actionId, addable[0].value))}
                >+ Значение ({addable.length} доступно)</button>
            )}
            {options.length === 0 && (
                <div className="ent-banner">У сущности и её родителей нет атрибутов типа Булево — действие неприменимо.</div>
            )}
        </div>
    );
};

// ============ use-списки для bulk / tree_bulk ============
export const UseEditor: FC<{
    actionId: string;
    path: readonly (string | number)[];
    kind: UseKind;
    raw: any;
    options: RefOption[];
    title: string;
    glyph: string;
    emptyHint: string;
}> = ({ actionId, path, kind, raw, options, title, glyph, emptyHint }) => {
    const commit = useEditorStore((s) => s.commit);
    const type = raw?.type === 'specific' ? 'specific' : raw?.type === 'all' ? 'all' : 'none';
    const use = Array.isArray(raw?.use) ? raw.use : [];
    const field = kind === 'attributes' ? 'attribute' : 'widget';
    const used = new Set(use.map((u: any) => u?.[field]).filter(Boolean));
    const addable = options.filter((o) => !used.has(o.value));
    const drag = useRowDrag(
        (f, t) => commit((d) => moveUseItem(d, actionId, path, kind, f, t)),
        type === 'specific',
    );

    return (
        <div className="act-useblock">
            <div className="act-useblock__head">
                <span className="ent-label">{title}</span>
                <div className="ent-toolbar__spacer" />
                <Segmented
                    active={type}
                    onChange={(k) => commit((d) => setUseType(d, actionId, path, kind, k === 'none' ? null : k as 'all' | 'specific'))}
                    tabs={[
                        { key: 'none', label: 'Наследовать', title: 'Поле не задано — берётся из родительского представления' },
                        { key: 'all', label: 'Все', title: 'Все доступные элементы' },
                        { key: 'specific', label: 'Выбранные', title: 'Только перечисленные элементы', count: use.length || null },
                    ]}
                />
            </div>

            {type === 'specific' && (
                <div className="act-use">
                    {use.length === 0 && <div className="ent-hint">Список пуст — добавьте хотя бы один элемент.</div>}
                    {use.map((u: any, i: number) => (
                        <div key={i} className={cx('act-userow', drag.rowClass(i))} {...drag.row(i)}>
                            <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                            <span className="ent-byrow__num">{i + 1}</span>
                            <div className="act-userow__pick">
                                <RefPicker
                                    value={String(u?.[field] ?? '')}
                                    options={options}
                                    glyph={glyph}
                                    placeholder={title}
                                    emptyHint={emptyHint}
                                    onChange={(nv) => commit((d) => updateUseItem(d, actionId, path, kind, i, nv))}
                                />
                            </div>
                            <button
                                className="ent-iconbtn ent-iconbtn--danger"
                                title="Убрать"
                                onClick={() => commit((d) => removeUseItem(d, actionId, path, kind, i))}
                            >×</button>
                        </div>
                    ))}
                    {addable.length > 0 && (
                        <button
                            className="ent-btn ent-btn--sm"
                            onClick={() => commit((d) => addUseItem(d, actionId, path, kind, addable[0].value))}
                        >+ Добавить ({addable.length})</button>
                    )}
                    {options.length === 0 && <div className="ent-banner">{emptyHint}</div>}
                </div>
            )}
        </div>
    );
};

// ============ tree_bulk.bulkSettings ============
export const BulkSettingsEditor: FC<{
    actionId: string; entity: string; operation: string; settings: any[];
}> = ({ actionId, entity, operation, settings }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const entities = useMemo(() => entityOptions(schema, modelIndex), [schema, modelIndex]);
    const drag = useRowDrag((f, t) => commit((d) => moveBulkSetting(d, actionId, f, t)), true);

    return (
        <div className="act-settings">
            {settings.length === 0 && (
                <div className="ent-hint">
                    Добавьте сущности дерева, объекты которых можно редактировать или удалять.
                    Для каждой сущности настраиваются доступные атрибуты и виджеты связей.
                </div>
            )}
            {settings.map((s, i) => {
                const ref = String(s?.entity ?? '');
                const attrs = useMemo(
                    () => attributeOptions(schema, modelIndex, ref, (a) => !a.system && a.dataType !== 'RQL'),
                    [schema, modelIndex, ref],
                );
                const widgets = useMemo(
                    () => widgetOptions(schema, modelIndex, ref, ['linkage']),
                    [schema, modelIndex, ref],
                );
                return (
                    <div key={i} className={cx('act-setting', drag.rowClass(i))} {...drag.row(i)}>
                        <div className="act-setting__head">
                            <span className="ent-drag" {...(drag.handle(i) as any)}>⋮⋮</span>
                            <span className="ent-byrow__num">{i + 1}</span>
                            <div className="act-setting__pick">
                                <RefPicker
                                    value={ref}
                                    options={entities}
                                    glyph="◈"
                                    placeholder="Сущность дерева"
                                    onChange={(nv) => commit((d) => updateBulkSettingEntity(d, actionId, i, nv))}
                                />
                            </div>
                            <button
                                className="ent-iconbtn ent-iconbtn--danger"
                                title="Убрать сущность"
                                onClick={() => commit((d) => removeBulkSetting(d, actionId, i))}
                            >×</button>
                        </div>
                        {operation === 'edit' && ref && (
                            <div className="act-setting__body">
                                <UseEditor
                                    actionId={actionId}
                                    path={['bulkSettings', i]}
                                    kind="attributes"
                                    raw={s?.attributes}
                                    options={attrs}
                                    title="Атрибуты"
                                    glyph="▦"
                                    emptyHint="Нет атрибутов, доступных для массового редактирования"
                                />
                                <UseEditor
                                    actionId={actionId}
                                    path={['bulkSettings', i]}
                                    kind="linkages"
                                    raw={s?.linkages}
                                    options={widgets}
                                    title="Виджеты связей"
                                    glyph="⇄"
                                    emptyHint="У сущности нет виджетов связей"
                                />
                            </div>
                        )}
                        {operation === 'edit' && !ref && (
                            <div className="ent-banner">Выберите сущность, чтобы настроить доступные поля.</div>
                        )}
                    </div>
                );
            })}
            <button className="ent-btn ent-btn--sm" onClick={() => commit((d) => addBulkSetting(d, actionId, entity))}>
                + Сущность дерева
            </button>
        </div>
    );
};

// ============ scenario.hooks ============
export const HooksEditor: FC<{ actionId: string; hooks: Record<string, any> }> = ({ actionId, hooks }) => {
    const commit = useEditorStore((s) => s.commit);
    return (
        <div className="act-hooks">
            {HOOK_KEYS.map((h) => {
                const hook = hooks?.[h.value];
                const on = !!hook;
                return (
                    <div key={h.value} className={cx('act-hook', on && 'act-hook--on')}>
                        <div className="act-hook__head">
                            <Switch
                                small
                                checked={on}
                                onChange={(v) => commit((d) => setHookEnabled(d, actionId, h.value, v))}
                                label={<b>{h.label}</b>}
                            />
                            <span className="ent-hint">{h.hint}</span>
                        </div>
                        {on && (
                            <div className="act-hook__body">
                                <Row label="Уведомление">
                                    <InlineText
                                        value={String(hook?.notify?.msg ?? '')}
                                        placeholder="Текст уведомления пользователю"
                                        onCommit={(v) => commit((d) => updateHookField(d, actionId, h.value, ['notify', 'msg'], v || undefined))}
                                    />
                                </Row>
                                <Row label="Ссылка на сценарий">
                                    <Switch
                                        small
                                        checked={!!hook?.notify?.includeLinkToScenario}
                                        onChange={(v) => commit((d) => updateHookField(
                                            d, actionId, h.value, ['notify', 'includeLinkToScenario'], v ? true : undefined,
                                        ))}
                                        label="Добавить в уведомление"
                                    />
                                </Row>
                                <Row label="Артефакты">
                                    <Switch
                                        small
                                        checked={!!hook?.artifacts?.autodownload}
                                        onChange={(v) => commit((d) => updateHookField(
                                            d, actionId, h.value, ['artifacts', 'autodownload'], v ? true : undefined,
                                        ))}
                                        label="Скачивать автоматически"
                                    />
                                </Row>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

// ============ params внешнего виджета ============
export const ParamsEditor: FC<{ actionId: string; params: Record<string, unknown> }> = ({ actionId, params }) => {
    const commit = useEditorStore((s) => s.commit);
    const [newKey, setNewKey] = useState('');
    const [newValue, setNewValue] = useState('');
    const entries = Object.entries(params ?? {}).filter(([k]) => k !== 'widget');

    const parse = (raw: string): unknown => {
        const t = raw.trim();
        if (t === 'true') return true;
        if (t === 'false') return false;
        if (t === 'null') return null;
        if (t !== '' && !Number.isNaN(Number(t))) return Number(t);
        if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
            try { return JSON.parse(t); } catch { return raw; }
        }
        return raw;
    };

    return (
        <div className="act-params">
            {entries.length === 0 && (
                <div className="ent-hint">Дополнительных параметров нет. Виджет получит только собственный идентификатор.</div>
            )}
            {entries.map(([k, v]) => (
                <div key={k} className="act-param">
                    <input
                        className="ent-inline ent-inline--mono act-param__key"
                        defaultValue={k}
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => {
                            const next = e.target.value.trim();
                            if (next && next !== k) commit((d) => renameParam(d, actionId, k, next));
                            else e.target.value = k;
                        }}
                    />
                    <input
                        className="ent-inline act-param__value"
                        defaultValue={typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')}
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => commit((d) => setParam(d, actionId, k, parse(e.target.value)))}
                    />
                    <button
                        className="ent-iconbtn ent-iconbtn--danger"
                        title="Удалить параметр"
                        onClick={() => commit((d) => removeParam(d, actionId, k))}
                    >×</button>
                </div>
            ))}
            <div className="act-param act-param--new">
                <input
                    className="ent-inline ent-inline--mono act-param__key"
                    placeholder="ключ"
                    value={newKey}
                    onChange={(e) => setNewKey(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                />
                <input
                    className="ent-inline act-param__value"
                    placeholder="значение (строка, число, true/false, JSON)"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter' && newKey.trim()) {
                            commit((d) => setParam(d, actionId, newKey.trim(), parse(newValue)));
                            setNewKey(''); setNewValue('');
                        }
                    }}
                />
                <button
                    className="ent-quickadd__plus"
                    disabled={!newKey.trim()}
                    title="Добавить параметр"
                    onClick={() => {
                        commit((d) => setParam(d, actionId, newKey.trim(), parse(newValue)));
                        setNewKey(''); setNewValue('');
                        toast.success('Параметр добавлен');
                    }}
                >+</button>
            </div>
        </div>
    );
};

export const ContextPicker: FC<{
    mode: 'none' | 'attribute' | 'linkage' | 'join';
    onChange: (m: 'none' | 'attribute' | 'linkage' | 'join') => void;
}> = ({ mode, onChange }) => (
    <Segmented
        className="ent-seg--wide"
        active={mode}
        onChange={(k) => onChange(k as any)}
        tabs={[
            { key: 'none', label: 'Без контекста' },
            { key: 'attribute', label: 'Атрибут-ссылка' },
            { key: 'linkage', label: 'Связь' },
            { key: 'join', label: 'Транзитивная' },
        ]}
    />
);

export const FieldWrap: FC<{ label: string; help?: ReactNode; children: ReactNode; full?: boolean }> = ({
    label, help, children, full,
}) => <Field label={label} help={help} full={full}>{children}</Field>;
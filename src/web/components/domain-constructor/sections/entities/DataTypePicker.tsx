import {
    useEffect, useMemo, useRef, useState, type FC, type KeyboardEvent,
} from 'react';
import { useEditorStore } from '../../store/editor-store';
import { AnchoredLayer } from '../../ui/anchored-layer';
import { ALL_DATA_TYPES, ARRAY_ITEM_TYPES, typeGroup } from './entity-utils';
import { cx } from './ui';

/** Псевдотипы: выбрать нельзя — вместо них пользовательские типы из dataTypes. */
const PSEUDO = new Set(['Enum', 'Workflow', 'Table']);

const KIND_META: Record<string, { label: string; short: string; glyph: string; hue: string }> = {
    Enum: { label: 'перечисление', short: 'enum', glyph: '≡', hue: '--ent-blue' },
    Workflow: { label: 'рабочий процесс', short: 'workflow', glyph: '⇄', hue: '--ent-violet' },
    Table: { label: 'таблица', short: 'table', glyph: '▦', hue: '--ent-orange' },
    EnumSet: { label: 'множество перечисления', short: 'enumset', glyph: '≣', hue: '--ent-blue' },
    KeyValue: { label: 'пары ключ-значение', short: 'keyvalue', glyph: '⚯', hue: '--ent-teal' },
};

const LINKAGE_TYPES_ALLOWED = [
    'String', 'Text', 'Integer', 'Decimal', 'Float', 'Bool',
    'Timestamp', 'Date', 'Time', 'TimestampRange',
    'MAC', 'IpAddress', 'CIDR', 'Uuid', 'URL',
    'Attachment', 'Reference', 'Identifier',
];

type Scope = 'system' | 'own' | 'ext';
type ScopeFilter = 'all' | Scope;

const SCOPE_FILTERS: Array<{ key: ScopeFilter; label: string }> = [
    { key: 'all', label: 'Все' },
    { key: 'system', label: 'Системные' },
    { key: 'own', label: 'Этот домен' },
    { key: 'ext', label: 'Другие домены' },
];

interface Item {
    value: string;
    label: string;
    group: string;
    glyph: string;
    hue: string;
    kind?: string;
    /** Подпись под названием: ID типа или полный FQID для чужого домена. */
    description?: string;
    /** Домен-источник (для пользовательских типов из других доменов). */
    domain?: string;
    scope?: Scope;
    invalid?: boolean;
}

interface Props {
    value: string;
    onChange: (v: string) => void;
    mode?: 'attribute' | 'arrayItem' | 'linkage';
    disabled?: boolean;
    compact?: boolean;
    className?: string;
}

export const DataTypePicker: FC<Props> = ({
    value, onChange, mode = 'attribute', disabled, compact, className,
}) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
    const [active, setActive] = useState(0);
    const anchorRef = useRef<HTMLButtonElement | null>(null);
    const optionRefs = useRef(new Map<number, HTMLDivElement>());
    const idRef = useRef(`dtp-${Math.random().toString(36).slice(2, 9)}`);

    const items = useMemo((): Item[] => {
        const base = (mode === 'arrayItem' ? ARRAY_ITEM_TYPES
            : mode === 'linkage' ? LINKAGE_TYPES_ALLOWED
                : ALL_DATA_TYPES) as string[];
        const system: Item[] = base
            .filter((t) => !PSEUDO.has(t))
            .map((t) => {
                const g = typeGroup(t);
                return { value: t, label: t, group: g.label, glyph: g.glyph, hue: g.hue, scope: 'system' as const };
            });

        const noTables = mode === 'arrayItem' || mode === 'linkage';
        const currentDomain = schema.metadata.id.toLowerCase();

        const custom: Item[] = schema.dataTypes
            .filter((d) => (noTables ? d.kind !== 'Table' : true))
            .map((d) => {
                const m = KIND_META[d.kind] ?? KIND_META.Enum;
                return {
                    value: d.id,
                    label: d.name || d.id,
                    group: 'Пользовательские типы',
                    glyph: m.glyph,
                    hue: m.hue,
                    kind: d.kind,
                    description: d.id,
                    scope: 'own' as const,
                };
            });

        // Пользовательские типы других доменов из модели инсталляции (FQID).
        const external: Item[] = (modelIndex.dataTypes ?? [])
            .filter((d) => {
                const domain = String(d.domainId ?? '').toLowerCase();
                if (!domain || domain === currentDomain) return false;
                return !(noTables && d.kind === 'Table');
            })
            .map((d) => {
                const domain = String(d.domainId).toLowerCase();
                const m = KIND_META[d.kind] ?? KIND_META.Enum;
                const name = (d as { name?: string }).name;
                return {
                    value: `${domain}/${d.id}`,
                    label: name || d.id,
                    group: domain,
                    glyph: m.glyph,
                    hue: m.hue,
                    kind: d.kind,
                    description: `${domain}/${d.id}`,
                    domain,
                    scope: 'ext' as const,
                };
            });

        const out = [...system, ...custom, ...external];
        if (value && !out.some((i) => i.value === value)) {
            out.unshift({
                value,
                label: value,
                group: 'Текущее значение',
                glyph: '⚠',
                hue: '--ent-warning',
                invalid: true,
                description: PSEUDO.has(value)
                    ? 'Выберите конкретный пользовательский тип'
                    : 'Тип не найден в схеме',
            });
        }
        return out;
    }, [schema.dataTypes, schema.metadata.id, modelIndex.dataTypes, mode, value]);

    const scopeCounts = useMemo(() => {
        const c: Record<ScopeFilter, number> = { all: items.length, system: 0, own: 0, ext: 0 };
        for (const i of items) if (i.scope) c[i.scope] += 1;
        return c;
    }, [items]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return items.filter((i) => {
            // «Текущее значение» (битная ссылка) видно при любом фильтре.
            if (scopeFilter !== 'all' && i.scope && i.scope !== scopeFilter) return false;
            if (!q) return true;
            return i.value.toLowerCase().includes(q)
                || i.label.toLowerCase().includes(q)
                || i.group.toLowerCase().includes(q)
                || (i.kind ?? '').toLowerCase().includes(q)
                || (KIND_META[i.kind ?? '']?.label ?? '').includes(q);
        });
    }, [items, query, scopeFilter]);

    const groups = useMemo(() => {
        const map = new Map<string, Item[]>();
        for (const i of filtered) {
            const arr = map.get(i.group);
            if (arr) arr.push(i); else map.set(i.group, [i]);
        }
        // Порядок «Все»: системные категории (в порядке справочника),
        // затем типы текущего домена, затем чужие домены по алфавиту.
        const order = ['Текущее значение'];
        for (const i of items) {
            if (i.scope === 'system' && !order.includes(i.group)) order.push(i.group);
        }
        order.push('Пользовательские типы');
        return [...map.entries()].sort(([a], [b]) => {
            const ia = order.indexOf(a); const ib = order.indexOf(b);
            if (ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
            return a.localeCompare(b);
        });
    }, [filtered, items]);

    const flat = useMemo(() => groups.flatMap(([, arr]) => arr), [groups]);
    const current = items.find((i) => i.value === value);

    useEffect(() => {
        if (!open) return;
        setQuery('');
        setScopeFilter('all');
        setActive(Math.max(0, items.findIndex((i) => i.value === value)));
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { setActive(0); }, [query, scopeFilter]);
    useEffect(() => {
        if (open) optionRefs.current.get(active)?.scrollIntoView({ block: 'nearest' });
    }, [active, open]);
    useEffect(() => { if (disabled && open) setOpen(false); }, [disabled, open]);

    const pick = (i: Item) => { onChange(i.value); setOpen(false); };

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setActive((i) => Math.min(i + 1, flat.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setActive((i) => Math.max(i - 1, 0)); }
        else if (e.key === 'Home') { e.preventDefault(); e.stopPropagation(); setActive(0); }
        else if (e.key === 'End') { e.preventDefault(); e.stopPropagation(); setActive(flat.length - 1); }
        else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (flat[active]) pick(flat[active]); }
        else if (e.key !== 'Escape') e.stopPropagation();
    };

    let running = -1;

    return (
        <div className={cx('dtp', compact && 'dtp--compact', className)}>
            <button
                ref={anchorRef}
                type="button"
                className={cx('dtp__trigger', open && 'dtp__trigger--open', current?.invalid && 'dtp__trigger--invalid')}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                title={current?.kind
                    ? `${current.label} · ${KIND_META[current.kind].label}${current.domain ? ` · ${current.domain}` : ''}`
                    : value}
                onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
                onKeyDown={(e) => {
                    if (disabled) return;
                    if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
                        e.preventDefault(); e.stopPropagation(); setOpen(true);
                    }
                }}
            >
                <span className="dtp__glyph" style={{ color: `var(${current?.hue ?? '--ent-faint'})` }}>
                    {current?.glyph ?? '◇'}
                </span>
                <span className="dtp__value">{current?.label || value || '— тип —'}</span>
                {current?.domain && <span className="dtp__dom">{current.domain}</span>}
                {current?.kind && (
                    <span className="dtp__kind" style={{ color: `var(${current.hue})` }}>
                        {KIND_META[current.kind].short}
                    </span>
                )}
                <span className="dtp__arrow" aria-hidden="true">{open ? '▴' : '▾'}</span>
            </button>

            <AnchoredLayer
                open={open}
                anchorRef={anchorRef}
                onClose={() => setOpen(false)}
                minWidth={320}
                maxWidth={460}
                preferredHeight={400}
                role="dialog"
                ariaLabel="Тип данных"
            >
                <div className="dcs-head">
                    <span className="dcs-head__title">Тип данных</span>
                    <span className="dcs-head__count">{filtered.length}</span>
                    <button type="button" className="dcs-head__close" onClick={() => setOpen(false)} aria-label="Закрыть">×</button>
                </div>
                <div className="dcs-search">
                    <svg className="dcs-search__svg" viewBox="0 0 20 20" aria-hidden="true">
                        <circle cx="8.6" cy="8.6" r="5.6" /><path d="M12.9 12.9 L17.4 17.4" />
                    </svg>
                    <input
                        data-layer-autofocus
                        className="dcs-search__input"
                        placeholder="Поиск: String, ссылка, перечисление…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={onKeyDown}
                        role="combobox"
                        aria-expanded
                        aria-controls={`${idRef.current}-list`}
                        aria-activedescendant={flat[active] ? `${idRef.current}-opt-${active}` : undefined}
                        autoComplete="off"
                        spellCheck={false}
                    />
                    {query && (
                        <button type="button" className="dcs-search__clear" onClick={() => setQuery('')} aria-label="Очистить">×</button>
                    )}
                </div>
                <div className="dcs-filter" role="group" aria-label="Фильтр типов данных">
                    {SCOPE_FILTERS.map((f) => (
                        <button
                            key={f.key}
                            type="button"
                            className={cx('dcs-filter__chip', scopeFilter === f.key && 'dcs-filter__chip--on')}
                            aria-pressed={scopeFilter === f.key}
                            onClick={() => setScopeFilter(f.key)}
                        >
                            {f.label}
                            <span className="dcs-filter__n">{scopeCounts[f.key]}</span>
                        </button>
                    ))}
                </div>
                <div id={`${idRef.current}-list`} className="dcs-list" role="listbox" aria-label="Тип данных">
                    {flat.length === 0 && <div className="dcs-empty">Ничего не найдено</div>}
                    {groups.map(([group, arr]) => (
                        <div key={group} className="dcs-group">
                            <div className={cx(
                                'dcs-group__label',
                                group !== 'Пользовательские типы' && group !== 'Текущее значение'
                                    && arr[0]?.domain && 'dcs-group__label--ext',
                            )}>
                                {arr[0]?.domain ? `Домен · ${group}` : group}
                            </div>
                            {arr.map((i) => {
                                running += 1;
                                const idx = running;
                                return (
                                    <div
                                        key={`${i.group}:${i.value}`}
                                        id={`${idRef.current}-opt-${idx}`}
                                        ref={(el) => { if (el) optionRefs.current.set(idx, el); else optionRefs.current.delete(idx); }}
                                        role="option"
                                        aria-selected={i.value === value}
                                        className={cx('dcs-opt', 'dcs-opt--dt', i.value === value && 'dcs-opt--selected', idx === active && 'dcs-opt--active')}
                                        onPointerEnter={() => setActive(idx)}
                                        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); pick(i); }}
                                    >
                                        <span className="dcs-opt__check">{i.value === value ? '✓' : ''}</span>
                                        <span className="dtp__optglyph" style={{ color: `var(${i.hue})` }}>{i.glyph}</span>
                                        <span className="dcs-opt__body dcs-opt__body--stack">
                                            <span className="dcs-opt__name" title={i.label}>{i.label}</span>
                                            {i.description && i.description !== i.label && (
                                                <span className="dcs-opt__id dcs-opt__id--block" title={i.description}>{i.description}</span>
                                            )}
                                        </span>
                                        {i.kind && (
                                            <span
                                                className="dtp__optkind"
                                                title={KIND_META[i.kind].label}
                                                style={{ color: `var(${i.hue})`, borderColor: `color-mix(in srgb, var(${i.hue}) 45%, transparent)` }}
                                            >
                                                {KIND_META[i.kind].short}
                                            </span>
                                        )}
                                        {i.invalid && <span className="dcs-opt__flag dcs-opt__flag--missing">⚠</span>}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
                <div className="dcs-foot">
                    <span><kbd>↑</kbd><kbd>↓</kbd> выбор</span>
                    <span><kbd>Enter</kbd> применить</span>
                    <span className="dcs-foot__spacer" />
                    <span className="dcs-foot__total">{filtered.length} / {items.length}</span>
                </div>
            </AnchoredLayer>
        </div>
    );
};

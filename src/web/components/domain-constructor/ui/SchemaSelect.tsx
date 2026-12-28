import {
    useEffect, useMemo, useRef, useState,
    type FC, type KeyboardEvent,
} from 'react';
import { AnchoredLayer } from './anchored-layer';

export interface SchemaSelectOption {
    /** Сохраняемое значение (локальный ID для своего домена, FQID для чужого). */
    value: string;
    /** Отображаемое имя (может быть пустым). */
    name: string;
    /** ID для отображения и поиска. */
    id: string;
    /** Домен элемента (lowercase). */
    domain: string;
    /** Доп. инфа: тип действия, сторона связи и т.п. */
    hint?: string;
    /** Есть только в YAML, ещё не в ModelIndex. */
    unsaved?: boolean;
    /** Значение не найдено ни в схеме, ни в модели. */
    missing?: boolean;
}

interface Props {
    value: string | null;
    onChange: (v: string | null) => void;
    options: SchemaSelectOption[];
    currentDomainId: string;
    placeholder?: string;
    disabled?: boolean;
    allowClear?: boolean;
    emptyText?: string;
    /** Заголовок bottom-sheet на узких экранах. */
    title?: string;
    ariaLabel?: string;
    className?: string;
}

const cx = (...p: Array<string | false | null | undefined>) => p.filter(Boolean).join(' ');

const label = (o: SchemaSelectOption) =>
    o.name && o.name !== o.id ? `${o.name} (${o.id})` : o.id;

export const SchemaSelect: FC<Props> = ({
    value,
    onChange,
    options,
    currentDomainId,
    placeholder = '— не выбрано —',
    disabled = false,
    allowClear = true,
    emptyText = 'Ничего не найдено',
    title = 'Выбор значения',
    ariaLabel,
    className,
}) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    /** '' — все; '@own' — текущий домен; '@ext' — остальные; иначе конкретный домен. */
    const [domainFilter, setDomainFilter] = useState('');
    const [active, setActive] = useState(0);

    const anchorRef = useRef<HTMLButtonElement | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);
    const optionRefs = useRef(new Map<number, HTMLDivElement>());
    const idRef = useRef(`dcs-${Math.random().toString(36).slice(2, 9)}`);
    const listId = `${idRef.current}-list`;

    const current = currentDomainId.toLowerCase();
    const selected = useMemo(
        () => options.find((o) => o.value === value) ?? null,
        [options, value],
    );

    const domains = useMemo(() => {
        const set = new Set<string>();
        for (const o of options) set.add(o.domain);
        const rest = [...set].filter((d) => d !== current).sort((a, b) => a.localeCompare(b));
        return set.has(current) ? [current, ...rest] : rest;
    }, [options, current]);

    const domainCounts = useMemo(() => {
        let own = 0; let ext = 0;
        for (const o of options) { if (o.domain === current) own += 1; else ext += 1; }
        return { all: options.length, own, ext };
    }, [options, current]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return options.filter((o) => {
            if (domainFilter === '@own' && o.domain !== current) return false;
            if (domainFilter === '@ext' && o.domain === current) return false;
            if (domainFilter && !domainFilter.startsWith('@') && o.domain !== domainFilter) return false;
            if (!q) return true;
            return o.name.toLowerCase().includes(q)
                || o.id.toLowerCase().includes(q)
                || o.domain.toLowerCase().includes(q)
                || (o.hint ?? '').toLowerCase().includes(q);
        });
    }, [options, search, domainFilter, current]);

    const groups = useMemo(() => {
        const own: SchemaSelectOption[] = [];
        const others = new Map<string, SchemaSelectOption[]>();
        for (const o of filtered) {
            if (o.domain === current) own.push(o);
            else {
                const arr = others.get(o.domain);
                if (arr) arr.push(o);
                else others.set(o.domain, [o]);
            }
        }
        const cmp = (a: SchemaSelectOption, b: SchemaSelectOption) =>
            (a.name || a.id).toLowerCase().localeCompare((b.name || b.id).toLowerCase());
        own.sort(cmp);
        for (const arr of others.values()) arr.sort(cmp);
        return { own, others: [...others.entries()].sort(([a], [b]) => a.localeCompare(b)) };
    }, [filtered, current]);

    const flat = useMemo(() => {
        const out: SchemaSelectOption[] = [...groups.own];
        for (const [, arr] of groups.others) out.push(...arr);
        return out;
    }, [groups]);

    useEffect(() => {
        if (!open) return;
        setSearch('');
        setDomainFilter('');
        const idx = options.findIndex((o) => o.value === value);
        setActive(idx >= 0 ? idx : 0);
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { setActive(0); }, [search, domainFilter]);

    useEffect(() => {
        if (!open) return;
        optionRefs.current.get(active)?.scrollIntoView({ block: 'nearest' });
    }, [active, open]);

    useEffect(() => {
        if (disabled && open) setOpen(false);
    }, [disabled, open]);

    const pick = (o: SchemaSelectOption) => {
        onChange(o.value);
        setOpen(false);
    };

    const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault(); e.stopPropagation();
            setActive((i) => Math.min(i + 1, Math.max(0, flat.length - 1)));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault(); e.stopPropagation();
            setActive((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Home') {
            e.preventDefault(); e.stopPropagation(); setActive(0);
        } else if (e.key === 'End') {
            e.preventDefault(); e.stopPropagation(); setActive(Math.max(0, flat.length - 1));
        } else if (e.key === 'Enter') {
            e.preventDefault(); e.stopPropagation();
            const o = flat[active];
            if (o) pick(o);
        } else if (e.key !== 'Escape') {
            e.stopPropagation();
        }
    };

    const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
        if (disabled) return;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
        }
    };

    let running = -1;
    const renderOption = (o: SchemaSelectOption) => {
        running += 1;
        const idx = running;
        const isSelected = o.value === value;
        const isActive = idx === active;
        return (
            <div
                key={`${o.domain}::${o.value}`}
                id={`${idRef.current}-opt-${idx}`}
                ref={(el) => {
                    if (el) optionRefs.current.set(idx, el);
                    else optionRefs.current.delete(idx);
                }}
                role="option"
                aria-selected={isSelected}
                className={cx(
                    'dcs-opt',
                    isSelected && 'dcs-opt--selected',
                    isActive && 'dcs-opt--active',
                )}
                onPointerEnter={() => setActive(idx)}
                onPointerDown={(e) => { e.preventDefault(); pick(o); }}
            >
                <span className="dcs-opt__check" aria-hidden="true">{isSelected ? '✓' : ''}</span>
                <span className="dcs-opt__body dcs-opt__body--stack">
                    <span className="dcs-opt__name">{o.name || o.id}</span>
                    {((o.name && o.name !== o.id) || o.domain !== current) && (
                        <span className="dcs-opt__id dcs-opt__id--block">
                            {o.domain !== current ? `${o.domain}/` : ''}{o.id}
                        </span>
                    )}
                </span>
                {o.hint && <span className="dcs-opt__hint">{o.hint}</span>}
                {o.missing && (
                    <span className="dcs-opt__flag dcs-opt__flag--missing" title="Не найдено в схеме и модели инсталляции">⚠</span>
                )}
                {o.unsaved && (
                    <span className="dcs-opt__flag dcs-opt__flag--unsaved" title="Есть только в черновике схемы">●</span>
                )}
            </div>
        );
    };

    // value может прийти объектом (битая ссылка) — рендерим только строку,
    // иначе React error #31 (object as child).
    const display = selected ? label(selected) : (typeof value === 'string' && value ? value : placeholder);
    const external = !!selected && selected.domain !== current;

    return (
        <div className={cx('dc-schema-select', 'dcs', disabled && 'dc-schema-select--disabled', className)}>
            <button
                ref={anchorRef}
                type="button"
                className={cx('dcs-trigger', open && 'dcs-trigger--open', !selected && !value && 'dcs-trigger--empty')}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                aria-label={ariaLabel ?? title}
                onClick={() => setOpen((v) => !v)}
                onKeyDown={onTriggerKeyDown}
            >
                <span className="dcs-trigger__value" title={display}>
                    {selected?.missing && <span className="dcs-trigger__warn">⚠</span>}
                    {display}
                </span>
                {external && <span className="dcs-trigger__domain">{selected!.domain}</span>}
                {selected?.unsaved && <span className="dcs-trigger__dot" title="Не сохранено в модели" />}
                {value && allowClear && !disabled && (
                    <span
                        role="button"
                        tabIndex={-1}
                        className="dcs-trigger__clear"
                        title="Очистить"
                        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onChange(null); setOpen(false); }}
                    >×</span>
                )}
                <span className="dcs-trigger__arrow" aria-hidden="true">{open ? '▴' : '▾'}</span>
            </button>

            <AnchoredLayer
                open={open}
                anchorRef={anchorRef}
                onClose={() => setOpen(false)}
                minWidth={280}
                maxWidth={480}
                preferredHeight={360}
                role="dialog"
                ariaLabel={title}
            >
                <div className="dcs-head">
                    <span className="dcs-head__title">{title}</span>
                    <span className="dcs-head__count">{filtered.length}</span>
                    <button type="button" className="dcs-head__close" onClick={() => setOpen(false)} aria-label="Закрыть">×</button>
                </div>

                <div className="dcs-search">
                    <span className="dcs-search__icon" aria-hidden="true">⌕</span>
                    <input
                        data-layer-autofocus
                        className="dcs-search__input"
                        placeholder="Поиск по имени, ID или домену…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={onSearchKeyDown}
                        role="combobox"
                        aria-expanded
                        aria-controls={listId}
                        aria-activedescendant={flat[active] ? `${idRef.current}-opt-${active}` : undefined}
                        autoComplete="off"
                        spellCheck={false}
                    />
                    {search && (
                        <button type="button" className="dcs-search__clear" onClick={() => setSearch('')} aria-label="Очистить поиск">×</button>
                    )}
                </div>

                <div className="dcs-filter dcs-filter--compact" role="group" aria-label="Фильтр по доменам">
                    <button
                        type="button"
                        className={cx('dcs-filter__chip', domainFilter === '' && 'dcs-filter__chip--on')}
                        aria-pressed={domainFilter === ''}
                        title="Все домены"
                        onClick={() => setDomainFilter('')}
                    >
                        Все<span className="dcs-filter__n">{domainCounts.all}</span>
                    </button>
                    <button
                        type="button"
                        className={cx('dcs-filter__chip', domainFilter === '@own' && 'dcs-filter__chip--on')}
                        aria-pressed={domainFilter === '@own'}
                        title="Только текущий домен"
                        onClick={() => setDomainFilter('@own')}
                    >
                        Текущий<span className="dcs-filter__n">{domainCounts.own}</span>
                    </button>
                    <button
                        type="button"
                        className={cx('dcs-filter__chip', domainFilter === '@ext' && 'dcs-filter__chip--on')}
                        aria-pressed={domainFilter === '@ext'}
                        title="Только другие домены"
                        onClick={() => setDomainFilter('@ext')}
                    >
                        Другие<span className="dcs-filter__n">{domainCounts.ext}</span>
                    </button>
                    <select
                        className="dcs-filter__select"
                        value={domainFilter.startsWith('@') ? '' : domainFilter}
                        onChange={(e) => setDomainFilter(e.target.value)}
                        title="Показать только конкретный домен"
                        aria-label="Конкретный домен"
                    >
                        <option value="">Домен…</option>
                        {domains.map((d) => (
                            <option key={d} value={d}>{d === current ? `${d} · текущий` : d}</option>
                        ))}
                    </select>
                </div>

                <div ref={listRef} id={listId} className="dcs-list" role="listbox" aria-label={title}>
                    {flat.length === 0 && <div className="dcs-empty">{emptyText}</div>}
                    {groups.own.length > 0 && (
                        <div className="dcs-group">
                            <div className="dcs-group__label">Текущий домен</div>
                            {groups.own.map(renderOption)}
                        </div>
                    )}
                    {groups.others.map(([domain, opts]) => (
                        <div key={domain} className="dcs-group">
                            <div className="dcs-group__label dcs-group__label--ext">{domain}</div>
                            {opts.map(renderOption)}
                        </div>
                    ))}
                </div>

                <div className="dcs-foot">
                    <span><kbd>↑</kbd><kbd>↓</kbd> выбор</span>
                    <span><kbd>Enter</kbd> применить</span>
                    <span><kbd>Esc</kbd> закрыть</span>
                    <span className="dcs-foot__spacer" />
                    <span className="dcs-foot__total">{filtered.length} / {options.length}</span>
                </div>
            </AnchoredLayer>
        </div>
    );
};
import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import type { DomainSchema } from '../types';
import { cx } from '../sections/entities/ui';

export interface SectionDef {
    key: string;
    label: string;
    glyph: string;
}

/** Секции конструктора, сгруппированные по смыслу (порядок = порядок обхода). */
export const SECTION_GROUPS: Array<{ group: string; items: SectionDef[] }> = [
    {
        group: 'Система',
        items: [
            { key: 'metadata', label: 'Метаданные', glyph: '⚙' },
            { key: 'exchangeSettings', label: 'Обмен данными', glyph: '⇄' },
        ],
    },
    {
        group: 'Данные',
        items: [
            { key: 'entities', label: 'Сущности', glyph: '◈' },
            { key: 'dataTypes', label: 'Расширенные атрибуты', glyph: '▤' },
            { key: 'sequences', label: 'Последовательности', glyph: '№' },
            { key: 'counterColorPatterns', label: 'Цветовые схемы', glyph: '◐' },
        ],
    },
    {
        group: 'Связи',
        items: [
            { key: 'linkages', label: 'Связи', glyph: '⇄' },
            { key: 'transitiveLinkages', label: 'Транзитивные связи', glyph: '⇶' },
            { key: 'trees', label: 'Деревья', glyph: '⊳' },
            { key: 'mixins', label: 'Примеси', glyph: '⧉' },
        ],
    },
    {
        group: 'Поведение',
        items: [
            { key: 'actions', label: 'Действия', glyph: '⚡' },
            { key: 'dataRules', label: 'Правила данных', glyph: '⛨' },
            { key: 'uiRules', label: 'UI-правила', glyph: '◉' },
            { key: 'uiPresets', label: 'Пресеты UI', glyph: '◆' },
        ],
    },
    {
        group: 'Интерфейс',
        items: [
            { key: 'views', label: 'Формы и представления', glyph: '▦' },
            { key: 'menus', label: 'Разделы меню', glyph: '☰' },
        ],
    },
];

export const ALL_SECTIONS: SectionDef[] = SECTION_GROUPS.flatMap((g) => g.items);

/** Счётчик элементов секции (для обмена — число подключённых сущностей). */
export function sectionCount(key: string, schema: DomainSchema): number | null {
    switch (key) {
        case 'metadata': return null;
        case 'entities': return schema.entities.length;
        case 'dataTypes': return schema.dataTypes.length;
        case 'linkages': return schema.linkages.length;
        case 'transitiveLinkages': return schema.transitiveLinkages.length;
        case 'trees': return schema.trees.length;
        case 'actions': return schema.actions.length;
        case 'views': return schema.views.length;
        case 'menus': return schema.menus.length;
        case 'dataRules': return schema.dataRules.length;
        case 'uiRules': return schema.uiRules.length;
        case 'uiPresets': return schema.uiPresets.length;
        case 'mixins': return schema.mixins.length;
        case 'sequences': return schema.sequences.length;
        case 'counterColorPatterns': return schema.counterColorPatterns.length;
        case 'exchangeSettings': return Object.keys(schema.exchangeSettings?.entities ?? {}).length;
        default: return null;
    }
}

interface Props {
    tab: string;
    onChange: (key: string) => void;
    schema: DomainSchema;
}

/**
 * Навигатор секций: компактная кнопка с текущей секцией и счётчиком +
 * группированный поповер с поиском. Заменяет длинную ленту табов.
 */
export const SectionNavigator: FC<Props> = ({ tab, onChange, schema }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [activeIdx, setActiveIdx] = useState(0);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const searchRef = useRef<HTMLInputElement | null>(null);
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const current = ALL_SECTIONS.find((s) => s.key === tab) ?? ALL_SECTIONS[0];
    const currentCount = sectionCount(current.key, schema);

    useEffect(() => {
        if (!open) return;
        setQuery('');
        const t = setTimeout(() => searchRef.current?.focus(), 30);
        const onDown = (e: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            clearTimeout(t);
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const groups = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return SECTION_GROUPS;
        return SECTION_GROUPS
            .map((g) => ({
                ...g,
                items: g.items.filter((s) => s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q)),
            }))
            .filter((g) => g.items.length > 0);
    }, [query]);

    const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

    useEffect(() => { setActiveIdx(0); }, [query, open]);
    useEffect(() => {
        const s = flat[activeIdx];
        if (s) itemRefs.current.get(s.key)?.scrollIntoView({ block: 'nearest' });
    }, [activeIdx, flat]);

    const onSearchKey = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx((i) => Math.min(i + 1, flat.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx((i) => Math.max(i - 1, 0)); }
        else if (e.key === 'Enter') {
            e.preventDefault();
            const s = flat[activeIdx];
            if (s) { onChange(s.key); setOpen(false); }
        }
    };

    const step = (dir: 1 | -1) => {
        const i = ALL_SECTIONS.findIndex((s) => s.key === tab);
        const next = ALL_SECTIONS[(i + dir + ALL_SECTIONS.length) % ALL_SECTIONS.length];
        onChange(next.key);
    };

    return (
        <div className="sn" ref={rootRef}>
            <button
                type="button"
                className="sn__nav"
                title="Предыдущая секция"
                onClick={() => step(-1)}
            >‹</button>
            <button
                type="button"
                className={cx('sn__current', open && 'sn__current--open')}
                onClick={() => setOpen((v) => !v)}
                title="Все секции конструктора"
                aria-haspopup="menu"
                aria-expanded={open}
            >
                <span className="sn__glyph">{current.glyph}</span>
                <span className="sn__label">{current.label}</span>
                {currentCount !== null && <span className="sn__count">{currentCount}</span>}
                <span className="sn__chevron">{open ? '▴' : '▾'}</span>
            </button>
            <button
                type="button"
                className="sn__nav"
                title="Следующая секция"
                onClick={() => step(1)}
            >›</button>

            {open && (
                <div className="sn__pop" role="menu">
                    <input
                        ref={searchRef}
                        className="sn__search"
                        placeholder="Поиск секции… (↑↓ + Enter)"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={onSearchKey}
                    />
                    <div className="sn__list">
                        {groups.length === 0 && <div className="sn__empty">Ничего не найдено</div>}
                        {groups.map((g) => (
                            <div key={g.group} className="sn__group">
                                <div className="sn__grouptitle">{g.group}</div>
                                {g.items.map((s) => {
                                    const n = sectionCount(s.key, schema);
                                    return (
                                        <button
                                            key={s.key}
                                            ref={(el) => { if (el) itemRefs.current.set(s.key, el); else itemRefs.current.delete(s.key); }}
                                            type="button"
                                            role="menuitem"
                                            className={cx(
                                                'sn__item',
                                                s.key === tab && 'sn__item--active',
                                                flat[activeIdx]?.key === s.key && 'sn__item--hover',
                                            )}
                                            onMouseEnter={() => setActiveIdx(flat.findIndex((x) => x.key === s.key))}
                                            onClick={() => { onChange(s.key); setOpen(false); }}
                                        >
                                            <span className="sn__glyph">{s.glyph}</span>
                                            <span className="sn__itemlabel">{s.label}</span>
                                            {n !== null && <span className="sn__count">{n}</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

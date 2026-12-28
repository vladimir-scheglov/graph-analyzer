import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import type { DomainSchema } from '../types';
import { cx } from '../sections/entities/ui';
import { useEditorStore } from '../store/editor-store';
import {
    buildElementIndex,
    computeChanges,
    parseBaseline,
    type ConstructorElement,
    type ConstructorChange,
} from './constructor-index';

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
            { key: 'widgets', label: 'Доменные виджеты', glyph: '▤' },
            { key: 'menus', label: 'Разделы меню', glyph: '☰' },
        ],
    },
];

export const ALL_SECTIONS: SectionDef[] = SECTION_GROUPS.flatMap((g) => g.items);

const SECTION_LABEL: Record<string, string> = Object.fromEntries(
    ALL_SECTIONS.map((s) => [s.key, s.label]),
);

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
        case 'widgets': return schema.widgets.length;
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

type FlatItem =
    | { type: 'section'; section: SectionDef }
    | { type: 'element'; element: ConstructorElement };

const CHANGE_LABEL: Record<string, string> = {
    added: 'добавлен',
    removed: 'удалён',
    modified: 'изменён',
};

/**
 * Навигатор секций: компактная кнопка с текущей секцией и счётчиком +
 * группированный поповер с поиском секций И элементов, историей переходов
 * и списком изменений относительно сохранённой версии.
 */
export const SectionNavigator: FC<Props> = ({ tab, onChange, schema }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [activeIdx, setActiveIdx] = useState(0);
    const [showChanges, setShowChanges] = useState(false);
    const [hideEmpty, setHideEmpty] = useState(() => {
        try { return localStorage.getItem('dc.nav.hideEmpty') === '1'; } catch { return false; }
    });
    const toggleHideEmpty = () => setHideEmpty((v) => {
        try { localStorage.setItem('dc.nav.hideEmpty', v ? '0' : '1'); } catch { /* ignore */ }
        return !v;
    });
    const rootRef = useRef<HTMLDivElement | null>(null);
    const searchRef = useRef<HTMLInputElement | null>(null);
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    const navigate = useEditorStore((s) => s.navigate);
    const goBack = useEditorStore((s) => s.goBack);
    const goForward = useEditorStore((s) => s.goForward);
    const canBack = useEditorStore((s) => s.navBack.length > 0);
    const canForward = useEditorStore((s) => s.navForward.length > 0);
    const lastCommittedYaml = useEditorStore((s) => s.lastCommittedYaml);

    const current = ALL_SECTIONS.find((s) => s.key === tab) ?? ALL_SECTIONS[0];
    const currentCount = sectionCount(current.key, schema);

    const elementIndex = useMemo(() => buildElementIndex(schema), [schema]);
    const baseline = useMemo(() => parseBaseline(lastCommittedYaml), [lastCommittedYaml]);
    const changes = useMemo(() => computeChanges(schema, baseline), [schema, baseline]);

    useEffect(() => {
        if (!open) return;
        setQuery('');
        setShowChanges(false);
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
        const match = (s: SectionDef) =>
            (!q || s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q))
            && (!hideEmpty || sectionCount(s.key, schema) !== 0);
        return SECTION_GROUPS
            .map((g) => ({ ...g, items: g.items.filter(match) }))
            .filter((g) => g.items.length > 0);
    }, [query, hideEmpty, schema]);

    const elementResults = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return [];
        return elementIndex
            .filter((e) => e.id.toLowerCase().includes(q) || e.label.toLowerCase().includes(q))
            .slice(0, 30);
    }, [query, elementIndex]);

    const flat: FlatItem[] = useMemo(() => {
        const secs: FlatItem[] = groups.flatMap((g) => g.items.map((section) => ({ type: 'section' as const, section })));
        const els: FlatItem[] = elementResults.map((element) => ({ type: 'element' as const, element }));
        return [...secs, ...els];
    }, [groups, elementResults]);

    useEffect(() => { setActiveIdx(0); }, [query, open, showChanges]);
    useEffect(() => {
        const f = flat[activeIdx];
        const id = f ? (f.type === 'section' ? f.section.key : f.element.key) : null;
        if (id) itemRefs.current.get(id)?.scrollIntoView({ block: 'nearest' });
    }, [activeIdx, flat]);

    const activate = (f: FlatItem) => {
        if (f.type === 'section') {
            onChange(f.section.key);
        } else {
            navigate(f.element.tab, f.element.key as any);
        }
        setOpen(false);
    };

    const onSearchKey = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx((i) => Math.min(i + 1, flat.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx((i) => Math.max(i - 1, 0)); }
        else if (e.key === 'Enter') {
            e.preventDefault();
            const f = flat[activeIdx];
            if (f) activate(f);
        }
    };

    const step = (dir: 1 | -1) => {
        const i = ALL_SECTIONS.findIndex((s) => s.key === tab);
        const next = ALL_SECTIONS[(i + dir + ALL_SECTIONS.length) % ALL_SECTIONS.length];
        onChange(next.key);
    };

    const jumpChange = (c: ConstructorChange) => {
        if (c.kind === 'removed') { onChange(c.tab); }
        else { navigate(c.tab, c.key as any); }
        setOpen(false);
    };

    return (
        <div className="sn" ref={rootRef}>
            <button type="button" className="sn__nav" title="Предыдущая секция" onClick={() => step(-1)}>‹</button>
            <button
                type="button"
                className={cx('sn__current', open && 'sn__current--open')}
                onClick={() => setOpen((v) => !v)}
                title={`${current.label} — все секции конструктора`}
                aria-haspopup="menu"
                aria-expanded={open}
            >
                <span className="sn__glyph">{current.glyph}</span>
                <span className="sn__label">{current.label}</span>
                {currentCount !== null && <span className="sn__count">{currentCount}</span>}
                {changes.changedTabs.has(current.key) && <span className="sn__dot" title="Есть несохранённые изменения" />}
                <span className="sn__chevron">{open ? '▴' : '▾'}</span>
            </button>
            <button type="button" className="sn__nav" title="Следующая секция" onClick={() => step(1)}>›</button>

            {open && (
                <div className="sn__pop" role="menu">
                    <div className="sn__searchrow">
                        <input
                            ref={searchRef}
                            className="sn__search"
                            placeholder="Поиск секции или элемента… (↑↓ + Enter)"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={onSearchKey}
                        />
                        <button
                            type="button"
                            className={cx('sn__hideempty', hideEmpty && 'sn__hideempty--on')}
                            onClick={toggleHideEmpty}
                            title={hideEmpty ? 'Показывать пустые секции' : 'Скрыть пустые секции'}
                            aria-pressed={hideEmpty}
                            aria-label="Скрыть пустые секции"
                        >
                            <span className="sn__hideempty-check">{hideEmpty ? '✓' : ''}</span>
                            <span className="sn__hideempty-icon">⌀</span>
                        </button>
                    </div>
                    {changes.total > 0 && (
                        <button
                            type="button"
                            className={cx('sn__changes-toggle', showChanges && 'sn__changes-toggle--active')}
                            onClick={() => setShowChanges((v) => !v)}
                        >
                            {showChanges ? '← К секциям' : `Изменения (${changes.total})`}
                        </button>
                    )}
                    <div className="sn__list">
                        {showChanges ? (
                            changes.changes.length === 0 ? (
                                <div className="sn__empty">Нет изменений</div>
                            ) : (
                                changes.changes.map((c) => (
                                    <button
                                        key={c.key + c.kind}
                                        type="button"
                                        role="menuitem"
                                        className="sn__item sn__change"
                                        onClick={() => jumpChange(c)}
                                    >
                                        <span className={cx('sn__changekind', `sn__changekind--${c.kind}`)}>{CHANGE_LABEL[c.kind]}</span>
                                        <span className="sn__itemlabel">{c.id}</span>
                                        <span className="sn__count">{SECTION_LABEL[c.tab] || c.tab}</span>
                                    </button>
                                ))
                            )
                        ) : (
                            <>
                                {groups.length === 0 && elementResults.length === 0 && <div className="sn__empty">Ничего не найдено</div>}
                                {groups.map((g) => (
                                    <div key={g.group} className="sn__group">
                                        <div className="sn__grouptitle">{g.group}</div>
                                        {g.items.map((s) => {
                                            const n = sectionCount(s.key, schema);
                                            const fi = flat.findIndex((x) => x.type === 'section' && x.section.key === s.key);
                                            return (
                                                <button
                                                    key={s.key}
                                                    ref={(el) => { if (el) itemRefs.current.set(s.key, el); else itemRefs.current.delete(s.key); }}
                                                    type="button"
                                                    role="menuitem"
                                                    className={cx(
                                                        'sn__item',
                                                        s.key === tab && 'sn__item--active',
                                                        fi === activeIdx && 'sn__item--hover',
                                                    )}
                                                    onMouseEnter={() => setActiveIdx(fi)}
                                                    onClick={() => { onChange(s.key); setOpen(false); }}
                                                >
                                                    <span className="sn__glyph">{s.glyph}</span>
                                                    <span className="sn__itemlabel">{s.label}</span>
                                                    {changes.changedTabs.has(s.key) && <span className="sn__dot" />}
                                                    {n !== null && <span className="sn__count">{n}</span>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                ))}
                                {elementResults.length > 0 && (
                                    <div className="sn__group">
                                        <div className="sn__grouptitle">Элементы</div>
                                        {elementResults.map((el) => {
                                            const fi = flat.findIndex((x) => x.type === 'element' && x.element.key === el.key);
                                            return (
                                                <button
                                                    key={el.key}
                                                    ref={(node) => { if (node) itemRefs.current.set(el.key, node); else itemRefs.current.delete(el.key); }}
                                                    type="button"
                                                    role="menuitem"
                                                    className={cx('sn__item', fi === activeIdx && 'sn__item--hover')}
                                                    onMouseEnter={() => setActiveIdx(fi)}
                                                    onClick={() => activate({ type: 'element', element: el })}
                                                >
                                                    <span className="sn__glyph">·</span>
                                                    <span className="sn__itemlabel">{el.id}</span>
                                                    <span className="sn__count">{SECTION_LABEL[el.tab] || el.tab}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
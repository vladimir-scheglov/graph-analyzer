import {
    useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC,
} from "react";
import { createPortal } from "react-dom";
import {
    CATEGORY_COUNTS, ICON_CATEGORIES, REGISTRY_READY, REGISTRY_SIZE, REGISTRY_SOURCES,
    RUI_ICONS, categoryMeta, categoryOf, filterIcons, loadFavorites, loadRecents,
    pushRecent, renderGlyph, saveFavorites, tokensOf,
} from "./rui-icons-registry";

type SortMode = "relevance" | "alpha" | "category";

interface Prefs {
    cell: number;
    labels: boolean;
    theme: "dark" | "light";
    sort: SortMode;
    preview: number;
}
const PREF_KEY = "dc.rui.prefs";
const DEFAULTS: Prefs = { cell: 86, labels: true, theme: "dark", sort: "relevance", preview: 40 };

function readPrefs(): Prefs {
    try {
        const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
        return {
            cell: Math.min(140, Math.max(56, Number(p.cell) || DEFAULTS.cell)),
            labels: p.labels !== false,
            theme: p.theme === "light" ? "light" : "dark",
            sort: ["relevance", "alpha", "category"].includes(p.sort) ? p.sort : "relevance",
            preview: Math.min(96, Math.max(20, Number(p.preview) || DEFAULTS.preview)),
        };
    } catch { return DEFAULTS; }
}

export interface RuiIconPickerProps {
    open: boolean;
    /** Текущий iconName из medias[]. */
    value: string;
    onPick: (iconName: string) => void;
    onClose: () => void;
    title?: string;
}

export const RuiIconPicker: FC<RuiIconPickerProps> = ({ open, value, onPick, onClose, title = "Иконка дизайн-системы" }) => {
    const [prefs, setPrefs] = useState<Prefs>(readPrefs);
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("all");
    const [onlyFavorites, setOnlyFavorites] = useState(false);
    const [onlyRecent, setOnlyRecent] = useState(false);
    const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
    const [recents, setRecents] = useState<string[]>(() => loadRecents());
    const [active, setActive] = useState(0);
    const [hovered, setHovered] = useState<string | null>(null);
    const [scrollTop, setScrollTop] = useState(0);
    const [viewport, setViewport] = useState({ w: 900, h: 460 });
    const [manual, setManual] = useState("");

    const gridRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    const patch = useCallback((p: Partial<Prefs>) => setPrefs((prev) => {
        const next = { ...prev, ...p };
        try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* noop */ }
        return next;
    }), []);

    const names = useMemo(() => filterIcons({
        query, category, onlyFavorites, onlyRecent, favorites, recents, sort: prefs.sort,
    }), [query, category, onlyFavorites, onlyRecent, favorites, recents, prefs.sort]);

    const favSet = useMemo(() => new Set(favorites), [favorites]);
    const gap = 8;
    const cols = Math.max(1, Math.floor((viewport.w - 20 + gap) / (prefs.cell + gap)));
    const rows = Math.ceil(names.length / cols);
    const rowH = prefs.cell + (prefs.labels ? 26 : 0) + gap;
    const overscan = 3;
    const firstRow = Math.max(0, Math.floor(scrollTop / rowH) - overscan);
    const lastRow = Math.min(rows, Math.ceil((scrollTop + viewport.h) / rowH) + overscan);

    const slice = useMemo(() => {
        const out: Array<{ name: string; index: number; row: number; col: number }> = [];
        for (let r = firstRow; r < lastRow; r++) {
            for (let c = 0; c < cols; c++) {
                const i = r * cols + c;
                if (i >= names.length) break;
                out.push({ name: names[i], index: i, row: r, col: c });
            }
        }
        return out;
    }, [names, firstRow, lastRow, cols]);

    useLayoutEffect(() => {
        if (!open) return;
        const el = gridRef.current;
        if (!el) return;
        const measure = () => setViewport({ w: el.clientWidth, h: el.clientHeight });
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [open]);

    useEffect(() => {
        if (!open) return;
        setQuery(""); setCategory("all"); setOnlyFavorites(false); setOnlyRecent(false);
        setManual(value || "");
        const idx = Math.max(0, names.indexOf(value));
        setActive(idx);
        const t = window.setTimeout(() => searchRef.current?.focus(), 40);
        return () => window.clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => { setScrollTop(0); gridRef.current?.scrollTo({ top: 0 }); setActive(0); },
        [query, category, onlyFavorites, onlyRecent, prefs.sort]);

    const ensureVisible = useCallback((index: number) => {
        const el = gridRef.current;
        if (!el) return;
        const row = Math.floor(index / cols);
        const top = row * rowH;
        if (top < el.scrollTop) el.scrollTo({ top });
        else if (top + rowH > el.scrollTop + el.clientHeight) el.scrollTo({ top: top + rowH - el.clientHeight });
    }, [cols, rowH]);

    const apply = useCallback((name: string) => {
        setRecents(pushRecent(name));
        onPick(name);
        onClose();
    }, [onPick, onClose]);

    const toggleFavorite = useCallback((name: string) => {
        setFavorites((prev) => {
            const next = prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name];
            saveFavorites(next);
            return next;
        });
    }, []);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
        if (e.key === "Enter") {
            e.preventDefault();
            const n = names[active];
            if (n) apply(n);
            else if (manual.trim()) { apply(manual.trim()); }
            return;
        }
        const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1
            : e.key === "ArrowDown" ? cols : e.key === "ArrowUp" ? -cols : 0;
        if (step) {
            e.preventDefault();
            const next = Math.min(names.length - 1, Math.max(0, active + step));
            setActive(next); ensureVisible(next);
            return;
        }
        if (e.key === "Home") { e.preventDefault(); setActive(0); ensureVisible(0); }
        if (e.key === "End") { e.preventDefault(); setActive(names.length - 1); ensureVisible(names.length - 1); }
    };

    if (!open) return null;

    const previewName = hovered || names[active] || value || manual;
    const previewCat = categoryMeta(categoryOf(previewName || ""));
    const filtersOn = !!query || category !== "all" || onlyFavorites || onlyRecent;

    return createPortal(
        <div className="rip-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="rip" role="dialog" aria-modal="true" aria-label={title} onKeyDown={onKeyDown}>
                <header className="rip-head">
                    <span className="rip-head__mark" aria-hidden="true">{renderGlyph(previewName || "Grid")}</span>
                    <div className="rip-head__titles">
                        <h2>{title}</h2>
                        <p>
                            {REGISTRY_READY
                                ? <>{REGISTRY_SIZE} иконок · пакет rui-icons · {CATEGORY_COUNTS[categoryOf(previewName || "")] ?? 0} в категории «{previewCat.label}»</>
                                : "Реестр rui-icons не найден — задайте имя вручную"}
                        </p>
                    </div>
                    <button className="rip-x" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                <div className="rip-body">
                    <aside className="rip-rail ent-scroll">
                        <button className={`rip-cat ${category === "all" && !onlyFavorites && !onlyRecent ? "on" : ""}`}
                            onClick={() => { setCategory("all"); setOnlyFavorites(false); setOnlyRecent(false); }}>
                            <span className="rip-cat__dot" style={{ background: "var(--accent)" }} />
                            <span>Все иконки</span><b>{REGISTRY_SIZE}</b>
                        </button>
                        <button className={`rip-cat ${onlyRecent ? "on" : ""}`}
                            onClick={() => { setOnlyRecent(true); setOnlyFavorites(false); }}>
                            <span className="rip-cat__dot" style={{ background: "var(--ent-cyan)" }} />
                            <span>Недавние</span><b>{recents.length}</b>
                        </button>
                        <button className={`rip-cat ${onlyFavorites ? "on" : ""}`}
                            onClick={() => { setOnlyFavorites(true); setOnlyRecent(false); }}>
                            <span className="rip-cat__dot" style={{ background: "var(--ent-amber)" }} />
                            <span>Избранное</span><b>{favorites.length}</b>
                        </button>
                        <div className="rip-rail__sep" />
                        {ICON_CATEGORIES.map((c) => (
                            <button key={c.id}
                                className={`rip-cat ${category === c.id && !onlyFavorites && !onlyRecent ? "on" : ""}`}
                                style={{ ["--c" as never]: `var(${c.hue})` }}
                                title={c.hint}
                                onClick={() => { setCategory(c.id); setOnlyFavorites(false); setOnlyRecent(false); }}>
                                <span className="rip-cat__dot" style={{ background: `var(${c.hue})` }} />
                                <span>{c.label}</span><b>{CATEGORY_COUNTS[c.id] ?? 0}</b>
                            </button>
                        ))}
                    </aside>

                    <section className="rip-main">
                        <div className="rip-tools">
                            <div className="rip-search">
                                <span aria-hidden="true">⌕</span>
                                <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Поиск: shield, arrow down, usrprt…" spellCheck={false} />
                                {query && <button onClick={() => setQuery("")} aria-label="Очистить">×</button>}
                            </div>
                            <label className="rip-slider"><span>Размер</span>
                                <input type="range" min={56} max={140} step={4} value={prefs.cell}
                                    onChange={(e) => patch({ cell: Number(e.target.value) })} />
                                <b>{prefs.cell}</b>
                            </label>
                            <label className="rip-slider"><span>Превью</span>
                                <input type="range" min={20} max={96} step={2} value={prefs.preview}
                                    onChange={(e) => patch({ preview: Number(e.target.value) })} />
                                <b>{prefs.preview}</b>
                            </label>
                            <button className={`rip-toggle ${prefs.labels ? "on" : ""}`} onClick={() => patch({ labels: !prefs.labels })}>Подписи</button>
                            <button className={`rip-toggle ${prefs.theme === "light" ? "on" : ""}`} onClick={() => patch({ theme: prefs.theme === "dark" ? "light" : "dark" })}>
                                {prefs.theme === "dark" ? "☾ Тёмный" : "☀ Светлый"}
                            </button>
                            <div className="rip-seg">
                                {([["relevance", "Релевантность"], ["alpha", "А–Я"], ["category", "Категории"]] as Array<[SortMode, string]>).map(([k, l]) => (
                                    <button key={k} className={prefs.sort === k ? "on" : ""} onClick={() => patch({ sort: k })}>{l}</button>
                                ))}
                            </div>
                            {filtersOn && (
                                <button className="rip-toggle rip-toggle--ghost"
                                    onClick={() => { setQuery(""); setCategory("all"); setOnlyFavorites(false); setOnlyRecent(false); }}>↺ Сброс</button>
                            )}
                        </div>

                        <div className="rip-status">
                            <span><b>{names.length}</b> показано</span>
                            {query && <span className="rip-status__q">по запросу «{query}»</span>}
                            <div className="rip-status__spacer" />
                            <span className="rip-status__keys">↑ ↓ ← → навигация · Enter выбрать · Esc закрыть</span>
                        </div>

                        <div className="rip-grid ent-scroll" ref={gridRef} data-theme={prefs.theme}
                            onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}>
                            {names.length === 0 ? (
                                <div className="rip-empty">
                                    <span>Ничего не найдено</span>
                                    {filtersOn && <button onClick={() => { setQuery(""); setCategory("all"); setOnlyFavorites(false); setOnlyRecent(false); }}>
                                        Показать все {REGISTRY_SIZE}
                                    </button>}
                                    {manual.trim() && (
                                        <button className="rip-empty__manual" onClick={() => apply(manual.trim())}>
                                            Использовать имя «{manual.trim()}»
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="rip-grid__canvas" style={{ height: rows * rowH }}>
                                    {slice.map(({ name, index, row, col }) => {
                                        const cat = categoryMeta(categoryOf(name));
                                        return (
                                            <button key={name}
                                                className={`rip-cell ${index === active ? "on" : ""} ${name === value ? "current" : ""}`}
                                                style={{
                                                    ["--c" as never]: `var(${cat.hue})`,
                                                    width: prefs.cell,
                                                    height: rowH - gap,
                                                    transform: `translate(${col * (prefs.cell + gap)}px, ${row * rowH}px)`,
                                                }}
                                                onMouseEnter={() => { setHovered(name); setActive(index); }}
                                                onMouseLeave={() => setHovered(null)}
                                                onClick={() => apply(name)}
                                                title={`${name} · ${cat.label}`}>
                                                <span className="rip-cell__glyph" style={{ width: prefs.cell * 0.44, height: prefs.cell * 0.44 }}>
                                                    {renderGlyph(name)}
                                                </span>
                                                {prefs.labels && <span className="rip-cell__label">{name}</span>}
                                                {favSet.has(name) && <span className="rip-cell__fav" aria-hidden="true">★</span>}
                                                <span className="rip-cell__star" role="button" tabIndex={-1}
                                                    aria-label={favSet.has(name) ? "Убрать из избранного" : "В избранное"}
                                                    onClick={(e) => { e.stopPropagation(); toggleFavorite(name); }}>
                                                    {favSet.has(name) ? "★" : "☆"}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </section>

                    <aside className="rip-detail" data-theme={prefs.theme}>
                        <div className="rip-detail__stage" style={{ minHeight: 148 }}>
                            <span style={{ width: prefs.preview, height: prefs.preview }}>{renderGlyph(previewName)}</span>
                        </div>
                        <div className="rip-detail__name">{previewName || "—"}</div>
                        <div className="rip-detail__cat" style={{ ["--c" as never]: `var(${previewCat.hue})` }}>{previewCat.label}</div>
                        <div className="rip-detail__tokens">
                            {tokensOf(previewName || "").map((t) => <code key={t}>{t}</code>)}
                        </div>
                        <div className="rip-detail__sizes">
                            {[14, 18, 24, 32].map((s) => (
                                <div key={s} className="rip-detail__size">
                                    <span style={{ width: s, height: s }}>{renderGlyph(previewName)}</span>
                                    <b>{s}</b>
                                </div>
                            ))}
                        </div>
                        <div className="rip-detail__actions">
                            <button className="rip-btn" onClick={() => { void navigator.clipboard?.writeText(previewName); }}>⧉ Имя</button>
                            <button className="rip-btn" onClick={() => toggleFavorite(previewName)}>
                                {favSet.has(previewName) ? "★ В избранном" : "☆ В избранное"}
                            </button>
                        </div>
                        <div className="rip-detail__manual">
                            <label>Точное имя из rui-icons</label>
                            <input value={manual} onChange={(e) => setManual(e.target.value)} spellCheck={false}
                                placeholder="ShieldCheck" />
                            {manual.trim() && !RUI_ICONS[manual.trim()] && (
                                <p className="rip-detail__warn">Имени нет в реестре — превью недоступно, значение сохранится как есть.</p>
                            )}
                        </div>
                        <button className="rip-btn rip-btn--primary" disabled={!previewName}
                            onClick={() => previewName && apply(previewName)}>
                            Применить иконку
                        </button>
                        {!REGISTRY_READY && (
                            <p className="rip-detail__warn">
                                Экспорты пакета: {REGISTRY_SOURCES.join(", ") || "нет"}. Проверьте index в src/web/rui-icons.
                            </p>
                        )}
                    </aside>
                </div>
            </div>
        </div>,
        document.body,
    );
};

/** Инлайн-триггер: показывает текущую иконку и открывает пикер. */
export const RuiIconField: FC<{
    value: string;
    onChange: (iconName: string) => void;
    placeholder?: string;
    invalid?: boolean;
    caption?: string;
}> = ({ value, onChange, placeholder = "Иконка не выбрана", invalid, caption }) => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" className={`rip-trigger ${!value ? "empty" : ""} ${invalid ? "bad" : ""}`}
                onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
                <span className="rip-trigger__glyph">{renderGlyph(value)}</span>
                <span className="rip-trigger__text">
                    {value ? <b>{value}</b> : <i>{placeholder}</i>}
                    {caption && <code>{caption}</code>}
                </span>
                <span className="rip-trigger__chev">▾</span>
            </button>
            <RuiIconPicker open={open} value={value} onPick={onChange} onClose={() => setOpen(false)} />
        </>
    );
};
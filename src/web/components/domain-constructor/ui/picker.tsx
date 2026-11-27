import {
    useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
    type FC,
} from "react";
import { createPortal } from "react-dom";
import { useEditorStore } from "../store/editor-store";

export interface PickerOption {
    value: string;
    label: string;
    glyph?: string;
    /** ИМЯ css-переменной: "--ent-blue" */
    hue?: string;
    badge?: string;
    hint?: string;
    group?: string;
    disabled?: boolean;
    /** Явное указание вместо автоопределения. */
    own?: boolean;
    origin?: "draft" | "model";
    kind?: "plain" | "join" | "transitive";
    depth?: number;
    chain?: string[];
    treeId?: string;
}

export interface TypeOption {
    value: string;
    label: string;
    glyph?: string;
    hue?: string;
    short?: string;
    hint?: string;
    details?: string;
    group?: string;
}

type ScopeFilter = "all" | "own";
type SortMode = "group" | "alpha";

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
const low = (v: unknown): string => str(v).trim().toLowerCase();
const hueVar = (hue?: string) => (hue ? `var(${hue})` : "var(--accent, #6366f1)");
const POP_W = 360;

const readPref = <T extends string>(key: string, fallback: T): T => {
    try { return (localStorage.getItem(key) as T) || fallback; } catch { return fallback; }
};
const writePref = (key: string, value: string) => {
    try { localStorage.setItem(key, value); } catch { /* приватный режим */ }
};

interface Enriched extends PickerOption {
    _own: boolean;
    _domain: string;
    _published: boolean;
    _kind: "plain" | "join" | "transitive";
    _depth: number;
    _chain: string[];
    _treeId: string;
    _group: string;
    _rank: number;
}

interface BaseProps {
    options: PickerOption[];
    value?: string | null;
    onPick: (value: string) => void;
    onClose: () => void;
    anchor: HTMLElement;
    title: string;
    actionMode?: boolean;
    showScope?: boolean;
}

const PickerPopover: FC<BaseProps> = ({
    options, value, onPick, onClose, anchor, title, actionMode, showScope = true,
}) => {
    const schema = useEditorStore((s: any) => s.schema);
    const modelIndex = useEditorStore((s: any) => s.modelIndex);
    const popRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const [q, setQ] = useState("");
    const [scope, setScope] = useState<ScopeFilter>(() => readPref("dc.picker.scope2", "own"));
    const [includePublished, setIncludePublished] = useState(() => readPref("dc.picker.published", "1") === "1");
    const [sort, setSort] = useState<SortMode>(() => readPref("dc.picker.sort", "group"));
    const [onlyTransitive, setOnlyTransitive] = useState(false);
    const [pos, setPos] = useState<{
        left: number; width: number; max: number; top: number | null; bottom: number | null;
    } | null>(null);

    const currentDomain = low(schema?.metadata?.id);

    /** Все известные домены — чтобы распознать группу, названную именем домена. */
    const knownDomains = useMemo(() => {
        const set = new Set<string>();
        if (currentDomain) set.add(currentDomain);
        for (const d of arr(modelIndex?.domains)) if (d?.id) set.add(low(d.id));
        for (const k of Object.keys(modelIndex?.entitiesByFqid ?? {})) set.add(low(k).split("/")[0]);
        for (const k of Object.keys(modelIndex?.schemasByDomain ?? {})) set.add(low(k));
        return set;
    }, [modelIndex, currentDomain]);

    const transitiveIndex = useMemo(() => {
        const map = new Map<string, { depth: number; treeId: string; chain: string[] }>();
        for (const t of arr(schema?.transitiveLinkages)) {
            const treeId = str(t?.id);
            const walk = (nodes: any[], depth: number, chain: string[]) => {
                for (const j of nodes) {
                    const id = str(j?.id);
                    const next = id ? [...chain, id] : chain;
                    if (id && !map.has(low(id))) map.set(low(id), { depth, treeId, chain: next });
                    walk(arr(j?.joins), depth + 1, next);
                }
            };
            walk(arr(t?.joins), 1, []);
        }
        return map;
    }, [schema]);

    const sourceJoinIds = useMemo(() => {
        const set = new Set<string>();
        for (const v of arr(schema?.views)) {
            for (const j of arr(v?.source?.joins)) if (j?.id) set.add(low(j.id));
        }
        return set;
    }, [schema]);

    const enriched = useMemo<Enriched[]>(() => options.map((o) => {
        const v = str(o.value);
        const g = str(o.group);
        const gl = low(g);

        // ── Ось 1: кому принадлежит элемент ──
        let domain = "";
        if (v.includes("/")) domain = low(v.split("/")[0]);
        else if (knownDomains.has(gl)) domain = gl;
        else if (/^внешн/.test(gl)) domain = gl.replace(/^внешние\s*·?\s*/, "") || "external";

        const _own = o.own !== undefined
            ? o.own
            : domain
                ? domain === currentDomain
                : !/друг(их|ого)\s+домен/.test(gl);
        const _domain = domain || (_own ? currentDomain : "");

        // ── Ось 2: черновик или только опубликованная модель ──
        const _published = o.origin ? o.origin === "model" : /модель|инсталляц/i.test(g);

        const tr = transitiveIndex.get(low(v));
        const _kind: Enriched["_kind"] = o.kind
            ?? (tr ? "transitive" : sourceJoinIds.has(low(v)) ? "join" : "plain");
        const _depth = o.depth ?? tr?.depth ?? 0;
        const _chain = o.chain ?? tr?.chain ?? [];
        const _treeId = o.treeId ?? tr?.treeId ?? "";

        const _group = _kind === "transitive"
            ? "Транзитивные связи"
            : g || (_own ? "Текущий домен" : "Внешние домены");

        const _rank = _kind === "transitive" ? 1 : _own ? 0 : 2;
        return { ...o, _own, _domain, _published, _kind, _depth, _chain, _treeId, _group, _rank };
    }), [options, currentDomain, knownDomains, transitiveIndex, sourceJoinIds]);

    const counts = useMemo(() => ({
        all: enriched.length,
        own: enriched.filter((o) => o._own).length,
        foreign: enriched.filter((o) => !o._own).length,
        published: enriched.filter((o) => o._published).length,
        transitive: enriched.filter((o) => o._kind === "transitive").length,
    }), [enriched]);

    const passesScope = (o: Enriched) => scope === "all" || o._own;
    const passesOrigin = (o: Enriched) => includePublished || !o._published;

    const filtered = useMemo(() => {
        const s = low(q);
        let list = enriched.filter((o) => {
            if (!passesScope(o)) return false;
            if (!passesOrigin(o)) return false;
            if (onlyTransitive && o._kind !== "transitive") return false;
            if (!s) return true;
            return low(o.label).includes(s) || low(o.value).includes(s)
                || low(o.hint).includes(s) || low(o._treeId).includes(s);
        });
        const sel = enriched.find((o) => o.value === value);
        if (sel && !list.some((o) => o.value === sel.value)) {
            list = [{ ...sel, _group: "Выбрано (вне фильтра)", _rank: -1 }, ...list];
        }
        if (sort === "alpha") return [...list].sort((a, b) => a.label.localeCompare(b.label, "ru"));
        return [...list].sort((a, b) => a._rank - b._rank
            || a._group.localeCompare(b._group, "ru")
            || a._depth - b._depth
            || a.label.localeCompare(b.label, "ru"));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enriched, q, scope, includePublished, onlyTransitive, sort, value]);

    const hidden = useMemo(() => ({
        foreign: scope === "own" ? counts.foreign : 0,
        published: !includePublished
            ? enriched.filter((o) => o._published && passesScope(o)).length : 0,
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [scope, includePublished, counts.foreign, enriched]);

    const [active, setActive] = useState(() => {
        const i = filtered.findIndex((o) => o.value === value);
        return i >= 0 ? i : 0;
    });
    useEffect(() => { setActive(0); }, [q, scope, includePublished, onlyTransitive, sort]);

    const place = useCallback(() => {
        const r = anchor.getBoundingClientRect();
        const width = Math.max(POP_W, r.width);
        const below = window.innerHeight - r.bottom - 14;
        const above = r.top - 14;
        const up = below < 320 && above > below;
        const max = Math.min(470, Math.max(210, up ? above : below));
        const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
        setPos(up
            ? { left, width, max, top: null, bottom: window.innerHeight - r.top + 6 }
            : { left, width, max, top: r.bottom + 6, bottom: null });
    }, [anchor]);

    useLayoutEffect(place, [place]);
    useEffect(() => {
        const onMove = () => place();
        const onDown = (e: MouseEvent) => {
            const t = e.target as Node;
            if (popRef.current?.contains(t) || anchor.contains(t)) return;
            onClose();
        };
        window.addEventListener("scroll", onMove, true);
        window.addEventListener("resize", onMove);
        document.addEventListener("mousedown", onDown, true);
        return () => {
            window.removeEventListener("scroll", onMove, true);
            window.removeEventListener("resize", onMove);
            document.removeEventListener("mousedown", onDown, true);
        };
    }, [place, onClose, anchor]);

    useEffect(() => {
        listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }, [active]);

    const move = (d: number) => {
        if (!filtered.length) return;
        let i = active;
        for (let n = 0; n < filtered.length; n++) {
            i = (i + d + filtered.length) % filtered.length;
            if (!filtered[i].disabled) break;
        }
        setActive(i);
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
        else if (e.key === "Home") { e.preventDefault(); setActive(0); }
        else if (e.key === "End") { e.preventDefault(); setActive(filtered.length - 1); }
        else if (e.key === "Enter") {
            e.preventDefault();
            const o = filtered[active];
            if (o && !o.disabled) onPick(o.value);
        } else if (e.key === "Escape") { e.preventDefault(); onClose(); }
    };

    const setScopePersist = (s: ScopeFilter) => { setScope(s); writePref("dc.picker.scope2", s); };
    const setPublishedPersist = (v: boolean) => {
        setIncludePublished(v); writePref("dc.picker.published", v ? "1" : "0");
    };
    const setSortPersist = (s: SortMode) => { setSort(s); writePref("dc.picker.sort", s); };
    const resetAll = () => {
        setQ(""); setScopePersist("all"); setPublishedPersist(true); setOnlyTransitive(false);
    };
    const filtersActive = scope !== "all" || !includePublished || onlyTransitive || !!q;

    const cur = filtered[active];
    const desc = cur
        ? (cur._kind === "transitive"
            ? `${cur._chain.join(" → ")}${cur._treeId ? ` · дерево ${cur._treeId}` : ""}${cur.hint ? ` · ${cur.hint}` : ""}`
            : str(cur.hint))
        : "";

    let lastGroup = "";

    return createPortal(
        <div
            className="dc-picker"
            ref={popRef}
            style={pos ? {
                left: pos.left, width: pos.width, maxHeight: pos.max,
                ...(pos.top !== null ? { top: pos.top } : { bottom: pos.bottom as number }),
            } : { visibility: "hidden" }}
            onKeyDown={onKeyDown}
            role="dialog"
            aria-label={title}
        >
            <div className="dc-picker__head">
                <span className="dc-picker__title">{title}</span>
                <span className="dc-picker__count">
                    {filtered.length}{filtered.length !== counts.all ? ` / ${counts.all}` : ""}
                </span>
                <button className="dc-picker__x" onClick={onClose} aria-label="Закрыть">×</button>
            </div>

            <div className="dc-picker__tools">
                <input
                    autoFocus className="dc-picker__search" value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Поиск по названию, ID или дереву…"
                />

                {showScope && (
                    <div className="dc-seg" role="group" aria-label="Владение доменом">
                        <button
                            className="dc-seg__btn"
                            data-on={scope === "own" || undefined}
                            onClick={() => setScopePersist("own")}
                            title={`Только элементы домена ${currentDomain || "схемы"} — ${counts.own}`}
                        >Только свой домен<i>{counts.own}</i></button>
                        <button
                            className="dc-seg__btn"
                            data-on={scope === "all" || undefined}
                            onClick={() => setScopePersist("all")}
                            title={`Включая элементы других доменов — ${counts.all}`}
                        >Все домены<i>{counts.all}</i></button>
                    </div>
                )}

                {showScope && counts.published > 0 && (
                    <button
                        className="dc-chip dc-chip--cyan"
                        data-on={includePublished || undefined}
                        onClick={() => setPublishedPersist(!includePublished)}
                        title="Элементы, которые есть в опубликованной модели, но отсутствуют в черновике схемы"
                    >Опубликованные<i>{counts.published}</i></button>
                )}

                {counts.transitive > 0 && (
                    <button
                        className="dc-chip dc-chip--violet"
                        data-on={onlyTransitive || undefined}
                        onClick={() => setOnlyTransitive((v) => !v)}
                        title="Показать только звенья транзитивных связей"
                    >↳ Транзитивные<i>{counts.transitive}</i></button>
                )}

                <button
                    className="dc-chip"
                    data-on={sort === "alpha" || undefined}
                    onClick={() => setSortPersist(sort === "alpha" ? "group" : "alpha")}
                    title="Порядок сортировки"
                >{sort === "alpha" ? "А–Я" : "По группам"}</button>

                {filtersActive && (
                    <button className="dc-chip dc-chip--ghost" onClick={resetAll} title="Сбросить фильтры">↺</button>
                )}
            </div>

            {(hidden.foreign > 0 || hidden.published > 0) && (
                <div className="dc-picker__hidden">
                    <span>Скрыто:</span>
                    {hidden.foreign > 0 && (
                        <button className="dc-picker__unhide" onClick={() => setScopePersist("all")}>
                            {hidden.foreign} чужих доменов
                        </button>
                    )}
                    {hidden.published > 0 && (
                        <button className="dc-picker__unhide" onClick={() => setPublishedPersist(true)}>
                            {hidden.published} опубликованных
                        </button>
                    )}
                </div>
            )}

            <div className="dc-picker__list" ref={listRef} role="listbox">
                {filtered.map((o, i) => {
                    const header = sort === "group" && o._group !== lastGroup ? o._group : null;
                    if (sort === "group") lastGroup = o._group;
                    return (
                        <div key={`${o.value}:${i}`}>
                            {header && (
                                <div className="dc-picker__group" data-transitive={o._kind === "transitive" || undefined}>
                                    {o._kind === "transitive" ? "↳ " : ""}{header}
                                </div>
                            )}
                            <button
                                type="button" data-idx={i} role="option"
                                aria-selected={o.value === value}
                                disabled={o.disabled}
                                className="dc-picker__row"
                                data-active={i === active || undefined}
                                data-selected={(!actionMode && o.value === value) || undefined}
                                data-kind={o._kind}
                                data-foreign={!o._own || undefined}
                                style={{ ["--row-hue" as never]: hueVar(o.hue ?? (o._kind === "transitive" ? "--ent-violet" : undefined)) }}
                                onMouseEnter={() => setActive(i)}
                                onClick={() => onPick(o.value)}
                            >
                                <span className="dc-picker__glyph">{o.glyph ?? (o._kind === "transitive" ? "↳" : "▫")}</span>
                                <span className="dc-picker__main">
                                    <span className="dc-picker__label">{o.label}</span>
                                    <code className="dc-picker__id">{o.value}</code>
                                </span>
                                {o._kind === "transitive" && <span className="dc-picker__depth">↳{o._depth}</span>}
                                {o._kind === "join" && <span className="dc-picker__tag">join</span>}
                                {!o._own && (
                                    <span className="dc-picker__tag dc-picker__tag--ext" title={o._domain}>
                                        ↗ {o._domain && o._domain !== "external" ? o._domain.split(".").slice(-2).join(".") : "домен"}
                                    </span>
                                )}
                                {o._published && <span className="dc-picker__tag dc-picker__tag--model">опубл.</span>}
                                {o.badge && <span className="dc-picker__badge">{o.badge}</span>}
                                {!actionMode && o.value === value && <span className="dc-picker__check">✓</span>}
                            </button>
                        </div>
                    );
                })}
                {!filtered.length && (
                    <div className="dc-picker__empty">
                        <span>Ничего не найдено</span>
                        {filtersActive && (
                            <button className="dc-picker__reset" onClick={resetAll}>
                                Показать все {counts.all}
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div className="dc-picker__desc" data-empty={!desc || undefined}>
                {desc || "Стрелки ↑ ↓ — выбор, Enter — применить, Esc — закрыть"}
            </div>
        </div>,
        document.body,
    );
};

export const TypePicker: FC<{
    value: string;
    types: readonly TypeOption[];
    onChange: (v: string) => void;
    title?: string;
    disabled?: boolean;
    invalid?: boolean;
    className?: string;
}> = ({ value, types, onChange, title = "Тип", disabled, invalid, className }) => {
    const ref = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const cur = types.find((t) => t.value === value);
    return (
        <>
            <button
                ref={ref} type="button" disabled={disabled}
                className={`dc-trigger ${className ?? ""}`}
                data-invalid={invalid || undefined}
                data-open={open || undefined}
                style={{ ["--row-hue" as never]: hueVar(cur?.hue) }}
                onClick={() => setOpen((v) => !v)}
                aria-haspopup="listbox" aria-expanded={open}
                title={cur?.hint}
            >
                <span className="dc-trigger__glyph">{cur?.glyph ?? "▫"}</span>
                <span className="dc-trigger__text">
                    <span className="dc-trigger__label">{cur?.label ?? "Не выбрано"}</span>
                    <code className="dc-trigger__sub">{cur ? cur.value : "тип не задан"}</code>
                </span>
                <span className="dc-trigger__chev">▾</span>
            </button>
            {open && ref.current && (
                <PickerPopover
                    anchor={ref.current} value={value} title={title} showScope={false}
                    options={types.map((t) => ({
                        value: t.value, label: t.label, glyph: t.glyph, hue: t.hue,
                        badge: t.short, hint: t.details || t.hint, group: t.group,
                    }))}
                    onPick={(v) => { onChange(v); setOpen(false); }}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
};

export const AddTypeMenu: FC<{
    types: readonly TypeOption[];
    title: string;
    onPick: (v: string) => void;
    disabled?: boolean;
    label?: string;
}> = ({ types, title, onPick, disabled, label }) => {
    const ref = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                ref={ref} type="button" disabled={disabled}
                className="dc-add" data-open={open || undefined} title={title}
                onClick={() => setOpen((v) => !v)}
            >
                <span>＋</span>{label && <span className="dc-add__label">{label}</span>}
                <span className="dc-add__chev">▾</span>
            </button>
            {open && ref.current && (
                <PickerPopover
                    anchor={ref.current} title={title} actionMode showScope={false}
                    options={types.map((t) => ({
                        value: t.value, label: t.label, glyph: t.glyph, hue: t.hue,
                        badge: t.short, hint: t.details || t.hint, group: t.group,
                    }))}
                    onPick={(v) => { setOpen(false); onPick(v); }}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
};

export const RefPicker: FC<{
    value: string;
    options: PickerOption[];
    onChange: (v: string) => void;
    glyph?: string;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    emptyHint?: string;
    title?: string;
    className?: string;
    allowClear?: boolean;
}> = ({
    value, options, onChange, glyph = "▫", placeholder = "Не выбрано",
    disabled, invalid, emptyHint, title, className, allowClear = true,
}) => {
        const ref = useRef<HTMLButtonElement>(null);
        const [open, setOpen] = useState(false);
        const cur = options.find((o) => o.value === value);
        const empty = !value;
        const orphan = !empty && !cur;

        const opts: PickerOption[] = allowClear && value
            ? [{ value: "", label: "— очистить —", glyph: "∅", hint: emptyHint ?? "Убрать ссылку", group: "", own: true }, ...options]
            : options;

        return (
            <>
                <button
                    ref={ref} type="button" disabled={disabled}
                    className={`dc-trigger dc-trigger--ref ${className ?? ""}`}
                    data-empty={empty || undefined}
                    data-orphan={orphan || undefined}
                    data-invalid={invalid || undefined}
                    data-open={open || undefined}
                    onClick={() => setOpen((v) => !v)}
                    aria-haspopup="listbox" aria-expanded={open}
                    title={orphan ? `Ссылка «${value}» не найдена в списке` : cur?.hint || (empty ? placeholder : value)}
                >
                    <span className="dc-trigger__glyph">{cur?.glyph ?? glyph}</span>
                    <span className="dc-trigger__text">
                        {empty ? (
                            <span className="dc-trigger__placeholder">{placeholder}</span>
                        ) : (
                            <>
                                <span className="dc-trigger__label">{cur?.label ?? value}</span>
                                <code className="dc-trigger__sub">{cur ? cur.value : "ссылка вне списка"}</code>
                            </>
                        )}
                    </span>
                    {cur?.badge && <span className="dc-trigger__badge">{cur.badge}</span>}
                    {orphan && <span className="dc-trigger__warn">!</span>}
                    <span className="dc-trigger__chev">▾</span>
                </button>
                {open && ref.current && (
                    <PickerPopover
                        anchor={ref.current} options={opts} value={value}
                        title={title ?? placeholder}
                        onPick={(v) => { onChange(v); setOpen(false); }}
                        onClose={() => setOpen(false)}
                    />
                )}
            </>
        );
    };
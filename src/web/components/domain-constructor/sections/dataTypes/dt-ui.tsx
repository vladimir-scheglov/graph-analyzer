import {
    useCallback, useEffect, useMemo, useRef, useState,
    type FC, type ReactNode,
} from "react";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { RefPicker } from "../../ui/picker";
import { cx, memberState, PublishedInfo, str, type DtRecord, type DtValidation } from "./dt-model";
import { PALETTE, parseLines, restore, snapshot, type Scheme, type Snapshot } from "./dt-handlers";

/* ═══════════ раскладка ═══════════ */

export const Spacer: FC = () => <span className="ent-toolbar__spacer" />;

export const Toolbar: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <div className={cx("ent-toolbar", className)}>{children}</div>
);

export const Block: FC<{
    title: string;
    hint?: string;
    extra?: ReactNode;
    tone?: string;
    children: ReactNode;
}> = ({ title, hint, extra, tone, children }) => (
    <section className="ent-formsec" style={tone ? { ["--sec-hue" as never]: `var(${tone})` } : undefined}>
        <div className="ent-formsec__head">
            <span className="ent-formsec__title">{title}</span>
            {hint && <span className="ent-formsec__hint">{hint}</span>}
            {extra && <><span className="ent-toolbar__spacer" /><div className="ent-formsec__extra">{extra}</div></>}
        </div>
        <div className="ent-formsec__body">{children}</div>
    </section>
);

export const Field: FC<{ label: string; help?: string; wide?: boolean; children: ReactNode }> = ({ label, help, wide, children }) => (
    <label className={cx("ent-field", wide && "ent-field--full")} title={help}>
        <span className="ent-label">{label}</span>
        {children}
        {help && <span className="ent-hint">{help}</span>}
    </label>
);

export const Pill: FC<{ tone?: "neutral" | "ok" | "warn" | "bad" | "info"; title?: string; children: ReactNode }> = ({ tone = "neutral", title, children }) => {
    const mod = tone === "ok" ? "ent-pill--success" : tone === "warn" ? "ent-pill--warn"
        : tone === "bad" ? "ent-pill--danger" : tone === "info" ? "ent-pill--kind" : "";
    return <span className={cx("ent-pill", mod)} title={title}>{children}</span>;
};

/**
 * Бейдж элемента относительно опубликованной модели.
 * Когда состав опубликованной версии не передан, бейдж не показывается:
 * утверждать «новый» без данных нельзя, а «?» на каждой строке — шум.
 * Опубликованность самого типа видна в шапке детали.
 */
export const MemberBadge: FC<{
    info: PublishedInfo;
    id: string;
    newLabel: string;
    noun: string;
}> = ({ info, id, newLabel, noun }) => {
    const state = memberState(info, id);
    if (state === "published") {
        return (
            <Pill tone="info" title={`${noun} есть в опубликованной модели: удаление, переименование и смена порядка несовместимы`}>
                опубл.
            </Pill>
        );
    }
    if (state === "new") {
        return (
            <Pill tone="ok" title={`${noun} нет в опубликованной модели — добавление безопасно`}>
                {newLabel}
            </Pill>
        );
    }
    return null;
};

export const Empty: FC<{ icon?: string; title: string; hint?: string; action?: ReactNode }> = ({ icon = "∘", title, hint, action }) => (
    <div className="ent-empty">
        <div className="ent-empty__icon">{icon}</div>
        <div className="ent-empty__title">{title}</div>
        {hint && <div className="ent-empty__hint">{hint}</div>}
        {action}
    </div>
);

export const Seg: FC<{
    active: string;
    onChange: (key: string) => void;
    tabs: Array<{ key: string; label: string; count?: number | null; title?: string; dot?: boolean }>;
    className?: string;
}> = ({ active, onChange, tabs, className }) => (
    <div className={cx("ent-seg", className)} role="group">
        {tabs.map((t) => (
            <button key={t.key} type="button" title={t.title}
                className={cx("ent-seg__btn", active === t.key && "ent-seg__btn--on")}
                onClick={() => onChange(t.key)}>
                {t.label}
                {t.count !== undefined && t.count !== null && <span className="ent-seg__n">{t.count}</span>}
                {t.dot && <span className="ent-seg__dot" />}
            </button>
        ))}
    </div>
);

export const Chip: FC<{ on?: boolean; onClick: () => void; title?: string; children: ReactNode; hue?: string }> = ({ on, onClick, title, children, hue }) => (
    <button type="button" className={cx("ent-minichip", on && "ent-minichip--on")} title={title} onClick={onClick}
        style={hue ? { ["--chip-hue" as never]: hue } : undefined}>
        {children}
    </button>
);

export const Toggle: FC<{ checked: boolean; onChange: (v: boolean) => void; small?: boolean; disabled?: boolean; title?: string }> = ({ checked, onChange, small, disabled, title }) => (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} title={title}
        className={cx("ent-switch", small && "ent-switch--sm", checked && "ent-switch--on")}
        onClick={() => onChange(!checked)}>
        <span className="ent-switch__track"><span className="ent-switch__knob" /></span>
    </button>
);

/* ═══════════ выбор элемента — общий пикер проекта ═══════════ */

export interface PickOption { value: string; label: string; hint?: string; group?: string; badge?: string }

export const Picker: FC<{
    value: string;
    options: PickOption[];
    glyph?: string;
    placeholder?: string;
    title?: string;
    invalid?: boolean;
    allowClear?: boolean;
    onChange: (v: string) => void;
}> = ({ value, options, glyph = "◈", placeholder = "Выберите…", title, invalid, allowClear, onChange }) => (
    <span className="dt-pickwrap">
        <RefPicker value={value} options={options} glyph={glyph} placeholder={placeholder}
            title={title} invalid={invalid} allowClear={allowClear} onChange={onChange} />
    </span>
);

/* ═══════════ ввод ═══════════ */

export const Inline: FC<{
    value: string;
    placeholder?: string;
    mono?: boolean;
    disabled?: boolean;
    validate?: (v: string) => string | null;
    onCommit: (v: string) => void;
}> = ({ value, placeholder, mono, disabled, validate, onCommit }) => {
    const [draft, setDraft] = useState(value);
    const [err, setErr] = useState<string | null>(null);
    useEffect(() => { setDraft(value); setErr(null); }, [value]);
    const commit = () => {
        if (draft === value) { setErr(null); return; }
        const e = validate?.(draft) ?? null;
        if (e) { setErr(e); return; }
        setErr(null);
        onCommit(draft);
    };
    return (
        <span className={cx("dt-inlinewrap", err && "dt-inlinewrap--err")} title={err ?? undefined}>
            <input className={cx("ent-inline", mono && "ent-inline--mono", err && "ent-inline--error")}
                value={draft} placeholder={placeholder} disabled={disabled}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") { e.preventDefault(); commit(); (e.target as HTMLInputElement).blur(); }
                    if (e.key === "Escape") { setDraft(value); setErr(null); (e.target as HTMLInputElement).blur(); }
                }} />
            {err && <em className="dt-inlinewrap__err">{err}</em>}
        </span>
    );
};

export const NumInline: FC<{
    value: number | undefined;
    placeholder?: string;
    min?: number;
    max?: number;
    onCommit: (v: number | undefined) => void;
}> = ({ value, placeholder, min, max, onCommit }) => {
    const [draft, setDraft] = useState(value === undefined ? "" : String(value));
    useEffect(() => { setDraft(value === undefined ? "" : String(value)); }, [value]);
    const commit = () => {
        if (!draft.trim()) { onCommit(undefined); return; }
        const n = Number(draft);
        if (!Number.isFinite(n)) { setDraft(value === undefined ? "" : String(value)); return; }
        onCommit(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Math.trunc(n))));
    };
    return (
        <input className="ent-inline ent-inline--num" type="number" value={draft}
            placeholder={placeholder} min={min} max={max}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") { e.preventDefault(); commit(); (e.target as HTMLInputElement).blur(); }
                if (e.key === "Escape") { setDraft(value === undefined ? "" : String(value)); (e.target as HTMLInputElement).blur(); }
            }} />
    );
};

export const Find: FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({ value, onChange, placeholder }) => (
    <span className="dt-find">
        <span className="dt-find__icon" aria-hidden="true">⌕</span>
        <input className="ent-inline" value={value} placeholder={placeholder ?? "Поиск по ID и названию…"}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onChange(""); }} />
        {value && <button className="dt-find__x" onClick={() => onChange("")} aria-label="Очистить">×</button>}
    </span>
);

/* ═══════════ цвет ═══════════ */

export const ColorCell: FC<{ value: string; onChange: (c: string | undefined) => void }> = ({ value, onChange }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", onDown, true);
        document.addEventListener("keydown", onKey);
        return () => { document.removeEventListener("mousedown", onDown, true); document.removeEventListener("keydown", onKey); };
    }, [open]);
    return (
        <div className="dt-colorcell" ref={ref}>
            <button type="button" className="dt-swatch" title={value || "Цвет не задан"}
                style={{ background: value || "transparent" }} onClick={() => setOpen((v) => !v)}>
                {!value && <span className="dt-swatch__none">∅</span>}
            </button>
            {open && (
                <div className="dt-colorpop">
                    <div className="dt-colorpop__grid">
                        {PALETTE.map((c) => (
                            <button key={c} type="button" title={c}
                                className={cx("dt-colorpop__cell", value.toUpperCase() === c && "on")}
                                style={{ background: c }}
                                onClick={() => { onChange(c); setOpen(false); }} />
                        ))}
                    </div>
                    <div className="dt-colorpop__foot">
                        <input type="color" className="dt-native" value={value || "#6366f1"}
                            onChange={(e) => onChange(e.target.value)} title="Произвольный цвет" />
                        <button className="ent-btn ent-btn--sm" onClick={() => { onChange(undefined); setOpen(false); }}>Убрать</button>
                    </div>
                </div>
            )}
        </div>
    );
};

/** Палитра автоцветов — компактный выбор с превью градиента, без ID и доменов. */
export const PaletteTool: FC<{
    scheme: Scheme;
    onScheme: (s: Scheme) => void;
    onApply: () => void;
    schemes: Array<{ key: string; label: string; stops?: string[] }>;
    disabled?: boolean;
}> = ({ scheme, onScheme, onApply, schemes, disabled }) => (
    <div className="dt-palette">
        <MiniPicker value={scheme} glyph="🎨" title="Палитра автоцветов"
            options={schemes.map((s) => ({ value: s.key, label: s.label, ramp: s.stops }))}
            onChange={(v) => onScheme(v as Scheme)} />
        <button className="ent-btn ent-btn--sm dt-palette__apply" onClick={onApply} disabled={disabled}
            title="Раскрасить все элементы по выбранной палитре">🎨 Раскрасить</button>
    </div>
);

/* ═══════════ замечания ═══════════ */

export const IssueMark: FC<{ issues: Array<{ severity: string; message: string }> }> = ({ issues }) => {
    if (!issues.length) return <span className="dt-mark dt-mark--none" />;
    const bad = issues.some((i) => i.severity === "error");
    return (
        <span className={cx("dt-mark", bad ? "dt-mark--bad" : "dt-mark--warn")}
            title={issues.map((i) => i.message).join("\n")}>
            {bad ? "✕" : "⚠"}
        </span>
    );
};

/* ═══════════ перетаскивание ═══════════ */

export function useRowDrag(onMove: (from: number, to: number) => void, enabled: boolean) {
    const [drag, setDrag] = useState<number | null>(null);
    const [over, setOver] = useState<number | null>(null);
    return {
        rowClass: (i: number) => cx("ent-row", drag === i && "dt-row--drag", over === i && drag !== null && drag !== i && "dt-row--over"),
        rowProps: (i: number) => enabled ? {
            onDragOver: (e: React.DragEvent) => { if (drag === null) return; e.preventDefault(); setOver(i); },
            onDragLeave: () => setOver((o) => (o === i ? null : o)),
            onDrop: (e: React.DragEvent) => {
                e.preventDefault();
                if (drag !== null && drag !== i) onMove(drag, i);
                setDrag(null); setOver(null);
            },
        } : {},
        handleProps: (i: number) => enabled ? {
            draggable: true,
            onDragStart: (e: React.DragEvent) => { e.dataTransfer.effectAllowed = "move"; setDrag(i); },
            onDragEnd: () => { setDrag(null); setOver(null); },
        } : {},
    };
}

export function useItemFocus() {
    const refs = useRef(new Map<string, HTMLElement>());
    const [flash, setFlash] = useState<string | null>(null);
    const register = useCallback((id: string) => (el: HTMLElement | null) => {
        if (el) refs.current.set(id, el); else refs.current.delete(id);
    }, []);
    const focus = useCallback((id: string) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const el = refs.current.get(id);
            if (!el) return;
            el.scrollIntoView({ block: "nearest", behavior: "smooth" });
            setFlash(id);
            window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1200);
        }));
    }, []);
    return { register, focus, flash };
}

/* ═══════════ отмена ═══════════ */

export function useUndo(dtId: string) {
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);
    const [pending, setPending] = useState<{ label: string; snaps: Snapshot[]; key: number } | null>(null);
    const seq = useRef(0);

    const run = useCallback((label: string, fn: () => void) => {
        const snaps = snapshot(doc, dtId);
        fn();
        const key = ++seq.current;
        setPending({ label, snaps, key });
        window.setTimeout(() => setPending((p) => (p?.key === key ? null : p)), 9000);
    }, [doc, dtId]);

    const undo = useCallback(() => {
        if (!pending) return;
        commit((d) => { restore(d, pending.snaps); });
        setPending(null);
        toast.success("Действие отменено");
    }, [pending, commit]);

    const node = pending ? (
        <button className="ent-btn ent-btn--sm dt-undobtn" onClick={undo}>↶ Отменить: {pending.label}</button>
    ) : null;

    return { run, node, active: !!pending };
}

/* ═══════════ массовое добавление ═══════════ */

export const BulkDialog: FC<{
    open: boolean;
    title: string;
    unit: string;
    existing: string[];
    onCancel: () => void;
    onApply: (rows: Array<{ id: string; name: string }>) => void;
}> = ({ open, title, unit, existing, onCancel, onApply }) => {
    const [text, setText] = useState("");
    const rows = useMemo(() => parseLines(text, existing), [text, existing]);
    useEffect(() => { if (!open) setText(""); }, [open]);
    if (!open) return null;
    return (
        <div className="dt-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
            <div className="dt-dialog" onMouseDown={(e) => e.stopPropagation()}>
                <h3 className="dt-dialog__title">{title}</h3>
                <div className="dt-dialog__body">
                    <p className="ent-hint">
                        По одной записи на строку: <code>id: Название</code>, <code>id Название</code>,
                        просто <code>Название</code> (ID транслитерируется) или <code>id</code>.
                        Строки с <code>#</code> игнорируются.
                    </p>
                    <textarea className="ent-textarea" rows={9} autoFocus value={text}
                        placeholder={"new: Новый\ninProgress: В работе\nclosed: Закрыт"}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => e.stopPropagation()} />
                    {rows.length > 0 && (
                        <div className="dt-preview">
                            <div className="dt-preview__head">Будет добавлено {rows.length} {unit}</div>
                            <div className="dt-preview__list ent-scroll">
                                {rows.map((r, i) => (
                                    <div key={i} className="dt-preview__row"><code>{r.id}</code><span>{r.name}</span></div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
                <div className="dt-dialog__foot">
                    <button className="ent-btn" onClick={onCancel}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!rows.length} onClick={() => onApply(rows)}>
                        Добавить {rows.length || ""}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ═══════════ настройки вида ═══════════ */

export interface EditorPrefs {
    matrix: boolean;
    scheme: Scheme;
}

const PREF_KEY = "dc.dataTypes.editor";
const PREF_DEF: EditorPrefs = { matrix: true, scheme: "traffic" };

export function useEditorPrefs() {
    const [prefs, setPrefs] = useState<EditorPrefs>(() => {
        try {
            const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
            return {
                matrix: p.matrix !== false,
                scheme: ["traffic", "ocean", "sunset", "forest", "violet", "mono"].includes(p.scheme) ? p.scheme : "traffic",
            };
        } catch { return PREF_DEF; }
    });
    const patch = useCallback((p: Partial<EditorPrefs>) => setPrefs((prev) => {
        const next = { ...prev, ...p };
        try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* приватный режим */ }
        return next;
    }), []);
    const reset = useCallback(() => {
        setPrefs(PREF_DEF);
        try { localStorage.setItem(PREF_KEY, JSON.stringify(PREF_DEF)); } catch { /* noop */ }
    }, []);
    return { prefs, patch, reset };
}

export interface EditorProps {
    record: DtRecord;
    validation: DtValidation;
    prefs: EditorPrefs;
    patch: (p: Partial<EditorPrefs>) => void;
    /** статус типа и его элементов относительно опубликованной модели */
    published: PublishedInfo;
}

export interface MiniOption {
    value: string;
    label: string;
    hue?: string;
    glyph?: string;
    ramp?: string[];
}

/** Компактный выбор из плоского списка: без поиска, без доменов, без ID. */
export const MiniPicker: FC<{
    value: string;
    options: MiniOption[];
    placeholder?: string;
    glyph?: string;
    invalid?: boolean;
    allowClear?: boolean;
    title?: string;
    onChange: (v: string) => void;
}> = ({ value, options, placeholder = "Выберите…", glyph, invalid, allowClear, title, onChange }) => {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const boxRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const current = options.find((o) => o.value === value) ?? null;

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener("mousedown", onDown, true);
        return () => document.removeEventListener("mousedown", onDown, true);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const i = Math.max(0, options.findIndex((o) => o.value === value));
        setActive(i);
    }, [open, options, value]);

    useEffect(() => {
        if (!open) return;
        listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }, [active, open]);

    const pick = (v: string) => { onChange(v); setOpen(false); };

    return (
        <div className="dt-mini" ref={boxRef}>
            <button type="button" title={title}
                className={cx("dt-mini__trigger", open && "on", invalid && "dt-mini__trigger--err", !current && "dt-mini__trigger--empty")}
                aria-haspopup="listbox" aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); }
                }}>
                {current?.ramp
                    ? <span className="dt-mini__ramp" style={{ background: `linear-gradient(90deg, ${current.ramp.join(", ")})` }} />
                    : current?.hue
                        ? <span className="dt-mini__dot" style={{ background: current.hue }} />
                        : <span className="dt-mini__glyph">{current?.glyph ?? glyph ?? "◈"}</span>}
                <span className="dt-mini__label">{current?.label ?? placeholder}</span>
                <span className="dt-mini__caret" aria-hidden="true">▾</span>
            </button>
            {open && (
                <div className="dt-mini__pop" role="listbox"
                    onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
                        if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % options.length); }
                        if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i - 1 + options.length) % options.length); }
                        if (e.key === "Enter") { e.preventDefault(); if (options[active]) pick(options[active].value); }
                    }}
                    tabIndex={-1}
                    ref={listRef as any}>
                    {allowClear && (
                        <button type="button" className="dt-mini__row dt-mini__row--clear" onClick={() => pick("")}>
                            <span className="dt-mini__glyph">∅</span>
                            <span className="dt-mini__text">Не задано</span>
                        </button>
                    )}
                    {options.map((o, i) => (
                        <button key={o.value} type="button" data-i={i} role="option" aria-selected={o.value === value}
                            className={cx("dt-mini__row", i === active && "on", o.value === value && "sel")}
                            onMouseEnter={() => setActive(i)}
                            onClick={() => pick(o.value)}>
                            {o.ramp
                                ? <span className="dt-mini__ramp" style={{ background: `linear-gradient(90deg, ${o.ramp.join(", ")})` }} />
                                : o.hue
                                    ? <span className="dt-mini__dot" style={{ background: o.hue }} />
                                    : <span className="dt-mini__glyph">{o.glyph ?? glyph ?? "◈"}</span>}
                            <span className="dt-mini__text">{o.label}</span>
                            {o.value === value && <span className="dt-mini__check">✓</span>}
                        </button>
                    ))}
                    {!options.length && <div className="dt-mini__void">Нет вариантов</div>}
                </div>
            )}
        </div>
    );
};

export { str };
export type { DtRecord, DtValidation };
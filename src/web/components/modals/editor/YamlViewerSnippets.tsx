import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { MIcon } from "../../common/MIcon";
import {
    detectSnippetContext,
    prepareSnippetInsert,
    contextLabel,
    CONTEXT_LABELS,
} from "../../../lib/monaco/snippets-completion";
import {
    subscribeSnippets,
    getEffectiveSnippets,
    getHiddenSnippets,
    hasUserSnippetChanges,
    saveSnippet,
    deleteSnippet,
    restoreSnippet,
    resetAllSnippets,
    type EffectiveSnippet,
    type SnippetEditTarget,
} from "../../../lib/monaco/snippets-store";
import { confirmDialog } from "../../../lib/dialogs";
import { Hint, type HintInfo } from "../../common/Hint";

interface SnippetsPanelProps {
    editor: any | null;
    onCountChange?: (n: number) => void;
}

interface SnippetHit {
    context: string;
    indent: string;
    line: number;
}

interface EditorForm {
    target?: SnippetEditTarget;
    prefix: string;
    description: string;
    contexts: string[];
    body: string;
    error: string | null;
}

type Mode = "line" | "all" | "hidden";

const CONTEXT_KEYS = Object.keys(CONTEXT_LABELS);

const SNIPPET_BODY_HINT: HintInfo = {
    icon: "code",
    title: "Синтаксис тела сниппета",
    description:
        "Обычный YAML-текст с параметрами. ${1:текст} — параметр: после вставки курсор встаёт " +
        "на него, Tab — следующий параметр, Shift+Tab — предыдущий, Esc — завершить ввод. " +
        "Одинаковые номера (${2:a} … ${2:b}) редактируются синхронно. $0 — финальная позиция " +
        "курсора после всех параметров. Отступы подставляются автоматически по месту вставки.",
    example: "- id: ${1:EntityId}\n  name: ${2:Name}\n  dataType: ${3:String}$0",
    hint: "Плейсхолдеры Monaco — как в VS Code",
    color: "var(--accent-hover)",
};

/**
 * Панель «Сниппеты»: шаблоны для текущей строки редактора + CRUD
 * (свои сниппеты, правки/скрытие встроенных — хранятся в localStorage).
 * Клик вставляет шаблон в строку курсора через snippetController2.
 */
export function SnippetsPanel({ editor, onCountChange }: SnippetsPanelProps) {
    const snippets = useSyncExternalStore(subscribeSnippets, getEffectiveSnippets);
    const hiddenSnippets = useSyncExternalStore(subscribeSnippets, getHiddenSnippets);
    const [hit, setHit] = useState<SnippetHit | null>(null);
    const [query, setQuery] = useState("");
    const [mode, setMode] = useState<Mode>("line");
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [activeIdx, setActiveIdx] = useState(0);
    const [form, setForm] = useState<EditorForm | null>(null);
    const [ctxOpen, setCtxOpen] = useState(false);
    const [ctxQuery, setCtxQuery] = useState("");
    const ctxPickerRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    // Закрытие пикера контекстов по клику снаружи.
    useEffect(() => {
        if (!ctxOpen) return;
        const onDown = (e: MouseEvent) => {
            if (ctxPickerRef.current && !ctxPickerRef.current.contains(e.target as Node)) {
                setCtxOpen(false);
            }
        };
        document.addEventListener("mousedown", onDown, true);
        return () => document.removeEventListener("mousedown", onDown, true);
    }, [ctxOpen]);

    const ctxOptions = useMemo(() => {
        const keys = [...CONTEXT_KEYS];
        for (const c of form?.contexts ?? []) {
            if (!keys.includes(c)) keys.push(c);
        }
        const q = ctxQuery.trim().toLowerCase();
        if (!q) return keys;
        return keys.filter(
            (c) => c.toLowerCase().includes(q) || contextLabel(c).toLowerCase().includes(q),
        );
    }, [form?.contexts, ctxQuery]);

    const toggleCtx = useCallback((c: string) => {
        setForm((f) => {
            if (!f) return f;
            const contexts = f.contexts.includes(c)
                ? f.contexts.filter((x) => x !== c)
                : [...f.contexts, c];
            return { ...f, contexts, error: null };
        });
    }, []);

    // ── Контекст текущей строки (курсор + правки, debounce 100мс) ──
    useEffect(() => {
        if (!editor) return;
        let timeout: any = null;
        const update = () => {
            try {
                const model = editor.getModel();
                const pos = editor.getPosition();
                if (!model || !pos) return setHit(null);
                const ctx = detectSnippetContext(model, pos);
                setHit(ctx ? { ...ctx, line: pos.lineNumber } : null);
            } catch {
                setHit(null);
            }
        };
        const schedule = () => {
            if (timeout) clearTimeout(timeout);
            timeout = setTimeout(update, 100);
        };
        const subs = [
            editor.onDidChangeCursorPosition(schedule),
            editor.onDidChangeModelContent(schedule),
        ];
        update();
        return () => {
            if (timeout) clearTimeout(timeout);
            subs.forEach((s) => s.dispose());
        };
    }, [editor]);

    const contextSnippets = useMemo(
        () => (hit ? snippets.filter((s) => s.contexts.includes(hit.context)) : []),
        [hit, snippets],
    );

    useEffect(() => {
        onCountChange?.(contextSnippets.length);
    }, [contextSnippets.length, onCountChange]);

    // Режим «Скрытые» доступен только при наличии скрытых; при их
    // исчезновении (восстановили все) — возвращаемся к «Для строки».
    useEffect(() => {
        if (mode === "hidden" && hiddenSnippets.length === 0) setMode("line");
    }, [mode, hiddenSnippets.length]);

    // ── Список с учётом режима и поиска ──
    const rows = useMemo(() => {
        // «Для строки» без контекста — только пустое состояние, не весь каталог.
        const base =
            mode === "hidden"
                ? hiddenSnippets
                : mode === "all"
                    ? snippets
                    : hit
                        ? contextSnippets
                        : [];
        const q = query.trim().toLowerCase();
        if (!q) return base;
        return base.filter(
            (s) =>
                s.prefix.toLowerCase().includes(q) ||
                s.description.toLowerCase().includes(q),
        );
    }, [mode, hit, snippets, hiddenSnippets, contextSnippets, query]);

    const grouped = useMemo(() => {
        if (mode === "line" && hit) return null;
        const map = new Map<string, EffectiveSnippet[]>();
        for (const s of rows) {
            const key = contextLabel(s.contexts[0] || "");
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(s);
        }
        return Array.from(map.entries());
    }, [rows, mode, hit]);

    useEffect(() => {
        setActiveIdx(0);
    }, [hit?.context, mode, query]);

    useEffect(() => {
        const el = listRef.current?.querySelector<HTMLElement>(
            `[data-idx="${activeIdx}"]`,
        );
        el?.scrollIntoView({ block: "nearest" });
    }, [activeIdx]);

    // ── Вставка сниппета в строку курсора ──
    const insert = useCallback(
        (sn: EffectiveSnippet) => {
            if (!editor) return;
            const model = editor.getModel();
            const pos = editor.getPosition();
            const monaco = (window as any).monaco;
            if (!model || !pos || !monaco) return;

            const line = pos.lineNumber;
            const lineText = model.getLineContent(line);
            const indent =
                hit && hit.line === line
                    ? hit.indent
                    : (lineText.match(/^\s*/) || [""])[0];
            const body = prepareSnippetInsert(sn.body, indent);
            // Пустая строка или набранный префикс — заменяем строку целиком,
            // иначе добавляем новую строку ниже курсора.
            const replaceable = /^\s*(?:[a-zA-Z_][\w]*)?\s*$/.test(lineText);

            editor.focus();
            let targetLine = line;
            if (!replaceable) {
                const maxCol = model.getLineMaxColumn(line);
                const eol = model.getEOL();
                editor.executeEdits("snippets-panel", [
                    {
                        range: new monaco.Range(line, maxCol, line, maxCol),
                        text: eol + indent,
                    },
                ]);
                targetLine = line + 1;
            }
            editor.setSelection(
                new monaco.Selection(
                    targetLine,
                    1,
                    targetLine,
                    model.getLineMaxColumn(targetLine),
                ),
            );

            const sc = editor.getContribution?.("snippetController2") as any;
            if (sc && typeof sc.insert === "function") {
                sc.insert(body);
            } else {
                const plain = body
                    .replace(/\$\{\d+:([^}]*)\}/g, "$1")
                    .replace(/\$\d+/g, "");
                editor.executeEdits("snippets-panel", [
                    {
                        range: new monaco.Range(
                            targetLine,
                            1,
                            targetLine,
                            model.getLineMaxColumn(targetLine),
                        ),
                        text: plain,
                    },
                ]);
            }
            editor.focus();
        },
        [editor, hit],
    );

    const togglePreview = useCallback((prefix: string) => {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(prefix)) next.delete(prefix);
            else next.add(prefix);
            return next;
        });
    }, []);

    // ── CRUD ──
    const openCreate = useCallback(() => {
        setCtxQuery("");
        setCtxOpen(false);
        setForm({
            prefix: "",
            description: "",
            contexts: hit ? [hit.context] : [],
            body: "",
            error: null,
        });
    }, [hit]);

    const openEdit = useCallback((sn: EffectiveSnippet) => {
        setCtxQuery("");
        setCtxOpen(false);
        setForm({
            target: { source: sn.source, originPrefix: sn.originPrefix || sn.prefix },
            prefix: sn.prefix,
            description: sn.description,
            contexts: [...sn.contexts],
            body: sn.body,
            error: null,
        });
    }, []);

    const submitForm = useCallback(() => {
        if (!form) return;
        const err = saveSnippet(
            {
                prefix: form.prefix,
                description: form.description,
                contexts: form.contexts,
                body: form.body,
            },
            form.target,
        );
        if (err) {
            setForm({ ...form, error: err });
            return;
        }
        setForm(null);
        setCtxOpen(false);
    }, [form]);

    const removeSnippet = useCallback(
        async (sn: EffectiveSnippet) => {
            const target: SnippetEditTarget = {
                source: sn.source,
                originPrefix: sn.originPrefix || sn.prefix,
            };
            const ok = await confirmDialog(`Удалить сниппет «${sn.prefix}»?`, {
                danger: true,
                confirmLabel: "Удалить",
                detail:
                    sn.source === "custom"
                        ? "Пользовательский сниппет будет удалён безвозвратно."
                        : "Встроенный сниппет будет скрыт из автокомплита и панели. Его можно восстановить в режиме «Скрытые».",
            });
            if (!ok) return;
            deleteSnippet(target);
            setForm((f) => {
                if (!f?.target) return f;
                const sameOrigin = f.target.originPrefix === target.originPrefix;
                const sameKind = (f.target.source === "custom") === (target.source === "custom");
                return sameOrigin && sameKind ? null : f;
            });
        },
        [],
    );

    const resetAll = useCallback(async () => {
        const ok = await confirmDialog("Сбросить все изменения сниппетов?", {
            danger: true,
            confirmLabel: "Сбросить",
            detail:
                "Будут удалены ваши сниппеты, правки встроенных и скрытия. Встроенные сниппеты вернутся к исходному виду.",
        });
        if (!ok) return;
        resetAllSnippets();
        setForm(null);
    }, []);

    const onKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (form) return;
            if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => Math.min(i + 1, rows.length - 1));
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter") {
                e.preventDefault();
                const sn = rows[activeIdx];
                if (sn && mode !== "hidden") insert(sn);
            } else if (e.key === "Escape" && query) {
                e.preventDefault();
                e.stopPropagation();
                setQuery("");
            }
        },
        [rows, activeIdx, insert, query, form, mode],
    );

    const renderRow = (sn: EffectiveSnippet, idx: number) => (
        <div
            key={`${sn.source}:${sn.originPrefix || sn.prefix}`}
            data-idx={idx}
            className={"yaml-snips__row" + (idx === activeIdx ? " active" : "")}
            onMouseEnter={() => setActiveIdx(idx)}
        >
            <div className="yaml-snips__row-head">
                <button
                    className="yaml-snips__insert"
                    onClick={() => mode !== "hidden" && insert(sn)}
                    title={mode === "hidden" ? "Скрытый сниппет" : "Вставить в строку курсора (Enter)"}
                >
                    <span className="yaml-snips__prefix">✨ {sn.prefix}</span>
                    <span className="yaml-snips__desc">{sn.description}</span>
                </button>
                {sn.source === "custom" && <span className="yaml-snips__tag">свой</span>}
                {sn.source === "modified" && (
                    <span className="yaml-snips__tag yaml-snips__tag--mod">изменён</span>
                )}
                {mode === "hidden" ? (
                    <button
                        className="yaml-snips__icon-btn"
                        onClick={() => restoreSnippet(sn.originPrefix || sn.prefix)}
                        title="Восстановить встроенный сниппет"
                    >
                        <MIcon name="restore_from_trash" size="sm" />
                    </button>
                ) : (
                    <>
                        <button
                            className="yaml-snips__icon-btn"
                            onClick={() => openEdit(sn)}
                            title="Редактировать"
                        >
                            <MIcon name="edit" size="sm" />
                        </button>
                        <button
                            className="yaml-snips__icon-btn yaml-snips__icon-btn--danger"
                            onClick={() => removeSnippet(sn)}
                            title="Удалить"
                        >
                            <MIcon name="delete" size="sm" />
                        </button>
                    </>
                )}
                <button
                    className="yaml-snips__icon-btn"
                    onClick={() => togglePreview(sn.prefix)}
                    title={expanded.has(sn.prefix) ? "Скрыть тело" : "Показать тело"}
                >
                    <MIcon
                        name={expanded.has(sn.prefix) ? "expand_less" : "expand_more"}
                        size="sm"
                    />
                </button>
            </div>
            {expanded.has(sn.prefix) && (
                <pre className="yaml-snips__body">{sn.body}</pre>
            )}
        </div>
    );

    let idx = -1;

    return (
        <div className="yaml-issues yaml-snips">
            <div className="yaml-issues__header yaml-snips__header">
                <span>Сниппеты</span>
                {hit && mode === "line" && (
                    <span className="yaml-snips__ctx" title={`Контекст: ${hit.context}`}>
                        {contextLabel(hit.context)} · стр. {hit.line}
                    </span>
                )}
                <button
                    className="yaml-snips__add"
                    onClick={openCreate}
                    title="Новый сниппет"
                >
                    <MIcon name="add" size="sm" />
                </button>
            </div>

            <div className="yaml-snips__controls">
                <div className="yaml-snips__mode">
                    <button
                        className={mode === "line" ? "active" : ""}
                        onClick={() => setMode("line")}
                        title="Сниппеты для текущей строки"
                    >
                        Для строки
                    </button>
                    <button
                        className={mode === "all" ? "active" : ""}
                        onClick={() => setMode("all")}
                        title="Все сниппеты по секциям"
                    >
                        Все
                    </button>
                    {hiddenSnippets.length > 0 && (
                        <button
                            className={mode === "hidden" ? "active" : ""}
                            onClick={() => setMode("hidden")}
                            title="Скрытые встроенные сниппеты"
                        >
                            Скрытые · {hiddenSnippets.length}
                        </button>
                    )}
                </div>
                <input
                    className="yaml-snips__search"
                    placeholder="Поиск сниппета…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Escape" && query) {
                            e.preventDefault();
                            e.stopPropagation();
                            setQuery("");
                        }
                    }}
                />
            </div>

            {form ? (
                <div className="yaml-snips__form">
                    <div className="yaml-snips__form-title">
                        {form.target
                            ? form.target.source === "custom"
                                ? "Редактирование сниппета"
                                : "Правка встроенного сниппета"
                            : "Новый сниппет"}
                    </div>
                    {form.target && form.target.source !== "custom" && (
                        <div className="yaml-snips__form-note">
                            Изменения хранятся локально; исходный сниппет можно
                            восстановить сбросом.
                        </div>
                    )}
                    <label className="yaml-snips__field">
                        <span>Префикс</span>
                        <input
                            value={form.prefix}
                            onChange={(e) => setForm({ ...form, prefix: e.target.value, error: null })}
                            placeholder="myentity"
                            autoFocus
                        />
                    </label>
                    <label className="yaml-snips__field">
                        <span>Описание</span>
                        <input
                            value={form.description}
                            onChange={(e) => setForm({ ...form, description: e.target.value, error: null })}
                            placeholder="Что вставляет сниппет"
                        />
                    </label>
                    <div className="yaml-snips__field">
                        <span>Контексты</span>
                        <div className="yaml-snips__ctxpicker" ref={ctxPickerRef}>
                            <div className={"yaml-snips__ctxbox" + (ctxOpen ? " open" : "")}>
                                {form.contexts.map((c) => (
                                    <span key={c} className="yaml-snips__chip" title={contextLabel(c)}>
                                        {c}
                                        <button
                                            onClick={() => toggleCtx(c)}
                                            title="Убрать контекст"
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))}
                                <input
                                    value={ctxQuery}
                                    placeholder={form.contexts.length ? "" : "Выберите контексты…"}
                                    onChange={(e) => {
                                        setCtxQuery(e.target.value);
                                        setCtxOpen(true);
                                    }}
                                    onFocus={() => setCtxOpen(true)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            const first = ctxOptions.find(
                                                (c) => !form.contexts.includes(c),
                                            );
                                            if (first) {
                                                toggleCtx(first);
                                                setCtxQuery("");
                                            }
                                        } else if (e.key === "Escape") {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setCtxOpen(false);
                                        } else if (
                                            e.key === "Backspace" &&
                                            !ctxQuery &&
                                            form.contexts.length
                                        ) {
                                            toggleCtx(form.contexts[form.contexts.length - 1]);
                                        }
                                    }}
                                />
                                <button
                                    className="yaml-snips__ctxchevron"
                                    onClick={() => setCtxOpen((v) => !v)}
                                    title="Показать список контекстов"
                                >
                                    <MIcon name={ctxOpen ? "expand_less" : "expand_more"} size="sm" />
                                </button>
                            </div>
                            {ctxOpen && (
                                <div className="yaml-snips__ctxlist">
                                    {ctxOptions.map((c) => {
                                        const selected = form.contexts.includes(c);
                                        return (
                                            <button
                                                key={c}
                                                className={"yaml-snips__ctxopt" + (selected ? " selected" : "")}
                                                onClick={() => toggleCtx(c)}
                                            >
                                                <span className="yaml-snips__ctxopt-label">
                                                    {contextLabel(c)}
                                                </span>
                                                <code>{c}</code>
                                                {selected && <MIcon name="check" size="sm" />}
                                            </button>
                                        );
                                    })}
                                    {ctxOptions.length === 0 && (
                                        <div className="yaml-snips__ctxempty">Ничего не найдено</div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="yaml-snips__field-hint">
                            Секция и уровень YAML, где сниппет будет предлагаться —
                            в автокомплите, quick-insert и этой панели.
                        </div>
                    </div>
                    <label className="yaml-snips__field">
                        <span>
                            Тело{" "}
                            <Hint info={SNIPPET_BODY_HINT} className="yaml-snips__bodyhint">
                                <MIcon name="help" size="sm" />
                            </Hint>
                        </span>
                        <textarea
                            className="yaml-snips__textarea"
                            value={form.body}
                            onChange={(e) => setForm({ ...form, body: e.target.value, error: null })}
                            rows={10}
                            spellCheck={false}
                            placeholder={"- id: ${1:EntityId}\n  name: ${2:Name}"}
                        />
                    </label>
                    {form.error && <div className="yaml-snips__form-error">{form.error}</div>}
                    <div className="yaml-snips__form-actions">
                        <button className="btn btn--primary" onClick={submitForm}>
                            Сохранить
                        </button>
                        <button className="btn" onClick={() => setForm(null)}>
                            Отмена
                        </button>
                    </div>
                </div>
            ) : (
                <div
                    className="yaml-snips__list"
                    ref={listRef}
                    tabIndex={0}
                    onKeyDown={onKeyDown}
                >
                    {mode === "line" && !hit && (
                        <div className="yaml-snips__empty">
                            <MIcon name="code_blocks" size="xl" />
                            <div>Для текущей строки нет сниппетов.</div>
                            <div className="yaml-snips__empty-hint">
                                Поставьте курсор на пустую строку внутри секции
                                (entities, views, dataRules…) или откройте весь каталог.
                            </div>
                            <button className="btn" onClick={() => setMode("all")}>
                                Показать все
                            </button>
                        </div>
                    )}

                    {(hit || mode !== "line") && rows.length === 0 && (
                        <div className="yaml-snips__empty">
                            <div>
                                {mode === "hidden"
                                    ? "Нет скрытых сниппетов."
                                    : `Ничего не найдено${query ? ` по «${query}»` : ""}.`}
                            </div>
                            {query && (
                                <button className="btn" onClick={() => setQuery("")}>
                                    Сбросить поиск
                                </button>
                            )}
                        </div>
                    )}

                    {grouped
                        ? grouped.map(([label, items]) => (
                            <div key={label}>
                                <div className="yaml-snips__group">
                                    {label} <span>{items.length}</span>
                                </div>
                                {items.map((sn) => renderRow(sn, ++idx))}
                            </div>
                        ))
                        : rows.map((sn) => renderRow(sn, ++idx))}
                </div>
            )}

            <div className="yaml-snips__footer">
                <span className="yaml-snips__hint">
                    {form
                        ? "Синтаксис плейсхолдеров — иконка ? у поля Тело"
                        : "Клик / Enter — вставить · ↑↓ — выбор"}
                </span>
                {hasUserSnippetChanges() && !form && (
                    <button className="yaml-snips__reset" onClick={resetAll} title="Удалить свои сниппеты, правки и скрытия">
                        Сбросить изменения
                    </button>
                )}
            </div>
        </div>
    );
}

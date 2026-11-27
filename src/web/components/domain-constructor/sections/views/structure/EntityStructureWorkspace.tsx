import {
    Component, useCallback, useEffect, useMemo, useRef, useState,
    type FC, type ReactNode,
} from "react";
import { useEditorStore } from "../../../store/editor-store";
import { EmptyState, Segmented } from "../../entities/ui";
import { domainIdOf, resolveView } from "./structure-model";
import { checkForms, type FormsReport } from "./form-completeness";
import { StructureCanvas } from "./StructureCanvas";
import { FormPreview } from "./FormPreview";
import { FormCompletenessPanel } from "./FormCompletenessPanel";
import { CloneStructureModal } from "./CloneStructureModal";
import { useThrottledValue } from "../../../perf/perf-hooks";
import { safeArr } from "../view-safe";

const CanvasPane = StructureCanvas as unknown as FC<PaneProps>;
const PreviewPane = FormPreview as unknown as FC<PaneProps>;
const ChecksPane = FormCompletenessPanel as unknown as FC<PaneProps>;

interface PaneProps {
    viewId: string;
    onSelect?: (key: string) => void;
    modelIndex?: any;
    tick?: number;
}
interface Props {
    viewId: string;
    onSelect?: (key: string) => void;
    modelIndex?: any;
}

type Mode = "canvas" | "preview" | "checks";
type Density = "comfortable" | "compact";

const MODES: Array<{ key: Mode; label: string; glyph: string; hint: string }> = [
    { key: "canvas", label: "Холст", glyph: "⌘", hint: "Перетаскивайте виджеты в группы, вкладки — в панели. YAML собирается сам." },
    { key: "preview", label: "Предпросмотр", glyph: "▤", hint: "Макет карточки с реальными контролами. Пустые блоки и вкладки видны сразу." },
    { key: "checks", label: "Полнота", glyph: "✓", hint: "Обязательные атрибуты сущности сверены с виджетами формы создания." },
];

// ─────────── Сохранённые настройки вида ───────────
const PREFS_KEY = "dc.views.structure.prefs";
interface Prefs {
    mode: Mode; density: Density; scale: number;
    highlight: boolean; inherited: boolean; live: boolean;
}
const DEFAULTS: Prefs = {
    mode: "canvas", density: "comfortable", scale: 100,
    highlight: true, inherited: true, live: true,
};
function readPrefs(): Prefs {
    try {
        const raw = localStorage.getItem(PREFS_KEY);
        if (!raw) return DEFAULTS;
        const p = JSON.parse(raw) as Partial<Prefs>;
        return {
            mode: MODES.some((m) => m.key === p.mode) ? (p.mode as Mode) : DEFAULTS.mode,
            density: p.density === "compact" ? "compact" : "comfortable",
            scale: typeof p.scale === "number" ? Math.min(140, Math.max(70, Math.round(p.scale))) : 100,
            highlight: p.highlight !== false,
            inherited: p.inherited !== false,
            live: p.live !== false,
        };
    } catch { return DEFAULTS; }
}
function writePrefs(p: Prefs): void {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* приватный режим */ }
}

// ─────────── Изоляция падения панели ───────────
class PaneBoundary extends Component<
    { children: ReactNode; resetKey: string; title: string },
    { error: Error | null }
> {
    state: { error: Error | null } = { error: null };
    static getDerivedStateFromError(error: Error) { return { error }; }
    componentDidCatch(error: Error, info: unknown) {
        // eslint-disable-next-line no-console
        console.error("[structure] панель упала:", error, info);
    }
    componentDidUpdate(prev: { resetKey: string }) {
        if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
    }
    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="stw-crash">
                <b>✕ {this.props.title} не смогла отрисоваться</b>
                <span>{this.state.error.message || String(this.state.error)}</span>
                <button className="stw-btn" onClick={() => this.setState({ error: null })}>↻ Повторить</button>
            </div>
        );
    }
}

export const EntityStructureWorkspace: FC<Props> = ({ viewId, onSelect, modelIndex }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);

    const [prefs, setPrefs] = useState<Prefs>(readPrefs);
    const [cloneOpen, setCloneOpen] = useState(false);
    const [manual, setManual] = useState(0);
    const [showAllProblems, setShowAllProblems] = useState(false);

    const patch = useCallback((p: Partial<Prefs>) => {
        setPrefs((prev) => { const next = { ...prev, ...p }; writePrefs(next); return next; });
    }, []);

    // Живой ввод не должен пересчитывать 60 форм на каждый keystroke.
    const throttledSchema = useThrottledValue(schema, 140);
    const frozen = useRef(schema);
    if (prefs.live) frozen.current = throttledSchema;
    const effective = prefs.live ? throttledSchema : frozen.current;
    const lagging = prefs.live ? schema !== throttledSchema : schema !== frozen.current;

    const exists = useMemo(
        () => !!viewId && safeArr((schema as any)?.views).some((v) => v?.id === viewId),
        [schema, viewId],
    );

    const domain = useMemo(() => (doc ? domainIdOf(doc, schema) : ""), [doc, schema]);

    const rv = useMemo(() => {
        if (!doc || !exists) return null;
        return resolveView(doc, viewId, domain, modelIndex);
        // effective/manual — шлюз пересчёта; внутри resolveView кэш по ревизиям узлов
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [doc, viewId, domain, modelIndex, exists, effective, manual]);

    const report: FormsReport | null = useMemo(() => {
        if (!doc || !schema || !exists) return null;
        return checkForms(doc, schema, viewId, modelIndex);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [doc, schema, viewId, modelIndex, exists, effective, manual]);

    const problems = useMemo(() => {
        if (!report) return [] as Array<{ severity: "error" | "warning"; message: string; key?: string }>;
        const out: Array<{ severity: "error" | "warning"; message: string; key?: string }> = [];
        for (const p of report.viewProblems) out.push({ severity: p.severity, message: p.message, key: p.selectKey });
        for (const c of report.cards) {
            for (const p of c.problems) {
                out.push({ severity: "error", message: `«${c.cardLabel}»: ${p}`, key: `view:${viewId}/card:${c.cardId}` });
            }
            for (const m of c.missing) {
                out.push({
                    severity: m.severity,
                    message: `«${c.cardLabel}»: нет поля «${m.name || m.attribute}» (${m.dataType})`,
                    key: `view:${viewId}/card:${c.cardId}`,
                });
            }
        }
        return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
    }, [report, viewId]);

    const refresh = useCallback(() => {
        frozen.current = schema;
        setManual((t) => t + 1);
    }, [schema]);

    // Горячие клавиши — не перехватываем ввод в полях
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement | null;
            if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
            if (t?.isContentEditable) return;
            if (!e.altKey || e.ctrlKey || e.metaKey) return;
            const idx = ["1", "2", "3"].indexOf(e.key);
            if (idx >= 0) { e.preventDefault(); patch({ mode: MODES[idx].key }); return; }
            if (e.key.toLowerCase() === "r") { e.preventDefault(); refresh(); }
            if (e.key.toLowerCase() === "k") { e.preventDefault(); setCloneOpen(true); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [patch, refresh]);

    if (!doc || !exists) {
        return (
            <EmptyState
                icon="▤"
                title="Представление не выбрано"
                hint="Выберите форму сущности в списке слева — холст, предпросмотр и проверка полноты появятся здесь."
            />
        );
    }

    const errors = report?.errors ?? 0;
    const warnings = report?.warnings ?? 0;
    const active = MODES.find((m) => m.key === prefs.mode) ?? MODES[0];
    const shown = showAllProblems ? problems.slice(0, 12) : problems.slice(0, 3);
    const paneProps: PaneProps = { viewId, onSelect, modelIndex, tick: manual };

    return (
        <div
            className="stw"
            data-density={prefs.density}
            data-highlight={prefs.highlight ? "on" : "off"}
            data-inherited={prefs.inherited ? "on" : "off"}
        >
            {/* ═══ Верхняя панель: режимы + состояние схемы ═══ */}
            <div className="stw-bar">
                <Segmented
                    active={prefs.mode}
                    onChange={(k) => patch({ mode: k as Mode })}
                    tabs={MODES.map((m) => ({
                        key: m.key,
                        label: `${m.glyph} ${m.label}${m.key === "checks" && errors ? ` · ${errors}` : ""}`,
                    }))}
                />

                <div className="stw-counts" title="Узлов в резолвнутой форме с учётом наследования">
                    <span><b>{rv?.widgets.size ?? 0}</b> виджетов</span>
                    <i />
                    <span><b>{rv?.groups.size ?? 0}</b> групп</span>
                    <i />
                    <span><b>{rv?.cards.size ?? 0}</b> карточек</span>
                </div>

                {errors > 0 && <span className="stw-pill stw-pill--err">✕ {errors}</span>}
                {warnings > 0 && <span className="stw-pill stw-pill--warn">⚠ {warnings}</span>}
                {errors === 0 && warnings === 0 && report && <span className="stw-pill stw-pill--ok">✓ чисто</span>}
                {lagging && <span className="stw-pill stw-pill--busy"><i className="stw-spin" />обновление…</span>}

                <div className="stw-spacer" />

                <button className="stw-btn" onClick={refresh} title="Пересчитать сейчас (Alt+R)">↻ Обновить</button>
                <button
                    className="stw-btn stw-btn--accent"
                    onClick={() => setCloneOpen(true)}
                    title="Перенести виджеты, группы и карточки на другую сущность (Alt+K)"
                >⇉ Клонировать структуру</button>
            </div>

            {/* ═══ Постоянная панель настройки вида ═══ */}
            <div className="stw-controls">
                <div className="stw-ctl">
                    <label>Плотность</label>
                    <Segmented
                        active={prefs.density}
                        onChange={(k) => patch({ density: k as Density })}
                        tabs={[{ key: "comfortable", label: "Свободно" }, { key: "compact", label: "Компактно" }]}
                    />
                </div>

                <div className="stw-ctl stw-ctl--scale">
                    <label>Масштаб</label>
                    <button className="stw-step" onClick={() => patch({ scale: Math.max(70, prefs.scale - 10) })} title="Уменьшить">−</button>
                    <input
                        type="range" min={70} max={140} step={5} value={prefs.scale}
                        onChange={(e) => patch({ scale: Number(e.target.value) })}
                        aria-label="Масштаб рабочей области"
                    />
                    <button className="stw-step" onClick={() => patch({ scale: Math.min(140, prefs.scale + 10) })} title="Увеличить">+</button>
                    <b>{prefs.scale}%</b>
                </div>

                <button
                    className={`stw-toggle${prefs.highlight ? " on" : ""}`}
                    onClick={() => patch({ highlight: !prefs.highlight })}
                    title="Подсветка пустых блоков, недостающих полей и битых ссылок"
                ><i />Проблемы</button>

                <button
                    className={`stw-toggle${prefs.inherited ? " on" : ""}`}
                    onClick={() => patch({ inherited: !prefs.inherited })}
                    title="Показывать унаследованные виджеты и компоненты"
                ><i />Наследование</button>

                <button
                    className={`stw-toggle${prefs.live ? " on" : ""}`}
                    onClick={() => patch({ live: !prefs.live })}
                    title="Живое обновление по мере ввода. Выключите, чтобы зафиксировать срез"
                ><i />{prefs.live ? "Живой режим" : "Срез зафиксирован"}</button>

                <div className="stw-spacer" />
                <span className="stw-hint">{active.hint}</span>
                <button
                    className="stw-btn stw-btn--ghost"
                    onClick={() => { writePrefs(DEFAULTS); setPrefs(DEFAULTS); refresh(); }}
                    title="Вернуть настройки вида по умолчанию"
                >Сбросить вид</button>
            </div>

            {/* ═══ Лента проблем — переход прямо к узлу ═══ */}
            {problems.length > 0 && (
                <div className="stw-problems" data-open={showAllProblems || undefined}>
                    {shown.map((p, i) => (
                        <button
                            key={`${p.key ?? "p"}:${i}`}
                            className={`stw-problem stw-problem--${p.severity}`}
                            onClick={() => p.key && onSelect?.(p.key)}
                            disabled={!p.key || !onSelect}
                            title={p.key ? "Открыть узел в конструкторе" : p.message}
                        >
                            <span className="stw-problem__dot" />
                            <span className="stw-problem__text">{p.message}</span>
                            {p.key && onSelect && <span className="stw-problem__go">↗</span>}
                        </button>
                    ))}
                    {problems.length > 3 && (
                        <button className="stw-problem stw-problem--more" onClick={() => setShowAllProblems((v) => !v)}>
                            {showAllProblems ? "Свернуть" : `ещё ${problems.length - 3}…`}
                        </button>
                    )}
                </div>
            )}

            {/* ═══ Рабочая область ═══ */}
            <div className="stw-pane" style={{ ["--stw-scale" as never]: prefs.scale / 100 }}>
                <PaneBoundary resetKey={`${viewId}:${prefs.mode}`} title={active.label}>
                    {prefs.mode === "canvas" && <CanvasPane {...paneProps} />}
                    {prefs.mode === "preview" && <PreviewPane {...paneProps} />}
                    {prefs.mode === "checks" && <ChecksPane {...paneProps} />}
                </PaneBoundary>
            </div>

            <CloneStructureModal
                open={cloneOpen}
                onClose={() => setCloneOpen(false)}
                sourceViewId={viewId}
                modelIndex={modelIndex}
            />
        </div>
    );
};
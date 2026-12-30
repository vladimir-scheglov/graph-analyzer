import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { useIdleMemo } from "../../perf/use-idle-memo";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { CollapseButton, useCollapsed } from "../../ui/collapse";
import { DensityToggle, readDensity, writeDensity, type Density } from "../../ui/density";
import { Highlight, matchesQuery, parseSearchQuery } from "../../ui/search";
import { cx, IssueBadge, Kbd, SearchField, Segmented } from "../entities/ui";
import { DataTypeDetail } from "./DataTypeDetail";
import {
    KINDS, arr, compareType, countUnit, findUsages, itemCount, kindMeta,
    readSnapshot, readTypes, str, typeIdError, uniqueId, validateAll, type DtKind, type DtValidation,
} from "./dt-model";
import { addType, removeType, repairAll, restore, type Snapshot } from "./dt-handlers";

export const DT_DELETE_EVENT = "dt:request-delete";
const DENSITY_KEY = "dc.dataTypes.density";
const EMPTY_DT_VALIDATION = new Map<string, DtValidation>();

type KindFilter = "all" | DtKind;

export const DataTypesSection: FC = () => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [query, setQuery] = useState("");
    const [kindFilter, setKindFilter] = useState<KindFilter>("all");
    const [onlyIssues, setOnlyIssues] = useState(false);
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const [creating, setCreating] = useState(false);
    const [draft, setDraft] = useState<{ kind: DtKind; name: string; id: string; description: string }>({ kind: "Enum", name: "", id: "", description: "" });
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [undo, setUndo] = useState<{ id: string; snaps: Snapshot[]; key: number } | null>(null);
    const undoSeq = useRef(0);
    const { collapsed, setCollapsed } = useCollapsed("dataTypes.list");
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());

    /* schema пересоздаётся после каждой мутации — без неё memo не пересчитается. */
    const records = useMemo(() => readTypes(doc), [doc, schema]);
    // P21: validateAll обходит все типы — в idle, не блокирует коммит/ввод.
    const validationState = useIdleMemo(() => validateAll(doc, modelIndex), [doc, schema, modelIndex]);
    const validation = validationState.value ?? EMPTY_DT_VALIDATION;
    const currentDomain = useMemo(() => str(doc.get(["id"])) || str((schema as any)?.metadata?.id), [doc, schema]);
    const sq = useMemo(() => parseSearchQuery(query), [query]);
    const compact = density === "compact";
    const strictCount = arr((schema as any)?.dataTypes).length;
    const recovered = records.length > 0 && strictCount === 0;

    const selectedId = useMemo(() => {
        const k = typeof selectionKey === "string" ? selectionKey : "";
        return k.startsWith("dataType:") ? k.slice(9).split("/")[0] || null : null;
    }, [selectionKey]);

    const meta = useMemo(() => {
        const map = new Map<string, { errors: number; warnings: number; usages: number; published: boolean; breaking: number }>();
        for (const r of records) {
            const v = validation.get(r.id);
            const snap = readSnapshot(modelIndex, r.id, currentDomain);
            map.set(r.id, {
                errors: v?.errors.length ?? 0,
                warnings: v?.warnings.length ?? 0,
                usages: findUsages(schema, r.id).length,
                published: !!snap,
                breaking: compareType(r, snap).breaking,
            });
        }
        return map;
    }, [records, validation, modelIndex, schema, currentDomain]);

    const totals = useMemo(() => {
        let errors = 0; let warnings = 0; let breaking = 0; let items = 0; let issues = 0;
        for (const r of records) items += itemCount(r);
        for (const m of meta.values()) {
            errors += m.errors; warnings += m.warnings; breaking += m.breaking;
            if (m.errors + m.warnings > 0) issues++;
        }
        return { errors, warnings, breaking, items, issues };
    }, [meta, records]);

    const kindCounts = useMemo(() => {
        const c: Record<string, number> = { all: records.length };
        for (const k of KINDS) c[k.value] = 0;
        for (const r of records) c[r.kind] = (c[r.kind] ?? 0) + 1;
        return c;
    }, [records]);

    const visible = useMemo(() => records.filter((r) => {
        if (kindFilter !== "all" && r.kind !== kindFilter) return false;
        const m = meta.get(r.id);
        if (onlyIssues && !(m && m.errors + m.warnings > 0)) return false;
        return matchesQuery(sq, { id: r.id, names: [r.name, r.description] });
    }), [records, kindFilter, onlyIssues, sq, meta]);

    const existingIds = useMemo(() => records.map((r) => r.id), [records]);
    const suggestedId = useMemo(() => uniqueId(draft.name || draft.kind, new Set(existingIds), true, 63), [draft.name, draft.kind, existingIds]);
    const finalId = draft.id.trim() || suggestedId;
    const idError = typeIdError(finalId) ?? (existingIds.includes(finalId) ? "Такой ID уже есть" : null);

    const deleteUsages = useMemo(() => (pendingDelete ? findUsages(schema, pendingDelete) : []), [schema, pendingDelete]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

    useEffect(() => {
        const h = (e: Event) => setPendingDelete(str((e as CustomEvent<string>).detail) || null);
        window.addEventListener(DT_DELETE_EVENT, h);
        return () => window.removeEventListener(DT_DELETE_EVENT, h);
    }, []);

    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, [selectedId, collapsed, density, records.length]);

    const create = () => {
        if (idError) return;
        let id = "";
        commit((d) => {
            id = addType(d, { id: finalId, kind: draft.kind, name: draft.name.trim() || undefined, description: draft.description.trim() || undefined });
        });
        setCreating(false);
        setDraft({ kind: "Enum", name: "", id: "", description: "" });
        if (id) { select(`dataType:${id}`); toast.success(`Тип «${id}» создан`, "Стартовое содержимое уже валидно для схемы"); }
    };

    const removeWithUndo = (id: string) => {
        const list = arr(doc.get(["dataTypes"]));
        const whole: Snapshot[] = [{ path: ["dataTypes"], value: JSON.parse(JSON.stringify(list)) }];
        commit((d) => { removeType(d, id); });
        if (selectedId === id) select(null);
        const key = ++undoSeq.current;
        setUndo({ id, snaps: whole, key });
        window.setTimeout(() => setUndo((u) => (u?.key === key ? null : u)), 10000);
        toast.success(`Тип «${id}» удалён`);
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const ids = visible.map((r) => r.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
        if (next) select(`dataType:${next}`);
    };

    return (
        <div className={cx("dc-section", "ent", "dtx", compact && "ent--compact")}>
            <div className="ent-layout">
                <aside className={cx("ent-list", collapsed && "ent-list--collapsed")} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <CollapseButton collapsed axis="horizontal" double variant="rail"
                                onToggle={() => setCollapsed(false)} title="Развернуть список" />
                            <span className="ent-list__rail-count">{records.length}</span>
                            <span className="ent-list__rail-glyph" aria-hidden="true">≡</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Расширенные атрибуты</span>
                                    <span className="ent-list__count">{records.length}</span>
                                    <span className="ent-list__spacer" />
                                    {totals.errors > 0 && <span className="ent-list__alarm" title={`${totals.errors} ошибок`}>✕ {totals.errors}</span>}
                                    <CollapseButton collapsed={false} axis="horizontal" size="sm" variant="ghost" double
                                        onToggle={() => setCollapsed(true)} title="Свернуть панель" />
                                </div>

                                <div className="ent-list__search-row">
                                    <SearchField className="ent-list__search" value={query} onChange={setQuery}
                                        placeholder="Поиск: тип, название…" idOnlyPlaceholder="Поиск только по ID…" allowIdOnly />
                                    <button className="ent-btn ent-btn--primary ent-btn--square"
                                        title="Новый пользовательский тип" aria-label="Новый тип" onClick={() => setCreating(true)}>+</button>
                                </div>

                                <div className="dt-kindbar">
                                    <Segmented active={kindFilter} onChange={(k) => setKindFilter(k as KindFilter)}
                                        tabs={[
                                            { key: "all", label: "Все", count: kindCounts.all },
                                            ...KINDS.map((k) => ({
                                                key: k.value, label: k.glyph, count: kindCounts[k.value] ?? 0, title: `${k.label} — ${k.hint}`,
                                            })),
                                        ]} />
                                </div>

                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount" title="Показано / всего типов">
                                        <b>{visible.length}</b><span>/ {records.length}</span>
                                    </span>
                                    <span className="ent-list__spacer" />
                                    {totals.issues > 0 && (
                                        <button className={cx("ent-minichip", onlyIssues && "ent-minichip--on")}
                                            onClick={() => setOnlyIssues((v) => !v)}
                                            title="Показать только типы с замечаниями">⚠ Замечания</button>
                                    )}
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>

                                {sq.idOnly && (
                                    <div className="dc-searchmode">
                                        <span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам
                                    </div>
                                )}
                            </div>

                            <div className="ent-list__items ent-scroll">
                                {recovered && (
                                    <div className="dt-recover">
                                        <b>Раздел восстановлен из документа</b>
                                        <span>
                                            Строгая схема отбросила dataTypes: в документе {records.length}, в схеме 0.
                                            Обычная причина — Workflow без обязательного initial.
                                        </span>
                                        <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={() => {
                                            let n = 0;
                                            commit((d) => { n = repairAll(d); });
                                            toast[n ? "success" : "info"](n ? `Исправлено: ${n}` : "Нечего исправлять", n ? "Отмена — Ctrl+Z" : undefined);
                                        }}>⚖ Починить</button>
                                    </div>
                                )}

                                {records.length === 0 && (
                                    <div className="ent-empty" style={{ padding: "30px 14px" }}>
                                        <div className="ent-empty__icon">≡</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Типов пока нет</div>
                                        <div className="ent-empty__hint">
                                            Перечисления, рабочие процессы и таблицы описываются здесь и подключаются
                                            к атрибутам сущностей через <code>dataType</code>.
                                        </div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setCreating(true)}>+ Создать тип</button>
                                    </div>
                                )}
                                {records.length > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: "28px 12px" }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <div className="ent-empty__hint">Измените поиск или вид типа.</div>
                                        <button className="ent-btn ent-btn--sm" onClick={() => { setQuery(""); setKindFilter("all"); setOnlyIssues(false); }}>↺ Сбросить</button>
                                    </div>
                                )}

                                {visible.map((r, i) => {
                                    const m = meta.get(r.id);
                                    const cnt = itemCount(r);
                                    const km = kindMeta(r.kind);
                                    return (
                                        <button key={r.id} type="button"
                                            ref={(el) => { if (el) itemRefs.current.set(r.id, el); else itemRefs.current.delete(r.id); }}
                                            className={cx("ent-entity-item", r.id === selectedId && "ent-entity-item--active")}
                                            style={{
                                                ["--item-accent" as never]: `var(${km.hue})`,
                                                animationDelay: `${Math.min(i * 16, 180)}ms`,
                                            }}
                                            onClick={() => select(`dataType:${r.id}`)}
                                            title={`${r.name || r.id}\n${km.label} · ${cnt} ${countUnit(r.kind, cnt)}\nиспользований: ${m?.usages ?? 0}`}>
                                            <span className="ent-entity-item__strip" aria-hidden="true" />
                                            <span className="ent-entity-item__main">
                                                <span className="ent-entity-item__row">
                                                    <span className="dt-itemglyph" aria-hidden="true">{km.glyph}</span>
                                                    <span className="ent-entity-item__name">
                                                        <Highlight text={r.name || r.id} query={sq.text} />
                                                    </span>
                                                    <IssueBadge errors={m?.errors ?? 0} warnings={m?.warnings ?? 0} />
                                                </span>
                                                <span className="ent-entity-item__id">
                                                    <Highlight text={r.id} query={sq.text} />
                                                </span>
                                                <span className="ent-entity-item__badges">
                                                    <span className="ent-pill" style={{ color: `var(${km.hue})`, borderColor: `color-mix(in srgb, var(${km.hue}) 45%, transparent)` }}>
                                                        {km.glyph} {km.label}
                                                    </span>
                                                    <span className="ent-pill ent-pill--accent">{cnt} {countUnit(r.kind, cnt)}</span>
                                                    {!!m?.usages && <span className="ent-pill" title="Атрибутов с этим типом">↗ {m.usages}</span>}
                                                    {!!m?.breaking && <span className="ent-pill ent-pill--danger" title={`${m.breaking} ломающих изменений`}>⚡ {m.breaking}</span>}
                                                    {!m?.published && <span className="ent-pill ent-pill--warn" title="Нет в опубликованной модели">новый</span>}
                                                </span>
                                            </span>
                                            <span className="ent-item__delete" role="button" title="Удалить тип"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(r.id); }}>×</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="ent-list__foot">
                                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID
                                <span className="dt-total">{totals.items} элементов</span>
                                {undo && (
                                    <button className="ent-btn ent-btn--sm dt-undobtn" onClick={() => {
                                        commit((d) => { restore(d, undo.snaps); });
                                        select(`dataType:${undo.id}`);
                                        setUndo(null);
                                        toast.success(`Тип «${undo.id}» восстановлен`);
                                    }}>↶ Вернуть</button>
                                )}
                            </div>
                        </>
                    )}
                </aside>
                <main className="ent-main"><DataTypeDetail /></main>
            </div>

            {creating && (
                <div className="dt-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) setCreating(false); }}>
                    <div className="dt-dialog" onMouseDown={(e) => e.stopPropagation()}>
                        <h3 className="dt-dialog__title">Новый пользовательский тип</h3>
                        <div className="dt-dialog__body">
                            <div className="dt-kind-cards">
                                {KINDS.map((k) => (
                                    <button key={k.value} type="button"
                                        className={cx("dt-kind-card", draft.kind === k.value && "on")}
                                        style={{ ["--k" as never]: `var(${k.hue})` }}
                                        onClick={() => setDraft({ ...draft, kind: k.value })}>
                                        <span className="dt-kind-card__glyph">{k.glyph}</span>
                                        <b>{k.label}</b>
                                        <em>{k.hint}</em>
                                    </button>
                                ))}
                            </div>
                            <div className="dt-fields">
                                <label className="dt-field">
                                    <span className="dt-field__label">Название</span>
                                    <input autoFocus className="dt-input" value={draft.name} placeholder="Например: Статус задачи"
                                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") create(); }} />
                                </label>
                                <label className="dt-field">
                                    <span className="dt-field__label">ID типа</span>
                                    <input className={cx("dt-input", "dt-input--mono", idError && "dt-input--err")}
                                        value={draft.id} placeholder={suggestedId}
                                        onChange={(e) => setDraft({ ...draft, id: e.target.value })}
                                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") create(); }} />
                                    <em className={cx("dt-field__help", idError && "dt-field__help--err")}>
                                        {idError ?? "Оставьте пустым — сгенерируется из названия"}
                                    </em>
                                </label>
                                <label className="dt-field dt-field--wide">
                                    <span className="dt-field__label">Описание</span>
                                    <input className="dt-input" value={draft.description} placeholder="Назначение типа — видно только в схеме"
                                        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") create(); }} />
                                </label>
                            </div>
                            <p className="dt-note">
                                {draft.kind === "Enum" && "Будет создано одно значение — остальные добавите в редакторе."}
                                {draft.kind === "Workflow" && "Будут созданы два статуса, начальный, конечный и переход между ними."}
                                {draft.kind === "Table" && "Будет создана одна колонка типа String и её представление."}
                            </p>
                        </div>
                        <div className="dt-dialog__foot">
                            <button className="dt-btn" onClick={() => setCreating(false)}>Отмена</button>
                            <button className="dt-btn dt-btn--primary" disabled={!!idError} onClick={create}>Создать тип</button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить тип «${pendingDelete}»?`}
                confirmLabel="Удалить тип"
                description={<div className="dtx">
                    {deleteUsages.length > 0 ? (
                        <>
                            <p className="dt-note" style={{ marginTop: 8, color: "var(--dt-warning)" }}>
                                На тип ссылаются {deleteUsages.length} атрибутов — они останутся с неизвестным dataType.
                            </p>
                            <div className="dt-usage-scroll dt-scroll">
                                {deleteUsages.slice(0, 8).map((u, i) => (
                                    <div key={i} className="dt-usage"><code>{u.path}</code><span>{u.label}</span></div>
                                ))}
                                {deleteUsages.length > 8 && <p className="dt-note">…ещё {deleteUsages.length - 8}</p>}
                            </div>
                        </>
                    ) : <p className="dt-note" style={{ marginTop: 8 }}>Ссылок не найдено — удаление безопасно.</p>}
                    <p className="dt-note">Отмена — кнопка «Вернуть» внизу списка или Ctrl+Z.</p>
                </div>}
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    setPendingDelete(null);
                    removeWithUndo(id);
                }} />
        </div>
    );
};
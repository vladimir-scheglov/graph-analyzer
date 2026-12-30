import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { useIdleMemo } from "../../perf/use-idle-memo";
import { useEditorStore } from "../../store/editor-store";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { toast } from "../../ui/toast";
import { Highlight, matchesQuery, parseSearchQuery } from "../../ui/search";
import { readDensity, writeDensity, DensityToggle, type Density } from "../../ui/density";
import { cx, EmptyState, IssueBadge, Kbd, SearchField, Segmented } from "../entities/ui";
import { useCollapsed, CollapseButton } from "../../ui/collapse";
import { DataRuleDetail } from "./DataRuleDetail";
import { BulkUndoBar, type BulkAction } from "./BulkUndoBar";
import { RuiIcon } from "../menus/menu-icons";
import {
    arr, str, readRules, validateRule, effectMeta, EFFECTS, TARGETS,
    type DataRuleEffect, type DataRuleTarget,
} from "./dataRules-model";
import { addRule, removeRules, snapshotSection, restoreSection, RULE_TEMPLATES, applyTemplate } from "./dataRules-handlers";

export const RULE_DELETE_EVENT = "dataRule:request-delete";
const DENSITY_KEY = "dc.dataRules.density";
const EMPTY_RULE_INFO = new Map<string, { errors: number; warnings: number }>();
type Filter = "all" | DataRuleEffect | "issues";

export const DataRulesSection: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
    const [pendingDelete, setPendingDelete] = useState<string | null>(null);
    const [checked, setChecked] = useState<Set<string>>(() => new Set());
    const [bulkDelete, setBulkDelete] = useState(false);
    const [creating, setCreating] = useState(false);
    const [bulk, setBulk] = useState<BulkAction | null>(null);
    const [draft, setDraft] = useState<{ name: string; target: DataRuleTarget; effect: DataRuleEffect; entity: string; template: string }>({
        name: "", target: "entity", effect: "hidden", entity: "", template: "",
    });
    const { collapsed, setCollapsed } = useCollapsed("dataRules.list");
    const itemRefs = useRef(new Map<string, HTMLButtonElement>());
    const bulkSeq = useRef(0);

    const rules = useMemo(() => readRules(schema), [schema]);
    const total = rules.length;
    const sq = useMemo(() => parseSearchQuery(query), [query]);
    const compact = density === "compact";

    const selectedId = useMemo(() => {
        const k = typeof selectionKey === "string" ? selectionKey : "";
        return k.startsWith("dataRule:") ? k.slice(9).split("/")[0] || null : null;
    }, [selectionKey]);

    // P21: валидация всех правил — в idle, не блокирует коммит/ввод.
    const infoState = useIdleMemo(() => {
        const map = new Map<string, { errors: number; warnings: number }>();
        for (const r of rules) {
            const v = validateRule(schema, r);
            map.set(r.id, { errors: v.errors, warnings: v.warnings });
        }
        return map;
    }, [rules, schema]);
    const info = infoState.value ?? EMPTY_RULE_INFO;

    const totals = useMemo(() => {
        let errors = 0, warnings = 0;
        for (const v of info.values()) { errors += v.errors; warnings += v.warnings; }
        return { errors, warnings };
    }, [info]);

    const counts = useMemo(() => {
        const c: Record<string, number> = { all: total, issues: 0 };
        for (const e of EFFECTS) c[e.value] = 0;
        for (const r of rules) {
            c[r.effect] = (c[r.effect] ?? 0) + 1;
            const i = info.get(r.id);
            if ((i?.errors ?? 0) + (i?.warnings ?? 0) > 0) c.issues++;
        }
        return c;
    }, [rules, total, info]);

    const visible = useMemo(() => rules.filter((r) => {
        if (filter === "issues") { const i = info.get(r.id); if (!((i?.errors ?? 0) + (i?.warnings ?? 0))) return false; }
        else if (filter !== "all" && r.effect !== filter) return false;
        return matchesQuery(sq, { id: r.id, names: [r.name, r.description, r.entity, r.linkage, r.attribute] });
    }), [rules, filter, sq, info]);

    const entities = useMemo(() => arr((schema as any)?.entities).map((e: any) => ({
        value: str(e.id), label: str(e.name) || str(e.id),
    })), [schema]);

    useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);
    useEffect(() => {
        const h = (e: Event) => setPendingDelete(str((e as CustomEvent<string>).detail) || null);
        window.addEventListener(RULE_DELETE_EVENT, h);
        return () => window.removeEventListener(RULE_DELETE_EVENT, h);
    }, []);
    useEffect(() => {
        if (!selectedId || collapsed) return;
        itemRefs.current.get(selectedId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, [selectedId, collapsed, density, total]);

    const removeWithUndo = (ids: string[]) => {
        const snap = snapshotSection(doc, ["dataRules"]);
        let n = 0;
        commit((d) => { n = removeRules(d, ids); });
        if (selectedId && ids.includes(selectedId)) select(null);
        setBulk({
            key: ++bulkSeq.current,
            label: n > 1 ? `Удалено правил: ${n}` : "Правило удалено",
            detail: "Данные объектов не изменялись",
            tone: "remove",
            undo: () => commit((d) => { restoreSection(d, snap); }),
        });
    };

    const create = () => {
        const tpl = RULE_TEMPLATES.find((t) => t.id === draft.template);
        let id = "";
        commit((d) => {
            id = addRule(d, {
                name: draft.name || tpl?.label || "Новое правило",
                target: tpl?.target ?? draft.target,
                effect: tpl?.effect ?? draft.effect,
                entity: draft.entity || entities[0]?.value,
            });
            if (tpl) applyTemplate(d, id, tpl, draft.entity || entities[0]?.value, []);
        });
        setCreating(false);
        setDraft({ name: "", target: "entity", effect: "hidden", entity: "", template: "" });
        if (id) { select(`dataRule:${id}`); toast.success("Правило создано", "Настройте условие и эффект"); }
    };

    const toggleCheck = (id: string) => setChecked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

    const onKeyDown = (e: React.KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const ids = visible.map((r) => r.id);
        if (!ids.length) return;
        const i = selectedId ? ids.indexOf(selectedId) : -1;
        const next = ids[Math.min(ids.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
        if (next) select(`dataRule:${next}`);
    };

    return (
        <div className={cx("dc-section", "ent", "dr", compact && "ent--compact")}>
            <div className="dr-modebar">
                <span className="dr-modebar__title">Правила данных</span>
                <span className="dr-modebar__stat"><b>{total}</b> правил</span>
                {totals.errors > 0 && <span className="dr-modebar__alarm">✕ {totals.errors}</span>}
                {totals.warnings > 0 && <span className="dr-modebar__warn">⚠ {totals.warnings}</span>}
                <div className="dr-modebar__spacer" />
                <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={() => setCreating(true)}>+ Правило</button>
            </div>

            <div className="ent-layout">
                <aside className={cx("ent-list", collapsed && "ent-list--collapsed")} onKeyDown={onKeyDown}>
                    {collapsed ? (
                        <div className="ent-list__rail">
                            <CollapseButton collapsed axis="horizontal" double variant="rail" onToggle={() => setCollapsed(false)} title="Развернуть список" />
                            <span className="ent-list__rail-count">{total}</span>
                            <span className="ent-list__rail-glyph" aria-hidden="true">⚖</span>
                        </div>
                    ) : (
                        <>
                            <div className="ent-list__head">
                                <div className="ent-list__title-row">
                                    <span className="ent-list__title">Правила</span>
                                    <span className="ent-list__count">{total}</span>
                                    <span className="ent-list__spacer" />
                                    <CollapseButton collapsed={false} axis="horizontal" size="sm" variant="ghost" double onToggle={() => setCollapsed(true)} title="Свернуть панель" />
                                </div>
                                <div className="ent-list__search-row">
                                    <SearchField className="ent-list__search" value={query} onChange={setQuery}
                                        placeholder="Поиск: правило, сущность…" idOnlyPlaceholder="Поиск только по ID…" allowIdOnly />
                                    <button className="ent-btn ent-btn--primary ent-btn--square" title="Новое правило" onClick={() => setCreating(true)}>+</button>
                                </div>
                                <div className="dr-filterbar">
                                    <Segmented active={filter} onChange={(k) => setFilter(k as Filter)}
                                        tabs={[
                                            { key: "all", label: "Все", count: counts.all },
                                            ...EFFECTS.map((e) => ({ key: e.value, label: e.glyph, count: counts[e.value] ?? 0, title: e.label })),
                                            { key: "issues", label: "⚠", count: counts.issues, title: "С замечаниями" },
                                        ]} />
                                </div>
                                <div className="ent-list__viewbar">
                                    <span className="dc-resultcount"><b>{visible.length}</b><span>/ {total}</span></span>
                                    <span className="ent-list__spacer" />
                                    <DensityToggle value={density} onChange={setDensity} />
                                </div>
                                {sq.idOnly && <div className="dc-searchmode"><span className="dc-searchmode__tag"># ID</span> поиск только по идентификаторам</div>}
                            </div>

                            {checked.size > 0 && (
                                <div className="dr-bulk">
                                    <span>{checked.size} выбрано</span>
                                    <button className="dr-btn dr-btn--danger" onClick={() => setBulkDelete(true)}>× Удалить</button>
                                    <button className="dr-btn dr-btn--ghost" onClick={() => setChecked(new Set())}>Снять</button>
                                </div>
                            )}

                            <div className="ent-list__items ent-scroll">
                                {total === 0 && (
                                    <div className="ent-empty" style={{ padding: "30px 14px" }}>
                                        <div className="ent-empty__icon">⚖</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Правил данных нет</div>
                                        <div className="ent-empty__hint">Правила скрывают поля, запрещают правку, требуют заполнения и ограничивают справочники — по условию на RQL.</div>
                                        <button className="ent-btn ent-btn--primary" onClick={() => setCreating(true)}>+ Создать правило</button>
                                    </div>
                                )}
                                {total > 0 && visible.length === 0 && (
                                    <div className="ent-empty" style={{ padding: "28px 12px" }}>
                                        <div className="ent-empty__icon">⌕</div>
                                        <div className="ent-empty__title" style={{ fontSize: 13 }}>Ничего не найдено</div>
                                        <button className="ent-btn ent-btn--sm" onClick={() => { setQuery(""); setFilter("all"); }}>↺ Сбросить</button>
                                    </div>
                                )}
                                {visible.map((r, i) => {
                                    const meta = info.get(r.id);
                                    const em = effectMeta(r.effect);
                                    return (
                                        <div key={r.id} className={cx("dr-item", r.id === selectedId && "dr-item--active")}
                                            style={{ ["--item-accent" as never]: `var(${em.hue})`, animationDelay: `${Math.min(i * 14, 160)}ms` }}>
                                            <input type="checkbox" className="dr-item__check" checked={checked.has(r.id)}
                                                onChange={() => toggleCheck(r.id)} aria-label={`Выбрать ${r.id}`} />
                                            <button type="button"
                                                ref={(el) => { if (el) itemRefs.current.set(r.id, el); else itemRefs.current.delete(r.id); }}
                                                className="dr-item__body" onClick={() => select(`dataRule:${r.id}`)}
                                                title={`${r.name || r.id}\n${em.label}`}>
                                                <span className="dr-item__row">
                                                    <span className="dr-item__glyph">{em.glyph}</span>
                                                    <span className="dr-item__name"><Highlight text={r.name || r.id} query={sq.text} /></span>
                                                    <IssueBadge errors={meta?.errors ?? 0} warnings={meta?.warnings ?? 0} />
                                                </span>
                                                <span className="dr-item__id"><Highlight text={r.id} query={sq.text} /></span>
                                                <span className="dr-item__badges">
                                                    <span className="dr-item__effect" style={{ ["--k" as never]: `var(${em.hue})` }}>{em.label}</span>
                                                    {(r.entity || r.linkage) && (
                                                        <span className="dr-item__entity">◈ <Highlight text={r.entity || r.linkage} query={sq.text} /></span>
                                                    )}
                                                </span>
                                            </button>
                                            <span className="dr-item__delete" role="button" title="Удалить"
                                                onClick={(e) => { e.stopPropagation(); setPendingDelete(r.id); }}>×</span>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="ent-list__foot">
                                <Kbd>↑</Kbd><Kbd>↓</Kbd> переключение · <Kbd>#</Kbd> поиск по ID
                            </div>
                        </>
                    )}
                </aside>
                <main className="ent-main"><DataRuleDetail /></main>
            </div>

            {creating && (
                <div className="dc-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setCreating(false); }}>
                    <div className="dc-modal dr-newmodal" onMouseDown={(e) => e.stopPropagation()}>
                        <h3 className="dc-modal__title">Новое правило данных</h3>
                        <div className="dc-modal__body dr-form">
                            <label className="dr-form__field">
                                <span className="dr-form__label">Название правила</span>
                                <input autoFocus className="dr-input dr-input--lg" value={draft.name}
                                    placeholder="Обязательные поля при подтверждении"
                                    onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                            </label>
                            <label className="dr-form__field">
                                <span className="dr-form__label">Шаблон</span>
                                <select className="dr-input dr-input--lg" value={draft.template}
                                    onChange={(e) => setDraft({ ...draft, template: e.target.value })}>
                                    <option value="">Без шаблона</option>
                                    {[...new Set(RULE_TEMPLATES.map((t) => t.group))].map((g) => (
                                        <optgroup key={g} label={g}>
                                            {RULE_TEMPLATES.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                                        </optgroup>
                                    ))}
                                </select>
                            </label>
                            {!draft.template && (
                                <>
                                    <div className="dr-form__field">
                                        <span className="dr-form__label">Объект правила</span>
                                        <Segmented active={draft.target} onChange={(k) => setDraft({ ...draft, target: k as DataRuleTarget })}
                                            tabs={TARGETS.map((t) => ({ key: t.value, label: `${t.glyph} ${t.short}`, title: t.hint }))} />
                                    </div>
                                    <div className="dr-form__field">
                                        <span className="dr-form__label">Эффект</span>
                                        <Segmented active={draft.effect} onChange={(k) => setDraft({ ...draft, effect: k as DataRuleEffect })}
                                            tabs={EFFECTS.map((e) => ({ key: e.value, label: `${e.glyph} ${e.short}`, title: e.hint }))} />
                                    </div>
                                </>
                            )}
                            <label className="dr-form__field">
                                <span className="dr-form__label">Сущность</span>
                                <select className="dr-input dr-input--lg" value={draft.entity}
                                    onChange={(e) => setDraft({ ...draft, entity: e.target.value })}>
                                    <option value="">Первая доступная</option>
                                    {entities.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                                </select>
                            </label>
                            <p className="dr-form__hint">
                                {draft.template ? RULE_TEMPLATES.find((t) => t.id === draft.template)?.hint : effectMeta(draft.effect).hint}
                            </p>
                        </div>
                        <div className="dc-modal__actions">
                            <button className="ent-btn" onClick={() => setCreating(false)}>Отмена</button>
                            <button className="ent-btn ent-btn--primary" onClick={create}>Создать правило</button>
                        </div>
                    </div>
                </div>
            )}

            <BulkUndoBar action={bulk} onDismiss={() => setBulk(null)} />

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Удалить правило «${pendingDelete}»?`}
                confirmLabel="Удалить правило"
                description={<div className="ent">
                    <p style={{ marginTop: 8 }}>Правило перестанет применяться к объектам домена. Данные не изменяются.</p>
                </div>}
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const id = pendingDelete;
                    setPendingDelete(null);
                    removeWithUndo([id]);
                }} />

            <ConfirmDialog
                open={bulkDelete}
                title={`Удалить ${checked.size} правил?`}
                confirmLabel="Удалить правила"
                description={<div className="ent"><p style={{ marginTop: 8 }}>Выбранные правила перестанут применяться. Данные не изменяются.</p></div>}
                onCancel={() => setBulkDelete(false)}
                onConfirm={() => {
                    const ids = [...checked];
                    setChecked(new Set()); setBulkDelete(false);
                    removeWithUndo(ids);
                }} />
        </div>
    );
};
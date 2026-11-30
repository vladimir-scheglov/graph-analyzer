import { useEffect, useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../../store/editor-store";
import { toast } from "../../../ui/toast";
import { ConfirmDialog } from "../../../ui/ConfirmDialog";
import { ANY, countUnit, cx, isPublishedId, itemIdError, memberState, reachableFrom, rowIssues, targetsOf } from "../dt-model";
import {
    addItem, addItems, applyPreset, autoColor, clearTransitions, moveItem, removeItem,
    renameItem, SCHEMES, setColor, setInitial, setItemField, setTargets, toggleFinal,
    toggleTransition, type FlowPreset,
} from "../dt-handlers";
import {
    Block, BulkDialog, Chip, ColorCell, Empty, Field, Find, Inline, IssueMark,
    MemberBadge,
    MiniPicker, PaletteTool, Pill, Seg, Spacer, Toggle, Toolbar, useItemFocus,
    useRowDrag, useUndo, type EditorProps,
} from "../dt-ui";
const PRESETS: Array<{ key: FlowPreset; label: string; hint: string }> = [
    { key: "chain", label: "Цепочка", hint: "Каждый статус → следующий по порядку" },
    { key: "fromInitial", label: "Из начального", hint: "Начальный → все остальные" },
    { key: "backToInitial", label: "Возврат", hint: "Все → начальный" },
    { key: "toFinals", label: "В конечные", hint: "Все → каждый конечный" },
    { key: "all", label: "Все переходы", hint: "Любой → любой, кроме себя" },
];

export const WorkflowEditor: FC<EditorProps> = ({ record, validation, prefs, patch, published }) => {
    const commit = useEditorStore((s) => s.commit);
    const dtId = record.id;

    const [open, setOpen] = useState<Set<string>>(() => new Set());
    const [query, setQuery] = useState("");
    const [bulk, setBulk] = useState(false);
    const [pending, setPending] = useState<{ index: number; id: string } | null>(null);
    const [bulkFlow, setBulkFlow] = useState<"clear" | null>(null);
    const [quickFrom, setQuickFrom] = useState("");
    const [quickTo, setQuickTo] = useState("");
    const { register, focus, flash } = useItemFocus();
    const undo = useUndo(dtId);

    const statuses = record.statuses;
    const ids = useMemo(() => statuses.map((s) => s.id), [statuses]);
    const initial = record.initial;
    const finals = record.finals;
    const transitions = record.transitions;

    const nameOf = (id: string) => statuses.find((s) => s.id === id)?.name || id;
    const colorOf = (id: string) => statuses.find((s) => s.id === id)?.color ?? "";
    const reach = useMemo(() => reachableFrom(initial, ids, transitions), [initial, ids.join("|"), transitions]);
    const initialValid = !!initial && ids.includes(initial);
    const matrixIds = [ANY, ...ids];
    const has = (from: string, to: string) => transitions.some((t) => t.from === from && t.to === to);

    const q = query.trim().toLowerCase();
    const shown = useMemo(() => statuses.filter((s) => !q
        || s.id.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)), [statuses, q]);

    const statusOptions = useMemo(() => statuses.map((s) => ({
        value: s.id,
        label: s.name || s.id,
        hue: s.color || undefined,
        glyph: s.id === initial ? "★" : finals.includes(s.id) ? "⚑" : "⇄",
    })), [statuses, initial, finals.join("|")]);

    const drag = useRowDrag((from, to) => { commit((d) => { moveItem(d, dtId, from, to); }); }, statuses.length > 1 && !q);

    const toggle = (id: string) => setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const addOne = () => {
        let id: string | null = null;
        commit((d) => { id = addItem(d, dtId); });
        if (id) { focus(id); toast.success(`Статус «${id}» добавлен`); }
    };

    const recolor = () => {
        let c = 0;
        undo.run("Автоцвета", () => { commit((d) => { c = autoColor(d, dtId, prefs.scheme); }); });
        toast[c ? "success" : "info"](c ? `Окрашено статусов: ${c}` : "Нечего раскрашивать");
    };

    const runPreset = (mode: FlowPreset, label: string) => {
        let n = 0;
        undo.run(label, () => { commit((d) => { n = applyPreset(d, dtId, mode); }); });
        toast[n ? "success" : "info"](n ? `${label}: +${n}` : "Такие переходы уже есть");
    };

    const quickAdd = () => {
        if (!quickFrom || !quickTo || quickFrom === quickTo) return;
        commit((d) => { toggleTransition(d, dtId, quickFrom, quickTo); });
        toast.success(`Переход ${nameOf(quickFrom)} → ${nameOf(quickTo)}`);
        setQuickTo("");
    };

    // Клик по статусу на диаграмме (отдельная таба) — раскрыть и подсветить строку.
    useEffect(() => {
        const h = (e: Event) => {
            const id = (e as CustomEvent<string>).detail;
            if (!id) return;
            setQuery("");
            setOpen((prev) => new Set(prev).add(id));
            focus(id);
        };
        window.addEventListener("dtwf:focus-status", h);
        return () => window.removeEventListener("dtwf:focus-status", h);
    }, [focus]);

    return (
        <div className="dt-editor">
            <Block title="Начальный и конечные статусы" tone="--dt-violet"
                hint="Начальный обязателен по схеме — очистка недоступна">
                <div className="dt-lanes">
                    <div className="dt-lane">
                        <span className="dt-lane__label">Начальный</span>
                        <div className="dt-lane__picks">
                            {statuses.map((s) => (
                                <button key={s.id} type="button"
                                    className={cx("dt-pick", s.id === initial && "on")}
                                    style={{ ["--c" as never]: colorOf(s.id) || "var(--dt-violet)" }}
                                    title={s.id === initial ? "Начальный статус" : `Сделать «${nameOf(s.id)}» начальным`}
                                    onClick={() => {
                                        if (s.id === initial) return;
                                        commit((d) => { setInitial(d, dtId, s.id); });
                                    }}>
                                    <span className="dt-pick__dot" />
                                    {nameOf(s.id)}
                                </button>
                            ))}
                            {!statuses.length && <span className="dt-dim">Статусов нет</span>}
                        </div>
                    </div>

                    {!initialValid && ids.length > 0 && (
                        <div className="dt-fixline">
                            <span>{initial ? `Статус «${initial}» отсутствует в списке.` : "Начальный статус не задан."}</span>
                            <button className="ent-btn ent-btn--sm ent-btn--primary"
                                onClick={() => { commit((d) => { setInitial(d, dtId, ids[0]); }); }}>
                                Назначить «{nameOf(ids[0])}»
                            </button>
                        </div>
                    )}

                    <div className="dt-lane">
                        <span className="dt-lane__label">Конечные</span>
                        <div className="dt-lane__picks">
                            {statuses.map((s) => {
                                const on = finals.includes(s.id);
                                return (
                                    <button key={s.id} type="button"
                                        className={cx("dt-pick", "dt-pick--final", on && "on")}
                                        style={{ ["--c" as never]: colorOf(s.id) || "var(--dt-success)" }}
                                        title={on ? "Убрать из конечных" : "Сделать конечным"}
                                        onClick={() => { commit((d) => { toggleFinal(d, dtId, s.id); }); }}>
                                        <span className="dt-pick__flag">{on ? "⚑" : "○"}</span>{nameOf(s.id)}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    {!finals.length && ids.length > 0 && <p className="ent-hint">Конечные статусы не заданы — процесс выглядит незавершённым.</p>}
                </div>
            </Block>

            <Block title="Статусы" tone="--dt-violet"
                extra={<Pill tone="info">{statuses.length} {countUnit("Workflow", statuses.length)} · {reach.size}/{ids.length} достижимы</Pill>}>
                <Toolbar>
                    <Find value={query} onChange={setQuery} />
                    <Spacer />
                    {undo.node}
                    <PaletteTool scheme={prefs.scheme} schemes={SCHEMES} disabled={!statuses.length}
                        onScheme={(s) => patch({ scheme: s })} onApply={recolor} />
                    <button className="ent-btn ent-btn--sm" onClick={() => setOpen(new Set(statuses.map((s) => s.id)))}
                        title="Развернуть описания и переходы всех статусов">▾ Все</button>
                    <button className="ent-btn ent-btn--sm" onClick={() => setOpen(new Set())} title="Свернуть все">▴ Скрыть</button>
                    <button className="ent-btn ent-btn--sm" onClick={() => setBulk(true)}>⇶ Списком</button>
                    <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={addOne}>+ Статус</button>
                </Toolbar>

                {!statuses.length ? (
                    <Empty icon="⇄" title="Статусов нет" hint="Рабочему процессу нужны минимум два статуса: начальный и конечный."
                        action={<button className="ent-btn ent-btn--primary ent-btn--sm" onClick={addOne}>+ Добавить статус</button>} />
                ) : shown.length === 0 ? (
                    <Empty icon="⌕" title="Ничего не найдено"
                        action={<button className="ent-btn ent-btn--sm" onClick={() => setQuery("")}>↺ Сбросить поиск</button>} />
                ) : (
                    <div className="ent-table-wrap ent-scroll">
                        <table className="ent-table">
                            <thead>
                                <tr>
                                    <th style={{ width: 32 }} />
                                    <th style={{ width: 40 }} className="dt-th-c">№</th>
                                    <th style={{ width: 176 }} className="dt-th-in">ID</th>
                                    <th className="dt-th-in">Название</th>
                                    <th style={{ width: 58 }} className="dt-th-c">Цвет</th>
                                    <th style={{ width: 46 }} className="dt-th-c" title="Начальный статус">★</th>
                                    <th style={{ width: 46 }} className="dt-th-c" title="Конечный статус">⚑</th>
                                    <th style={{ width: 68 }} className="dt-th-c">Скрыт</th>
                                    <th style={{ width: 128 }} />
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((s) => {
                                    const i = s.index;
                                    const isOpen = open.has(s.id);
                                    const isInit = s.id === initial;
                                    const isFinal = finals.includes(s.id);
                                    const dead = !!initial && !reach.has(s.id);
                                    const stuck = ids.length > 1 && !targetsOf(record, s.id).length && !isFinal;
                                
                                    return (
                                        <>
                                            <tr key={s.id} ref={register(s.id) as any}
                                                className={cx(drag.rowClass(i), flash === s.id && "dt-flash",
                                                    isInit && "dt-row--init", isFinal && "dt-row--final")}
                                                {...drag.rowProps(i)}>
                                                <td><span className="dt-grip" {...(drag.handleProps(i) as any)} title="Перетащите, чтобы изменить порядок">⋮⋮</span></td>
                                                <td className="dt-ord">{i + 1}</td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <Inline value={s.id} mono validate={itemIdError}
                                                        onCommit={(next) => {
                                                            if (next === s.id) return;
                                                            let ok = false;
                                                            commit((d) => { ok = renameItem(d, dtId, i, next); });
                                                            if (ok) { focus(next); toast.success(`ID: ${next}`, "initial, finals, переходы и цвета обновлены"); }
                                                            else toast.error("ID не изменён", "Латиница, цифры, _, до 30 символов; без дубликатов");
                                                        }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <div className="dt-namecell">
                                                        <Inline value={s.name} placeholder="Отображаемое имя"
                                                            onCommit={(next) => { commit((d) => { setItemField(d, dtId, i, "name", next || undefined); }); }} />
                                                        {dead && <Pill tone="warn" title="Из начального статуса сюда нет ни одного пути">недостижим</Pill>}
                                                        {stuck && <Pill tone="warn" title="Нет исходящих переходов, и статус не конечный">тупик</Pill>}
                                                        <MemberBadge info={published} id={s.id}
                                                            newLabel="новый" noun="Статус" />
                                                    </div>
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <ColorCell value={s.color} onChange={(c) => { commit((d) => { setColor(d, dtId, s.id, c); }); }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <button type="button" className={cx("dt-star", isInit && "on")}
                                                        title={isInit ? "Начальный статус" : "Сделать начальным"}
                                                        onClick={() => { commit((d) => { setInitial(d, dtId, s.id); }); }}>★</button>
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <button type="button" className={cx("dt-flag", isFinal && "on")}
                                                        title={isFinal ? "Конечный статус — убрать" : "Сделать конечным"}
                                                        onClick={() => { commit((d) => { toggleFinal(d, dtId, s.id); }); }}>⚑</button>
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <Toggle small checked={s.hidden}
                                                        title="Скрытый статус недоступен для ручного выбора, но читается в объектах и фильтрах"
                                                        onChange={(h) => { commit((d) => { setItemField(d, dtId, i, "hidden", h ? true : undefined); }); }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <div className="ent-row-actions">
                                                        <IssueMark issues={rowIssues(validation, "statuses", i)} />
                                                        <button className="ent-iconbtn dt-rowbtn"
                                                            title={isOpen ? "Свернуть описание и переходы" : "Описание и переходы"}
                                                            onClick={() => toggle(s.id)}>{isOpen ? "▴" : "▾"}</button>
                                                        <button className="ent-iconbtn ent-iconbtn--danger dt-rowbtn"
                                                            disabled={statuses.length <= 1}
                                                            title={statuses.length <= 1 ? "Последний статус удалить нельзя" : "Удалить статус"}
                                                            onClick={() => setPending({ index: i, id: s.id })}>×</button>
                                                    </div>
                                                </td>
                                            </tr>
                                            {isOpen && (
                                                <tr key={`${s.id}-x`} className="dt-subrow">
                                                    <td colSpan={9}>
                                                        <div className="ent-grid">
                                                            <Field label="Описание" wide help="Назначение статуса — видно только в схеме">
                                                                <Inline value={s.description} placeholder="Когда объект находится в этом статусе"
                                                                    onCommit={(next) => { commit((d) => { setItemField(d, dtId, i, "description", next || undefined); }); }} />
                                                            </Field>
                                                        </div>
                                                        <div className="dt-targets">
                                                            <span className="dt-targets__label">Переходы из «{nameOf(s.id)}»</span>
                                                            <div className="dt-targets__list">
                                                                {ids.filter((x) => x !== s.id).map((to) => (
                                                                    <Chip key={to} on={has(s.id, to)} hue={colorOf(to) || undefined}
                                                                        onClick={() => { commit((d) => { toggleTransition(d, dtId, s.id, to); }); }}>
                                                                        {nameOf(to)}
                                                                    </Chip>
                                                                ))}
                                                                <button className="ent-btn ent-btn--sm" title="Разрешить все переходы"
                                                                    onClick={() => { commit((d) => { setTargets(d, dtId, s.id, ids.filter((x) => x !== s.id)); }); }}>все</button>
                                                                <button className="ent-btn ent-btn--sm ent-btn--danger" title="Убрать все переходы"
                                                                    onClick={() => { commit((d) => { setTargets(d, dtId, s.id, []); }); }}>×</button>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </Block>

            <Block title="Переходы" tone="--dt-info"
                hint={prefs.matrix ? "Строка — откуда, столбец — куда. Клик переключает переход." : "Разрешённые цели для каждого статуса."}
                extra={<Pill tone="info">{statuses.length} {countUnit("Workflow", statuses.length)} · {reach.size}/{ids.length} достижимы</Pill>}>
                <Toolbar>
                    <Seg active={prefs.matrix ? "matrix" : "list"} onChange={(k) => patch({ matrix: k === "matrix" })}
                        tabs={[
                            { key: "matrix", label: "▦ Матрица", title: "Таблица «откуда → куда»" },
                            { key: "list", label: "☰ Список", title: "Разрешённые цели по каждому статусу" },
                        ]} />
                    <Seg active="presets" onChange={(k) => runPreset(k as FlowPreset, PRESETS.find((p) => p.key === k)?.label ?? "")}
                        tabs={PRESETS.map((p) => ({ key: p.key, label: p.label, title: p.hint }))} />
                    <Spacer />
                    <button className="ent-btn ent-btn--sm ent-btn--danger" disabled={!transitions.length}
                        onClick={() => setBulkFlow("clear")}>× Очистить</button>
                </Toolbar>

                <div className="dt-quick">
                    <span className="dt-quick__label">Быстрый переход</span>
                    <MiniPicker value={quickFrom} placeholder="Откуда…" glyph="⇄" title="Исходный статус"
                        options={statusOptions} onChange={setQuickFrom} />
                    <span className="dt-quick__arrow">→</span>
                    <MiniPicker value={quickTo} placeholder="Куда…" glyph="⇄" title="Целевой статус"
                        options={statusOptions.filter((o) => o.value !== quickFrom)} onChange={setQuickTo} />
                    <button className="ent-btn ent-btn--sm ent-btn--primary" disabled={!quickFrom || !quickTo}
                        onClick={quickAdd}>Добавить</button>
                </div>

                {prefs.matrix ? (
                    <div className="dt-matrixwrap ent-scroll">
                        <div className="dt-matrix" style={{ gridTemplateColumns: `150px repeat(${matrixIds.length}, 32px)` }}>
                            <span className="dt-matrix__corner">откуда ↓ / куда →</span>
                            {matrixIds.map((to) => (
                                <span key={`h-${to}`} className={cx("dt-matrix__ch", to === ANY && "any")}
                                    title={to === ANY ? "Любой статус" : to}>
                                    {to === ANY ? "*" : to.slice(0, 4)}
                                </span>
                            ))}
                            {matrixIds.map((from) => (
                                <div key={`r-${from}`} className="dt-matrix__row"
                                    style={{ gridTemplateColumns: `150px repeat(${matrixIds.length}, 32px)` }}>
                                    <span className={cx("dt-matrix__rh", from === ANY && "any", from === initial && "init")}>
                                        {from === ANY ? "* любой" : nameOf(from)}
                                    </span>
                                    {matrixIds.map((to) => {
                                        const self = from === to && from !== ANY;
                                        const on = has(from, to);
                                        return (
                                            <button key={`${from}-${to}`} type="button" disabled={self}
                                                className={cx("dt-cell", on && "on", self && "self")}
                                                style={{ ["--c" as never]: colorOf(from) || "var(--dt-primary)" }}
                                                title={self ? "Переход в себя разрешён всегда" : `${from} → ${to}`}
                                                onClick={() => { commit((d) => { toggleTransition(d, dtId, from, to); }); }}>
                                                {on ? "→" : ""}
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="dt-tlist">
                        {matrixIds.map((from) => (
                            <div key={from} className="dt-trow">
                                <span className={cx("dt-trow__from", from === initial && "init")}>
                                    {from === ANY ? "* любой" : nameOf(from)}
                                </span>
                                <div className="dt-trow__tos">
                                    {matrixIds.filter((x) => x !== from || from === ANY).map((to) => (
                                        <Chip key={to} on={has(from, to)} hue={colorOf(to) || undefined}
                                            onClick={() => { commit((d) => { toggleTransition(d, dtId, from, to); }); }}>
                                            {to === ANY ? "*" : nameOf(to)}
                                        </Chip>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Block>

            <BulkDialog open={bulk} title="Статусы списком" unit="статусов" existing={ids}
                onCancel={() => setBulk(false)}
                onApply={(rows) => {
                    undo.run(`Добавлено ${rows.length}`, () => { commit((d) => { addItems(d, dtId, rows); }); });
                    setBulk(false);
                    toast.success(`Добавлено статусов: ${rows.length}`);
                }} />

            <ConfirmDialog
                open={!!pending}
                title={`Удалить статус «${pending?.id ?? ""}»?`}
                confirmLabel="Удалить статус"
                description={<div className="dtx">
                    <p className="ent-hint" style={{ marginTop: 8 }}>Начальный, конечные, переходы и цвет будут согласованы автоматически.</p>
                    {pending?.id === initial && <p className="ent-hint" style={{ color: "var(--ent-warning)" }}>Это начальный статус — начальным станет первый оставшийся.</p>}
                    {pending && memberState(published, pending.id) === "published" && (
                        <p className="ent-hint" style={{ color: "var(--ent-danger)" }}>Статус опубликован — объекты в нём потеряют корректное состояние.</p>
                    )}
                    <p className="ent-hint">Отмена — кнопка «Отменить» в панели или Ctrl+Z.</p>
                </div>}
                onCancel={() => setPending(null)}
                onConfirm={() => {
                    if (!pending) return;
                    const t = pending;
                    setPending(null);
                    let ok = false;
                    undo.run(`Удаление «${t.id}»`, () => { commit((d) => { ok = removeItem(d, dtId, t.index); }); });
                    if (ok) toast.success(`Статус «${t.id}» удалён`);
                    else toast.error("Нельзя удалить последний статус", "Массив обязателен и непуст по схеме");
                }} />

            <ConfirmDialog
                open={!!bulkFlow}
                title="Очистить все переходы?"
                confirmLabel="Очистить"
                description={<div className="dtx">
                    <p className="ent-hint" style={{ marginTop: 8 }}>Все {transitions.length} переходов будут удалены. Статусы, начальный и конечные останутся.</p>
                    <p className="ent-hint">Действие можно отменить.</p>
                </div>}
                onCancel={() => setBulkFlow(null)}
                onConfirm={() => {
                    setBulkFlow(null);
                    undo.run("Очистка переходов", () => { commit((d) => { clearTransitions(d, dtId); }); });
                }} />
        </div>
    );
};
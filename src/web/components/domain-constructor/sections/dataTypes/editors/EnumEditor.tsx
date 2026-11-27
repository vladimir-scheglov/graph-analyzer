import { useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../../store/editor-store";
import { toast } from "../../../ui/toast";
import { ConfirmDialog } from "../../../ui/ConfirmDialog";
import { countUnit, cx, isPublishedId, itemIdError, memberState, rowIssues, valueUsages } from "../dt-model";
import { addItem, addItems, autoColor, moveItem, removeItem, renameItem, SCHEMES, setColor, setItemField } from "../dt-handlers";
import {
    Block, BulkDialog, ColorCell, Empty, Field, Find, Inline, IssueMark,
    MemberBadge,
    PaletteTool, Pill, Spacer, Toggle, Toolbar, useItemFocus, useRowDrag, useUndo,
    type EditorProps,
} from "../dt-ui";

export const EnumEditor: FC<EditorProps> = ({ record, validation, prefs, patch, published }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const dtId = record.id;

    const [open, setOpen] = useState<Set<string>>(() => new Set());
    const [query, setQuery] = useState("");
    const [bulk, setBulk] = useState(false);
    const [pending, setPending] = useState<{ index: number; id: string; used: number } | null>(null);
    const { register, focus, flash } = useItemFocus();
    const undo = useUndo(dtId);

    const values = record.values;
    const ids = useMemo(() => values.map((v) => v.id), [values]);
    const usage = useMemo(() => {
        const m = new Map<string, number>();
        for (const id of ids) m.set(id, valueUsages(schema, dtId, id));
        return m;
    }, [schema, dtId, ids.join("|")]);

    const q = query.trim().toLowerCase();
    const shown = useMemo(() => values.filter((v) => !q
        || v.id.toLowerCase().includes(q) || v.name.toLowerCase().includes(q)), [values, q]);

    const drag = useRowDrag((from, to) => { commit((d) => { moveItem(d, dtId, from, to); }); }, values.length > 1 && !q);

    const toggle = (id: string) => setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const addOne = () => {
        let id: string | null = null;
        commit((d) => { id = addItem(d, dtId); });
        if (id) { focus(id); toast.success(`Значение «${id}» добавлено`); }
    };

    const recolor = () => {
        let c = 0;
        undo.run("Автоцвета", () => { commit((d) => { c = autoColor(d, dtId, prefs.scheme); }); });
        toast[c ? "success" : "info"](c ? `Окрашено значений: ${c}` : "Нечего раскрашивать");
    };

    return (
        <div className="dt-editor">
            <Block title="Значения перечисления" tone="--dt-azure"
                hint="Состав фиксируется схемой — пользователи не могут расширять список"
                extra={<Pill tone="info">{values.length} {countUnit("Enum", values.length)}</Pill>}>
                <Toolbar>
                    <Find value={query} onChange={setQuery} />
                    <Spacer />
                    {undo.node}
                    <PaletteTool scheme={prefs.scheme} schemes={SCHEMES} disabled={!values.length}
                        onScheme={(s) => patch({ scheme: s })} onApply={recolor} />
                    <button className="ent-btn ent-btn--sm" onClick={() => setOpen(new Set(values.map((v) => v.id)))}
                        title="Развернуть описания всех значений">▾ Все</button>
                    <button className="ent-btn ent-btn--sm" onClick={() => setOpen(new Set())}
                        title="Свернуть все описания">▴ Скрыть</button>
                    <button className="ent-btn ent-btn--sm" onClick={() => setBulk(true)} title="Добавить значения списком">⇶ Списком</button>
                    <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={addOne}>+ Значение</button>
                </Toolbar>

                {!values.length ? (
                    <Empty icon="≡" title="Значений нет"
                        hint="Перечисление обязано содержать хотя бы одно значение — иначе раздел не пройдёт валидацию схемы."
                        action={<button className="ent-btn ent-btn--primary ent-btn--sm" onClick={addOne}>+ Добавить значение</button>} />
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
                                    <th style={{ width: 188 }} className="dt-th-in">ID</th>
                                    <th className="dt-th-in">Название</th>
                                    <th style={{ width: 58 }} className="dt-th-c">Цвет</th>
                                    <th style={{ width: 68 }} className="dt-th-c">Скрыто</th>
                                    <th style={{ width: 72 }} className="dt-th-c">Ссылки</th>
                                    <th style={{ width: 128 }} />
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((v) => {
                                    const i = v.index;
                                    const isOpen = open.has(v.id);
                                    const used = usage.get(v.id) ?? 0;
                                    return (
                                        <>
                                            <tr key={v.id} ref={register(v.id) as any}
                                                className={cx(drag.rowClass(i), flash === v.id && "dt-flash")}
                                                {...drag.rowProps(i)}>
                                                <td><span className="dt-grip" {...(drag.handleProps(i) as any)} title="Перетащите, чтобы изменить порядок">⋮⋮</span></td>
                                                <td className="dt-ord">{i + 1}</td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <Inline value={v.id} mono validate={itemIdError}
                                                        onCommit={(next) => {
                                                            if (next === v.id) return;
                                                            let ok = false;
                                                            commit((d) => { ok = renameItem(d, dtId, i, next); });
                                                            if (ok) { focus(next); toast.success(`ID: ${next}`, "Цвета обновлены"); }
                                                            else toast.error("ID не изменён", "Латиница, цифры, _, до 30 символов; без дубликатов");
                                                        }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <div className="dt-namecell">
                                                        <Inline value={v.name} placeholder="Отображаемое имя"
                                                            onCommit={(next) => { commit((d) => { setItemField(d, dtId, i, "name", next || undefined); }); }} />
                                                        <MemberBadge info={published} id={v.id}
                                                            newLabel="новое" noun="Значение" />
                                                    </div>
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <ColorCell value={v.color} onChange={(c) => { commit((d) => { setColor(d, dtId, v.id, c); }); }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <Toggle small checked={v.hidden}
                                                        title="Скрытое значение недоступно для выбора, но читается в объектах и фильтрах"
                                                        onChange={(h) => { commit((d) => { setItemField(d, dtId, i, "hidden", h ? true : undefined); }); }} />
                                                </td>
                                                <td>
                                                    {used > 0
                                                        ? <Pill tone="info" title={`Упоминается в схеме: ${used}`}>{used}</Pill>
                                                        : <span className="dt-dim">—</span>}
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <div className="ent-row-actions">
                                                        <IssueMark issues={rowIssues(validation, "values", i)} />
                                                        <button className="ent-iconbtn dt-rowbtn"
                                                            title={isOpen ? "Свернуть описание" : "Описание значения"}
                                                            onClick={() => toggle(v.id)}>{isOpen ? "▴" : "▾"}</button>
                                                        <button className="ent-iconbtn ent-iconbtn--danger dt-rowbtn"
                                                            disabled={values.length <= 1}
                                                            title={values.length <= 1 ? "Последнее значение удалить нельзя" : "Удалить значение"}
                                                            onClick={() => setPending({ index: i, id: v.id, used })}>×</button>
                                                    </div>
                                                </td>
                                            </tr>
                                            {isOpen && (
                                                <tr key={`${v.id}-x`} className="dt-subrow">
                                                    <td colSpan={8}>
                                                        <div className="ent-grid">
                                                            <Field label="Описание" wide help="Назначение значения — видно только в схеме">
                                                                <Inline value={v.description} placeholder="Когда выбирается это значение"
                                                                    onCommit={(next) => { commit((d) => { setItemField(d, dtId, i, "description", next || undefined); }); }} />
                                                            </Field>
                                                        </div>
                                                        <p className="ent-hint">
                                                            В RQL: <code>@{dtId}.{v.id}</code> · в условии: <code>@doc.атрибут = '{v.id}'</code>
                                                        </p>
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

            <BulkDialog open={bulk} title="Значения списком" unit="значений" existing={ids}
                onCancel={() => setBulk(false)}
                onApply={(rows) => {
                    undo.run(`Добавлено ${rows.length}`, () => { commit((d) => { addItems(d, dtId, rows); }); });
                    setBulk(false);
                    toast.success(`Добавлено значений: ${rows.length}`);
                }} />

            <ConfirmDialog
                open={!!pending}
                title={`Удалить значение «${pending?.id ?? ""}»?`}
                confirmLabel="Удалить значение"
                description={<div className="dtx">
                    <p className="ent-hint" style={{ marginTop: 8 }}>
                        Объекты с этим значением потеряют корректное состояние. Цвет удалится вместе со значением.
                    </p>
                    {!!pending?.used && (
                        <p className="ent-hint" style={{ color: "var(--ent-warning)" }}>
                            На значение ссылаются {pending.used} мест в схеме — ссылки станут битыми.
                        </p>
                    )}
                    {pending && memberState(published, pending.id) === "published" && (
                        <p className="ent-hint" style={{ color: "var(--ent-danger)" }}>
                            Значение опубликовано — удаление несовместимо с существующими объектами.
                        </p>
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
                    if (ok) toast.success(`Значение «${t.id}» удалено`);
                    else toast.error("Нельзя удалить последнее значение", "Массив обязателен и непуст по схеме");
                }} />
        </div>
    );
};
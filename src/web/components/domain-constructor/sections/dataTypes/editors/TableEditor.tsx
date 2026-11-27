import { useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../../store/editor-store";
import { toast } from "../../../ui/toast";
import { ConfirmDialog } from "../../../ui/ConfirmDialog";
import {
    COLUMN_FORBIDDEN, COLUMN_TYPES, controlsFor, countUnit, cx, domainOf,
    isPublishedId, itemIdError, localId, low, memberState, readTypes, rowIssues, viewColumnOf,
} from "../dt-model";
import { buildCatalog, unknownEntityOption, unknownTypeOption } from "../dt-catalog";
import {
    addItem, addItems, moveItem, removeItem, renameItem, setColumnControl,
    setColumnWidth, setItemField, setSortDirection, setViewColumn, toggleSorting,
} from "../dt-handlers";
import {
    Block, BulkDialog, Empty, Field, Find, Inline, IssueMark, MemberBadge, NumInline,
    Picker, Pill, Seg, Spacer, Toggle, Toolbar, useItemFocus, useRowDrag, useUndo,
    type EditorProps, type PickOption,
} from "../dt-ui";

const CONTROL_LABELS: Record<string, string> = {
    text: "Текст", text_area: "Многострочный текст", rich_text: "Форматированный текст",
    number: "Число", integer: "Целое", decimal: "Дробное", float: "Дробное",
    switch: "Переключатель", checkbox: "Флажок", bool_text: "Да / Нет",
    date: "Дата", time: "Время", timestamp: "Дата и время", timestamp_range: "Интервал",
    link: "Ссылка", uuid: "UUID", ip: "IP-адрес", cidr: "Подсеть", mac: "MAC",
    tag: "Тег", level: "Уровень", select: "Список", radio: "Радиокнопки",
    reference: "Ссылка на объект", tree_path: "Путь в дереве", file: "Файл",
};

export const TableEditor: FC<EditorProps> = ({ record, validation, published }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const dtId = record.id;

    const [open, setOpen] = useState<Set<string>>(() => new Set());
    const [query, setQuery] = useState("");
    const [bulk, setBulk] = useState(false);
    const [pending, setPending] = useState<{ index: number; id: string } | null>(null);
    const { register, focus, flash } = useItemFocus();
    const undo = useUndo(dtId);

    const columns = record.columns;
    const ids = useMemo(() => columns.map((c) => c.id), [columns]);

    const catalog = useMemo(() => buildCatalog(doc, schema, modelIndex, dtId), [doc, schema, modelIndex, dtId]);
    const localKinds = useMemo(() => new Map(readTypes(doc).map((t) => [low(t.id), t.kind])), [doc, schema]);

    /* Тип колонки: базовые + Enum/Workflow своего домена + FQID чужих доменов. */
    const typeOptions = useMemo<PickOption[]>(() => {
        const out: PickOption[] = COLUMN_TYPES.map((t) => ({
            value: t, label: t, hint: "Встроенный тип платформы", group: "Встроенные типы", badge: "◈",
        }));
        for (const t of catalog.types) {
            out.push({
                value: t.value,
                label: t.local ? (t.name || t.id) : `${t.name || t.id}`,
                hint: t.local
                    ? `${t.id} · ${t.kind === "Enum" ? "перечисление" : "рабочий процесс"} · ${t.members} элементов`
                    : `${t.value} · ${t.kind === "Enum" ? "перечисление" : "рабочий процесс"}${t.loaded ? ` · ${t.members} элементов` : " · домен не загружен"}`,
                group: t.local ? `Типы домена · ${catalog.current}` : `Домен ${t.domain}`,
                badge: t.kind === "Enum" ? "≡" : "⇄",
            });
        }
        return out;
    }, [catalog]);

    const entityOptions = useMemo<PickOption[]>(() => catalog.entities.map((e) => ({
        value: e.value,
        label: e.name || e.id,
        hint: e.local ? `${e.id} · ${e.attrs} атрибутов` : `${e.value}${e.loaded ? ` · ${e.attrs} атрибутов` : " · домен не загружен"}`,
        group: e.local ? `Сущности домена · ${catalog.current}` : `Домен ${e.domain}`,
        badge: "◈",
    })), [catalog]);

    const q = query.trim().toLowerCase();
    const shown = useMemo(() => columns.filter((c) => !q
        || c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.dataType.toLowerCase().includes(q)), [columns, q]);

    const drag = useRowDrag((from, to) => { commit((d) => { moveItem(d, dtId, from, to); }); }, columns.length > 1 && !q);

    const toggle = (id: string) => setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const addOne = () => {
        let id: string | null = null;
        commit((d) => { id = addItem(d, dtId); });
        if (id) { focus(id); toast.success(`Колонка «${id}» добавлена`); }
    };

    const foreignUsed = columns.filter((c) => c.dataType.includes("/") && low(domainOf(c.dataType)) !== low(catalog.current)).length;
    const foreignRefs = columns.filter((c) => c.entity.includes("/") && low(domainOf(c.entity)) !== low(catalog.current)).length;

    return (
        <div className="dt-editor">
            <Block title="Колонки таблицы" tone="--dt-amber"
                hint="Встроенные типы, Enum и Workflow. Тип из другого домена указывается как FQID: домен/TypeId"
                extra={<>
                    <Pill tone="info">{columns.length} {countUnit("Table", columns.length)}</Pill>
                    <Pill title={`Загружено доменов в кэше модели: ${catalog.loadedCount}`}>◈ {catalog.loadedCount} доменов</Pill>
                    {(foreignUsed + foreignRefs) > 0 && (
                        <Pill tone="warn" title="Колонки со ссылками на типы и сущности других доменов">↗ {foreignUsed + foreignRefs} кросс-доменных</Pill>
                    )}
                </>}>
                <Toolbar>
                    <Find value={query} onChange={setQuery} placeholder="Поиск по ID, названию, типу…" />
                    <Spacer />
                    {undo.node}
                    <button className="ent-btn ent-btn--sm" onClick={() => setOpen(new Set(columns.map((c) => c.id)))}
                        title="Развернуть настройки всех колонок">▾ Все</button>
                    <button className="ent-btn ent-btn--sm" onClick={() => setOpen(new Set())} title="Свернуть все">▴ Скрыть</button>
                    <button className="ent-btn ent-btn--sm" onClick={() => setBulk(true)}>⇶ Списком</button>
                    <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={addOne}>+ Колонка</button>
                </Toolbar>

                {!columns.length ? (
                    <Empty icon="▦" title="Колонок нет" hint="Таблица обязана содержать хотя бы одну колонку — иначе раздел не пройдёт валидацию схемы."
                        action={<button className="ent-btn ent-btn--primary ent-btn--sm" onClick={addOne}>+ Добавить колонку</button>} />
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
                                    <th style={{ width: 164 }} className="dt-th-in">ID</th>
                                    <th className="dt-th-in">Название</th>
                                    <th style={{ width: 196 }} className="dt-th-in">Тип</th>
                                    <th style={{ width: 196 }} className="dt-th-in">Сущность</th>
                                    <th style={{ width: 68 }} className="dt-th-c">Обяз.</th>
                                    <th style={{ width: 128 }} />
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((c) => {
                                    const i = c.index;
                                    const isOpen = open.has(c.id);
                                    const isRef = c.dataType === "Reference";
                                    const forbidden = COLUMN_FORBIDDEN.has(c.dataType);
                                    const vc = viewColumnOf(record, c.id);
                                    const sortEntry = record.sorting.find((s) => s.column === c.id);

                                    const foreignType = c.dataType.includes("/") && low(domainOf(c.dataType)) !== low(catalog.current);
                                    const localKind = localKinds.get(low(localId(c.dataType)));
                                    const knownType = catalog.types.find((t) => low(t.value) === low(c.dataType));
                                    const kind = foreignType ? knownType?.kind : localKind;
                                    const controls = controlsFor(c.dataType, kind);

                                    /* значение вне каталога не должно исчезать из пикера */
                                    const typeOpts = c.dataType && !typeOptions.some((o) => o.value === c.dataType)
                                        ? [...typeOptions, (() => {
                                            const u = unknownTypeOption(c.dataType, catalog.current)!;
                                            return {
                                                value: u.value, label: u.name,
                                                hint: `${u.value} · нет в кэше модели`,
                                                group: "Не найдено в кэше", badge: "⚠",
                                            } as PickOption;
                                        })()]
                                        : typeOptions;

                                    const entityOpts = c.entity && !entityOptions.some((o) => o.value === c.entity)
                                        ? [...entityOptions, (() => {
                                            const u = unknownEntityOption(c.entity, catalog.current)!;
                                            return {
                                                value: u.value, label: u.name,
                                                hint: `${u.value} · нет в кэше модели`,
                                                group: "Не найдено в кэше", badge: "⚠",
                                            } as PickOption;
                                        })()]
                                        : entityOptions;

                                    return (
                                        <>
                                            <tr key={c.id} ref={register(c.id) as any}
                                                className={cx(drag.rowClass(i), flash === c.id && "dt-flash")}
                                                {...drag.rowProps(i)}>
                                                <td><span className="dt-grip" {...(drag.handleProps(i) as any)} title="Перетащите, чтобы изменить порядок">⋮⋮</span></td>
                                                <td className="dt-ord">{i + 1}</td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <Inline value={c.id} mono validate={itemIdError}
                                                        onCommit={(next) => {
                                                            if (next === c.id) return;
                                                            let ok = false;
                                                            commit((d) => { ok = renameItem(d, dtId, i, next); });
                                                            if (ok) { focus(next); toast.success(`ID: ${next}`, "Представление и сортировка обновлены"); }
                                                            else toast.error("ID не изменён", "Латиница, цифры, _, до 30 символов; без дубликатов");
                                                        }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <div className="dt-namecell">
                                                        <Inline value={c.name} placeholder="Отображаемое имя"
                                                            onCommit={(next) => { commit((d) => { setItemField(d, dtId, i, "name", next || undefined); }); }} />
                                                        {forbidden && <Pill tone="bad" title="Тип недопустим в колонках таблицы">недопустим</Pill>}
                                                        {foreignType && <Pill tone="warn" title={`Тип из другого домена: ${domainOf(c.dataType)}`}>↗ {domainOf(c.dataType)}</Pill>}
                                                        <MemberBadge info={published} id={c.id}
                                                            newLabel="новая" noun="Колонка" />
                                                    </div>
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <Picker value={c.dataType}
                                                        glyph={kind === "Enum" ? "≡" : kind === "Workflow" ? "⇄" : foreignType ? "↗" : "◈"}
                                                        placeholder="Тип колонки" title="Тип данных колонки: встроенный, тип домена или FQID чужого домена"
                                                        invalid={forbidden} options={typeOpts}
                                                        onChange={(v) => { commit((d) => { setItemField(d, dtId, i, "dataType", v); }); }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    {isRef
                                                        ? <Picker value={c.entity} glyph="◈" placeholder="Сущность"
                                                            title="Сущность, на которую ссылается колонка: своя или FQID чужого домена"
                                                            invalid={!c.entity} allowClear options={entityOpts}
                                                            onChange={(v) => { commit((d) => { setItemField(d, dtId, i, "entity", v || undefined); }); }} />
                                                        : <span className="dt-dim">—</span>}
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <Toggle small checked={c.required} disabled={kind === "Workflow"}
                                                        title={kind === "Workflow" ? "Рабочий процесс не поддерживает required" : "Обязательная колонка"}
                                                        onChange={(v) => { commit((d) => { setItemField(d, dtId, i, "required", v); }); }} />
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <div className="ent-row-actions">
                                                        <IssueMark issues={rowIssues(validation, "attributes", i)} />
                                                        <button className="ent-iconbtn dt-rowbtn"
                                                            title={isOpen ? "Свернуть настройки" : "Описание и представление"}
                                                            onClick={() => toggle(c.id)}>{isOpen ? "▴" : "⚙"}</button>
                                                        <button className="ent-iconbtn ent-iconbtn--danger dt-rowbtn"
                                                            disabled={columns.length <= 1}
                                                            title={columns.length <= 1 ? "Последнюю колонку удалить нельзя" : "Удалить колонку"}
                                                            onClick={() => setPending({ index: i, id: c.id })}>×</button>
                                                    </div>
                                                </td>
                                            </tr>
                                            {isOpen && (
                                                <tr key={`${c.id}-x`} className="dt-subrow">
                                                    <td colSpan={8}>
                                                        <div className="ent-grid ent-grid--3">
                                                            <Field label="Описание" wide help="Назначение колонки — видно только в схеме">
                                                                <Inline value={c.description} placeholder="Что хранится в колонке"
                                                                    onCommit={(next) => { commit((d) => { setItemField(d, dtId, i, "description", next || undefined); }); }} />
                                                            </Field>
                                                            <Field label="Заголовок в таблице">
                                                                <Inline value={vc.label} placeholder={c.name || c.id}
                                                                    onCommit={(next) => { commit((d) => { setViewColumn(d, dtId, c.id, "label", next || undefined); }); }} />
                                                            </Field>
                                                            <Field label="Элемент управления">
                                                                <Picker value={vc.control} glyph="▣" placeholder="По умолчанию"
                                                                    title="Редактор значения в ячейке таблицы" allowClear
                                                                    options={controls.map((x) => ({
                                                                        value: x, label: CONTROL_LABELS[x] ?? x, hint: x, group: "Элементы управления",
                                                                    }))}
                                                                    onChange={(v) => { commit((d) => { setColumnControl(d, dtId, c.id, v); }); }} />
                                                            </Field>
                                                            <Field label="Скрыта по умолчанию" help="Колонка доступна пользователю в настройке колонок">
                                                                <Toggle small checked={!vc.visible}
                                                                    onChange={(v) => { commit((d) => { setViewColumn(d, dtId, c.id, "visible", v ? false : undefined); }); }} />
                                                            </Field>
                                                            <Field label="Ширина по умолчанию">
                                                                <NumInline value={vc.width.default} min={40} max={2000} placeholder="авто"
                                                                    onCommit={(v) => { commit((d) => { setColumnWidth(d, dtId, c.id, "default", v); }); }} />
                                                            </Field>
                                                            <Field label="Минимум">
                                                                <NumInline value={vc.width.min} min={40} max={2000} placeholder="авто"
                                                                    onCommit={(v) => { commit((d) => { setColumnWidth(d, dtId, c.id, "min", v); }); }} />
                                                            </Field>
                                                            <Field label="Максимум">
                                                                <NumInline value={vc.width.max} min={40} max={4000} placeholder="авто"
                                                                    onCommit={(v) => { commit((d) => { setColumnWidth(d, dtId, c.id, "max", v); }); }} />
                                                            </Field>
                                                            <Field label="Сортировка по колонке">
                                                                <div className="dt-pair">
                                                                    <Toggle small checked={!!sortEntry}
                                                                        onChange={() => { commit((d) => { toggleSorting(d, dtId, c.id); }); }} />
                                                                    {sortEntry && (
                                                                        <Seg active={sortEntry.direction}
                                                                            onChange={(v) => { commit((d) => { setSortDirection(d, dtId, c.id, v); }); }}
                                                                            tabs={[{ key: "asc", label: "↑ возр." }, { key: "desc", label: "↓ убыв." }]} />
                                                                    )}
                                                                </div>
                                                            </Field>
                                                        </div>
                                                        <p className="ent-hint">
                                                            В RQL: <code>@row.{c.id}</code> · тип <code>{c.dataType}</code>
                                                            {foreignType && <> · домен <code>{domainOf(c.dataType)}</code>{knownType ? "" : " (не загружен в кэш)"}</>}
                                                            {isRef && c.entity && <> → сущность <code>{c.entity}</code></>}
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

            <BulkDialog open={bulk} title="Колонки списком" unit="колонок" existing={ids}
                onCancel={() => setBulk(false)}
                onApply={(rows) => {
                    undo.run(`Добавлено ${rows.length}`, () => { commit((d) => { addItems(d, dtId, rows); }); });
                    setBulk(false);
                    toast.success(`Добавлено колонок: ${rows.length}`, "Тип колонок — String, измените при необходимости");
                }} />

            <ConfirmDialog
                open={!!pending}
                title={`Удалить колонку «${pending?.id ?? ""}»?`}
                confirmLabel="Удалить колонку"
                description={<div className="dtx">
                    <p className="ent-hint" style={{ marginTop: 8 }}>Данные этой колонки в строках объектов будут потеряны. Представление и сортировка будут согласованы.</p>
                    {pending && memberState(published, pending.id) === "published" && (
                        <p className="ent-hint" style={{ color: "var(--ent-danger)" }}>Колонка опубликована — удаление несовместимо с существующими данными.</p>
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
                    if (ok) toast.success(`Колонка «${t.id}» удалена`);
                    else toast.error("Нельзя удалить последнюю колонку", "Массив обязателен и непуст по схеме");
                }} />
        </div>
    );
};
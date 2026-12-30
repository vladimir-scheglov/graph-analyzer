import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { useIdleMemo } from "../../perf/use-idle-memo";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { copyText } from "../../ui/text-io";
import { CollapseButton, useCollapsed } from "../../ui/collapse";
import { cx } from "../entities/ui";
import {
    arr, compareType, countUnit, findUsages, itemCount, kindMeta, ownerLabel,
    publishedIdSet,
    publishedInfo,
    readSnapshot, readTypes, str, typeFqid, typeIdError, typeYaml, validateAll,
    type CompatSeverity, type DtRecord,
} from "./dt-model";
import { duplicateType, renameType, setTypeField, typeIndex } from "./dt-handlers";
import { Block, Empty, Field, Inline, NumInline, Pill, Spacer, Toolbar, useEditorPrefs } from "./dt-ui";
import { EnumEditor } from "./editors/EnumEditor";
import { WorkflowEditor } from "./editors/WorkflowEditor";
import { TableEditor } from "./editors/TableEditor";
import { WorkflowFlow } from "./WorkflowFlow";

type Tab = "editor" | "flow" | "main" | "compat" | "usages" | "yaml";

const SEV_LABEL: Record<CompatSeverity, string> = {
    breaking: "Ломающие изменения",
    risky: "Требуют внимания",
    safe: "Безопасные изменения",
};

const download = (filename: string, text: string, mime: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const DataTypeDetail: FC = () => {
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const dtId = useMemo(() => {
        const k = typeof selectionKey === "string" ? selectionKey : "";
        return k.startsWith("dataType:") ? k.slice(9).split("/")[0] || null : null;
    }, [selectionKey]);

    if (!dtId) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <Empty icon="≡" title="Выберите тип слева"
                    hint="Перечисление задаёт фиксированный список значений, рабочий процесс — статусную модель с переходами, таблица — набор типизированных колонок внутри объекта." />
            </div>
        );
    }
    return <Body key={dtId} dtId={dtId} />;
};

const Body: FC<{ dtId: string }> = ({ dtId }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>("editor");
    const [issuesOpen, setIssuesOpen] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);
    const exportRef = useRef<HTMLDivElement>(null);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.dataType.${dtId}`);
    const { prefs, patch, reset } = useEditorPrefs();

    const record: DtRecord | null = useMemo(() => readTypes(doc).find((r) => r.id === dtId) ?? null, [doc, schema, dtId]);

    // P21: validateAll обходит все типы ради одного — в idle.
    const validation = useIdleMemo(() => validateAll(doc, modelIndex).get(dtId) ?? null, [doc, schema, modelIndex, dtId]).value;
    const currentDomain = useMemo(() => str(doc.get(["id"])) || str((schema as any)?.metadata?.id), [doc, schema]);
    const snapshot = useMemo(() => readSnapshot(modelIndex, dtId, currentDomain), [modelIndex, dtId, currentDomain]);
    const report = useMemo(() => (record ? compareType(record, snapshot) : null), [record, snapshot]);
    const usages = useMemo(() => findUsages(schema, dtId), [schema, dtId]);
    const usageGroups = useMemo(() => {
        const order: Array<"entity" | "table" | "linkage"> = ["entity", "table", "linkage"];
        return order.map((owner) => ({ owner, items: usages.filter((u) => u.owner === owner) })).filter((g) => g.items.length);
    }, [usages]);

    const publishedIds = useMemo(() => publishedIdSet(snapshot), [snapshot]);

    const idx = useMemo(() => typeIndex(doc, dtId), [doc, schema, dtId]);
    const node = useMemo(() => (idx >= 0 ? doc.get(["dataTypes", idx]) : null), [doc, schema, idx]);
    const yaml = useMemo(() => (tab === "yaml" ? typeYaml(node) : ""), [tab, node, schema]);

    useEffect(() => { setTab("editor"); setIssuesOpen(false); setExportOpen(false); }, [dtId]);
    useEffect(() => {
        if (!exportOpen) return;
        const onDown = (e: MouseEvent) => { if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setExportOpen(false); };
        document.addEventListener("mousedown", onDown, true);
        document.addEventListener("keydown", onKey);
        return () => { document.removeEventListener("mousedown", onDown, true); document.removeEventListener("keydown", onKey); };
    }, [exportOpen]);

    const published = useMemo(() => publishedInfo(modelIndex, snapshot), [modelIndex, snapshot]);

    /* ── все хуки выше раннего выхода ── */

    if (!record) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <Empty icon="∘" title={`Тип «${dtId}» не найден`} hint="Запись удалена или ещё не сохранена в YAML. Отмена — Ctrl+Z." />
            </div>
        );
    }

    const km = kindMeta(record.kind);
    const n = itemCount(record);
    const errors = validation?.errors.length ?? 0;
    const warnings = validation?.warnings.length ?? 0;
    const breaking = report?.breaking ?? 0;
    const allIssues = [...(validation?.errors ?? []), ...(validation?.warnings ?? [])];

    const tabs = [
        { key: "editor", label: "Редактор", count: n, dot: errors + warnings > 0 },
        ...(record.kind === "Workflow"
            ? [{ key: "flow", label: "Диаграмма", count: record.transitions?.length ?? 0, dot: false }]
            : []),
        { key: "main", label: "Основное", count: null, dot: false },
        { key: "compat", label: "Совместимость", count: report?.changes.length ?? 0, dot: breaking > 0 },
        { key: "usages", label: "Использования", count: usages.length, dot: false },
        { key: "yaml", label: "YAML", count: null, dot: false },
    ];

    const doExport = async (mode: "yaml-copy" | "json-copy" | "yaml-file") => {
        setExportOpen(false);
        if (mode === "yaml-copy") {
            const ok = await copyText(typeYaml(node));
            toast[ok ? "success" : "error"](ok ? "YAML скопирован" : "Не удалось скопировать");
        } else if (mode === "json-copy") {
            const ok = await copyText(JSON.stringify(node ?? {}, null, 2));
            toast[ok ? "success" : "error"](ok ? "JSON скопирован" : "Не удалось скопировать");
        } else {
            const body = typeYaml(node).split("\n").map((l) => `  ${l}`).join("\n");
            download(`${dtId}.yaml`, `dataTypes:\n${body}\n`, "application/yaml");
        }
    };

    const editorProps = {
        record,
        validation: validation ?? { errors: [], warnings: [] },
        prefs,
        patch,
        published,
    };

    return (
        <>
            <header className={cx("ent-header", headCollapsed && "ent-header--collapsed")}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar"
                        style={{ background: `linear-gradient(135deg, var(${km.hue}), var(--ent-primary), var(--ent-violet))` }}>
                        {km.glyph}
                    </div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {record.name || record.id}
                            <span className="ent-pill" style={{ color: `var(${km.hue})`, borderColor: `color-mix(in srgb, var(${km.hue}) 45%, transparent)` }}>
                                {km.glyph} {km.label}
                            </span>
                            <span className="ent-pill ent-pill--accent">{n} {countUnit(record.kind, n)}</span>
                            {published.indexReady && (published.typePublished
                                ? <span className="ent-pill ent-pill--warn" title="Тип есть в опубликованной модели инсталляции">🔒 опубл.</span>
                                : <span className="ent-pill ent-pill--draft" title="Типа нет в опубликованной модели — добавление безопасно">новый</span>)}
                            {breaking > 0 && <span className="ent-pill ent-pill--danger" title={`${breaking} ломающих изменений`}>⚡ {breaking}</span>}
                            {errors > 0 && <span className="ent-pill ent-pill--danger">✕ {errors}</span>}
                            {errors === 0 && warnings > 0 && <span className="ent-pill ent-pill--warn">⚠ {warnings}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <button type="button" className="dt-fqid" title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(typeFqid(schema, record.id));
                                    toast[ok ? "success" : "error"](ok ? "FQID скопирован" : "Не удалось скопировать");
                                }}>{typeFqid(schema, record.id)} ⧉</button>
                            <span> · использований: {usages.length}</span>
                            {record.kind === "Workflow" && <span> · начальный: {record.initial || "—"}</span>}
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button className="ent-btn ent-btn--sm" title="Создать копию типа"
                            onClick={() => {
                                let id: string | null = null;
                                commit((d) => { id = duplicateType(d, dtId); });
                                if (id) { select(`dataType:${id}`); toast.success(`Создана копия «${id}»`); }
                            }}>⧉ Дублировать</button>
                        <div className="dt-popwrap" ref={exportRef}>
                            <button className="ent-btn ent-btn--sm" onClick={() => setExportOpen((v) => !v)}>⇩ Экспорт ▾</button>
                            {exportOpen && (
                                <div className="dt-pop" role="menu">
                                    <button onClick={() => doExport("yaml-copy")}>Скопировать YAML</button>
                                    <button onClick={() => doExport("json-copy")}>Скопировать JSON</button>
                                    <button onClick={() => doExport("yaml-file")}>Скачать .yaml</button>
                                </div>
                            )}
                        </div>
                        <button className="ent-btn ent-btn--sm"
                            title="Вернуть настройки вида редактора: режим переходов и палитру"
                            onClick={() => { reset(); toast.success("Вид редактора сброшен"); }}>↺ Вид</button>
                        <button className="ent-btn ent-btn--sm ent-btn--danger"
                            onClick={() => window.dispatchEvent(new CustomEvent("dt:request-delete", { detail: dtId }))}>× Удалить</button>
                        <CollapseButton collapsed={headCollapsed} onToggle={toggleHead} axis="vertical" size="sm" variant="ghost"
                            title={headCollapsed ? "Развернуть шапку" : "Свернуть шапку — больше места редактору"} />
                    </div>
                </div>
                <nav className="ent-tabs">
                    {tabs.map((t) => (
                        <button key={t.key} type="button"
                            className={cx("ent-tab", tab === t.key && "ent-tab--active")}
                            onClick={() => { setTab(t.key as Tab); setIssuesOpen(false); }}>
                            {t.label}
                            {t.count !== null && <span className="ent-tab__count">{t.count}</span>}
                            {t.dot && <span className="ent-tab__dot" />}
                        </button>
                    ))}
                </nav>
            </header>

            <div className="dt-statusbar" data-state={errors ? "bad" : warnings ? "warn" : "ok"}>
                <span className="dt-statusbar__dot" />
                <span className="dt-statusbar__text">
                    {errors ? `${errors} ошибок` : warnings ? `${warnings} замечаний` : "Замечаний нет"}
                    {errors > 0 && warnings > 0 && <em> · {warnings} замечаний</em>}
                    {tab === "editor" && <em> · {km.label.toLowerCase()}</em>}
                </span>
                {allIssues.length > 0 && (
                    <button className="ent-btn ent-btn--sm" onClick={() => setIssuesOpen((v) => !v)}>
                        {issuesOpen ? "Скрыть" : "Показать"}
                    </button>
                )}
                {issuesOpen && allIssues.length > 0 && (
                    <div className="dt-statuspop ent-scroll" role="dialog" aria-label="Замечания типа">
                        <div className="dt-statuspop__head">
                            <b>Замечания · {allIssues.length}</b>
                            <button className="ent-btn ent-btn--sm" onClick={() => setIssuesOpen(false)}>Закрыть</button>
                        </div>
                        <div className="ent-issues">
                            {allIssues.map((i, k) => (
                                <div key={k} className={cx("ent-issue", `ent-issue--${i.severity}`)}>
                                    <span>{i.severity === "error" ? "✕" : "⚠"}</span>
                                    <span>{i.message}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {tab === "editor" && (
                <div className="ent-main__scroll ent-scroll">
                    {record.kind === "Enum" && <EnumEditor {...editorProps} />}
                    {record.kind === "Workflow" && <WorkflowEditor {...editorProps} />}
                    {record.kind === "Table" && <TableEditor {...editorProps} />}
                </div>
            )}

            {tab === "flow" && record.kind === "Workflow" && (
                <div className="ent-main__scroll ent-scroll">
                    <Block title="Диаграмма переходов" tone="--dt-violet"
                        hint="Слоистая раскладка процесса: начальный статус слева, возвраты — дугами снизу. Клик по статусу открывает его в редакторе.">
                        <WorkflowFlow
                            record={record}
                            onPick={(id) => {
                                setTab("editor");
                                requestAnimationFrame(() => {
                                    window.dispatchEvent(new CustomEvent("dtwf:focus-status", { detail: id }));
                                });
                            }}
                        />
                    </Block>
                </div>
            )}

            {tab === "main" && (
                <div className="ent-main__scroll ent-scroll">
                    <Block title="Идентификация" tone={km.hue}>
                        <div className="ent-grid">
                            <Field label="ID типа" help="Латиница, цифры, _, до 63 символов. Ссылки в атрибутах после переименования обновите вручную.">
                                <Inline value={record.id} mono
                                    validate={(v) => typeIdError(v)
                                        ?? (arr(doc.get(["dataTypes"])).some((d: any, i: number) => i !== idx && str(d?.id) === v) ? "Такой ID уже есть" : null)}
                                    onCommit={(v) => {
                                        if (v === record.id) return;
                                        let ok = false;
                                        commit((d) => { ok = renameType(d, dtId, v); });
                                        if (ok) { select(`dataType:${v}`); toast.success(`ID изменён на «${v}»`, "Обновите dataType в атрибутах сущностей"); }
                                        else toast.error("ID не изменён");
                                    }} />
                            </Field>
                            <Field label="Название" help="Отображается в списках и пикерах типа.">
                                <Inline value={record.name} placeholder={record.id}
                                    onCommit={(v) => { commit((d) => { setTypeField(d, dtId, "name", v || undefined); }); }} />
                            </Field>
                            <Field label="Описание" wide help="Назначение типа — видно только в схеме.">
                                <Inline value={record.description} placeholder="Зачем нужен этот тип"
                                    onCommit={(v) => { commit((d) => { setTypeField(d, dtId, "description", v || undefined); }); }} />
                            </Field>
                            {record.kind === "Table" && (
                                <Field label="Максимум строк" help="Целое положительное. Пусто — без ограничения.">
                                    <NumInline value={record.maxRows} min={1} max={100000} placeholder="без ограничения"
                                        onCommit={(v) => { commit((d) => { setTypeField(d, dtId, "maxRows", v); }); }} />
                                </Field>
                            )}
                        </div>
                    </Block>

                    <Block title="Как подключить" tone="--dt-info">
                        <p className="ent-hint">
                            В атрибуте сущности укажите <code>dataType: {record.id}</code>.
                            {record.kind === "Table" && <> Для массива таблиц — <code>dataType: Array</code> и <code>item.dataType: {record.id}</code>.</>}
                            {record.kind === "Workflow" && <> Начальный статус <code>{record.initial || "—"}</code> подставляется при создании объекта.</>}
                            {record.kind === "Enum" && <> Значения фиксируются схемой — пользователи не расширяют список.</>}
                        </p>
                    </Block>

                    <Block title="Состав типа" tone="--dt-azure"
                        hint="Что войдёт в опубликованную модель">
                        <div className="dt-summary">
                            <div className="dt-summary__cell">
                                <b>{n}</b><span>{countUnit(record.kind, n)}</span>
                            </div>
                            <div className="dt-summary__cell">
                                <b>{published.membersKnown
                                    ? published.ids.size
                                    : (published.counts.values + published.counts.statuses + published.counts.columns) || "—"}</b>
                                <span>в модели</span>
                            </div>
                            <div className="dt-summary__cell">
                                <b>{published.membersKnown ? Math.max(0, n - published.ids.size) : "—"}</b>
                                <span>новых</span>
                            </div>
                            <div className="dt-summary__cell">
                                <b>{usages.length}</b><span>использований</span>
                            </div>
                            <div className="dt-summary__cell">
                                <b>{errors}</b><span>ошибок</span>
                            </div>
                            <div className="dt-summary__cell">
                                <b>{warnings}</b><span>замечаний</span>
                            </div>
                        </div>
                    </Block>
                </div>
            )}

            {tab === "compat" && (
                <div className="ent-main__scroll ent-scroll">
                    {!snapshot ? (
                        <Empty icon="✦" title="Типа нет в опубликованной модели"
                            hint="Добавление нового типа безопасно: существующие объекты и интеграции не затрагиваются." />
                    ) : (
                        <Block title="Сравнение с опубликованной моделью"
                            hint={[
                                modelIndex?.generatedAt ? `Модель от ${new Date(String(modelIndex.generatedAt)).toLocaleString("ru-RU")}` : "",
                                snapshot.source === "schema" ? "источник: срез схемы домена"
                                    : snapshot.source === "index" ? "источник: плоский индекс типов"
                                        : "источник: карта по FQID",
                            ].filter(Boolean).join(" · ")}
                            tone={breaking ? "--dt-danger" : "--dt-success"}
                            extra={<>
                                {breaking > 0 && <Pill tone="bad">⚡ {breaking}</Pill>}
                                {!!report?.risky && <Pill tone="warn">{report.risky}</Pill>}
                                {!!report?.safe && <Pill tone="ok">{report.safe}</Pill>}
                            </>}>
                            {(["breaking", "risky", "safe"] as CompatSeverity[]).map((sev) => {
                                const items = (report?.changes ?? []).filter((c) => c.severity === sev);
                                if (!items.length) return null;
                                return (
                                    <div key={sev} className="dt-compat__group">
                                        <div className="dt-compat__title" data-sev={sev}>{SEV_LABEL[sev]} · {items.length}</div>
                                        {items.map((c, i) => (
                                            <div key={i} className={cx("ent-issue", `dt-compat__item--${sev}`)}>
                                                <span>{sev === "breaking" ? "✕" : sev === "risky" ? "⚠" : "✓"}</span>
                                                <span>{c.message}</span>
                                            </div>
                                        ))}
                                    </div>
                                );
                            })}
                            {!report?.changes.length && <Empty icon="✓" title="Изменений нет" hint="Черновик совпадает с опубликованной моделью." />}
                        </Block>
                    )}
                </div>
            )}

            {tab === "usages" && (
                <div className="ent-main__scroll ent-scroll">
                    {usages.length === 0 ? (
                        <Empty icon="∘" title="Тип нигде не используется"
                            hint={`Чтобы подключить: в атрибуте сущности укажите dataType: ${record.id}.`} />
                    ) : (
                        <Block title="Атрибуты с этим типом" hint={`${usages.length} ссылок в схеме`} tone="--dt-info">
                            {usageGroups.map((g) => (
                                <div key={g.owner} className="dt-usage-group">
                                    <div className="dt-usage-group__title">{ownerLabel(g.owner)} · {g.items.length}</div>
                                    {g.items.map((u, i) => (
                                        <button key={i} type="button" className="ent-usage dt-usage--btn"
                                            title={`Открыть ${u.path}`}
                                            onClick={() => {
                                                const tab = u.owner === "entity" ? "entities"
                                                    : u.owner === "linkage" ? "linkages"
                                                        : "dataTypes";
                                                setActiveTab(tab);
                                                select(u.selectKey);
                                            }}>
                                            <span className="ent-usage__title"><code>{u.path}</code></span>
                                            <span className="ent-usage__hint">{u.label}</span>
                                            <span className="dt-usage__go">↗</span>
                                        </button>
                                    ))}
                                </div>
                            ))}
                        </Block>
                    )}
                </div>
            )}

            {tab === "yaml" && (
                <div className="ent-main__scroll ent-scroll">
                    <Toolbar>
                        <span className="ent-toolbar__meta">Фрагмент dataTypes[] — как он записан в документе</span>
                        <Spacer />
                        <button className="ent-btn ent-btn--sm" onClick={() => doExport("yaml-copy")}>⧉ Копировать</button>
                        <button className="ent-btn ent-btn--sm" onClick={() => doExport("yaml-file")}>⇩ Скачать</button>
                    </Toolbar>
                    <pre className="dt-code ent-scroll">{yaml || "# пусто"}</pre>
                </div>
            )}
        </>
    );
};
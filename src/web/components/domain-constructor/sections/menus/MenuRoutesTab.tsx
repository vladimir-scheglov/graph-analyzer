import { useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { copyText, downloadText, safeFileName } from "../../ui/text-io";
import { cx, EmptyState, Segmented } from "../entities/ui";
import { IconButton } from "../../ui/icon-button";
import { Icon } from "../../ui/icons";
import { RefPicker } from "../../ui/picker";
import {
    VERDICT_META, auditToCsv, auditToMarkdown, type RouteAudit, type RouteAuditRow, type RouteVerdict,
} from "./menu-routes-model";
import { applyRouteFix, resolveMenuConflicts, restorePublishedRoute, RouteFix } from "./menu-routes-handlers";
import { str, low, placementMeta } from "./menu-model";

type Lens = "all" | "blocking" | "changed" | "fresh" | "clean" | "shared" | "unverified";
type Sort = "verdict" | "route" | "alpha";
type Group = "menu" | "verdict" | "flat";

interface Prefs { lens: Lens; sort: Sort; group: Group; dense: boolean; owners: boolean; published: boolean; }
const DEFAULTS: Prefs = { lens: "all", sort: "verdict", group: "menu", dense: false, owners: true, published: true };
const PK = "dc.menus.routes.prefs";
const readPrefs = (): Prefs => {
    try {
        const p = JSON.parse(localStorage.getItem(PK) || "{}");
        return {
            lens: ["all", "blocking", "changed", "fresh", "clean", "shared", "unverified"].includes(p.lens) ? p.lens : "all",
            sort: ["verdict", "route", "alpha"].includes(p.sort) ? p.sort : "verdict",
            group: ["menu", "verdict", "flat"].includes(p.group) ? p.group : "menu",
            dense: !!p.dense, owners: p.owners !== false, published: p.published !== false,
        };
    } catch { return DEFAULTS; }
};

const VERDICT_ORDER: RouteVerdict[] = ["foreign", "reassigned", "invalid", "moved", "shared", "renamed", "unverified", "new", "ok"];

interface Props { menuId: string; audit: RouteAudit }

export const MenuRoutesTab: FC<Props> = ({ menuId, audit }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [prefs, setPrefs] = useState<Prefs>(readPrefs);
    const [query, setQuery] = useState("");
    const [domain, setDomain] = useState("");
    const [selected, setSelected] = useState<string | null>(null);
    const [pendingBulk, setPendingBulk] = useState(false);
    const [nonce, setNonce] = useState(0);

    const patch = (p: Partial<Prefs>) => setPrefs((prev) => {
        const next = { ...prev, ...p };
        try { localStorage.setItem(PK, JSON.stringify(next)); } catch { /* noop */ }
        return next;
    });

    const rows = useMemo(() => {
        const q = low(query);
        let list = audit.rows.filter((r) => {
            if (q && !low(r.label).includes(q) && !low(r.route).includes(q)
                && !low(r.menuId).includes(q) && !low(r.view).includes(q)
                && !low(r.publishedRoute).includes(q)) return false;
            if (domain && !r.owners.some((o) => o.domainId === domain)) return false;
            if (prefs.lens === "blocking") return r.severity === "error";
            if (prefs.lens === "changed") return r.verdict === "moved";
            if (prefs.lens === "fresh") return r.verdict === "new";
            if (prefs.lens === "clean") return r.verdict === "ok";
            if (prefs.lens === "shared") return r.verdict === "shared" || r.sharedWith.length > 0;
            if (prefs.lens === "unverified") return r.verdict === "unverified";
            return true;
        });
        const rank = (r: RouteAuditRow) => VERDICT_ORDER.indexOf(r.verdict);
        if (prefs.sort === "route") list = [...list].sort((a, b) => a.route.localeCompare(b.route, "en"));
        else if (prefs.sort === "alpha") list = [...list].sort((a, b) => a.label.localeCompare(b.label, "ru"));
        else list = [...list].sort((a, b) => rank(a) - rank(b) || a.route.localeCompare(b.route, "en"));
        return list;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [audit, query, domain, prefs.lens, prefs.sort, nonce]);

    const groups = useMemo(() => {
        if (prefs.group === "flat") return [{ key: "all", title: `Все маршруты · ${rows.length}`, rows }];
        const map = new Map<string, RouteAuditRow[]>();
        for (const r of rows) {
            const k = prefs.group === "menu" ? r.menuId : r.verdict;
            map.set(k, [...(map.get(k) ?? []), r]);
        }
        return [...map.entries()]
            .sort((a, b) => prefs.group === "verdict"
                ? VERDICT_ORDER.indexOf(a[0] as RouteVerdict) - VERDICT_ORDER.indexOf(b[0] as RouteVerdict)
                : a[0].localeCompare(b[0], "en"))
            .map(([k, list]) => ({
                key: k,
                title: prefs.group === "menu" ? k : `${VERDICT_META[k as RouteVerdict].label} · ${list.length}`,
                rows: list,
            }));
    }, [rows, prefs.group]);

    const selectedRow = selected ? audit.rows.find((r) => r.key === selected) ?? null : null;
    const conflictCount = audit.rows.filter((r) => r.verdict === "foreign" || r.verdict === "reassigned" || r.verdict === "invalid").length;
    const domainOptions = audit.domains
        .filter((d) => low(d) !== low(audit.currentDomain))
        .map((d) => ({ value: d, label: d, hint: `${audit.rows.filter((r) => r.owners.some((o) => o.domainId === d)).length} конфликтов`, group: "Домены модели" }));

    const fixOne = (row: RouteAuditRow) => {
        const base = row.suggestion || row.route || `/${row.menuId.replace(/^menus\./, "")}`;
        let fix: RouteFix | null = null;
        commit((d) => { fix = applyRouteFix(d, modelIndex, row.menuId, row.itemId, base); });
        if (fix) toast.success(`«${(fix as RouteFix).label}» → ${(fix as RouteFix).to}`, (fix as RouteFix).from ? `Было: ${(fix as RouteFix).from}` : undefined);
        else toast.error("Не удалось подобрать свободный маршрут");
    };

    const restoreOne = (row: RouteAuditRow) => {
        let ok = false;
        commit((d) => { ok = restorePublishedRoute(d, row.menuId, row.itemId, row.publishedRoute); });
        toast[ok ? "success" : "error"](ok ? `Восстановлен ${row.publishedRoute}` : "Опубликованный адрес неизвестен");
    };

    const bulkResolve = () => {
        let fixes: Array<{ label: string; from: string; to: string }> = [];
        commit((d) => { fixes = resolveMenuConflicts(d, modelIndex, menuId); });
        setPendingBulk(false);
        toast[fixes.length ? "success" : "error"](
            fixes.length ? `Разведено маршрутов: ${fixes.length}` : "Конфликтов не осталось",
            fixes.length ? fixes.slice(0, 3).map((f) => f.to).join(", ") : undefined,
        );
    };

    const exportReport = async (kind: "csv" | "md", mode: "copy" | "file") => {
        const text = kind === "csv" ? auditToCsv(audit) : auditToMarkdown(audit);
        const name = `${safeFileName(menuId)}-routes.${kind}`;
        if (mode === "copy") {
            const ok = await copyText(text);
            toast[ok ? "success" : "error"](ok ? `${kind.toUpperCase()} скопирован` : "Не удалось скопировать");
        } else downloadText(name, text, kind === "csv" ? "text/csv" : "text/markdown");
    };

    const row = (r: RouteAuditRow) => {
        const meta = VERDICT_META[r.verdict];
        return (
            <div key={r.key}
                className={cx("rt-row", selected === r.key && "rt-row--sel", r.isRoot && "rt-row--root")}
                style={{ ["--k" as never]: `var(${meta.hue})` }}
                data-sev={r.severity}
                onClick={() => setSelected(r.key)}>
                <span className="rt-verdict" title={meta.hint}>{meta.glyph}</span>
                <span className="rt-main">
                    <span className="rt-top">
                        <b>{r.label}</b>
                        {r.isRoot && <span className="rt-kind">корень</span>}
                        <span className="rt-place">{placementMeta(r.placement).glyph}</span>
                    </span>
                    <code className="rt-route">{r.route || "маршрут не задан"}</code>
                </span>
                {prefs.published && r.publishedRoute && r.publishedRoute !== r.route && (
                    <span className="rt-was" title="Опубликованный адрес">
                        <span>было</span><code>{r.publishedRoute}</code>
                    </span>
                )}
                {prefs.owners && r.owners.length > 0 && (
                    <span className="rt-owners">
                        {r.owners.slice(0, 2).map((o) => (
                            <button key={o.key} className="rt-owner" title={`${o.domainId}/${o.menuId}${o.itemId ? `/${o.itemId}` : ""} · ${o.label}`}
                                onClick={(e) => { e.stopPropagation(); if (low(o.domainId) === low(audit.currentDomain)) select(`menu:${o.menuId}`); }}>
                                {low(o.domainId) === low(audit.currentDomain) ? o.menuId : o.domainId}
                            </button>
                        ))}
                        {r.owners.length > 2 && <span className="rt-owner rt-owner--more">+{r.owners.length - 2}</span>}
                    </span>
                )}
                {prefs.owners && r.sharedWith.length > 0 && (
                    <span className="rt-shared" title={`Общий раздел: ${r.sharedWith.map((o) => o.domainId).join(", ")}`}>
                        ⊕ {r.sharedWith.length}
                    </span>
                )}
                <span className="rt-tag" data-v={r.verdict}>{meta.short}</span>
                <span className="rt-actions" onClick={(e) => e.stopPropagation()}>
                    {(r.verdict === "foreign" || r.verdict === "reassigned" || r.verdict === "invalid") && (
                        <IconButton icon="settings" size="sm" intent="danger"
                            label={`Подобрать свободный маршрут: ${r.suggestion || "…"}`} onClick={() => fixOne(r)} />
                    )}
                    {r.verdict === "moved" && (
                        <IconButton icon="arrowUp" size="sm" intent="amber"
                            label={`Вернуть опубликованный адрес ${r.publishedRoute}`} onClick={() => restoreOne(r)} />
                    )}
                    <IconButton icon="copy" size="sm" intent="accent" label="Скопировать маршрут"
                        onClick={async () => { const ok = await copyText(r.route); toast[ok ? "success" : "error"](ok ? "Маршрут скопирован" : "Не удалось скопировать"); }} />
                </span>
            </div>
        );
    };

    return (
        <div className={cx("rt", prefs.dense && "rt--dense")}>
            <div className="rt-hero" data-blocking={audit.blocking || undefined}>
                <div className="rt-hero__mark">
                    <Icon name={audit.blocking ? "alert" : "check"} />
                </div>
                <div className="rt-hero__titles">
                    <h3>{audit.blocking ? "Публикация будет отклонена" : audit.ready ? "Маршруты совместимы с моделью" : "Уникальность в системе не проверена"}</h3>
                    <p>
                        {audit.ready
                            ? <>Модель инсталляции: <b>{audit.domains.length}</b> доменов · <b>{audit.rows.length}</b> маршрутов проверено{audit.generatedAt ? ` · ${new Date(audit.generatedAt).toLocaleString("ru-RU")}` : ""}</>
                            : <>Кэш модели пуст. Запустите <code>--refresh</code> или «Обновить кеш» — route уникален в системе, а не в домене.</>}
                    </p>
                </div>
                <div className="rt-hero__chips">
                    {VERDICT_ORDER.map((v) => (
                        <button key={v}
                            className={cx("rt-chip", prefs.lens === "all" && "rt-chip--idle")}
                            style={{ ["--k" as never]: `var(${VERDICT_META[v].hue})` }}
                            data-zero={!audit.counts[v] || undefined}
                            title={VERDICT_META[v].hint}
                            onClick={() => patch({
                                lens: v === "foreign" || v === "reassigned" || v === "invalid" ? "blocking"
                                    : v === "moved" ? "changed"
                                        : v === "new" ? "fresh"
                                            : v === "shared" ? "shared"
                                                : v === "unverified" ? "unverified"
                                                    : "clean",
                            })}>
                            <span>{VERDICT_META[v].glyph}</span>{VERDICT_META[v].short}<b>{audit.counts[v]}</b>
                        </button>
                    ))}
                </div>
            </div>

            {/* постоянная панель управления проверкой */}
            <div className="rt-controls">
                <input className="rt-search" value={query} onChange={(e) => setQuery(e.target.value)}
                    placeholder="Поиск: маршрут, название, представление, опубликованный адрес…" />
                <Segmented active={prefs.lens} onChange={(k) => patch({ lens: k as Lens })}
                    tabs={[
                        { key: "all", label: "Все", count: audit.rows.length },
                        { key: "blocking", label: "Блокируют", count: audit.errors },
                        { key: "changed", label: "Изменены", count: audit.counts.moved },
                        { key: "fresh", label: "Новые", count: audit.counts.new },
                        { key: "clean", label: "Совпали", count: audit.counts.ok },
                        { key: "shared", label: "Общие", count: audit.counts.shared },
                        { key: "unverified", label: "Не проверено", count: audit.counts.unverified },
                    ]} />
                <Segmented active={prefs.sort} onChange={(k) => patch({ sort: k as Sort })}
                    tabs={[{ key: "verdict", label: "По важности" }, { key: "route", label: "Маршрут" }, { key: "alpha", label: "А–Я" }]} />
                <Segmented active={prefs.group} onChange={(k) => patch({ group: k as Group })}
                    tabs={[{ key: "menu", label: "Разделы" }, { key: "verdict", label: "Вердикты" }, { key: "flat", label: "Список" }]} />
                {domainOptions.length > 0 && (
                    <div className="rt-domain">
                        <RefPicker value={domain} options={domainOptions} glyph="↗"
                            placeholder="Все домены" title="Домен-владелец конфликта"
                            onChange={setDomain} />
                    </div>
                )}
                <button className={cx("rt-toggle", prefs.dense && "on")} onClick={() => patch({ dense: !prefs.dense })}>Компактно</button>
                <button className={cx("rt-toggle", prefs.owners && "on")} onClick={() => patch({ owners: !prefs.owners })}>Владельцы</button>
                <button className={cx("rt-toggle", prefs.published && "on")} onClick={() => patch({ published: !prefs.published })}>Опубликовано</button>
                <div className="rt-controls__spacer" />
                <button className="rt-btn" onClick={() => { setNonce((n) => n + 1); toast.success("Проверка выполнена заново", audit.ready ? `${audit.domains.length} доменов в модели` : "Модель не загружена"); }}>↻ Проверить</button>
                <button className="rt-btn" onClick={() => exportReport("md", "copy")}>⧉ Отчёт</button>
                <button className="rt-btn" onClick={() => exportReport("csv", "file")}>⇩ CSV</button>
                {conflictCount > 0 && (
                    <button className="rt-btn rt-btn--danger" onClick={() => setPendingBulk(true)}>⚡ Развести {conflictCount}</button>
                )}
                <button className="rt-btn rt-btn--ghost" onClick={() => { patch(DEFAULTS); setQuery(""); setDomain(""); }}>↺</button>
            </div>

            <div className="rt-body">
                <div className="rt-list ent-scroll">
                    {audit.rows.length === 0 && <EmptyState icon="⌁" title="Маршрутов нет" hint="Задайте route корневому разделу и его пунктам." />}
                    {audit.rows.length > 0 && rows.length === 0 && (
                        <div className="rt-noresult">
                            Ничего не найдено · <button className="rt-link" onClick={() => { setQuery(""); setDomain(""); patch({ lens: "all" }); }}>сбросить</button>
                        </div>
                    )}
                    {groups.map((g) => (
                        <div key={g.key} className="rt-group">
                            <div className="rt-group__head">{g.title}<b>{g.rows.length}</b></div>
                            {g.rows.map(row)}
                        </div>
                    ))}

                    {audit.removed.length > 0 && (
                        <div className="rt-group">
                            <div className="rt-group__head rt-group__head--warn">Исчезающие маршруты<b>{audit.removed.length}</b></div>
                            {audit.removed.map((r) => (
                                <div key={r.key} className="rt-row rt-row--removed" style={{ ["--k" as never]: "var(--ent-amber)" }}>
                                    <span className="rt-verdict">−</span>
                                    <span className="rt-main">
                                        <span className="rt-top"><b>{r.label}</b><span className="rt-kind">{r.itemId ? "пункт" : "корень"}</span></span>
                                        <code className="rt-route">{r.raw}</code>
                                    </span>
                                    <span className="rt-note">Был опубликован, в черновике отсутствует — адрес перестанет открываться</span>
                                    <span className="rt-actions">
                                        <IconButton icon="copy" size="sm" intent="amber" label="Скопировать адрес"
                                            onClick={async () => { const ok = await copyText(r.raw); toast[ok ? "success" : "error"](ok ? "Адрес скопирован" : "Не удалось скопировать"); }} />
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <aside className="rt-side ent-scroll">
                    {selectedRow ? (
                        <div className="rt-inspect" style={{ ["--k" as never]: `var(${VERDICT_META[selectedRow.verdict].hue})` }}>
                            <div className="rt-inspect__head">
                                <span className="rt-inspect__glyph">{VERDICT_META[selectedRow.verdict].glyph}</span>
                                <div><b>{selectedRow.label}</b><code>{selectedRow.route || "—"}</code></div>
                            </div>
                            <div className="rt-inspect__verdict">{VERDICT_META[selectedRow.verdict].label}</div>
                            <p className="rt-inspect__msg">{selectedRow.message}</p>
                            <div className="rt-inspect__rows">
                                <div><span>Раздел</span><button className="rt-link" onClick={() => select(`menu:${selectedRow.menuId}`)}>{selectedRow.menuId}</button></div>
                                {selectedRow.itemId && <div><span>Пункт</span><code>{selectedRow.itemId}</code></div>}
                                <div><span>Область</span><b>{placementMeta(selectedRow.placement).label}</b></div>
                                {selectedRow.view && (
                                    <div><span>Представление</span>
                                        <button className="rt-link" onClick={() => { select(`view:${selectedRow.view.split("/").pop()}`); setActiveTab("views"); }}>{selectedRow.view}</button>
                                    </div>
                                )}
                                {selectedRow.publishedRoute && <div><span>Опубликован</span><code>{selectedRow.publishedRoute}</code></div>}
                                {selectedRow.suggestion && <div><span>Свободный</span><code className="rt-free">{selectedRow.suggestion}</code></div>}
                            </div>
                            {selectedRow.owners.length > 0 && (
                                <div className="rt-inspect__owners">
                                    <div className="rt-inspect__label">Владельцы пути в модели</div>
                                    {selectedRow.owners.map((o) => (
                                        <div key={o.key} className="rt-inspect__owner">
                                            <code>{o.domainId}</code>
                                            <b>{o.menuId}{o.itemId ? ` / ${o.itemId}` : ""}</b>
                                            <span>{o.label}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {selectedRow.sharedWith.length > 0 && (
                                <div className="rt-inspect__owners">
                                    <div className="rt-inspect__label">Общий узел навигации</div>
                                    {selectedRow.sharedWith.map((o) => (
                                        <div key={o.key} className="rt-inspect__owner rt-inspect__owner--shared">
                                            <code>{o.domainId}</code>
                                            <b>{o.menuId}</b>
                                            <span>{o.label}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="rt-inspect__actions">
                                {selectedRow.suggestion && (
                                    <button className="rt-btn rt-btn--primary" onClick={() => fixOne(selectedRow)}>
                                        Применить {selectedRow.suggestion}
                                    </button>
                                )}
                                {selectedRow.verdict === "moved" && (
                                    <button className="rt-btn" onClick={() => restoreOne(selectedRow)}>Вернуть {selectedRow.publishedRoute}</button>
                                )}
                                <button className="rt-btn" onClick={() => select(`menu:${selectedRow.menuId}`)}>Открыть раздел</button>
                            </div>
                            <p className="rt-inspect__hint">{VERDICT_META[selectedRow.verdict].hint}</p>
                        </div>
                    ) : (
                        <div className="rt-inspect__empty">
                            <Icon name="target" />
                            Выберите маршрут — увидите verdict, владельца пути в опубликованной модели и свободный вариант адреса.
                        </div>
                    )}

                    <div className="rt-block">
                        <div className="rt-block__head">Как читается проверка</div>
                        {(["foreign", "reassigned", "moved", "new", "ok", "unverified"] as RouteVerdict[]).map((v) => (
                            <div key={v} className="rt-legend" style={{ ["--k" as never]: `var(${VERDICT_META[v].hue})` }}>
                                <span className="rt-legend__glyph">{VERDICT_META[v].glyph}</span>
                                <div><b>{VERDICT_META[v].label}</b><span>{VERDICT_META[v].hint}</span></div>
                            </div>
                        ))}
                        {audit.sources.length > 0 && (
                            <p className="rt-block__src">Источник модели: {audit.sources.join(", ")}</p>
                        )}
                    </div>
                </aside>
            </div>

            <ConfirmDialog
                open={pendingBulk}
                title={`Развести ${conflictCount} конфликтующих маршрутов?`}
                confirmLabel="Подобрать свободные адреса"
                description={<div className="ent">
                    <p style={{ marginTop: 8 }}>
                        Каждому конфликту будет подобран свободный путь с числовым суффиксом.
                        Смена маршрута корня каскадно обновит адреса его пунктов.
                    </p>
                    <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                        Изменение адресов ломает внешние ссылки и закладки на старые пути.
                    </div>
                    <p className="ent-hint" style={{ marginTop: 10 }}>Отменить — ↶ (Ctrl+Z).</p>
                </div>}
                onCancel={() => setPendingBulk(false)}
                onConfirm={bulkResolve}
            />
        </div>
    );
};
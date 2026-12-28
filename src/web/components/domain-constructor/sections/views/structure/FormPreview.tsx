import { useMemo, useRef, useState, useEffect, useLayoutEffect, type FC, memo, useCallback } from "react";
import { Document } from "yaml";
import { useEditorStore } from "../../../store/editor-store";
import { cx, EmptyState, Segmented } from "../../entities/ui";
import { cardMeta, cardTitle } from "../view-model";
import {
    arr, str, low, domainIdOf, resolveView, expandComponents,
    entityAttrs, localId, type AttrInfo, type ResolvedView,
} from "./structure-model";
import { fixMissingAttribute } from "./structure-handlers";
import { checkForms, type CardReport } from "./form-completeness";
import { fqidOf } from "../../actions/action-model";

interface Props { viewId: string; onSelect?: (key: string) => void; modelIndex?: any; tick?: number; initialCardId?: string; embedded?: boolean; docOverride?: any; schemaOverride?: any; mixinIds?: Set<string> }

const CHART_HUES = ["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ec4899", "#f43f5e"];
const NAMES = ["Иванов И.И.", "Петрова А.С.", "Сидоров К.М.", "Волкова Е.Д."];
const HOSTS = ["srv-app-01", "gw-core-02", "db-main-01", "ws-user-14"];
const CITIES = ["Москва", "Санкт-Петербург", "Казань", "Новосибирск"];
const LOREM = "Инцидент зарегистрирован автоматически по правилу корреляции. Требуется проверка аналитиком первой линии.";

const hash = (s: string): number => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
};
const pick = <T,>(list: T[], key: string, seed: number): T => list[(hash(key) + seed) % list.length];

function dataTypeNode(dataTypes: any, dataType: string): any | null {
    return arr(dataTypes).find((d: any) => low(d?.id) === low(dataType)) ?? null;
}

function sampleValue(attr: AttrInfo | undefined, schema: any, key: string, seed: number): any {
    const dt = attr?.dataType ?? "String";
    const node = dataTypeNode(schema, dt);
    if (node?.kind === "Enum" || arr(node?.values).length) {
        const vals = arr(node.values).map((v: any) => str(v?.id ?? v)).filter(Boolean);
        if (vals.length) return pick(vals, key, seed);
    }
    if (node?.kind === "Workflow" || arr(node?.statuses).length) {
        const vals = arr(node.statuses).map((v: any) => str(v?.id ?? v)).filter(Boolean);
        if (vals.length) return pick(vals, key, seed);
    }
    switch (dt) {
        case "Integer": return (hash(key) + seed * 7) % 900 + 100;
        case "Float": return (((hash(key) + seed) % 1000) / 10).toFixed(1);
        case "Boolean": return (hash(key) + seed) % 2 === 0;
        case "Timestamp": case "Date": {
            const d = new Date(2026, 10, 1 + ((hash(key) + seed) % 22), 9 + (seed % 8), 15);
            return d.toISOString().slice(0, 10);
        }
        case "Uuid": return `a1b2c3d4-${String((hash(key) + seed) % 9000 + 1000)}-4f0e-9c1d`;
        case "Reference": return pick(NAMES, key, seed);
        case "Text": return LOREM;
        case "File": return pick(["report.pdf", "scan_01.png", "audit.xlsx"], key, seed);
        case "Array": return [pick(HOSTS, key, seed), pick(HOSTS, key + "x", seed + 1)];
        case "Table": return [
            { a: pick(HOSTS, key, seed), b: "10.0.0." + ((hash(key) + seed) % 250 + 1) },
            { a: pick(HOSTS, key + "y", seed), b: "10.0.1." + ((hash(key) + seed) % 250 + 1) },
        ];
        case "Color": return pick(CHART_HUES, key, seed);
        default:
            if (/ip/i.test(key)) return `10.0.${(hash(key) + seed) % 250}.${(hash(key) + seed * 3) % 250 + 1}`;
            if (/name|label|фио|имя/i.test(key)) return pick(NAMES, key, seed);
            if (/city|город/i.test(key)) return pick(CITIES, key, seed);
            return pick(HOSTS, key, seed);
    }
}

/** Вкладки с переполнением: не помещающиеся уходят в таб «Другое» (меню). */
const OverflowTabs: FC<{
    groups: any[]; activeIdx: number; onSelect: (i: number) => void;
    emptyOf: (g: any) => boolean; highlight: boolean; mixinIds?: Set<string>;
}> = ({ groups, activeIdx, onSelect, emptyOf, highlight, mixinIds }) => {
    const isMixin = (g: any) => !!mixinIds?.has(low(str(g?.id)));
    const rowRef = useRef<HTMLDivElement>(null);
    const mirrorRef = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(groups.length);
    const [menuOpen, setMenuOpen] = useState(false);
    // Ширины всех табов меряем в скрытом «зеркале», чтобы не было полу-табов:
    // в видимой строке рендерим только помещающиеся табы + кнопку «Другое».
    const measure = useCallback(() => {
        const row = rowRef.current, mirror = mirrorRef.current;
        if (!row || !mirror) return;
        const tabs = Array.from(mirror.querySelectorAll<HTMLElement>("[data-tab]"));
        const avail = row.clientWidth - 130;
        let used = 0, count = 0;
        for (const t of tabs) {
            const w = t.offsetWidth + 4;
            if (used + w > avail && count < tabs.length - 1) break;
            used += w; count++;
        }
        setVisible(Math.max(1, Math.min(count, tabs.length)));
    }, []);
    useLayoutEffect(() => { measure(); }, [measure, groups.length, activeIdx]);
    useEffect(() => {
        const row = rowRef.current; if (!row || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => measure());
        ro.observe(row);
        return () => ro.disconnect();
    }, [measure]);
    const overflow = groups.length - visible;
    const activeInOverflow = activeIdx >= visible;
    const moreLabel = activeInOverflow ? (str(groups[activeIdx]?.label) || str(groups[activeIdx]?.id)) : "Другое";
    return (
        <div className="fp-tabs fp-tabs--overflow" ref={rowRef}>
            {groups.slice(0, visible).map((g, i) => {
                const empty = emptyOf(g);
                return (
                    <button
                        key={str(g.id)}
                        className={cx("fp-tab", i === activeIdx && "fp-tab--on", empty && highlight && "fp-tab--warn", isMixin(g) && "fp-tab--mixin")}
                        onClick={() => onSelect(i)} title={isMixin(g) ? "Добавлено примесью" : empty ? "Пустая вкладка" : str(g.id)}
                    >
                        {str(g.label) || str(g.id)}
                        {isMixin(g) && <span className="fp-mixin-badge">примесь</span>}
                        {empty && highlight && <span className="fp-tab__dot" />}
                    </button>
                );
            })}
            {overflow > 0 && (
                <div className="fp-tabs__more">
                    <button className={cx("fp-tab", "fp-tab--more", activeInOverflow && "fp-tab--on", activeInOverflow && isMixin(groups[activeIdx]) && "fp-tab--mixin")} onClick={() => setMenuOpen((o) => !o)} title="Ещё вкладки">
                        <span className="fp-tab__morelabel">{moreLabel}</span>
                        {activeInOverflow && isMixin(groups[activeIdx]) && <span className="fp-mixin-badge">примесь</span>}
                        <span className="fp-tab__caret">{menuOpen ? "▴" : "▾"}</span>
                    </button>
                    {menuOpen && (
                        <div className="fp-tabs__menu">
                            {groups.slice(visible).map((g, k) => {
                                const i = visible + k;
                                return (
                                    <button key={str(g.id)} className={cx("fp-tabs__menuitem", i === activeIdx && "on", isMixin(g) && "fp-mixin")} onClick={() => { onSelect(i); setMenuOpen(false); }}>
                                        {str(g.label) || str(g.id)}
                                        {isMixin(g) && <span className="fp-mixin-badge">примесь</span>}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
            {!groups.length && <div className={cx("fp-empty-slot", highlight && "fp-empty-slot--warn")}>Панель без вкладок — публикация будет отклонена</div>}
            <div className="fp-tabs__mirror" ref={mirrorRef} aria-hidden="true">
                {groups.map((g) => <button key={str(g.id)} data-tab className="fp-tab" tabIndex={-1}>{str(g.label) || str(g.id)}</button>)}
            </div>
        </div>
    );
};

export const FormPreview: FC<Props> = ({ viewId, onSelect, modelIndex, initialCardId, embedded, docOverride, schemaOverride, mixinIds }) => {
    const isMixinId = (ref: unknown) => {
        if (!mixinIds || !mixinIds.size) return false;
        const s = low(str(ref));
        return mixinIds.has(s) || mixinIds.has(low(localId(s, domain)));
    };
    const storeDoc = useEditorStore((s) => s.doc);
    const storeSchema = useEditorStore((s) => s.schema);
    const storeCommit = useEditorStore((s) => s.commit);
    const doc = docOverride ?? storeDoc;
    const schema = schemaOverride ?? storeSchema;
    const commit = docOverride ? (_fn: (d: any) => void) => { /* предпросмотр генерации — только чтение */ } : storeCommit;

    const [cardId, setCardId] = useState<string>(initialCardId ?? "");
    const [cardMenuOpen, setCardMenuOpen] = useState(false);
    const [cardPickerOpen, setCardPickerOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<Record<string, number>>({});
    const [width, setWidth] = useState(460);
    const [density, setDensity] = useState<"compact" | "cozy">("cozy");
    const [theme, setTheme] = useState<"dark" | "light">("dark");
    const [showLabels, setShowLabels] = useState(true);
    const [fillSamples, setFillSamples] = useState(true);
    const [highlight, setHighlight] = useState(true);
    const [seed, setSeed] = useState(1);
    const [status, setStatus] = useState<string | null>(null);
    const timer = useRef<number | null>(null);
    const say = (m: string) => {
        setStatus(m);
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setStatus(null), 2600);
    };
    const dataTypes = (schema as any)?.dataTypes;

    useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

    const domain = doc ? domainIdOf(doc, schema) : "";
    const rv = useMemo(() => resolveView(doc, viewId, domain, modelIndex), [doc, viewId, domain, modelIndex]);
    const report = useMemo(
        () => (doc && schema ? checkForms(doc, schema, viewId, modelIndex) : null),
        [doc, schema, viewId, modelIndex],
    );
    const attrs = useMemo(
        () => (doc && rv?.view ? entityAttrs(doc, str(rv.view.entity), modelIndex).attrs : []),
        [doc, rv, modelIndex],
    );
    const attrById = useMemo(() => new Map(attrs.map((a) => [low(a.id), a])), [attrs]);
    const actions = useMemo(() => {
        const m = new Map<string, any>();
        for (const a of arr(doc?.get(["actions"]))) if (a?.id) m.set(str(a.id), a);
        return m;
    }, [doc, schema]);
    const linkages = useMemo(() => arr(schema?.linkages), [schema]);

    const cards = rv ? [...rv.cards.values()] : [];
    const card = cards.find((c) => str(c.id) === cardId) ?? cards[0] ?? null;
    const cardReport: CardReport | undefined = report?.cards.find((c) => c.cardId === str(card?.id));

    if (!doc || !rv?.view) {
        return <EmptyState icon="▤" title="Представление не найдено" hint="Выберите форму сущности." />;
    }
    if (!card) {
        return <EmptyState icon="▤" title="Нет карточек" hint="Создайте панель, окно или страницу на холсте — предпросмотр появится здесь." />;
    }

    const cid = str(card.id);
    const type = str(card.type);
    const meta = cardMeta(type as never);
    const tabIdx = activeTab[cid] ?? 0;

    const label = (() => {
        const raw = str(card.label) || cardTitle(card);
        return raw.replace(/\{(\w+)\}/g, (_m, a) => {
            const info = attrById.get(low(a));
            return fillSamples ? String(sampleValue(info, schema, a, seed)) : `{${a}}`;
        });
    })();

    const copyYaml = async () => {
        const usedGroups = new Set<string>();
        const usedWidgets = new Set<string>();
        const walk = (g: any, depth: number) => {
            if (!g || depth > 12 || usedGroups.has(str(g.id))) return;
            usedGroups.add(str(g.id));
            for (const c of expandComponents(g, rv, domain)) {
                if (c.kind === "widget") usedWidgets.add(c.ref);
                else if (c.node) walk(c.node, depth + 1);
            }
        };
        for (const t of arr(card.tabs)) walk(rv.groups.get(str(t?.tab)), 0);
        if (card.form) walk(rv.groups.get(localId(card.form, domain)), 0);
        if (typeof card.block === "string") walk(rv.groups.get(card.block), 0);
        const payload = {
            card: (() => { const c = { ...card }; delete c.inherited; return c; })(),
            groups: [...usedGroups].map((id) => rv.groups.get(id)).filter(Boolean),
            widgets: [...usedWidgets].map((id) => rv.widgets.get(id)).filter(Boolean),
        };
        const yaml = new Document(payload as never).toString({ lineWidth: 0, indent: 2 });
        try { await navigator.clipboard.writeText(yaml); say("YAML карточки скопирован в буфер"); }
        catch { say("Не удалось скопировать — доступ к буферу запрещён"); }
    };

    const tabGroups = arr(card.tabs)
        .map((t: any) => rv.groups.get(str(t?.tab)))
        .filter(Boolean);
    const activeGroup = tabGroups[Math.min(tabIdx, Math.max(0, tabGroups.length - 1))];

    const handleAction = useCallback((id: string) => say(`Предпросмотр: вызвано действие «${id}» (без выполнения)`), []);

    const renderWidget = (w: any, key: string) => {
        const node = (
            <WidgetMock key={key} w={w} dataTypes={dataTypes} attrById={attrById} actions={actions} linkages={linkages}
                schema={schema} doc={doc} modelIndex={modelIndex} entityRef={str(rv.view?.entity)}
                seed={seed} fill={fillSamples} showLabels={showLabels} density={density} onAction={handleAction} />
        );
        if (isMixinId(w?.id)) {
            return <div key={key} className="fp-mixin">{node}<span className="fp-mixin-badge fp-mixin-badge--corner">примесь</span></div>;
        }
        return node;
    };

    const renderGroup = (g: any, key: string, depth: number): JSX.Element => {
        if (depth > 12) return <div key={key} className="fp-issue">Слишком глубокая вложенность</div>;
        const comps = expandComponents(g, rv, domain);
        const gtype = str(g.type);
        if (!comps.length) {
            return (
                <div key={key} className={cx("fp-empty-slot", highlight && "fp-empty-slot--warn")}>
                    Пустой {gtype === "tab" ? "вкладка" : gtype === "form" ? "форма" : "блок"} «{str(g.id)}» — добавьте виджеты на холсте
                </div>
            );
        }
        if (gtype === "resizable_block_pair") {
            const ratio = (g as any).sizeRatio;
            const left = typeof ratio === "object" ? Number(ratio?.left) || 50 : 50;
            const blocks = comps.filter((c) => c.kind === "block" && c.node);
            return (
                <div key={key} className="fp-pair">
                    <div style={{ flex: left }}>{blocks[0] ? renderGroup(blocks[0].node, key + ":l", depth + 1) : <div className="fp-empty-slot">Левая секция пуста</div>}</div>
                    <div className="fp-pair__divider" title="sizeRatio {left}/{100 - left}" />
                    <div style={{ flex: 100 - left }}>{blocks[1] ? renderGroup(blocks[1].node, key + ":r", depth + 1) : <div className="fp-empty-slot">Правая секция пуста</div>}</div>
                </div>
            );
        }
        const row = str((g as any).layout?.direction) === "row";
        return (
            <div key={key} className={cx("fp-block", row && "fp-block--row", gtype === "form" && "fp-block--form", isMixinId(g.id) && "fp-mixin")}>
                {g.label && showLabels && <div className="fp-block__label">{str(g.label)}{isMixinId(g.id) && <span className="fp-mixin-badge">примесь</span>}</div>}
                {comps.map((c, i) => {
                    if (c.kind === "external") return <div key={i} className="fp-external">⧉ external: {c.ref.slice(9)}</div>;
                    if (c.missing) return <div key={i} className={cx("fp-issue", !highlight && "fp-issue--dim")}>Компонент «{c.ref}» не найден</div>;
                    if (c.kind === "widget" && c.node) return renderWidget(c.node, `${key}:${i}`);
                    if (c.node) return renderGroup(c.node, `${key}:${i}`, depth + 1);
                    return null;
                })}
            </div>
        );
    };

    const actionBtn = (ref: string, i: number, kind: "menu" | "footer" | "toolbar") => {
        const a = actions.get(localId(ref, domain));
        const name = str(a?.name) || ref;
        return (
            <button
                key={i} className={cx("fp-actbtn", kind === "menu" && "fp-actbtn--icon")}
                title={name} onClick={() => say(`Предпросмотр: вызвано действие «${ref}»`)}
            >{kind === "menu" ? "⋮" : name}</button>
        );
    };

    return (
        <div className="fp-wrap">
            {/* ── Панель управления предпросмотром ── */}
            {!embedded && (
            <div className="fp-controls">
                <div className="fp-cardpicker">
                    <button className="fp-cardpicker__trigger" onClick={() => setCardPickerOpen((o) => !o)}>
                        <span className="fp-cardpicker__glyph">{meta.glyph}</span>
                        <span className="fp-cardpicker__value">
                            <b>{cardTitle(card)}</b>
                            <code>{cid}</code>
                        </span>
                        <span className="fp-cardpicker__arrow">{cardPickerOpen ? "▴" : "▾"}</span>
                    </button>
                    {cardPickerOpen && (
                        <div className="fp-cardpicker__list">
                            {cards.map((c) => (
                                <button key={str(c.id)} className={cx("fp-cardpicker__opt", str(c.id) === cid && "on")}
                                    onClick={() => { setCardId(str(c.id)); setCardPickerOpen(false); }}>
                                    <b>{cardMeta(str(c.type) as never).glyph} {cardTitle(c)}</b>
                                    <code>{str(c.id)} · {str(c.type)}</code>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div style={{ flex: 1 }} />
                <label className="fp-ctl">
                    <span>Ширина</span>
                    <input type="range" min={320} max={920} step={10} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
                    <b>{width}px</b>
                </label>
                <button className={cx("fp-toggle", theme === "light" && "on")} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                    {theme === "dark" ? "☾ Тёмная" : "☀ Светлая"}
                </button>
                <button className={cx("fp-toggle", fillSamples && "on")} onClick={() => setFillSamples(!fillSamples)}>Примеры данных</button>
                <button className={cx("fp-toggle", highlight && "on")} onClick={() => setHighlight(!highlight)}>Подсветка проблем</button>
                <button className="fp-toggle" onClick={copyYaml}>⧉ YAML</button>
            </div>
            )}

            {rv.externalInherits && <div className="fp-banner fp-banner--warn">Часть структуры унаследована из внешнего домена и не раскрыта в предпросмотре.</div>}

            {/* ── Рамка устройства ── */}
            <div className="fp-stage">
                <div className="fp-device" data-theme={theme} data-density={density} style={{ width }}>
                    <div className="fp-device__head" style={{ ["--c-hue" as never]: `var(${meta.hue}, #f59e0b)` }}>
                        <span className="fp-device__glyph">{meta.glyph}</span>
                        <span className="fp-device__title">{label}</span>
                        <span className="fp-device__type">{meta.label}{card.inherited ? " · ↳" : ""}</span>
                        {type === "panel" && arr(card.menu).length > 0 && (
                            <span className="fp-device__menu">
                                <button className="fp-actbtn fp-actbtn--icon" title="Меню действий" onClick={() => setCardMenuOpen((o) => !o)}>⋮</button>
                                {cardMenuOpen && (
                                    <div className="fp-cardmenu">
                                        {arr(card.menu).map((m: any, i: number) => {
                                            const a = actions.get(localId(str(m?.action), domain));
                                            return (
                                                <button key={i} className={cx("fp-cardmenu__item", isMixinId(m?.action) && "fp-mixin")} onClick={() => { setCardMenuOpen(false); say(`Предпросмотр: вызвано действие «${str(m?.action)}»`); }}>
                                                    {str(a?.name) || str(m?.action)}
                                                    {isMixinId(m?.action) && <span className="fp-mixin-badge">примесь</span>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </span>
                        )}
                    </div>

                    {type === "page" && arr(card.actionPanel).length > 0 && (
                        <div className="fp-toolbar">
                            {arr(card.actionPanel).map((p: any, i: number) => {
                                if (p?.widget) {
                                    const w = rv.widgets.get(str(p.widget));
                                    if (w) return renderWidget(w, `ap:${i}`);
                                    return <span key={i} className="fp-issue">Виджет «{str(p.widget)}» не найден</span>;
                                }
                                return null;
                            })}
                        </div>
                    )}

                    {/* Вкладки панели/страницы */}
                    {(type === "panel" || (type === "page" && tabGroups.length > 0)) && (
                        <>
                            <OverflowTabs
                                groups={tabGroups}
                                activeIdx={tabIdx}
                                onSelect={(i) => setActiveTab((m) => ({ ...m, [cid]: i }))}
                                emptyOf={(g) => !expandComponents(g, rv, domain).length}
                                highlight={highlight}
                                mixinIds={mixinIds}
                            />
                            <div className="fp-device__body">
                                {activeGroup && (isMixinId(activeGroup.id)
                                    ? <div className="fp-mixin">{renderGroup(activeGroup, `tab:${tabIdx}`, 0)}<span className="fp-mixin-badge fp-mixin-badge--corner">примесь</span></div>
                                    : renderGroup(activeGroup, `tab:${tabIdx}`, 0))}
                            </div>
                        </>
                    )}

                    {/* Модальное окно */}
                    {type === "modal" && (
                        <div className="fp-device__body">
                            {card.form
                                ? rv.groups.get(localId(card.form, domain))
                                    ? renderGroup(rv.groups.get(localId(card.form, domain)), "form", 0)
                                    : <div className="fp-issue">Форма «{str(card.form)}» не найдена</div>
                                : <div className={cx("fp-empty-slot", highlight && "fp-empty-slot--warn")}>Окно без формы (form)</div>}
                            {highlight && cardReport?.missing.filter((m) => m.severity === "error").map((m) => (
                                <div key={m.attribute} className="fp-ghost">
                                    <span className="fp-ghost__star">＊</span>
                                    <span className="fp-ghost__name">{m.name || m.attribute}</span>
                                    <span className="fp-ghost__type">{m.dataType}</span>
                                    <span className="fp-ghost__hint">обязательное поле не добавлено</span>
                                    <button
                                        className="fp-ghost__fix"
                                        onClick={() => {
                                            commit((d) => { fixMissingAttribute(d, viewId, cid, m.attribute, domain, modelIndex); });
                                            say(`Поле «${m.attribute}» добавлено в форму`);
                                        }}
                                    >＋ Добавить</button>
                                </div>
                            ))}
                            <div className="fp-buttons">
                                {(arr(card.buttons).length ? arr(card.buttons) : [{ type: "submit", label: "Подтвердить" }, { type: "close", label: "Отменить" }])
                                    .map((b: any, i: number) => (
                                        <button
                                            key={i}
                                            className={cx("fp-btn", str(b?.type) === "submit" ? "fp-btn--primary" : "fp-btn--ghost")}
                                            onClick={() => say(`Предпросмотр: кнопка «${str(b?.label) || str(b?.type)}»`)}
                                        >{str(b?.label) || (str(b?.type) === "submit" ? "Подтвердить" : "Отменить")}</button>
                                    ))}
                            </div>
                        </div>
                    )}

                    {/* Страница с блоком */}
                    {type === "page" && !tabGroups.length && (
                        <div className="fp-device__body">
                            {typeof card.block === "string" && rv.groups.get(card.block)
                                ? renderGroup(rv.groups.get(card.block), "pageblock", 0)
                                : <div className={cx("fp-empty-slot", highlight && "fp-empty-slot--warn")}>Страница без контента: нужен block или tabs</div>}
                            {card.pinnedView && <div className="fp-pinned">📌 pinnedView: {str((card.pinnedView as any)?.view ?? card.pinnedView)}</div>}
                        </div>
                    )}

                    {/* Footer панели/окна */}
                    {arr(card.footer).length > 0 && (
                        <div className="fp-footer">
                            {arr(card.footer).map((f: any, i: number) => f?.action ? actionBtn(str(f.action), i, "footer") : null)}
                        </div>
                    )}
                </div>
            </div>

            {status && <div className="st-status">{status}</div>}
        </div>
    );
};

// ═══ Макет виджета с реальным типом контрола ═══
const WidgetMock = memo(function WidgetMock({ w, dataTypes, attrById, actions, linkages, schema, doc, modelIndex, entityRef, seed, fill, showLabels, onAction }: {
    w: any; dataTypes: any; attrById: Map<string, AttrInfo>; actions: Map<string, any>; linkages: any[];
    schema: any; doc: any; modelIndex?: any; entityRef?: string;
    seed: number; fill: boolean; showLabels: boolean; density: string; onAction: (id: string) => void;
}) {
    const type = str(w.type);
    const ctrl = str(w.control?.type);
    const attr = type === "attribute" ? attrById.get(low(str(w.attribute))) : undefined;
    const key = str(w.attribute) || str(w.id);
    const val = sampleValue(attr, dataTypes, key, seed);
    const [bool, setBool] = useState<boolean>(Boolean(val));
    const [menuOpen, setMenuOpen] = useState(false);
    useEffect(() => setBool(Boolean(val)), [seed, key]); // eslint-disable-line react-hooks/exhaustive-deps
    const labelText = str(w.label) || attr?.name || str(w.attribute) || str(w.id);
    const linkage = type === "linkage" || type === "linkage_list" ? arr(linkages).find((l: any) => low(str(l?.id)) === low(str(w.linkage))) : undefined;
    const nf = linkage?.nameFrom;
    const linkageLabel = str(nf?.[`side${str(w.side)}`]) || str(nf?.side1) || str(nf?.side2) || str(w.label) || str(linkage?.name) || str(w.linkage);
    // Имена атрибутов целевой сущности связи — для заголовков колонок table-контрола.
    const targetAttrNames = useMemo(() => {
        const m = new Map<string, string>();
        if (!linkage || !entityRef || !schema || !doc) return m;
        const currentFqid = fqidOf(schema, entityRef);
        const s1 = fqidOf(schema, str(linkage.side1));
        const targetRef = s1 === currentFqid ? str(linkage.side2) : str(linkage.side1);
        for (const a of entityAttrs(doc, targetRef, modelIndex).attrs) m.set(low(str(a.id)), str(a.name) || str(a.id));
        return m;
    }, [linkage, entityRef, schema, doc, modelIndex]);
    const colHeader = (c: any): string => str(c?.label) || targetAttrNames.get(low(str(c?.attribute))) || str(c?.attribute) || str(c?.id);

    if (type === "action") {
        const list = arr(w.actions);
        if (list.length) {
            const label = str(w.label) || "Действия";
            return (
                <div className="fp-widget-actionmenu">
                    <button className="fp-widget-action" onClick={() => setMenuOpen((o) => !o)} title="Меню действий">▾ {label}</button>
                    {menuOpen && (
                        <div className="fp-actionmenu">
                            {list.map((x: any, i: number) => {
                                const a = actions.get(str(x?.action));
                                return (
                                    <button key={i} className="fp-actionmenu__item" onClick={() => { setMenuOpen(false); onAction(str(x?.action)); }}>
                                        {str(a?.name) || str(x?.action)}
                                        {str(x?.description) && <span className="fp-actionmenu__desc">{str(x.description)}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            );
        }
        const a = actions.get(str(w.action));
        const label = str(w.label) || str(a?.name) || str(w.action) || str(w.id);
        return (
            <button className="fp-widget-action" onClick={() => onAction(str(w.action) || str(w.id))} title={str(w.action)}>
                ▸ {label}
            </button>
        );
    }
    if (type === "linkage") {
        // linkage с control.type: table — таблица; иначе имя из nameFrom + чипы справа.
        if (ctrl === "table") {
            const cols = arr(w.control?.columns);
            const headCols = cols.length ? cols : [{ id: "label", attribute: "label" }];
            return (
                <div className="fp-widget fp-widget--linkage">
                    {showLabels && (
                        <div className="fp-label fp-linklist__head">
                            {linkageLabel}
                            <button className="fp-editpencil" title="Редактировать" onClick={() => onAction(`linkage:${str(w.linkage)}`)}>✎</button>
                        </div>
                    )}
                    <div className="fp-linktable">
                        <table className="fp-table">
                            <thead><tr>{headCols.map((c: any) => <th key={str(c?.id)}>{colHeader(c)}</th>)}</tr></thead>
                            <tbody>
                                {fill
                                    ? [0, 1].map((i) => <tr key={i}>{headCols.map((c: any) => <td key={str(c?.id)}>{pick(NAMES, key + str(c?.id) + i, seed)}</td>)}</tr>)
                                    : <tr><td colSpan={headCols.length} className="fp-linkempty-cell">Пока ничего нет</td></tr>}
                            </tbody>
                        </table>
                        <div className="fp-linktotal">Всего: {fill ? 2 : 0}</div>
                    </div>
                </div>
            );
        }
        return (
            <div className="fp-widget fp-widget--linkage fp-linkrow">
                {showLabels && (
                    <div className="fp-label fp-linkrow__label">
                        {linkageLabel}
                        <button className="fp-editpencil" title="Редактировать связи" onClick={() => onAction(`linkage:${str(w.linkage)}`)}>✎</button>
                    </div>
                )}
                <div className="fp-linkchips">
                    {fill
                        ? [0, 1].map((i) => <span key={i} className="fp-refchip fp-refchip--filled">{pick(NAMES, key + i, seed)}</span>)
                        : <span className="fp-linkempty-inline">Нет связей</span>}
                </div>
            </div>
        );
    }
    if (type === "linkage_list" || type === "linked_objects_groups") {
        // linkage_list: подпись + сворачивание, таблица с колонками, «Пока ничего нет», «Всего: N».
        const cols = arr(w.columns);
        const headCols = cols.length ? cols : [{ id: "type", label: "Тип объекта" }, { id: "name", label: "Название" }];
        return (
            <div className="fp-widget fp-widget--linkage">
                {showLabels && (
                    <div className="fp-label fp-linklist__head">
                        {linkageLabel} <span className="fp-caret">⌃</span>
                        <button className="fp-editpencil" title="Редактировать" onClick={() => onAction(`linkage:${str(w.linkage)}`)}>✎</button>
                    </div>
                )}
                <div className="fp-linktable">
                    <table className="fp-table">
                        <thead><tr>{headCols.map((c: any) => <th key={str(c?.id)}>{colHeader(c)}</th>)}</tr></thead>
                        <tbody>
                            {fill
                                ? [0, 1].map((i) => <tr key={i}>{headCols.map((c: any) => <td key={str(c?.id)}>{pick(NAMES, key + str(c?.id) + i, seed)}</td>)}</tr>)
                                : <tr><td colSpan={headCols.length} className="fp-linkempty-cell">Пока ничего нет</td></tr>}
                        </tbody>
                    </table>
                    <div className="fp-linktotal">Всего: {fill ? 2 : 0}</div>
                </div>
            </div>
        );
    }
    if (type === "conversation" || type === "comments") {
        return (
            <div className="fp-widget">
                {showLabels && <div className="fp-label">{type === "conversation" ? "Переписка" : "Комментарии"}</div>}
                <div className="fp-bubble fp-bubble--in">{pick(NAMES, key, seed)}: Уточните приоритет инцидента.</div>
                <div className="fp-bubble fp-bubble--out">Принято, повышаю до High.</div>
            </div>
        );
    }
    if (type === "visualization") {
        const bars = CHART_HUES.map((h, i) => ({ h, v: 20 + ((hash(key + i) + seed * 13) % 80) }));
        return (
            <div className="fp-widget">
                {showLabels && <div className="fp-label">{str(w.name) || "Визуализация"}</div>}
                <svg viewBox="0 0 180 60" className="fp-chart" role="img" aria-label="Демо-диаграмма">
                    {bars.map((b, i) => (
                        <rect key={i} x={i * 30 + 4} y={60 - b.v * 0.55} width={22} height={b.v * 0.55} rx={3} fill={b.h} opacity={0.9} />
                    ))}
                </svg>
            </div>
        );
    }
    if (type === "history" || type === "runs_history") {
        return (
            <div className="fp-widget">
                {showLabels && <div className="fp-label">История</div>}
                {["Изменён статус", "Обновлён атрибут"].map((t, i) => (
                    <div key={i} className="fp-histrow"><span className="fp-histdot" />{t} · {pick(NAMES, key + i, seed)}</div>
                ))}
            </div>
        );
    }
    if (type === "card") {
        return <button className="fp-tile" onClick={() => onAction(str(w.action))}><span>▩</span>{str(w.label) || str(w.id)}</button>;
    }

    // ---- attribute: контрол по control.type, иначе по dataType ----
    const dt = attr?.dataType ?? "String";
    const dtNode = dataTypeNode(dataTypes, dt);
    const enumVals: string[] = arr(dtNode?.values ?? dtNode?.statuses).map((v: any) => str(v?.id ?? v)).filter(Boolean);
    const kind = ctrl || ({
        Boolean: "switch", Integer: "number", Float: "number", Text: "text_area",
        Timestamp: "date", Date: "date", File: "file", Array: "array", Table: "table",
        Reference: "reference", Color: "color", Uuid: "input",
    } as Record<string, string>)[dt] || (enumVals.length ? "select" : "input");

    const control = (() => {
        switch (kind) {
            case "switch": case "checkbox":
                return (
                    <button className={cx("fp-switch", bool && "on")} role="switch" aria-checked={bool} onClick={() => setBool(!bool)}>
                        <span className="fp-switch__knob" />
                    </button>
                );
            case "select": case "dropdown": case "radio": case "radio_group": {
                const opts = enumVals.length ? enumVals : [String(val), "Другое значение"];
                return kind.startsWith("radio")
                    ? <div className="fp-radio">{opts.slice(0, 3).map((o, i) => (
                        <label key={o} className="fp-radio__item"><input type="radio" name={`r-${key}`} defaultChecked={fill && i === 0} />{o}</label>
                    ))}</div>
                    : <select className="fp-input" defaultValue={fill ? opts[0] : ""}>{!fill && <option value="">—</option>}{opts.map((o) => <option key={o}>{o}</option>)}</select>;
            }
            case "text_area":
                return <textarea className="fp-input fp-input--area" rows={2} defaultValue={fill ? String(val) : ""} placeholder={showLabels ? "" : labelText} />;
            case "number":
                return <input className="fp-input" type="number" defaultValue={fill ? Number(val) : undefined} placeholder="0" />;
            case "date": case "date_picker":
                return <input className="fp-input" type="date" defaultValue={fill ? String(val) : ""} />;
            case "file": case "drag_drop_area":
                return <div className="fp-file">{fill ? <>📎 {String(val)}</> : "Перетащите файл или нажмите для выбора"}</div>;
            case "reference": case "reference_picker":
                return <div className="fp-refpicker"><span className="fp-refchip">◈ {fill ? String(val) : "Не выбрано"}</span></div>;
            case "array": case "multi_select": case "tag": case "mitre_multi_select":
                return <div className="fp-chips">{(fill ? (val as string[]) : []).map((v) => <span key={v} className="fp-refchip">{v} ×</span>)}<span className="fp-refchip fp-refchip--add">＋</span></div>;
            case "table":
                return (
                    <table className="fp-table">
                        <thead><tr><th>Хост</th><th>IP</th></tr></thead>
                        <tbody>{(fill ? (val as any[]) : []).map((r, i) => <tr key={i}><td>{r.a}</td><td>{r.b}</td></tr>)}</tbody>
                    </table>
                );
            case "color": case "color_picker":
                return <div className="fp-color"><span className="fp-color__sw" style={{ background: fill ? String(val) : "#6366f1" }} /><span>{fill ? String(val) : "#——"}</span></div>;
            case "counter":
                return <span className="fp-counter">{fill ? String(val) : "0"}</span>;
            case "rql":
                return <code className="fp-rql">{fill ? `${str(w.attribute)} = '${String(val)}'` : "RQL-запрос"}</code>;
            case "tree_path":
                return <span className="fp-crumb">Каталог / {pick(HOSTS, key, seed)} / …</span>;
            default:
                return <input className="fp-input" type="text" defaultValue={fill ? String(val) : ""} placeholder={showLabels ? "" : labelText} />;
        }
    })();

    // Reference: чип справа от названия (как linkage).
    if (kind === "reference" || kind === "reference_picker") {
        return (
            <div className="fp-widget fp-linkrow">
                {showLabels && (
                    <div className="fp-label fp-linkrow__label">
                        {labelText}
                        {attr?.required && <span className="fp-req" title="Обязательный атрибут">＊</span>}
                        {str(w.description) && <span className="fp-help" title={str(w.description)}>?</span>}
                    </div>
                )}
                <div className="fp-linkchips">{control}</div>
            </div>
        );
    }

    return (
        <div className="fp-widget">
            {showLabels && (
                <div className="fp-label">
                    {labelText}
                    {attr?.required && <span className="fp-req" title="Обязательный атрибут">＊</span>}
                    {str(w.description) && <span className="fp-help" title={str(w.description)}>?</span>}
                    <span className="fp-dt">{dt}</span>
                </div>
            )}
            {control}
        </div>
    );
});
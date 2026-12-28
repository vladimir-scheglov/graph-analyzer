import { useEffect, useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { suggestId } from "../entities/entity-utils";
import { cx, Field, Segmented, EmptyState } from "../entities/ui";
import { EntitySelect } from "../../ui/EntitySelect";
import { LinkageSelect } from "../../ui/LinkageSelect";
import { ViewSelect } from "../../ui/ViewSelect";
import { addMixin, updateMixinField, validateMixinId, generateSourceView } from "./mixins-handlers";
import { MIXIN_TEMPLATES, MIXIN_TYPE_META, MIXIN_VIEW_TYPES, resolveMixinViewContext } from "./mixin-model";
import { MixinPreview } from "./MixinPreview";
import { useMixinTargetSchema } from "./useMixinTargetSchema";
import { SchemaSelect } from "../../ui/SchemaSelect";
import type { MixinSchema } from "../../types";

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

type ViewType = "panel" | "page" | "tab" | "form" | "list";
const STEPS = ["Тип и шаблон", "Цель и источник", "Состав примеси", "Предпросмотр"];

interface Props { open: boolean; onClose: () => void }

export const MixinWizardModal: FC<Props> = ({ open, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const modelIndex = useEditorStore((s) => s.modelIndex);

    const [step, setStep] = useState(0);
    const [type, setType] = useState<"linkage" | "view">("view");
    const [tplId, setTplId] = useState<string | null>(null);
    const [name, setName] = useState("");
    const [id, setId] = useState("");
    const [idTouched, setIdTouched] = useState(false);
    const [targetEntity, setTargetEntity] = useState<string | null>(null);
    const [linkage, setLinkage] = useState<string | null>(null);
    const [fromEntity, setFromEntity] = useState<string | null>(null);
    const [viewType, setViewType] = useState<ViewType>("panel");
    const [fromView, setFromView] = useState<string | null>(null);
    const [sourceEntity, setSourceEntity] = useState<string | null>(null);
    const [toCard, setToCard] = useState<string | null>(null);
    const [selTabs, setSelTabs] = useState<Set<string>>(new Set());
    const [selWidgets, setSelWidgets] = useState<Set<string>>(new Set());
    const [selActions, setSelActions] = useState<Set<string>>(new Set());
    const [position, setPosition] = useState<"top" | "end">("end");

    useEffect(() => {
        if (!open) return;
        setStep(0); setType("view"); setTplId(null); setName(""); setId(""); setIdTouched(false);
        setTargetEntity(null); setLinkage(null); setFromEntity(null); setViewType("panel");
        setFromView(null); setToCard(null); setSelTabs(new Set()); setSelWidgets(new Set());
        setSelActions(new Set()); setPosition("end");
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.mixins.map((m) => m.id)), [schema.mixins]);
    const autoId = useMemo(() => suggestId(tplId ?? (name.trim() || "mixin"), "camel", existingIds, "mixin"), [tplId, name, existingIds]);
    const effectiveId = idTouched ? id : autoId;

    const templates = MIXIN_TEMPLATES.filter((t) => t.type === type);
    const pickTemplate = (tid: string) => {
        setTplId(tid);
        const t = MIXIN_TEMPLATES.find((x) => x.id === tid);
        if (t?.views[0]?.type) setViewType(t.views[0].type as ViewType);
    };

    const buildAdd = () => {
        const add: any = {};
        const pos = { type: position };
        if (viewType === "panel" || viewType === "page") {
            if (selTabs.size) add.tabs = { tabs: [...selTabs].map((t) => ({ tab: t })), position: pos };
            if (selActions.size) add.menu = { menu: [...selActions].map((a) => ({ action: a })), position: pos };
            if (selWidgets.size) add.actionPanel = { actionPanel: [...selWidgets].map((w) => ({ widget: w })), position: pos };
        } else if (viewType === "tab" || viewType === "form") {
            if (selWidgets.size) add.components = [...selWidgets].map((w) => ({ widget: w }));
        } else if (viewType === "list") {
            // List-миксин подмешивает исходный список (add.list) в целевой.
            if (fromView) add.list = fromView;
            if (selWidgets.size) add.actionPanel = { actionPanel: [...selWidgets].map((w) => ({ widget: w })), position: pos };
        }
        return add;
    };

    const draftView = useMemo(() => ({
        id: `${viewType}View`,
        type: viewType,
        ...(type === "view" && fromView ? { fromView } : {}),
        to: viewType === "list" ? { list: toCard } : { [viewType]: toCard },
        change: { add: buildAdd() },
    }), [viewType, type, fromView, toCard, selTabs, selWidgets, selActions, position]);

    const draftMixin = useMemo(() => ({
        id: effectiveId,
        ...(name.trim() ? { name: name.trim() } : {}),
        type,
        useForChild: true,
        entity: type === "linkage" ? { from: fromEntity ?? "", to: targetEntity ?? "" } : (targetEntity ?? ""),
        ...(type === "linkage" && linkage ? { linkage } : {}),
        views: [draftView],
    }) as unknown as MixinSchema, [effectiveId, name, type, fromEntity, targetEntity, linkage, draftView]);

    const { targetSchema, isCross, targetDomain, loading: targetLoading } = useMixinTargetSchema(draftMixin);
    const targetDomainId = targetSchema.metadata.id.toLowerCase();
    const ctx = useMemo(() => resolveMixinViewContext(schema, draftMixin, draftView as any, targetSchema), [schema, draftMixin, draftView, targetSchema]);
    const sourceTabs = ctx.sourceGroups.filter((g) => g.type === "tab");
    const sourceActionWidgets = ctx.sourceWidgets.filter((w) => w.type === "action");
    const sourceWidgets = ctx.sourceWidgets;
    const targetCards = ctx.innerCards;

    const toggle = (set: Set<string>, setter: (s: Set<string>) => void, v: string) => {
        const next = new Set(set);
        if (next.has(v)) next.delete(v); else next.add(v);
        setter(next);
    };

    const idErr = validateMixinId(effectiveId);
    const selectionCount = selTabs.size + selWidgets.size + selActions.size;
    const stepValid = [
        !idErr && !existingIds.has(effectiveId),
        !!targetEntity && (type !== "linkage" || (!!linkage && !!fromEntity)),
        !!toCard && selectionCount > 0,
        true,
    ];
    const canCreate = stepValid.every(Boolean);

    if (!open) return null;

    const create = () => {
        if (!canCreate) return;
        commit((d) => {
            addMixin(d, { id: effectiveId, type, name: name.trim() || undefined });
            updateMixinField(d, effectiveId, "entity", type === "linkage" ? { from: fromEntity, to: targetEntity } : targetEntity);
            if (type === "linkage" && linkage) updateMixinField(d, effectiveId, "linkage", linkage);
            updateMixinField(d, effectiveId, "views", JSON.parse(JSON.stringify([draftView])));
        });
        select(`mixin:${effectiveId}`);
        toast.success(`Примесь «${effectiveId}» создана`, "Проверьте встраивание на вкладке «Предпросмотр».");
        onClose();
    };

    const chip = (label: string, on: boolean, onClick: () => void, hint?: string) => (
        <button type="button" className={cx("mx-wiz__chip", on && "mx-wiz__chip--on")} onClick={onClick} title={hint}>
            {on ? "✓ " : ""}{label}
        </button>
    );

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll mx-wiz" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">⧉ Мастер примесей</h3>
                <div className="mx-wiz__steps">
                    {STEPS.map((s, i) => (
                        <button key={s} className={cx("mx-wiz__step", i === step && "mx-wiz__step--on", i < step && "mx-wiz__step--done")}
                            onClick={() => i < step && setStep(i)}>
                            <span className="mx-wiz__stepnum">{i < step ? "✓" : i + 1}</span>{s}
                        </button>
                    ))}
                </div>

                <div className="mx-wiz__body ent-scroll">
                    {step === 0 && (
                        <>
                            <Field label="Тип примеси">
                                <Segmented className="ent-seg--wide" active={type} onChange={(k) => { setType(k as "linkage" | "view"); setTplId(null); }}
                                    tabs={[
                                        { key: "view", label: "▦ Представление", title: MIXIN_TYPE_META.view.hint },
                                        { key: "linkage", label: "⇄ Через связь", title: MIXIN_TYPE_META.linkage.hint },
                                    ]} />
                            </Field>
                            <div className="ent-label" style={{ margin: "10px 0 6px" }}>Шаблон</div>
                            <div className="uir-tpls">
                                {templates.map((t) => (
                                    <button key={t.id} type="button" className={cx("uir-tpl", tplId === t.id && "uir-tpl--on")}
                                        style={{ ["--t-hue" as never]: `var(${MIXIN_TYPE_META[t.type].hue})` }} onClick={() => pickTemplate(t.id)}>
                                        <span className="uir-tpl__glyph">{t.glyph}</span>
                                        <span className="uir-tpl__body">
                                            <span className="uir-tpl__name">{t.label}</span>
                                            <span className="uir-tpl__hint">{t.hint}</span>
                                        </span>
                                        <span className="act-kit__rolecheck">{tplId === t.id ? "✓" : ""}</span>
                                    </button>
                                ))}
                            </div>
                            <div className="ent-grid ent-grid--1" style={{ marginTop: 12 }}>
                                <Field label="Название" help="Платформа игнорирует name — только для удобства.">
                                    <input className="ent-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Комментарии к объекту" />
                                </Field>
                                <Field label="ID примеси" help="Data ID, до 30 символов.">
                                    <input className="ent-input" style={{ fontFamily: "ui-monospace, Menlo, monospace" }} value={effectiveId}
                                        onChange={(e) => { setId(e.target.value); setIdTouched(true); }} placeholder="commentsMixin" />
                                </Field>
                            </div>
                            {(idErr || existingIds.has(effectiveId)) && (
                                <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>{idErr ?? "Примесь с таким ID уже есть"}</div>
                            )}
                        </>
                    )}

                    {step === 1 && (
                        <>
                            <Field label="Целевая сущность" help="Куда встраивается примесь (её форма сущности).">
                                <EntitySelect value={targetEntity} onChange={setTargetEntity} />
                            </Field>
                            {type === "linkage" ? (
                                <>
                                    <Field label="Связь (linkage)" help="Связь 1–1 (любая сторона) или 1–N (сторона 1).">
                                        <LinkageSelect value={linkage} onChange={setLinkage} />
                                    </Field>
                                    <Field label="Сущность-примесь (entity.from)" help="Объект этой сущности создаётся вместе с целевым.">
                                        <EntitySelect value={fromEntity} onChange={setFromEntity} />
                                    </Field>
                                </>
                            ) : (
                                <>
                                    <Field label="Исходное представление (fromView)" help="Представление-источник (isMixin), чьи элементы встраиваются.">
                                        <ViewSelect value={fromView} onChange={setFromView} filterType={viewType === "list" ? "list" : "entity"} allowOtherDomains={false} />
                                    </Field>
                                    <Field label="Создать исходное представление" help="Заготовка (isMixin) в текущем домене: форма с вкладкой и виджетами атрибутов либо список с колонками.">
                                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                            <div style={{ flex: 1 }}>
                                                <EntitySelect value={sourceEntity} onChange={setSourceEntity} />
                                            </div>
                                            <button
                                                className="ent-btn"
                                                disabled={!sourceEntity}
                                                onClick={() => {
                                                    if (!sourceEntity) return;
                                                    let newId: string | null = null;
                                                    commit((d) => {
                                                        newId = generateSourceView(d, schema, sourceEntity, viewType === "list" ? "list" : "entity");
                                                    });
                                                    if (newId) {
                                                        setFromView(newId);
                                                        toast.success(`Исходное представление «${newId}» создано`, "Наполните его виджетами на холсте при необходимости.");
                                                    }
                                                }}
                                            >＋ Создать</button>
                                        </div>
                                    </Field>
                                </>
                            )}
                            <Field label="Тип встраиваемого представления">
                                <Segmented className="ent-seg--wide" active={viewType} onChange={(k) => { setViewType(k as ViewType); setToCard(null); }}
                                    tabs={MIXIN_VIEW_TYPES.map((t) => ({ key: t.value, label: `${t.glyph} ${t.label}`, title: t.hint }))} />
                            </Field>
                            <Field label={viewType === "list" ? "Целевой список (to.list)" : "Целевая карточка/группа (to)"} help="Куда конкретно добавить элементы примеси.">
                                {viewType === "list" ? (
                                    <SchemaSelect
                                        value={toCard}
                                        onChange={setToCard}
                                        options={ctx.lists.map((l) => ({ value: l.id, name: l.label && l.label !== l.id ? l.label : l.id, id: l.id, domain: targetDomainId, hint: "list" }))}
                                        currentDomainId={targetDomainId}
                                        placeholder="— целевой список —"
                                        title="Целевой список"
                                        ariaLabel="Целевой список"
                                    />
                                ) : (
                                    <select className="ent-select" value={toCard ?? ""} onChange={(e) => setToCard(e.target.value || null)}>
                                        <option value="">— выберите —</option>
                                        {(viewType === "tab" || viewType === "form" ? ctx.targetGroups : targetCards).map((c) => (
                                            <option key={c.id} value={c.id}>{c.id}{c.label && c.label !== c.id ? ` · ${c.label}` : ""} ({c.type})</option>
                                        ))}
                                    </select>
                                )}
                            </Field>
                            {isCross && (
                                <div className="ent-banner ent-banner--info" style={{ marginTop: 8 }}>
                                    {targetLoading
                                        ? <>Загрузка схемы домена цели <code>{targetDomain}</code>…</>
                                        : <>Цель в домене <code>{targetDomain}</code> — карточки и списки загружены оттуда.</>}
                                </div>
                            )}
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <div className="ent-hint" style={{ marginBottom: 10 }}>
                                Выберите элементы источника, которые примесь добавит в цель. Позиция вставки — ниже.
                            </div>
                            {(viewType === "panel" || viewType === "page") && (
                                <>
                                    <div className="ent-label">Вкладки (add.tabs)</div>
                                    <div className="mx-wiz__chips">
                                        {sourceTabs.length ? sourceTabs.map((g) => chip(g.label ?? g.id, selTabs.has(g.id), () => toggle(selTabs, setSelTabs, g.id))) : <span className="ent-hint">Нет вкладок в источнике</span>}
                                    </div>
                                    <div className="ent-label">Действия в меню (add.menu)</div>
                                    <div className="mx-wiz__chips">
                                        {ctx.actions.length ? ctx.actions.map((a) => chip(a.name ?? a.id, selActions.has(a.id), () => toggle(selActions, setSelActions, a.id))) : <span className="ent-hint">Нет действий</span>}
                                    </div>
                                    <div className="ent-label">Виджеты действий (add.actionPanel)</div>
                                    <div className="mx-wiz__chips">
                                        {sourceActionWidgets.length ? sourceActionWidgets.map((w) => chip(w.label ?? w.id, selWidgets.has(w.id), () => toggle(selWidgets, setSelWidgets, w.id))) : <span className="ent-hint">Нет виджетов действий</span>}
                                    </div>
                                </>
                            )}
                            {(viewType === "tab" || viewType === "form" || viewType === "list") && (
                                <>
                                    <div className="ent-label">{viewType === "list" ? "Виджеты действий (add.actionPanel)" : "Компоненты-виджеты (add.components)"}</div>
                                    <div className="mx-wiz__chips">
                                        {(viewType === "list" ? sourceActionWidgets : sourceWidgets).length
                                            ? (viewType === "list" ? sourceActionWidgets : sourceWidgets).map((w) => chip(w.label ?? w.id, selWidgets.has(w.id), () => toggle(selWidgets, setSelWidgets, w.id)))
                                            : <span className="ent-hint">Нет виджетов в источнике</span>}
                                    </div>
                                </>
                            )}
                            <Field label="Позиция вставки">
                                <Segmented active={position} onChange={(k) => setPosition(k as "top" | "end")}
                                    tabs={[{ key: "end", label: "В конец" }, { key: "top", label: "В начало" }]} />
                            </Field>
                            {selectionCount === 0 && <div className="ent-banner ent-banner--warn" style={{ marginTop: 10 }}>Выберите хотя бы один элемент.</div>}
                        </>
                    )}

                    {step === 3 && (
                        <>
                            {canCreate ? (
                                <MixinPreview mixin={draftMixin} modelIndex={modelIndex} embedded />
                            ) : (
                                <EmptyState icon="⧉" title="Не всё заполнено" hint="Вернитесь на предыдущие шаги и укажите цель и состав примеси." />
                            )}
                        </>
                    )}
                </div>

                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <div style={{ flex: 1 }} />
                    {step > 0 && <button className="ent-btn" onClick={() => setStep((s) => s - 1)}>Назад</button>}
                    {step < 3 && (
                        <button className="ent-btn ent-btn--primary" disabled={!stepValid[step]} onClick={() => setStep((s) => s + 1)}>Далее</button>
                    )}
                    {step === 3 && (
                        <button className="ent-btn ent-btn--primary" disabled={!canCreate} onClick={create}>Создать примесь</button>
                    )}
                </div>
            </div>
        </div>
    );
}

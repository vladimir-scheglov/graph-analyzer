import { useEffect, useMemo, useRef, useState, type FC, type ReactNode } from "react";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { YamlView } from "../../ui/YamlView";
import { copyText, downloadText, safeFileName } from "../../ui/text-io";
import { cx, EmptyState, Field, InlineText, Segmented } from "../entities/ui";
import { IconButton } from "../../ui/icon-button";
import { Icon } from "../../ui/icons";
import { RefPicker, TypePicker } from "../../ui/picker";
import { useClickOutside } from "../../ui/use-click-outside";
import { RqlStudio } from "./RqlStudio";
import type { RqlContextInfo } from "./rql-analyzer";
import { buildDomainCatalog } from "./rql-scope";
import { BulkUndoBar, type BulkAction } from "./BulkUndoBar";
import {
    arr, str, low, readRules, validateRule, ruleStats, ruleYaml, findRuleUsages,
    entityAttrs, tableColumns, linkageInfo, attributeCoverage, typeLabel, FLAG_LABEL,
    TARGETS, EFFECTS, EFFECT_PAYLOAD, SCOPE_BUCKET, targetMeta, effectMeta,
    EFFECT_EXCLUDED, NESTABLE_TYPES,
    type DataRuleTarget, type DataRuleEffect, type RuleTab, type AttrInfo,
    type DataRuleRec, type RuleBucket, type RuleIssue,
} from "./dataRules-model";
import {
    setRuleField, setRuleCondition, setRuleEffect, setRuleTarget, renameRule, duplicateRule,
    addBucketItem, setBucketField, removeBucketItem, moveBucketItem, ensureNested,
    setNestedType, addAllAttributes, addAllLinkages, snapshotSection, restoreSection,
    EFFECT_PRESETS, planPreset, presetYaml, applyEffectPreset, recommendSide,
    presetDefaults,
} from "./dataRules-handlers";
import { CollapseButton, useCollapsed } from "../../ui/collapse";

type Tab = RuleTab | "yaml";
type Scope = "attributes" | "linkages";

function bucketListOf(rule: DataRuleRec | null, b: RuleBucket): any[] {
    if (!rule) return [];
    if (b === "attributes") return rule.attributes;
    if (b === "linkages") return rule.linkages;
    if (b === "nestedAttr") return rule.nested?.attributes ?? [];
    return rule.nested?.items ?? [];
}

const preview = (v: string, n = 52) => {
    const s = str(v).replace(/\s+/g, " ").trim();
    return s.length > n ? `${s.slice(0, n)}…` : s;
};

/** Единая раскладка поля: подпись сверху, контрол снизу. */
const Cell: FC<{ label: string; hint?: string; wide?: boolean; children: ReactNode }> = ({ label, hint, wide, children }) => (
    <label className={cx("dr-f", wide && "dr-f--wide")} title={hint}>
        <span className="dr-f__label">{label}</span>
        {children}
    </label>
);

/** Поле с RQL: та же раскладка, что и у остальных, кнопка внутри рамки. */
const CodeCell: FC<{ label: string; hint: string; value: string; onOpen: () => void }> = ({ label, hint, value, onOpen }) => (
    <div className="dr-f dr-f--wide" title={hint}>
        <span className="dr-f__label">{label}</span>
        <button type="button" className={cx("dr-codebox", value && "dr-codebox--set")} onClick={onOpen}>
            <span className="dr-codebox__val">{value ? preview(value) : "не задано"}</span>
            <span className="dr-codebox__go">{value ? "Изменить" : "Открыть редактор"}</span>
        </button>
    </div>
);

export const DataRuleDetail: FC = () => {
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const ruleId = useMemo(() => {
        const k = typeof selectionKey === "string" ? selectionKey : "";
        return k.startsWith("dataRule:") ? k.slice(9).split("/")[0] || null : null;
    }, [selectionKey]);
    if (!ruleId) {
        return <div className="ent-main__scroll ent-scroll">
            <EmptyState icon="⚖" title="Выберите правило слева"
                hint="Правило применяет эффект к атрибутам, вложенным элементам или связям при выполнении RQL-условия." />
        </div>;
    }
    return <Body key={ruleId} ruleId={ruleId} />;
};

const Body: FC<{ ruleId: string }> = ({ ruleId }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [tab, setTab] = useState<Tab>("condition");
    const [scope, setScope] = useState<Scope>("attributes");
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.dataRule.${ruleId}`);
    const [exportOpen, setExportOpen] = useState(false);
    const [issuesOpen, setIssuesOpen] = useState(false);
    const [miniRql, setMiniRql] = useState<{ bucket: RuleBucket; index: number; field: string } | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ bucket: RuleBucket; index: number; label: string } | null>(null);
    const [bulk, setBulk] = useState<BulkAction | null>(null);
    const [presetOpen, setPresetOpen] = useState(false);
    const [presetId, setPresetId] = useState(EFFECT_PRESETS[0].id);
    const exportRef = useClickOutside<HTMLDivElement>(exportOpen, () => setExportOpen(false));
    const listRef = useRef<HTMLDivElement>(null);
    const bulkSeq = useRef(0);

    const rule = useMemo(() => readRules(schema).find((r) => r.id === ruleId) ?? null, [schema, ruleId]);
    const [condMode, setCondMode] = useState<"always" | "never" | "rql">(() => {
        const r = readRules(schema).find((x) => x.id === ruleId);
        return r?.conditionAlways ? "always" : r?.conditionNever ? "never" : "rql";
    });

    const validation = useMemo(() => validateRule(schema, rule), [schema, rule]);
    const usages = useMemo(() => findRuleUsages(schema, ruleId), [schema, ruleId]);
    const attrs = useMemo(() => (rule ? entityAttrs(schema, rule.entity) : []), [schema, rule]);
    const cols = useMemo(() => (rule ? tableColumns(schema, rule.entity, rule.attribute) : []), [schema, rule]);
    const link = useMemo(() => (rule?.linkage ? linkageInfo(schema, rule.linkage) : null), [schema, rule]);
    const coverage = useMemo(() => (rule?.entity ? attributeCoverage(schema, rule.entity) : []), [schema, rule]);
    const takenIds = useMemo(() => new Set(arr((schema as any)?.dataRules).filter((r: any) => str(r?.id) !== ruleId).map((r: any) => str(r?.id))), [schema, ruleId]);
    const yaml = useMemo(() => (tab === "yaml" && rule ? ruleYaml(rule) : ""), [tab, rule, schema]);

    const entities = useMemo(() => arr((schema as any)?.entities).map((e: any) => ({
        value: str(e.id), label: str(e.name) || str(e.id), hint: `${arr(e?.attributes).length} атрибутов`, group: "Сущности домена",
    })), [schema]);

    const entityLinkages = useMemo(() => arr((schema as any)?.linkages).map((l: any) => {
        const s1 = str(l?.side1); const s2 = str(l?.side2);
        return { value: str(l.id), label: str(l.name) || str(l.id), hint: `${s1} ↔ ${s2} · ${str(l.type)}`, group: "Связи домена", side1: s1, side2: s2, symmetric: low(s1) === low(s2) };
    }), [schema]);

    const rqlCtx = useMemo<RqlContextInfo>(() => ({
        entityAttrs: attrs.map((a) => ({ id: a.id, dataType: a.dataType, name: a.name, referenceEntity: a.referenceEntity, itemDataType: a.itemDataType, itemReferenceEntity: a.itemReferenceEntity })),
        rowAttrs: cols.map((a) => ({ id: a.id, dataType: a.dataType, name: a.name, referenceEntity: a.referenceEntity, itemDataType: a.itemDataType, itemReferenceEntity: a.itemReferenceEntity })),
        linkAttrs: (link?.attributes ?? []).map((a) => ({ id: a.id, dataType: a.dataType, name: a.name, referenceEntity: a.referenceEntity, itemDataType: a.itemDataType, itemReferenceEntity: a.itemReferenceEntity })),
        entities: arr((schema as any)?.entities).map((e: any) => str(e.id)),
        linkages: arr((schema as any)?.linkages).map((l: any) => str(l.id)),
        domains: arr((modelIndex as any)?.domains).map((d: any) => str(d.id)),
        dataTypes: arr((schema as any)?.dataTypes).map((d: any) => ({
            id: str(d.id), kind: str(d.kind),
            values: [...arr(d?.values).map((v: any) => str(v?.id)), ...arr(d?.statuses).map((v: any) => str(v?.id))].filter(Boolean),
        })),
        placement: rule?.target === "entityAttribute" ? "row" : rule?.target === "linkage" ? "link" : "entity",
        currentDomain: str((schema as any)?.metadata?.id),
        ruleEntity: rule?.entity || undefined,
        catalog: buildDomainCatalog(schema, modelIndex),
    }), [attrs, cols, link, schema, modelIndex, rule?.target, rule?.entity]);

    const miniCtx = useMemo<RqlContextInfo>(() => {
        if (!miniRql || !rule || miniRql.bucket === "linkages") return rqlCtx;
        const row: any = bucketListOf(rule, miniRql.bucket)[miniRql.index];
        const attrId = str(row?.attribute);
        if (!attrId) return rqlCtx;
        const pool = miniRql.bucket === "nestedAttr" ? cols : attrs;
        const info = pool.find((a) => low(a.id) === low(attrId));
        if (!info || info.dataType !== "Reference") return rqlCtx;
        const owner = arr((schema as any)?.entities).find((e: any) => low(e?.id) === low(rule.entity));
        const rawAttr = arr(owner?.attributes).find((a: any) => low(a?.id) === low(attrId));
        const refEntity = str(rawAttr?.entity);
        if (!refEntity) return rqlCtx;
        return { ...rqlCtx, candidateEntity: refEntity, candidateAttrs: entityAttrs(schema, refEntity).map((a) => ({ id: a.id, dataType: a.dataType, name: a.name })) };
    }, [miniRql, rule, rqlCtx, attrs, cols, schema]);

    const [expanded, setExpanded] = useState(false);
    const [presetValues, setPresetValues] = useState<Record<string, string>>({});

    const presetLinks = useMemo(() => entityLinkages.map((l) => ({ id: l.value, side1: l.side1, side2: l.side2, symmetric: l.symmetric })), [entityLinkages]);
    const activePreset = EFFECT_PRESETS.find((p) => p.id === presetId) ?? EFFECT_PRESETS[0];
    const presetPlan = useMemo(() => planPreset(
        activePreset,
        attrs.map((a) => ({ id: a.id, dataType: a.dataType, system: a.system, readonly: a.readonly, required: a.required })),
        presetLinks, rule?.entity ?? "", EFFECT_EXCLUDED[activePreset.effect] ?? new Set(),
        presetValues,
    ), [activePreset, attrs, presetLinks, rule?.entity, presetValues]);
    const presetPreview = useMemo(
        () => presetYaml(activePreset, presetPlan, rule?.entity ?? "", presetValues),
        [activePreset, presetPlan, rule?.entity, presetValues],
    );

    useEffect(() => { setPresetValues(presetDefaults(activePreset)); }, [activePreset]);
    useEffect(() => { if (tab !== "condition") setExpanded(false); }, [tab]);
    useEffect(() => {
        if (!expanded) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape" || e.shiftKey) return;
            const root = document.querySelector(".dr-full .rs");
            if (root?.getAttribute("data-stops") === "1") return;
            if (root?.querySelector(".suggest-widget.visible")) return;
            setExpanded(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [expanded]);

    useEffect(() => { setMiniRql(null); setIssuesOpen(false); }, [ruleId]);
    // Режим условия мог измениться снаружи (undo/redo, правка в «Код») —
    // синхронизируем локальный переключатель с фактическим condition.
    useEffect(() => {
        if (!rule) return;
        const m = rule.conditionAlways ? "always" : rule.conditionNever ? "never" : "rql";
        setCondMode((prev) => (prev === m ? prev : m));
    }, [rule?.conditionAlways, rule?.conditionNever]);
    useEffect(() => {
        if (rule && !rule.attributes.length && rule.linkages.length) setScope("linkages");
    }, [ruleId, rule?.attributes.length, rule?.linkages.length]);

    /* ── все хуки выше ── */

    if (!rule) {
        return <div className="ent-main__scroll ent-scroll">
            <EmptyState icon="⚖" title={`Правило «${ruleId}» не найдено`} hint="Узел удалён или ещё не записан." />
        </div>;
    }

    const em = effectMeta(rule.effect);
    const tm = targetMeta(rule.target);
    const st = ruleStats(rule);
    const payloadKind = EFFECT_PAYLOAD[rule.effect];
    const nestableAttrs = attrs.filter((a) => NESTABLE_TYPES.has(a.dataType));
    const compatibleAttrs = attrs.filter((a) => !a.system && !EFFECT_EXCLUDED[rule.effect]?.has(a.dataType));
    const attrOptions = compatibleAttrs.map((a) => ({
        value: a.id, label: a.name, hint: `${a.id} · ${typeLabel(a.dataType)}`,
        group: a.inherited ? `Наследовано · ${a.owner}` : "Атрибуты сущности", badge: typeLabel(a.dataType),
    }));
    const colOptions = cols.map((a) => ({ value: a.id, label: a.name, hint: `${a.id} · ${typeLabel(a.dataType)}`, group: "Колонки таблицы", badge: typeLabel(a.dataType) }));
    const linkOptions = entityLinkages.map((l) => ({ value: l.value, label: l.label, hint: l.hint, group: l.group }));

    const activeBucket: RuleBucket = rule.target === "entityAttribute"
        ? (rule.nested?.type === "array" ? "nestedItem" : "nestedAttr")
        : rule.target === "linkage" ? "linkages" : scope;
    const activeList = bucketListOf(rule, activeBucket);
    const activeOptions = activeBucket === "linkages" ? linkOptions : activeBucket === "nestedAttr" ? colOptions : attrOptions;
    const keyField = activeBucket === "linkages" ? "linkage" : activeBucket === "nestedItem" ? "item" : "attribute";
    const isLinkBucket = activeBucket === "linkages";

    // Состояние шагов «Условие → Эффект → Цели» на вкладке эффекта.
    const condOk = condMode === "always" || (condMode === "rql" && !!rule.condition);
    const condState = condMode === "always" ? "Всегда — без проверки"
        : condMode === "never" ? "Никогда — правило отключено"
            : rule.condition ? `RQL: ${preview(rule.condition, 36)}` : "RQL-условие не задано";
    const needsNested = rule.target === "entityAttribute" && !rule.nested;
    const targetsWord = isLinkBucket ? "связей" : activeBucket === "nestedItem" ? "элементов" : activeBucket === "nestedAttr" ? "колонок" : "атрибутов";
    const targetsState = activeList.length ? `${activeList.length} ${targetsWord}` : "Не выбраны";
    const addLabel = isLinkBucket ? "Связь" : activeBucket === "nestedItem" ? "Элемент" : activeBucket === "nestedAttr" ? "Колонка" : "Атрибут";
    const canBulk = isLinkBucket ? entityLinkages.length > 0
        : activeBucket === "attributes" ? compatibleAttrs.length > 0
            : activeBucket === "nestedAttr" ? cols.length > 0 : false;
    const emptyHint = needsNested
        ? "Вложенное правило действует на колонки таблицы или элементы массива. Создайте блок nested и добавьте цели."
        : isLinkBucket
            ? `Эффект «${em.label}» будет применён к выбранным связям. Добавьте связь и укажите её сторону.`
            : activeBucket === "nestedItem"
                ? "Добавьте индексы элементов массива: 0, 1, … или * для всех."
                : `Эффект «${em.label}» будет применён к выбранным ${activeBucket === "nestedAttr" ? "колонкам" : "атрибутам"}. Добавьте их по одному или все совместимые сразу.`;
    const payNote = payloadKind === "value"
        ? "Для каждой цели задайте значение: статическое или RQL-выражение (выражение перекрывает статическое). Для Reference поддерживается только выражение."
        : payloadKind === "filter"
            ? "Для каждой цели достаточно одного: условие допустимости (constraint) или выражение набора допустимых значений (expression). Для связей вместо них можно задать лимиты количества."
            : null;

    /** Замечания другой корзины не показываются — они относятся к другому режиму. */
    const scopedEffectIssues = validation.byTab.effect.filter((i) => {
        const b = i.scope ? SCOPE_BUCKET[i.scope] : null;
        return !b || b === activeBucket;
    });
    const tabIssues: Record<Tab, RuleIssue[]> = {
        main: validation.byTab.main,
        condition: validation.byTab.condition,
        effect: scopedEffectIssues,
        check: validation.byTab.check,
        yaml: [],
    };
    const activeIssues = tabIssues[tab];
    const errCount = activeIssues.filter((i) => i.severity === "error").length;
    const warnCount = activeIssues.filter((i) => i.severity === "warning").length;

    const setField = (b: RuleBucket, i: number, field: string, v: unknown) =>
        commit((d) => { setBucketField(d, ruleId, b, i, field, v); });

    const scrollToEnd = () => requestAnimationFrame(() => {
        const el = listRef.current;
        if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });

    const withUndo = (label: string, tone: BulkAction["tone"], detail: string | undefined, run: () => void) => {
        const idx = arr(doc.get(["dataRules"])).findIndex((r: any) => str(r?.id) === ruleId);
        const snap = snapshotSection(doc, idx >= 0 ? ["dataRules", idx, "rule"] : ["dataRules"]);
        run();
        setBulk({ key: ++bulkSeq.current, label, tone, detail, undo: () => commit((d) => { restoreSection(d, snap); }) });
    };

    const addOne = () => {
        const seed = isLinkBucket ? (entityLinkages[0]?.value ?? "")
            : activeBucket === "nestedItem" ? "0"
                : (compatibleAttrs.find((a) => !activeList.some((x: any) => low(x.attribute) === low(a.id)))?.id ?? "");
        commit((d) => { addBucketItem(d, ruleId, activeBucket, "", seed); });
        scrollToEnd();
    };

    const addBulk = () => {
        let n = 0;
        withUndo("", "add", undefined, () => {
            commit((d) => {
                if (isLinkBucket) {
                    const links = entityLinkages.flatMap((l) => l.symmetric ? [{ id: l.value, side: 1 }, { id: l.value, side: 2 }] : [{ id: l.value }]);
                    n = addAllLinkages(d, ruleId, links);
                } else if (activeBucket === "attributes") n = addAllAttributes(d, ruleId, compatibleAttrs.map((a) => a.id));
                else if (activeBucket === "nestedAttr") n = addAllAttributes(d, ruleId, cols.map((a) => a.id));
            });
        });
        if (n) { scrollToEnd(); setBulk((b) => b ? { ...b, label: `Добавлено: ${n}`, detail: "Системные и несовместимые по типу исключены" } : b); }
        else { setBulk(null); toast.info("Нечего добавлять", "Все совместимые элементы уже в правиле"); }
    };

    const doExport = async (kind: "copy" | "file") => {
        setExportOpen(false);
        const text = ruleYaml(rule);
        if (kind === "copy") { const ok = await copyText(text); toast[ok ? "success" : "error"](ok ? "YAML скопирован" : "Не удалось скопировать"); }
        else downloadText(`${safeFileName(ruleId)}.yaml`, text, "application/yaml");
    };

    const TABS: Array<{ key: Tab; label: string; count?: number; issues: number }> = [
        { key: "main", label: "Основное", issues: tabIssues.main.length },
        { key: "condition", label: "Условие", issues: tabIssues.condition.length },
        { key: "effect", label: "Эффект", count: st.targets, issues: tabIssues.effect.length },
        { key: "check", label: "Проверка", issues: tabIssues.check.length },
        { key: "yaml", label: "YAML", issues: 0 },
    ];

    const miniRow: any = miniRql ? bucketListOf(rule, miniRql.bucket)[miniRql.index] : null;
    const miniValue = miniRql ? str(miniRow?.[miniRql.field]) : "";
    const miniLabel = str(miniRow?.attribute ?? miniRow?.linkage ?? miniRow?.item ?? "");

    const renderRow = (a: any) => {
        const rowIssues = validation.issues.filter((i) => i.scope && SCOPE_BUCKET[i.scope] === activeBucket && i.index === a.index);
        const errs = rowIssues.filter((i) => i.severity === "error").length;
        const info: AttrInfo | undefined = isLinkBucket ? undefined
            : (activeBucket === "nestedAttr" ? cols : attrs).find((x) => low(x.id) === low(a.attribute));
        const linkMeta = isLinkBucket ? entityLinkages.find((l) => low(l.value) === low(a.linkage)) : undefined;
        const flags = info ? [info.required && "required", info.readonly && "readonly", info.system && "system", info.inherited && "inherited"].filter(Boolean) as string[] : [];
        const rec = isLinkBucket ? recommendSide(rule.entity, linkMeta ? { side1: linkMeta.side1, side2: linkMeta.side2, symmetric: linkMeta.symmetric } : undefined) : null;
        const curSide = a.side ? Number(a.side) : null;

        return (
            <div className={cx("dr-card2", errs ? "dr-card2--err" : null, (rowIssues.length && !errs) ? "dr-card2--warn" : null)}>
                <div className="dr-card2__head">
                    <span className="dr-card2__ord">{a.index + 1}</span>
                    <div className="dr-card2__pick">
                        {activeBucket === "nestedItem" ? (
                            <InlineText mono value={String(a.item ?? "")} placeholder="0 или *"
                                validate={(v) => !v ? "Индекс обязателен" : v === "*" || /^\d+$/.test(v) ? null : "Целое ≥ 0 или *"}
                                onCommit={(v) => setField(activeBucket, a.index, "item", v)} />
                        ) : (
                            <RefPicker value={a[keyField]} options={activeOptions} glyph={isLinkBucket ? "⇄" : "▦"}
                                placeholder={isLinkBucket ? "Выберите связь" : "Выберите атрибут"}
                                title={isLinkBucket ? "Связь правила" : "Атрибут правила"}
                                invalid={!a[keyField]}
                                onChange={(v) => setField(activeBucket, a.index, keyField, v || undefined)} />
                        )}
                    </div>
                    {info && <span className="dr-tag dr-tag--type">{typeLabel(info.dataType)}</span>}
                    {flags.map((f) => (
                        <span key={f} className={cx("dr-tag", `dr-tag--${f}`)} title={FLAG_LABEL[f]?.hint}>{FLAG_LABEL[f]?.label ?? f}</span>
                    ))}
                    {rowIssues.length > 0 && (
                        <button className={cx("dr-card2__badge", errs ? "dr-card2__badge--err" : null)}
                            title={rowIssues.map((i) => i.message).join("\n")} onClick={() => setIssuesOpen(true)}>
                            <Icon name="alert" />{rowIssues.length}
                        </button>
                    )}
                    <div className="dr-card2__tools">
                        <IconButton icon="arrowUp" size="sm" label="Выше" disabled={a.index === 0}
                            onClick={() => commit((d) => { moveBucketItem(d, ruleId, activeBucket, a.index, a.index - 1); })} />
                        <IconButton icon="arrowDown" size="sm" label="Ниже" disabled={a.index === activeList.length - 1}
                            onClick={() => commit((d) => { moveBucketItem(d, ruleId, activeBucket, a.index, a.index + 2); })} />
                        <IconButton icon="trash" size="sm" intent="danger" label="Убрать из правила"
                            onClick={() => setPendingDelete({ bucket: activeBucket, index: a.index, label: a[keyField] || `#${a.index + 1}` })} />
                    </div>
                </div>

                {isLinkBucket && linkMeta && (
                    <div className="dr-sub">
                        <div className="dr-sub__head">Сторона связи</div>
                        <div className="dr-sub__grid">
                            <Cell label="Учитываемая сторона" hint="Сторона связи, к объектам которой применяется правило">
                                <select className="dr-input" value={a.side ?? ""} onChange={(e) => setField(activeBucket, a.index, "side", e.target.value || undefined)}>
                                    <option value="">Авто{linkMeta.symmetric ? " — нужно указать" : ""}</option>
                                    <option value="1">Сторона 1 · {linkMeta.side1}</option>
                                    <option value="2">Сторона 2 · {linkMeta.side2}</option>
                                </select>
                            </Cell>
                            <div className="dr-f">
                                <span className="dr-f__label">Рекомендация</span>
                                {rec?.side != null && curSide !== rec.side ? (
                                    <button type="button" className="dr-reco" onClick={() => setField(activeBucket, a.index, "side", String(rec.side))}>
                                        <b>Подставить сторону {rec.side}</b>
                                        <em>{rec.reason}</em>
                                    </button>
                                ) : (
                                    <p className="dr-note">{rec?.reason ?? "Связь не выбрана"}</p>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {payloadKind === "none" && (
                    <div className="dr-sub">
                        <p className="dr-note">Дополнительное условие не требуется — эффект применяется, когда выполняется условие правила на вкладке «Условие».</p>
                    </div>
                )}

                {payloadKind === "value" && !isLinkBucket && (
                    <div className="dr-sub">
                        <div className="dr-sub__head">Значение по умолчанию</div>
                        <div className="dr-sub__grid">
                            <Cell label="Статическое значение" hint="Значение соответствующего типа данных">
                                <input key={`v:${a.value ?? ""}`} className="dr-input" defaultValue={a.value ?? ""} placeholder="Например: NEW"
                                    onKeyDown={(e) => e.stopPropagation()}
                                    onBlur={(e) => setField(activeBucket, a.index, "value", e.target.value || undefined)} />
                            </Cell>
                            <CodeCell label="Выражение RQL" hint="Вычисляет значение; перекрывает статическое"
                                value={a.expression} onOpen={() => setMiniRql({ bucket: activeBucket, index: a.index, field: "expression" })} />
                        </div>
                    </div>
                )}

                {payloadKind === "filter" && (
                    <div className="dr-sub">
                        <div className="dr-sub__head">Ограничение допустимых значений</div>
                        <div className="dr-sub__grid">
                            <CodeCell label="Условие допустимости" hint="Логическое RQL-условие: значение допустимо, если true"
                                value={a.constraint} onOpen={() => setMiniRql({ bucket: activeBucket, index: a.index, field: "constraint" })} />
                            <CodeCell label="Выражение допустимых значений" hint="RQL-выражение, возвращающее набор допустимых значений"
                                value={a.expression} onOpen={() => setMiniRql({ bucket: activeBucket, index: a.index, field: "expression" })} />
                            {isLinkBucket && (
                                <>
                                    <Cell label="Минимум связей">
                                        <input key={`min:${a.min_count ?? ""}`} className="dr-input" type="number" min={0} defaultValue={a.min_count ?? ""} placeholder="—"
                                            onKeyDown={(e) => e.stopPropagation()}
                                            onBlur={(e) => setField(activeBucket, a.index, "min_count", e.target.value)} />
                                    </Cell>
                                    <Cell label="Максимум связей">
                                        <input key={`max:${a.max_count ?? ""}`} className="dr-input" type="number" min={0} defaultValue={a.max_count ?? ""} placeholder="—"
                                            onKeyDown={(e) => e.stopPropagation()}
                                            onBlur={(e) => setField(activeBucket, a.index, "max_count", e.target.value)} />
                                    </Cell>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {(!em.forbidsMessage || !em.forbidsHelp) && (
                    <div className="dr-sub">
                        <div className="dr-sub__head">Сообщения</div>
                        <div className="dr-sub__grid">
                            {!em.forbidsMessage && (
                                <Cell label="Сообщение при нарушении">
                                    <input key={`m:${a.message ?? ""}`} className="dr-input" defaultValue={a.message ?? ""} placeholder="Выбрано недопустимое значение"
                                        onKeyDown={(e) => e.stopPropagation()}
                                        onBlur={(e) => setField(activeBucket, a.index, "message", e.target.value || undefined)} />
                                </Cell>
                            )}
                            {!em.forbidsHelp && (
                                <Cell label="Справка при наведении">
                                    <input key={`h:${a.help ?? ""}`} className="dr-input" defaultValue={a.help ?? ""} placeholder="Выберите стандарт сначала"
                                        onKeyDown={(e) => e.stopPropagation()}
                                        onBlur={(e) => setField(activeBucket, a.index, "help", e.target.value || undefined)} />
                                </Cell>
                            )}
                        </div>
                    </div>
                )}
            </div>
        );
    };

    return (
        <>
            <header className={cx("ent-header", headCollapsed && "ent-header--collapsed")}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar" style={{ background: `linear-gradient(135deg, var(${em.hue}), var(--dr-indigo), var(--dr-cyan))` }}>{em.glyph}</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {rule.name || ruleId}
                            <span className="ent-pill" style={{ color: `var(${em.hue})`, borderColor: `color-mix(in srgb, var(${em.hue}) 45%, transparent)` }}>{em.glyph} {em.label}</span>
                            <span className="ent-pill">{tm.glyph} {tm.label}</span>
                            {(rule.target === "linkage" || (rule.target === "entityAttribute" && rule.effect === "allowed")) && (
                                <span className="ent-pill ent-pill--danger" title="Платформа отклонит схему с такой комбинацией (zod: not supported yet)">⚠ не поддерживается</span>
                            )}
                            {condMode === "always" ? <span className="ent-pill ent-pill--warn">∞ всегда</span>
                                : condMode === "never" ? <span className="ent-pill">⊘ никогда</span>
                                    : <span className="ent-pill ent-pill--accent">RQL</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <code>{ruleId}</code>
                            {rule.entity && <span> · {rule.entity}</span>}
                            {rule.attribute && <span> · {rule.attribute}</span>}
                            {rule.linkage && <span> · {rule.linkage}</span>}
                            {usages.length > 0 && <span> · использований {usages.length}</span>}
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button className="ent-btn ent-btn--sm" onClick={() => {
                            let id: string | null = null;
                            commit((d) => { id = duplicateRule(d, ruleId); });
                            if (id) { select(`dataRule:${id}`); toast.success("Создана копия"); }
                        }}>⧉ Дублировать</button>
                        <div className="dt-pop-wrap" ref={exportRef}>
                            <button className="ent-btn ent-btn--sm" onClick={() => setExportOpen((v) => !v)}>⇩ Экспорт ▾</button>
                            {exportOpen && <div className="dt-pop" role="menu">
                                <button onClick={() => doExport("copy")}>Скопировать YAML</button>
                                <button onClick={() => doExport("file")}>Скачать .yaml</button>
                            </div>}
                        </div>
                        <button className="ent-btn ent-btn--danger ent-btn--sm"
                            onClick={() => window.dispatchEvent(new CustomEvent("dataRule:request-delete", { detail: ruleId }))}>× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed}
                            onToggle={toggleHead}
                            axis="vertical"
                            size="sm"
                            variant="ghost"
                            className="ent-header__collapse"
                            title={headCollapsed ? "Развернуть шапку" : "Свернуть шапку — больше места контенту"}
                        />
                    </div>
                </div>
                <nav className="ent-tabs">
                    {TABS.map((t) => (
                        <button key={t.key} className={cx("ent-tab", tab === t.key && "ent-tab--active")} onClick={() => { setTab(t.key); setIssuesOpen(false); }}>
                            {t.label}
                            {t.count !== undefined && <span className="ent-tab__count">{t.count}</span>}
                            {t.issues > 0 && <span className="ent-tab__dot" title={`${t.issues} замечаний`} />}
                        </button>
                    ))}
                </nav>
            </header>

            <div className="dr-issuebar" data-state={errCount ? "err" : warnCount ? "warn" : "ok"}>
                <span className="dr-issuebar__dot" />
                <span className="dr-issuebar__text">
                    {errCount ? `${errCount} ошибок` : warnCount ? `${warnCount} предупреждений` : activeIssues.length ? `${activeIssues.length} замечаний` : "Замечаний на этой вкладке нет"}
                    {tab === "effect" && rule.target === "entity" && <em> · режим: {isLinkBucket ? "связи" : "атрибуты"}</em>}
                </span>
                {activeIssues.length > 0 && (
                    <button className="dr-issuebar__btn" onClick={() => setIssuesOpen((v) => !v)}>{issuesOpen ? "Скрыть" : "Показать"}</button>
                )}
                {issuesOpen && activeIssues.length > 0 && (
                    <div className="dr-issuepop rs-scroll" role="dialog" aria-label="Замечания вкладки">
                        <div className="dr-issuepop__head">
                            <b>Замечания · {activeIssues.length}</b>
                            <button className="dr-mini" onClick={() => setIssuesOpen(false)}>Закрыть</button>
                        </div>
                        {activeIssues.map((i, k) => (
                            <button key={k} className={cx("dr-issue", `dr-issue--${i.severity}`)}
                                onClick={() => {
                                    setIssuesOpen(false);
                                    if (i.index !== undefined) window.setTimeout(() => {
                                        listRef.current?.querySelector(`[data-idx="${i.index}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
                                    }, 50);
                                }}>
                                <span>{i.severity === "error" ? "✕" : i.severity === "warning" ? "⚠" : "i"}</span>
                                <span>{i.message}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {tab === "yaml" ? (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView fill code={yaml} title={`Правило ${ruleId}`} filename={`${safeFileName(ruleId)}.yaml`}
                        emptyHint="Правило ещё не записано в документ схемы."
                        onCopied={(ok) => toast[ok ? "success" : "error"](ok ? "YAML скопирован" : "Не удалось скопировать")} />
                </div>
            ) : tab === "condition" ? (
                <div className="ent-main__fill dr-cond">
                    <div className="dr-cond__bar">
                        <Segmented active={condMode}
                            onChange={(k) => {
                                const m = k as "always" | "never" | "rql";
                                setCondMode(m);
                                commit((d) => { setRuleCondition(d, ruleId, m === "always" ? true : m === "never" ? false : rule.condition); });
                            }}
                            tabs={[{ key: "always", label: "∞ Всегда" }, { key: "rql", label: "RQL-условие" }, { key: "never", label: "⊘ Никогда" }]} />
                        <span className="dr-cond__hint">
                            {condMode === "always" ? "Правило применяется к каждому объекту без проверки."
                                : condMode === "never" ? "condition: false — правило отключено."
                                    : "Правило срабатывает, когда выражение возвращает true."}
                        </span>
                        {condMode === "rql" && !expanded && (
                            <button className="dr-btn dr-btn--expand" onClick={() => setExpanded(true)}
                                title="Открыть редактор в отдельном окне">⤢ В окно</button>
                        )}
                    </div>
                    {condMode !== "rql" ? (
                        <div className="dr-cond__static">
                            <Icon name={condMode === "always" ? "check" : "eyeOff"} />
                            <div>
                                <b>{condMode === "always" ? "Условие не требуется" : "Правило отключено"}</b>
                                <p>В YAML записано <code>condition: {condMode === "always" ? "true" : "false"}</code>.</p>
                            </div>
                        </div>
                    ) : expanded ? (
                        <div className="dr-cond__away">
                            <span className="dr-cond__awayglyph">⤢</span>
                            <div className="dr-cond__awaytext">
                                <b>Редактор открыт в отдельном окне</b>
                                <pre>{rule.condition ? preview(rule.condition, 220) : "выражение пустое"}</pre>
                            </div>
                            <button className="dr-btn dr-btn--primary" onClick={() => setExpanded(false)}>⤡ Вернуть во вкладку</button>
                        </div>
                    ) : (
                        <RqlStudio value={rule.condition}
                            onChange={(v) => commit((d) => { setRuleCondition(d, ruleId, v); })}
                            ctx={rqlCtx} expect="condition"
                            title={`Условие · ${rule.name || ruleId}`}
                            onExpand={() => setExpanded(true)} />
                    )}
                </div>
            ) : tab === "effect" ? (
                <div className="ent-main__fill dr-effect">
                    <div className="dr-steps">
                        <div className={cx("dr-step", condOk ? "dr-step--ok" : "dr-step--warn")}>
                            <span className="dr-step__num">{condOk ? "✓" : "1"}</span>
                            <div className="dr-step__body">
                                <span className="dr-step__title">Условие</span>
                                <span className="dr-step__state" title={condState}>{condState}</span>
                            </div>
                            <button type="button" className="dr-step__action" onClick={() => setTab("condition")}>Изменить</button>
                        </div>
                        <span className="dr-steps__arrow">→</span>
                        <div className="dr-step dr-step--ok dr-step--effect">
                            <span className="dr-step__num">2</span>
                            <div className="dr-step__body">
                                <span className="dr-step__title">Эффект</span>
                                <TypePicker value={rule.effect} types={EFFECTS as never} title="Эффект правила"
                                    onChange={(v) => commit((d) => { setRuleEffect(d, ruleId, v as DataRuleEffect); })} />
                            </div>
                        </div>
                        <span className="dr-steps__arrow">→</span>
                        <div className={cx("dr-step", activeList.length && !needsNested ? "dr-step--ok" : "dr-step--warn")}>
                            <span className="dr-step__num">{activeList.length && !needsNested ? "✓" : "3"}</span>
                            <div className="dr-step__body">
                                <span className="dr-step__title">Цели · {tm.label}</span>
                                <span className="dr-step__state">{needsNested ? "nested не создан" : targetsState}</span>
                            </div>
                            {!needsNested && (
                                <button type="button" className="dr-step__action" onClick={addOne}>＋ Добавить</button>
                            )}
                        </div>
                    </div>
                    <p className="dr-effect__intro">{em.hint}</p>

                    <div className="dr-effect__head">
                        {rule.target === "entity" && (
                            <Segmented active={scope} onChange={(k) => { setScope(k as Scope); setIssuesOpen(false); }}
                                tabs={[
                                    { key: "attributes", label: "Атрибуты", count: rule.attributes.length },
                                    { key: "linkages", label: "Связи", count: rule.linkages.length },
                                ]} />
                        )}
                        {rule.target === "entityAttribute" && rule.nested && (
                            <Segmented active={rule.nested.type}
                                onChange={(k) => commit((d) => { setNestedType(d, ruleId, k as "table" | "array"); })}
                                tabs={[{ key: "table", label: "▦ Колонки" }, { key: "array", label: "≣ Элементы" }]} />
                        )}
                        <div className="dr-effect__spacer" />
                        {needsNested && (
                            <button className="dr-btn dr-btn--primary" onClick={() => commit((d) => { ensureNested(d, ruleId, "table"); })}>＋ Создать nested</button>
                        )}
                        {!needsNested && (
                            <>
                                <button className="dr-btn dr-btn--preset" onClick={() => setPresetOpen(true)}>✦ Пресеты</button>
                                {canBulk && <button className="dr-btn" onClick={addBulk}>⚡ Все совместимые</button>}
                                <button className="dr-btn dr-btn--primary" onClick={addOne}>＋ {addLabel}</button>
                            </>
                        )}
                    </div>

                    <div className="dr-effect__body rs-scroll" ref={listRef}>
                        {payNote && activeList.length > 0 && <p className="dr-paynote">{payNote}</p>}
                        {activeList.length === 0 ? (
                            <EmptyState icon={isLinkBucket ? "⇄" : "▦"}
                                title={needsNested ? "Создайте вложенный блок" : "Добавьте цели правила"}
                                hint={emptyHint}
                                action={
                                    <div className="dr-empty__actions">
                                        {needsNested ? (
                                            <>
                                                <button className="dr-btn dr-btn--primary" onClick={() => commit((d) => { ensureNested(d, ruleId, "table"); })}>▦ Колонки таблицы</button>
                                                <button className="dr-btn" onClick={() => commit((d) => { ensureNested(d, ruleId, "array"); })}>≣ Элементы массива</button>
                                            </>
                                        ) : (
                                            <>
                                                <button className="dr-btn dr-btn--primary" onClick={addOne}>＋ {addLabel}</button>
                                                {canBulk && <button className="dr-btn" onClick={addBulk}>⚡ Все совместимые</button>}
                                                <button className="dr-btn dr-btn--preset" onClick={() => setPresetOpen(true)}>✦ Пресеты</button>
                                            </>
                                        )}
                                    </div>
                                } />
                        ) : activeList.map((a: any) => (
                            <div key={`${activeBucket}:${a.index}`} data-idx={a.index}>{renderRow(a)}</div>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="ent-main__scroll ent-scroll" key={`${ruleId}:${tab}`}>
                    {tab === "main" && (
                        <div className="dr-card">
                            <div className="dr-card__head">Идентификация</div>
                            <div className="dr-grid">
                                <Field label="ID правила" help="Латиница, цифры, _, до 63 символов.">
                                    <InlineText mono value={ruleId}
                                        validate={(v) => !v ? "ID обязателен" : !/^[A-Za-z][A-Za-z0-9_]{0,62}$/.test(v) ? "Латиница, цифры, _, начинается с буквы" : takenIds.has(v) ? "Правило с таким ID уже есть" : null}
                                        onCommit={(v) => {
                                            if (v === ruleId) return;
                                            let refs = 0;
                                            commit((d) => { refs = renameRule(d, ruleId, v); });
                                            select(`dataRule:${v}`);
                                            toast.success(`ID изменён на «${v}»`, refs ? `Обновлено ссылок: ${refs}` : undefined);
                                        }} />
                                </Field>
                                <Field label="Название" help="Необязательно. Без него в списке показывается ID.">
                                    <InlineText value={rule.name} placeholder={ruleId}
                                        onCommit={(v) => commit((d) => { setRuleField(d, ruleId, "name", v || undefined); })} />
                                </Field>
                                <Field label="Описание" help="Пояснение для редактора схемы.">
                                    <InlineText value={rule.description} placeholder="Зачем нужно правило"
                                        onCommit={(v) => commit((d) => { setRuleField(d, ruleId, "description", v || undefined); })} />
                                </Field>
                            </div>

                            <div className="dr-card__head">Объект и эффект</div>
                            <div className="dr-grid">
                                <Field label="Объект правила" help={tm.hint}>
                                    <TypePicker value={rule.target} types={TARGETS as never} title="Объект правила"
                                        onChange={(v) => commit((d) => { setRuleTarget(d, ruleId, v as DataRuleTarget); })} />
                                </Field>
                                <Field label="Эффект" help={em.hint}>
                                    <TypePicker value={rule.effect} types={EFFECTS as never} title="Эффект правила"
                                        onChange={(v) => commit((d) => { setRuleEffect(d, ruleId, v as DataRuleEffect); })} />
                                </Field>
                                {rule.target !== "linkage" && (
                                    <Field label="Сущность" help="Правило применяется к объектам этой сущности и её наследников.">
                                        <RefPicker value={rule.entity} options={entities} glyph="◈" placeholder="Выберите сущность"
                                            title="Сущность правила" invalid={!rule.entity}
                                            onChange={(v) => commit((d) => { setRuleField(d, ruleId, "entity", v || undefined); })} />
                                    </Field>
                                )}
                                {rule.target === "entityAttribute" && (
                                    <Field label="Атрибут Table / Array" help="Вложенное правило действует на колонки таблицы или элементы массива.">
                                        <RefPicker value={rule.attribute}
                                            options={nestableAttrs.map((a) => ({ value: a.id, label: a.name, hint: `${a.id} · ${typeLabel(a.dataType)}`, group: "Таблицы и массивы", badge: typeLabel(a.dataType) }))}
                                            glyph="▦" placeholder="Выберите атрибут" title="Вложенный атрибут" invalid={!rule.attribute}
                                            onChange={(v) => commit((d) => { setRuleField(d, ruleId, "attribute", v || undefined); })} />
                                    </Field>
                                )}
                                {rule.target === "linkage" && (
                                    <Field label="Связь" help="Правило применяется к связи и её атрибутам.">
                                        <RefPicker value={rule.linkage} options={linkOptions} glyph="⇄" placeholder="Выберите связь"
                                            title="Связь правила" invalid={!rule.linkage}
                                            onChange={(v) => commit((d) => { setRuleField(d, ruleId, "linkage", v || undefined); })} />
                                    </Field>
                                )}
                            </div>

                            <div className="dr-card__head">Сообщения правила</div>
                            <div className="dr-grid">
                                {!em.forbidsMessage && (
                                    <Field label="Сообщение" help="Показывается при нарушении правила.">
                                        <InlineText value={rule.message} placeholder="Выбрано недопустимое значение"
                                            onCommit={(v) => commit((d) => { setRuleField(d, ruleId, "message", v || undefined); })} />
                                    </Field>
                                )}
                                {!em.forbidsHelp && (
                                    <Field label="Справка" help="Текст при наведении на иконку справки.">
                                        <InlineText value={rule.help} placeholder="Выберите стандарт сначала"
                                            onCommit={(v) => commit((d) => { setRuleField(d, ruleId, "help", v || undefined); })} />
                                    </Field>
                                )}
                            </div>

                            {rule.entity && (
                                <>
                                    <div className="dr-card__head">Покрытие атрибутов · {rule.entity}</div>
                                    <div className="dr-coverage rs-scroll">
                                        {coverage.map((c) => (
                                            <div key={c.attribute} className={cx("dr-cov", c.effects.length > 0 && "dr-cov--on")}>
                                                <span className="dr-cov__name">{c.attribute}</span>
                                                <span className="dr-cov__type">{typeLabel(c.dataType)}</span>
                                                <span className="dr-cov__effects">
                                                    {c.effects.length === 0 ? <em>нет правил</em> : c.effects.map((e, i) => (
                                                        <button key={i} className="dr-cov__pill"
                                                            style={{ ["--k" as never]: `var(${effectMeta(e.effect).hue})` }}
                                                            onClick={() => select(`dataRule:${e.ruleId}`)}>
                                                            {effectMeta(e.effect).glyph} {e.ruleId === ruleId ? "это правило" : e.ruleId}
                                                        </button>
                                                    ))}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {tab === "check" && (
                        <div className="dr-card">
                            <div className="dr-card__head">Готовность правила</div>
                            <div className="dr-checks">
                                {[
                                    { ok: !!rule.id && !takenIds.has(rule.id), label: "ID уникален", hint: rule.id },
                                    { ok: !!rule.rawTarget, label: "Задан объект", hint: tm.label },
                                    { ok: !!rule.rawEffect, label: "Задан эффект", hint: em.label },
                                    { ok: condMode !== "rql" || !!rule.condition.trim(), label: "Задано условие", hint: condMode === "rql" ? `${rule.condition.length} символов` : condMode },
                                    { ok: st.targets > 0, label: "Есть цели применения", hint: `${st.targets}` },
                                    { ok: rule.target === "linkage" ? !!rule.linkage : !!rule.entity, label: "Выбран объект схемы", hint: rule.linkage || rule.entity },
                                    { ok: validation.errors === 0, label: "Нет ошибок", hint: `${validation.errors}` },
                                ].map((c) => (
                                    <div key={c.label} className={cx("dr-check", c.ok ? "dr-check--ok" : "dr-check--bad")}>
                                        <span>{c.ok ? "✓" : "✕"}</span><b>{c.label}</b><em>{c.hint}</em>
                                    </div>
                                ))}
                            </div>
                            {validation.issues.length > 0 && (
                                <>
                                    <div className="dr-card__head">Все замечания правила</div>
                                    <div className="dr-allissues">
                                        {validation.issues.map((i, k) => (
                                            <button key={k} className={cx("dr-issue", `dr-issue--${i.severity}`)}
                                                onClick={() => {
                                                    setTab(i.tab);
                                                    const b = i.scope ? SCOPE_BUCKET[i.scope] : null;
                                                    if (b === "linkages") setScope("linkages");
                                                    if (b === "attributes") setScope("attributes");
                                                }}>
                                                <span>{i.severity === "error" ? "✕" : i.severity === "warning" ? "⚠" : "i"}</span>
                                                <span>{i.message}</span><em>{i.tab}</em>
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                            {usages.length > 0 && (
                                <>
                                    <div className="dr-card__head">Ссылки на правило</div>
                                    {usages.map((u, i) => <div key={i} className="dr-usage"><code>{u.path}</code></div>)}
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}

            {miniRql && (
                <div className="dr-mini-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setMiniRql(null); }}>
                    <div className="dr-mini">
                        <RqlStudio compact value={miniValue}
                            onChange={(v) => commit((d) => { setBucketField(d, ruleId, miniRql.bucket, miniRql.index, miniRql.field, v || undefined); })}
                            ctx={miniCtx}
                            expect={miniRql.field === "constraint" ? "condition" : rule.effect === "allowed" ? "set" : "value"}
                            title={`${miniRql.field === "constraint" ? "Условие допустимости" : rule.effect === "allowed" ? "Допустимые значения" : "Значение по умолчанию"} · ${miniLabel}`}
                            onClose={() => setMiniRql(null)} />
                    </div>
                </div>
            )}

            {expanded && condMode === "rql" && (
                <div className="dr-full-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setExpanded(false); }}>
                    <div className="dr-full">
                        <RqlStudio value={rule.condition}
                            onChange={(v) => commit((d) => { setRuleCondition(d, ruleId, v); })}
                            ctx={rqlCtx} expect="condition" expanded
                            title={`Условие · ${rule.name || ruleId}`}
                            onExpand={() => setExpanded(false)}
                            onClose={() => setExpanded(false)} />
                    </div>
                </div>
            )}

            <BulkUndoBar action={bulk} onDismiss={() => setBulk(null)} />

            {presetOpen && (
                <div className="dc-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setPresetOpen(false); }}>
                    <div className="dc-modal dr-presetModal" onMouseDown={(e) => e.stopPropagation()}>
                        <h3 className="dc-modal__title">Пресеты эффекта</h3>
                        <div className="dc-modal__body dr-preset">
                            <div className="dr-preset__list rs-scroll">
                                {[...new Set(EFFECT_PRESETS.map((p) => p.group))].map((g) => (
                                    <div key={g} className="dr-preset__group">
                                        <div className="dr-preset__grouphead">
                                            {g}<i>{EFFECT_PRESETS.filter((p) => p.group === g).length}</i>
                                        </div>
                                        {EFFECT_PRESETS.filter((p) => p.group === g).map((p) => (
                                            <button key={p.id} className={cx("dr-preset__item", presetId === p.id && "on")} onClick={() => setPresetId(p.id)}>
                                                <span className="dr-preset__glyph" style={{ ["--k" as never]: `var(${effectMeta(p.effect).hue})` }}>{effectMeta(p.effect).glyph}</span>
                                                <span className="dr-preset__text">
                                                    <b>{p.label}</b><em>{p.hint}</em>
                                                    {(p.params ?? []).length > 0 && <u>{(p.params ?? []).length} параметров</u>}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                ))}
                            </div>
                            <div className="dr-preset__preview">
                                <div className="dr-preset__meta">
                                    <span className="dr-effect__badge" style={{ ["--k" as never]: `var(${effectMeta(activePreset.effect).hue})` }}>
                                        {effectMeta(activePreset.effect).glyph} {effectMeta(activePreset.effect).label}
                                    </span>
                                    <span className="dr-preset__count">{presetPlan.attributes.length} атрибутов · {presetPlan.linkages.length} связей</span>
                                </div>

                                {(activePreset.params ?? []).length > 0 && (
                                    <div className="dr-preset__params">
                                        <div className="dr-preset__paramshead">Параметры пресета</div>
                                        <div className="dr-preset__paramsgrid">
                                            {(activePreset.params ?? []).map((p) => (
                                                <label key={p.key} className="dr-f">
                                                    <span className="dr-f__label">{p.label}</span>
                                                    {p.options ? (
                                                        <select className="dr-input" value={presetValues[p.key] ?? p.default}
                                                            onChange={(e) => setPresetValues((s) => ({ ...s, [p.key]: e.target.value }))}>
                                                            {p.options.map((o) => <option key={o} value={o}>{o}</option>)}
                                                        </select>
                                                    ) : (
                                                        <input className="dr-input" value={presetValues[p.key] ?? p.default}
                                                            placeholder={p.default} title={p.hint}
                                                            onChange={(e) => setPresetValues((s) => ({ ...s, [p.key]: e.target.value }))} />
                                                    )}
                                                    {p.hint && <em className="dr-preset__paramhint">{p.hint}</em>}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {presetPlan.warning && <p className="dr-preset__warn">{presetPlan.warning}</p>}
                                <pre className="dr-preset__yaml rs-scroll">{presetPreview}</pre>
                            </div>
                        </div>
                        <div className="dc-modal__actions">
                            <button className="ent-btn" onClick={() => setPresetOpen(false)}>Отмена</button>
                            <button className="ent-btn ent-btn--primary"
                                disabled={!presetPlan.attributes.length && !presetPlan.linkages.length}
                                onClick={() => {
                                    let n = 0;
                                    withUndo(`Пресет «${activePreset.label}» применён`, "preset", undefined, () => {
                                        commit((d) => { n = applyEffectPreset(d, ruleId, activePreset, presetPlan, presetValues); });
                                    });
                                    setPresetOpen(false);
                                    setScope(presetPlan.linkages.length && !presetPlan.attributes.length ? "linkages" : "attributes");
                                    setBulk((b) => b ? { ...b, detail: `Целей добавлено: ${n}` } : b);
                                }}>Применить пресет</button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={!!pendingDelete}
                title={`Убрать «${pendingDelete?.label ?? ""}» из правила?`}
                confirmLabel="Убрать"
                description={<div className="ent"><p style={{ marginTop: 8 }}>Элемент перестанет попадать под действие правила.</p></div>}
                onCancel={() => setPendingDelete(null)}
                onConfirm={() => {
                    if (!pendingDelete) return;
                    const target = pendingDelete;
                    setPendingDelete(null);
                    withUndo("Элемент убран из правила", "remove", undefined, () => {
                        commit((d) => { removeBucketItem(d, ruleId, target.bucket, target.index); });
                    });
                }} />
        </>
    );
};
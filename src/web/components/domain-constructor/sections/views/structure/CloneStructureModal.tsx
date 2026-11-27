import { useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../../store/editor-store";
import { cx, Segmented } from "../../entities/ui";
import { RefPicker } from "../view-ui";
import { arr, str, low, domainIdOf, entityAttrs, viewBase } from "./structure-model";
import {
    buildAttrMapping, buildRefMapping, buildPlan, applyClone, undoClone,
    type AttrMapRow, type RefMapRow, type CloneSnapshot, type MatchKind,
} from "./structure-clone";
import { lightOptions } from "./doc-index";

interface Props { open: boolean; onClose: () => void; sourceViewId: string; modelIndex?: any; }

const KIND_LABEL: Record<MatchKind, string> = {
    exact: "точное", name: "по имени", type: "по типу", manual: "вручную", skip: "пропуск",
};

export const CloneStructureModal: FC<Props> = ({ open, onClose, sourceViewId, modelIndex }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const revision = useEditorStore((s) => s.revision);

    const [targetEntity, setTargetEntity] = useState("");
    const [incWidgets, setIncWidgets] = useState(true);
    const [incGroups, setIncGroups] = useState(true);
    const [incCards, setIncCards] = useState(true);
    const [strategy, setStrategy] = useState<"rename" | "reuse" | "overwrite">("rename");
    const [attrOverride, setAttrOverride] = useState<Record<string, string | null>>({});
    const [refOverride, setRefOverride] = useState<Record<string, string | null>>({});
    const [tab, setTab] = useState<"map" | "yaml">("map");
    const [applied, setApplied] = useState<CloneSnapshot | null>(null);
    const [frozenYaml, setFrozenYaml] = useState("");

    const domain = doc ? domainIdOf(doc, schema) : "";
    const sourceView = useMemo(() => {
        if (!doc) return null;
        return arr(doc.get(["views"])).find((v: any) => str(v?.id) === sourceViewId) ?? null;
    }, [doc, sourceViewId]);
    const sourceEntity = str(sourceView?.entity);

    const entities = useMemo(() => {
        if (!doc) return [];
        return lightOptions(doc, "entities")
            .filter((e) => low(e.id) !== low(sourceEntity))
            .map((e) => ({ value: e.id, label: e.name || e.id, hint: e.id, group: "Сущности домена" }));
    }, [doc, sourceEntity, revision]);

    const sourceAttrs = useMemo(() => (doc && sourceEntity ? entityAttrs(doc, sourceEntity, modelIndex).attrs : []), [doc, sourceEntity, modelIndex]);
    const targetAttrs = useMemo(() => (doc && targetEntity ? entityAttrs(doc, targetEntity, modelIndex).attrs : []), [doc, targetEntity, modelIndex]);
    const srcWidgets = useMemo(() => {
        if (!doc) return [];
        const views = arr(doc.get(["views"]));
        const path = viewBase(doc, sourceViewId);
        return path ? arr(doc.get(path)) : [];
    }, [doc, sourceViewId]);

    const baseAttrRows = useMemo(() => buildAttrMapping(srcWidgets, sourceAttrs, targetAttrs), [srcWidgets, sourceAttrs, targetAttrs]);
    const attrRows: AttrMapRow[] = baseAttrRows.map((r) => {
        const ov = attrOverride[low(r.source)];
        return ov === undefined ? r : { ...r, target: ov, kind: ov ? "manual" : "skip" };
    });
    const baseRefRows = useMemo(() => (doc && targetEntity ? buildRefMapping(srcWidgets, doc, targetEntity) : []), [doc, srcWidgets, targetEntity]);
    const refRows: RefMapRow[] = baseRefRows.map((r) => {
        const key = `${r.refKind}:${low(r.source)}`;
        const ov = refOverride[key];
        return ov === undefined ? r : { ...r, target: ov, kind: ov ? "manual" : "skip" };
    });

    const plan = useMemo(() => {
        if (!doc || !targetEntity || applied) return null;
        return buildPlan(doc, sourceViewId, {
            widgets: incWidgets, groups: incGroups, cards: incCards,
            idStrategy: strategy, targetEntity,
        }, attrRows, refRows, domain);
    }, [doc, sourceViewId, targetEntity, incWidgets, incGroups, incCards, strategy, attrRows, refRows, domain, applied]);

    if (!open || !doc) return null;

    const targetViewExists = arr(doc.get(["views"])).some(
        (v: any) => str(v?.type) === "entity" && low(v?.entity) === low(targetEntity),
    );
    const total = (plan?.widgets.length ?? 0) + (plan?.groups.length ?? 0) + (plan?.cards.length ?? 0);
    const skippedAttrs = attrRows.filter((r) => !r.target).length;

    const doApply = () => {
        if (!plan) return;
        let snap: CloneSnapshot | null = null;
        commit((d) => { snap = applyClone(d, plan); });
        setFrozenYaml(plan.yaml);
        setApplied(snap);
    };
    const doUndo = () => {
        if (!applied) return;
        commit((d) => undoClone(d, applied));
        setApplied(null);
        setFrozenYaml("");
    };

    const attrOptions = targetAttrs.map((a) => ({
        value: a.id, label: a.name || a.id,
        hint: `${a.dataType}${a.system ? " · системный" : ""}`,
        group: a.system ? "Системные" : "Атрибуты цели",
    }));
    const actionOptions = lightOptions(doc, "actions").map((a) => ({
        value: a.id, label: a.name || a.id, hint: a.type, group: "Действия домена",
    }));
    const linkageOptions = lightOptions(doc, "linkages").map((l) => ({
        value: l.id, label: l.name || l.id, hint: l.id, group: "Связи домена",
    }));

    return (
        <div className="st-modal-overlay" onClick={onClose}>
            <div className="st-modal" onClick={(e) => e.stopPropagation()}>
                <div className="st-modal__head">
                    <span className="st-modal__title">⇉ Клонирование структуры формы</span>
                    <span className="st-badge">{sourceEntity || sourceViewId}</span>
                    <span className="st-modal__arrow">→</span>
                    <div className="st-modal__target">
                        <RefPicker value={targetEntity} glyph="◈" placeholder="Целевая сущность" options={entities} onChange={(v) => { setTargetEntity(v); setAttrOverride({}); setRefOverride({}); }} />
                    </div>
                    <button className="st-modal__close" onClick={onClose}>✕</button>
                </div>

                {targetEntity && !targetViewExists && !applied && (
                    <div className="fp-banner">У сущности «{targetEntity}» нет формы (type: entity) — она будет создана автоматически: <code>{plan?.targetViewId}</code>.</div>
                )}

                <fieldset className="st-modal__opts" disabled={!!applied}>
                    <label className="fp-toggle on"><input type="checkbox" checked={incWidgets} onChange={(e) => setIncWidgets(e.target.checked)} /> Виджеты</label>
                    <label className="fp-toggle on"><input type="checkbox" checked={incGroups} onChange={(e) => setIncGroups(e.target.checked)} /> Группы</label>
                    <label className="fp-toggle on"><input type="checkbox" checked={incCards} onChange={(e) => setIncCards(e.target.checked)} /> Карточки</label>
                    <span className="st-modal__optlabel">Конфликт id:</span>
                    <Segmented
                        active={strategy} onChange={(k) => setStrategy(k as never)}
                        tabs={[
                            { key: "rename", label: "Переименовать" },
                            { key: "reuse", label: "Использовать имеющиеся" },
                            { key: "overwrite", label: "Заменить" },
                        ]}
                    />
                    <span className="st-modal__hint">Зависимости (виджеты групп, группы карточек) включаются автоматически.</span>
                </fieldset>

                {targetEntity && (
                    <>
                        <div className="st-modal__stats">
                            <span className="fc-pill">{plan?.widgets.length ?? 0} виджетов</span>
                            <span className="fc-pill">{plan?.groups.length ?? 0} групп</span>
                            <span className="fc-pill">{plan?.cards.length ?? 0} карточек</span>
                            {skippedAttrs > 0 && <span className="fc-pill fc-pill--warn">{skippedAttrs} атрибутов без пары</span>}
                            <div className="st-modal__tabs">
                                <Segmented active={tab} onChange={(k) => setTab(k as never)} tabs={[{ key: "map", label: "Сопоставление" }, { key: "yaml", label: "YAML" }]} />
                            </div>
                        </div>

                        {tab === "map" && (
                            <div className="st-modal__scroll">
                                <table className="st-map">
                                    <thead><tr><th>Атрибут источника</th><th>Тип</th><th></th><th>Атрибут цели</th><th>Совпадение</th></tr></thead>
                                    <tbody>
                                        {attrRows.map((r) => (
                                            <tr key={r.source} className={cx(!r.target && "st-map__row--skip")}>
                                                <td><code>{r.source}</code>{r.sourceName && <span className="st-map__name">{r.sourceName}</span>}<span className="st-map__w">{r.widgetIds.length} видж.</span></td>
                                                <td><span className="fc-row__type">{r.sourceType}</span></td>
                                                <td className="st-map__arrow">→</td>
                                                <td>
                                                    <RefPicker
                                                        value={r.target ?? ""} glyph="✎" placeholder="— пропустить —"
                                                        options={[{ value: "", label: "— пропустить —", hint: "виджеты не переносятся", group: "" }, ...attrOptions]}
                                                        onChange={(v) => setAttrOverride((m) => ({ ...m, [low(r.source)]: v || null }))}
                                                        disabled={!!applied}
                                                    />
                                                </td>
                                                <td><span className={cx("st-kind", `st-kind--${r.kind}`)}>{KIND_LABEL[r.kind]}</span></td>
                                            </tr>
                                        ))}
                                        {!attrRows.length && <tr><td colSpan={5} className="st-map__empty">Атрибутных виджетов нет</td></tr>}
                                    </tbody>
                                </table>

                                {refRows.length > 0 && (
                                    <details className="st-modal__refs" open={refRows.some((r) => !r.target)}>
                                        <summary>Действия и связи ({refRows.length})</summary>
                                        <table className="st-map">
                                            <tbody>
                                                {refRows.map((r) => (
                                                    <tr key={`${r.refKind}:${r.source}`} className={cx(!r.target && "st-map__row--skip")}>
                                                        <td><code>{r.source}</code><span className="st-map__w">{r.refKind === "action" ? "действие" : "связь"}</span></td>
                                                        <td className="st-map__arrow">→</td>
                                                        <td>
                                                            <RefPicker
                                                                value={r.target ?? ""} glyph={r.refKind === "action" ? "▸" : "⇄"} placeholder="— пропустить —"
                                                                options={[{ value: "", label: "— пропустить —", hint: "виджеты не переносятся", group: "" }, ...(r.refKind === "action" ? actionOptions : linkageOptions)]}
                                                                onChange={(v) => setRefOverride((m) => ({ ...m, [`${r.refKind}:${low(r.source)}`]: v || null }))}
                                                                disabled={!!applied}
                                                            />
                                                        </td>
                                                        <td><span className={cx("st-kind", `st-kind--${r.kind}`)}>{KIND_LABEL[r.kind]}</span></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </details>
                                )}

                                {!!plan?.skipped.length && (
                                    <div className="st-modal__skipped">
                                        {plan.skipped.map((s, i) => <div key={i}>⚠ <code>{s.id}</code>: {s.reason}</div>)}
                                    </div>
                                )}
                            </div>
                        )}

                        {tab === "yaml" && <pre className="st-modal__yaml">{applied ? frozenYaml : plan?.yaml || "# Нечего переносить"}</pre>}
                    </>
                )}

                <div className="st-modal__foot">
                    {applied ? (
                        <>
                            <span className="fc-pill fc-pill--ok">✓ Структура перенесена в «{applied.targetViewId}»</span>
                            <button className="st-btn" onClick={doUndo}>↩ Отменить перенос</button>
                            <div style={{ flex: 1 }} />
                            <button className="st-btn st-btn--primary" onClick={onClose}>Готово</button>
                        </>
                    ) : (
                        <>
                            <span className="st-modal__hint">{targetEntity ? `Будет добавлено узлов: ${total}` : "Выберите целевую сущность"}</span>
                            <div style={{ flex: 1 }} />
                            <button className="st-btn" onClick={onClose}>Отмена</button>
                            <button className="st-btn st-btn--primary" disabled={!plan || !total} onClick={doApply}>⇉ Перенести структуру</button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};
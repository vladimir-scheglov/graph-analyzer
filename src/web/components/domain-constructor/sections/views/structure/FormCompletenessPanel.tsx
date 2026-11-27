import { useMemo, useRef, useState, useEffect, type FC } from "react";
import { useEditorStore } from "../../../store/editor-store";
import { cx, EmptyState } from "../../entities/ui";
import { domainIdOf } from "./structure-model";
import { checkForms } from "./form-completeness";
import { fixMissingAttribute } from "./structure-handlers";

interface Props { viewId: string; onSelect?: (key: string) => void; modelIndex?: any; tick?: number; }

export const FormCompletenessPanel: FC<Props> = ({ viewId, onSelect, modelIndex }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const [status, setStatus] = useState<string | null>(null);
    const timer = useRef<number | null>(null);
    const say = (m: string) => {
        setStatus(m);
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setStatus(null), 2600);
    };
    useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

    const rep = useMemo(
        () => (doc && schema ? checkForms(doc, schema, viewId, modelIndex) : null),
        [doc, schema, viewId, modelIndex],
    );
    if (!doc || !rep) return <EmptyState icon="✓" title="Нет данных" hint="Откройте форму сущности." />;
    const domain = domainIdOf(doc, schema);

    return (
        <div className="fc-wrap">
            <div className="fc-summary">
                <span className={cx("fc-pill", rep.errors ? "fc-pill--err" : "fc-pill--ok")}>
                    {rep.errors ? `✕ ${rep.errors} ошибок` : "✓ Ошибок нет"}
                </span>
                <span className={cx("fc-pill", rep.warnings > 0 && "fc-pill--warn")}>{rep.warnings} предупреждений</span>
                <span className="fc-summary__hint">Проверка выполняется до публикации: обязательные атрибуты сверяются с виджетами формы создания.</span>
            </div>

            {rep.cards.map((c) => {
                const errors = c.missing.filter((m) => m.severity === "error");
                const warns = c.missing.filter((m) => m.severity === "warning");
                const pct = c.requiredTotal ? Math.round((c.covered.length / c.requiredTotal) * 100) : 100;
                return (
                    <div key={c.cardId} className={cx("fc-card", !c.ok && "fc-card--bad")}>
                        <div className="fc-card__head">
                            <button className="fc-card__title" onClick={() => onSelect?.(`view:${viewId}/card:${c.cardId}`)}>▣ {c.cardLabel}</button>
                            {c.createActions.length
                                ? c.createActions.map((a) => <span key={a} className="fc-badge fc-badge--create">создание · {a}</span>)
                                : <span className="fc-badge">не используется для создания</span>}
                            <span className={cx("fc-badge", c.ok ? "fc-badge--ok" : "fc-badge--err")}>{c.ok ? "готова" : "не полна"}</span>
                        </div>
                        <div className="fc-progress" title={`${c.covered.length} из ${c.requiredTotal} обязательных`}>
                            <div className="fc-progress__bar" style={{ width: `${pct}%` }} data-ok={c.ok || undefined} />
                            <span className="fc-progress__text">{c.covered.length}/{c.requiredTotal} обязательных · {pct}%</span>
                        </div>
                        {c.problems.map((p, i) => <div key={i} className="fc-row fc-row--err">✕ {p}</div>)}
                        {errors.map((m) => (
                            <div key={m.attribute} className="fc-row fc-row--err">
                                <span className="fc-row__attr">{m.name || m.attribute}</span>
                                <span className="fc-row__type">{m.dataType}</span>
                                <span className="fc-row__why">обязательный атрибут отсутствует в форме</span>
                                <button
                                    className="fc-fix"
                                    onClick={() => {
                                        commit((d) => { fixMissingAttribute(d, viewId, c.cardId, m.attribute, domain, modelIndex); });
                                        say(`«${m.attribute}» добавлен в форму «${c.cardId}»`);
                                    }}
                                >＋ Добавить</button>
                            </div>
                        ))}
                        {warns.map((m) => (
                            <div key={m.attribute} className="fc-row fc-row--warn" title={m.condition ? `condition: ${m.condition}` : undefined}>
                                <span className="fc-row__attr">{m.name || m.attribute}</span>
                                <span className="fc-row__type">{m.dataType}</span>
                                <span className="fc-row__why">{m.reason === "conditional" ? "условно обязательный (dataRules)" : "рекомендуется добавить"}</span>
                                <button
                                    className="fc-fix fc-fix--ghost"
                                    onClick={() => {
                                        commit((d) => { fixMissingAttribute(d, viewId, c.cardId, m.attribute, domain, modelIndex); });
                                        say(`«${m.attribute}» добавлен в форму «${c.cardId}»`);
                                    }}
                                >＋</button>
                            </div>
                        ))}
                        {errors.length > 1 && (
                            <button
                                className="fc-fixall"
                                onClick={() => {
                                    commit((d) => { for (const m of errors) fixMissingAttribute(d, viewId, c.cardId, m.attribute, domain, modelIndex); });
                                    say(`Добавлено полей: ${errors.length}`);
                                }}
                            >⚡ Добавить все недостающие ({errors.length})</button>
                        )}
                        {c.ok && !c.missing.length && <div className="fc-row fc-row--ok">✓ Форма покрывает все обязательные атрибуты</div>}
                    </div>
                );
            })}

            {rep.viewProblems.length > 0 && (
                <div className="fc-card">
                    <div className="fc-card__head"><span className="fc-card__title">Структура представления</span></div>
                    {rep.viewProblems.map((p, i) => (
                        <div key={i} className={cx("fc-row", p.severity === "error" ? "fc-row--err" : "fc-row--warn")}>
                            <span className="fc-row__why">{p.message}</span>
                            {p.selectKey && <button className="fc-fix fc-fix--ghost" onClick={() => onSelect?.(p.selectKey!)}>Открыть</button>}
                        </div>
                    ))}
                </div>
            )}

            {!rep.cards.length && !rep.viewProblems.length && (
                <EmptyState icon="✓" title="Всё чисто" hint="Модальных окон нет, структурных проблем не найдено." />
            )}
            {status && <div className="st-status">{status}</div>}
        </div>
    );
};
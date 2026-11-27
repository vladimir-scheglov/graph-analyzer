import { useMemo, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { cx } from "../entities/ui";
import { RefPicker } from "../../ui/picker";
import { shortRef } from "../transitiveLinkages/transitive-model";
import {
    arr, str, columnAttributeChoices, findJoinChoice, joinCatalog,
} from "./view-joins-model";
import { setColumnJoin } from "./view-joins-handlers";

interface Props {
    viewId: string;
    raw: Record<string, unknown>;
    column: Record<string, unknown>;
    columnIndex: number;
    onSet: (path: (string | number)[], value: unknown) => void;
}

/**
 * Пара «Звено → Атрибут» для строки столбца.
 * Атрибуты берутся из ЦЕЛЕВОЙ сущности звена, а не из сущности представления —
 * именно этого не хватало для join-колонок в списках и деревьях.
 */
export const ColumnJoinFields: FC<Props> = ({ viewId, raw, column, columnIndex, onSet }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);

    const catalog = useMemo(() => joinCatalog(schema, modelIndex, raw), [schema, modelIndex, raw]);
    const joinId = str(column.join);
    const choice = joinId ? findJoinChoice(catalog, joinId) : null;
    const attrs = useMemo(
        () => columnAttributeChoices(schema, modelIndex, raw, column, catalog),
        [schema, modelIndex, raw, column, catalog],
    );

    const joinOptions = useMemo(() => catalog.map((c) => ({
        value: c.value,
        label: c.value,
        hint: `${c.chain.map((h) => h.name || "?").join(" → ")}${c.problem ? ` · ${c.problem}` : ""}`,
        group: c.group,
        badge: c.origin === "source" ? (c.usedBy ? `${c.usedBy} кол.` : "join") : c.badge,
        glyph: c.glyph,
        hue: c.problem ? "--ent-amber" : c.hue,
    })), [catalog]);

    const attrOptions = useMemo(() => attrs.choices.map((a) => ({
        value: a.value, label: a.label, hint: a.hint, group: a.group, badge: a.badge, glyph: "▦",
    })), [attrs]);

    const orphanAttr = !!str(column.attribute) && !!attrs.targetFqid
        && !attrs.choices.some((a) => a.value === str(column.attribute));

    return (
        <div className="cj">
            <div className="cj__field">
                <label className="cj__label">Звено (join)</label>
                <RefPicker
                    value={joinId} options={joinOptions} glyph="↳"
                    placeholder="Без звена — атрибут своей сущности"
                    title="Звено связи для столбца"
                    invalid={!!joinId && !choice}
                    onChange={(v) => commit((d) => { setColumnJoin(d, viewId, columnIndex, v); })}
                />
            </div>

            <div className="cj__field">
                <label className="cj__label">
                    Атрибут
                    {attrs.targetFqid && (
                        <span className={cx("cj__target", attrs.viaJoin && "cj__target--join")}>
                            {attrs.viaJoin ? "↳" : "◈"} {attrs.targetName || shortRef(attrs.targetFqid)}
                        </span>
                    )}
                </label>
                <RefPicker
                    value={str(column.attribute)} options={attrOptions} glyph="▦"
                    placeholder={attrs.targetFqid ? "Атрибут целевой сущности" : "Сначала выберите звено или связь"}
                    title={attrs.targetFqid ? `Атрибуты · ${attrs.targetName}` : "Атрибут столбца"}
                    invalid={orphanAttr}
                    disabled={!attrs.targetFqid}
                    onChange={(v) => onSet(["attribute"], v || undefined)}
                />
            </div>

            {choice && (
                <div className={cx("cj__chain", choice.resolved ? "cj__chain--ok" : "cj__chain--bad")}>
                    {choice.chain.map((h, i) => (
                        <span key={i} className="cj__hop">
                            {i > 0 && <i className="cj__arrow">→</i>}
                            <span className="cj__name">{h.name || "?"}</span>
                            {h.via && i > 0 && <span className="cj__via">{h.via}</span>}
                        </span>
                    ))}
                    {choice.treeId && <span className="cj__tree">дерево {choice.treeId}</span>}
                    {choice.problem && <span className="cj__problem">{choice.problem}</span>}
                </div>
            )}
            {!!joinId && !choice && (
                <div className="cj__problem cj__problem--solo">
                    Звено «{joinId}» не найдено ни в source.joins, ни в transitiveLinkages домена
                </div>
            )}
        </div>
    );
};

/** Индекс столбца по id — для вставки в существующую разметку без изменения её структуры. */
export function columnIndexById(raw: Record<string, unknown>, id: string): number {
    return arr((raw.table as any)?.columns).findIndex((c: any) => str(c?.id) === id);
}
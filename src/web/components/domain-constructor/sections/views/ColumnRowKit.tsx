import { useMemo, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { IconButton, IconGrip } from "../../ui/icon-button";
import { Icon } from "../../ui/icons";
import { shortRef } from "../transitiveLinkages/transitive-model";
import { arr, str, findJoinChoice, joinCatalog, type JoinChoice } from "./view-joins-model";

/* ═══════════ Индекс звеньев представления ═══════════ */

export function useJoinIndex(raw: Record<string, unknown>): JoinChoice[] {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    return useMemo(() => joinCatalog(schema, modelIndex, raw), [schema, modelIndex, raw]);
}

export interface JoinRowState {
    kind: "none" | "source" | "transitive";
    choice: JoinChoice | null;
    /** join задан, но не резолвится — строка помечается как проблемная. */
    broken: boolean;
    aggregate: boolean;
}

export function joinRowState(column: Record<string, unknown> | null, catalog: JoinChoice[]): JoinRowState {
    const id = str(column?.join);
    const aggregate = !!column?.aggregate;
    if (!id) return { kind: "none", choice: null, broken: false, aggregate };
    const choice = findJoinChoice(catalog, id);
    if (!choice) return { kind: "source", choice: null, broken: true, aggregate };
    return {
        kind: choice.origin,
        choice,
        broken: !choice.resolved || !!choice.problem,
        aggregate,
    };
}

/** Атрибуты строки: по ним CSS рисует акцент, фон и левую полосу. */
export function joinRowAttrs(state: JoinRowState, extra?: {
    hidden?: boolean; expanded?: boolean; open?: boolean; legacy?: boolean;
}): Record<string, unknown> {
    return {
        "data-join": state.kind === "none" ? undefined : state.kind,
        "data-join-bad": state.broken || undefined,
        "data-aggregate": state.aggregate || undefined,
        "data-hidden": extra?.hidden || undefined,
        "data-expanded": extra?.expanded || undefined,
        "data-open": extra?.open || undefined,
        "data-legacy": extra?.legacy || undefined,
    };
}

/* ═══════════ Бейдж звена в строке ═══════════ */

export const JoinBadge: FC<{ state: JoinRowState; joinId: string; onOpen?: () => void }> = ({
    state, joinId, onOpen,
}) => {
    if (state.kind === "none") return null;
    const c = state.choice;
    const tone = state.broken ? "bad" : state.kind;
    const target = c?.targetName || (c?.targetFqid ? shortRef(c.targetFqid) : "");
    const tip = state.broken
        ? (c?.problem ?? `Звено «${joinId}» не найдено ни в source.joins, ни в transitiveLinkages`)
        : `${c?.chain.map((h) => h.name || "?").join(" → ")}${c?.treeId ? ` · дерево ${c.treeId}` : ""}`;

    return (
        <button
            type="button"
            className="vcl-joinbadge"
            data-tone={tone}
            data-clickable={onOpen ? true : undefined}
            title={tip}
            onClick={onOpen}
            disabled={!onOpen}
        >
            <span className="vcl-joinbadge__ico">
                <Icon name={state.aggregate ? "sigma" : state.kind === "transitive" ? "join" : "link"} />
            </span>
            <span className="vcl-joinbadge__id">{joinId}</span>
            {state.kind === "transitive" && c && (
                <span className="vcl-joinbadge__depth">↳{c.depth}</span>
            )}
            {target && (
                <>
                    <span className="vcl-joinbadge__arrow">→</span>
                    <span className="vcl-joinbadge__target">{target}</span>
                </>
            )}
            {state.broken && <span className="vcl-joinbadge__warn"><Icon name="alert" /></span>}
            {c?.origin === "transitive" && !state.broken && (
                <span className="vcl-joinbadge__ext" title={`Дерево транзитивных связей: ${c.treeId}`}>
                    <Icon name="external" />
                </span>
            )}
        </button>
    );
};

/* ═══════════ Правый кластер действий строки ═══════════ */

export interface ColumnRowActionsProps {
    isTree: boolean;
    expanded: boolean;
    visible: boolean;
    open: boolean;
    issues: number;
    hasJoin: boolean;
    aggregate: boolean;
    dragHandleProps?: Record<string, unknown>;
    onToggleExpand: () => void;
    onToggleVisible: () => void;
    onToggleSettings: () => void;
    onDuplicate: () => void;
    onDelete: () => void;
    onShowIssues?: () => void;
}

export const ColumnRowActions: FC<ColumnRowActionsProps> = ({
    isTree, expanded, visible, open, issues, hasJoin, aggregate,
    dragHandleProps, onToggleExpand, onToggleVisible, onToggleSettings,
    onDuplicate, onDelete, onShowIssues,
}) => (
    <div className="vcl-actions" role="group" aria-label="Действия со столбцом">
        <IconGrip handleProps={dragHandleProps} />

        {issues > 0 && (
            <IconButton
                icon="alert" intent="danger" badge={issues}
                label={`${issues} проблем в столбце — открыть`}
                onClick={onShowIssues ?? onToggleSettings}
            />
        )}

        <span className="vcl-actions__sep" aria-hidden="true" />

        {isTree && (
            <IconButton
                icon={expanded ? "collapse" : "expand"}
                intent="cyan"
                active={expanded}
                label={expanded ? "Раскрывающий столбец — снять" : "Сделать раскрывающим столбцом"}
                onClick={onToggleExpand}
            />
        )}

        {hasJoin && (
            <IconButton
                icon={aggregate ? "sigma" : "join"}
                intent={aggregate ? "amber" : "violet"}
                active
                label={aggregate ? "Столбец-агрегат по звену" : "Столбец берётся через звено связи"}
                onClick={onToggleSettings}
            />
        )}

        <IconButton
            icon={visible ? "eye" : "eyeOff"}
            intent={visible ? "default" : "amber"}
            active={!visible}
            label={visible ? "Видим по умолчанию — скрыть" : "Скрыт по умолчанию — показать"}
            onClick={onToggleVisible}
        />

        <IconButton
            icon="settings"
            intent="accent"
            active={open}
            label={open ? "Свернуть настройки столбца" : "Ширина, контрол и параметры столбца"}
            onClick={onToggleSettings}
        />

        <IconButton
            icon="copy"
            intent="success"
            label="Дублировать столбец"
            onClick={onDuplicate}
        />

        <span className="vcl-actions__sep vcl-actions__sep--danger" aria-hidden="true" />

        <IconButton
            icon="trash"
            intent="danger"
            label="Удалить столбец"
            onClick={onDelete}
        />
    </div>
);

/** Индекс столбца по id — удобно при вставке в существующую разметку. */
export function columnIndexById(raw: Record<string, unknown>, id: string): number {
    return arr((raw.table as any)?.columns).findIndex((c: any) => str(c?.id) === id);
}
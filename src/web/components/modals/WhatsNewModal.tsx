import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { CacheDiff, CacheDiffEntry } from "../../../shared/types";
import type { SemanticDiff } from "../../../shared/model-types";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelDiff } from "../../hooks/useModelDiff";
import { MIcon } from "../common/MIcon";
import { formatDate } from "../../lib/format";

const ACK_KEY = (server: string | null) =>
    `dg-whatsnew-ack:${server || "__local__"}`;
const MODEL_ACK_KEY = (server: string | null) =>
    `dg-whatsnew-ack-model:${server || "__local__"}`;

function readAck(server: string | null): string | null {
    try {
        return localStorage.getItem(ACK_KEY(server));
    } catch {
        return null;
    }
}

function writeAck(server: string | null, ts: string) {
    try {
        localStorage.setItem(ACK_KEY(server), ts);
    } catch {
        /* ignore */
    }
}

export function semanticDiffTotal(d: SemanticDiff | null): number {
    if (!d) return 0;
    const s = d.stats;
    return (
        s.entitiesAdded + s.entitiesRemoved + s.entitiesChanged +
        s.attributesAdded + s.attributesRemoved + s.attributesChanged +
        s.inheritanceChanged + s.mixinsAdded + s.mixinsRemoved +
        s.dataTypesAdded + s.dataTypesRemoved +
        s.domainsAdded + s.domainsRemoved + s.domainsChanged +
        (s.genericAdded ?? 0) + (s.genericRemoved ?? 0) + (s.genericChanged ?? 0)
    );
}

export function semanticDiffFingerprint(d: SemanticDiff | null): string {
    return d ? JSON.stringify(d.stats) : "";
}

function readModelAck(server: string | null): string | null {
    try {
        return localStorage.getItem(MODEL_ACK_KEY(server));
    } catch {
        return null;
    }
}

function writeModelAck(server: string | null, fp: string) {
    try {
        localStorage.setItem(MODEL_ACK_KEY(server), fp);
    } catch {
        /* ignore */
    }
}

export interface WhatsNewModalProps {
    diff: CacheDiff | null;
    server: string | null;
}

export function WhatsNewModal({ diff, server }: WhatsNewModalProps) {
    const open = useGraphStore((s) => s.whatsNewOpen);
    const setOpen = useGraphStore((s) => s.setWhatsNewOpen);
    const { diff: modelDiff } = useModelDiff();

    const ackedAt = readAck(server);
    const isAcked = !!(
        ackedAt &&
        diff?.currentFetchedAt &&
        ackedAt === diff.currentFetchedAt
    );

    const modelTotal = semanticDiffTotal(modelDiff);
    const modelFp = semanticDiffFingerprint(modelDiff);
    const isModelAcked = modelTotal > 0 && readModelAck(server) === modelFp;

    const [ackChecked, setAckChecked] = useState(isAcked);

    useEffect(() => {
        if (open) setAckChecked(isAcked && (modelTotal === 0 || isModelAcked));
    }, [open, isAcked, isModelAcked, modelTotal]);

    if (!open) return null;

    const total = diff
        ? diff.added.length + diff.removed.length + diff.changed.length
        : 0;
    // Показываем и семантические изменения модели (удаление сущности внутри
    // домена не меняет метаданные кеша и не попадает в cacheDiff).
    if (total === 0 && modelTotal === 0) return null;

    const close = () => setOpen(false);

    const persistAck = () => {
        if (diff?.currentFetchedAt) {
            writeAck(server, diff.currentFetchedAt);
        }
        if (modelTotal > 0) writeModelAck(server, modelFp);
    };

    const acknowledge = () => {
        if (!ackChecked) return;
        persistAck();
        setOpen(false);
    };

    return createPortal(
        <div
            className="dialog-overlay"
            onMouseDown={isAcked ? close : undefined}
        >
            <div
                className="dialog dialog--wide"
                style={{ maxWidth: 640 }}
                role="dialog"
                aria-modal="true"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="dialog__header">
                    <div className="dialog__icon dialog__icon--info">
                        <MIcon name="celebration" />
                    </div>
                    <div id="dg-whatsnew-title" className="dialog__title">
                        Что нового
                    </div>
                </div>

                <div
                    className="dialog__body"
                    style={{ maxHeight: "60vh", overflowY: "auto" }}
                >
                    <div
                        style={{
                            color: "var(--text-400)",
                            fontSize: 12,
                            marginBottom: 14,
                        }}
                    >
                        {diff ? (
                            <>
                                {formatDate(diff.previousFetchedAt)} →{" "}
                                {formatDate(diff.currentFetchedAt)}
                                {" · "}
                                <strong>{total}</strong>{" "}
                                {total === 1 ? "изменение" : "изменений"}
                            </>
                        ) : (
                            <>Изменения в модели доменов</>
                        )}
                    </div>

                    {modelDiff && modelTotal > 0 && (
                        <Section
                            title="Изменения в модели"
                            count={modelTotal}
                            color="#38bdf8"
                            icon="difference"
                        >
                            <div
                                style={{
                                    padding: "6px 10px",
                                    borderRadius: 4,
                                    background: "var(--bg-800, #0d1424)",
                                    border: "1px solid var(--border, #334155)",
                                    fontSize: 12,
                                    color: "var(--text-400)",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 4,
                                }}
                            >
                                {modelDiff.stats.entitiesRemoved > 0 && (
                                    <div>
                                        Удалено сущностей:{" "}
                                        <strong style={{ color: "#ef4444" }}>
                                            {modelDiff.stats.entitiesRemoved}
                                        </strong>
                                        {modelDiff.entities.removed.length > 0 && (
                                            <span style={{ color: "var(--text-500)" }}>
                                                {" — "}
                                                {modelDiff.entities.removed
                                                    .slice(0, 5)
                                                    .map((e: any) => e.entityId ?? e.fqid)
                                                    .join(", ")}
                                                {modelDiff.entities.removed.length > 5 && "…"}
                                            </span>
                                        )}
                                    </div>
                                )}
                                {modelDiff.stats.entitiesAdded > 0 && (
                                    <div>
                                        Добавлено сущностей:{" "}
                                        <strong style={{ color: "#22c55e" }}>
                                            {modelDiff.stats.entitiesAdded}
                                        </strong>
                                    </div>
                                )}
                                {modelDiff.stats.entitiesChanged > 0 && (
                                    <div>
                                        Изменено сущностей:{" "}
                                        <strong style={{ color: "#f59e0b" }}>
                                            {modelDiff.stats.entitiesChanged}
                                        </strong>
                                        {" (атрибуты: +"}
                                        {modelDiff.stats.attributesAdded}
                                        {" / −"}
                                        {modelDiff.stats.attributesRemoved}
                                        {" / ~"}
                                        {modelDiff.stats.attributesChanged}
                                        {")"}
                                    </div>
                                )}
                                {modelDiff.stats.mixinsAdded + modelDiff.stats.mixinsRemoved > 0 && (
                                    <div>
                                        Примеси: +{modelDiff.stats.mixinsAdded} / −{modelDiff.stats.mixinsRemoved}
                                    </div>
                                )}
                                {modelDiff.stats.dataTypesAdded + modelDiff.stats.dataTypesRemoved > 0 && (
                                    <div>
                                        Типы данных: +{modelDiff.stats.dataTypesAdded} / −{modelDiff.stats.dataTypesRemoved}
                                    </div>
                                )}
                                {(modelDiff.stats.genericAdded ?? 0) + (modelDiff.stats.genericRemoved ?? 0) + (modelDiff.stats.genericChanged ?? 0) > 0 && (
                                    <div>
                                        Прочие секции: +{modelDiff.stats.genericAdded ?? 0} / −{modelDiff.stats.genericRemoved ?? 0} / ~{modelDiff.stats.genericChanged ?? 0}
                                    </div>
                                )}
                                <button
                                    className="btn"
                                    style={{ marginTop: 6, alignSelf: "flex-start" }}
                                    onClick={() => {
                                        // «Ознакомлен» + «Подробнее» — тоже сохраняем ack,
                                        // иначе модалка вернётся после перезагрузки.
                                        if (ackChecked) persistAck();
                                        setOpen(false);
                                        useGraphStore.getState().setModelDiffOpen(true);
                                    }}
                                >
                                    <MIcon name="difference" size="sm" />
                                    <span>Подробнее: что изменилось в модели</span>
                                </button>
                            </div>
                        </Section>
                    )}

                    {diff && diff.added.length > 0 && (
                        <Section
                            title="Добавлено"
                            count={diff.added.length}
                            color="#22c55e"
                            icon="add_circle"
                        >
                            {diff.added.map((e) => (
                                <Entry key={e.sourceId} entry={e} kind="added" />
                            ))}
                        </Section>
                    )}

                    {diff && diff.removed.length > 0 && (
                        <Section
                            title="Удалено"
                            count={diff.removed.length}
                            color="#ef4444"
                            icon="remove_circle"
                        >
                            {diff.removed.map((e) => (
                                <Entry key={e.sourceId} entry={e} kind="removed" />
                            ))}
                        </Section>
                    )}

                    {diff && diff.changed.length > 0 && (
                        <Section
                            title="Изменено"
                            count={diff.changed.length}
                            color="#f59e0b"
                            icon="change_circle"
                        >
                            {diff.changed.map((e) => (
                                <Entry key={e.sourceId} entry={e} kind="changed" />
                            ))}
                        </Section>
                    )}
                </div>

                <div className="dialog__footer">
                    {isAcked ? (
                        <button className="btn btn--primary" onClick={close}>
                            Закрыть
                        </button>
                    ) : (
                        <>
                            <label
                                style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 8,
                                    marginRight: "auto",
                                    cursor: "pointer",
                                    userSelect: "none",
                                    fontSize: 13,
                                }}
                            >
                                <input
                                    type="checkbox"
                                    checked={ackChecked}
                                    onChange={(e) => setAckChecked(e.target.checked)}
                                />
                                <span>Ознакомлен(а) с изменениями</span>
                            </label>
                            <button
                                className="btn btn--primary"
                                onClick={acknowledge}
                                disabled={!ackChecked}
                                style={
                                    !ackChecked
                                        ? { opacity: 0.5, cursor: "not-allowed" }
                                        : undefined
                                }
                            >
                                OK
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
}

// ───────── подкомпоненты ─────────

function Section({
    title,
    count,
    color,
    icon,
    children,
}: {
    title: string;
    count: number;
    color: string;
    icon: string;
    children: React.ReactNode;
}) {
    return (
        <div style={{ marginBottom: 18 }}>
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    color,
                    textTransform: "uppercase",
                    letterSpacing: "0.4px",
                }}
            >
                <MIcon name={icon} size="sm" style={{ color }} />
                <span>{title}</span>
                <span
                    style={{
                        padding: "1px 6px",
                        borderRadius: 8,
                        background: color + "22",
                        color,
                        fontWeight: 500,
                        fontSize: 11,
                    }}
                >
                    {count}
                </span>
            </div>
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                }}
            >
                {children}
            </div>
        </div>
    );
}

function Entry({
    entry,
    kind,
}: {
    entry: CacheDiffEntry;
    kind: "added" | "removed" | "changed";
}) {
    const name = entry.name || entry.sourceId || "—";
    const version = entry.version ? `v${entry.version}` : null;

    return (
        <div
            style={{
                padding: "6px 10px",
                borderRadius: 4,
                background: "var(--bg-800, #0d1424)",
                border: "1px solid var(--border, #334155)",
                fontSize: 13,
            }}
        >
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <strong>{name}</strong>
                {version && (
                    <span style={{ color: "var(--text-500)", fontSize: 11 }}>
                        {version}
                    </span>
                )}
            </div>
            {kind === "changed" && entry.changes && entry.changes.length > 0 && (
                <div
                    style={{
                        marginTop: 4,
                        fontSize: 11,
                        color: "var(--text-400)",
                        fontFamily: "JetBrains Mono, monospace",
                    }}
                >
                    {entry.changes.map((c, i) => (
                        <div key={i}>
                            {c.field}:{" "}
                            <span style={{ color: "#ef4444" }}>
                                {String(c.from ?? "∅")}
                            </span>{" "}
                            →{" "}
                            <span style={{ color: "#22c55e" }}>
                                {String(c.to ?? "∅")}
                            </span>
                        </div>
                    ))}
                </div>
            )}
            {entry.tags && entry.tags.length > 0 && (
                <div
                    style={{
                        marginTop: 4,
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 4,
                    }}
                >
                    {entry.tags.map((t) => (
                        <span
                            key={t}
                            style={{
                                fontSize: 10,
                                padding: "1px 6px",
                                borderRadius: 8,
                                background: "var(--bg-750, #1e293b)",
                                color: "var(--text-400)",
                            }}
                        >
                            {t}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
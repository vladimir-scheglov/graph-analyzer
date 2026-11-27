import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { CacheDiff, CacheDiffEntry } from "../../../shared/types";
import { useGraphStore } from "../../state/useGraphStore";
import { MIcon } from "../common/MIcon";
import { formatDate } from "../../lib/format";

const ACK_KEY = (server: string | null) =>
    `dg-whatsnew-ack:${server || "__local__"}`;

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

export interface WhatsNewModalProps {
    diff: CacheDiff | null;
    server: string | null;
}

export function WhatsNewModal({ diff, server }: WhatsNewModalProps) {
    const open = useGraphStore((s) => s.whatsNewOpen);
    const setOpen = useGraphStore((s) => s.setWhatsNewOpen);

    const ackedAt = readAck(server);
    const isAcked = !!(
        ackedAt &&
        diff?.currentFetchedAt &&
        ackedAt === diff.currentFetchedAt
    );

    const [ackChecked, setAckChecked] = useState(isAcked);

    useEffect(() => {
        if (open) setAckChecked(isAcked);
    }, [open, isAcked]);

    if (!open || !diff) return null;

    const total =
        diff.added.length + diff.removed.length + diff.changed.length;
    if (total === 0) return null;

    const close = () => setOpen(false);

    const acknowledge = () => {
        if (!ackChecked) return;
        if (diff.currentFetchedAt) {
            writeAck(server, diff.currentFetchedAt);
        }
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
                        {formatDate(diff.previousFetchedAt)} →{" "}
                        {formatDate(diff.currentFetchedAt)}
                        {" · "}
                        <strong>{total}</strong>{" "}
                        {total === 1 ? "изменение" : "изменений"}
                    </div>

                    {diff.added.length > 0 && (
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

                    {diff.removed.length > 0 && (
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

                    {diff.changed.length > 0 && (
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
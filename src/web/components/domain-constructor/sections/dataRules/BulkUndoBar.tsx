import { useEffect, useState, type FC } from "react";
import { cx } from "../entities/ui";

export interface BulkAction {
    key: number;
    label: string;
    detail?: string;
    tone: "add" | "remove" | "preset";
    /** Возврат снимка секции — работает независимо от истории стора. */
    undo?: () => void;
}

const LIFETIME = 10000;

export const BulkUndoBar: FC<{ action: BulkAction | null; onDismiss: () => void }> = ({ action, onDismiss }) => {
    const [left, setLeft] = useState(1);
    const [done, setDone] = useState(false);

    useEffect(() => {
        if (!action) return;
        setLeft(1); setDone(false);
        const started = Date.now();
        const tick = window.setInterval(() => {
            const rest = 1 - (Date.now() - started) / LIFETIME;
            if (rest <= 0) { window.clearInterval(tick); onDismiss(); return; }
            setLeft(rest);
        }, 90);
        return () => window.clearInterval(tick);
    }, [action, onDismiss]);

    if (!action) return null;
    return (
        <div className={cx("dr-undo", `dr-undo--${action.tone}`, done && "dr-undo--done")} role="status" aria-live="polite">
            <span className="dr-undo__glyph">{done ? "↶" : action.tone === "remove" ? "×" : action.tone === "preset" ? "✦" : "＋"}</span>
            <span className="dr-undo__text">
                <b>{done ? "Действие отменено" : action.label}</b>
                {action.detail && !done && <em>{action.detail}</em>}
            </span>
            {!done && action.undo && (
                <button className="dr-undo__btn" onClick={() => { action.undo?.(); setDone(true); window.setTimeout(onDismiss, 1100); }}>
                    ↶ Отменить
                </button>
            )}
            {!done && !action.undo && <span className="dr-undo__hint">Ctrl+Z</span>}
            <button className="dr-undo__x" onClick={onDismiss} aria-label="Скрыть">×</button>
            <i className="dr-undo__timer" style={{ transform: `scaleX(${Math.max(0, left)})` }} />
        </div>
    );
};
import React from "react";
import { MIcon } from "../../common/MIcon";

export interface ChangeNavigatorProps {
    /** Общее количество изменений. */
    total: number;
    /**
     * 0-based индекс активного изменения. Учитывается только
     * при `trackProgress = true`; -1 = «ничего не выбрано».
     */
    activeIdx?: number;
    /**
     * `false` (по умолчанию) — показывать только общее количество (режим «Код»).
     * `true` — показывать «N / M» (режим «Diff»).
     */
    trackProgress?: boolean;
    /** Tooltip на всём блоке. */
    title?: string;
    /** Блокировать кнопки (сохранение, загрузка и т.п.). */
    disabled?: boolean;
    onPrev: () => void;
    onNext: () => void;
}

export function ChangeNavigator({
    total,
    activeIdx = -1,
    trackProgress = false,
    title,
    disabled = false,
    onPrev,
    onNext,
}: ChangeNavigatorProps) {
    if (total <= 0) return null;

    const display = trackProgress
        ? `${activeIdx >= 0 ? activeIdx + 1 : "—"} / ${total}`
        : String(total);

    const btnStyle = disabled
        ? { opacity: 0.4, cursor: "not-allowed" as const }
        : undefined;

    return (
        <div
            className="yaml-viewer-diff-nav"
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 2,
                marginRight: 8,
                padding: "2px 4px",
                background: "var(--bg-800, #0d1424)",
                border: "1px solid var(--border, #334155)",
                borderRadius: 6,
            }}
            title={title}
        >
            <button
                type="button"
                className="yaml-viewer-fold-btn"
                onClick={onPrev}
                disabled={disabled}
                style={btnStyle}
                title="Предыдущее изменение"
            >
                <MIcon name="keyboard_arrow_up" size="sm" />
            </button>
            <span
                style={{
                    fontSize: 11,
                    minWidth: trackProgress ? 48 : 18,
                    textAlign: "center",
                    color: "var(--text-300, #cbd5e1)",
                    fontFamily: "JetBrains Mono, monospace",
                }}
            >
                {display}
            </span>
            <button
                type="button"
                className="yaml-viewer-fold-btn"
                onClick={onNext}
                disabled={disabled}
                style={btnStyle}
                title="Следующее изменение"
            >
                <MIcon name="keyboard_arrow_down" size="sm" />
            </button>
        </div>
    );
}
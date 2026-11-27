import { useCallback, useRef, useState, type FC } from "react";

const storeKey = (k: string) => `dc.collapse.${k}`;

/** Персистентное состояние сворачивания (localStorage, приватный режим переживает). */
export function useCollapsed(key: string, initial = false) {
    const [collapsed, setCollapsed] = useState<boolean>(() => {
        try {
            const v = localStorage.getItem(storeKey(key));
            return v == null ? initial : v === "1";
        } catch { return initial; }
    });
    const set = useCallback((next: boolean) => {
        setCollapsed(next);
        try { localStorage.setItem(storeKey(key), next ? "1" : "0"); } catch { /* noop */ }
    }, [key]);
    const toggle = useCallback(() => set(!collapsed), [collapsed, set]);
    return { collapsed, toggle, setCollapsed: set };
}

export type CollapseAxis = "horizontal" | "vertical";
export type CollapseSize = "sm" | "md" | "lg";
export type CollapseVariant = "solid" | "ghost" | "rail";

/**
 * Базовый шеврон смотрит ВЛЕВО и симметричен относительно центра viewBox (12,12),
 * поэтому поворот на любой угол происходит строго вокруг оптического центра иконки.
 *
 *   horizontal: развёрнуто → 0°   (влево, «свернуть панель»)
 *               свёрнуто   → 180° (вправо, «развернуть»)
 *   vertical:   развёрнуто → 90°  (вверх, «свернуть шапку»)
 *               свёрнуто   → 270° (вниз, «развернуть»)
 *
 * Обе оси делают одинаковый полуповорот по часовой стрелке — движение согласовано.
 */
const ROTATION: Record<CollapseAxis, readonly [number, number]> = {
    horizontal: [0, 180],
    vertical: [90, 270],
};

const CHEVRON = "M14.5 6.75 L9.5 12 L14.5 17.25";
const CHEVRON_A = "M12 7 L7.5 12 L12 17";
const CHEVRON_B = "M16.5 7 L12 12 L16.5 17";

export interface CollapseButtonProps {
    collapsed: boolean;
    onToggle: () => void;
    axis?: CollapseAxis;
    size?: CollapseSize;
    variant?: CollapseVariant;
    /** Двойной шеврон — для рельсы боковой панели. */
    double?: boolean;
    title?: string;
    ariaLabel?: string;
    /** id сворачиваемого региона для скринридеров. */
    controls?: string;
    /** Текстовая подпись рядом с иконкой (кнопка становится авто-ширины). */
    label?: string;
    disabled?: boolean;
    className?: string;
}

export const CollapseButton: FC<CollapseButtonProps> = ({
    collapsed,
    onToggle,
    axis = "horizontal",
    size = "md",
    variant = "solid",
    double = false,
    title,
    ariaLabel,
    controls,
    label,
    disabled,
    className,
}) => {
    const [pulse, setPulse] = useState(0);
    const rotation = ROTATION[axis][collapsed ? 1 : 0];
    const hint = title ?? (collapsed ? "Развернуть" : "Свернуть");

    const cls = ["dc-collapse-btn", className].filter(Boolean).join(" ");

    return (
        <button
            type="button"
            className={cls}
            data-collapsed={collapsed || undefined}
            data-axis={axis}
            data-size={size}
            data-variant={variant}
            data-labeled={label ? true : undefined}
            style={{ ["--dc-rot" as never]: `${rotation}deg` }}
            aria-expanded={!collapsed}
            aria-label={ariaLabel ?? hint}
            aria-controls={controls}
            title={hint}
            disabled={disabled}
            onClick={() => { setPulse((p) => p + 1); onToggle(); }}
        >
            {pulse > 0 && <span key={pulse} className="dc-collapse-btn__ring" aria-hidden="true" />}
            <span className="dc-collapse-btn__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                    {double ? (
                        <>
                            <path d={CHEVRON_A} />
                            <path d={CHEVRON_B} />
                        </>
                    ) : (
                        <path d={CHEVRON} />
                    )}
                </svg>
            </span>
            {label && <span className="dc-collapse-btn__label">{label}</span>}
        </button>
    );
};

/**
 * Реестр DOM-узлов + прокрутка к ним после добавления.
 * Двойной rAF — чтобы layout успел примениться до scrollIntoView.
 */
export function useScrollRegistry<T extends HTMLElement = HTMLElement>() {
    const map = useRef(new Map<string, T>());
    const register = useCallback((id: string) => (el: T | null) => {
        if (el) map.current.set(id, el);
        else map.current.delete(id);
    }, []);
    const scrollTo = useCallback((id: string) => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const el = map.current.get(id);
            if (!el) return;
            el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
            el.classList.remove("dc-flash");
            void el.offsetWidth;
            el.classList.add("dc-flash");
            window.setTimeout(() => el.classList.remove("dc-flash"), 1400);
        }));
    }, []);
    return { register, scrollTo };
}

/** Набор свёрнутых элементов, переживает перезагрузку. */
export function useFoldedSet(key: string) {
    const storageKey = `dc.folded.${key}`;
    const [folded, setFolded] = useState<Set<string>>(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            return new Set<string>(raw ? JSON.parse(raw) : []);
        } catch { return new Set<string>(); }
    });
    const persist = (next: Set<string>) => {
        try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* noop */ }
    };
    const toggle = useCallback((id: string) => {
        setFolded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            persist(next);
            return next;
        });
    }, []);
    const unfold = useCallback((id: string) => {
        setFolded((prev) => {
            if (!prev.has(id)) return prev;
            const next = new Set(prev);
            next.delete(id);
            persist(next);
            return next;
        });
    }, []);
    const foldAll = useCallback((ids: string[]) => {
        const next = new Set(ids); persist(next); setFolded(next);
    }, []);
    const unfoldAll = useCallback(() => { const n = new Set<string>(); persist(n); setFolded(n); }, []);
    return { folded, toggle, unfold, foldAll, unfoldAll };
}
import { useCallback, useEffect, useRef, useState, type FC, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icons";

export type IconIntent = "default" | "accent" | "cyan" | "violet" | "danger" | "success" | "amber";
export type IconSize = "sm" | "md" | "lg";

/** Подсказка в портале — не обрезается ни overflow:hidden, ни скролл-контейнером. */
function useTooltip(label: string) {
    const anchor = useRef<HTMLElement | null>(null);
    const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null);

    const place = useCallback(() => {
        const el = anchor.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const below = r.top < 52 && window.innerHeight - r.bottom > 52;
        const left = Math.min(Math.max(r.left + r.width / 2, 96), window.innerWidth - 96);
        setPos({ left, top: below ? r.bottom + 8 : r.top - 8, below });
    }, []);

    const show = useCallback(() => place(), [place]);
    const hide = useCallback(() => setPos(null), []);

    useEffect(() => {
        if (!pos) return;
        const onMove = () => place();
        window.addEventListener("scroll", onMove, true);
        window.addEventListener("resize", onMove);
        return () => {
            window.removeEventListener("scroll", onMove, true);
            window.removeEventListener("resize", onMove);
        };
    }, [pos, place]);

    const node: ReactNode = pos
        ? createPortal(
            <div
                className="dc-tip"
                data-below={pos.below || undefined}
                style={{ left: pos.left, top: pos.top }}
                role="tooltip"
            >
                {label}
            </div>,
            document.body,
        )
        : null;

    return { anchor, show, hide, node };
}

export interface IconButtonProps {
    icon: IconName;
    label: string;
    onClick?: () => void;
    intent?: IconIntent;
    size?: IconSize;
    active?: boolean;
    disabled?: boolean;
    badge?: number;
    className?: string;
}

export const IconButton: FC<IconButtonProps> = ({
    icon, label, onClick, intent = "default", size = "md",
    active, disabled, badge, className,
}) => {
    const tip = useTooltip(label);
    return (
        <button
            ref={tip.anchor as React.RefObject<HTMLButtonElement>}
            type="button"
            className={["dc-iconbtn", className].filter(Boolean).join(" ")}
            data-intent={intent}
            data-size={size}
            data-active={active || undefined}
            aria-label={label}
            aria-pressed={active === undefined ? undefined : active}
            disabled={disabled}
            onPointerEnter={tip.show}
            onPointerLeave={tip.hide}
            onFocus={tip.show}
            onBlur={tip.hide}
            onClick={() => { tip.hide(); onClick?.(); }}
        >
            <Icon name={icon} />
            {!!badge && badge > 0 && (
                <span className="dc-iconbtn__badge" aria-hidden="true">{badge > 9 ? "9+" : badge}</span>
            )}
            {tip.node}
        </button>
    );
};

/**
 * Ручка перетаскивания. className из handleProps СОЕДИНЯЕТСЯ с нашим,
 * иначе размеры кнопки теряются и иконка расползается на весь контейнер.
 */
export const IconGrip: FC<{
    label?: string;
    handleProps?: Record<string, unknown>;
    className?: string;
}> = ({ label = "Перетащите, чтобы изменить порядок", handleProps, className }) => {
    const tip = useTooltip(label);
    const { className: handleClass, ...rest } = (handleProps ?? {}) as { className?: string } & Record<string, unknown>;
    const merged = ["dc-iconbtn", "dc-iconbtn--grip", handleClass, className].filter(Boolean).join(" ");
    return (
        <span
            {...rest}
            ref={tip.anchor as React.RefObject<HTMLSpanElement>}
            className={merged}
            data-size="md"
            data-intent="cyan"
            role="button"
            tabIndex={-1}
            aria-label={label}
            onPointerEnter={tip.show}
            onPointerLeave={tip.hide}
        >
            <Icon name="grip" />
            {tip.node}
        </span>
    );
};
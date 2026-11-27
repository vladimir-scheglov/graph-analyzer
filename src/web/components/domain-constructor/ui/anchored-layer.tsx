import {
    useCallback, useEffect, useLayoutEffect, useRef, useState,
    type CSSProperties, type FC, type KeyboardEvent, type ReactNode, type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

const cx = (...p: Array<string | false | null | undefined>) => p.filter(Boolean).join(' ');
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export interface LayerPlacement {
    left: number;
    width: number;
    maxHeight: number;
    side: 'top' | 'bottom';
    top?: number;
    bottom?: number;
    sheet: boolean;
}

interface Props {
    open: boolean;
    anchorRef: RefObject<HTMLElement | null>;
    onClose: () => void;
    children: ReactNode;
    className?: string;
    /** Минимальная ширина выпадающего слоя. */
    minWidth?: number;
    maxWidth?: number;
    /** Зазор между триггером и слоем. */
    gap?: number;
    /** Желаемая высота; ужимается под доступное место. */
    preferredHeight?: number;
    /** Ширина ровно по триггеру (не шире minWidth). */
    matchWidth?: boolean;
    /** Ниже этой ширины экрана слой превращается в bottom-sheet. */
    sheetBreakpoint?: number;
    /** Селектор элемента, получающего фокус при открытии. null — не фокусировать. */
    autoFocusSelector?: string | null;
    role?: string;
    ariaLabel?: string;
    labelledBy?: string;
}

const same = (a: LayerPlacement | null, b: LayerPlacement) =>
    !!a
    && a.left === b.left
    && a.width === b.width
    && a.maxHeight === b.maxHeight
    && a.side === b.side
    && a.top === b.top
    && a.bottom === b.bottom
    && a.sheet === b.sheet;

/**
 * Оверлей, привязанный к элементу, но отрисованный в document.body.
 *
 * Решает две проблемы конструктора:
 *  1. Обрезку выпадающих списков контейнерами с overflow (модалки, таблицы, инспектор).
 *  2. Наложение панелей друг на друга из-за stacking context (анимации/transform/z-index).
 *
 * Слой позиционируется fixed по rect триггера, переворачивается вверх при нехватке места,
 * ужимается по высоте, следует за скроллом любого предка и закрывается при уходе триггера
 * за пределы экрана. На узких экранах — bottom-sheet со скримом.
 */
export const AnchoredLayer: FC<Props> = ({
    open,
    anchorRef,
    onClose,
    children,
    className,
    minWidth = 260,
    maxWidth = 460,
    gap = 6,
    preferredHeight = 340,
    matchWidth = true,
    sheetBreakpoint = 620,
    autoFocusSelector = '[data-layer-autofocus]',
    role,
    ariaLabel,
    labelledBy,
}) => {
    const layerRef = useRef<HTMLDivElement | null>(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    const rafRef = useRef(0);
    const focusInsideRef = useRef(false);
    const [place, setPlace] = useState<LayerPlacement | null>(null);

    const measure = useCallback((): LayerPlacement | null => {
        const anchor = anchorRef.current;
        if (!anchor || !anchor.isConnected) return null;
        const r = anchor.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return null;

        const vw = window.innerWidth;
        const vh = window.innerHeight;

        if (vw <= sheetBreakpoint) {
            return {
                left: 8,
                width: Math.max(200, vw - 16),
                maxHeight: Math.max(220, Math.round(vh * 0.62)),
                side: 'bottom',
                sheet: true,
            };
        }

        // Триггер ушёл за экран (например, проскроллили модалку) — закрываемся.
        if (r.bottom < -40 || r.top > vh + 40) return null;

        const width = clamp(
            matchWidth ? Math.max(r.width, minWidth) : Math.max(r.width, minWidth),
            minWidth,
            Math.min(maxWidth, vw - 16),
        );
        const below = vh - r.bottom - gap - 8;
        const above = r.top - gap - 8;
        const side: 'top' | 'bottom' =
            below >= Math.min(preferredHeight, 240) || below >= above ? 'bottom' : 'top';
        const room = side === 'bottom' ? below : above;
        const maxHeight = clamp(Math.min(preferredHeight, room), 120, vh - 16);

        let left = r.left;
        if (left + width > vw - 8) left = vw - 8 - width;
        left = clamp(left, 8, Math.max(8, vw - 8 - width));

        return side === 'bottom'
            ? { left, width, maxHeight, side, top: r.bottom + gap, sheet: false }
            : { left, width, maxHeight, side, bottom: vh - r.top + gap, sheet: false };
    }, [anchorRef, gap, matchWidth, maxWidth, minWidth, preferredHeight, sheetBreakpoint]);

    const schedule = useCallback(() => {
        if (rafRef.current) return;
        rafRef.current = requestAnimationFrame(() => {
            rafRef.current = 0;
            const next = measure();
            if (!next) { closeRef.current(); return; }
            setPlace((prev) => (same(prev, next) ? prev : next));
        });
    }, [measure]);

    useLayoutEffect(() => {
        if (!open) { setPlace(null); return; }
        const next = measure();
        if (!next) { closeRef.current(); return; }
        setPlace(next);
    }, [open, measure]);

    useEffect(() => {
        if (!open) return;
        window.addEventListener('scroll', schedule, true);
        window.addEventListener('resize', schedule);
        window.visualViewport?.addEventListener('resize', schedule);
        window.visualViewport?.addEventListener('scroll', schedule);
        return () => {
            window.removeEventListener('scroll', schedule, true);
            window.removeEventListener('resize', schedule);
            window.visualViewport?.removeEventListener('resize', schedule);
            window.visualViewport?.removeEventListener('scroll', schedule);
            if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
        };
    }, [open, schedule]);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            const t = e.target as Node | null;
            if (!t) return;
            if (anchorRef.current?.contains(t)) return;
            if (layerRef.current?.contains(t)) return;
            focusInsideRef.current = false;
            closeRef.current();
        };
        // Esc закрывает только слой: перехватываем в capture, чтобы не закрыть модалку под ним.
        const onKeyDownCapture = (e: globalThis.KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            closeRef.current();
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDownCapture, true);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('keydown', onKeyDownCapture, true);
        };
    }, [open, anchorRef]);

    useEffect(() => {
        if (!open) return;
        const el = layerRef.current;
        if (!el) return;
        if (autoFocusSelector) {
            const target = el.querySelector<HTMLElement>(autoFocusSelector);
            target?.focus({ preventScroll: true });
        }
        const onFocusIn = () => { focusInsideRef.current = true; };
        const onFocusOut = (e: FocusEvent) => {
            if (!el.contains(e.relatedTarget as Node | null)) focusInsideRef.current = false;
        };
        el.addEventListener('focusin', onFocusIn);
        el.addEventListener('focusout', onFocusOut);
        return () => {
            el.removeEventListener('focusin', onFocusIn);
            el.removeEventListener('focusout', onFocusOut);
            if (focusInsideRef.current) {
                focusInsideRef.current = false;
                anchorRef.current?.focus({ preventScroll: true });
            }
        };
    }, [open, autoFocusSelector, anchorRef]);

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key !== 'Tab') return;
        e.preventDefault();
        e.stopPropagation();
        focusInsideRef.current = false;
        closeRef.current();
        anchorRef.current?.focus({ preventScroll: true });
    };

    if (!open || typeof document === 'undefined') return null;

    const style: CSSProperties = place
        ? {
            left: place.left,
            width: place.width,
            maxHeight: place.maxHeight,
            ...(place.sheet ? {} : place.side === 'bottom' ? { top: place.top } : { bottom: place.bottom }),
            visibility: 'visible',
        }
        : { left: 0, top: 0, visibility: 'hidden' };

    return createPortal(
        <>
            {place?.sheet && (
                <div
                    className="dcs-scrim"
                    onPointerDown={() => { focusInsideRef.current = false; closeRef.current(); }}
                />
            )}
            <div
                ref={layerRef}
                className={cx('dcs-layer', place?.sheet && 'dcs-layer--sheet', className)}
                style={style}
                role={role}
                aria-label={ariaLabel}
                aria-labelledby={labelledBy}
                data-side={place?.side ?? 'bottom'}
                onKeyDown={onKeyDown}
            >
                {place?.sheet && <span className="dcs-layer__grabber" aria-hidden="true" />}
                {children}
            </div>
        </>,
        document.body,
    );
};
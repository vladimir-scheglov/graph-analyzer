import { useEffect, useRef } from "react";

export interface ClickOutsideOptions {
  /** Закрывать по Escape. По умолчанию true. */
  escape?: boolean;
  /** Ловить touchstart (тач-устройства). По умолчанию true. */
  touch?: boolean;
  /** Не закрывать при клике по элементам, подходящим под селектор (портальные попапы, тосты). */
  ignoreSelector?: string;
}

/**
 * Клик/тап вне элемента + Escape.
 *
 * ИНВАРИАНТ: useRef и useEffect вызываются БЕЗУСЛОВНО.
 * `active` проверяется ВНУТРИ эффекта, а не до него — иначе при
 * закрытии попапа число хуков падает и React бросает #300
 * («Rendered fewer hooks than expected») у вызывающего компонента.
 *
 * Сигнатура совместима с прежней: useClickOutside<T>(active, onOutside) → ref.
 */
export function useClickOutside<T extends HTMLElement>(
  active: boolean,
  onOutside: () => void,
  options: ClickOutsideOptions = {},
) {
  const ref = useRef<T | null>(null);
  const cb = useRef(onOutside);
  cb.current = onOutside;
  const opts = useRef(options);
  opts.current = options;

  useEffect(() => {
    if (!active) return;

    const isInside = (target: EventTarget | null): boolean => {
      const el = ref.current;
      // Якоря ещё нет (первый кадр) — не закрываем, иначе попап мигает.
      if (!el || !(target instanceof Node)) return true;
      if (el.contains(target)) return true;
      const { ignoreSelector } = opts.current;
      if (ignoreSelector) {
        const node = target instanceof Element ? target : target.parentElement;
        if (node?.closest(ignoreSelector)) return true;
      }
      return false;
    };

    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (!isInside(e.target)) cb.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cb.current();
    };
    const onTouch = (e: TouchEvent) => {
      if (opts.current.touch === false) return;
      onPointer(e);
    };

    document.addEventListener("mousedown", onPointer, true);
    document.addEventListener("touchstart", onTouch, true);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onPointer, true);
      document.removeEventListener("touchstart", onTouch, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [active]);

  return ref;
}

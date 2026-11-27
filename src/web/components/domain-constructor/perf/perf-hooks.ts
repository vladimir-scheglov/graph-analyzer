import { useEffect, useRef, useState } from "react";

/** Значение, обновляемое не чаще ms (с trailing) — для тяжёлых панелей при быстром вводе. */
export function useThrottledValue<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  const last = useRef(0);
  const timer = useRef<number | null>(null);
  const pending = useRef(value);
  useEffect(() => {
    pending.current = value;
    const dt = Date.now() - last.current;
    if (dt >= ms) {
      last.current = Date.now();
      setV(value);
    } else if (timer.current == null) {
      timer.current = window.setTimeout(() => {
        timer.current = null;
        last.current = Date.now();
        setV(pending.current);
      }, ms - dt);
    }
  }, [value, ms]);
  useEffect(
    () => () => {
      if (timer.current != null) window.clearTimeout(timer.current);
    },
    [],
  );
  return v;
}

/** Отложенное значение — для линтера и сводных отчётов. */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Флаг «панель догоняет ввод» для честного индикатора вместо фриза. */
export function useLagging(current: unknown, throttled: unknown): boolean {
  return current !== throttled;
}

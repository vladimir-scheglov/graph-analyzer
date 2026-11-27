import { useEffect, useRef, useState, type DependencyList } from "react";

export interface IdleMemoState<T> {
  value: T | null;
  pending: boolean;
  error: Error | null;
}

/**
 * Тяжёлый РАСЧЁТ (не хук!) вне горячего пути ввода.
 * `compute` вызывается из таймера/idle — вне рендера React,
 * поэтому внутри него запрещено вызывать любые хуки.
 */
export function useIdleMemo<T>(
  compute: () => T,
  deps: DependencyList,
  delay = 220,
): IdleMemoState<T> {
  const [state, setState] = useState<IdleMemoState<T>>({
    value: null,
    pending: true,
    error: null,
  });
  const fn = useRef(compute);
  fn.current = compute;
  const token = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    const my = ++token.current;
    setState((s) =>
      s.pending ? s : { value: s.value, pending: true, error: null },
    );

    let idleId: number | null = null;
    let fallbackId: number | null = null;

    const run = () => {
      if (my !== token.current || !alive.current) return;
      try {
        const value = fn.current();
        if (my !== token.current || !alive.current) return;
        setState({ value, pending: false, error: null });
      } catch (e) {
        if (my !== token.current || !alive.current) return;
        const error = e instanceof Error ? e : new Error(String(e));
        console.error("[useIdleMemo] расчёт упал:", error);
        setState((s) => ({ value: s.value, pending: false, error }));
      }
    };

    const timer = window.setTimeout(() => {
      const ric = (window as any).requestIdleCallback;
      if (typeof ric === "function") idleId = ric(run, { timeout: 600 });
      else fallbackId = window.setTimeout(run, 0);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      if (fallbackId != null) window.clearTimeout(fallbackId);
      const cic = (window as any).cancelIdleCallback;
      if (idleId != null && typeof cic === "function") cic(idleId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}

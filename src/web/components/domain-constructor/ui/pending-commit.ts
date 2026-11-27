import { useEffect, useRef } from "react";

/**
 * Реестр незакоммиченных inline-полей.
 * Поля коммитят по blur/Enter — при уходе из конструктора фокус может быть
 * уже не на поле (или поле в портале/размонтировано), поэтому blur() недостаточно.
 */
type Flush = () => void;
const pending = new Map<symbol, Flush>();

export function registerPendingCommit(key: symbol, flush: Flush): void {
  pending.set(key, flush);
}
export function unregisterPendingCommit(key: symbol): void {
  pending.delete(key);
}

/** Синхронно коммитит все грязные поля. Возвращает число сработавших. */
export function flushPendingCommits(): number {
  let n = 0;
  // snapshot — commit может размонтировать другое поле и mutate map
  for (const flush of [...pending.values()]) {
    try {
      flush();
      n++;
    } catch (e) {
      console.error("[pending-commit]", e);
    }
  }
  return n;
}

/**
 * Хук для inline-поля: регистрирует коммит при уходе из конструктора
 * и коммитит при размонтировании, пока значение грязное.
 * Вызывать ПОСЛЕ объявления local / value / commit.
 */
export function usePendingCommit(dirty: boolean, commit: () => void): void {
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    const key = Symbol("pending-commit");
    registerPendingCommit(key, () => {
      if (dirtyRef.current) commitRef.current();
    });
    return () => {
      unregisterPendingCommit(key);
      if (dirtyRef.current) {
        try {
          commitRef.current();
        } catch {
          /* владелец уже удалён */
        }
      }
    };
  }, []);
}

/* ═══════════ Протокол flush с подтверждением ═══════════ */

export const EVT_CONSTRUCTOR_FLUSH = "dg:constructor-flush";

export interface ConstructorFlushDetail {
  filePath?: string | null;
  domainId?: string | null;
  /** Конструктор вызывает сразу — значит слушатель есть. */
  accept?: () => void;
  /** Конструктор вызывает после фактической отдачи YAML наружу. */
  done?: (yaml: string | null) => void;
}

/**
 * Синхронная просьба отдать YAML. Резолвится по подтверждению конструктора,
 * а не по таймеру. Если конструктор не смонтирован — резолвится сразу с null.
 */
export function dispatchConstructorFlush(
  detail: Omit<ConstructorFlushDetail, "accept" | "done"> = {},
): Promise<string | null> {
  return new Promise((resolve) => {
    let accepted = false;
    let settled = false;
    const finish = (yaml: string | null) => {
      if (settled) return;
      settled = true;
      resolve(yaml);
    };
    const ev = new CustomEvent<ConstructorFlushDetail>(EVT_CONSTRUCTOR_FLUSH, {
      detail: {
        ...detail,
        accept: () => {
          accepted = true;
        },
        done: finish,
      },
    });
    try {
      document.dispatchEvent(ev);
    } catch (e) {
      console.warn("[constructor-flush] dispatch failed", e);
    }
    if (!accepted) finish(null);
  });
}

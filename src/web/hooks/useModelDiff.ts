import { useEffect, useState } from "react";
import { useGraphStore } from "../state/useGraphStore";
import type { SemanticDiff } from "../../shared/model-types";

interface ModelDiffState {
  diff: SemanticDiff | null;
  hasSnapshot: boolean;
  loading: boolean;
  error: string | null;
}

interface ApiResponse {
  diff: SemanticDiff | null;
  hasSnapshot: boolean;
}

interface CachedEntry {
  key: string;
  promise: Promise<ApiResponse>;
}

let cache: CachedEntry | null = null;

export function invalidateModelDiffCache(): void {
  cache = null;
}

/**
 * M20: from/to — id снапшотов для произвольного диапазона;
 * без from — сохранённый effectiveDiff (прежнее поведение).
 */
export function useModelDiff(from?: string, to?: string): ModelDiffState {
  const modelVersion = useGraphStore((s) => s.modelVersion);
  const [state, setState] = useState<ModelDiffState>({
    diff: null,
    hasSnapshot: false,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    // Кэш по версии + диапазону — несколько модалок с одинаковыми параметрами
    // используют один fetch. После bumpModelVersion — новый запрос.
    const key = `${modelVersion}:${from || ""}:${to || ""}`;
    if (!cache || cache.key !== key) {
      const qs = from ? `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to || "current")}` : "";
      const promise = fetch(`/api/model/diff${qs}`).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<ApiResponse>;
      });

      // Не сносим свежий кэш race'ом от предыдущего rejected-promise.
      promise.catch(() => {
        if (cache && cache.promise === promise) cache = null;
      });

      cache = { key, promise };
    }

    setState((s) => ({ ...s, loading: true, error: null }));

    cache.promise
      .then((data) => {
        if (cancelled) return;
        setState({
          diff: data.diff || null,
          hasSnapshot: !!data.hasSnapshot,
          loading: false,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          diff: null,
          hasSnapshot: false,
          loading: false,
          error: err.message,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [modelVersion, from, to]);

  return state;
}

import { useCallback } from "react";
import { useEditorStore } from "../../store/editor-store";
import type { YamlDocument } from "../../yaml/document";

/**
 * Мутация без смены выделения.
 * commit возвращает string как ключ выделения — стрелка без блока
 * неявно отдаёт результат хендлера, и выделение уходит с сущности.
 * Здесь результат отбрасывается всегда.
 */
export function useCommitVoid() {
  const commit = useEditorStore((s) => s.commit);
  return useCallback(
    (fn: (doc: YamlDocument) => unknown): void => {
      commit((d) => {
        fn(d);
      });
    },
    [commit],
  );
}

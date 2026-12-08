import type { ModelIndex } from "../../../shared/model-types";
import type { LineMap } from "../yaml/line-map";
import { useGraphStore } from "../../state/useGraphStore";

/**
 * CodeLens над заголовками сущностей: «N атрибутов · M использований»
 * + действия (каталог, цепочки, открыть в конструкторе).
 */

interface Ctx {
  lineMap: LineMap | null;
  modelIndex: ModelIndex | null;
  currentDomain: string;
}

let cache: { version: number; uri: string; lineMap: LineMap | null; lenses: any[] } | null = null;
let registered = false;

export const CODELENS_CONSTRUCTOR_EVENT = "dg-codelens-constructor";

export function registerCodeLens(monaco: any, getCtx: () => Ctx): void {
  if (registered) return;
  registered = true;
  monaco.languages.registerCodeLensProvider("yaml", {
    provideCodeLenses(model: any) {
      const ctx = getCtx();
      const { lineMap, modelIndex } = ctx;
      if (!lineMap) return { lenses: [], dispose() {} };

      const version = model.getAlternativeVersionId?.() ?? 0;
      const uri = String(model.uri ?? "");
      if (cache && cache.version === version && cache.uri === uri && cache.lineMap === lineMap) {
        return { lenses: cache.lenses, dispose() {} };
      }

      const domain = (ctx.currentDomain || "").toLowerCase();
      const lenses: any[] = [];
      const entities = lineMap.sections.find((s) => s.key === "entities");
      for (const node of entities?.nodes || []) {
        // Новые сущности ещё не в глобальном индексе — показываем lens и для них
        const e = modelIndex?.entitiesByFqid[`${domain}/${node.id}`.toLowerCase()];
        const attrCount = e?.attributes?.length ?? node.children?.length ?? 0;
        const usages = e
          ? (e.linkedViaLinkages?.length || 0) + (e.referencedByInheritance?.length || 0)
          : 0;
        const fqid = `${domain}/${node.id}`;
        const range = new monaco.Range(node.line, 1, node.line, 1);
        lenses.push({
          range,
          command: { id: "", title: `${attrCount} атр. · ${usages} связей` },
        });
        lenses.push({
          range,
          command: { id: "dg-codelens-catalog", title: "Каталог", arguments: [fqid] },
        });
        lenses.push({
          range,
          command: { id: "dg-codelens-chains", title: "Цепочки", arguments: [fqid] },
        });
        lenses.push({
          range,
          command: { id: "dg-codelens-constructor", title: "В конструктор", arguments: [node.id] },
        });
      }
      cache = { version, uri, lineMap, lenses };
      return { lenses, dispose() {} };
    },
    resolveCodeLens(_model: any, lens: any) {
      return lens;
    },
  });

  if (!(monaco.editor as any).__dgCodeLensCommands) {
    (monaco.editor as any).__dgCodeLensCommands = true;
    monaco.editor.registerCommand("dg-codelens-catalog", (_a: any, fqid: string) => {
      const st = useGraphStore.getState();
      st.setEntityCatalogInitialFqid(fqid);
      st.setEntityCatalogOpen(true);
    });
    monaco.editor.registerCommand("dg-codelens-chains", (_a: any, fqid: string) => {
      const st = useGraphStore.getState();
      st.setLinkageFinderInitial({ tab: "chains", chainFrom: fqid });
      st.setLinkageFinderOpen(true);
    });
    monaco.editor.registerCommand("dg-codelens-constructor", (_a: any, id: string) => {
      window.dispatchEvent(new CustomEvent(CODELENS_CONSTRUCTOR_EVENT, { detail: { id } }));
    });
  }
}
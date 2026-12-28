import type { ModelIndex } from "../../../shared/model-types";
import type { LineMap } from "../yaml/line-map";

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

/** Секция YAML → таб конструктора и префикс ключа выделения элемента. */
const SECTION_CONSTRUCTOR: Record<string, { tab: string; prefix: string }> = {
  entities: { tab: "entities", prefix: "entity:" },
  linkages: { tab: "linkages", prefix: "linkage:" },
  dataTypes: { tab: "dataTypes", prefix: "dataType:" },
  sequences: { tab: "sequences", prefix: "sequence:" },
  counterColorPatterns: { tab: "counterColorPatterns", prefix: "counterColorPattern:" },
  counterColorPattern: { tab: "counterColorPatterns", prefix: "counterColorPattern:" },
  trees: { tab: "trees", prefix: "tree:" },
  transitiveLinkages: { tab: "transitiveLinkages", prefix: "transitive:" },
  mixins: { tab: "mixins", prefix: "mixin:" },
  dataRules: { tab: "dataRules", prefix: "dataRule:" },
  actions: { tab: "actions", prefix: "action:" },
  views: { tab: "views", prefix: "view:" },
  widgets: { tab: "widgets", prefix: "widget:" },
  menus: { tab: "menus", prefix: "menu:" },
  uiRules: { tab: "uiRules", prefix: "uiRule:" },
  uiPresets: { tab: "uiPresets", prefix: "uiPreset:" },
};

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
          command: {
            id: "dg-codelens-constructor",
            title: "В конструктор",
            arguments: [{ id: node.id, tab: "entities", key: `entity:${node.id}` }],
          },
        });
      }
      // Остальные секции: линза «В конструктор» над каждым элементом.
      for (const section of lineMap.sections) {
        const ctor = SECTION_CONSTRUCTOR[section.key];
        if (!ctor || section.key === "entities") continue;
        for (const node of section.nodes) {
          lenses.push({
            range: new monaco.Range(node.line, 1, node.line, 1),
            command: {
              id: "dg-codelens-constructor",
              title: "В конструктор",
              arguments: [{ id: node.id, tab: ctor.tab, key: `${ctor.prefix}${node.id}` }],
            },
          });
        }
      }
      // exchangeSettings — единственная страница настроек, без выделения элемента.
      const exchange = lineMap.sections.find((s) => s.key === "exchangeSettings");
      if (exchange) {
        lenses.push({
          range: new monaco.Range(exchange.line, 1, exchange.line, 1),
          command: {
            id: "dg-codelens-constructor",
            title: "В конструктор",
            arguments: [{ id: null, tab: "exchangeSettings", key: null }],
          },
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
    // Ленивый импорт: useGraphStore тянет web-only зависимости (dagre),
    // не нужные при регистрации провайдера (и в node-тестах).
    monaco.editor.registerCommand("dg-codelens-catalog", async (_a: any, fqid: string) => {
      const { useGraphStore } = await import("../../state/useGraphStore");
      const st = useGraphStore.getState();
      st.setEntityCatalogInitialFqid(fqid);
      st.setEntityCatalogOpen(true);
    });
    monaco.editor.registerCommand("dg-codelens-chains", async (_a: any, fqid: string) => {
      const { useGraphStore } = await import("../../state/useGraphStore");
      const st = useGraphStore.getState();
      st.setLinkageFinderInitial({ tab: "chains", chainFrom: fqid });
      st.setLinkageFinderOpen(true);
    });
    monaco.editor.registerCommand(
      "dg-codelens-constructor",
      (_a: any, arg: { id: string | null; tab: string; key: string | null }) => {
        window.dispatchEvent(new CustomEvent(CODELENS_CONSTRUCTOR_EVENT, { detail: arg }));
      },
    );
  }
}
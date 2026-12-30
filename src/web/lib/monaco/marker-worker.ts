// Воркер маркеров: прогоняет inline-валидаторы YAML-схемы вне main thread.
// Валидаторы используют минимальный API (model.getLineContent/getLineCount/
// getValue + monaco.MarkerSeverity + editor.setModelMarkers) — подменяем
// модель текстовым шимом, а Monaco — коллектором маркеров.

import {
  updateProviderContext,
  applyFqidMarkers,
  applyDataTypeMarkers,
  applyEnumFieldMarkers,
  applyViewRefMarkers,
  applyAttributeMarkers,
  applyUiRuleRefMarkers,
  applyAttributeRefMarkers,
  applyWorkflowStatusRefMarkers,
  applyRqlMarkers,
  applyTreeMarkers,
  applyTransitiveMarkers,
} from "./monaco-providers";
import { applySemanticValidators } from "./semantic-validator";
import { buildLineMap, type LineMap } from "../yaml/line-map";
import { load as yamlLoad } from "js-yaml";

const MarkerSeverity = { Hint: 1, Info: 2, Warning: 4, Error: 8 };

class TextModelShim {
  uri = { toString: () => "worker://schema" };
  constructor(
    private lines: string[],
    private text: string,
    private version: number,
  ) {}
  getValue(): string {
    return this.text;
  }
  getLineCount(): number {
    return this.lines.length;
  }
  getLineContent(n: number): string {
    return this.lines[n - 1] ?? "";
  }
  getAlternativeVersionId(): number {
    return this.version;
  }
  getVersionId(): number {
    return this.version;
  }
}

const collected: Record<string, any[]> = {};
const fakeMonaco: any = {
  MarkerSeverity,
  editor: {
    setModelMarkers: (_model: any, owner: string, markers: any[]) => {
      collected[owner] = markers;
    },
    getModelMarkers: (q: any) => collected[q?.owner] ?? [],
  },
};

let cachedIndex: any = null;
let cachedIndexKey = "";

self.onmessage = (e: MessageEvent) => {
  const d = e.data;
  if (!d || d.type !== "run") return;

  if (d.modelIndex) {
    cachedIndex = d.modelIndex;
    cachedIndexKey = d.indexKey ?? "";
  }

  const text: string = d.text ?? "";

  // P14: lineMap и синтакс-чек YAML считаем здесь, а не на main thread
  // (buildLineMap ~10–100мс и yaml.load на 10k строк блокировали ввод).
  const schema =
    cachedIndex?.schemasByDomain?.[d.currentDomainId ?? ""] ?? null;
  let lineMap: LineMap | null = null;
  try {
    lineMap = buildLineMap(text, schema);
  } catch {
    /* битый YAML — lineMap может быть неполным */
  }

  let syntax: { line: number; column: number; message: string } | null = null;
  try {
    yamlLoad(text.replace(/!rql/g, ""));
  } catch (e: any) {
    syntax = {
      line: e?.mark?.line !== undefined ? e.mark.line + 1 : 1,
      column: e?.mark?.column !== undefined ? e.mark.column + 1 : 1,
      message:
        e?.reason ||
        String(e?.message ?? "").split("\n")[0] ||
        "Ошибка синтаксиса YAML",
    };
  }

  const partial: any = {
    currentDomainId: d.currentDomainId ?? null,
    lineMap:
      lineMap ??
      ({ lineContexts: new Map(d.lineContexts ?? []) } as LineMap),
  };
  if (cachedIndex) partial.modelIndex = cachedIndex;
  updateProviderContext(partial);

  const lines = text.split("\n");
  const model = new TextModelShim(lines, text, d.version ?? 0);
  const idx = cachedIndex;
  const dom = d.currentDomainId ?? null;

  for (const k of Object.keys(collected)) delete collected[k];
  const run = (fn: () => void) => {
    try {
      fn();
    } catch {
      /* один упавший валидатор не должен ронять остальные */
    }
  };

  run(() => applyFqidMarkers(fakeMonaco, model, lines, idx, dom));
  run(() => applyDataTypeMarkers(fakeMonaco, model, lines, idx, dom));
  run(() => applyEnumFieldMarkers(fakeMonaco, model, lines));
  run(() => applyViewRefMarkers(fakeMonaco, model, lines, idx, dom));
  run(() => applyAttributeMarkers(fakeMonaco, model, lines));
  run(() => applyUiRuleRefMarkers(fakeMonaco, model, lines, idx, dom));
  run(() => applyAttributeRefMarkers(fakeMonaco, model, lines));
  run(() => applyWorkflowStatusRefMarkers(fakeMonaco, model, lines));
  run(() => applyRqlMarkers(fakeMonaco, model, lines));
  run(() => applyTreeMarkers(fakeMonaco, model, lines, idx, dom));
  run(() => applyTransitiveMarkers(fakeMonaco, model, lines, idx, dom));
  run(() => applySemanticValidators(fakeMonaco, model, lines, idx, dom));

  // Пользовательские отключения проверок (глобально для всех доменов).
  const disabled: string[] = Array.isArray(d.disabledCodes) ? d.disabledCodes : [];
  if (disabled.length) {
    const dis = new Set(disabled);
    for (const owner of Object.keys(collected)) {
      collected[owner] = collected[owner].filter((m: any) => !m?.code || !dis.has(String(m.code)));
    }
  }

  // lineMap содержит Map'ы — structured clone postMessage их поддерживает.
  (self as any).postMessage({
    type: "markers",
    id: d.id,
    markers: collected,
    syntax,
    lineMap,
  });
};

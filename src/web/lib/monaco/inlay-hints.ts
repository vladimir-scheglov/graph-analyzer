import type { ModelIndex } from "../../../shared/model-types";

/**
 * Inlay hints: постоянные подсказки прямо в строке для полей-ссылок
 * (inherits/referenceEntity/sequence/linkage/entity) и dataType.
 * Резолв через modelIndex + currentDomain, кэш по версии текста.
 */

interface Ctx {
  modelIndex: ModelIndex | null;
  currentDomain: string;
}

const FIELD_RE = /^(\s*)(?:-\s+)?(inherits|referenceEntity|itemReferenceEntity|sequence|linkage|entity|dataType)\s*:\s*(.+?)\s*$/;

const localId = (fqid: string): string => {
  const slash = fqid.lastIndexOf("/");
  return slash >= 0 ? fqid.slice(slash + 1) : fqid;
};

function resolveEntityLabel(index: ModelIndex, ref: string, domain: string): string | null {
  const r = ref.replace(/^["']|["']$/g, "").trim();
  if (!r || r === "null" || r === "~") return null;
  const fqid = (r.includes("/") ? r : `${domain}/${r}`).toLowerCase();
  const e = index.entitiesByFqid[fqid];
  // id уже виден в YAML — показываем только человекочитаемое имя
  if (e?.name && e.name.toLowerCase() !== localId(fqid).toLowerCase()) return e.name;
  return null;
}

function dataTypeKind(index: ModelIndex, ref: string, domain: string): string | null {
  const r = ref.replace(/^["']|["']$/g, "").trim();
  if (!r) return null;
  const local = r.includes("/") ? r.slice(r.lastIndexOf("/") + 1) : r;
  const dom = r.includes("/") ? r.slice(0, r.indexOf("/")) : domain;
  const t = index.dataTypes.find(
    (x) => x.id.toLowerCase() === local.toLowerCase() && x.domainId.toLowerCase() === dom.toLowerCase(),
  );
  if (t) return t.kind;
  // встроенные типы — не подсвечиваем (и так понятно)
  return null;
}

let cache: { version: number; uri: string; hints: any[] } | null = null;
let registered = false;

export function registerInlayHints(monaco: any, getCtx: () => Ctx): void {
  if (registered) return;
  registered = true;
  monaco.languages.registerInlayHintsProvider("yaml", {
    provideInlayHints(model: any, range: any) {
      const ctx = getCtx();
      const index = ctx.modelIndex;
      if (!index) return { hints: [], dispose() {} };

      const version = model.getAlternativeVersionId?.() ?? 0;
      const uri = String(model.uri ?? "");
      let all = cache && cache.version === version && cache.uri === uri ? cache.hints : null;
      if (!all) {
        all = [];
        const domain = (ctx.currentDomain || "").toLowerCase();
        const lineCount = model.getLineCount();
        for (let ln = 1; ln <= lineCount; ln++) {
          const text = model.getLineContent(ln);
          const m = FIELD_RE.exec(text);
          if (!m) continue;
          const field = m[2];
          const value = m[3];
          if (value.startsWith("|") || value.startsWith(">") || value.startsWith("!")) continue;
          let label: string | null = null;
          if (field === "dataType") {
            const kind = dataTypeKind(index, value, domain);
            if (kind) label = kind;
          } else {
            label = resolveEntityLabel(index, value, domain);
          }
          if (!label) continue;
          const col = text.length + 1;
          all.push({
            label: `→ ${label}`,
            position: { lineNumber: ln, column: col },
            kind: monaco.languages.InlayHintKind.Parameter,
            paddingLeft: true,
            // Без tooltip: inlay-hover Monaco при наведении повторно запрашивает
            // подсказки и рендерит вторую такую же inlay-подсказку в строке
            // («Project → Проект → Проект»). Инфо и так даёт ховер слова.
          });
        }
        cache = { version, uri, hints: all };
      }
      const hints = all.filter(
        (h) => h.position.lineNumber >= range.startLineNumber && h.position.lineNumber <= range.endLineNumber,
      );
      return { hints, dispose() {} };
    },
  });
}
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

const FIELD_RE = /^(\s*)(?:-\s+)?(inherits|referenceEntity|itemReferenceEntity|sequence|linkage|entity|dataType|action|view|modal|panel|page|preset|mixinFqid|enum|workflow|join|attribute|side1|side2|side|widget|tab|block|form)\s*:\s*(.+?)\s*$/;

/** Имена системных атрибутов (не объявляются в attributes сущности). */
const SYS_ATTR_NAMES: Record<string, string> = {
  id: "Идентификатор", label: "Название", version: "Версия",
  createdat: "Создан", updatedat: "Обновлён", createdby: "Создал", updatedby: "Обновил",
  organizationid: "Организация", domainid: "Домен", entityid: "Сущность", tenantid: "Тенант",
  side1: "Сторона 1", side2: "Сторона 2",
};

const CONTAINER_TYPE: Record<string, string> = {
  entities: "entity", linkages: "linkage", attributes: "attribute", widgets: "widget",
  groups: "group", views: "view", actions: "action", dataRules: "dataRule", mixins: "mixin",
  sequences: "sequence", dataTypes: "dataType", menus: "menu", values: "enumValue",
  statuses: "workflowStatus", items: "menuItem", joins: "join", sorting: "sorting",
  projection: "projection", columns: "column", nested: "nested", trees: "tree",
  transitiveLinkages: "transitiveLinkage", uiRules: "uiRule", uiPresets: "uiPreset",
};

interface InlayLineCtx { entityFqid: string | null; dataTypeId: string | null; linkageFqid: string | null; viewId: string | null; nameFrom: boolean }
interface InlayContexts { lines: Map<number, InlayLineCtx>; elements: Map<string, string> }

/**
 * Контекст строки для attribute/side/widget-подсказок: сущность элемента
 * (entities/views/dataRules/uiRules), dataType (Table-колонки), связь
 * (linkage/linkageId для side), viewId. Сущность принадлежит всему элементу.
 * elements — карта label виджетов/групп/представлений из текста (`view#id` и id).
 */
function buildInlayContexts(text: string, domain: string): InlayContexts {
  const lines = text.split("\n");
  const result = new Map<number, InlayLineCtx>();
  const elements = new Map<string, string>();
  interface Scope { indent: number; key: string; type: string; isId: boolean; id: string | null; viewId: string | null; entityFqid: string | null; dataTypeId: string | null; linkageFqid: string | null }
  const stack: Scope[] = [];
  let section = "";
  let currentViewId: string | null = null;
  const fqid = (ref: string) => { const r = ref.replace(/["']/g, "").trim(); return (r.includes("/") ? r : `${domain}/${r}`).toLowerCase(); };
  const nearest = (pred: (s: Scope) => boolean) => { for (let j = stack.length - 1; j >= 0; j--) if (pred(stack[j])) return stack[j]; return null; };
  const ctxOf = (): InlayLineCtx => ({
    entityFqid: nearest((s) => !!s.entityFqid)?.entityFqid ?? null,
    dataTypeId: nearest((s) => !!s.dataTypeId)?.dataTypeId ?? null,
    linkageFqid: nearest((s) => !!s.linkageFqid)?.linkageFqid ?? null,
    viewId: nearest((s) => !!s.viewId)?.viewId ?? null,
    // side1/side2 внутри nameFrom — названия сторон, не ссылки на сущности.
    nameFrom: !!nearest((s) => s.key === "nameFrom"),
  });
  const mk = (indent: number, key: string, type: string, isId: boolean, id: string | null = null): Scope =>
    ({ indent, key, type, isId, id, viewId: null, entityFqid: null, dataTypeId: null, linkageFqid: null });
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]; const trimmed = line.trim(); const ln = i + 1;
    if (!trimmed || trimmed.startsWith("#")) { result.set(ln, ctxOf()); continue; }
    const indent = (line.match(/^(\s*)/) || ["", ""])[1].length;
    if (indent === 0) {
      const sm = line.match(/^([a-zA-Z_][\w]*)\s*:/);
      if (sm) { section = sm[1]; currentViewId = null; stack.length = 0; stack.push(mk(0, section, "section", false)); result.set(ln, ctxOf()); continue; }
    }
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent && stack[stack.length - 1].type !== "section") stack.pop();
    const idM = line.match(/^(\s*)-\s+id\s*:\s*([^\s#]+)/);
    if (idM) {
      const id = idM[2].replace(/["']/g, "");
      let type = "item";
      for (let j = stack.length - 1; j >= 0; j--) {
        if (stack[j].type === "section") { type = CONTAINER_TYPE[stack[j].key] || "item"; break; }
        if (stack[j].isId) continue;
        type = CONTAINER_TYPE[stack[j].key] || "item"; break;
      }
      const sc = mk(indent, "id", type, true, id);
      if (type === "entity") sc.entityFqid = fqid(id);
      if (type === "dataType") sc.dataTypeId = id;
      if (type === "linkage") sc.linkageFqid = fqid(id);
      if (section === "views") {
        const parent = stack[stack.length - 1];
        if (type === "view" && parent?.type === "section" && parent.key === "views") currentViewId = id;
        sc.viewId = currentViewId;
      }
      stack.push(sc); result.set(ln, ctxOf()); continue;
    }
    const cm = line.match(/^(\s*)([a-zA-Z_][\w]*)\s*:\s*$/);
    if (cm) { stack.push(mk(indent, cm[2], "container", false)); result.set(ln, ctxOf()); continue; }
    const fm = line.match(/^\s*(?:-\s+)?([a-zA-Z_][\w]*)\s*:\s*(.+?)\s*$/);
    if (fm) {
      const key = fm[1]; const val = fm[2].replace(/["']/g, "").trim();
      if (key === "entity" && val && val !== "null" && val !== "~") {
        const item = nearest((s) => s.isId && (s.type === "entity" || s.type === "view" || s.type === "dataRule" || s.type === "uiRule"));
        if (item) item.entityFqid = fqid(val);
      }
      if ((key === "linkage" || key === "linkageId") && val && val !== "null" && val !== "~") {
        const item = nearest((s) => s.isId || s.type === "container");
        if (item) item.linkageFqid = fqid(val);
      }
      if (key === "label" && val && val !== "null" && val !== "~") {
        const item = nearest((s) => s.isId && !!s.id);
        if (item?.id) {
          const vid = (item.viewId ?? currentViewId ?? "").toLowerCase();
          elements.set(`${vid}#${item.id.toLowerCase()}`, val);
          if (!elements.has(item.id.toLowerCase())) elements.set(item.id.toLowerCase(), val);
        }
      }
    }
    result.set(ln, ctxOf());
  }
  return { lines: result, elements };
}

/** Виджет/группа (widget/tab/block/form) → label элемента представления. */
function resolveElementLabel(ref: string, lineCtx: InlayLineCtx, elements: Map<string, string>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  const local = localId(r).toLowerCase();
  const scoped = lineCtx.viewId ? elements.get(`${lineCtx.viewId.toLowerCase()}#${local}`) : null;
  const label = scoped || elements.get(local);
  if (label && label.toLowerCase() !== local) return label;
  return null;
}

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

const cleanRef = (ref: string): string => ref.replace(/^["']|["']$/g, "").trim();
const refFqid = (ref: string, domain: string): string => {
  const r = cleanRef(ref);
  return (r.includes("/") ? r : `${domain}/${r}`).toLowerCase();
};

/** Связь → названия из nameFrom (с каждой стороны), фолбек на имена сущностей. */
function resolveLinkageLabel(index: ModelIndex, ref: string, domain: string, map: Map<string, any>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  const l = map.get(refFqid(r, domain));
  if (!l) return null;
  const entityName = (fqid: string) => index.entitiesByFqid[fqid]?.name || localId(fqid);
  const n1 = l.nameFrom?.side1 || entityName(l.side1Fqid);
  const n2 = l.nameFrom?.side2 || entityName(l.side2Fqid);
  if (l.symmetric || l.side1Fqid === l.side2Fqid) return n1;
  return `${n1} ↔ ${n2}`;
}

/** Последовательность → описание (если задано). */
function resolveSequenceLabel(ref: string, domain: string, map: Map<string, any>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  const s = map.get(refFqid(r, domain));
  if (!s?.description) return null;
  const d = String(s.description).trim();
  return d.length > 48 ? `${d.slice(0, 47)}…` : d;
}

/** Действие → человекочитаемое имя (если отличается от id). */
function resolveActionLabel(ref: string, domain: string, map: Map<string, any>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  const a = map.get(refFqid(r, domain));
  if (a?.name && a.name.toLowerCase() !== localId(refFqid(r, domain)).toLowerCase()) return a.name;
  return null;
}

/** Имя, если отличается от id (не дублируем видимый в YAML идентификатор). */
function nameIfDifferent(name: string | undefined | null, fqid: string): string | null {
  if (name && name.toLowerCase() !== localId(fqid).toLowerCase()) return name;
  return null;
}

/** Представление/карточка (view/modal/panel/page) → label. */
function resolveViewLabel(ref: string, domain: string, map: Map<string, string>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  return nameIfDifferent(map.get(refFqid(r, domain)), refFqid(r, domain));
}

/** Пресет (preset) → имя. */
function resolvePresetLabel(ref: string, domain: string, map: Map<string, any>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  return nameIfDifferent(map.get(refFqid(r, domain))?.name, refFqid(r, domain));
}

/** Примесь (mixinFqid) → имя целевой сущности. */
function resolveMixinLabel(index: ModelIndex, ref: string, domain: string, map: Map<string, any>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  const m = map.get(refFqid(r, domain));
  if (!m?.targetEntityFqid) return null;
  const target = index.entitiesByFqid[m.targetEntityFqid]?.name || localId(m.targetEntityFqid);
  return `примесь → ${target}`;
}

/** Enum/Workflow (enum/workflow) → имя кастомного типа. */
function resolveDataTypeName(ref: string, domain: string, map: Map<string, any>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  return nameIfDifferent(map.get(refFqid(r, domain))?.name, refFqid(r, domain));
}

/** Join → описание транзитивной связи (или имя сущности); фолбек на связь (nameFrom). */
function resolveJoinLabel(index: ModelIndex, ref: string, domain: string, map: Map<string, any>, linkageMap: Map<string, any>): string | null {
  const r = cleanRef(ref);
  if (!r || r === "null" || r === "~") return null;
  const t = map.get(refFqid(r, domain));
  if (t) {
    if (t.description) {
      const d = String(t.description).trim();
      return d.length > 48 ? `${d.slice(0, 47)}…` : d;
    }
    const fqid = (t.entity.includes("/") ? t.entity : `${domain}/${t.entity}`).toLowerCase();
    return index.entitiesByFqid[fqid]?.name || null;
  }
  // join может ссылаться на обычную связь — показываем её nameFrom.
  return resolveLinkageLabel(index, r, domain, linkageMap);
}

/** Атрибут (attribute) → имя: сущность-владелец, Table-dataType или системный. */
function resolveAttributeLabel(index: ModelIndex, ref: string, lineCtx: InlayLineCtx, domain: string): string | null {
  const r = cleanRef(ref);
  if (!r) return null;
  const lower = r.toLowerCase();
  // Атрибут сущности-владельца (entities/views/dataRules/uiRules).
  if (lineCtx.entityFqid) {
    const ent = index.entitiesByFqid[lineCtx.entityFqid];
    const attr = ent?.attributes?.find((a: any) => a.id.toLowerCase() === lower);
    if (attr?.name && attr.name.toLowerCase() !== lower) return attr.name;
  }
  // Колонки Table-dataType ссылаются на атрибуты самого типа.
  if (lineCtx.dataTypeId) {
    const dt = index.dataTypes.find((x) => x.id.toLowerCase() === lineCtx.dataTypeId!.toLowerCase() && x.domainId.toLowerCase() === domain);
    const cols = (dt as any)?.tableAttributes ?? (dt as any)?.columns ?? [];
    const col = Array.isArray(cols) ? cols.find((c: any) => (typeof c === "string" ? c : c?.id)?.toLowerCase() === lower) : null;
    const colName = col && typeof col === "object" ? col.name : null;
    if (colName && colName.toLowerCase() !== lower) return colName;
  }
  // Системные атрибуты (id/label/createdAt/…) — не объявлены в attributes.
  const sys = SYS_ATTR_NAMES[lower];
  if (sys) return sys;
  return null;
}

/** Сторона связи (side: 1|2) → название из nameFrom (фолбек на имя сущности). */
function resolveSideLabel(index: ModelIndex, ref: string, linkageFqid: string | null, map: Map<string, any>): string | null {
  const side = cleanRef(ref);
  if (!linkageFqid || (side !== "1" && side !== "2")) return null;
  const l = map.get(linkageFqid);
  if (!l) return null;
  const fqid = side === "1" ? l.side1Fqid : l.side2Fqid;
  const nf = side === "1" ? l.nameFrom?.side1 : l.nameFrom?.side2;
  return nf || index.entitiesByFqid[fqid]?.name || localId(fqid);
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
        // Карты луковпов строятся один раз на версию текста (не на каждую строку).
        const byDomainId = (recs: any[]) => {
          const m = new Map<string, any>();
          for (const r of recs ?? []) m.set(`${r.domainId}/${r.id}`.toLowerCase(), r);
          return m;
        };
        const linkageMap = byDomainId(index.entityLinkages);
        const seqMap = byDomainId(index.sequences);
        const actionMap = byDomainId(index.actions);
        const presetMap = byDomainId(index.uiPresets);
        const mixinMap = byDomainId(index.mixins);
        const dataTypeMap = byDomainId(index.dataTypes);
        const transitiveMap = byDomainId(index.transitiveLinkages);
        const viewLabelMap = new Map<string, string>();
        for (const [d, snap] of Object.entries(index.schemasByDomain ?? {})) {
          for (const v of (snap as any)?.allViews ?? []) {
            if (v?.id && v?.label) viewLabelMap.set(`${d}/${v.id}`.toLowerCase(), v.label);
          }
        }
        // Контекст строк (сущность элемента / Table-dataType / связь для side).
        const lineCount = model.getLineCount();
        const fullText = Array.from({ length: lineCount }, (_, i) => model.getLineContent(i + 1)).join("\n");
        const { lines: lineContexts, elements: elementLabels } = buildInlayContexts(fullText, domain);
        for (let ln = 1; ln <= lineCount; ln++) {
          const text = model.getLineContent(ln);
          const m = FIELD_RE.exec(text);
          if (!m) continue;
          const field = m[2];
          const value = m[3];
          if (value.startsWith("|") || value.startsWith(">") || value.startsWith("!")) continue;
          const lineCtx = lineContexts.get(ln) ?? { entityFqid: null, dataTypeId: null, linkageFqid: null, viewId: null, nameFrom: false };
          let label: string | null = null;
          if (field === "dataType") {
            label = dataTypeKind(index, value, domain);
          } else if (field === "linkage") {
            label = resolveLinkageLabel(index, value, domain, linkageMap);
          } else if (field === "sequence") {
            label = resolveSequenceLabel(value, domain, seqMap);
          } else if (field === "action") {
            label = resolveActionLabel(value, domain, actionMap);
          } else if (field === "view" || field === "modal" || field === "panel" || field === "page") {
            label = resolveViewLabel(value, domain, viewLabelMap);
          } else if (field === "preset") {
            label = resolvePresetLabel(value, domain, presetMap);
          } else if (field === "mixinFqid") {
            label = resolveMixinLabel(index, value, domain, mixinMap);
          } else if (field === "enum" || field === "workflow") {
            label = resolveDataTypeName(value, domain, dataTypeMap);
          } else if (field === "join") {
            label = resolveJoinLabel(index, value, domain, transitiveMap, linkageMap);
          } else if (field === "attribute") {
            label = resolveAttributeLabel(index, value, lineCtx, domain);
          } else if (field === "side") {
            label = resolveSideLabel(index, value, lineCtx.linkageFqid, linkageMap);
          } else if (field === "side1" || field === "side2") {
            label = lineCtx.nameFrom ? null : resolveEntityLabel(index, value, domain);
          } else if (field === "widget" || field === "tab" || field === "block" || field === "form") {
            label = resolveElementLabel(value, lineCtx, elementLabels);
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
/**
 * ЧИСТЫЙ МОДУЛЬ. Никаких импортов из react и никаких хуков.
 * Вызывается из validateView, из idle-колбэков и из линтера —
 * то есть вне рендера React. Любой useMemo/useState здесь = React #321.
 */
import type { YamlDocument } from "../../../yaml/document";
import type { DomainSchema } from "../../../types";
import {
  arr,
  str,
  low,
  localId,
  domainIdOf,
  resolveView,
  entityAttrs,
  conditionalRequired,
  collectFormAttributes,
  expandComponents,
} from "./structure-model";
import { cached, signature, refChain } from "./doc-index";

export interface MissingField {
  attribute: string;
  name?: string;
  dataType: string;
  severity: "error" | "warning";
  reason: "required" | "conditional";
  condition?: string;
}
export interface CardReport {
  cardId: string;
  cardLabel: string;
  formId: string;
  createActions: string[];
  requiredTotal: number;
  covered: string[];
  missing: MissingField[];
  problems: string[];
  ok: boolean;
}
export interface FormsReport {
  cards: CardReport[];
  viewProblems: Array<{
    severity: "error" | "warning";
    message: string;
    selectKey?: string;
  }>;
  errors: number;
  warnings: number;
}

const EMPTY: FormsReport = {
  cards: [],
  viewProblems: [],
  errors: 0,
  warnings: 0,
};

function computeForms(
  doc: YamlDocument,
  schema: DomainSchema,
  viewId: string,
  modelIndex?: any,
): FormsReport {
  const domain = domainIdOf(doc, schema);
  const rv = resolveView(doc, viewId, domain, modelIndex);
  const viewProblems: FormsReport["viewProblems"] = [];
  const cards: CardReport[] = [];
  if (!rv.view) return { cards, viewProblems, errors: 0, warnings: 0 };

  const entityId = str(rv.view.entity);
  const { attrs } = entityAttrs(doc, entityId, modelIndex);
  const attrById = new Map(attrs.map((a) => [low(a.id), a]));
  const required = attrs.filter((a) => a.required && !a.system);
  const conditional = conditionalRequired(doc, entityId);

  const createByModal = new Map<string, string[]>();
  for (const a of arr(doc.get(["actions"]))) {
    if (
      str(a?.type) === "open_modal" &&
      str(a?.operation) === "create" &&
      a?.modal
    ) {
      const m = low(localId(a.modal, domain));
      createByModal.set(m, [...(createByModal.get(m) ?? []), str(a.id)]);
    }
  }

  for (const card of rv.cards.values()) {
    const cid = str(card.id);
    const type = str(card.type);
    const sel = `view:${viewId}/card:${cid}`;

    if (type === "modal") {
      const formId = localId(card.form, domain);
      const form = formId ? rv.groups.get(formId) : null;
      const problems: string[] = [];
      if (!formId) problems.push("Не указана форма (form)");
      else if (!form) problems.push(`Группа «${formId}» не найдена`);
      else if (str(form.type) !== "form")
        problems.push(`«${formId}» имеет тип ${form.type}, ожидался form`);

      const coveredSet = form
        ? collectFormAttributes(form, rv, domain)
        : new Set<string>();
      const createActions = createByModal.get(low(cid)) ?? [];
      const sev: "error" | "warning" = createActions.length
        ? "error"
        : "warning";
      const missing: MissingField[] = [];

      for (const a of required) {
        if (!coveredSet.has(low(a.id))) {
          missing.push({
            attribute: a.id,
            name: a.name,
            dataType: a.dataType,
            severity: sev,
            reason: "required",
          });
        }
      }
      for (const c of conditional) {
        const info = attrById.get(low(c.attribute));
        if (info && !info.required && !coveredSet.has(low(c.attribute))) {
          missing.push({
            attribute: c.attribute,
            name: info.name,
            dataType: info.dataType,
            severity: "warning",
            reason: "conditional",
            condition: c.condition,
          });
        }
      }
      cards.push({
        cardId: cid,
        cardLabel: str(card.label) || cid,
        formId,
        createActions,
        requiredTotal: required.length,
        covered: required
          .filter((a) => coveredSet.has(low(a.id)))
          .map((a) => a.id),
        missing,
        problems,
        ok: !problems.length && !missing.some((m) => m.severity === "error"),
      });
    }

    if (type === "panel" && !arr(card.tabs).length) {
      viewProblems.push({
        severity: "error",
        message: `Панель «${cid}»: не заданы вкладки (tabs)`,
        selectKey: sel,
      });
    }
    if (type === "page") {
      if (card.block !== undefined && arr(card.tabs).length) {
        viewProblems.push({
          severity: "error",
          message: `Страница «${cid}»: block и tabs взаимоисключающие`,
          selectKey: sel,
        });
      }
      if (card.block === undefined && !arr(card.tabs).length) {
        viewProblems.push({
          severity: "error",
          message: `Страница «${cid}»: нужен block или tabs`,
          selectKey: sel,
        });
      }
    }
  }

  for (const g of rv.groups.values()) {
    const comps = expandComponents(g, rv, domain);
    if (
      !comps.length &&
      ["block", "tab", "form", "tabs"].includes(str(g.type))
    ) {
      viewProblems.push({
        severity: "warning",
        message: `Пустая группа «${g.id}» (${g.type}) — нет компонентов`,
        selectKey: `view:${viewId}/group:${g.id}`,
      });
    }
    for (const c of comps) {
      if (c.missing) {
        viewProblems.push({
          severity: "error",
          message: `Группа «${g.id}»: компонент «${c.rawRef ?? c.ref}» не найден`,
          selectKey: `view:${viewId}/group:${g.id}`,
        });
      }
    }
  }

  if (str(rv.view.type) === "tabs_list") {
    const tabs = arr(rv.view.tabs).map(String);
    const def = str(rv.view.defaultTab);
    if (def && !tabs.includes(def)) {
      viewProblems.push({
        severity: "error",
        message: `defaultTab «${def}» не входит в tabs[]`,
      });
    }
  }

  let errors = viewProblems.filter((p) => p.severity === "error").length;
  let warnings = viewProblems.filter((p) => p.severity === "warning").length;
  for (const c of cards) {
    errors +=
      c.problems.length +
      c.missing.filter((m) => m.severity === "error").length;
    warnings += c.missing.filter((m) => m.severity === "warning").length;
  }
  return { cards, viewProblems, errors, warnings };
}

/** Публичная точка. Кэш по ревизиям узлов; никогда не бросает наружу. */
export function checkForms(
  doc: YamlDocument,
  schema: DomainSchema,
  viewId: string,
  modelIndex?: any,
): FormsReport {
  if (!doc || !schema || !viewId) return EMPTY;
  try {
    const domain = domainIdOf(doc, schema);
    const vChain = refChain(doc, "views", viewId, "inherits", domain).chain;
    if (!vChain.length) return EMPTY;
    const head = doc.get(["views", vChain[0]]) as any;
    const entityId = String(head?.entity ?? "");
    const eChain = entityId
      ? refChain(doc, "entities", entityId, "inherits").chain
      : [];
    const sig =
      signature(
        doc,
        ["views", "entities", "actions", "dataRules", "dataTypes"],
        { views: vChain, entities: eChain },
      ) + `|mi:${modelIndex ? 1 : 0}`;
    return cached(doc, `forms:${viewId}`, sig, () =>
      computeForms(doc, schema, viewId, modelIndex),
    );
  } catch (e) {
    // Одна битая форма не должна ронять аудит остальных.
    console.error(`[forms] checkForms(${viewId}):`, e);
    return EMPTY;
  }
}

/** Адаптер под add(severity, message, tab, field, selectKey) линтера представлений. */
export function toConstructorIssues(rep: FormsReport, viewId: string) {
  const out: Array<{
    severity: "error" | "warning";
    message: string;
    selectKey?: string;
  }> = [];
  for (const p of rep.viewProblems) out.push(p);
  for (const c of rep.cards) {
    for (const p of c.problems) {
      out.push({
        severity: "error",
        message: `Форма «${c.cardId}»: ${p}`,
        selectKey: `view:${viewId}/card:${c.cardId}`,
      });
    }
    for (const m of c.missing) {
      out.push({
        severity: m.severity,
        message:
          m.reason === "required"
            ? `Форма создания «${c.cardId}»: обязательный атрибут «${m.attribute}» отсутствует в форме`
            : `Форма «${c.cardId}»: условно обязательный атрибут «${m.attribute}» (dataRules) отсутствует`,
        selectKey: `view:${viewId}/card:${c.cardId}`,
      });
    }
  }
  return out;
}

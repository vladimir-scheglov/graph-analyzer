import { isSeq, Scalar } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type {
  IdentificationNode,
  IdentificationRule,
  MergeStrategyType,
  ReconciliationRule,
} from "../../types";
import { findEntityIndex, validateDataId } from "./entity-handlers";
import { noteStructuralMutation } from "../../perf/fast-commit";
import { uniqueId } from "./entity-utils";
import { attrTypeOf, type AttrOption } from "./attribute-options";

// ============ toolkit ============
function entBase(doc: YamlDocument, entityId: string): YamlPath | null {
  const i = findEntityIndex(doc, entityId);
  return i < 0 ? null : ["entities", i];
}
function list(doc: YamlDocument, path: YamlPath): any[] {
  const v = doc.get(path);
  return Array.isArray(v) ? v : [];
}
function push(doc: YamlDocument, path: YamlPath, item: unknown): number {
  return doc.appendToArray(path, item);
}
function removeAt(doc: YamlDocument, path: YamlPath, i: number): void {
  doc.doc.deleteIn([...path, i] as any);
}
function move(
  doc: YamlDocument,
  path: YamlPath,
  from: number,
  to: number,
): void {
  const node = doc.getNode(path);
  if (!isSeq(node)) return;
  const len = node.items.length;
  if (from < 0 || from >= len || to < 0 || to >= len || from === to) return;
  const [item] = node.items.splice(from, 1);
  node.items.splice(to, 0, item);
  noteStructuralMutation(doc, path);
}
function setOrDelete(doc: YamlDocument, path: YamlPath, value: unknown): void {
  if (value === undefined || value === null || value === "")
    doc.doc.deleteIn(path as any);
  else doc.set(path, value);
}

// ============ Identification ============
export function addIdentificationRule(
  doc: YamlDocument,
  entityId: string,
): string | null {
  const b = entBase(doc, entityId);
  if (!b) return null;
  const p: YamlPath = [...b, "identification"];
  const used = new Set(
    list(doc, p)
      .map((r) => r?.id)
      .filter(Boolean),
  );
  const id = uniqueId(`ident${used.size + 1}`, used);
  const first = list(doc, [...b, "attributes"]).find(
    (a) => a?.id && a.dataType !== "Array",
  )?.id;
  push(doc, p, { id, rule: first ? [{ attribute: first }] : [] });
  return id;
}

export function removeIdentificationRule(
  doc: YamlDocument,
  entityId: string,
  i: number,
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  const p: YamlPath = [...b, "identification"];
  if (list(doc, p).length === 1) doc.doc.deleteIn(p as any);
  else removeAt(doc, p, i);
}

export function moveIdentificationRule(
  doc: YamlDocument,
  entityId: string,
  from: number,
  to: number,
): void {
  const b = entBase(doc, entityId);
  if (b) move(doc, [...b, "identification"], from, to);
}

export function updateIdentificationRuleField(
  doc: YamlDocument,
  entityId: string,
  i: number,
  field: "id" | "caseSensitive",
  value: unknown,
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  setOrDelete(doc, [...b, "identification", i, field], value);
}

/** VRL-фильтр: многострочный текст пишем block-literal, чтобы YAML остался читаемым. */
export function setIdentificationFilter(
  doc: YamlDocument,
  entityId: string,
  i: number,
  value: string,
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  const p: YamlPath = [...b, "identification", i, "filter"];
  if (!value.trim()) {
    doc.doc.deleteIn(p as any);
    return;
  }
  const scalar = new Scalar(value);
  if (value.includes("\n")) scalar.type = Scalar.BLOCK_LITERAL;
  doc.doc.setIn(p as any, scalar);
}

export function addIdentificationNode(
  doc: YamlDocument,
  entityId: string,
  ruleIdx: number,
  parentPath: readonly (string | number)[],
  kind: "attribute" | "and" | "or",
  attribute = "",
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  const p: YamlPath = [...b, "identification", ruleIdx, "rule", ...parentPath];
  push(doc, p, kind === "attribute" ? { attribute } : { [kind]: [] });
}

export function removeIdentificationNode(
  doc: YamlDocument,
  entityId: string,
  ruleIdx: number,
  nodePath: readonly (string | number)[],
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  doc.doc.deleteIn([
    ...b,
    "identification",
    ruleIdx,
    "rule",
    ...nodePath,
  ] as any);
}

export function updateIdentificationNodeAttribute(
  doc: YamlDocument,
  entityId: string,
  ruleIdx: number,
  nodePath: readonly (string | number)[],
  attribute: string,
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  setOrDelete(
    doc,
    [...b, "identification", ruleIdx, "rule", ...nodePath, "attribute"],
    attribute,
  );
}

export function moveIdentificationNode(
  doc: YamlDocument,
  entityId: string,
  ruleIdx: number,
  parentPath: readonly (string | number)[],
  from: number,
  to: number,
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  move(doc, [...b, "identification", ruleIdx, "rule", ...parentPath], from, to);
}

export function setIdentificationGroupOp(
  doc: YamlDocument,
  entityId: string,
  ruleIdx: number,
  groupPath: readonly (string | number)[],
  op: "and" | "or",
): void {
  const b = entBase(doc, entityId);
  if (!b) return;
  const p: YamlPath = [...b, "identification", ruleIdx, "rule", ...groupPath];
  const node = doc.get(p) as any;
  const current = node && "or" in node ? "or" : "and";
  if (current === op) return;
  const children = node?.[current] ?? [];
  doc.doc.deleteIn([...p, current] as any);
  doc.set([...p, op], children);
}

// ============ Reconciliation ============
function reconPath(doc: YamlDocument, entityId: string): YamlPath | null {
  const b = entBase(doc, entityId);
  return b ? [...b, "reconciliation"] : null;
}
function defaultIndex(doc: YamlDocument, p: YamlPath): number {
  return list(doc, p).findIndex((r) => r && "default" in r);
}

export function addReconciliationRule(
  doc: YamlDocument,
  entityId: string,
  attribute: string,
): void {
  const p = reconPath(doc, entityId);
  if (!p) return;
  const di = defaultIndex(doc, p);
  const item = { attribute, sourcePriority: [{ source: "*" }] };
  if (di < 0) {
    push(doc, p, item);
    return;
  }
  const node = doc.getNode(p);
  if (isSeq(node)) {
    node.items.splice(di, 0, doc.doc.createNode(item) as any);
    noteStructuralMutation(doc, p);
  }
}

export function removeReconciliationRule(
  doc: YamlDocument,
  entityId: string,
  i: number,
): void {
  const p = reconPath(doc, entityId);
  if (!p) return;
  if (list(doc, p).length === 1) doc.doc.deleteIn(p as any);
  else removeAt(doc, p, i);
}

export function moveReconciliationRule(
  doc: YamlDocument,
  entityId: string,
  from: number,
  to: number,
): void {
  const p = reconPath(doc, entityId);
  if (!p) return;
  const di = defaultIndex(doc, p);
  const max = di < 0 ? list(doc, p).length - 1 : di - 1;
  if (from > max || to > max) return;
  move(doc, p, from, to);
}

export function setReconciliationAttribute(
  doc: YamlDocument,
  entityId: string,
  i: number,
  attribute: string,
): void {
  const p = reconPath(doc, entityId);
  if (p) setOrDelete(doc, [...p, i, "attribute"], attribute);
}

export function setMergeStrategy(
  doc: YamlDocument,
  entityId: string,
  i: number,
  type: MergeStrategyType | undefined,
): void {
  const p = reconPath(doc, entityId);
  if (!p) return;
  setOrDelete(doc, [...p, i, "mergeStrategy"], type ? { type } : undefined);
}

export function ensureReconciliationDefault(
  doc: YamlDocument,
  entityId: string,
): void {
  const p = reconPath(doc, entityId);
  if (!p) return;
  if (defaultIndex(doc, p) >= 0) return;
  push(doc, p, { default: [{ source: "*" }] });
}

export function removeReconciliationDefault(
  doc: YamlDocument,
  entityId: string,
): void {
  const p = reconPath(doc, entityId);
  if (!p) return;
  const di = defaultIndex(doc, p);
  if (di < 0) return;
  if (list(doc, p).length === 1) doc.doc.deleteIn(p as any);
  else removeAt(doc, p, di);
}

function sourcesPath(
  doc: YamlDocument,
  entityId: string,
  target: number | "default",
): YamlPath | null {
  const p = reconPath(doc, entityId);
  if (!p) return null;
  if (target === "default") {
    const di = defaultIndex(doc, p);
    return di < 0 ? null : [...p, di, "default"];
  }
  return [...p, target, "sourcePriority"];
}

export function addSource(
  doc: YamlDocument,
  entityId: string,
  target: number | "default",
  source: string,
): void {
  const p = sourcesPath(doc, entityId, target);
  if (!p) return;
  const items = list(doc, p);
  if (source === "*" && items.some((s) => s?.source === "*")) return;
  // «*» всегда последний
  const starIdx = items.findIndex((s) => s?.source === "*");
  if (source !== "*" && starIdx >= 0) {
    const node = doc.getNode(p);
    if (isSeq(node)) {
      node.items.splice(starIdx, 0, doc.doc.createNode({ source }) as any);
      noteStructuralMutation(doc, p);
    }
    return;
  }
  push(doc, p, { source });
}

export function removeSource(
  doc: YamlDocument,
  entityId: string,
  target: number | "default",
  i: number,
): void {
  const p = sourcesPath(doc, entityId, target);
  if (!p) return;
  if (list(doc, p).length === 1) doc.doc.deleteIn(p as any);
  else removeAt(doc, p, i);
}

export function updateSource(
  doc: YamlDocument,
  entityId: string,
  target: number | "default",
  i: number,
  source: string,
): void {
  const p = sourcesPath(doc, entityId, target);
  if (p) setOrDelete(doc, [...p, i, "source"], source);
}

export function moveSource(
  doc: YamlDocument,
  entityId: string,
  target: number | "default",
  from: number,
  to: number,
): void {
  const p = sourcesPath(doc, entityId, target);
  if (p) move(doc, p, from, to);
}

// ============ Валидация ============
export interface RuleIssue {
  severity: "error" | "warning";
  message: string;
  path?: (string | number)[];
}

export function validateIdentification(
  rules: IdentificationRule[],
  options: AttrOption[],
): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const ids = new Set<string>();

  rules.forEach((r, ri) => {
    const add = (
      severity: RuleIssue["severity"],
      message: string,
      extra: (string | number)[] = [],
    ) => issues.push({ severity, message, path: [ri, ...extra] });

    const idErr = validateDataId(r.id ?? "");
    if (idErr) add("error", `ID: ${idErr}`);
    if (ids.has(r.id)) add("error", `Дубликат ID правила «${r.id}»`);
    ids.add(r.id);
    if (!r.rule?.length)
      add("error", "Правило должно содержать хотя бы один атрибут или группу");

    const walk = (
      nodes: IdentificationNode[],
      path: (string | number)[],
      depth: number,
    ) => {
      const seen = new Set<string>();
      (nodes ?? []).forEach((n, ni) => {
        const p = [...path, ni];
        if ("attribute" in n) {
          const ref = n.attribute;
          if (!ref) {
            add("error", "Не выбран атрибут", p);
            return;
          }
          if (seen.has(ref))
            add("error", `Атрибут «${ref}» уже используется на этом уровне`, p);
          seen.add(ref);
          const t = attrTypeOf(options, ref);
          if (!t)
            add(
              "warning",
              `Атрибут «${ref}» не найден среди атрибутов сущности и её родителей`,
              p,
            );
          else if (t === "Array")
            add(
              "error",
              "Атрибут типа Массив нельзя использовать в идентификации",
              p,
            );
          return;
        }
        const op = "or" in n ? "or" : "and";
        const children = (n as any)[op] as IdentificationNode[];
        if (depth >= 3)
          add("error", "Превышена максимальная вложенность — 3 уровня", p);
        if (!children?.length)
          add("error", `Группа ${op.toUpperCase()} пуста`, p);
        walk(children ?? [], [...p, op], depth + 1);
      });
    };
    walk(r.rule ?? [], [], 1);
  });

  return issues;
}

const ARRAY_STRATEGIES: MergeStrategyType[] = ["array_merge", "array_concat"];
const DATE_STRATEGIES: MergeStrategyType[] = ["earliest_date", "latest_date"];

export function validateReconciliation(
  rules: ReconciliationRule[],
  options: AttrOption[],
  hasIdentification: boolean,
): RuleIssue[] {
  const issues: RuleIssue[] = [];
  if (rules.length === 0) return issues;
  const add = (
    severity: RuleIssue["severity"],
    message: string,
    path: (string | number)[] = [],
  ) => issues.push({ severity, message, path });

  if (!hasIdentification) {
    add(
      "error",
      "Реконсиляция работает только вместе с правилами идентификации",
    );
  }
  const defaults = rules.filter((r) => "default" in r);
  if (defaults.length === 0)
    add("error", "Список должен заканчиваться правилом по умолчанию (default)");
  if (defaults.length > 1)
    add("error", "Правило по умолчанию может быть только одно");
  if (defaults.length > 0 && !("default" in rules[rules.length - 1])) {
    add("error", "Правило по умолчанию должно быть последним в списке");
  }

  const checkSources = (
    items: Array<{ source: string }> | undefined,
    path: (string | number)[],
  ) => {
    if (!items?.length) {
      add("error", "Список источников не может быть пустым", path);
      return;
    }
    const seen = new Set<string>();
    items.forEach((s, si) => {
      const v = (s?.source ?? "").trim();
      if (!v) add("error", "Пустое имя источника", [...path, si]);
      if (seen.has(v)) add("error", `Дубликат источника «${v}»`, [...path, si]);
      seen.add(v);
      if (v === "*" && si !== items.length - 1) {
        add("error", "«*» (все остальные источники) должен быть последним", [
          ...path,
          si,
        ]);
      }
    });
  };

  const seenAttrs = new Set<string>();
  rules.forEach((r, i) => {
    if ("default" in r) {
      checkSources(r.default, [i, "default"]);
      return;
    }
    if (!r.attribute) add("error", "Не выбран атрибут", [i, "attribute"]);
    else {
      if (seenAttrs.has(r.attribute))
        add("error", `Атрибут «${r.attribute}» уже описан`, [i, "attribute"]);
      seenAttrs.add(r.attribute);
      const t = attrTypeOf(options, r.attribute);
      if (!t)
        add(
          "warning",
          `Атрибут «${r.attribute}» не найден среди атрибутов сущности и её родителей`,
          [i, "attribute"],
        );
      const st = r.mergeStrategy?.type;
      if (st && ARRAY_STRATEGIES.includes(st) && t && t !== "Array") {
        add(
          "error",
          "Стратегии объединения массивов применимы только к атрибутам типа Массив",
          [i, "mergeStrategy"],
        );
      }
      if (
        st &&
        DATE_STRATEGIES.includes(st) &&
        t &&
        !["Timestamp", "Date", "Time"].includes(t)
      ) {
        add(
          "error",
          "Стратегии выбора даты применимы только к Timestamp, Date и Time",
          [i, "mergeStrategy"],
        );
      }
    }
    checkSources(r.sourcePriority, [i, "sourcePriority"]);
  });

  return issues;
}

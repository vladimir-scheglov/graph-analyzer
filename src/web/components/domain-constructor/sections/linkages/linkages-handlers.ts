import { isMap, isSeq } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { LinkageSchema } from "../../types";
import { findLinkageIndex } from "../entities/entity-handlers";
import { suggestId, uniqueId } from "../entities/entity-utils";
import { LINKAGE_ATTRIBUTE_TYPES, type LinkageType } from "./linkage-model";

export { findLinkageIndex };

// ============ toolkit ============
const arr = (doc: YamlDocument, path: YamlPath): any[] => {
  const v = doc.get(path);
  return Array.isArray(v) ? v : [];
};

function push(doc: YamlDocument, path: YamlPath, item: unknown): number {
  let node = doc.getNode(path);
  if (node !== undefined && !isSeq(node)) {
    doc.set(path, []);
    node = doc.getNode(path);
  }
  const i = isSeq(node) ? node.items.length : 0;
  doc.set([...path, i], item);
  return i;
}

function moveNode(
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
}

function setOrDelete(doc: YamlDocument, path: YamlPath, value: unknown): void {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  ) {
    doc.doc.deleteIn(path as any);
  } else {
    doc.set(path, value);
  }
}

const base = (doc: YamlDocument, id: string): YamlPath | null => {
  const i = findLinkageIndex(doc, id);
  return i < 0 ? null : ["linkages", i];
};

// ============ CRUD связи ============
export interface NewLinkageData {
  id: string;
  side1: string;
  side2: string;
  type: LinkageType;
  name?: string;
  description?: string;
  undirected?: boolean;
  nameFrom: { side1: string; side2: string };
  useForSearch?: boolean;
  attributes?: Array<Record<string, unknown>>;
}

export function addLinkage(doc: YamlDocument, data: NewLinkageData): void {
  const node: Record<string, unknown> = {
    id: data.id,
    ...(data.name ? { name: data.name } : {}),
    ...(data.description ? { description: data.description } : {}),
    side1: data.side1,
    side2: data.side2,
    type: data.type,
    ...(data.type === "n_n" && data.undirected ? { undirected: true } : {}),
    nameFrom: { side1: data.nameFrom.side1, side2: data.nameFrom.side2 },
    ...(data.useForSearch ? { useForSearch: true } : {}),
    ...(data.attributes?.length ? { attributes: data.attributes } : {}),
  };
  push(doc, ["linkages"], node);
}

export function updateLinkageField(
  doc: YamlDocument,
  linkageId: string,
  field: string,
  value: unknown,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  setOrDelete(doc, [...b, field], value);
}

export function updateLinkageNameFrom(
  doc: YamlDocument,
  linkageId: string,
  side: "side1" | "side2",
  value: string,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  const current = (doc.get([...b, "nameFrom"]) as any) ?? {};
  doc.set([...b, "nameFrom"], {
    side1: side === "side1" ? value : String(current.side1 ?? ""),
    side2: side === "side2" ? value : String(current.side2 ?? ""),
  });
}

/** Меняет стороны местами вместе с глагольными формами. */
export function swapLinkageSides(doc: YamlDocument, linkageId: string): void {
  const b = base(doc, linkageId);
  if (!b) return;
  const s1 = doc.get([...b, "side1"]);
  const s2 = doc.get([...b, "side2"]);
  const nf = (doc.get([...b, "nameFrom"]) as any) ?? {};
  doc.set([...b, "side1"], s2);
  doc.set([...b, "side2"], s1);
  doc.set([...b, "nameFrom"], {
    side1: String(nf.side2 ?? ""),
    side2: String(nf.side1 ?? ""),
  });
}

export function setLinkageGraphColor(
  doc: YamlDocument,
  linkageId: string,
  color: string | undefined,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  if (!color) doc.doc.deleteIn([...b, "view"] as any);
  else doc.set([...b, "view"], { iconColor: color });
}

export function changeLinkageType(
  doc: YamlDocument,
  linkageId: string,
  type: LinkageType,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  doc.set([...b, "type"], type);
  if (type !== "n_n") doc.doc.deleteIn([...b, "undirected"] as any);
}

export function duplicateLinkage(
  doc: YamlDocument,
  linkageId: string,
): string | null {
  const b = base(doc, linkageId);
  if (!b) return null;
  const plain = doc.get(b) as Record<string, unknown> | undefined;
  if (!plain) return null;
  const used = new Set(
    [
      ...arr(doc, ["linkages"]).map((l) => l?.id),
      ...arr(doc, ["entities"]).map((e) => e?.id),
    ].filter(Boolean),
  );
  const newId = uniqueId(`${linkageId}Copy`.slice(0, 30), used);
  const copy = JSON.parse(JSON.stringify(plain));
  copy.id = newId;
  if (copy.name) copy.name = `${copy.name} (копия)`;
  delete copy.side1Descendants;
  delete copy.side2Descendants;
  push(doc, ["linkages"], copy);
  return newId;
}

export function deleteLinkage(doc: YamlDocument, linkageId: string): void {
  const b = base(doc, linkageId);
  if (!b) return;
  doc.doc.deleteIn(b as any);
}

/** Переименование связи с переписыванием всех ссылок в схеме. */
export function renameLinkage(
  doc: YamlDocument,
  oldId: string,
  newId: string,
): number {
  const b = base(doc, oldId);
  if (!b || oldId === newId) return 0;
  const domainId = String(doc.get(["id"]) ?? "");
  const oldFq = `${domainId}/${oldId}`.toLowerCase();
  const newFq = `${domainId}/${newId}`;
  let n = 0;
  doc.set([...b, "id"], newId);

  const fix = (path: YamlPath): void => {
    const v = doc.get(path);
    if (typeof v !== "string") return;
    if (v === oldId) {
      doc.set(path, newId);
      n++;
      return;
    }
    if (v.toLowerCase() === oldFq) {
      doc.set(path, newFq);
      n++;
    }
  };

  arr(doc, ["views"]).forEach((_, vi) => {
    arr(doc, ["views", vi, "source", "joins"]).forEach((__, ji) =>
      fix(["views", vi, "source", "joins", ji, "linkage"]),
    );
    arr(doc, ["views", vi, "table", "filter", "linkages", "use"]).forEach(
      (__, ui) =>
        fix(["views", vi, "table", "filter", "linkages", "use", ui, "linkage"]),
    );
    arr(doc, ["views", vi, "table", "filter"]).forEach((__, fi) => {
      arr(doc, ["views", vi, "table", "filter", fi, "linkages", "use"]).forEach(
        (___, ui) =>
          fix([
            "views",
            vi,
            "table",
            "filter",
            fi,
            "linkages",
            "use",
            ui,
            "linkage",
          ]),
      );
    });
    arr(doc, ["views", vi, "widgets"]).forEach((__, wi) => {
      fix(["views", vi, "widgets", wi, "linkage"]);
      arr(doc, ["views", vi, "widgets", wi, "linkages"]).forEach((___, li) =>
        fix(["views", vi, "widgets", wi, "linkages", li, "linkage"]),
      );
    });
  });

  const walkTree = (nodePath: YamlPath): void => {
    arr(doc, [...nodePath, "children"]).forEach((_, ci) => {
      const p: YamlPath = [...nodePath, "children", ci];
      fix([...p, "linkage"]);
      walkTree(p);
    });
  };
  arr(doc, ["trees"]).forEach((_, ti) => walkTree(["trees", ti, "hierarchy"]));

  const walkJoins = (listPath: YamlPath): void => {
    arr(doc, listPath).forEach((_, ji) => {
      const p: YamlPath = [...listPath, ji];
      fix([...p, "linkage"]);
      walkJoins([...p, "joins"]);
    });
  };
  arr(doc, ["transitiveLinkages"]).forEach((_, ti) =>
    walkJoins(["transitiveLinkages", ti, "joins"]),
  );

  arr(doc, ["dataRules"]).forEach((_, ri) => {
    fix(["dataRules", ri, "linkage"]);
    arr(doc, ["dataRules", ri, "rule", "linkages"]).forEach((__, li) =>
      fix(["dataRules", ri, "rule", "linkages", li, "linkage"]),
    );
  });
  arr(doc, ["actions"]).forEach((_, ai) => fix(["actions", ai, "linkage"]));
  arr(doc, ["mixins"]).forEach((_, mi) => fix(["mixins", mi, "linkage"]));
  arr(doc, ["uiRules"]).forEach((_, ri) =>
    fix(["uiRules", ri, "context", "data", "linkage"]),
  );

  const ex = doc.getNode(["exchangeSettings", "entities"]);
  if (ex && isMap(ex)) {
    for (const pair of ex.items as any[]) {
      const val = pair?.value;
      if (!isMap(val)) continue;
      for (const p of val.items as any[]) {
        const key = p?.key?.value ?? p?.key;
        if (key !== "upsertWith" && key !== "ignoreAttributes") continue;
        const raw = p?.value?.value;
        if (typeof raw !== "string" || !raw.includes(oldId)) continue;
        const next = raw
          .split(",")
          .map((s) => s.trim())
          .map((s) => (s === oldId ? newId : s))
          .join(", ");
        if (next !== raw) {
          doc.set(
            [
              "exchangeSettings",
              "entities",
              String(pair.key?.value ?? pair.key),
              key,
            ],
            next,
          );
          n++;
        }
      }
    }
  }
  return n;
}

// ============ Атрибуты связи ============
export interface NewLinkageAttribute {
  id: string;
  dataType: string;
  name?: string;
  description?: string;
  required?: boolean;
  searchable?: boolean;
  entity?: string;
  constraints?: Array<Record<string, unknown>>;
  template?: string;
  incrementTemplate?: string;
  defaultPrefix?: string;
  sequence?: string;
  comments?: boolean;
}

export function addLinkageAttribute(
  doc: YamlDocument,
  linkageId: string,
  data: NewLinkageAttribute,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  const node: Record<string, unknown> = {
    id: data.id,
    dataType: data.dataType,
  };
  if (data.name) node.name = data.name;
  if (data.description) node.description = data.description;
  const constraints = [...(data.constraints ?? [])];
  if (data.required) constraints.unshift({ kind: "required" });
  if (constraints.length) node.constraints = constraints;
  if (data.entity) node.entity = data.entity;
  if (data.template) node.template = data.template;
  if (data.incrementTemplate) node.incrementTemplate = data.incrementTemplate;
  if (data.defaultPrefix) node.defaultPrefix = data.defaultPrefix;
  if (data.sequence) node.sequence = data.sequence;
  if (data.comments) node.comments = true;
  if (data.searchable === false) node.searchable = false;
  push(doc, [...b, "attributes"], node);
}

export function addLinkageAttributesBatch(
  doc: YamlDocument,
  linkageId: string,
  items: NewLinkageAttribute[],
): number {
  const b = base(doc, linkageId);
  if (!b) return 0;
  const used = new Set(
    arr(doc, [...b, "attributes"])
      .map((a) => a?.id)
      .filter(Boolean),
  );
  let added = 0;
  for (const it of items) {
    const id = uniqueId(it.id.slice(0, 30), used);
    used.add(id);
    addLinkageAttribute(doc, linkageId, { ...it, id });
    added++;
  }
  return added;
}

export function setLinkageAttributeSearchable(
  doc: YamlDocument,
  linkageId: string,
  attrId: string,
  searchable: boolean,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  const list = arr(doc, [...b, "attributes"]);
  const i = list.findIndex((a) => a?.id === attrId);
  if (i < 0) return;
  setOrDelete(
    doc,
    [...b, "attributes", i, "searchable"],
    searchable ? undefined : false,
  );
}

export function normalizeLinkageAttributeIds(
  doc: YamlDocument,
  linkageId: string,
): number {
  const b = base(doc, linkageId);
  if (!b) return 0;
  const total = arr(doc, [...b, "attributes"]).length;
  const seen = new Set<string>();
  let changed = 0;
  for (let i = 0; i < total; i++) {
    const a = arr(doc, [...b, "attributes"])[i];
    if (!a) continue;
    const id = String(a.id ?? "");
    if (/^[A-Za-z][A-Za-z0-9_]{1,29}$/.test(id) && !seen.has(id)) {
      seen.add(id);
      continue;
    }
    const next = suggestId(
      String(a.name ?? "") || id || `attr${i + 1}`,
      "camel",
      seen,
    );
    doc.set([...b, "attributes", i, "id"], next);
    const searching = arr(doc, [...b, "searching"]);
    searching.forEach((s, si) => {
      if (s?.attribute === id)
        doc.set([...b, "searching", si, "attribute"], next);
    });
    arr(doc, [...b, "sorting"]).forEach((r, ri) => {
      arr(doc, [...b, "sorting", ri, "by"]).forEach((x, bi) => {
        if (x?.attribute === id)
          doc.set([...b, "sorting", ri, "by", bi, "attribute"], next);
      });
    });
    seen.add(next);
    changed++;
  }
  return changed;
}

// ============ Сортировка связи ============
export function addLinkageSorting(
  doc: YamlDocument,
  linkageId: string,
): string | null {
  const b = base(doc, linkageId);
  if (!b) return null;
  const rules = arr(doc, [...b, "sorting"]);
  const used = new Set(rules.map((r) => r?.id).filter(Boolean));
  const id = uniqueId(`sort${rules.length + 1}`, used);
  const first = arr(doc, [...b, "attributes"]).find((a) => a?.id)?.id;
  push(doc, [...b, "sorting"], {
    id,
    by: first ? [{ attribute: first, direction: "asc" }] : [],
    createIndex: false,
  });
  return id;
}

export function removeLinkageSorting(
  doc: YamlDocument,
  linkageId: string,
  i: number,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  if (arr(doc, [...b, "sorting"]).length === 1)
    doc.doc.deleteIn([...b, "sorting"] as any);
  else doc.doc.deleteIn([...b, "sorting", i] as any);
}

export function moveLinkageSorting(
  doc: YamlDocument,
  linkageId: string,
  from: number,
  to: number,
): void {
  const b = base(doc, linkageId);
  if (b) moveNode(doc, [...b, "sorting"], from, to);
}

export function updateLinkageSortingField(
  doc: YamlDocument,
  linkageId: string,
  i: number,
  field: string,
  value: unknown,
): void {
  const b = base(doc, linkageId);
  if (b) setOrDelete(doc, [...b, "sorting", i, field], value);
}

export function addLinkageSortingBy(
  doc: YamlDocument,
  linkageId: string,
  i: number,
  attribute: string,
): void {
  const b = base(doc, linkageId);
  if (!b || !attribute) return;
  push(doc, [...b, "sorting", i, "by"], { attribute, direction: "asc" });
}

export function removeLinkageSortingBy(
  doc: YamlDocument,
  linkageId: string,
  i: number,
  bi: number,
): void {
  const b = base(doc, linkageId);
  if (b) doc.doc.deleteIn([...b, "sorting", i, "by", bi] as any);
}

export function updateLinkageSortingByField(
  doc: YamlDocument,
  linkageId: string,
  i: number,
  bi: number,
  field: "attribute" | "direction",
  value: string,
): void {
  const b = base(doc, linkageId);
  if (b) doc.set([...b, "sorting", i, "by", bi, field], value);
}

export function moveLinkageSortingBy(
  doc: YamlDocument,
  linkageId: string,
  i: number,
  from: number,
  to: number,
): void {
  const b = base(doc, linkageId);
  if (b) moveNode(doc, [...b, "sorting", i, "by"], from, to);
}

// ============ Поиск по атрибутам связи ============
export function addLinkageSearching(
  doc: YamlDocument,
  linkageId: string,
  attribute: string,
): void {
  const b = base(doc, linkageId);
  if (!b || !attribute) return;
  const list = arr(doc, [...b, "searching"]);
  if (list.some((s) => s?.attribute === attribute)) return;
  push(doc, [...b, "searching"], { attribute });
  doc.set([...b, "useForSearch"], true);
}

export function removeLinkageSearching(
  doc: YamlDocument,
  linkageId: string,
  i: number,
): void {
  const b = base(doc, linkageId);
  if (!b) return;
  if (arr(doc, [...b, "searching"]).length === 1)
    doc.doc.deleteIn([...b, "searching"] as any);
  else doc.doc.deleteIn([...b, "searching", i] as any);
}

export function autoFillLinkageSearching(
  doc: YamlDocument,
  linkageId: string,
): number {
  const b = base(doc, linkageId);
  if (!b) return 0;
  const used = new Set(arr(doc, [...b, "searching"]).map((s) => s?.attribute));
  const candidates = arr(doc, [...b, "attributes"]).filter(
    (a) =>
      a?.id &&
      a.searchable !== false &&
      !["RQL", "Table", "Array", "Attachment", "Reference"].includes(
        a.dataType,
      ) &&
      !used.has(a.id),
  );
  for (const a of candidates)
    push(doc, [...b, "searching"], { attribute: a.id });
  if (candidates.length) doc.set([...b, "useForSearch"], true);
  return candidates.length;
}

// ============ Валидация ID ============
export function validateLinkageId(id: string): string | null {
  if (!id) return "Идентификатор не может быть пустым";
  if (id.length > 30) return "Не более 30 символов";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
    return "Латинские буквы, цифры и _; начинается с буквы";
  }
  return null;
}

export function isLinkageTypeAllowed(
  dataType: string,
  customKinds: Map<string, string>,
): boolean {
  if (LINKAGE_ATTRIBUTE_TYPES.includes(dataType)) return true;
  const kind = customKinds.get(dataType.toLowerCase());
  return kind === "Enum" || kind === "Workflow";
}

export const isSelfLinkage = (side1: string, side2: string): boolean =>
  side1.toLowerCase() === side2.toLowerCase();

export const isUndirectedApplicable = (type: string): boolean => type === "n_n";

export interface LinkageDraftValidation {
  errors: string[];
  warnings: string[];
}

export function validateLinkageDraft(draft: {
  id: string;
  side1: string;
  side2: string;
  type: LinkageType;
  undirected?: boolean;
  nameFrom: { side1: string; side2: string };
  existingIds: Set<string>;
}): LinkageDraftValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const idErr = validateLinkageId(draft.id);
  if (idErr) errors.push(idErr);
  if (draft.existingIds.has(draft.id))
    errors.push("ID уже используется сущностью или связью");
  if (!draft.side1) errors.push("Не указана сущность стороны 1");
  if (!draft.side2) errors.push("Не указана сущность стороны 2");
  if (!draft.nameFrom.side1.trim())
    errors.push("Не задано название со стороны 1");
  if (!draft.nameFrom.side2.trim())
    errors.push("Не задано название со стороны 2");
  if (draft.undirected && draft.type !== "n_n")
    errors.push("Ненаправленная связь возможна только для N–N");
  const symmetric = isSelfLinkage(draft.side1, draft.side2);
  const directed = !(draft.type === "n_n" && draft.undirected);
  if (
    draft.nameFrom.side1.trim() &&
    draft.nameFrom.side1.trim().toLowerCase() ===
      draft.nameFrom.side2.trim().toLowerCase()
  ) {
    if (symmetric && directed)
      errors.push(
        "У симметричной направленной связи названия сторон должны различаться",
      );
    else if (directed)
      warnings.push(
        "Названия сторон совпадают — направление будет неразличимо в интерфейсе",
      );
  }
  if (symmetric && draft.type === "1_1")
    warnings.push("Симметричная связь 1–1 обычно не имеет смысла");
  return { errors, warnings };
}

export type { LinkageSchema };

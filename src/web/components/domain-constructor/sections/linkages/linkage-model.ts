import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";
import type { DomainSchema, LinkageSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import {
  validateAttribute,
  type AttrValidation,
} from "../entities/attribute-validation";
import { SYSTEM_ATTRIBUTES } from "../entities/entity-utils";

export type LinkageTab =
  | "main"
  | "attributes"
  | "sorting"
  | "searching"
  | "usages"
  | "yaml";

export const LINKAGE_TYPES = [
  {
    value: "1_1",
    label: "1–1",
    hint: "Один к одному",
    glyph: "↔",
    hue: "--ent-blue",
  },
  {
    value: "1_n",
    label: "1–N",
    hint: "Один ко многим",
    glyph: "⇉",
    hue: "--ent-teal",
  },
  {
    value: "n_n",
    label: "N–N",
    hint: "Многие ко многим",
    glyph: "⇄",
    hue: "--ent-violet",
  },
] as const;

export type LinkageType = (typeof LINKAGE_TYPES)[number]["value"];

export const typeMeta = (t: string) =>
  LINKAGE_TYPES.find((x) => x.value === t) ?? LINKAGE_TYPES[1];

/** Типы, допустимые в атрибутах связи (Array/Table/RQL/Automation/Configuration/Variable запрещены). */
export const LINKAGE_ATTRIBUTE_TYPES = [
  "String",
  "Text",
  "Integer",
  "Decimal",
  "Float",
  "Bool",
  "Timestamp",
  "Date",
  "Time",
  "TimestampRange",
  "MAC",
  "IpAddress",
  "CIDR",
  "Uuid",
  "URL",
  "Attachment",
  "Reference",
  "Identifier",
];

/** Системные атрибуты связи, доступные в сортировке. */
export const LINKAGE_SORTING_SYSTEM = [
  { id: "id", name: "Идентификатор связи", dataType: "Uuid" },
  { id: "linkageId", name: "Идентификатор вида связи", dataType: "String" },
  { id: "domainId", name: "Идентификатор домена", dataType: "String" },
  { id: "createdAt", name: "Дата создания", dataType: "Timestamp" },
  { id: "createdBy", name: "Создал", dataType: "Reference" },
  { id: "updatedAt", name: "Дата изменения", dataType: "Timestamp" },
  { id: "updatedBy", name: "Изменил", dataType: "Reference" },
  { id: "version", name: "Версия", dataType: "Integer" },
];

const SYSTEM_IDS = new Set(SYSTEM_ATTRIBUTES.map((a) => a.id));
const FORBIDDEN_SORTING = new Set(["tenantId", "organizationId"]);

export const shortRef = (ref: string): string => {
  const slash = ref.lastIndexOf("/");
  return slash < 0 ? ref : ref.slice(slash + 1);
};

export const isSymmetric = (
  l: Pick<LinkageSchema, "side1" | "side2">,
): boolean =>
  shortRef(l.side1).toLowerCase() === shortRef(l.side2).toLowerCase() &&
  l.side1.toLowerCase() === l.side2.toLowerCase();

/** Симметричная направленная связь требует явного указания стороны в виджетах и действиях. */
export const needsExplicitSide = (l: LinkageSchema): boolean =>
  isSymmetric(l) && !(l.type === "n_n" && l.undirected);

// ============ Публикация ============
export function findPublishedLinkage(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
) {
  const domain = schema.metadata.id.toLowerCase();
  const target = id.toLowerCase();
  return (
    (modelIndex.entityLinkages ?? []).find(
      (l) =>
        l.id.toLowerCase() === target && l.domainId.toLowerCase() === domain,
    ) ?? null
  );
}

export function isLinkagePublished(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
): boolean {
  return !!findPublishedLinkage(schema, modelIndex, id);
}

export const linkageFqid = (schema: DomainSchema, id: string) =>
  `${schema.metadata.id.toLowerCase()}/${id.toLowerCase()}`;

// ============ YAML ============
function serializeNode(doc: YamlDocument, path: YamlPath): string {
  const node = doc.getNode(path) as
    | { clone?: () => unknown }
    | null
    | undefined;
  if (!node) return "";
  try {
    const clone = typeof node.clone === "function" ? node.clone() : node;
    return new Document(clone as never)
      .toString({ lineWidth: 0, indent: 2 })
      .replace(/\s+$/, "");
  } catch {
    try {
      return new Document(doc.get(path) as never)
        .toString({ lineWidth: 0, indent: 2 })
        .replace(/\s+$/, "");
    } catch {
      return "";
    }
  }
}

export function exportLinkageAsYaml(
  doc: YamlDocument,
  linkageId: string,
): string {
  const arr = doc.get(["linkages"]);
  const idx = Array.isArray(arr)
    ? arr.findIndex((l: any) => l?.id === linkageId)
    : -1;
  return idx < 0 ? "" : serializeNode(doc, ["linkages", idx]);
}

export function exportLinkageAttributeAsYaml(
  doc: YamlDocument,
  linkageId: string,
  attrId: string,
): string {
  const arr = doc.get(["linkages"]);
  const li = Array.isArray(arr)
    ? arr.findIndex((l: any) => l?.id === linkageId)
    : -1;
  if (li < 0) return "";
  const attrs = doc.get(["linkages", li, "attributes"]);
  const ai = Array.isArray(attrs)
    ? attrs.findIndex((a: any) => a?.id === attrId)
    : -1;
  return ai < 0 ? "" : serializeNode(doc, ["linkages", li, "attributes", ai]);
}

// ============ Использования ============
export interface LinkageUsage {
  group: string;
  title: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
}

export function findLinkageUsages(
  schema: DomainSchema,
  linkageId: string,
): LinkageUsage[] {
  const out: LinkageUsage[] = [];
  const domain = schema.metadata.id.toLowerCase();
  const fqid = linkageFqid(schema, linkageId);
  const hit = (v: unknown) => {
    const r = String(v ?? "").toLowerCase();
    return r === linkageId.toLowerCase() || r === fqid;
  };

  for (const v of schema.views as any[]) {
    const label = v.label || v.id;
    for (const j of v.source?.joins ?? []) {
      if (hit(j.linkage)) {
        out.push({
          group: "Представления",
          title: label,
          hint: `связанная сущность · join ${j.id}`,
          selectKey: `view:${v.id}`,
          tab: "views",
        });
      }
    }
    const filterUses = v.table?.filter?.linkages?.use ?? [];
    for (const u of filterUses) {
      if (hit(u.linkage)) {
        out.push({
          group: "Представления",
          title: label,
          hint: "фильтрация списка",
          selectKey: `view:${v.id}`,
          tab: "views",
        });
      }
    }
    for (const f of Array.isArray(v.table?.filter) ? v.table.filter : []) {
      for (const u of f?.linkages?.use ?? []) {
        if (hit(u.linkage)) {
          out.push({
            group: "Представления",
            title: label,
            hint: `фильтр дерева · ${f.entity}`,
            selectKey: `view:${v.id}`,
            tab: "views",
          });
        }
      }
    }
    for (const w of v.widgets ?? []) {
      if (w.type === "linkage" && hit(w.linkage)) {
        out.push({
          group: "Виджеты",
          title: `${label} · ${w.id}`,
          hint: "виджет связи",
          selectKey: `view:${v.id}/widget:${w.id}`,
          tab: "views",
        });
      }
      if (w.type === "conversation" && hit(w.linkage)) {
        out.push({
          group: "Виджеты",
          title: `${label} · ${w.id}`,
          hint: "переписки",
          selectKey: `view:${v.id}/widget:${w.id}`,
          tab: "views",
        });
      }
      for (const l of w.linkages ?? []) {
        if (hit(l.linkage)) {
          out.push({
            group: "Виджеты",
            title: `${label} · ${w.id}`,
            hint: "группировка связанных",
            selectKey: `view:${v.id}/widget:${w.id}`,
            tab: "views",
          });
        }
      }
    }
  }

  const walkTree = (node: any, treeId: string, path: string) => {
    for (const [i, c] of (node?.children ?? []).entries()) {
      const p = `${path}/${c.entity || i}`;
      if (hit(c.linkage)) {
        out.push({
          group: "Деревья",
          title: treeId,
          hint: p,
          selectKey: `tree:${treeId}`,
          tab: "trees",
        });
      }
      walkTree(c, treeId, p);
    }
  };
  for (const t of schema.trees)
    walkTree(t.hierarchy, t.id, shortRef(t.hierarchy?.entity ?? ""));

  const walkJoins = (joins: any[], owner: string, path: string) => {
    for (const j of joins ?? []) {
      const p = path ? `${path}/${j.id}` : j.id;
      if (hit(j.linkage)) {
        out.push({
          group: "Транзитивные связи",
          title: owner,
          hint: p,
          selectKey: `transitive:${owner}`,
          tab: "transitiveLinkages",
        });
      }
      walkJoins(j.joins ?? [], owner, p);
    }
  };
  for (const t of schema.transitiveLinkages) walkJoins(t.joins, t.id, "");

  for (const r of schema.dataRules as any[]) {
    if (r.target === "linkage" && hit(r.linkage)) {
      out.push({
        group: "Правила данных",
        title: r.name || r.id,
        hint: r.rule?.effect,
        selectKey: `dataRule:${r.id}`,
        tab: "dataRules",
      });
    }
    for (const l of r.rule?.linkages ?? []) {
      if (hit(l.linkage)) {
        out.push({
          group: "Правила данных",
          title: r.name || r.id,
          hint: "правило на связь",
          selectKey: `dataRule:${r.id}`,
          tab: "dataRules",
        });
      }
    }
  }

  for (const a of schema.actions as any[]) {
    if (hit(a.linkage)) {
      out.push({
        group: "Действия",
        title: a.name || a.id,
        hint: a.type,
        selectKey: `action:${a.id}`,
        tab: "actions",
      });
    }
  }

  for (const m of schema.mixins as any[]) {
    if (m.type === "linkage" && hit(m.linkage)) {
      out.push({
        group: "Примеси",
        title: m.name || m.id,
        hint: "примесь на основе связи",
        selectKey: `mixin:${m.id}`,
        tab: "mixins",
      });
    }
  }

  for (const r of schema.uiRules as any[]) {
    if (hit((r as any).context?.data?.linkage)) {
      out.push({
        group: "UI-правила",
        title: r.name || r.id,
        hint: "контекст данных",
        selectKey: `uiRule:${r.id}`,
        tab: "uiRules",
      });
    }
  }

  const ex = (schema.exchangeSettings?.entities ?? {}) as Record<string, any>;
  for (const [entityId, cfg] of Object.entries(ex)) {
    const tokens = String(cfg?.upsertWith ?? "")
      .split(",")
      .map((s) => s.trim());
    if (tokens.some((t) => t === linkageId)) {
      out.push({
        group: "Обмен данными",
        title: entityId,
        hint: "upsertWith",
        tab: "exchangeSettings",
      });
    }
  }

  return out;
}

export function groupUsages(
  usages: LinkageUsage[],
): Array<[string, LinkageUsage[]]> {
  const map = new Map<string, LinkageUsage[]>();
  for (const u of usages) {
    const arr = map.get(u.group);
    if (arr) arr.push(u);
    else map.set(u.group, [u]);
  }
  return [...map.entries()];
}

// ============ Валидация ============
export interface LinkageIssue {
  severity: "error" | "warning";
  message: string;
  tab: LinkageTab;
}

export interface LinkageValidation {
  issues: LinkageIssue[];
  errors: number;
  warnings: number;
  byTab: Record<string, number>;
}

const emptyByTab = (): Record<string, number> => ({
  main: 0,
  attributes: 0,
  sorting: 0,
  searching: 0,
  usages: 0,
  yaml: 0,
});

export function validateLinkage(
  schema: DomainSchema,
  linkage: LinkageSchema,
): LinkageValidation {
  const issues: LinkageIssue[] = [];
  const byTab = emptyByTab();
  const add = (
    severity: LinkageIssue["severity"],
    message: string,
    tab: LinkageTab,
  ) => {
    issues.push({ severity, message, tab });
    byTab[tab] += 1;
  };

  const id = linkage.id ?? "";
  if (!id) add("error", "Не задан ID связи", "main");
  else {
    if (id.length > 30) add("error", "ID связи: не более 30 символов", "main");
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) {
      add("error", "ID связи: латиница, цифры и _, начинается с буквы", "main");
    }
    if (schema.entities.some((e) => e.id.toLowerCase() === id.toLowerCase())) {
      add(
        "error",
        `ID «${id}» уже занят сущностью — ID сущностей и связей должны быть уникальны`,
        "main",
      );
    }
    if (
      schema.linkages.filter((l) => l.id.toLowerCase() === id.toLowerCase())
        .length > 1
    ) {
      add("error", `Дубликат ID связи «${id}»`, "main");
    }
  }

  const entityExists = (ref: string): boolean => {
    if (!ref) return false;
    if (ref.includes("/")) return true;
    return schema.entities.some(
      (e) => e.id.toLowerCase() === ref.toLowerCase(),
    );
  };
  if (!linkage.side1) add("error", "Не указана сущность стороны 1", "main");
  else if (!entityExists(linkage.side1))
    add("error", `Сущность «${linkage.side1}» не найдена в домене`, "main");
  if (!linkage.side2) add("error", "Не указана сущность стороны 2", "main");
  else if (!entityExists(linkage.side2))
    add("error", `Сущность «${linkage.side2}» не найдена в домене`, "main");

  if (!["1_1", "1_n", "n_n"].includes(linkage.type))
    add("error", "Некорректный тип связи", "main");
  if (linkage.undirected && linkage.type !== "n_n") {
    add("error", "Ненаправленная связь возможна только для типа N–N", "main");
  }

  const n1 = (linkage.nameFrom?.side1 ?? "").trim();
  const n2 = (linkage.nameFrom?.side2 ?? "").trim();
  if (!n1)
    add(
      "error",
      "Не задано название связи со стороны 1 (nameFrom.side1)",
      "main",
    );
  if (!n2)
    add(
      "error",
      "Не задано название связи со стороны 2 (nameFrom.side2)",
      "main",
    );
  if (n1 && n2 && n1.toLowerCase() === n2.toLowerCase()) {
    if (needsExplicitSide(linkage)) {
      add(
        "error",
        "У симметричной направленной связи названия сторон должны различаться",
        "main",
      );
    } else if (!(linkage.type === "n_n" && linkage.undirected)) {
      add(
        "warning",
        "Названия сторон совпадают — в интерфейсе будет сложно понять направление",
        "main",
      );
    }
  }
  if (isSymmetric(linkage) && linkage.type === "1_1") {
    add("warning", "Симметричная связь 1–1 обычно не имеет смысла", "main");
  }

  // ---- атрибуты ----
  const attrs = linkage.attributes ?? [];
  const attrIds = attrs.map((a) => a.id);
  for (const a of attrs) {
    const v = validateAttribute(a, { allIds: attrIds, schema });
    for (const e of v.errors)
      add("error", `Атрибут «${a.id}»: ${e.message}`, "attributes");
    for (const w of v.warnings)
      add("warning", `Атрибут «${a.id}»: ${w.message}`, "attributes");
    if (SYSTEM_IDS.has(a.id))
      add("error", `Атрибут «${a.id}»: системный ID запрещён`, "attributes");
    const builtin = LINKAGE_ATTRIBUTE_TYPES.includes(a.dataType);
    const custom = schema.dataTypes.find(
      (d) => d.id.toLowerCase() === String(a.dataType).toLowerCase(),
    );
    if (
      !builtin &&
      !(custom && (custom.kind === "Enum" || custom.kind === "Workflow"))
    ) {
      add(
        "error",
        `Атрибут «${a.id}»: тип ${a.dataType} недоступен в атрибутах связи`,
        "attributes",
      );
    }
  }

  // ---- сортировка ----
  const rules = linkage.sorting ?? [];
  const ruleIds = new Set<string>();
  const known = new Set([
    ...attrIds,
    ...LINKAGE_SORTING_SYSTEM.map((s) => s.id),
  ]);
  for (const r of rules) {
    if (!r.id) add("error", "Правило сортировки без ID", "sorting");
    else if (!/^[A-Za-z][A-Za-z0-9_]{0,29}$/.test(r.id)) {
      add("error", `Правило «${r.id}»: некорректный ID`, "sorting");
    }
    if (ruleIds.has(r.id))
      add("error", `Дубликат ID правила сортировки «${r.id}»`, "sorting");
    ruleIds.add(r.id);
    if (!r.by?.length)
      add("error", `Правило «${r.id}»: пустой список атрибутов`, "sorting");
    const seen = new Set<string>();
    for (const b of r.by ?? []) {
      const short = b.attribute.includes(".")
        ? b.attribute.split(".").pop()!
        : b.attribute;
      if (!b.attribute)
        add("error", `Правило «${r.id}»: не выбран атрибут`, "sorting");
      else if (FORBIDDEN_SORTING.has(short)) {
        add(
          "error",
          `Правило «${r.id}»: атрибут ${short} нельзя использовать в сортировке`,
          "sorting",
        );
      } else if (!known.has(short)) {
        add(
          "error",
          `Правило «${r.id}»: атрибут ${b.attribute} не найден`,
          "sorting",
        );
      }
      if (seen.has(b.attribute))
        add(
          "error",
          `Правило «${r.id}»: атрибут ${b.attribute} указан дважды`,
          "sorting",
        );
      seen.add(b.attribute);
      const attr = attrs.find((a) => a.id === short);
      if (attr && ["RQL", "Table", "Array"].includes(attr.dataType)) {
        add(
          "error",
          `Правило «${r.id}»: тип ${attr.dataType} не поддерживает сортировку`,
          "sorting",
        );
      }
    }
  }

  // ---- поиск ----
  const searching = linkage.searching ?? [];
  if (searching.length && !attrs.length) {
    add(
      "error",
      "Поиск по атрибутам задан, но у связи нет атрибутов",
      "searching",
    );
  }
  const seenSearch = new Set<string>();
  for (const s of searching) {
    const short = s.attribute.includes(".")
      ? s.attribute.split(".").pop()!
      : s.attribute;
    if (!s.attribute) add("error", "Не выбран атрибут для поиска", "searching");
    else if (!attrIds.includes(short)) {
      add(
        "error",
        `Атрибут ${s.attribute} не найден среди атрибутов связи`,
        "searching",
      );
    } else {
      const attr = attrs.find((a) => a.id === short)!;
      if (attr.searchable === false) {
        add(
          "warning",
          `Атрибут «${short}» отмечен как недоступный для поиска`,
          "searching",
        );
      }
      if (["RQL", "Table", "Array", "Attachment"].includes(attr.dataType)) {
        add(
          "warning",
          `Атрибут «${short}» типа ${attr.dataType} может не поддерживать поиск`,
          "searching",
        );
      }
    }
    if (seenSearch.has(short))
      add("error", `Атрибут ${short} указан в поиске дважды`, "searching");
    seenSearch.add(short);
  }
  if (searching.length && !linkage.useForSearch) {
    add(
      "warning",
      "Атрибуты поиска заданы, но связь не участвует в поиске (useForSearch)",
      "searching",
    );
  }

  return {
    issues,
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
    byTab,
  };
}

export function validateLinkageAttributes(
  linkage: LinkageSchema,
  schema: DomainSchema,
): Map<string, AttrValidation> {
  const attrs = linkage.attributes ?? [];
  const allIds = attrs.map((a) => a.id);
  const out = new Map<string, AttrValidation>();
  for (const a of attrs) {
    const v = validateAttribute(a, { allIds, schema });
    const builtin = LINKAGE_ATTRIBUTE_TYPES.includes(a.dataType);
    const custom = schema.dataTypes.find(
      (d) => d.id.toLowerCase() === String(a.dataType).toLowerCase(),
    );
    if (
      !builtin &&
      !(custom && (custom.kind === "Enum" || custom.kind === "Workflow"))
    ) {
      v.errors.push({
        severity: "error",
        message: `Тип ${a.dataType} недоступен в атрибутах связи`,
        tab: "main",
      });
    }
    if (SYSTEM_IDS.has(a.id)) {
      v.errors.push({
        severity: "error",
        message: "Системный ID запрещён",
        tab: "main",
      });
    }
    out.set(a.id, v);
  }
  return out;
}

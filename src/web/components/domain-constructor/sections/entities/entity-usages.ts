import type { DomainSchema } from "../../types";

export interface EntityUsage {
  group: string;
  label: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
}

const norm = (s: unknown) => String(s ?? "").toLowerCase();

export function findEntityUsages(
  schema: DomainSchema,
  entityId: string,
): EntityUsage[] {
  const out: EntityUsage[] = [];
  const domainId = norm(schema.metadata.id);
  const fqid = `${domainId}/${norm(entityId)}`;
  const isRef = (v: unknown) => {
    const r = norm(v);
    return r === norm(entityId) || r === fqid;
  };

  for (const l of schema.linkages) {
    if (isRef(l.side1) || isRef(l.side2)) {
      out.push({
        group: "Связи",
        label: l.name || l.id,
        hint: `${l.side1} → ${l.side2}`,
        selectKey: `linkage:${l.id}`,
        tab: "linkages",
      });
    }
  }
  for (const e of schema.entities) {
    if (e.id !== entityId && isRef(e.inherits)) {
      out.push({
        group: "Наследование",
        label: e.name || e.id,
        hint: "наследует эту сущность",
        selectKey: `entity:${e.id}`,
        tab: "entities",
      });
    }
    for (const a of e.attributes) {
      if (a.dataType === "Reference" && isRef(a.entity)) {
        out.push({
          group: "Атрибуты",
          label: `${e.id}.${a.id}`,
          hint: "Reference",
          selectKey: `entity:${e.id}/attribute:${a.id}`,
          tab: "entities",
        });
      }
      if (
        a.dataType === "Array" &&
        a.item?.dataType === "Reference" &&
        isRef(a.item.entity)
      ) {
        out.push({
          group: "Атрибуты",
          label: `${e.id}.${a.id}`,
          hint: "массив ссылок",
          selectKey: `entity:${e.id}/attribute:${a.id}`,
          tab: "entities",
        });
      }
    }
  }
  for (const dt of schema.dataTypes) {
    for (const a of dt.attributes ?? []) {
      if (a.dataType === "Reference" && isRef(a.entity)) {
        out.push({
          group: "Таблицы",
          label: `${dt.id}.${a.id}`,
          hint: "колонка-ссылка",
          selectKey: `dataType:${dt.id}`,
          tab: "dataTypes",
        });
      }
    }
  }
  for (const v of schema.views as any[]) {
    if (v.type === "entity" && isRef(v.entity)) {
      out.push({
        group: "Представления",
        label: v.label || v.id,
        hint: "карточка объекта",
        selectKey: `view:${v.id}`,
        tab: "views",
      });
    }
    if (
      (v.type === "list" || v.type === "tabs_list") &&
      isRef(v.source?.entity)
    ) {
      out.push({
        group: "Представления",
        label: v.label || v.id,
        hint: "список объектов",
        selectKey: `view:${v.id}`,
        tab: "views",
      });
    }
  }
  for (const r of schema.dataRules as any[]) {
    if (isRef(r.entity)) {
      out.push({
        group: "Правила данных",
        label: r.name || r.id,
        hint: r.effect,
        selectKey: `dataRule:${r.id}`,
        tab: "dataRules",
      });
    }
  }
  for (const a of schema.actions as any[]) {
    if (
      isRef(a.entity) ||
      (a.bulkSettings ?? []).some((b: any) => isRef(b.entity))
    ) {
      out.push({
        group: "Действия",
        label: a.name || a.id,
        hint: a.type,
        selectKey: `action:${a.id}`,
        tab: "actions",
      });
    }
  }
  const exchange = (schema.exchangeSettings?.entities ?? {}) as Record<
    string,
    unknown
  >;
  if (Object.keys(exchange).some((k) => norm(k) === norm(entityId))) {
    out.push({
      group: "Обмен данными",
      label: entityId,
      hint: "настройки импорта/экспорта",
      tab: "exchangeSettings",
    });
  }
  return out;
}

export function groupUsages(usages: EntityUsage[]): Array<[string, EntityUsage[]]> {
  const map = new Map<string, EntityUsage[]>();
  for (const u of usages) {
    const arr = map.get(u.group);
    if (arr) arr.push(u);
    else map.set(u.group, [u]);
  }
  return [...map.entries()];
}
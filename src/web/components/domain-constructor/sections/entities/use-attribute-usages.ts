import { useMemo } from "react";
import type { DomainSchema } from "../../types";

export interface AttrUsage {
  group: string;
  title: string;
  hint?: string;
  selectKey?: string;
  tab?: string;
}

const norm = (s: unknown) => String(s ?? "").toLowerCase();

/** Ссылка на атрибут: короткий ID, Entity.attr или domain/Entity.attr. */
function isAttr(
  ref: unknown,
  attrId: string,
  ownerId: string,
  domainId: string,
): boolean {
  const r = norm(ref);
  if (!r) return false;
  const a = norm(attrId);
  const o = norm(ownerId);
  const d = norm(domainId);
  return (
    r === a ||
    r === `${o}.${a}` ||
    r === `${d}/${o}.${a}` ||
    r.endsWith(`/${o}.${a}`)
  );
}

export function findAttributeUsages(
  schema: DomainSchema,
  entityId: string,
  attrId: string,
): AttrUsage[] {
  const out: AttrUsage[] = [];
  const domainId = schema.metadata.id;
  const entity = schema.entities.find((e) => e.id === entityId);
  const own = (ref: unknown) => isAttr(ref, attrId, entityId, domainId);

  // ---- сама сущность ----
  if (entity) {
    if (
      typeof entity.label === "string" &&
      entity.label.includes(`{${attrId}}`)
    ) {
      out.push({
        group: "Сущность",
        title: "Шаблон названия объекта",
        hint: entity.label,
        selectKey: `entity:${entityId}`,
        tab: "entities",
      });
    }
    if ((entity.projection ?? []).some((p) => own(p.attribute))) {
      out.push({
        group: "Сущность",
        title: "Проекция",
        hint: "Подгружается по ссылке",
        selectKey: `entity:${entityId}`,
        tab: "entities",
      });
    }
    if ((entity.searching ?? []).some((p) => own(p.attribute))) {
      out.push({
        group: "Сущность",
        title: "Сквозной поиск",
        selectKey: `entity:${entityId}`,
        tab: "entities",
      });
    }
    (entity.sorting ?? []).forEach((s) => {
      if ((s.by ?? []).some((b) => own(b.attribute))) {
        out.push({
          group: "Сущность",
          title: `Правило сортировки «${s.name || s.id}»`,
          selectKey: `entity:${entityId}/sorting:${s.id}`,
          tab: "entities",
        });
      }
    });
    (entity.attributes ?? []).forEach((a) => {
      (a.prefixRules ?? []).forEach((r) => {
        if (own(r.attribute)) {
          out.push({
            group: "Идентификатор",
            title: `Префикс в «${a.id}»`,
            hint: "атрибут сравнения",
            selectKey: `entity:${entityId}/attribute:${a.id}`,
            tab: "entities",
          });
        }
        if (
          norm(r.source?.entity) === norm(entityId) &&
          (own(r.source?.key) || own(r.source?.value))
        ) {
          out.push({
            group: "Идентификатор",
            title: `Префикс в «${a.id}»`,
            hint: "справочник префиксов",
            selectKey: `entity:${entityId}/attribute:${a.id}`,
            tab: "entities",
          });
        }
      });
    });
  }

  // ---- представления ----
  for (const view of schema.views as any[]) {
    const owner = view.type === "entity" ? view.entity : view.source?.entity;
    const ownerMatch = norm(owner) === norm(entityId);
    const ref = (v: unknown) =>
      ownerMatch
        ? isAttr(v, attrId, owner, domainId)
        : norm(v).endsWith(`${norm(entityId)}.${norm(attrId)}`);
    if (!ownerMatch && view.type !== "entity" && view.type !== "list") continue;

    for (const w of view.widgets ?? []) {
      if (w.type === "attribute" && ref(w.attribute)) {
        out.push({
          group: "Интерфейс",
          title: `Виджет «${w.id}»`,
          hint: `представление ${view.id}`,
          selectKey: `view:${view.id}/widget:${w.id}`,
          tab: "views",
        });
      }
    }
    for (const c of view.table?.columns ?? []) {
      if (c && "attribute" in c && !c.join && ref(c.attribute)) {
        out.push({
          group: "Интерфейс",
          title: `Столбец «${c.id}»`,
          hint: `список ${view.id}`,
          selectKey: `view:${view.id}`,
          tab: "views",
        });
      }
    }
    const fa = view.table?.filter?.attributes;
    if (
      fa?.type === "specific" &&
      (fa.use ?? []).some((u: any) => ref(u.attribute))
    ) {
      out.push({
        group: "Интерфейс",
        title: "Фильтрация списка",
        hint: view.id,
        selectKey: `view:${view.id}`,
        tab: "views",
      });
    }
    for (const card of view.views ?? []) {
      for (const c of card.components ?? []) {
        if (c && typeof c === "object" && "widget" in c) continue;
      }
    }
  }

  // ---- правила данных ----
  for (const rule of schema.dataRules as any[]) {
    if (
      rule.target === "entity" &&
      norm(rule.entity) === norm(entityId) &&
      (rule.attributes ?? []).some((a: any) => own(a.attribute))
    ) {
      out.push({
        group: "Правила данных",
        title: `${rule.name || rule.id}`,
        hint: rule.effect,
        selectKey: `dataRule:${rule.id}`,
        tab: "dataRules",
      });
    }
    if (
      rule.target === "entityAttribute" &&
      norm(rule.entity) === norm(entityId) &&
      own(rule.attribute)
    ) {
      out.push({
        group: "Правила данных",
        title: `${rule.name || rule.id}`,
        hint: "правило на таблицу/массив",
        selectKey: `dataRule:${rule.id}`,
        tab: "dataRules",
      });
    }
  }

  // ---- действия ----
  for (const action of schema.actions as any[]) {
    if (norm(action.entity) !== norm(entityId)) continue;
    const hit =
      own(action.attribute) ||
      (action.values ?? []).some((v: any) => own(v.attribute)) ||
      (action.attributes?.use ?? []).some((v: any) => own(v.attribute));
    if (hit) {
      out.push({
        group: "Действия",
        title: action.name || action.id,
        hint: action.type,
        selectKey: `action:${action.id}`,
        tab: "actions",
      });
    }
  }

  return out;
}

export function useAttributeUsages(
  schema: DomainSchema,
  entityId: string,
  attrId: string | null,
) {
  return useMemo(
    () => (attrId ? findAttributeUsages(schema, entityId, attrId) : []),
    [schema, entityId, attrId],
  );
}

export function useUsageCounts(
  schema: DomainSchema,
  entityId: string,
): Map<string, number> {
  return useMemo(() => {
    const entity = schema.entities.find((e) => e.id === entityId);
    const map = new Map<string, number>();
    for (const a of entity?.attributes ?? []) {
      map.set(a.id, findAttributeUsages(schema, entityId, a.id).length);
    }
    return map;
  }, [schema, entityId]);
}

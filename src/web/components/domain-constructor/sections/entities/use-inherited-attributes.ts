import { useMemo } from "react";
import { useEditorStore } from "../../store/editor-store";
import type { AttributeSchema, EntitySchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import { diffAttributes, type DiffField } from "./attribute-diff";

export interface ParentLink {
  fqid: string;
  id: string;
  name: string;
  /** Сущность описана в текущем черновике схемы. */
  local: boolean;
  source: "draft" | "model";
  attributes: AttributeSchema[];
}

export interface InheritedAttribute {
  attr: AttributeSchema;
  from: string;
  fromName: string;
  origin: "inherited" | "mixin";
}

export interface ParentAttrInfo {
  attr: AttributeSchema;
  from: string;
  fromName: string;
}

export interface AttributeOverride {
  own: AttributeSchema;
  parent: AttributeSchema;
  from: string;
  fromName: string;
  fields: DiffField[];
}

const asAttr = (raw: any): AttributeSchema => ({
  path: [],
  id: String(raw?.id ?? ""),
  name: typeof raw?.name === "string" ? raw.name : undefined,
  description:
    typeof raw?.description === "string" ? raw.description : undefined,
  dataType: raw?.dataType ?? "String",
  constraints: Array.isArray(raw?.constraints) ? raw.constraints : undefined,
  readonly: raw?.readonly === true ? true : undefined,
  entity: typeof raw?.entity === "string" ? raw.entity : undefined,
  item: raw?.item && typeof raw.item === "object" ? raw.item : undefined,
  calculation:
    raw?.calculation && typeof raw.calculation === "object"
      ? raw.calculation
      : undefined,
  comments: raw?.comments === true ? true : undefined,
  sequence: typeof raw?.sequence === "string" ? raw.sequence : undefined,
  template: typeof raw?.template === "string" ? raw.template : undefined,
  segment: Array.isArray(raw?.segmentation ?? raw?.segment)
    ? (raw.segmentation ?? raw.segment)
        .map((s: any) => (s && typeof s === "object" ? s.segment : s))
        .filter((s: any) => typeof s === "string" && s)
    : undefined,
  defaultPrefix:
    typeof raw?.defaultPrefix === "string" ? raw.defaultPrefix : undefined,
  prefixRules: Array.isArray(raw?.prefixRules) ? raw.prefixRules : undefined,
  incrementTemplate:
    typeof raw?.incrementTemplate === "string"
      ? raw.incrementTemplate
      : undefined,
  searchable: typeof raw?.searchable === "boolean" ? raw.searchable : undefined,
  inheritedFrom:
    typeof raw?.inheritedFrom === "string" ? raw.inheritedFrom : undefined,
});

/**
 * Цепочка родителей: сначала ищем сущность в текущем черновике схемы (самые свежие
 * данные), затем в опубликованной модели инсталляции. Так дифф работает и для
 * ещё не опубликованных родителей.
 */
export function useParentChain(
  entity: EntitySchema,
  modelIndex: ModelIndexLike,
): ParentLink[] {
  const schema = useEditorStore((s) => s.schema);
  return useMemo(() => {
    const domainId = schema.metadata.id.toLowerCase();
    const out: ParentLink[] = [];
    const visited = new Set<string>();
    let ref: string | null | undefined = entity.inherits;

    for (let depth = 0; depth < 12 && ref; depth++) {
      const fqid = ref.includes("/")
        ? ref.toLowerCase()
        : `${domainId}/${ref.toLowerCase()}`;
      if (visited.has(fqid)) break;
      visited.add(fqid);
      const localId = fqid.split("/").slice(1).join("/");
      const draft: EntitySchema | undefined = fqid.startsWith(`${domainId}/`)
        ? schema.entities.find((e) => e.id.toLowerCase() === localId)
        : undefined;

      if (draft) {
        out.push({
          fqid,
          id: draft.id,
          name: draft.name || draft.id,
          local: true,
          source: "draft",
          attributes: draft.attributes,
        });
        ref = draft.inherits;
        continue;
      }

      const model = modelIndex.entitiesByFqid?.[fqid] as
        | {
            id?: string;
            name?: string;
            attributes?: any[];
            inherits?: string | null;
          }
        | undefined;
      if (!model) break;
      out.push({
        fqid,
        id: model.id ?? localId,
        name: model.name || model.id || localId,
        local: false,
        source: "model",
        attributes: (model.attributes ?? []).filter((a) => a?.id).map(asAttr),
      });
      ref = model.inherits;
    }
    return out;
  }, [entity.inherits, schema, modelIndex]);
}

/** Все атрибуты родителей (первое объявление по цепочке выигрывает). */
export function useParentAttributeIndex(
  entity: EntitySchema,
  modelIndex: ModelIndexLike,
): Map<string, ParentAttrInfo> {
  const chain = useParentChain(entity, modelIndex);
  const schema = useEditorStore((s) => s.schema);
  return useMemo(() => {
    const map = new Map<string, ParentAttrInfo>();
    for (const link of chain) {
      for (const attr of link.attributes) {
        if (!attr.id || map.has(attr.id)) continue;
        map.set(attr.id, { attr, from: link.fqid, fromName: link.name });
      }
    }
    // Примеси типа linkage подмешивают атрибуты сущности-источника.
    const fqid = `${schema.metadata.id.toLowerCase()}/${entity.id.toLowerCase()}`;
    const mixins = (modelIndex.mixinsByEntityFqid?.[fqid] ?? []) as any[];
    for (const m of mixins) {
      if (m?.type !== "linkage" || !m.sourceEntityFqid) continue;
      const srcFqid = String(m.sourceEntityFqid).toLowerCase();
      const localId = srcFqid.split("/").slice(1).join("/");
      const draft = srcFqid.startsWith(`${schema.metadata.id.toLowerCase()}/`)
        ? schema.entities.find((e) => e.id.toLowerCase() === localId)
        : undefined;
      const raw =
        draft?.attributes ??
        (modelIndex.entitiesByFqid?.[srcFqid] as any)?.attributes ??
        [];
      for (const r of raw) {
        const attr = draft ? (r as AttributeSchema) : asAttr(r);
        if (!attr.id || map.has(attr.id)) continue;
        map.set(attr.id, {
          attr,
          from: String(m.id ?? srcFqid),
          fromName: String(m.id ?? localId),
        });
      }
    }
    return map;
  }, [chain, entity.id, schema, modelIndex]);
}

/** Унаследованные атрибуты, которые НЕ переопределены в текущей сущности. */
export function useInheritedAttributes(
  entity: EntitySchema,
  modelIndex: ModelIndexLike,
): InheritedAttribute[] {
  const index = useParentAttributeIndex(entity, modelIndex);
  return useMemo(() => {
    const own = new Set(entity.attributes.map((a) => a.id));
    const out: InheritedAttribute[] = [];
    for (const [id, info] of index) {
      if (own.has(id)) continue;
      out.push({
        attr: info.attr,
        from: info.from,
        fromName: info.fromName,
        origin: info.from.includes("/") ? "inherited" : "mixin",
      });
    }
    return out;
  }, [index, entity.attributes]);
}

/** Собственные атрибуты, перекрывающие родительские: с готовым диффом. */
export function useAttributeOverrides(
  entity: EntitySchema,
  modelIndex: ModelIndexLike,
): Map<string, AttributeOverride> {
  const index = useParentAttributeIndex(entity, modelIndex);
  return useMemo(() => {
    const map = new Map<string, AttributeOverride>();
    for (const own of entity.attributes) {
      const info = index.get(own.id);
      if (!info) continue;
      map.set(own.id, {
        own,
        parent: info.attr,
        from: info.from,
        fromName: info.fromName,
        fields: diffAttributes(own, info.attr),
      });
    }
    return map;
  }, [index, entity.attributes]);
}

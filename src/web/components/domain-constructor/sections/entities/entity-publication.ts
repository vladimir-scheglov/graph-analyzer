import type { DomainSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";

export const entityFqid = (schema: DomainSchema, id: string) =>
  `${schema.metadata.id.toLowerCase()}/${id.toLowerCase()}`;

/** Сущность присутствует в опубликованной модели инсталляции. */
export function isEntityInModel(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
): boolean {
  return !!modelIndex.entitiesByFqid?.[entityFqid(schema, id)];
}

/**
 * «Опубликована» — только если домен опубликован И сущность есть в модели.
 * Новая сущность в опубликованном домене — черновик, а не опубликованная.
 */
export function isEntityPublished(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  id: string,
  domainPublished: boolean,
): boolean {
  return domainPublished && isEntityInModel(schema, modelIndex, id);
}

export interface EntityRefInfo {
  id: string;
  domain: string;
  fqid: string;
  local: boolean;
}

export function resolveEntityRef(
  schema: DomainSchema,
  ref: string,
): EntityRefInfo {
  const domainId = schema.metadata.id.toLowerCase();
  const slash = ref.indexOf("/");
  const domain = slash < 0 ? domainId : ref.slice(0, slash).toLowerCase();
  const id = slash < 0 ? ref : ref.slice(slash + 1);
  return {
    id,
    domain,
    fqid: `${domain}/${id.toLowerCase()}`,
    local: domain === domainId,
  };
}

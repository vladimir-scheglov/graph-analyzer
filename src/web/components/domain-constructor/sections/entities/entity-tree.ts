import type { DomainSchema, EntitySchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";

export interface EntityTreeNode {
  /** Уникальный ключ узла = FQID в нижнем регистре. */
  key: string;
  id: string;
  fqid: string;
  name: string;
  domain: string;
  /** Сущность другого домена — только для справки, выбрать нельзя. */
  external: boolean;
  /** Ссылка есть, а сущности нет ни в схеме, ни в модели. */
  missing: boolean;
  /** Обнаружен цикл наследования — узел поднят в корень. */
  circular: boolean;
  entity: EntitySchema | null;
  children: EntityTreeNode[];
  depth: number;
}

export interface EntityTree {
  roots: EntityTreeNode[];
  byKey: Map<string, EntityTreeNode>;
  parentOf: Map<string, string | null>;
  /** lowercased entity.id → key (только сущности текущего домена). */
  keyOfEntity: Map<string, string>;
}

const shortOf = (fqid: string) => fqid.split("/").slice(1).join("/") || fqid;

export function buildEntityTree(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
): EntityTree {
  const domainId = schema.metadata.id.toLowerCase();
  const byKey = new Map<string, EntityTreeNode>();
  const keyOfEntity = new Map<string, string>();
  const parentOf = new Map<string, string | null>();
  const locals: EntityTreeNode[] = [];

  const modelOf = (fqid: string) =>
    modelIndex.entitiesByFqid?.[fqid] as { name?: string } | undefined;

  const makeExternal = (fqid: string): EntityTreeNode => {
    const existing = byKey.get(fqid);
    if (existing) return existing;
    const model = modelOf(fqid);
    const node: EntityTreeNode = {
      key: fqid,
      id: shortOf(fqid),
      fqid,
      name: model?.name || shortOf(fqid),
      domain: fqid.split("/")[0] ?? domainId,
      external: true,
      missing: !model,
      circular: false,
      entity: null,
      children: [],
      depth: 0,
    };
    byKey.set(fqid, node);
    parentOf.set(fqid, null);
    return node;
  };

  // 1. Узлы сущностей текущего домена
  for (const e of schema.entities) {
    const fqid = `${domainId}/${e.id.toLowerCase()}`;
    if (byKey.has(fqid)) continue;
    const node: EntityTreeNode = {
      key: fqid,
      id: e.id,
      fqid,
      name: e.name || e.id,
      domain: domainId,
      external: false,
      missing: false,
      circular: false,
      entity: e,
      children: [],
      depth: 0,
    };
    byKey.set(fqid, node);
    keyOfEntity.set(e.id.toLowerCase(), fqid);
    parentOf.set(fqid, null);
    locals.push(node);
  }

  // 2. Сырая карта родителей (без разрешения циклов)
  const raw = new Map<string, string | null>();
  for (const node of locals) {
    const ref = node.entity?.inherits;
    if (!ref) {
      raw.set(node.key, null);
      continue;
    }
    const pfqid = ref.includes("/")
      ? ref.toLowerCase()
      : `${domainId}/${ref.toLowerCase()}`;
    if (!byKey.has(pfqid)) makeExternal(pfqid);
    raw.set(node.key, pfqid);
  }

  // 3. Разрыв циклов: узел с циклической ссылкой поднимается в корень
  for (const node of locals) {
    let cur = raw.get(node.key) ?? null;
    const seen = new Set<string>([node.key]);
    let circular = false;
    while (cur) {
      if (seen.has(cur)) {
        circular = true;
        break;
      }
      seen.add(cur);
      cur = raw.get(cur) ?? null;
    }
    node.circular = circular;
    const parentKey = circular ? null : (raw.get(node.key) ?? null);
    parentOf.set(node.key, parentKey);
    if (parentKey) byKey.get(parentKey)!.children.push(node);
  }

  // 4. Дочерние сущности других доменов — справочные листья
  for (const node of locals) {
    const kids = modelIndex.entityChildrenByFqid?.[node.fqid] ?? [];
    for (const rawKid of kids) {
      const kidFqid = String(rawKid).toLowerCase();
      if (byKey.has(kidFqid)) continue;
      // не подвешиваем один узел к двум родителям и не создаём цикл
      let ancestor: string | null = node.key;
      let loop = false;
      const guard = new Set<string>();
      while (ancestor) {
        if (ancestor === kidFqid) {
          loop = true;
          break;
        }
        if (guard.has(ancestor)) break;
        guard.add(ancestor);
        ancestor = parentOf.get(ancestor) ?? null;
      }
      if (loop) continue;
      const kid = makeExternal(kidFqid);
      if (parentOf.get(kid.key)) continue;
      parentOf.set(kid.key, node.key);
      node.children.push(kid);
    }
  }

  // 5. Сортировка и глубины
  const cmp = (a: EntityTreeNode, b: EntityTreeNode) => {
    if (a.external !== b.external) return a.external ? 1 : -1;
    return a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id);
  };
  const roots: EntityTreeNode[] = [];
  for (const node of byKey.values()) {
    if (!parentOf.get(node.key)) roots.push(node);
  }
  const assign = (nodes: EntityTreeNode[], depth: number) => {
    nodes.sort(cmp);
    for (const n of nodes) {
      n.depth = depth;
      assign(n.children, depth + 1);
    }
  };
  assign(roots, 0);

  return { roots, byKey, parentOf, keyOfEntity };
}

export function parentChain(
  key: string,
  parentOf: Map<string, string | null>,
): string[] {
  const out: string[] = [];
  const guard = new Set<string>([key]);
  let cur = parentOf.get(key) ?? null;
  while (cur && !guard.has(cur)) {
    guard.add(cur);
    out.push(cur);
    cur = parentOf.get(cur) ?? null;
  }
  return out;
}

export function isDescendantOf(
  key: string,
  ancestorKey: string,
  parentOf: Map<string, string | null>,
): boolean {
  return parentChain(key, parentOf).includes(ancestorKey);
}

/** Ключи, которые остаются при фильтрации: совпадения + все их предки. */
export function filterTreeKeys(
  tree: EntityTree,
  match: (node: EntityTreeNode) => boolean,
): { keep: Set<string>; autoExpand: Set<string> } {
  const keep = new Set<string>();
  const autoExpand = new Set<string>();
  for (const node of tree.byKey.values()) {
    if (!match(node)) continue;
    keep.add(node.key);
    for (const p of parentChain(node.key, tree.parentOf)) {
      keep.add(p);
      autoExpand.add(p);
    }
  }
  return { keep, autoExpand };
}

export function flattenTree(
  roots: EntityTreeNode[],
  isOpen: (key: string) => boolean,
  keep: Set<string> | null,
): EntityTreeNode[] {
  const out: EntityTreeNode[] = [];
  const walk = (nodes: EntityTreeNode[]) => {
    for (const n of nodes) {
      if (keep && !keep.has(n.key)) continue;
      out.push(n);
      if (n.children.length && isOpen(n.key)) walk(n.children);
    }
  };
  walk(roots);
  return out;
}

export function parentKeysWithChildren(tree: EntityTree): string[] {
  return [...tree.byKey.values()]
    .filter((n) => n.children.length > 0)
    .map((n) => n.key);
}

import type { YamlDocument, YamlPath } from "../yaml/document";

/**
 * Рекурсивная перезапись строковых ссылок по ключам в поддереве YAML.
 * Ключи выбираются так, чтобы ВСЕ их значения были ссылками одного вида
 * (entity/side1/side2/inherits, linkage, tree, widget/card, counterColorPattern)
 * — включая вложенные карточки views[].views[] и примеси. Контекстно-зависимые
 * ключи (attribute, from/to, entity у mixin-объекта) обрабатываются отдельно.
 */
export function rewriteKeyRefs(
  doc: YamlDocument,
  rootPath: YamlPath,
  keys: readonly string[],
  rewrite: (value: string) => string | null,
): number {
  let n = 0;
  const keySet = new Set(keys);
  const walk = (node: unknown, path: YamlPath): void => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i]));
      return;
    }
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (keySet.has(k)) {
        if (typeof v === "string") {
          const next = rewrite(v);
          if (next !== null) {
            doc.set([...path, k], next);
            n++;
          }
        }
        continue;
      }
      if (v && typeof v === "object") walk(v, [...path, k]);
    }
  };
  walk(doc.get(rootPath), rootPath);
  return n;
}

/** Матчер локального ID или FQID своего домена (FQID — без учёта регистра). */
export function refRewriter(
  oldId: string,
  newId: string,
  domainId: string,
): (v: string) => string | null {
  const oldFq = `${domainId}/${oldId}`.toLowerCase();
  const newFq = `${domainId}/${newId}`;
  return (v) => {
    if (v === oldId) return newId;
    if (v.toLowerCase() === oldFq) return newFq;
    return null;
  };
}
import { Document } from "yaml";
import type { YamlDocument, YamlPath } from "../../yaml/document";

export { copyText, downloadText, safeFileName } from "../../ui/text-io";

/**
 * Сериализация узла схемы.
 *
 *.Range-вырезка из текста непригодна: после мутаций документа смещения узлов
 * устаревают, и во фрагмент попадали куски соседей, а новые поля терялись.
 * Здесь клонируется сам YAML-узел и печатается отдельным документом —
 * комментарии, порядок ключей и теги (!rql) сохраняются, границы точные.
 */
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

function ownerIndex(
  doc: YamlDocument,
  section: "entities" | "linkages",
  id: string,
): number {
  const arr = doc.get([section]);
  return Array.isArray(arr) ? arr.findIndex((x: any) => x?.id === id) : -1;
}

function attrIndex(doc: YamlDocument, path: YamlPath, attrId: string): number {
  const attrs = doc.get([...path, "attributes"]);
  return Array.isArray(attrs)
    ? attrs.findIndex((a: any) => a?.id === attrId)
    : -1;
}

export function exportEntityAsYaml(
  doc: YamlDocument,
  entityId: string,
): string {
  const i = ownerIndex(doc, "entities", entityId);
  return i < 0 ? "" : serializeNode(doc, ["entities", i]);
}

/** Атрибут сущности/связи; для унаследованных — поиск по локальной цепочке родителей. */
export function exportAttributeAsYaml(
  doc: YamlDocument,
  ownerType: "entity" | "linkage",
  ownerId: string,
  attrId: string,
): string {
  const section = ownerType === "entity" ? "entities" : "linkages";
  const i = ownerIndex(doc, section, ownerId);
  if (i < 0) return "";
  const base: YamlPath = [section, i];
  const direct = attrIndex(doc, base, attrId);
  if (direct >= 0) return serializeNode(doc, [...base, "attributes", direct]);

  if (ownerType !== "entity") return "";
  let ref = doc.get([...base, "inherits"]);
  const visited = new Set<string>();
  for (let depth = 0; depth < 8 && typeof ref === "string" && ref; depth++) {
    const localId = ref.includes("/") ? ref.split("/").slice(1).join("/") : ref;
    if (visited.has(localId.toLowerCase())) break;
    visited.add(localId.toLowerCase());
    const pi = ownerIndex(doc, "entities", localId);
    if (pi < 0) break;
    const pBase: YamlPath = ["entities", pi];
    const ai = attrIndex(doc, pBase, attrId);
    if (ai >= 0) return serializeNode(doc, [...pBase, "attributes", ai]);
    ref = doc.get([...pBase, "inherits"]);
  }
  return "";
}

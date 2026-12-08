import type { ModelIndex } from "../../../shared/model-types";
import type { ChainStep } from "./linkage-chains";

const localId = (fqid: string): string => {
  const slash = fqid.lastIndexOf("/");
  return slash >= 0 ? fqid.slice(slash + 1) : fqid;
};

const domainOf = (fqid: string): string => {
  const slash = fqid.indexOf("/");
  return slash >= 0 ? fqid.slice(0, slash) : "";
};

function entitySource(index: ModelIndex, fqid: string): string {
  return index.entitiesByFqid[fqid.toLowerCase()]?.entityId || localId(fqid);
}

/**
 * RQL-шаблон по цепочке: FROM + join связей/сущностей.
 * Шаги inherits/transitive требуют ручной доработки условия — помечаются.
 */
export function chainToRql(index: ModelIndex, steps: ChainStep[]): string {
  if (!steps.length) return "";
  const alias = (i: number) => `@e${i}`;
  const parts: Array<{ comment?: string; clause?: string }> = [];
  const from = steps[0].fromFqid;

  parts.push({
    clause: `FROM('${domainOf(from)}', @${entitySource(index, from)}, ${alias(0)})`,
  });

  steps.forEach((s, i) => {
    const n = i + 1;
    if (s.kind === "linkage" && s.linkage) {
      const l = s.linkage;
      const la = `@l${n}`;
      const curSide = s.forward ? "side1" : "side2";
      const otherSide = s.forward ? "side2" : "side1";
      parts.push({
        clause: `join('${l.domainId}', @${l.id}, ${la}, ON(eq(${la}.${curSide}, ${alias(i)}.id)))`,
      });
      parts.push({
        clause: `join('${domainOf(s.toFqid)}', @${entitySource(index, s.toFqid)}, ${alias(n)}, ON(eq(${alias(n)}.id, ${la}.${otherSide})))`,
      });
    } else if (s.kind === "reference") {
      parts.push({
        clause: `join('${domainOf(s.toFqid)}', @${entitySource(index, s.toFqid)}, ${alias(n)}, ON(eq(${alias(n)}.id, ${alias(i)}.${s.attributeId})))`,
      });
    } else if (s.kind === "inheritance") {
      parts.push({
        comment: `# переход inherits: ${localId(s.fromFqid)} is-a ${localId(s.toFqid)} — задайте условие вручную`,
      });
      parts.push({
        clause: `join('${domainOf(s.toFqid)}', @${entitySource(index, s.toFqid)}, ${alias(n)}, ON(/* условие перехода */))`,
      });
    } else if (s.kind === "transitive") {
      parts.push({
        comment: `# transitiveLinkage ${s.transitiveId} (${s.transitiveDomainId}) — объявленная цепочка, задайте условие вручную`,
      });
      parts.push({
        clause: `join('${domainOf(s.toFqid)}', @${entitySource(index, s.toFqid)}, ${alias(n)}, ON(/* условие перехода */))`,
      });
    }
  });

  const clauses = parts.filter((p) => p.clause);
  const lastClause = clauses[clauses.length - 1]?.clause;
  const lines: string[] = [`SELECT ${alias(steps.length)}.id,`];
  for (const p of parts) {
    if (p.comment) lines.push(`  ${p.comment}`);
    if (p.clause) lines.push(`  ${p.clause}${p.clause === lastClause ? "" : ","}`);
  }
  return lines.join("\n");
}

/**
 * YAML-сниппет transitiveLinkages по цепочке (linkage-шаги → joins).
 * Нелинковные шаги помечаются комментариями и требуют ручной доработки.
 */
export function chainToTransitiveYaml(
  index: ModelIndex,
  steps: ChainStep[],
  suggestId = "newChain",
): string {
  if (!steps.length) return "";
  const root = steps[0].fromFqid;
  const rootDomain = domainOf(root);
  const lines: string[] = [
    "transitiveLinkages:",
    `  - id: ${suggestId}`,
    `    entity: ${entitySource(index, root)}`,
    "    joins:",
  ];
  let level = 0;
  let hasManual = false;
  steps.forEach((s, i) => {
    const itemPad = " ".repeat(6 + level * 4);
    const fieldPad = " ".repeat(8 + level * 4);
    if (s.kind === "linkage" && s.linkage) {
      const l = s.linkage;
      const ref =
        l.domainId.toLowerCase() === rootDomain.toLowerCase()
          ? l.id
          : `${l.domainId}/${l.id}`;
      const joinId = l.id.length <= 30 ? l.id : `join${i + 1}`;
      lines.push(`${itemPad}- id: ${joinId}`);
      lines.push(`${fieldPad}linkage: ${ref}`);
      lines.push(`${fieldPad}side: ${s.forward ? 1 : 2}`);
      if (i < steps.length - 1) {
        lines.push(`${fieldPad}joins:`);
        level++;
      }
    } else {
      hasManual = true;
      const what =
        s.kind === "reference"
          ? `Reference-атрибут ${s.attributeId}`
          : s.kind === "inheritance"
            ? "наследование"
            : `transitiveLinkage ${s.transitiveId}`;
      lines.push(`${itemPad}# шаг ${i + 1}: ${what} — доработайте вручную`);
    }
  });
  if (hasManual) {
    lines.unshift("# Внимание: цепочка содержит не-связевые шаги — сниппет требует доработки");
  }
  return lines.join("\n");
}

/**
 * YAML-сниппет trees (иерархия) по цепочке: linkage-шаги → children.
 * side — сторона связи, на которой находится РОДИТЕЛЬ (по умолчанию 1).
 * Если встречается n_n — type: multiparent (иначе ordinary).
 */
export function chainToTreeYaml(
  index: ModelIndex,
  steps: ChainStep[],
  suggestId = "newTree",
): string {
  if (!steps.length) return "";
  const root = steps[0].fromFqid;
  const rootDomain = domainOf(root);
  const ref = (fqid: string): string =>
    domainOf(fqid).toLowerCase() === rootDomain.toLowerCase()
      ? localId(fqid)
      : fqid;
  const linkageSteps = steps.filter((s) => s.kind === "linkage" && s.linkage);
  const hasNn = linkageSteps.some((s) => s.linkage!.type === "n_n");
  const lines: string[] = [
    "trees:",
    `  - id: ${suggestId}`,
    `    type: ${hasNn ? "multiparent" : "ordinary"}`,
    `    maxDepth: ${linkageSteps.length}`,
    "    hierarchy:",
    `      entity: ${ref(root)}`,
  ];
  let level = 0;
  let hasManual = false;
  steps.forEach((s, i) => {
    // children уровня 0: "      children:" (6), item "        - linkage:" (8)
    const childrenPad = " ".repeat(6 + level * 4);
    const itemPad = " ".repeat(8 + level * 4);
    const fieldPad = " ".repeat(10 + level * 4);
    if (s.kind === "linkage" && s.linkage) {
      const l = s.linkage;
      const lref =
        l.domainId.toLowerCase() === rootDomain.toLowerCase()
          ? l.id
          : `${l.domainId}/${l.id}`;
      lines.push(`${childrenPad}children:`);
      lines.push(`${itemPad}- linkage: ${lref}`);
      lines.push(`${fieldPad}entity: ${ref(s.toFqid)}`);
      lines.push(`${fieldPad}side: ${s.forward ? 1 : 2}`);
      level++;
    } else {
      hasManual = true;
      const what =
        s.kind === "reference"
          ? `Reference-атрибут ${s.attributeId}`
          : s.kind === "inheritance"
            ? "наследование"
            : `transitiveLinkage ${s.transitiveId}`;
      lines.push(`${childrenPad}# шаг ${i + 1}: ${what} — trees поддерживает только связи, доработайте вручную`);
    }
  });
  if (hasNn) {
    lines.splice(2, 0, "    # n_n в цепочке: multiparent используется только для представлений типа Каталог");
  }
  if (hasManual) {
    lines.unshift("# Внимание: цепочка содержит не-связевые шаги — сниппет требует доработки");
  }
  return lines.join("\n");
}
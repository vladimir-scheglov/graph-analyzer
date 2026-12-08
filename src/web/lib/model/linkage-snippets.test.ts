import test from "node:test";
import assert from "node:assert/strict";
import type { EntityLinkage, ModelIndex } from "../../../shared/model-types";
import type { ChainStep } from "./linkage-chains";
import { chainToRql, chainToTransitiveYaml, chainToTreeYaml } from "./linkage-snippets";

const D = "test.rvision.ru";
const fq = (id: string) => `${D}/${id}`;

const L1 = { id: "ab", domainId: D, side1Fqid: fq("a"), side2Fqid: fq("b"), name: "", type: "1_n", symmetric: false } as EntityLinkage;
const L2 = { id: "bc", domainId: D, side1Fqid: fq("b"), side2Fqid: fq("c"), name: "", type: "1_n", symmetric: false } as EntityLinkage;

const index = {
  entitiesByFqid: {
    [fq("a")]: { entityId: "a" },
    [fq("b")]: { entityId: "b" },
    [fq("c")]: { entityId: "c" },
  },
} as unknown as ModelIndex;

const steps: ChainStep[] = [
  { fromFqid: fq("a"), toFqid: fq("b"), kind: "linkage", linkage: L1, forward: true },
  { fromFqid: fq("b"), toFqid: fq("c"), kind: "linkage", linkage: L2, forward: true },
];

test("RQL-шаблон: FROM и join по сторонам", () => {
  const rql = chainToRql(index, steps);
  assert.ok(rql.includes(`FROM('${D}', @a, @e0)`));
  assert.ok(rql.includes(`join('${D}', @ab, @l1, ON(eq(@l1.side1, @e0.id)))`));
  assert.ok(rql.includes(`ON(eq(@e1.id, @l1.side2))`));
  assert.ok(rql.includes(`ON(eq(@l2.side1, @e1.id))`));
  assert.ok(rql.startsWith("SELECT @e2.id,"));
  // последняя клауза без запятой
  assert.ok(!rql.trimEnd().endsWith(","));
});

test("RQL-шаблон: обратный проход меняет стороны", () => {
  const rql = chainToRql(index, [
    { fromFqid: fq("b"), toFqid: fq("a"), kind: "linkage", linkage: L1, forward: false },
  ]);
  assert.ok(rql.includes("ON(eq(@l1.side2, @e0.id))"));
  assert.ok(rql.includes("ON(eq(@e1.id, @l1.side1))"));
});

test("RQL-шаблон: Reference-шаг", () => {
  const rql = chainToRql(index, [
    { fromFqid: fq("a"), toFqid: fq("b"), kind: "reference", attributeId: "refB" },
  ]);
  assert.ok(rql.includes("ON(eq(@e1.id, @e0.refB))"));
});

test("YAML-сниппет: вложенные joins и side", () => {
  const yaml = chainToTransitiveYaml(index, steps, "myChain");
  assert.ok(yaml.includes("transitiveLinkages:"));
  assert.ok(yaml.includes("  - id: myChain"));
  assert.ok(yaml.includes("    entity: a"));
  assert.ok(yaml.includes("      - id: ab"));
  assert.ok(yaml.includes("        linkage: ab"));
  assert.ok(yaml.includes("        side: 1"));
  assert.ok(yaml.includes("        joins:"));
  assert.ok(yaml.includes("          - id: bc"));
  assert.ok(yaml.includes("            side: 1"));
});

test("YAML-сниппет: не-связевые шаги помечаются", () => {
  const yaml = chainToTransitiveYaml(index, [
    steps[0],
    { fromFqid: fq("b"), toFqid: fq("c"), kind: "inheritance" },
  ]);
  assert.ok(yaml.includes("# Внимание"));
  assert.ok(yaml.includes("наследование — доработайте вручную"));
});

test("YAML-сниппет: чужой домен — FQID ссылки", () => {
  const other = { ...L2, domainId: "other.rvision.ru" } as EntityLinkage;
  const yaml = chainToTransitiveYaml(index, [
    steps[0],
    { fromFqid: fq("b"), toFqid: fq("c"), kind: "linkage", linkage: other, forward: true },
  ]);
  assert.ok(yaml.includes("linkage: other.rvision.ru/bc"));
});

test("trees-сниппет: иерархия children и side родителя", () => {
  const yaml = chainToTreeYaml(index, steps, "myTree");
  assert.ok(yaml.includes("trees:"));
  assert.ok(yaml.includes("  - id: myTree"));
  assert.ok(yaml.includes("    type: ordinary"));
  assert.ok(yaml.includes("    maxDepth: 2"));
  assert.ok(yaml.includes("      entity: a"));
  assert.ok(yaml.includes("      children:"));
  assert.ok(yaml.includes("        - linkage: ab"));
  assert.ok(yaml.includes("          entity: b"));
  assert.ok(yaml.includes("          side: 1"));
  assert.ok(yaml.includes("          children:"));
  assert.ok(yaml.includes("            - linkage: bc"));
  assert.ok(yaml.includes("              entity: c"));
});

test("trees-сниппет: обратный шаг — side 2", () => {
  const yaml = chainToTreeYaml(index, [
    { fromFqid: fq("b"), toFqid: fq("a"), kind: "linkage", linkage: L1, forward: false },
  ]);
  assert.ok(yaml.includes("      entity: b"));
  assert.ok(yaml.includes("          side: 2"));
  assert.ok(yaml.includes("          entity: a"));
});

test("trees-сниппет: n_n → multiparent", () => {
  const nn = { ...L1, type: "n_n" } as EntityLinkage;
  const yaml = chainToTreeYaml(index, [
    { fromFqid: fq("a"), toFqid: fq("b"), kind: "linkage", linkage: nn, forward: true },
  ]);
  assert.ok(yaml.includes("    type: multiparent"));
  assert.ok(yaml.includes("Каталог"));
});

test("trees-сниппет: не-связевые шаги помечаются", () => {
  const yaml = chainToTreeYaml(index, [
    steps[0],
    { fromFqid: fq("b"), toFqid: fq("c"), kind: "reference", attributeId: "refC" },
  ]);
  assert.ok(yaml.includes("# Внимание"));
  assert.ok(yaml.includes("Reference-атрибут refC"));
});
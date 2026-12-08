import test from "node:test";
import assert from "node:assert/strict";
import type {
  EntityLinkage,
  EntityRecord,
  ModelIndex,
} from "../../../shared/model-types";
import { findEntityChains, reachableEntities } from "./linkage-chains";

const D = "test.rvision.ru";
const fq = (id: string) => `${D}/${id}`;

function entity(entityId: string, inherits: string | null = null, attributes: any[] = []): EntityRecord {
  return {
    fqid: fq(entityId),
    domainId: D,
    entityId,
    name: entityId,
    description: "",
    label: null,
    inherits,
    attributes,
    referencedByInheritance: [],
    linkedViaLinkages: [],
  } as unknown as EntityRecord;
}

function linkage(id: string, side1: string, side2: string, over: Partial<EntityLinkage> = {}): EntityLinkage {
  return {
    id,
    domainId: D,
    side1Fqid: fq(side1),
    side2Fqid: fq(side2),
    name: "",
    type: "1_n",
    symmetric: false,
    ...over,
  } as EntityLinkage;
}

function makeIndex(entities: EntityRecord[], linkages: EntityLinkage[]): ModelIndex {
  return {
    entities,
    entitiesByFqid: Object.fromEntries(entities.map((e) => [e.fqid, e])),
    entityLinkages: linkages,
  } as unknown as ModelIndex;
}

const chainIndex = makeIndex(
  [entity("a"), entity("b"), entity("c"), entity("d")],
  [
    linkage("ab", "a", "b"),
    linkage("bc", "b", "c"),
    linkage("cd", "c", "d"),
    linkage("ac", "a", "c"),
  ],
);

test("кратчайшая цепочка первой, альтернативы следом", () => {
  const r = findEntityChains(chainIndex, fq("a"), fq("c"), { maxDepth: 4, maxPaths: 5 });
  assert.equal(r.shortest, 1);
  assert.equal(r.paths[0].steps.length, 1);
  assert.equal(r.paths[0].steps[0].linkage?.id, "ac");
  assert.ok(r.paths.some((p) => p.steps.length === 2 && p.steps[0].linkage?.id === "ab"));
});

test("цепочка через несколько связей", () => {
  const r = findEntityChains(chainIndex, fq("a"), fq("d"), { maxDepth: 4 });
  assert.equal(r.shortest, 2);
  const ids = r.paths[0].steps.map((s) => s.linkage?.id);
  assert.deepEqual(ids, ["ac", "cd"]);
});

test("направление: против side1→side2 пути нет", () => {
  const directed = findEntityChains(chainIndex, fq("c"), fq("a"), { directed: true });
  assert.equal(directed.shortest, null);
  const undirected = findEntityChains(chainIndex, fq("c"), fq("a"), { directed: false });
  assert.equal(undirected.shortest, 1);
  assert.equal(undirected.paths[0].steps[0].forward, false);
});

test("ненаправленная связь проходима в обе стороны при directed", () => {
  const idx = makeIndex(
    [entity("a"), entity("b")],
    [linkage("uu", "a", "b", { type: "n_n", undirected: true })],
  );
  const r = findEntityChains(idx, fq("b"), fq("a"), { directed: true });
  assert.equal(r.shortest, 1);
});

test("Reference-атрибуты как переходы (опция)", () => {
  const idx = makeIndex(
    [
      entity("x", null, [{ id: "refY", dataType: "Reference", referenceEntity: fq("y"), constraints: [], usedInViews: 0, usedInRules: 0 }]),
      entity("y"),
    ],
    [],
  );
  assert.equal(findEntityChains(idx, fq("x"), fq("y"), {}).shortest, null);
  const r = findEntityChains(idx, fq("x"), fq("y"), { includeReferences: true });
  assert.equal(r.shortest, 1);
  assert.equal(r.paths[0].steps[0].kind, "reference");
  assert.equal(r.paths[0].steps[0].attributeId, "refY");
});

test("наследование как переход (опция)", () => {
  const idx = makeIndex(
    [entity("a"), entity("b"), entity("child", fq("a"))],
    [linkage("ab", "a", "b")],
  );
  assert.equal(findEntityChains(idx, fq("child"), fq("b"), {}).shortest, null);
  const r = findEntityChains(idx, fq("child"), fq("b"), { includeInheritance: true });
  assert.equal(r.shortest, 2);
  assert.equal(r.paths[0].steps[0].kind, "inheritance");
  assert.equal(r.paths[0].steps[1].linkage?.id, "ab");
});

test("ограничение глубины", () => {
  assert.equal(findEntityChains(chainIndex, fq("a"), fq("d"), { maxDepth: 1 }).shortest, null);
  assert.equal(findEntityChains(chainIndex, fq("a"), fq("d"), { maxDepth: 2 }).shortest, 2);
});

test("одна и та же сущность", () => {
  const r = findEntityChains(chainIndex, fq("a"), fq("a"));
  assert.equal(r.shortest, 0);
  assert.equal(r.paths.length, 0);
});

test("maxPaths ограничивает число цепочек", () => {
  const r = findEntityChains(chainIndex, fq("a"), fq("c"), { maxDepth: 4, maxPaths: 1 });
  assert.equal(r.paths.length, 1);
});

test("transitiveLinkages — объявленная цепочка одним шагом", () => {
  const idx = makeIndex(
    [entity("a"), entity("b"), entity("c")],
    [linkage("ab", "a", "b"), linkage("bc", "b", "c")],
  );
  (idx as any).transitiveLinkages = [
    { id: "acTree", domainId: D, entity: "a", description: "", joins: [{ id: "j1", linkage: "ab", joins: [{ id: "j2", linkage: "bc", joins: [] }] }] },
  ];
  // без опции — только послойно (2 шага)
  const plain = findEntityChains(idx, fq("a"), fq("c"), { includeTransitive: false });
  assert.equal(plain.shortest, 2);
  // с опцией — объявленная цепочка одним шагом
  const r = findEntityChains(idx, fq("a"), fq("c"), { includeTransitive: true });
  assert.equal(r.shortest, 1);
  assert.equal(r.paths[0].steps[0].kind, "transitive");
  assert.equal(r.paths[0].steps[0].transitiveId, "acTree");
});

test("transitiveLinkages: side задаёт сторону явно", () => {
  const idx = makeIndex(
    [entity("a"), entity("b")],
    [linkage("ab", "a", "b")],
  );
  (idx as any).transitiveLinkages = [
    { id: "fromB", domainId: D, entity: "b", description: "", joins: [{ id: "j1", linkage: "ab", side: 2, joins: [] }] },
  ];
  const r = findEntityChains(idx, fq("b"), fq("a"), { includeTransitive: true, directed: true });
  assert.equal(r.shortest, 1);
  assert.equal(r.paths[0].steps[0].kind, "transitive");
});

test("reachableEntities: множество достижимых с учётом глубины", () => {
  const r1 = reachableEntities(chainIndex, fq("a"), { maxDepth: 1 });
  assert.deepEqual([...r1].sort(), [fq("b"), fq("c")].sort());
  const r2 = reachableEntities(chainIndex, fq("a"), { maxDepth: 2 });
  assert.ok(r2.has(fq("d")));
  assert.ok(!r2.has(fq("a")));
});

test("reachableEntities: направление и опции", () => {
  const directed = reachableEntities(chainIndex, fq("c"), { directed: true });
  assert.deepEqual([...directed], [fq("d")]);
  const undirected = reachableEntities(chainIndex, fq("c"), { directed: false });
  assert.ok(undirected.has(fq("a")));

  const idx = makeIndex(
    [entity("x", null, [{ id: "refY", dataType: "Reference", referenceEntity: fq("y"), constraints: [], usedInViews: 0, usedInRules: 0 }]), entity("y")],
    [],
  );
  assert.equal(reachableEntities(idx, fq("x"), {}).size, 0);
  assert.ok(reachableEntities(idx, fq("x"), { includeReferences: true }).has(fq("y")));
});
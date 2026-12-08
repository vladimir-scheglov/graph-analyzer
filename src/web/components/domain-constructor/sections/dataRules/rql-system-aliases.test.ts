import test from "node:test";
import assert from "node:assert/strict";
import { analyze, type RqlContextInfo } from "./rql-analyzer";
import { SYSTEM_ALIAS_ROOTS, buildDomainCatalog } from "./rql-scope";
import { ALIASES } from "./rql-knowledge";

const ctx: RqlContextInfo = {
  entityAttrs: [{ id: "occurredAt", dataType: "Timestamp" }],
  rowAttrs: [],
  linkAttrs: [],
  entities: ["Incident"],
  linkages: [],
  domains: ["test.rvision.ru"],
  dataTypes: [],
  placement: "entity",
  currentDomain: "test.rvision.ru",
  ruleEntity: "Incident",
  expect: "condition",
};

test("constraint с @CurrentDateTime не даёт ложного «алиас не объявлен»", () => {
  const r = analyze("(occurredAt IS NULL OR occurredAt < @CurrentDateTime)", ctx);
  const aliasErrors = r.diags.filter((d) => d.message.includes("не объявлен"));
  assert.deepEqual(aliasErrors, []);
});

test("все временные системные алиасы из документации распознаются", () => {
  for (const alias of [
    "@CurrentDate",
    "@CurrentTime",
    "@CurrentTimestamp",
    "@CurrentDateTime",
    "@CurrentDayOfWeek",
  ]) {
    const r = analyze(`${alias} IS NOT NULL`, ctx);
    assert.deepEqual(
      r.diags.filter((d) => d.message.includes("не объявлен")),
      [],
      alias,
    );
  }
});

test("SYSTEM_ALIAS_ROOTS и ALIASES содержат CurrentDateTime и index", () => {
  assert.ok(SYSTEM_ALIAS_ROOTS.has("CURRENTDATETIME"));
  assert.ok(ALIASES.some((a) => a.name === "@CurrentDateTime"));
  assert.ok(ALIASES.some((a) => a.name === "@index"));
});

test("необъявленный алиас по-прежнему предупреждается", () => {
  const r = analyze("@foo.id = 1", ctx);
  assert.ok(r.diags.some((d) => d.message.includes("Алиас «@foo» не объявлен")));
});

test("каталог RQL протягивает name атрибутов для подсказок", () => {
  const index = {
    entities: [
      {
        domainId: "test.rvision.ru",
        entityId: "Incident",
        attributes: [{ id: "occurredAt", dataType: "Timestamp", name: "Дата события" }],
      },
    ],
    entityLinkages: [],
    domains: [{ id: "test.rvision.ru" }],
  };
  const catalog = buildDomainCatalog(null, index);
  const ent = catalog.domains.get("test.rvision.ru")?.entities.get("incident");
  const attr = ent?.attrs.find((a) => a.id === "occurredAt");
  assert.equal(attr?.name, "Дата события");
});
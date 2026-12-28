import test from "node:test";
import assert from "node:assert/strict";
import { analyze, explainRql, type RqlContextInfo } from "./rql-analyzer";
import { SYSTEM_ALIAS_ROOTS, buildDomainCatalog, buildRqlScope, declaredAttrCount } from "./rql-scope";
import { ALIASES } from "./rql-knowledge";
import { rqlSandboxWidget } from "../../../../lib/monaco/widgets/defs/rql-sandbox";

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

test("системные атрибуты @doc (id/label/…) не дают ложного «не найден»", () => {
  for (const attr of ["id", "label", "createdAt", "updatedAt", "createdBy", "organizationId"]) {
    const r = analyze(`@doc.${attr} IS NOT NULL`, ctx);
    assert.deepEqual(
      r.diags.filter((d) => d.message.includes("не найден у сущности")),
      [],
      attr,
    );
  }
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

test("explainRql: составное выражение разбирается на несколько шагов", () => {
  const steps = explainRql("@doc.occurredAt IS NULL OR @doc.occurredAt < @CurrentDateTime", ctx);
  // два сравнения + соединитель ИЛИ
  assert.ok(steps.length >= 3, `ожидалось >=3 шагов, получено ${steps.length}`);
  assert.ok(steps.some((s) => s.text.includes("ИЛИ любое из")));
  assert.ok(steps.some((s) => s.text.includes("пусто (NULL)")));
});

test("explainRql: SELECT-запрос с JOIN разбирается без «пустых» шагов из скобок/запятых", () => {
  const q =
    "SELECT(@si.id, JOIN('d', @Scale_ScaleItem, @ssi, on(eq(@ssi.side2, @si.id))), " +
    "JOIN('d', @Audit, @audit, on(eq(@ssi.side1, @audit.scaleID))), @arv.side2 = @doc.id)";
  const steps = explainRql(q, ctx);
  const texts = steps.map((s) => s.text);
  // ни один шаг не состоит из голой пунктуации
  assert.ok(
    steps.every((s) => !/^[(),.\s]+$/.test(s.text)),
    `шаги из пунктуации: ${JSON.stringify(texts)}`,
  );
  assert.ok(texts.some((t) => t.includes("SELECT")), JSON.stringify(texts));
  assert.ok(texts.some((t) => t.includes("Присоединение по связи")), JSON.stringify(texts));
  assert.ok(texts.some((t) => t.includes("условие:")), JSON.stringify(texts));
});

test("алиас находит workflow-атрибут из modelIndex (саммари + полные entities)", () => {
  const index = {
    schemasByDomain: {
      "test.rvision.ru": { sections: { entities: { items: [{ id: "Audit", name: "Аудит", attributesCount: 2 }] }, linkages: { items: [] } } },
    },
    entities: [
      { domainId: "test.rvision.ru", entityId: "Audit", attributes: [{ id: "id", dataType: "Uuid" }, { id: "status", dataType: "Workflow", name: "Статус" }] },
    ],
    entityLinkages: [],
    domains: [{ id: "test.rvision.ru" }],
  };
  const catalog = buildDomainCatalog(null, index);
  const scope = buildRqlScope("SELECT @a.id, FROM('current', @Audit, @a) WHERE @a.status != 'planned'", {
    currentDomain: "test.rvision.ru", catalog, entities: ["Audit"], linkages: [],
  });
  const b = scope.bindings.get("a");
  assert.ok(b?.resolved, "алиас разрешён");
  assert.ok(b?.attrs.some((a) => a.id === "status"), "workflow-атрибут status найден у алиаса");
});

test("счётчик атрибутов алиаса: объявленные отдельно от системных", () => {
  const own = Array.from({ length: 19 }, (_, i) => ({ id: `attr${i}`, dataType: "String" }));
  const index = {
    schemasByDomain: { "test.rvision.ru": { sections: { entities: { items: [{ id: "Audit" }] }, linkages: { items: [] } } } },
    entities: [{ domainId: "test.rvision.ru", entityId: "Audit", attributes: own }],
    entityLinkages: [],
    domains: [{ id: "test.rvision.ru" }],
  };
  const catalog = buildDomainCatalog(null, index);
  const scope = buildRqlScope("FROM('current', @Audit, @a)", { currentDomain: "test.rvision.ru", catalog, entities: ["Audit"], linkages: [] });
  const b = scope.bindings.get("a")!;
  assert.equal(b.attrs.length, 19 + 11, "всего доступно 19 объявленных + 11 системных");
  assert.equal(declaredAttrCount(b.attrs, b.kind), 19, "счётчик объявленных = 19");
});

test("виджет RQL-песочницы появляется на всех строках многострочного block RQL", () => {
  const lines = [
    "rule:",
    "  expression: !rql |",
    "    SELECT @a.id,",
    "    FROM('current', @Audit, @a)",
    "    WHERE @a.id != @doc.id",
    "      AND @a.status != 'planned'",
    "    OR @a.id = 'x'",
  ];
  const model = { getLineContent: (n: number) => lines[n - 1] ?? "", getLineCount: () => lines.length };
  for (const ln of [3, 5, 6, 7]) {
    const acts = rqlSandboxWidget.getActions({ model, currentLine: ln, entity: null } as any);
    assert.ok(acts.length > 0, `кнопка песочницы на строке ${ln}`);
  }
});
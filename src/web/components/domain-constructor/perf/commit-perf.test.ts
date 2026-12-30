import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../yaml/document";
import { parseDomainSchema } from "../yaml/parser";
import { createCommitPipeline } from "./fast-commit";
import { addUiRule, moveUiRule } from "../sections/uiRules/uiRules-handlers";

const YAML = `id: test.example.com
type: domain
entities:
  - id: Asset
    name: Актив
    attributes:
      - id: name
        dataType: String
`;

test("P19: toString кэшируется по ревизии; любая мутация инвалидирует кэш", () => {
    const doc = new YamlDocument(YAML);
    const t1 = doc.toString();
    const t2 = doc.toString();
    assert.equal(t1, t2, "повторный toString без мутаций — то же значение");

    doc.set(["entities", 0, "name"], "Актив 2");
    const t3 = doc.toString();
    assert.ok(t3.includes("Актив 2"), "после set кэш обновлён");
    assert.notEqual(t3, t1);

    // Сырая мутация внутреннего документа (мимо методов YamlDocument) —
    // постоянный перехват setIn/addIn/deleteIn инвалидирует кэш.
    doc.doc.deleteIn(["entities", 0, "name"] as any);
    const t4 = doc.toString();
    assert.ok(!t4.includes("Актив 2"), "после сырого deleteIn кэш обновлён");
});

test("P18: многострочный RQL после set сериализуется блоком (точечное восстановление)", () => {
    const doc = new YamlDocument(YAML);
    const rql = "from Asset\nselect name\nwhere name is not NULL";
    doc.set(["entities", 0, "attributes", 0, "generator"], `<<RQL>> ${rql}`);
    const out = doc.toString();
    assert.ok(out.includes("!rql"), "тег !rql восстановлен");
    assert.ok(out.includes("where name is not NULL"), "многострочный RQL не свёрнут");
    assert.ok(!out.includes("<<RQL>>"), "маркер не утёк в YAML");
});

test("P20: splice-перестановка обновляет только свою секцию, без полного репарса", () => {
    const doc = new YamlDocument(YAML);
    const parsed = parseDomainSchema(doc);
    const pipeline = createCommitPipeline({
        serialize: (d) => d.toString(),
        onYaml: () => {},
    });
    let schema: any = parsed.schema;
    const apply = (fn: (d: YamlDocument) => string | void) => {
        const r = pipeline.apply(doc, schema, fn);
        schema = r.schema;
        return r.result;
    };

    apply((d) => addUiRule(d, { id: "r1", target: "entity_view", view: "v1" }));
    apply((d) => addUiRule(d, { id: "r2", target: "entity_view", view: "v1" }));
    const entitiesBefore = schema.entities;

    // moveUiRule — чистый splice + noteStructuralMutation: entities не трогаем.
    apply((d) => moveUiRule(d, 0, 1));
    assert.deepEqual(
        schema.uiRules.map((r: any) => r.id),
        ["r2", "r1"],
        "порядок правил обновлён",
    );
    assert.equal(schema.entities, entitiesBefore, "секция entities не перепарсивалась");
});
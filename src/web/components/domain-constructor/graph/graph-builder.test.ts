import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../yaml/document";
import { parseDomainSchema } from "../yaml/parser";
import { buildGraph, entityMatchesSearch } from "./graph-builder";
import type { GraphFilterOptions } from "./types";

const YAML = `id: test.example.com
type: domain
entities:
  - id: Doc
    name: Документ
    attributes: []
  - id: Audit
    name: Аудит
    attributes: []
linkages:
  - id: DocAudit
    type: n_n
    side1: Doc
    side2: Audit
`;

const baseFilter = (): GraphFilterOptions => ({
    layers: new Set(["linkages", "inheritance", "mixins", "transitive"]),
    search: "",
    linkageTypes: new Set(["1_1", "1_n", "n_n"]),
    focusFqid: null,
});

test("P15: поиск не меняет структуру графа — только dimmed", () => {
    const { schema } = parseDomainSchema(new YamlDocument(YAML));
    const noSearch = buildGraph(schema, {} as any, baseFilter());
    const withSearch = buildGraph(schema, {} as any, { ...baseFilter(), search: "документ" });

    assert.deepEqual(
        withSearch.nodes.map((n) => n.id).sort(),
        noSearch.nodes.map((n) => n.id).sort(),
        "узлы не фильтруются поиском",
    );
    assert.deepEqual(
        withSearch.edges.map((e) => e.id).sort(),
        noSearch.edges.map((e) => e.id).sort(),
        "рёбра не фильтруются поиском",
    );
    const doc = withSearch.nodes.find((n) => n.id.endsWith("/doc"))!;
    const audit = withSearch.nodes.find((n) => n.id.endsWith("/audit"))!;
    assert.equal(doc.data.dimmed, false, "совпадение не приглушено");
    assert.equal(audit.data.dimmed, true, "несовпадение приглушено");
    assert.ok(noSearch.nodes.every((n) => !n.data.dimmed));
});

test("entityMatchesSearch: name/id/fqid, регистр, пустой запрос", () => {
    assert.ok(entityMatchesSearch("d.ru/Doc", "Документ", "Doc", "доку"));
    assert.ok(entityMatchesSearch("d.ru/Doc", "Документ", "Doc", "DOC"));
    assert.ok(entityMatchesSearch("d.ru/Doc", "Документ", "Doc", "d.ru/d"));
    assert.ok(!entityMatchesSearch("d.ru/Doc", "Документ", "Doc", "аудит"));
    assert.ok(entityMatchesSearch("d.ru/Doc", "Документ", "Doc", "  "), "пустой запрос — всё совпадает");
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../../yaml/document";
import { moveJoin, findJoinPath } from "./transitiveLinkages-handlers";

const YAML = `id: test.example.com
type: domain
transitiveLinkages:
  - id: t1
    entity: E
    joins:
      # звено 1
      - id: j1
        linkage: L1
        joins:
          # дочернее звено
          - id: j11
            linkage: L2
      # звено 2
      - id: j2
        linkage: L3
`;

test("moveJoin: несуществующий родитель — отказ без потери поддерева", () => {
    const doc = new YamlDocument(YAML);
    const before = doc.toString();
    assert.equal(moveJoin(doc, "t1", "j1", "ghost", 0), false);
    assert.equal(doc.toString(), before, "YAML не изменён при отказе");
    assert.ok(findJoinPath(doc, "t1", "j1"), "j1 на месте");
    assert.ok(findJoinPath(doc, "t1", "j11"), "поддерево j11 не потеряно");
});

test("moveJoin: перенос к другому родителю, опустевший joins удаляется", () => {
    const doc = new YamlDocument(YAML);
    assert.equal(moveJoin(doc, "t1", "j11", "j2", 0), true);
    const p = findJoinPath(doc, "t1", "j11");
    assert.ok(p);
    const j1 = doc.get(["transitiveLinkages", 0, "joins", 0]) as any;
    assert.equal(j1.id, "j1");
    assert.equal(j1.joins, undefined, "опустевший joins удалён");
    const j2 = doc.get(["transitiveLinkages", 0, "joins", 1]) as any;
    assert.equal(j2.joins[0].id, "j11", "j11 теперь под j2");
    assert.ok(doc.toString().includes("# дочернее звено"), "комментарий перенесён вместе с узлом");
    assert.ok(doc.toString().includes("# звено 2"), "комментарий соседа цел");
});

test("moveJoin: единственное дочернее звено к своему же родителю — без потери", () => {
    const doc = new YamlDocument(YAML);
    assert.equal(moveJoin(doc, "t1", "j11", "j1", 0), true);
    const j1 = doc.get(["transitiveLinkages", 0, "joins", 0]) as any;
    assert.equal(j1.joins?.[0]?.id, "j11", "j11 остался под j1");
});

test("moveJoin: перенос в корень дерева", () => {
    const doc = new YamlDocument(YAML);
    assert.equal(moveJoin(doc, "t1", "j11", null, 0), true);
    const root = doc.get(["transitiveLinkages", 0, "joins"]) as any[];
    assert.equal(root[0].id, "j11", "j11 в корне");
    const j1 = root.find((j) => j.id === "j1");
    assert.equal(j1.joins, undefined, "опустевший joins удалён");
});

test("moveJoin: защита от цикла (родитель — потомок) не мутирует YAML", () => {
    const doc = new YamlDocument(YAML);
    const before = doc.toString();
    assert.equal(moveJoin(doc, "t1", "j1", "j11", 0), false);
    assert.equal(moveJoin(doc, "t1", "j1", "j1", 0), false);
    assert.equal(doc.toString(), before);
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { YamlDocument } from "../yaml/document";
import { parseDomainSchema } from "../yaml/parser";
import { renameEntity, renameAttribute } from "./entities/entity-handlers";
import { renameSequence, findSequenceUsages } from "./sequences/sequences-handlers";
import { renameWidget, findWidgetUsages } from "./widgets/widgets-handlers";
import { renameLinkage } from "./linkages/linkages-handlers";
import { renameTree } from "./trees/trees-handlers";
import { renamePattern, findPatternUsages } from "./counterColorPatterns/counterColorPatterns-handlers";

const YAML = `id: test.example.com
type: domain
entities:
  - id: Doc
    attributes:
      - id: title
        dataType: String
      - id: ref
        dataType: Reference
        entity: Doc
      - id: number
        dataType: Identifier
        sequence: seq1
        prefixRules:
          - id: r1
            attribute: title
            source:
              entity: Doc
              key: title
              value: title
    sorting:
      - id: s1
        by:
          - attribute: title
    projection:
      - attribute: title
    searching:
      - attribute: title
    label: "{title}"
    identification:
      - id: i1
        rule:
          - attribute: title
          - or:
              - attribute: title
    reconciliation:
      - attribute: title
        sourcePriority: []
  - id: Other
    attributes:
      - id: number
        dataType: Identifier
        prefixRules:
          - id: r2
            attribute: x
            source:
              entity: Other
              key: Doc.title
              value: title
linkages:
  - id: L1
    type: n_n
    side1: Doc
    side2: Other
    attributes:
      - id: lnum
        dataType: Identifier
        sequence: seq1
views:
  - id: vDoc
    type: entity
    entity: Doc
    widgets:
      - id: wTitle
        type: attribute
        attribute: title
      - id: wLink
        type: linkage
        linkage: L1
      - id: wTree
        type: tree
        tree: T1
      - id: wCnt
        type: attribute
        attribute: number
        counterColorPattern: P1
      - id: wDom
        type: domainWidget
        widget: W1
    views:
      - id: vInner
        type: panel
        entity: Doc
        widgets:
          - id: wInner
            type: attribute
            attribute: title
          - id: wInnerLink
            type: linkage
            linkage: L1
  - id: vList
    type: list
    source:
      entity: Doc
      joins:
        - linkage: L1
    table:
      columns:
        - id: c1
          attribute: title
          counterColorPattern: P1
      filter:
        attributes:
          type: specific
          use:
            - attribute: title
        linkages:
          type: specific
          use:
            - linkage: L1
  - id: vTree
    type: tree
    tree: T1
trees:
  - id: T1
    type: ordinary
    hierarchy:
      entity: Doc
      children:
        - linkage: L1
          entity: Doc
          children:
            - linkage: L1
              entity: Other
    sorting:
      - id: ts1
        by:
          - entity: Doc
            by:
              - attribute: title
transitiveLinkages:
  - id: TR1
    entity: Doc
    joins:
      - id: j1
        linkage: L1
mixins:
  - id: M1
    type: linkage
    linkage: L1
    entity:
      from: Doc
      to: Other
  - id: M2
    type: view
    views:
      - type: panel
        change:
          add:
            widgets:
              - id: mw
                type: linkage
                linkage: L1
              - id: mw2
                type: tree
                tree: T1
              - id: mw3
                type: attribute
                attribute: x
                counterColorPattern: P1
              - id: mw4
                type: domainWidget
                widget: W1
dataRules:
  - id: dr1
    target: entity
    entity: Doc
    condition: true
    rule:
      effect: hidden
      attributes:
        - attribute: title
  - id: dr2
    target: linkage
    linkage: L1
    condition: true
    rule:
      effect: hidden
      linkages:
        - linkage: L1
actions:
  - id: a1
    type: set_attribute_value
    entity: Doc
    values:
      - attribute: title
        value: true
  - id: a2
    type: open_external_widget_modal
    params:
      widget: W1
  - id: a3
    type: bulk
    entity: Doc
    operation: edit
    attributes:
      type: specific
      use:
        - attribute: title
uiRules:
  - id: u1
    target: entity
    view: vDoc
    context:
      data:
        entity: Doc
        linkage: L1
    condition: true
    rule:
      effect: hidden
      widgets:
        - widget: W1
sequences:
  - id: seq1
    startFrom: 1
widgets:
  - id: W1
    type: card
counterColorPatterns:
  - id: P1
    red: 1d
    yellow: 2d
dataTypes:
  - id: DT1
    dataType: Table
    attributes:
      - id: dnum
        dataType: Identifier
        sequence: seq1
`;

const g = (doc: YamlDocument, p: (string | number)[]) => doc.get(p) as any;

test("renameEntity: деревья/транзитивы/примеси/uiRules/вложенные карточки", () => {
    const doc = new YamlDocument(YAML);
    const n = renameEntity(doc, "Doc", "Document");
    assert.ok(n > 0);
    assert.equal(g(doc, ["entities", 0, "attributes", 1, "entity"]), "Document");
    assert.equal(g(doc, ["linkages", 0, "side1"]), "Document");
    assert.equal(g(doc, ["linkages", 0, "side2"]), "Other");
    assert.equal(g(doc, ["views", 0, "entity"]), "Document");
    assert.equal(g(doc, ["views", 0, "views", 0, "entity"]), "Document", "вложенная карточка");
    assert.equal(g(doc, ["views", 1, "source", "entity"]), "Document");
    assert.equal(g(doc, ["trees", 0, "hierarchy", "entity"]), "Document");
    assert.equal(g(doc, ["trees", 0, "hierarchy", "children", 0, "entity"]), "Document");
    assert.equal(g(doc, ["trees", 0, "hierarchy", "children", 0, "children", 0, "entity"]), "Other");
    assert.equal(g(doc, ["trees", 0, "sorting", 0, "by", 0, "entity"]), "Document");
    assert.equal(g(doc, ["transitiveLinkages", 0, "entity"]), "Document");
    assert.equal(g(doc, ["mixins", 0, "entity", "from"]), "Document", "mixin entity.from");
    assert.equal(g(doc, ["mixins", 0, "entity", "to"]), "Other");
    assert.equal(g(doc, ["uiRules", 0, "context", "data", "entity"]), "Document");
    assert.equal(g(doc, ["dataRules", 0, "entity"]), "Document");
    assert.equal(g(doc, ["actions", 0, "entity"]), "Document");
    assert.equal(g(doc, ["actions", 2, "entity"]), "Document");
});

test("renameAttribute: views/dataRules/actions/identification/reconciliation/prefixRules", () => {
    const doc = new YamlDocument(YAML);
    renameAttribute(doc, "entity", "Doc", "title", "name2");
    assert.equal(g(doc, ["entities", 0, "attributes", 0, "id"]), "name2");
    assert.equal(g(doc, ["entities", 0, "sorting", 0, "by", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["entities", 0, "projection", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["entities", 0, "searching", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["entities", 0, "label"]), "{name2}");
    assert.equal(g(doc, ["entities", 0, "identification", 0, "rule", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["entities", 0, "identification", 0, "rule", 1, "or", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["entities", 0, "reconciliation", 0, "attribute"]), "name2");
    // представления, включая вложенную карточку и фильтры
    assert.equal(g(doc, ["views", 0, "widgets", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["views", 0, "views", 0, "widgets", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["views", 1, "table", "columns", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["views", 1, "table", "filter", "attributes", "use", 0, "attribute"]), "name2");
    // dataRules / actions
    assert.equal(g(doc, ["dataRules", 0, "rule", "attributes", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["actions", 0, "values", 0, "attribute"]), "name2");
    assert.equal(g(doc, ["actions", 2, "attributes", "use", 0, "attribute"]), "name2");
    // prefixRules своего атрибута и чужой «Сущность.атрибут»
    const r1 = g(doc, ["entities", 0, "attributes", 2, "prefixRules", 0]);
    assert.equal(r1.attribute, "name2");
    assert.equal(r1.source.key, "name2");
    assert.equal(r1.source.value, "name2");
    assert.equal(g(doc, ["entities", 1, "attributes", 0, "prefixRules", 0, "source", "key"]), "Doc.name2");
    // linkage-виджет не затронут
    assert.equal(g(doc, ["views", 0, "widgets", 1, "linkage"]), "L1");
});

test("renameSequence: сущности, связи, типы данных + usage", () => {
    const doc = new YamlDocument(YAML);
    const n = renameSequence(doc, "seq1", "seq2");
    assert.equal(n, 3);
    assert.equal(g(doc, ["entities", 0, "attributes", 2, "sequence"]), "seq2");
    assert.equal(g(doc, ["linkages", 0, "attributes", 0, "sequence"]), "seq2");
    assert.equal(g(doc, ["dataTypes", 0, "attributes", 0, "sequence"]), "seq2");

    const { schema } = parseDomainSchema(doc);
    const usages = findSequenceUsages(schema, "seq2");
    assert.equal(usages.length, 3);
    const kinds = usages.map((u) => u.ownerKind).sort();
    assert.deepEqual(kinds, ["dataType", "entity", "linkage"]);
});

test("renameWidget: views/uiRules/mixins/actions.params + usage", () => {
    const doc = new YamlDocument(YAML);
    const n = renameWidget(doc, "W1", "W2");
    assert.ok(n >= 4);
    assert.equal(g(doc, ["views", 0, "widgets", 4, "widget"]), "W2");
    assert.equal(g(doc, ["uiRules", 0, "rule", "widgets", 0, "widget"]), "W2");
    assert.equal(g(doc, ["mixins", 1, "views", 0, "change", "add", "widgets", 3, "widget"]), "W2");
    assert.equal(g(doc, ["actions", 1, "params", "widget"]), "W2");

    const { schema } = parseDomainSchema(doc);
    const usages = findWidgetUsages(schema, "W2");
    const sections = usages.map((u) => u.section ?? "views").sort();
    assert.ok(sections.includes("uiRules"), "usage в uiRules");
    assert.ok(sections.includes("mixins"), "usage в mixins");
    assert.ok(sections.includes("actions"), "usage в actions");
});

test("renameLinkage: вложенные карточки, фильтры, деревья, транзитивы, примеси", () => {
    const doc = new YamlDocument(YAML);
    const n = renameLinkage(doc, "L1", "L2");
    assert.ok(n > 0);
    assert.equal(g(doc, ["views", 0, "widgets", 1, "linkage"]), "L2");
    assert.equal(g(doc, ["views", 0, "views", 0, "widgets", 1, "linkage"]), "L2", "вложенная карточка");
    assert.equal(g(doc, ["views", 1, "source", "joins", 0, "linkage"]), "L2");
    assert.equal(g(doc, ["views", 1, "table", "filter", "linkages", "use", 0, "linkage"]), "L2");
    assert.equal(g(doc, ["trees", 0, "hierarchy", "children", 0, "linkage"]), "L2");
    assert.equal(g(doc, ["trees", 0, "hierarchy", "children", 0, "children", 0, "linkage"]), "L2");
    assert.equal(g(doc, ["transitiveLinkages", 0, "joins", 0, "linkage"]), "L2");
    assert.equal(g(doc, ["dataRules", 1, "linkage"]), "L2");
    assert.equal(g(doc, ["dataRules", 1, "rule", "linkages", 0, "linkage"]), "L2");
    assert.equal(g(doc, ["mixins", 0, "linkage"]), "L2");
    assert.equal(g(doc, ["mixins", 1, "views", 0, "change", "add", "widgets", 0, "linkage"]), "L2", "mixin-views");
    assert.equal(g(doc, ["uiRules", 0, "context", "data", "linkage"]), "L2");
});

test("renameTree: виджеты представлений, вложенные карточки и примеси", () => {
    const doc = new YamlDocument(YAML);
    const n = renameTree(doc, "T1", "T2");
    assert.ok(n >= 3);
    assert.equal(g(doc, ["views", 0, "widgets", 2, "tree"]), "T2");
    assert.equal(g(doc, ["views", 2, "tree"]), "T2");
    assert.equal(g(doc, ["mixins", 1, "views", 0, "change", "add", "widgets", 1, "tree"]), "T2");
});

test("renamePattern: виджеты/колонки/вложенные карточки/примеси + usage", () => {
    const doc = new YamlDocument(YAML);
    const n = renamePattern(doc, "P1", "P2");
    assert.ok(n >= 3);
    assert.equal(g(doc, ["views", 0, "widgets", 3, "counterColorPattern"]), "P2");
    assert.equal(g(doc, ["views", 1, "table", "columns", 0, "counterColorPattern"]), "P2");
    assert.equal(g(doc, ["mixins", 1, "views", 0, "change", "add", "widgets", 2, "counterColorPattern"]), "P2");

    const { schema } = parseDomainSchema(doc);
    const usages = findPatternUsages(schema, "P2");
    assert.ok(usages.some((u) => u.section === "mixins"), "usage в mixins");
    assert.ok(usages.some((u) => u.section !== "mixins"), "usage в views");
});
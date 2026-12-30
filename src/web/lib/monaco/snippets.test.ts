import { test } from "node:test";
import assert from "node:assert/strict";
import { SNIPPETS } from "./snippets-defs";
import {
  detectSnippetContext,
  prepareSnippetInsert,
  contextLabel,
} from "./snippets-completion";

function mkModel(lines: string[]) {
  return {
    getLineContent: (n: number) => lines[n - 1] ?? "",
    getLineCount: () => lines.length,
  };
}

function ctxAt(lines: string[], lineNumber: number, column = 1) {
  return detectSnippetContext(mkModel(lines), { lineNumber, column });
}

const byPrefix = (p: string) => {
  const s = SNIPPETS.find((x) => x.prefix === p);
  assert.ok(s, `сниппет ${p} существует`);
  return s!;
};

test("SNIPPETS: уникальные префиксы, непустые body и contexts", () => {
  const seen = new Set<string>();
  for (const s of SNIPPETS) {
    assert.ok(s.prefix, "префикс непустой");
    assert.ok(!seen.has(s.prefix), `дубликат префикса ${s.prefix}`);
    seen.add(s.prefix);
    assert.ok(s.body.trim(), `${s.prefix}: body непустой`);
    assert.ok(s.contexts.length > 0, `${s.prefix}: contexts непустой`);
    assert.ok(s.description, `${s.prefix}: описание непустое`);
  }
});

test("SNIPPETS: один tabstop — один default (без рассинхрона плейсхолдеров)", () => {
  for (const s of SNIPPETS) {
    const defaults = new Map<string, string>();
    const re = /\$\{(\d+):([^}]*)\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s.body))) {
      const prev = defaults.get(m[1]);
      if (prev !== undefined) {
        assert.equal(
          prev,
          m[2],
          `${s.prefix}: tabstop $${m[1]} имеет разные default («${prev}» / «${m[2]}»)`,
        );
      } else {
        defaults.set(m[1], m[2]);
      }
    }
  }
});

test("SNIPPETS: валидность по zod — регрессии аудита 2026-12-30", () => {
  // undirected допустим только для n_n
  for (const p of ["newlinkage", "newlinkage11", "newlinkage1n"]) {
    assert.ok(!byPrefix(p).body.includes("undirected"), `${p}: без undirected`);
  }
  assert.ok(byPrefix("newlinkagenn").body.includes("undirected: true"));
  // open_page использует pageView, не view
  assert.ok(byPrefix("newactopenpage").body.includes("pageView:"));
  // open_graph_view — openBoardsFromGraph, не голый openBoards
  assert.ok(byPrefix("newactgraph").body.includes("openBoardsFromGraph:"));
  // у модалки нет buttons — только footer
  for (const p of ["newmodaledit", "newmodal", "newmodalbtn"]) {
    assert.ok(!byPrefix(p).body.includes("buttons:"), `${p}: без buttons`);
  }
  assert.ok(byPrefix("newmodalbtn").body.includes("footer:"));
  // tabs_list — массив {view}, не строк
  assert.ok(byPrefix("newtabslist").body.includes("- view:"));
  // bulk edit_attribute — без values/control
  const bulkAttr = byPrefix("newbulkattr").body;
  assert.ok(!bulkAttr.includes("values:"), "newbulkattr: без values");
  assert.ok(!bulkAttr.includes("control:"), "newbulkattr: без control");
  // цвета Enum — в view, не в values
  const enumStd = byPrefix("newenumstd").body;
  assert.ok(enumStd.includes("view:"), "newenumstd: есть view");
  assert.ok(!/values:[\s\S]*?color:/.test(enumStd.split("view:")[0]), "newenumstd: color не в values");
  // conversationTransports — объекты {uriSchema}
  assert.ok(byPrefix("newwidgetconv").body.includes("uriSchema:"));
  // sortingBy — default, не defaults; paging defaultSize входит в sizes
  assert.ok(byPrefix("newtablesorting").body.includes("default:"));
  assert.ok(!byPrefix("newtablesorting").body.includes("defaults:"));
  const paging = byPrefix("newtablepaging").body;
  const sizes = [...paging.matchAll(/- (\d+)/g)].map((m) => Number(m[1]));
  const defSize = Number(paging.match(/defaultSize: \$\{1:(\d+)\}/)?.[1]);
  assert.ok(sizes.includes(defSize), "paging: defaultSize ∈ sizes");
  // row_context_menu — menu, не items
  assert.ok(byPrefix("newtablecontextmenu").body.includes("menu:"));
  // counterColorPattern — поле виджета/колонки, не атрибута
  assert.ok(!byPrefix("newattrcounter").body.includes("counterColorPattern"));
  assert.ok(byPrefix("newwidgetcounter").body.includes("counterColorPattern:"));
  // tree-view — без catalogTitle и голого entity (entity внутри source)
  const tv = byPrefix("newtreeview").body;
  assert.ok(!tv.includes("catalogTitle"), "newtreeview: без catalogTitle");
  assert.ok(tv.includes("source:"), "newtreeview: entity внутри source");
  // merged tree — колонки nonempty + ровно одна expanded
  const tm = byPrefix("newtreemerged").body;
  assert.ok(!tm.includes("columns: []"), "newtreemerged: columns не пустые");
  assert.ok(tm.includes("expanded: true"), "newtreemerged: есть expanded");
  // dashboard — ссылки на виджеты, не inline-определения
  assert.ok(byPrefix("newdash").body.includes("- widget:"));
  // resizable_block_pair — components из 2 ссылок, sizeRatio только left
  const grp = byPrefix("newgroupres").body;
  assert.ok(grp.includes("components:"), "newgroupres: есть components");
  assert.ok(!grp.includes("right:"), "newgroupres: sizeRatio без right");
  // allowed constraint — RQL
  assert.ok(byPrefix("newruleallowedref").body.includes("constraint: !rql"));
});

test("detectSnippetContext: уровни элементов и полей", () => {
  // Курсорная строка содержит набранный префикс — детектор считает indent
  // по фактическому отступу (для полностью пустых строк — виртуальный).
  // entities → уровень элемента
  assert.equal(
    ctxAt(["entities:", "  - id: Asset", "  new"], 3, 6)?.context,
    "entityList",
  );
  // attributes → уровень элемента
  assert.equal(
    ctxAt(["entities:", "  - id: Asset", "    attributes:", "      new"], 4, 10)?.context,
    "attribute",
  );
  // поля сущности
  assert.equal(
    ctxAt(["entities:", "  - id: Asset", "    name: Asset", "    new"], 4, 8)?.context,
    "entity",
  );
  // поля представления (viewFields)
  assert.equal(
    ctxAt(["views:", "  - id: listView", "    type: list", "    new"], 4, 8)?.context,
    "viewFields",
  );
  // views.table → viewTable
  assert.equal(
    ctxAt(["views:", "  - id: listView", "    table:", "      new"], 4, 10)?.context,
    "viewTable",
  );
  // views.table.columns → viewTableColumn
  assert.equal(
    ctxAt(["views:", "  - id: listView", "    table:", "      columns:", "        new"], 5, 12)?.context,
    "viewTableColumn",
  );
  // поля внутреннего представления (viewNestedFields)
  assert.equal(
    ctxAt(
      [
        "views:",
        "  - id: ev",
        "    type: entity",
        "    views:",
        "      - id: page1",
        "        type: page",
        "        new",
      ],
      7,
      12,
    )?.context,
    "viewNestedFields",
  );
  // inherit в tabs внутреннего представления
  assert.equal(
    ctxAt(
      [
        "views:",
        "  - id: ev",
        "    views:",
        "      - id: panel1",
        "        tabs:",
        "          new",
      ],
      6,
      14,
    )?.context,
    "inheritSettings",
  );
  // dataTypes.view → dataTypeView
  assert.equal(
    ctxAt(["dataTypes:", "  - id: e1", "    dataType: Enum", "    view:", "      new"], 5, 10)?.context,
    "dataTypeView",
  );
  // localizations.keys
  assert.equal(
    ctxAt(["localizations:", "  - language: en", "    keys:", "      new"], 4, 10)?.context,
    "localizationKey",
  );
  // menus.items
  assert.equal(
    ctxAt(["menus:", "  - id: m1", "    items:", "      new"], 4, 10)?.context,
    "menuItem",
  );
  // transitiveLinkages.joins
  assert.equal(
    ctxAt(["transitiveLinkages:", "  - id: t1", "    joins:", "      new"], 4, 10)?.context,
    "transitiveJoin",
  );
  // RQL-условие
  assert.equal(
    ctxAt(["dataRules:", "  - id: r1", "    condition: !rql tr"], 3, 22)?.context,
    "rql",
  );
});

test("detectSnippetContext: новые секции покрыты сниппетами", () => {
  const cases: Array<[string[], string]> = [
    [["sequences:", ""], "sequenceList"],
    [["mixins:", ""], "mixinList"],
    [["uiRules:", ""], "uiRuleList"],
    [["uiPresets:", ""], "uiPresetList"],
    [["trees:", ""], "treeList"],
    [["transitiveLinkages:", ""], "transitiveLinkageList"],
    [["menus:", ""], "menuRootList"],
    [["accessRules:", ""], "accessRule"],
    [["permissions:", ""], "permission"],
    [["localizations:", ""], "localization"],
    [["counterColorPatterns:", ""], "counterColorPattern"],
  ];
  for (const [lines, expected] of cases) {
    const hit = ctxAt(lines, lines.length);
    assert.equal(hit?.context, expected);
    assert.ok(
      SNIPPETS.some((s) => s.contexts.includes(expected)),
      `есть сниппеты для контекста ${expected}`,
    );
  }
  // контексты из детектора, для которых раньше не было сниппетов
  for (const ctx of [
    "viewTable",
    "viewTableColumn",
    "viewFields",
    "viewNestedFields",
    "linkageFields",
    "dataTypeFields",
    "dataTypeView",
    "inheritSettings",
    "linkageAttribute",
    "localizationKey",
  ]) {
    assert.ok(
      SNIPPETS.some((s) => s.contexts.includes(ctx)),
      `есть сниппеты для контекста ${ctx}`,
    );
    assert.ok(contextLabel(ctx) !== ctx, `русское название для ${ctx}`);
  }
});

test("prepareSnippetInsert: отступы и обрезка пустых строк", () => {
  assert.equal(
    prepareSnippetInsert("\n- id: a\n  name: b\n", "    "),
    "    - id: a\n      name: b",
  );
  assert.equal(prepareSnippetInsert("- id: a", ""), "- id: a");
});
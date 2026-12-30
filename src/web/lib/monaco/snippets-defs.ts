/**
 * Определения YAML-сниппетов редактора (автокомплит ✨, quick-insert «+»,
 * панель «Сниппеты»). Вынесено из monaco-providers, чтобы модуль не тянул
 * стор/граф и был пригоден для node:test.
 *
 * Валидность тел сверена с docs/zod.js (аудит 2026-12-30).
 */

export interface SnippetDef {
  prefix: string;
  description: string;
  contexts: string[];
  body: string;
}

export const SNIPPETS: SnippetDef[] = [
  // ═══════════════════════════════════════════════════════════════════
  // ENTITIES
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newentity",
    description: "Сущность с полями и примером атрибута",
    contexts: ["entityList"],
    body: [
      "- id: ${1:EntityId}",
      "  name: ${2:Entity Name}",
      '  label: "{${3:id}}"',
      "  description: ${4:Description}",
      "  attributes:",
      "    - id: ${5:name}",
      "      name: ${6:Name}",
      "      dataType: String",
    ].join("\n"),
  },
  {
    prefix: "newentitymin",
    description: "Минимальная сущность (только id)",
    contexts: ["entityList"],
    body: "- id: ${1:EntityId}",
  },

  // ═══════════════════════════════════════════════════════════════════
  // ATTRIBUTES — базовые
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newattr",
    description: "Базовый атрибут (String)",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Attribute Name}",
      "  description: ${3:Description}",
      "  dataType: ${4:String}",
    ].join("\n"),
  },
  {
    prefix: "newref",
    description: "Атрибут-Reference",
    contexts: ["attribute"],
    body: [
      "- id: ${1:refAttr}",
      "  name: ${2:Reference Name}",
      "  dataType: Reference",
      "  entity: ${3:TargetEntity}",
    ].join("\n"),
  },
  {
    prefix: "newarr",
    description: "Атрибут-Array",
    contexts: ["attribute"],
    body: [
      "- id: ${1:arrayAttr}",
      "  name: ${2:Array Name}",
      "  dataType: Array",
      "  item:",
      "    dataType: ${3:String}",
    ].join("\n"),
  },
  {
    prefix: "newattrarrayref",
    description: "Array<Reference>",
    contexts: ["attribute"],
    body: [
      "- id: ${1:arrayRef}",
      "  name: ${2:Array Reference}",
      "  dataType: Array",
      "  item:",
      "    dataType: Reference",
      "    entity: ${3:TargetEntity}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // ATTRIBUTES — типы данных
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newattrtext",
    description: "Text с поддержкой комментариев",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Text}",
      "  dataType: Text",
      "  comments: true",
    ].join("\n"),
  },
  {
    prefix: "newattrcounter",
    description: "Counter (цвет — в виджете/колонке)",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Counter}",
      "  dataType: Counter",
    ].join("\n"),
  },
  {
    prefix: "newattrcase",
    description: "Attachment с mime_types и size",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Attachment}",
      "  dataType: Attachment",
      "  constraints:",
      "    - kind: mime_types",
      "      mimeTypes:",
      "        - ${3:image/png}",
      "    - kind: size",
      "      min: ${4:1kb}",
      "      max: ${5:10mb}",
    ].join("\n"),
  },
  {
    prefix: "newattrcaseopt",
    description: "Attachment без ограничений",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Attachment}",
      "  dataType: Attachment",
    ].join("\n"),
  },
  {
    prefix: "newattrcalc",
    description: "Calculation",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Calculation}",
      "  dataType: Calculation",
      "  calculation:",
      "    schemaId: ${3:schemaId}",
      "    id: ${4:calcId}",
    ].join("\n"),
  },
  {
    prefix: "newattrworkflow",
    description: "Workflow (user-defined)",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Workflow}",
      "  dataType: ${3:MyWorkflow}",
    ].join("\n"),
  },
  {
    prefix: "newattrtable",
    description: "Table (user-defined)",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Table}",
      "  dataType: ${3:MyTable}",
    ].join("\n"),
  },
  {
    prefix: "newattrreadonly",
    description: "String readonly",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Readonly}",
      "  dataType: String",
      "  readonly: true",
    ].join("\n"),
  },
  {
    prefix: "newattrunique",
    description: "String unique",
    contexts: ["attribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Unique}",
      "  dataType: String",
      "  constraints:",
      "    - kind: unique",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // IDENTIFIER — 3 варианта
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newidseq",
    description: "Identifier через sequence",
    contexts: ["attribute"],
    body: [
      "- id: ${1:identAttr}",
      "  name: ${2:Identifier}",
      "  dataType: Identifier",
      "  sequence: ${3:sequenceId}",
    ].join("\n"),
  },
  {
    prefix: "newiddate",
    description: "Identifier с шаблоном даты",
    contexts: ["attribute"],
    body: [
      "- id: ${1:identAttr}",
      "  name: ${2:Identifier}",
      "  dataType: Identifier",
      '  template: "{@prefix}-{@YYYY}-{@MM}-{@DD}-{@inc}"',
      "  defaultPrefix: ${3:ID}",
      '  incrementTemplate: "0000"',
    ].join("\n"),
  },
  {
    prefix: "newidprefix",
    description: "Identifier + prefixRules",
    contexts: ["attribute"],
    body: [
      "- id: ${1:identAttr}",
      "  name: ${2:Identifier}",
      "  dataType: Identifier",
      '  template: "{@prefix}-{@inc}"',
      "  defaultPrefix: ${3:ID}",
      '  incrementTemplate: "0000"',
      "  prefixRules:",
      "    - id: ${4:ruleId}",
      "      attribute: ${5:sourceAttr}",
      "      source:",
      "        entity: ${6:SourceEntity}",
      "        key: ${7:keyAttr}",
      "        value: ${8:valueAttr}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // CONSTRAINTS — по одному
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newreq",
    description: "Constraint: required",
    contexts: ["attributeConstraint"],
    body: ["- kind: required", "  message: ${1:Field is required}"].join("\n"),
  },
  {
    prefix: "newrange",
    description: "Constraint: range",
    contexts: ["attributeConstraint"],
    body: [
      "- kind: range",
      "  min: ${1:0}",
      "  max: ${2:100}",
      "  message: ${3:Out of range}",
    ].join("\n"),
  },
  {
    prefix: "newregexp",
    description: "Constraint: regexp",
    contexts: ["attributeConstraint"],
    body: [
      "- kind: regexp",
      '  regexp: "${1:^[a-z]+$}"',
      "  message: ${2:Invalid format}",
    ].join("\n"),
  },
  {
    prefix: "newlength",
    description: "Constraint: length",
    contexts: ["attributeConstraint"],
    body: [
      "- kind: length",
      "  min: ${1:1}",
      "  max: ${2:255}",
      "  message: ${3:Invalid length}",
    ].join("\n"),
  },
  {
    prefix: "newmime",
    description: "Constraint: mime_types",
    contexts: ["attributeConstraint"],
    body: [
      "- kind: mime_types",
      "  mimeTypes:",
      "    - ${1:image/png}",
      "    - ${2:image/jpeg}",
    ].join("\n"),
  },
  {
    prefix: "newsize",
    description: "Constraint: size",
    contexts: ["attributeConstraint"],
    body: [
      "- kind: size",
      "  min: ${1:1kb}",
      "  max: ${2:10mb}",
      "  message: ${3:Invalid size}",
    ].join("\n"),
  },
  {
    prefix: "newunique",
    description: "Constraint: unique",
    contexts: ["attributeConstraint"],
    body: ["- kind: unique", "  message: ${1:Must be unique}"].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // LINKAGES
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newlinkage",
    description: "Связь 1_n",
    contexts: ["linkageList", "linkage"],
    body: [
      "- id: ${1:LinkageId}",
      "  name: ${2:Linkage Name}",
      "  side1: ${3:EntityA}",
      "  side2: ${4:EntityB}",
      "  type: 1_n",
      "  nameFrom:",
      "    side1: ${5:Contains}",
      "    side2: ${6:Belongs to}",
    ].join("\n"),
  },
  {
    prefix: "newlinkage11",
    description: "Связь 1_1",
    contexts: ["linkageList", "linkage"],
    body: [
      "- id: ${1:LinkageId}",
      "  name: ${2:Linkage Name}",
      "  side1: ${3:EntityA}",
      "  side2: ${4:EntityB}",
      "  type: 1_1",
    ].join("\n"),
  },
  {
    prefix: "newlinkage1n",
    description: "Связь 1_n",
    contexts: ["linkageList", "linkage"],
    body: [
      "- id: ${1:LinkageId}",
      "  name: ${2:Linkage Name}",
      "  side1: ${3:EntityA}",
      "  side2: ${4:EntityB}",
      "  type: 1_n",
    ].join("\n"),
  },
  {
    prefix: "newlinkagenn",
    description: "Связь n_n (undirected)",
    contexts: ["linkageList", "linkage"],
    body: [
      "- id: ${1:LinkageId}",
      "  name: ${2:Linkage Name}",
      "  side1: ${3:EntityA}",
      "  side2: ${4:EntityB}",
      "  type: n_n",
      "  undirected: true",
    ].join("\n"),
  },
  {
    prefix: "newlinkageattr",
    description: "Связь 1_n с атрибутом",
    contexts: ["linkageList", "linkage"],
    body: [
      "- id: ${1:LinkageId}",
      "  name: ${2:Linkage Name}",
      "  side1: ${3:EntityA}",
      "  side2: ${4:EntityB}",
      "  type: 1_n",
      "  attributes:",
      "    - id: ${5:attrId}",
      "      name: ${6:Attribute Name}",
      "      dataType: String",
    ].join("\n"),
  },
  {
    prefix: "newlinkagesearch",
    description: "Связь с useForSearch",
    contexts: ["linkageList", "linkage"],
    body: [
      "- id: ${1:LinkageId}",
      "  name: ${2:Linkage Name}",
      "  side1: ${3:EntityA}",
      "  side2: ${4:EntityB}",
      "  type: 1_n",
      "  useForSearch: true",
      "  attributes:",
      "    - id: ${5:attrId}",
      "      name: ${6:Attribute Name}",
      "      dataType: String",
      "      searchable: true",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // ACTIONS
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newaction",
    description: "Действие open_modal",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Action Name}",
      "  type: open_modal",
      "  modal: ${3:forms_modal}",
      "  entity: ${4:Entity}",
      "  operation: ${5:create}",
    ].join("\n"),
  },
  {
    prefix: "newactopenpanel",
    description: "open_panel",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Open Panel}",
      "  type: open_panel",
      "  entity: ${3:Entity}",
      "  panel: ${4:panelId}",
    ].join("\n"),
  },
  {
    prefix: "newactopenpage",
    description: "open_page",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Open Page}",
      "  type: open_page",
      "  entity: ${3:Entity}",
      "  pageView: ${4:pageId}",
      "  operation: view",
    ].join("\n"),
  },
  {
    prefix: "newactopenlist",
    description: "open_list",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Open List}",
      "  type: open_list",
      "  entity: ${3:Entity}",
      "  view: ${4:listId}",
    ].join("\n"),
  },
  {
    prefix: "newactopenlistref",
    description: "open_list по Reference",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Open List by Ref}",
      "  type: open_list",
      "  entity: ${3:Entity}",
      "  view: ${4:listId}",
      "  attribute: ${5:refAttr}",
    ].join("\n"),
  },
  {
    prefix: "newactremovesingle",
    description: "remove",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Remove}",
      "  type: remove",
      "  entity: ${3:Entity}",
    ].join("\n"),
  },
  {
    prefix: "newactqr",
    description: "generate_qr_code",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Generate QR}",
      "  type: generate_qr_code",
      "  entity: ${3:Entity}",
    ].join("\n"),
  },
  {
    prefix: "newactcopylink",
    description: "copy_entity_link",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Copy Link}",
      "  type: copy_entity_link",
      "  entity: ${3:Entity}",
    ].join("\n"),
  },
  {
    prefix: "newactgraph",
    description: "open_graph_view",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Open Graph}",
      "  type: open_graph_view",
      "  entity: ${3:Entity}",
      "  openBoardsFromGraph:",
      "    openBoards: ${4:false}",
    ].join("\n"),
  },
  {
    prefix: "newbulkdelete",
    description: "bulk remove",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Bulk Remove}",
      "  type: bulk",
      "  entity: ${3:Entity}",
      "  operation: remove",
    ].join("\n"),
  },
  {
    prefix: "newbulkedit",
    description: "bulk edit",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Bulk Edit}",
      "  type: bulk",
      "  entity: ${3:Entity}",
      "  operation: edit",
      "  attributes:",
      "    type: specific",
      "    use:",
      "      - attribute: ${4:attr1}",
    ].join("\n"),
  },
  {
    prefix: "newbulkattr",
    description: "bulk edit_attribute",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Bulk Set Attribute}",
      "  type: bulk",
      "  entity: ${3:Entity}",
      "  operation: edit_attribute",
      "  attribute: ${4:isActive}",
      "  attributes:",
      "    type: specific",
      "    use:",
      "      - attribute: ${4:isActive}",
    ].join("\n"),
  },
  {
    prefix: "newautomationaction",
    description: "automation",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Run Automation}",
      "  type: automation",
      "  entity: ${3:Entity}",
      "  automation:",
      "    id: ${4:00000000-0000-0000-0000-000000000000}",
    ].join("\n"),
  },
  {
    prefix: "newscenarioaction",
    description: "scenario",
    contexts: ["actionList", "action"],
    body: [
      "- id: ${1:actionId}",
      "  name: ${2:Run Scenario}",
      "  type: scenario",
      "  entity: ${3:Entity}",
      "  scenario: ${4:MyScenario}",
      "  workerTag: ${5:default}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // DATA TYPES
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newenum",
    description: "Enum",
    contexts: ["dataTypeList", "dataType"],
    body: [
      "- id: ${1:enumId}",
      "  name: ${2:Enum Name}",
      "  dataType: Enum",
      "  values:",
      "    - id: ${3:value1}",
      "      name: ${4:Value 1}",
      "    - id: ${5:value2}",
      "      name: ${6:Value 2}",
    ].join("\n"),
  },
  {
    prefix: "newenumstd",
    description: "Enum: CRITICAL/HIGH/MEDIUM/LOW + цвета",
    contexts: ["dataTypeList", "dataType"],
    body: [
      "- id: ${1:enumId}",
      "  name: ${2:Severity}",
      "  dataType: Enum",
      "  values:",
      "    - id: CRITICAL",
      "      name: Critical",
      "    - id: HIGH",
      "      name: High",
      "    - id: MEDIUM",
      "      name: Medium",
      "    - id: LOW",
      "      name: Low",
      "  view:",
      "    - value: CRITICAL",
      '      color: "#EF4444"',
      "    - value: HIGH",
      '      color: "#F97316"',
      "    - value: MEDIUM",
      '      color: "#F59E0B"',
      "    - value: LOW",
      '      color: "#10B981"',
    ].join("\n"),
  },
  {
    prefix: "newworkflow",
    description: "Workflow",
    contexts: ["dataTypeList", "dataType"],
    body: [
      "- id: ${1:workflowId}",
      "  name: ${2:Workflow Name}",
      "  dataType: Workflow",
      "  initial: ${3:New}",
      "  statuses:",
      "    - id: ${4:New}",
      "      name: ${5:New}",
      "    - id: ${6:Done}",
      "      name: ${7:Done}",
      "  finals:",
      "    - ${6:Done}",
      "  transitions:",
      "    - from: ${8:New}",
      "      to: ${9:Done}",
      "  view:",
      "    - status: ${4:New}",
      '      color: "#6366F1"',
      "    - status: ${6:Done}",
      '      color: "#10B981"',
    ].join("\n"),
  },
  {
    prefix: "newtable",
    description: "Table",
    contexts: ["dataTypeList", "dataType"],
    body: [
      "- id: ${1:tableId}",
      "  name: ${2:Table Name}",
      "  dataType: Table",
      "  maxRows: ${3:100}",
      "  attributes:",
      "    - id: ${4:col1}",
      "      name: ${5:Column 1}",
      "      dataType: String",
    ].join("\n"),
  },
  {
    prefix: "newenumvalue",
    description: "Значение Enum",
    contexts: ["enumValue"],
    body: ["- id: ${1:value1}", "  name: ${2:Value 1}"].join("\n"),
  },
  {
    prefix: "newworkflowstatus",
    description: "Статус Workflow",
    contexts: ["workflowStatus"],
    body: [
      "- id: ${1:status1}",
      "  name: ${2:Status 1}",
      "  description: ${3:Description}",
    ].join("\n"),
  },
  {
    prefix: "newtransition",
    description: "Переход Workflow",
    contexts: ["transition"],
    body: ["- from: ${1:StatusA}", "  to: ${2:StatusB}"].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // VIEWS
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newlistbasic",
    description: "list-view (только source)",
    contexts: ["viewList", "view"],
    body: [
      "- id: ${1:listId}",
      "  label: ${2:List Label}",
      "  type: list",
      "  source:",
      "    type: operational",
      "    entity: ${3:Entity}",
    ].join("\n"),
  },
  {
    prefix: "newlisttable",
    description: "table блок представления",
    contexts: ["viewFields"],
    body: [
      "table:",
      "  columns:",
      "    - id: ${1:id}",
      "      attribute: id",
      "      label: ID",
      "      layout:",
      "        width:",
      "          default: ${2:100}",
      "    - id: ${3:name}",
      "      attribute: name",
      "      label: Name",
    ].join("\n"),
  },
  {
    prefix: "newlistfilter",
    description: "filter блок таблицы",
    contexts: ["viewTable"],
    body: [
      "filter:",
      "  attributes:",
      "    type: ${1:all}",
      "  linkages:",
      "    type: ${2:all}",
    ].join("\n"),
  },
  {
    prefix: "newtablecolumn",
    description: "Колонка таблицы",
    contexts: ["viewTableColumn"],
    body: [
      "- id: ${1:colId}",
      "  attribute: ${2:attrId}",
      "  label: ${3:Column Label}",
      "  layout:",
      "    width:",
      "      default: ${4:150}",
    ].join("\n"),
  },
  {
    prefix: "newtablefilter",
    description: "filter для таблицы",
    contexts: ["viewTable"],
    body: [
      "filter:",
      "  attributes:",
      "    type: ${1:all}",
      "  linkages:",
      "    type: ${2:all}",
    ].join("\n"),
  },
  {
    prefix: "newtablesorting",
    description: "sortingBy",
    contexts: ["viewTable"],
    body: [
      "sortingBy:",
      "  columns:",
      "    - column: ${1:colId}",
      "      sorting: ${2:sortingId}",
      "  default:",
      "    column: ${1:colId}",
      "    direction: ${3:asc}",
    ].join("\n"),
  },
  {
    prefix: "newtablepaging",
    description: "paging",
    contexts: ["viewTable"],
    body: [
      "paging:",
      "  sizes:",
      "    - 10",
      "    - 20",
      "    - 50",
      "    - 100",
      "  defaultSize: ${1:20}",
    ].join("\n"),
  },
  {
    prefix: "newtablerefresh",
    description: "refresh",
    contexts: ["viewTable"],
    body: [
      "refresh:",
      "  mode: ${1:auto}",
      "  defaults:",
      "    enabled: ${2:true}",
      "    unit: ${3:minute}",
      "    interval: ${4:5}",
    ].join("\n"),
  },
  {
    prefix: "newtablerowclick",
    description: "row_click",
    contexts: ["viewTable"],
    body: ["actions:", "  - type: row_click", "    action: ${1:actionId}"].join(
      "\n",
    ),
  },
  {
    prefix: "newtablecontextmenu",
    description: "row_context_menu",
    contexts: ["viewTable"],
    body: [
      "actions:",
      "  - type: row_context_menu",
      "    menu:",
      "      - action: ${1:actionId}",
      "        label: ${2:Edit}",
      "      - action: ${3:actionId}",
      "        label: ${4:Remove}",
    ].join("\n"),
  },
  {
    prefix: "newtableaggregate",
    description: "Колонка-агрегат count",
    contexts: ["viewTableColumn"],
    body: [
      "- id: ${1:aggId}",
      "  label: ${2:Count}",
      "  join: ${3:joinId}",
      "  aggregate:",
      "    type: count",
      "    condition: !rql ${4:true}",
    ].join("\n"),
  },
  {
    prefix: "newpanelinfo",
    description: "Панель с tabs + block",
    contexts: ["viewNested"],
    body: [
      "- id: ${1:panelId}",
      "  type: panel",
      "  label: ${2:Details}",
      "  tabs:",
      "    - tab: ${3:tabId}",
    ].join("\n"),
  },
  {
    prefix: "newmodaledit",
    description: "Модалка редактирования",
    contexts: ["viewNested"],
    body: [
      "- id: ${1:modalId}",
      "  type: modal",
      "  form: ${2:formId}",
      "  label: ${3:Edit}",
    ].join("\n"),
  },
  {
    prefix: "newmodal",
    description: "Модалка без buttons",
    contexts: ["viewNested"],
    body: [
      "- id: ${1:modalId}",
      "  type: modal",
      "  form: ${2:formId}",
      "  label: ${3:Create}",
    ].join("\n"),
  },
  {
    prefix: "newmodalbtn",
    description: "Модалка с footer-кнопкой действия",
    contexts: ["viewNested"],
    body: [
      "- id: ${1:modalId}",
      "  type: modal",
      "  form: ${2:formId}",
      "  label: ${3:Create}",
      "  footer:",
      "    - action: ${4:actionId}",
      "      behavior: run_submit",
      "      control:",
      "        type: regular_button",
    ].join("\n"),
  },
  {
    prefix: "newpage",
    description: "Полноэкранная карточка",
    contexts: ["viewNested"],
    body: [
      "- id: ${1:pageId}",
      "  type: page",
      "  menuItem: ${2:menuItemId}",
      "  actionPanel:",
      "    - widget: ${3:widgetId}",
      "  tabs:",
      "    - tab: ${4:tabId}",
      "  pinnedView:",
      "    block: ${5:blockId}",
      "    position: top",
      "    height: 30%",
    ].join("\n"),
  },
  {
    prefix: "newtabslist",
    description: "tabs_list",
    contexts: ["viewList", "view"],
    body: [
      "- id: ${1:viewId}",
      "  type: tabs_list",
      "  tabs:",
      "    - view: ${2:listId}",
      "    - view: ${3:listId2}",
      "  defaultTab: ${2:listId}",
    ].join("\n"),
  },
  {
    prefix: "newtreeview",
    description: "tree-view splitted",
    contexts: ["viewList", "view"],
    body: [
      "- id: ${1:viewId}",
      "  type: tree",
      "  tree: ${2:treeId}",
      "  variant: splitted",
      "  list: ${3:listId}",
      "  source:",
      "    type: operational",
      "    entity: ${4:Entity}",
    ].join("\n"),
  },
  {
    prefix: "newtreemerged",
    description: "tree-view merged",
    contexts: ["viewList", "view"],
    body: [
      "- id: ${1:viewId}",
      "  type: tree",
      "  tree: ${2:treeId}",
      "  variant: merged",
      "  source:",
      "    type: operational",
      "    entity: ${3:Entity}",
      "  table:",
      "    columns:",
      "      - id: ${4:name}",
      "        attribute: name",
      "        expanded: true",
    ].join("\n"),
  },
  {
    prefix: "newdash",
    description: "dashboard (ссылки на виджеты)",
    contexts: ["viewList", "view"],
    body: [
      "- id: ${1:viewId}",
      "  type: dashboard",
      "  widgets:",
      "    - widget: ${2:widgetId}",
      "  layout:",
      "    type: grid",
      "    columns: ${3:2}",
    ].join("\n"),
  },
  {
    prefix: "newdashnav",
    description: "dashboard_tree",
    contexts: ["viewList", "view"],
    body: [
      "- id: ${1:viewId}",
      "  type: dashboard_tree",
      "  tree:",
      "    - view: ${2:dashboardId}",
      "      label: ${3:Overview}",
      "    - autoTree:",
      "        entity: ${4:Entity}",
      "      label: ${5:By Entity}",
      "  defaultItem: ${2:dashboardId}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // WIDGETS / GROUPS
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newwidget",
    description: "Виджет атрибута",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: ${2:attribute}",
      "  attribute: ${3:attrId}",
      "  description: ${4:Widget Description}",
    ].join("\n"),
  },
  {
    prefix: "newwidgetmin",
    description: "Минимальный виджет",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: ${2:attribute}",
      "  attribute: ${3:attrId}",
    ].join("\n"),
  },
  {
    prefix: "newwidgetattr",
    description: "Виджет атрибута с control",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: attribute",
      "  attribute: ${2:attrId}",
      "  description: ${3:Widget Description}",
      "  control:",
      "    type: ${4:text}",
    ].join("\n"),
  },
  {
    prefix: "newwidgetlinkage",
    description: "Виджет связи с таблицей",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: linkage",
      "  linkage: ${2:linkageId}",
      "  label: ${3:Linked Objects}",
      "  side: ${4:2}",
      "  control:",
      "    type: table",
      "    addLinksView: ${5:listId}",
      "    columns:",
      "      - id: ${6:name}",
      "        attribute: name",
    ].join("\n"),
  },
  {
    prefix: "newwidgetjoin",
    description: "Виджет транзитивной связи",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: join",
      "  joinId: ${2:joinId}",
      "  attribute: ${3:Name}",
      "  label: ${4:Linked}",
    ].join("\n"),
  },
  {
    prefix: "newwidgetbulk",
    description: "Виджет bulk действия",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: action",
      "  action: ${2:actionId}",
      "  control:",
      "    type: dropdown",
    ].join("\n"),
  },
  {
    prefix: "newwidgetconv",
    description: "Виджет conversation",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: conversation",
      "  linkage: ${2:linkageId}",
      "  conversationTransports:",
      "    - uriSchema: ${3:mailto}",
    ].join("\n"),
  },
  {
    prefix: "newgroup",
    description: "Группа block",
    contexts: ["group"],
    body: [
      "- id: ${1:groupId}",
      "  type: ${2:block}",
      "  description: ${3:Group Description}",
      "  layout:",
      "    direction: column",
      "  components:",
      "    - widget: ${4:widgetId}",
    ].join("\n"),
  },
  {
    prefix: "newblock",
    description: "Блок",
    contexts: ["group"],
    body: [
      "- id: ${1:blockId}",
      "  type: block",
      "  label: ${2:Info}",
      "  layout:",
      "    direction: column",
      "    expandable: false",
      "  components:",
      "    - widget: ${3:widgetId}",
    ].join("\n"),
  },
  {
    prefix: "newtab",
    description: "Вкладка",
    contexts: ["group"],
    body: [
      "- id: ${1:tabId}",
      "  type: tab",
      "  label: ${2:Details}",
      "  components:",
      "    - block: ${3:blockId}",
    ].join("\n"),
  },
  {
    prefix: "newform",
    description: "Форма",
    contexts: ["group"],
    body: [
      "- id: ${1:formId}",
      "  type: form",
      "  layout:",
      "    direction: column",
      "  components:",
      "    - widget: ${2:editors_id}",
      "    - widget: ${3:editors_name}",
    ].join("\n"),
  },
  {
    prefix: "newgroupform",
    description: "Форма (alias)",
    contexts: ["group"],
    body: [
      "- id: ${1:formId}",
      "  type: form",
      "  layout:",
      "    direction: column",
      "  components:",
      "    - widget: ${2:editors_id}",
      "    - widget: ${3:editors_name}",
    ].join("\n"),
  },
  {
    prefix: "newgroupres",
    description: "resizable_block_pair",
    contexts: ["group"],
    body: [
      "- id: ${1:groupId}",
      "  type: resizable_block_pair",
      "  components:",
      "    - block: ${2:leftBlockId}",
      "    - block: ${3:rightBlockId}",
      "  layout:",
      "    minHeight: ${4:100px}",
      "    maxHeight: ${5:300px}",
      "    sizeRatio:",
      "      left: 50",
    ].join("\n"),
  },
  {
    prefix: "newgrouptabs",
    description: "Панель вкладок",
    contexts: ["group"],
    body: [
      "- id: ${1:groupId}",
      "  type: tabs",
      "  label: ${2:Tabs Label}",
    ].join("\n"),
  },
  {
    prefix: "newpinned",
    description: "pinnedView",
    contexts: ["viewNestedFields"],
    body: [
      "pinnedView:",
      "  block: ${1:blockId}",
      "  position: top",
      "  minHeight: ${2:20%}",
      "  maxHeight: ${3:50%}",
      "  height: ${4:30%}",
    ].join("\n"),
  },
  {
    prefix: "newfooter",
    description: "footer (modal)",
    contexts: ["viewNestedFields"],
    body: [
      "footer:",
      "  - action: ${1:actionId}",
      "    behavior: run_submit",
      "    control:",
      "      type: regular_button",
      "      icon: ${2:iconName}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // INHERIT — 3 варианта
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newinherit",
    description: "inherit (generic)",
    contexts: ["inheritSettings"],
    body: ["inherit:", "  type: ${1:append}"].join("\n"),
  },
  {
    prefix: "newinhappend",
    description: "inherit: append",
    contexts: ["inheritSettings"],
    body: ["inherit:", "  type: append"].join("\n"),
  },
  {
    prefix: "newinhexcept",
    description: "inherit: except (widget/block/action)",
    contexts: ["inheritSettings"],
    body: [
      "inherit:",
      "  type: except",
      "  except:",
      "    - widget: ${1:widgetId}",
    ].join("\n"),
  },
  {
    prefix: "newinhoverride",
    description: "inherit: override",
    contexts: ["inheritSettings"],
    body: ["inherit:", "  type: override"].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // DATA RULES
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newrule",
    description: "Правило данных",
    contexts: ["dataRuleList", "dataRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Rule Name}",
      "  target: entity",
      "  entity: ${3:Entity}",
      "  condition: !rql ${4:true}",
      "  rule:",
      "    effect: ${5:required}",
      "    attributes:",
      "      - attribute: ${6:attrId}",
    ].join("\n"),
  },
  {
    prefix: "newrulerequired",
    description: "required (condition: true)",
    contexts: ["dataRuleList", "dataRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Required Rule}",
      "  target: entity",
      "  entity: ${3:Entity}",
      "  condition: true",
      "  rule:",
      "    effect: required",
      "    attributes:",
      "      - attribute: ${4:attrId}",
    ].join("\n"),
  },
  {
    prefix: "newrulehidden",
    description: "hidden (condition: true)",
    contexts: ["dataRuleList", "dataRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Hidden Rule}",
      "  target: entity",
      "  entity: ${3:Entity}",
      "  condition: true",
      "  rule:",
      "    effect: hidden",
      "    attributes:",
      "      - attribute: ${4:attrId}",
    ].join("\n"),
  },
  {
    prefix: "newruleallowedref",
    description: "allowed для Reference",
    contexts: ["dataRuleList", "dataRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Allowed Reference}",
      "  target: entity",
      "  entity: ${3:Entity}",
      "  condition: !rql ${4:true}",
      "  rule:",
      "    effect: allowed",
      "    attributes:",
      "      - attribute: ${5:refAttr}",
      "        constraint: !rql ${6:true}",
    ].join("\n"),
  },
  {
    prefix: "newrulenested",
    description: "nested table/array",
    contexts: ["dataRuleList", "dataRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Nested Rule}",
      "  target: entity",
      "  entity: ${3:Entity}",
      "  condition: true",
      "  rule:",
      "    effect: readonly",
      "    nested:",
      "      type: ${4:table}",
      "      attributes:",
      "        - attribute: ${5:col1}",
    ].join("\n"),
  },
  {
    prefix: "newrulelinkage",
    description: "target: linkage",
    contexts: ["dataRuleList", "dataRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Linkage Rule}",
      "  target: linkage",
      "  linkage: ${3:linkageId}",
      "  condition: true",
      "  rule:",
      "    effect: required",
      "    linkages:",
      "      - linkage: ${3:linkageId}",
      "        min_count: ${4:1}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // RQL — для использования внутри !rql / condition / expression
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "rqlcountlinks",
    description: "RQL: count related links",
    contexts: ["rql"],
    body: "SELECT(count(id), FROM('current', @${1:linkageId}, @link), WHERE(eq(@link.side1, @doc.id))) > 0",
  },
  {
    prefix: "rqlcurrentuser",
    description: "RQL: current user check",
    contexts: ["rql"],
    body: "@CurrentUser = @doc.${1:createdBy}",
  },
  {
    prefix: "rqlrolecheck",
    description: "RQL: role check",
    contexts: ["rql"],
    body: "hasRole('${1:roleName}') AND NOT isSuperAdmin()",
  },
  {
    prefix: "rqltsrange",
    description: "RQL: диапазон позже даты (tsrangeAfter)",
    contexts: ["rql"],
    body: "tsrangeAfter(@doc.${1:dateRange}, TSRANGE('${2:2025-01-01}', '${3:2025-12-31}'))",
  },
  {
    prefix: "rqlhasany",
    description: "RQL: hasAny на массиве",
    contexts: ["rql"],
    body: "hasAny(@doc.${1:arrayAttr}, ['${2:a}', '${3:b}'])",
  },
  {
    prefix: "rqlinenum",
    description: "RQL: @doc IN enum",
    contexts: ["rql"],
    body: "@doc.${1:status} IN SELECT(UNNEST(ARRAY(@${2:enumId}.A, @${3:enumId}.B)))",
  },

  // ═══════════════════════════════════════════════════════════════════
  // MISC
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newmediaicon",
    description: "Иконка (icon_name)",
    contexts: ["mediaList", "media"],
    body: [
      "- id: ${1:mediaId}",
      "  description: ${2:Icon Description}",
      "  type: icon_name",
      "  iconName: ${3:iconName}",
    ].join("\n"),
  },
  {
    prefix: "newlabeltemplate",
    description: "Шаблон label",
    contexts: ["entity"],
    body: 'label: "{${1:attr1}}: {${2:attr2}}"',
  },

  // ═══════════════════════════════════════════════════════════════════
  // ATTRIBUTES — частые базовые типы
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newattrbool",
    description: "Bool",
    contexts: ["attribute"],
    body: [
      "- id: ${1:isActive}",
      "  name: ${2:Active}",
      "  dataType: Bool",
    ].join("\n"),
  },
  {
    prefix: "newattrint",
    description: "Integer",
    contexts: ["attribute"],
    body: [
      "- id: ${1:count}",
      "  name: ${2:Count}",
      "  dataType: Integer",
    ].join("\n"),
  },
  {
    prefix: "newattrfloat",
    description: "Float",
    contexts: ["attribute"],
    body: [
      "- id: ${1:score}",
      "  name: ${2:Score}",
      "  dataType: Float",
    ].join("\n"),
  },
  {
    prefix: "newattrtimestamp",
    description: "Timestamp",
    contexts: ["attribute"],
    body: [
      "- id: ${1:detectedAt}",
      "  name: ${2:Detected At}",
      "  dataType: Timestamp",
    ].join("\n"),
  },
  {
    prefix: "newattrdate",
    description: "Date",
    contexts: ["attribute"],
    body: [
      "- id: ${1:dueDate}",
      "  name: ${2:Due Date}",
      "  dataType: Date",
    ].join("\n"),
  },
  {
    prefix: "newattrurl",
    description: "Url",
    contexts: ["attribute"],
    body: [
      "- id: ${1:link}",
      "  name: ${2:Link}",
      "  dataType: Url",
    ].join("\n"),
  },
  {
    prefix: "newattruuid",
    description: "Uuid",
    contexts: ["attribute"],
    body: [
      "- id: ${1:externalId}",
      "  name: ${2:External Id}",
      "  dataType: Uuid",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // ENTITY / LINKAGE / VIEW / DATATYPE — поля элементов
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newinherits",
    description: "inherits (родительская сущность)",
    contexts: ["entity"],
    body: "inherits: ${1:domain/ParentEntity}",
  },
  {
    prefix: "newsearching",
    description: "searching блок сущности",
    contexts: ["entity"],
    body: [
      "searching:",
      "  attributes:",
      "    - attribute: ${1:name}",
    ].join("\n"),
  },
  {
    prefix: "newnamefrom",
    description: "nameFrom связи",
    contexts: ["linkageFields"],
    body: [
      "nameFrom:",
      "  side1: ${1:Contains}",
      "  side2: ${2:Belongs to}",
    ].join("\n"),
  },
  {
    prefix: "newlinkattr",
    description: "Атрибут связи",
    contexts: ["linkageAttribute"],
    body: [
      "- id: ${1:attrId}",
      "  name: ${2:Attribute Name}",
      "  dataType: String",
      "  searchable: true",
    ].join("\n"),
  },
  {
    prefix: "newsource",
    description: "source представления",
    contexts: ["viewFields"],
    body: [
      "source:",
      "  type: operational",
      "  entity: ${1:Entity}",
    ].join("\n"),
  },
  {
    prefix: "newenumview",
    description: "view цвета Enum",
    contexts: ["dataTypeFields"],
    body: [
      "view:",
      "  - value: ${1:value1}",
      '    color: "${2:#EF4444}"',
    ].join("\n"),
  },
  {
    prefix: "newworkflowview",
    description: "view цвета Workflow",
    contexts: ["dataTypeFields"],
    body: [
      "view:",
      "  - status: ${1:New}",
      '    color: "${2:#6366F1}"',
    ].join("\n"),
  },
  {
    prefix: "newenumcolor",
    description: "Цвет значения Enum",
    contexts: ["dataTypeView"],
    body: ["- value: ${1:value1}", '  color: "${2:#EF4444}"'].join("\n"),
  },
  {
    prefix: "newworkflowcolor",
    description: "Цвет статуса Workflow",
    contexts: ["dataTypeView"],
    body: ["- status: ${1:New}", '  color: "${2:#6366F1}"'].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // SEQUENCES
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newsequence",
    description: "Числовая последовательность",
    contexts: ["sequenceList", "sequence"],
    body: [
      "- id: ${1:seqId}",
      "  name: ${2:Sequence Name}",
      "  startFrom: ${3:1}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // TREES / TRANSITIVE LINKAGES
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newtree",
    description: "Дерево (hierarchy)",
    contexts: ["treeList", "tree"],
    body: [
      "- id: ${1:treeId}",
      "  name: ${2:Tree Name}",
      "  hierarchy:",
      "    entity: ${3:RootEntity}",
      "    children:",
      "      - entity: ${4:ChildEntity}",
      "        linkage: ${5:linkageId}",
    ].join("\n"),
  },
  {
    prefix: "newtransitive",
    description: "Транзитивная связь (joins)",
    contexts: ["transitiveLinkageList", "transitiveLinkage"],
    body: [
      "- id: ${1:joinTreeId}",
      "  entity: ${2:Entity}",
      "  joins:",
      "    - id: ${3:joinId}",
      "      linkage: ${4:linkageId}",
      "      entity: ${5:TargetEntity}",
    ].join("\n"),
  },
  {
    prefix: "newjoin",
    description: "Узел joins транзитивной связи",
    contexts: ["transitiveJoin"],
    body: [
      "- id: ${1:joinId}",
      "  linkage: ${2:linkageId}",
      "  entity: ${3:TargetEntity}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // MIXINS
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newmixinview",
    description: "Примесь представления (view)",
    contexts: ["mixinList", "mixin"],
    body: [
      "- id: ${1:mixinId}",
      "  type: view",
      "  entity: ${2:TargetEntity}",
      "  views:",
      "    - id: ${3:mixinViewId}",
      "      type: panel",
      "      fromView: ${4:domain/SourceView}",
      "      to:",
      "        panel: ${5:targetPanelId}",
      "      change:",
      "        add:",
      "          tabs:",
      "            tabs:",
      "              - tab: ${6:tabId}",
      "            position:",
      "              type: end",
    ].join("\n"),
  },
  {
    prefix: "newmixinlinkage",
    description: "Примесь связи (linkage)",
    contexts: ["mixinList", "mixin"],
    body: [
      "- id: ${1:mixinId}",
      "  type: linkage",
      "  linkage: ${2:linkageId}",
      "  entity:",
      "    from: ${3:SourceEntity}",
      "    to: ${4:TargetEntity}",
      "  views:",
      "    - id: ${5:mixinViewId}",
      "      type: list",
      "      to:",
      "        list: ${6:targetListId}",
      "      change:",
      "        add:",
      "          list: ${7:domain/SourceList}",
      "          position:",
      "            type: end",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // UI RULES / UI PRESETS
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newuirule",
    description: "UI-правило: скрыть виджеты (entity_view)",
    contexts: ["uiRuleList", "uiRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Hide Widgets}",
      "  target: entity_view",
      "  view: ${3:viewId}",
      "  condition: !rql ${4:true}",
      "  rule:",
      "    effect: hidden",
      "    widgets:",
      "      - widget: ${5:widgetId}",
    ].join("\n"),
  },
  {
    prefix: "newuirulelist",
    description: "UI-правило: колонки списка (list_view)",
    contexts: ["uiRuleList", "uiRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Readonly Columns}",
      "  target: list_view",
      "  view: ${3:listId}",
      "  condition: !rql ${4:true}",
      "  rule:",
      "    effect: readonly",
      "    columns:",
      "      - column: ${5:colId}",
    ].join("\n"),
  },
  {
    prefix: "newuirulepreset",
    description: "UI-правило с пресетом",
    contexts: ["uiRuleList", "uiRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Apply Preset}",
      "  target: entity_view",
      "  view: ${3:viewId}",
      "  condition: !rql ${4:true}",
      "  rule:",
      "    effect: show",
      "    widgets:",
      "      - widget: ${5:widgetId}",
      "        presets:",
      "          - preset: ${6:presetId}",
    ].join("\n"),
  },
  {
    prefix: "newuipreset",
    description: "UI-пресет (props)",
    contexts: ["uiPresetList", "uiPreset"],
    body: [
      "- id: ${1:presetId}",
      "  props:",
      "    color: ${2:red}",
      "    weight: ${3:700}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // MENUS
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newmenu",
    description: "Корневая группа меню",
    contexts: ["menuRootList", "menuRoot"],
    body: [
      "- id: ${1:menuId}",
      "  label: ${2:Menu Label}",
      "  route: ${3:/menu}",
      "  type: root_group",
      "  placement: top",
      "  items:",
      "    - id: ${4:itemId}",
      "      label: ${5:Item Label}",
      "      route: ${6:/menu/item}",
      "      type: menu",
      "      view: ${7:listId}",
    ].join("\n"),
  },
  {
    prefix: "newmenulink",
    description: "Корневой пункт меню (root_menu)",
    contexts: ["menuRootList", "menuRoot"],
    body: [
      "- id: ${1:menuId}",
      "  label: ${2:Menu Label}",
      "  route: ${3:/menu}",
      "  type: root_menu",
      "  placement: top",
      "  view: ${4:listId}",
    ].join("\n"),
  },
  {
    prefix: "newmenuitem",
    description: "Элемент группы меню",
    contexts: ["menuItem"],
    body: [
      "- id: ${1:itemId}",
      "  label: ${2:Item Label}",
      "  route: ${3:/menu/item}",
      "  type: menu",
      "  view: ${4:listId}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // ACCESS RULES / PERMISSIONS
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newaccessentity",
    description: "Права на сущность (permission)",
    contexts: ["accessRule"],
    body: [
      "- target: entity",
      "  entity: ${1:Entity}",
      "  edit:",
      "    - kind: permission",
      "      permission: ${2:permissionId}",
      "  view:",
      "    - kind: pass",
    ].join("\n"),
  },
  {
    prefix: "newaccesscondition",
    description: "Права по RQL-условию",
    contexts: ["accessRule"],
    body: [
      "- target: entity",
      "  entity: ${1:Entity}",
      "  edit:",
      "    - kind: condition",
      "      condition: !rql ${2:createdBy = ctx.actor}",
    ].join("\n"),
  },
  {
    prefix: "newaccessany",
    description: "Права на любые сущности",
    contexts: ["accessRule"],
    body: [
      "- target: any_entity",
      "  view:",
      "    - kind: pass",
      "  edit:",
      "    - kind: permission",
      "      permission: ${1:permissionId}",
    ].join("\n"),
  },
  {
    prefix: "newpermission",
    description: "Разрешение (permission)",
    contexts: ["permission"],
    body: [
      "- id: ${1:permissionId}",
      "  name: ${2:Permission Name}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // LOCALIZATIONS / COUNTER COLOR
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newlocalization",
    description: "Локализация (язык + ключи)",
    contexts: ["localization"],
    body: [
      "- language: ${1:en}",
      "  keys:",
      "    - key: ${2:Entity.attr}",
      "      to: ${3:Translation}",
    ].join("\n"),
  },
  {
    prefix: "newlockey",
    description: "Ключ перевода",
    contexts: ["localizationKey"],
    body: ["- key: ${1:Entity.attr}", "  to: ${2:Translation}"].join("\n"),
  },
  {
    prefix: "newcountercolor",
    description: "Паттерн цвета Counter",
    contexts: ["counterColorPattern"],
    body: [
      "- id: ${1:domain/patternId}",
      "  red: ${2:1w}",
      "  yellow: ${3:3d}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // DATA RULES — default
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newruledefault",
    description: "default (значение по умолчанию)",
    contexts: ["dataRuleList", "dataRule"],
    body: [
      "- id: ${1:ruleId}",
      "  name: ${2:Default Rule}",
      "  target: entity",
      "  entity: ${3:Entity}",
      "  condition: true",
      "  rule:",
      "    effect: default",
      "    attributes:",
      "      - attribute: ${4:attrId}",
      "        value: ${5:defaultValue}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // WIDGETS — служебные
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newwidgethistory",
    description: "Виджет истории",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: history",
      "  label: ${2:History}",
    ].join("\n"),
  },
  {
    prefix: "newwidgetcomments",
    description: "Виджет комментариев",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: comments",
      "  label: ${2:Comments}",
    ].join("\n"),
  },
  {
    prefix: "newwidgetcounter",
    description: "Виджет Counter с цветом",
    contexts: ["widget"],
    body: [
      "- id: ${1:widgetId}",
      "  type: attribute",
      "  attribute: ${2:counterAttr}",
      "  counterColorPattern: ${3:domain/patternId}",
    ].join("\n"),
  },

  // ═══════════════════════════════════════════════════════════════════
  // INHERIT / COMPONENTS — ссылки-элементы
  // ═══════════════════════════════════════════════════════════════════
  {
    prefix: "newcompwidget",
    description: "Ссылка на виджет (components)",
    contexts: ["inheritSettings"],
    body: "- widget: ${1:widgetId}",
  },
  {
    prefix: "newcompblock",
    description: "Ссылка на блок (components)",
    contexts: ["inheritSettings"],
    body: "- block: ${1:blockId}",
  },
];

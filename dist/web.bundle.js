import {
  init_yaml_backup,
  yamlBackups
} from "./chunks/chunk-DDYST5QS.js";
import {
  init_useModelDiff,
  useModelDiff
} from "./chunks/chunk-WLVTZ7YM.js";
import {
  exportGraphJSON,
  exportMermaid,
  exportPNG,
  exportStatsMarkdown,
  init_export
} from "./chunks/chunk-4PHPTQUQ.js";
import {
  PinButton,
  annotationsStore,
  init_PinButton,
  init_annotations
} from "./chunks/chunk-NMWMV2ST.js";
import {
  init_useOutdatedDomains,
  useOutdatedDomains
} from "./chunks/chunk-YVJN32KP.js";
import {
  init_namespace_filter,
  init_topological,
  matchesNamespace,
  simplePatternMatch
} from "./chunks/chunk-LA3UDR4G.js";
import {
  init_learning_path
} from "./chunks/chunk-IF42QQS6.js";
import {
  buildEntityIndex,
  init_entities,
  init_tree
} from "./chunks/chunk-OPH7H6WY.js";
import {
  Background$1,
  BackgroundVariant,
  Controls$1,
  Handle$1,
  MiniMap$1,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  applyEdgeChanges,
  applyNodeChanges,
  init_esm,
  useReactFlow,
  useStore,
  useViewport
} from "./chunks/chunk-EP7NR3V3.js";
import {
  ContextMenu,
  Dialog,
  HoverTooltip,
  Snackbar,
  Toast,
  init_ContextMenu,
  init_HoverTooltip,
  init_Snackbar,
  init_Toast,
  init_common
} from "./chunks/chunk-T6JK2OA4.js";
import {
  HighlightedText,
  init_HighlightedText
} from "./chunks/chunk-EAIWX4YU.js";
import "./chunks/chunk-5NMAERJJ.js";
import "./chunks/chunk-E6DVYZAD.js";
import {
  Popover,
  init_Popover
} from "./chunks/chunk-KOP7F5QJ.js";
import {
  require_react_dom
} from "./chunks/chunk-EL5Y2VS2.js";
import {
  init_useModelIndex,
  useModelIndex
} from "./chunks/chunk-XPL4IPGJ.js";
import {
  init_useMarked
} from "./chunks/chunk-UCVSF6KF.js";
import {
  init_useValidation
} from "./chunks/chunk-JMUQTI6O.js";
import {
  generateMarkdownReport,
  init_markdown
} from "./chunks/chunk-J4ARWH3S.js";
import {
  formatDate,
  formatSavedAt,
  init_format,
  plural,
  pluralFew,
  relativeTime,
  relativeTimeShort,
  sourceColor,
  sourceIcon,
  sourceLabel
} from "./chunks/chunk-6ABPYRQJ.js";
import {
  init_useNavigation,
  useNavigation
} from "./chunks/chunk-MFUFZRLP.js";
import {
  init_open_file,
  openFileInEditor
} from "./chunks/chunk-WEVTFFFX.js";
import {
  alertDialog,
  confirmDialog,
  init_dialogs
} from "./chunks/chunk-P7B2CK2Z.js";
import {
  buildInitialEdges,
  buildInitialNodes,
  computeFreshness,
  init_dependency_freshness,
  init_initial,
  init_layout,
  init_useGraphStore,
  readGraphData,
  readRefreshCommand,
  readRemoteInfo,
  runLayout,
  useGraphStore,
  useGraphStore_exports
} from "./chunks/chunk-2JAPP3AH.js";
import {
  MIcon,
  init_MIcon
} from "./chunks/chunk-FPSVI6YN.js";
import {
  require_jsx_runtime
} from "./chunks/chunk-ALVJSS5A.js";
import {
  require_react
} from "./chunks/chunk-2EQATYEB.js";
import {
  __commonJS,
  __esm,
  __toCommonJS,
  __toESM
} from "./chunks/chunk-U6HOPBI7.js";

// node_modules/react-dom/client.js
var require_client = __commonJS({
  "node_modules/react-dom/client.js"(exports) {
    "use strict";
    var m = require_react_dom();
    if (false) {
      exports.createRoot = m.createRoot;
      exports.hydrateRoot = m.hydrateRoot;
    } else {
      i = m.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
      exports.createRoot = function(c, o) {
        i.usingClientEntryPoint = true;
        try {
          return m.createRoot(c, o);
        } finally {
          i.usingClientEntryPoint = false;
        }
      };
      exports.hydrateRoot = function(c, h, o) {
        i.usingClientEntryPoint = true;
        try {
          return m.hydrateRoot(c, h, o);
        } finally {
          i.usingClientEntryPoint = false;
        }
      };
    }
    var i;
  }
});

// src/web/lib/graph-transforms.ts
function aggregateByNamespace(nodes, edges) {
  const getNs = (domainId) => {
    const parts = (domainId || "").split(".");
    return parts.slice(0, 2).join(".") || domainId;
  };
  const nodeToNs = /* @__PURE__ */ new Map();
  const nsCount = /* @__PURE__ */ new Map();
  nodes.forEach((n) => {
    const ns = getNs(n.data.domainId);
    nodeToNs.set(n.id, ns);
    nsCount.set(ns, (nsCount.get(ns) || 0) + 1);
  });
  const newNodes = Array.from(nsCount.entries()).map(
    ([ns, count]) => ({
      id: "ns_" + ns,
      type: "domainNode",
      data: {
        domainId: ns,
        label: ns,
        nodeType: "domain",
        isNamespace: true,
        childCount: count
      },
      position: { x: 0, y: 0 }
    })
  );
  const edgeAgg = /* @__PURE__ */ new Map();
  edges.forEach((e) => {
    const fromNs = nodeToNs.get(e.source);
    const toNs = nodeToNs.get(e.target);
    if (!fromNs || !toNs || fromNs === toNs)
      return;
    const key = fromNs + "__" + toNs;
    if (!edgeAgg.has(key)) {
      edgeAgg.set(key, {
        id: "ns_edge_" + fromNs + "__" + toNs,
        source: "ns_" + fromNs,
        target: "ns_" + toNs,
        count: 0,
        kinds: /* @__PURE__ */ new Set()
      });
    }
    const a = edgeAgg.get(key);
    a.count++;
    if (e.data && e.data.kind)
      a.kinds.add(e.data.kind);
  });
  const newEdges = Array.from(edgeAgg.values()).map((a) => ({
    id: a.id,
    source: a.source,
    target: a.target,
    // type — из настройки «Линии связей» (defaultEdgeOptions в GraphView).
    label: String(a.count),
    data: {
      isAggregated: true,
      count: a.count,
      kinds: Array.from(a.kinds),
      kind: "aggregated"
    },
    markerEnd: {
      type: "arrowclosed",
      color: LINKAGE_COLOR,
      width: 14,
      height: 14
    },
    style: {
      stroke: LINKAGE_COLOR,
      strokeWidth: Math.min(1 + a.count / 6, 4),
      opacity: 0.85
    }
  }));
  return { nodes: newNodes, edges: newEdges };
}
function mergeBidirectional(edges) {
  const result = [];
  const seen = /* @__PURE__ */ new Set();
  const processed = /* @__PURE__ */ new Set();
  const pairMap = /* @__PURE__ */ new Map();
  edges.forEach((e) => {
    if (!e || !e.source || !e.target)
      return;
    const key = [e.source, e.target].sort().join("__");
    if (!pairMap.has(key))
      pairMap.set(key, []);
    pairMap.get(key).push(e);
  });
  edges.forEach((e) => {
    if (processed.has(e.id))
      return;
    const key = [e.source, e.target].sort().join("__");
    const group = pairMap.get(key) || [];
    let forward = null;
    let backward = null;
    for (const g of group) {
      if (processed.has(g.id))
        continue;
      if (g.source === e.source && g.target === e.target && !forward)
        forward = g;
      else if (g.source === e.target && g.target === e.source && !backward)
        backward = g;
    }
    if (forward && backward) {
      const stableId = "bi__" + [forward.id, backward.id].sort().join("__");
      if (!seen.has(stableId)) {
        seen.add(stableId);
        result.push(
          Object.assign({}, forward, {
            id: stableId,
            source: forward.source,
            target: forward.target,
            markerStart: {
              type: "arrowclosed",
              color: forward.markerEnd ? forward.markerEnd.color : LINKAGE_COLOR,
              width: 12,
              height: 12
            },
            data: Object.assign({}, forward.data, {
              isBidirectional: true,
              reverseEdgeId: backward.id,
              refCount: (forward.data && forward.data.refCount || 0) + (backward.data && backward.data.refCount || 0)
            })
          })
        );
      }
      processed.add(forward.id);
      processed.add(backward.id);
    } else {
      if (!seen.has(e.id)) {
        seen.add(e.id);
        result.push(e);
      }
      processed.add(e.id);
    }
  });
  return result;
}
var LINKAGE_COLOR, FQID_COLOR;
var init_graph_transforms = __esm({
  "src/web/lib/graph-transforms.ts"() {
    "use strict";
    LINKAGE_COLOR = "#6366a1";
    FQID_COLOR = "#4b7c6c";
  }
});

// src/web/lib/rules.ts
function evaluateRules(edges, nodes, rules) {
  if (!Array.isArray(edges) || !Array.isArray(nodes) || !Array.isArray(rules)) {
    return [];
  }
  const violations = [];
  const nodeById = /* @__PURE__ */ new Map();
  nodes.forEach((n) => nodeById.set(n.id, n));
  edges.forEach((e) => {
    const src = nodeById.get(e.source);
    const tgt = nodeById.get(e.target);
    if (!src || !tgt)
      return;
    const fromId = (src.data.domainId || "").toLowerCase();
    const toId = (tgt.data.domainId || "").toLowerCase();
    rules.forEach((rule) => {
      if (!rule.from || !rule.to)
        return;
      if (simplePatternMatch(fromId, rule.from.toLowerCase()) && simplePatternMatch(toId, rule.to.toLowerCase())) {
        violations.push({
          ruleId: rule.id,
          rule,
          edgeId: e.id,
          fromId: src.data.domainId,
          toId: tgt.data.domainId,
          severity: rule.action || "warn"
        });
      }
    });
  });
  return violations;
}
var init_rules = __esm({
  "src/web/lib/rules.ts"() {
    "use strict";
    init_namespace_filter();
  }
});

// src/web/hooks/useGraphFilters.ts
function useGraphFilters() {
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const filters = useGraphStore((s) => s.filters);
  const namespaceFilter = useGraphStore((s) => s.namespaceFilter);
  const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
  const bookmarksOnly = useGraphStore((s) => s.bookmarksOnly);
  const bookmarks = useGraphStore((s) => s.bookmarks);
  const onlyInvalid = useGraphStore((s) => s.onlyInvalid);
  const validationResults = useGraphStore((s) => s.validationResults);
  const hiddenNodeIds = useGraphStore((s) => s.hiddenNodeIds);
  const tagFilters = useGraphStore((s) => s.tagFilters);
  const nsMode = useGraphStore((s) => s.nsMode);
  const bidirectional = useGraphStore((s) => s.bidirectional);
  const showViolationsOnly = useGraphStore((s) => s.showViolationsOnly);
  const layoutType = useGraphStore((s) => s.layoutType);
  const compact = useGraphStore((s) => s.compact);
  const display = (0, import_react.useMemo)(() => {
    if (!nsMode)
      return { nodes, edges };
    const agg = aggregateByNamespace(nodes, edges);
    const aggWithCompact = agg.nodes.map((n) => ({
      ...n,
      data: { ...n.data, __compact: compact }
    }));
    const effectiveLayout = layoutType === "TB" ? "TB" : layoutType === "force" ? "force" : layoutType === "circular" ? "circular" : "LR";
    const result = runLayout(aggWithCompact, agg.edges, effectiveLayout);
    return { nodes: result.nodes, edges: agg.edges };
  }, [nodes, edges, nsMode, layoutType, compact]);
  const displayNodes = display.nodes;
  const displayEdges = display.edges;
  const connected = (0, import_react.useMemo)(() => {
    const s = /* @__PURE__ */ new Set();
    displayEdges.forEach((e) => {
      s.add(e.source);
      s.add(e.target);
    });
    return s;
  }, [displayEdges]);
  const connectedAmongVisible = (0, import_react.useMemo)(() => {
    const baseIds = /* @__PURE__ */ new Set();
    for (const n of displayNodes) {
      if (n.type === "clusterNode") {
        baseIds.add(n.id);
        continue;
      }
      if (hiddenNodeIds.has(n.id))
        continue;
      if (bookmarksOnly && !bookmarks.has(n.id))
        continue;
      if (tagFilters.size > 0) {
        const nodeTags = (n.data.tags || []).map(
          (t2) => String(t2).toLowerCase()
        );
        let matchesAny = false;
        tagFilters.forEach((tag) => {
          if (nodeTags.indexOf(tag.toLowerCase()) !== -1)
            matchesAny = true;
        });
        if (!matchesAny)
          continue;
      }
      if (onlyInvalid) {
        const v = validationResults?.get(n.data.domainId);
        if (!v || v.status !== "invalid")
          continue;
      }
      const t = n.data.nodeType;
      if (t === "domain" && !filters.domain)
        continue;
      if (t === "broken" && !filters.broken)
        continue;
      if (t === "missing" && !filters.missing)
        continue;
      if (namespaceFilter && !matchesNamespace(n.data.domainId, namespaceFilter))
        continue;
      baseIds.add(n.id);
    }
    const conn = /* @__PURE__ */ new Set();
    displayEdges.forEach((e) => {
      if (!baseIds.has(e.source) || !baseIds.has(e.target))
        return;
      conn.add(e.source);
      conn.add(e.target);
    });
    return conn;
  }, [
    displayNodes,
    displayEdges,
    hiddenNodeIds,
    bookmarks,
    bookmarksOnly,
    tagFilters,
    onlyInvalid,
    validationResults,
    filters,
    namespaceFilter
  ]);
  const bidirectionalEdges = (0, import_react.useMemo)(() => {
    if (!bidirectional)
      return displayEdges;
    return mergeBidirectional(displayEdges);
  }, [displayEdges, bidirectional]);
  const filteredNodes = (0, import_react.useMemo)(() => {
    return displayNodes.filter((n) => {
      if (n.type === "clusterNode")
        return true;
      if (hiddenNodeIds.has(n.id))
        return false;
      if (bookmarksOnly && !bookmarks.has(n.id))
        return false;
      if (tagFilters.size > 0) {
        const nodeTags = (n.data.tags || []).map(
          (t2) => String(t2).toLowerCase()
        );
        let matchesAny = false;
        tagFilters.forEach((tag) => {
          if (nodeTags.indexOf(tag.toLowerCase()) !== -1)
            matchesAny = true;
        });
        if (!matchesAny)
          return false;
      }
      if (onlyInvalid) {
        const v = validationResults ? validationResults.get(n.data.domainId) : null;
        if (!v || v.status !== "invalid")
          return false;
      }
      const t = n.data.nodeType;
      if (t === "domain" && !filters.domain)
        return false;
      if (t === "broken" && !filters.broken)
        return false;
      if (t === "missing" && !filters.missing)
        return false;
      if (namespaceFilter && !matchesNamespace(n.data.domainId, namespaceFilter))
        return false;
      if (isolatedOnly && (t !== "domain" || connectedAmongVisible.has(n.id)))
        return false;
      return true;
    });
  }, [
    displayNodes,
    filters,
    namespaceFilter,
    isolatedOnly,
    connected,
    hiddenNodeIds,
    bookmarks,
    bookmarksOnly,
    onlyInvalid,
    validationResults,
    tagFilters
  ]);
  const rules = useGraphStore((s) => s.rules);
  const ruleViolationsByEdge = (0, import_react.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    if (!Array.isArray(rules) || rules.length === 0)
      return m;
    const violations = evaluateRules(displayEdges, displayNodes, rules);
    violations.forEach((v) => {
      if (!m.has(v.edgeId))
        m.set(v.edgeId, []);
      m.get(v.edgeId).push(v);
    });
    return m;
  }, [displayEdges, displayNodes, rules]);
  const filteredEdges = (0, import_react.useMemo)(() => {
    const ids = new Set(filteredNodes.map((n) => n.id));
    return bidirectionalEdges.filter((e) => {
      if (!ids.has(e.source) || !ids.has(e.target))
        return false;
      if (showViolationsOnly && !ruleViolationsByEdge.has(e.id))
        return false;
      const kind = e.data && e.data.kind;
      if (kind === "linkage" && !filters.linkage)
        return false;
      if (kind === "fqid" && !filters.fqid)
        return false;
      return true;
    });
  }, [
    bidirectionalEdges,
    filteredNodes,
    filters.linkage,
    filters.fqid,
    showViolationsOnly,
    ruleViolationsByEdge
  ]);
  const counts = (0, import_react.useMemo)(
    () => ({
      domain: nodes.filter((n) => n.data.nodeType === "domain").length,
      missing: nodes.filter((n) => n.data.nodeType === "missing").length,
      broken: nodes.filter((n) => n.data.nodeType === "broken").length,
      linkage: edges.filter((e) => e.data && e.data.kind === "linkage").length,
      fqid: edges.filter((e) => e.data && e.data.kind === "fqid").length
    }),
    [nodes, edges]
  );
  const isolatedCount = (0, import_react.useMemo)(() => {
    const conn = /* @__PURE__ */ new Set();
    edges.forEach((e) => {
      conn.add(e.source);
      conn.add(e.target);
    });
    return nodes.filter((n) => n.data.nodeType === "domain" && !conn.has(n.id)).length;
  }, [nodes, edges]);
  const filteredIdsHash = (0, import_react.useMemo)(
    () => filteredNodes.map((n) => n.id).sort().join(","),
    [filteredNodes]
  );
  return {
    displayNodes,
    displayEdges,
    filteredNodes,
    filteredEdges,
    bidirectionalEdges,
    counts,
    isolatedCount,
    connected,
    filteredIdsHash
  };
}
var import_react;
var init_useGraphFilters = __esm({
  "src/web/hooks/useGraphFilters.ts"() {
    "use strict";
    import_react = __toESM(require_react());
    init_useGraphStore();
    init_namespace_filter();
    init_graph_transforms();
    init_graph_transforms();
    init_layout();
    init_rules();
  }
});

// src/web/lib/algorithms/reachable.ts
function findReachable(startId, depth, edges) {
  const inAdj = /* @__PURE__ */ new Map();
  const outAdj = /* @__PURE__ */ new Map();
  edges.forEach((e) => {
    if (!outAdj.has(e.source))
      outAdj.set(e.source, []);
    outAdj.get(e.source).push(e.target);
    if (!inAdj.has(e.target))
      inAdj.set(e.target, []);
    inAdj.get(e.target).push(e.source);
  });
  const visited = /* @__PURE__ */ new Set([startId]);
  const queue = [{ id: startId, d: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.d >= depth)
      continue;
    const neighbors = (outAdj.get(cur.id) || []).concat(
      inAdj.get(cur.id) || []
    );
    for (const n of neighbors) {
      if (visited.has(n))
        continue;
      visited.add(n);
      queue.push({ id: n, d: cur.d + 1 });
    }
  }
  return visited;
}
var init_reachable = __esm({
  "src/web/lib/algorithms/reachable.ts"() {
    "use strict";
  }
});

// src/web/hooks/useGraphHighlight.ts
function useGraphHighlight(filteredEdges, edgesForFocus) {
  const pathResult = useGraphStore((s) => s.pathResult);
  const cycleHighlight = useGraphStore((s) => s.cycleHighlight);
  const focusNode = useGraphStore((s) => s.focusNode);
  const focusDepth = useGraphStore((s) => s.focusDepth);
  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  return (0, import_react2.useMemo)(() => {
    if (pathResult) {
      return {
        nodes: new Set(pathResult.nodes),
        edges: new Set(pathResult.edges),
        color: PATH_COLOR,
        type: "path"
      };
    }
    if (cycleHighlight) {
      const active = cycleHighlight.cycles[cycleHighlight.activeIndex];
      if (active && active.nodeIds.size > 0) {
        return {
          nodes: active.nodeIds,
          edges: active.edgeIds,
          color: CYCLE_COLOR,
          type: "cycle"
        };
      }
    }
    if (focusNode) {
      const reachable = findReachable(focusNode, focusDepth, edgesForFocus);
      const focusEdges = /* @__PURE__ */ new Set();
      edgesForFocus.forEach((e) => {
        if (reachable.has(e.source) && reachable.has(e.target))
          focusEdges.add(e.id);
      });
      return {
        nodes: reachable,
        edges: focusEdges,
        color: FOCUS_COLOR,
        type: "focus"
      };
    }
    if (selectedNodeId) {
      const nodeIds = /* @__PURE__ */ new Set([selectedNodeId]);
      const edgeIds = /* @__PURE__ */ new Set();
      filteredEdges.forEach((e) => {
        if (e.source === selectedNodeId || e.target === selectedNodeId) {
          edgeIds.add(e.id);
          nodeIds.add(e.source);
          nodeIds.add(e.target);
        }
      });
      return {
        nodes: nodeIds,
        edges: edgeIds,
        color: SELECTED_COLOR,
        type: "selected",
        soft: true
      };
    }
    return null;
  }, [
    focusNode,
    selectedNodeId,
    focusDepth,
    cycleHighlight,
    pathResult,
    filteredEdges,
    edgesForFocus
  ]);
}
var import_react2, PATH_COLOR, CYCLE_COLOR, FOCUS_COLOR, SELECTED_COLOR;
var init_useGraphHighlight = __esm({
  "src/web/hooks/useGraphHighlight.ts"() {
    "use strict";
    import_react2 = __toESM(require_react());
    init_useGraphStore();
    init_reachable();
    PATH_COLOR = "#fbbf24";
    CYCLE_COLOR = "#f97316";
    FOCUS_COLOR = "#22d3ee";
    SELECTED_COLOR = "#818cf8";
  }
});

// src/web/lib/heatmap.ts
function hexToRgb(h) {
  const r = parseInt(h.slice(1, 3), 16);
  const g = parseInt(h.slice(3, 5), 16);
  const b = parseInt(h.slice(5, 7), 16);
  return [r, g, b];
}
function lerp(a, b, k) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}
function heatColor(value, min, max, scheme) {
  if (max === min)
    return scheme.mid;
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  let from;
  let to;
  let k;
  if (t < 0.5) {
    from = hexToRgb(scheme.low);
    to = hexToRgb(scheme.mid);
    k = t * 2;
  } else {
    from = hexToRgb(scheme.mid);
    to = hexToRgb(scheme.high);
    k = (t - 0.5) * 2;
  }
  const rgb = lerp(from, to, k);
  return "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")";
}
var HEATMAPS;
var init_heatmap = __esm({
  "src/web/lib/heatmap.ts"() {
    "use strict";
    HEATMAPS = {
      health: { label: "Health", low: "#dc2626", mid: "#f59e0b", high: "#10b981" },
      degree: { label: "\u0421\u0432\u044F\u0437\u0435\u0439", low: "#334155", mid: "#3b82f6", high: "#10b981" },
      entities: {
        label: "Entities",
        low: "#334155",
        mid: "#8b5cf6",
        high: "#ec4899"
      },
      fqid: {
        label: "FQID-\u0441\u0441\u044B\u043B\u043E\u043A",
        low: "#334155",
        mid: "#0891b2",
        high: "#22d3ee"
      }
    };
  }
});

// src/web/hooks/useHeatmapValues.ts
function useHeatmapValues(displayNodes, displayEdges, healthMap) {
  const heatmap = useGraphStore((s) => s.heatmap);
  return (0, import_react3.useMemo)(() => {
    if (heatmap === "none")
      return null;
    const map = /* @__PURE__ */ new Map();
    const values = [];
    displayNodes.forEach((n) => {
      let v = 0;
      if (heatmap === "health") {
        const h = healthMap.get(n.id);
        v = h && typeof h === "object" ? h.score || 0 : typeof h === "number" ? h : 0;
      } else if (heatmap === "degree") {
        let d = 0;
        displayEdges.forEach((e) => {
          if (e.source === n.id)
            d++;
          if (e.target === n.id)
            d++;
        });
        v = d;
      } else if (heatmap === "entities") {
        v = n.data.entitiesCount || 0;
      } else if (heatmap === "fqid") {
        v = (n.data.fqidRefs || []).length;
      }
      map.set(n.id, v);
      values.push(v);
    });
    const min = values.length ? Math.min(...values) : 0;
    const max = values.length ? Math.max(...values) : 1;
    return { map, min, max, scheme: HEATMAPS[heatmap] };
  }, [heatmap, displayNodes, displayEdges, healthMap]);
}
var import_react3;
var init_useHeatmapValues = __esm({
  "src/web/hooks/useHeatmapValues.ts"() {
    "use strict";
    import_react3 = __toESM(require_react());
    init_useGraphStore();
    init_heatmap();
  }
});

// src/web/hooks/useVisibleNodes.ts
function useVisibleNodes(filteredNodes, highlight, healthMap, heatmapValues) {
  const compact = useGraphStore((s) => s.compact);
  const pathResult = useGraphStore((s) => s.pathResult);
  const diffMode = useGraphStore((s) => s.diffMode);
  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const topoLevelMap = useGraphStore((s) => s.topoLevelMap);
  const validationResults = useGraphStore((s) => s.validationResults);
  const bookmarks = useGraphStore((s) => s.bookmarks);
  const hiddenNodeIds = useGraphStore((s) => s.hiddenNodeIds);
  const tooltipsEnabled = useGraphStore((s) => s.tooltipsEnabled);
  return (0, import_react4.useMemo)(() => {
    const pathEndpoints = pathResult ? /* @__PURE__ */ new Set([
      pathResult.nodes[0],
      pathResult.nodes[pathResult.nodes.length - 1]
    ]) : null;
    const hasHighlight = !!(highlight || diffMode || topoLevelMap || validationResults || heatmapValues);
    return filteredNodes.map((n) => {
      const h = healthMap.get(n.id);
      const healthScore = h && typeof h === "object" ? h.score : typeof h === "number" ? h : null;
      const healthBreakdown = h && typeof h === "object" ? h.breakdown || [] : [];
      const topoLvl = topoLevelMap ? topoLevelMap.get(n.data.domainId) : null;
      const validation = validationResults ? validationResults.get(n.data.domainId) : null;
      const isInvalid = validation && validation.status === "invalid";
      const isBookmarked = bookmarks.has(n.id);
      let heatColorValue;
      if (heatmapValues) {
        const v = heatmapValues.map.get(n.id) || 0;
        heatColorValue = heatColor(
          v,
          heatmapValues.min,
          heatmapValues.max,
          heatmapValues.scheme
        );
      }
      const baseData = {
        ...n.data,
        health: healthScore,
        healthBreakdown,
        __compact: compact,
        __topoLevel: topoLvl,
        __invalid: isInvalid,
        __validationStatus: validation ? validation.status : null,
        __validationDiagnostics: validation && validation.diagnostics ? validation.diagnostics : [],
        __validationCount: validation && validation.diagnostics ? validation.diagnostics.length : 0,
        __bookmarked: isBookmarked,
        __tooltipsEnabled: tooltipsEnabled,
        __heatColor: heatColorValue
      };
      if (!hasHighlight && !selectedNodeId && hiddenNodeIds.size === 0) {
        return { ...n, data: baseData, selected: false };
      }
      const dimmed = highlight && !highlight.soft ? !highlight.nodes.has(n.id) : false;
      const inPath = !!(highlight && highlight.type === "path" && highlight.nodes.has(n.id));
      const isPathEndpoint = !!(pathEndpoints && pathEndpoints.has(n.id));
      const isAdded = !!(diffMode && diffMode.addedNodes.has(n.id));
      return {
        ...n,
        style: { opacity: dimmed ? 0.12 : 1, transition: "opacity 0.2s" },
        data: {
          ...baseData,
          dimmed,
          __inPath: inPath,
          __isPathEndpoint: isPathEndpoint,
          __isAdded: isAdded,
          __selectedHighlight: !!(highlight && highlight.soft && highlight.nodes.has(n.id) && n.id === selectedNodeId)
        },
        selected: n.id === selectedNodeId
      };
    });
  }, [
    filteredNodes,
    highlight,
    compact,
    pathResult,
    diffMode,
    healthMap,
    selectedNodeId,
    topoLevelMap,
    validationResults,
    bookmarks,
    hiddenNodeIds,
    heatmapValues,
    tooltipsEnabled
  ]);
}
var import_react4;
var init_useVisibleNodes = __esm({
  "src/web/hooks/useVisibleNodes.ts"() {
    "use strict";
    import_react4 = __toESM(require_react());
    init_useGraphStore();
    init_heatmap();
  }
});

// src/web/hooks/useVisibleEdges.ts
function useVisibleEdges(edgesForRender, highlight, violationsByEdge) {
  const diffMode = useGraphStore((s) => s.diffMode);
  const rulesHighlighted = useGraphStore((s) => s.rulesHighlighted);
  const selectedEdgeId = useGraphStore((s) => s.selectedEdgeId);
  return (0, import_react5.useMemo)(() => {
    const isStrictHighlight = highlight && (highlight.type === "path" || highlight.type === "cycle" || highlight.type === "focus");
    let baseEdges = edgesForRender;
    if (isStrictHighlight) {
      baseEdges = edgesForRender.filter((e) => {
        const eid = e.data && e.data.originalId || e.id;
        return highlight.edges.has(e.id) || highlight.edges.has(eid);
      });
    }
    const hasHighlight = highlight || diffMode || selectedEdgeId || rulesHighlighted && violationsByEdge.size > 0;
    if (!hasHighlight)
      return baseEdges;
    return baseEdges.map((e) => {
      const isSelected = e.id === selectedEdgeId;
      const hl = highlight && (highlight.edges.has(e.id) || e.data && e.data.originalId && highlight.edges.has(e.data.originalId));
      const baseColor = e.data && e.data.kind === "linkage" ? LINKAGE_COLOR2 : e.data && e.data.kind === "fqid" ? FQID_COLOR2 : LINKAGE_COLOR2;
      let stroke = baseColor;
      let opacity = 0.5;
      let strokeWidth = e.style && e.style.strokeWidth || 1;
      let animated = false;
      if (highlight) {
        if (highlight.soft) {
          if (hl) {
            stroke = highlight.color;
            opacity = 0.9;
            strokeWidth = e.data?.kind === "linkage" ? 2.2 : 1.8;
          }
        } else {
          opacity = hl ? 1 : 0.06;
          strokeWidth = hl ? e.data?.kind === "linkage" ? 3 : 2 : strokeWidth;
          animated = !!hl && (highlight.type === "path" || highlight.type === "cycle");
          if (hl)
            stroke = highlight.color;
        }
      }
      if (diffMode) {
        if (diffMode.addedEdges.has(e.id)) {
          stroke = DIFF_ADDED;
          opacity = 1;
          strokeWidth = 3;
          animated = true;
        } else if (diffMode.removedEdges.has(e.id)) {
          stroke = DIFF_REMOVED;
          opacity = 1;
          strokeWidth = 3;
        }
      }
      if (rulesHighlighted && violationsByEdge.has(e.id)) {
        const v = violationsByEdge.get(e.id);
        const hasForbid = v.some((x) => x.severity === "forbid");
        stroke = hasForbid ? "#dc2626" : "#f59e0b";
        opacity = 1;
        strokeWidth = 3.5;
        animated = true;
      }
      if (isSelected) {
        stroke = "#fbbf24";
        opacity = 1;
        strokeWidth = 4;
        animated = true;
      }
      return {
        ...e,
        animated,
        style: { ...e.style, stroke, opacity, strokeWidth },
        markerEnd: { ...e.markerEnd, color: stroke },
        markerStart: e.markerStart ? { ...e.markerStart, color: stroke } : void 0
      };
    });
  }, [
    edgesForRender,
    highlight,
    diffMode,
    rulesHighlighted,
    violationsByEdge,
    selectedEdgeId
  ]);
}
var import_react5, DIFF_ADDED, DIFF_REMOVED, LINKAGE_COLOR2, FQID_COLOR2;
var init_useVisibleEdges = __esm({
  "src/web/hooks/useVisibleEdges.ts"() {
    "use strict";
    import_react5 = __toESM(require_react());
    init_useGraphStore();
    DIFF_ADDED = "#22c55e";
    DIFF_REMOVED = "#ef4444";
    LINKAGE_COLOR2 = "#6366a1";
    FQID_COLOR2 = "#4b7c6c";
  }
});

// src/web/hooks/useTooltip.ts
function useTooltip() {
  const setTooltip = useGraphStore((s) => s.setTooltip);
  const hideTimer = (0, import_react6.useRef)(null);
  const cache = (0, import_react6.useRef)(/* @__PURE__ */ new Map());
  (0, import_react6.useEffect)(() => {
    const onMove = (e) => {
      window.__lastMouse = { x: e.clientX, y: e.clientY };
    };
    document.addEventListener("mousemove", onMove);
    return () => document.removeEventListener("mousemove", onMove);
  }, []);
  (0, import_react6.useEffect)(() => {
    const onShow = () => {
      if (!window.__healthTooltip)
        return;
      const ht = window.__healthTooltip;
      useGraphStore.getState().setTooltip({
        html: ht.html,
        x: ht.x + 12,
        y: ht.y + 12,
        anchorX: ht.x,
        anchorY: ht.y
      });
    };
    const onHide = () => useGraphStore.getState().setTooltip(null);
    document.addEventListener("show-health-tooltip", onShow);
    document.addEventListener("hide-health-tooltip", onHide);
    return () => {
      document.removeEventListener("show-health-tooltip", onShow);
      document.removeEventListener("hide-health-tooltip", onHide);
    };
  }, []);
  const show = (0, import_react6.useCallback)(
    (html, event) => {
      if (hideTimer.current)
        clearTimeout(hideTimer.current);
      setTooltip({
        html,
        x: event.clientX + 16,
        y: event.clientY + 16,
        anchorX: event.clientX,
        anchorY: event.clientY
      });
    },
    [setTooltip]
  );
  const scheduleHide = (0, import_react6.useCallback)(() => {
    if (hideTimer.current)
      clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (window.__tooltipHovered)
        return;
      const el = document.querySelector(".tooltip");
      const m = window.__lastMouse;
      if (el && m) {
        const rect = el.getBoundingClientRect();
        const pad = 40;
        if (m.x >= rect.left - pad && m.x <= rect.right + pad && m.y >= rect.top - pad && m.y <= rect.bottom + pad) {
          scheduleHide();
          return;
        }
      }
      useGraphStore.getState().setTooltip(null);
    }, HIDE_DELAY);
  }, []);
  const hide = (0, import_react6.useCallback)(() => {
    if (hideTimer.current)
      clearTimeout(hideTimer.current);
    useGraphStore.getState().setTooltip(null);
    window.__tooltipHovered = false;
  }, []);
  const showForNode = (0, import_react6.useCallback)(
    (nodeId, htmlBuilder, event) => {
      if (hideTimer.current)
        clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        let html = cache.current.get(nodeId);
        if (!html) {
          html = htmlBuilder();
          cache.current.set(nodeId, html);
        }
        show(html, event);
      }, SHOW_DELAY);
    },
    [show]
  );
  const clearCache = (0, import_react6.useCallback)(() => {
    cache.current.clear();
  }, []);
  return (0, import_react6.useMemo)(
    () => ({ show, hide, scheduleHide, showForNode, clearCache }),
    [show, hide, scheduleHide, showForNode, clearCache]
  );
}
var import_react6, HIDE_DELAY, SHOW_DELAY;
var init_useTooltip = __esm({
  "src/web/hooks/useTooltip.ts"() {
    "use strict";
    import_react6 = __toESM(require_react());
    init_useGraphStore();
    HIDE_DELAY = 250;
    SHOW_DELAY = 120;
  }
});

// src/web/lib/fit.ts
function getFocusTargetNodes(state) {
  const ch = state.cycleHighlight;
  if (ch) {
    const active = ch.cycles[ch.activeIndex];
    if (active && active.nodeIds.size > 0) {
      return state.nodes.filter((n) => active.nodeIds.has(n.id));
    }
  }
  const path = state.pathResult;
  if (path && path.nodes.length > 0) {
    const ids = new Set(path.nodes);
    return state.nodes.filter((n) => ids.has(n.id));
  }
  if (state.focusNode) {
    const ids = /* @__PURE__ */ new Set([state.focusNode]);
    state.edges.forEach((e) => {
      if (e.source === state.focusNode)
        ids.add(e.target);
      if (e.target === state.focusNode)
        ids.add(e.source);
    });
    return state.nodes.filter((n) => ids.has(n.id));
  }
  return state.nodes;
}
function fitActiveOrAll() {
  if (pendingFit)
    return;
  pendingFit = true;
  const state = (init_useGraphStore(), __toCommonJS(useGraphStore_exports)).useGraphStore.getState();
  const rf = state.rfInstance;
  if (!rf)
    return;
  const nodes = getFocusTargetNodes(state);
  if (nodes.length === 0) {
    try {
      rf.fitView({ duration: 500, padding: 0.2 });
    } catch {
    }
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      pendingFit = false;
      try {
        rf.fitView({
          nodes: nodes.map((n) => ({ id: n.id })),
          padding: 0.3,
          duration: 500
        });
      } catch (e) {
        console.warn("[fit] fitView failed:", e);
        try {
          rf.fitView({ duration: 500, padding: 0.2 });
        } catch {
        }
      }
    });
  });
}
var pendingFit;
var init_fit = __esm({
  "src/web/lib/fit.ts"() {
    "use strict";
    pendingFit = false;
  }
});

// src/web/hooks/useHotkeys.ts
function useHotkeys() {
  const pushNav = useGraphStore((s) => s.pushNav);
  const navBack = useGraphStore((s) => s.navBack);
  const navForward = useGraphStore((s) => s.navForward);
  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const toggleBookmark = useGraphStore((s) => s.toggleBookmark);
  const setSearchOpen = useGraphStore((s) => s.setSearchOpen);
  const searchOpen = useGraphStore((s) => s.searchOpen);
  const setHelpOpen = useGraphStore((s) => s.setHelpOpen);
  const setHotkeysOpen = useGraphStore((s) => s.setHotkeysOpen);
  const setRulesOpen = useGraphStore((s) => s.setRulesOpen);
  const setIsolatedOnly = useGraphStore((s) => s.setIsolatedOnly);
  const setNsMode = useGraphStore((s) => s.setNsMode);
  const setFilters = useGraphStore((s) => s.setFilters);
  const setTooltipsEnabled = useGraphStore((s) => s.setTooltipsEnabled);
  const setSidePanelEnabled = useGraphStore((s) => s.setSidePanelEnabled);
  const rfInstance = useGraphStore((s) => s.rfInstance);
  const setFocusNode = useGraphStore((s) => s.setFocusNode);
  const setSelectedNodeId = useGraphStore((s) => s.setSelectedNodeId);
  const setSelectedEdgeId = useGraphStore((s) => s.setSelectedEdgeId);
  const setCycleHighlight = useGraphStore((s) => s.setCycleHighlight);
  const setPathResult = useGraphStore((s) => s.setPathResult);
  const setPathSel = useGraphStore((s) => s.setPathSel);
  const setPathMode = useGraphStore((s) => s.setPathMode);
  const setContextMenu = useGraphStore((s) => s.setContextMenu);
  const cycleHighlight = useGraphStore((s) => s.cycleHighlight);
  const setActiveCycleIndex = useGraphStore((s) => s.setActiveCycleIndex);
  (0, import_react7.useEffect)(() => {
    const handler = (e) => {
      try {
        const target = e.target;
        if (target) {
          const tag = target.tagName || "";
          if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT")
            return;
          if (target.isContentEditable)
            return;
        }
        const ctrl = e.ctrlKey || e.metaKey;
        const alt = e.altKey;
        const shift = e.shiftKey;
        const code = e.code;
        const k = e.key;
        if (cycleHighlight && cycleHighlight.cycles.length > 1) {
          if (k === "[") {
            e.preventDefault();
            setActiveCycleIndex(cycleHighlight.activeIndex - 1);
            return;
          }
          if (k === "]") {
            e.preventDefault();
            setActiveCycleIndex(cycleHighlight.activeIndex + 1);
            return;
          }
        }
        if (ctrl && !shift && !alt && code === "KeyK") {
          e.preventDefault();
          setSearchOpen(true);
          return;
        }
        if (shift && k === "Tab") {
          e.preventDefault();
          setSearchOpen(!searchOpen);
          return;
        }
        if (alt && k === "ArrowLeft") {
          e.preventDefault();
          navBack();
          return;
        }
        if (alt && k === "ArrowRight") {
          e.preventDefault();
          navForward();
          return;
        }
        if (ctrl && shift && !alt) {
          if (code === "KeyE") {
            e.preventDefault();
            useGraphStore.getState().setEntityCatalogInitialFqid(null);
            useGraphStore.getState().setEntityCatalogOpen(true);
            return;
          }
          if (code === "KeyA") {
            e.preventDefault();
            useGraphStore.getState().setAttributeFinderOpen(true);
            return;
          }
          if (code === "KeyJ") {
            e.preventDefault();
            useGraphStore.getState().setLinkageFinderOpen(true);
            return;
          }
          if (code === "KeyQ") {
            e.preventDefault();
            useGraphStore.getState().setRqlSandboxOpen(true);
            return;
          }
          if (code === "KeyM") {
            e.preventDefault();
            useGraphStore.getState().setEntityMatrixOpen(true);
            return;
          }
          if (code === "KeyK") {
            e.preventDefault();
            useGraphStore.getState().setEntityGraphOpen(true);
            return;
          }
          if (code === "KeyV") {
            e.preventDefault();
            useGraphStore.getState().setModelValidationOpen(true);
            return;
          }
          if (code === "KeyG") {
            e.preventDefault();
            useGraphStore.getState().setGlossaryOpen(true);
            return;
          }
          if (code === "KeyL") {
            e.preventDefault();
            useGraphStore.getState().setLintOpen(true);
            return;
          }
          if (code === "KeyB") {
            e.preventDefault();
            useGraphStore.getState().setAttributeMatrixOpen(true);
            return;
          }
          if (code === "KeyY") {
            e.preventDefault();
            useGraphStore.getState().setMartinOpen(true);
            return;
          }
          if (code === "KeyU") {
            e.preventDefault();
            useGraphStore.getState().setYamlFulltextSearchOpen(true);
            return;
          }
          if (code === "KeyR") {
            e.preventDefault();
            useGraphStore.getState().setViewGraphOpen(true);
            return;
          }
          if (code === "KeyO") {
            e.preventDefault();
            useGraphStore.getState().setChangelogOpen(true);
            return;
          }
          if (code === "KeyP") {
            e.preventDefault();
            useGraphStore.getState().setPiiOpen(true);
            return;
          }
          if (code === "KeyH") {
            e.preventDefault();
            useGraphStore.getState().setHealthDashboardOpen(true);
            return;
          }
        }
        if (ctrl || alt)
          return;
        if (code === "KeyQ" && !ctrl && !alt) {
          e.preventDefault();
          useGraphStore.getState().setYamlFulltextSearchOpen(true);
          return;
        }
        if (code === "KeyF") {
          e.preventDefault();
          fitActiveOrAll();
          return;
        }
        if (code === "KeyI") {
          e.preventDefault();
          setIsolatedOnly((v) => !v);
          return;
        }
        if (code === "KeyS") {
          e.preventDefault();
          setNsMode((v) => !v);
          return;
        }
        if (code === "KeyT") {
          e.preventDefault();
          setTooltipsEnabled((v) => !v);
          return;
        }
        if (code === "KeyD") {
          e.preventDefault();
          setSidePanelEnabled((v) => !v);
          return;
        }
        if (code === "KeyE") {
          e.preventDefault();
          setFilters((f) => {
            const bothOn = f.linkage && f.fqid;
            if (bothOn)
              return { ...f, linkage: false, fqid: false };
            return { ...f, linkage: true, fqid: true };
          });
          return;
        }
        if (code === "KeyR") {
          e.preventDefault();
          setRulesOpen(true);
          return;
        }
        if (code === "KeyB" && selectedNodeId) {
          e.preventDefault();
          toggleBookmark(selectedNodeId);
          return;
        }
        if (k === "Escape") {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setFocusNode(null);
          setPathResult(null);
          setPathSel([]);
          setCycleHighlight(null);
          setContextMenu(null);
          setPathMode(null);
          useGraphStore.getState().setPanelNodeId(null);
          useGraphStore.getState().setPanelOpen(false);
          return;
        }
        if (k === "+" || k === "=") {
          e.preventDefault();
          if (rfInstance) {
            try {
              rfInstance.zoomTo(rfInstance.getZoom() * 1.3, { duration: 200 });
            } catch {
            }
          }
          return;
        }
        if (k === "-" || k === "_") {
          e.preventDefault();
          if (rfInstance) {
            try {
              rfInstance.zoomTo(rfInstance.getZoom() / 1.3, { duration: 200 });
            } catch {
            }
          }
          return;
        }
        if (code === "Digit0" && !ctrl && !alt) {
          e.preventDefault();
          fitActiveOrAll();
          return;
        }
        if (k === "F1") {
          e.preventDefault();
          setHelpOpen(true);
          return;
        }
        if (k === "?") {
          e.preventDefault();
          setHotkeysOpen(true);
          return;
        }
      } catch (err) {
        console.error("[hotkey error]", err);
      }
    };
    document.addEventListener("keydown", handler, true);
    return () => document.removeEventListener("keydown", handler, true);
  }, [
    cycleHighlight,
    searchOpen,
    setSearchOpen,
    navBack,
    navForward,
    selectedNodeId,
    toggleBookmark,
    rfInstance,
    setHelpOpen,
    setHotkeysOpen,
    setRulesOpen,
    setIsolatedOnly,
    setNsMode,
    setFilters,
    setTooltipsEnabled,
    setSidePanelEnabled,
    setFocusNode,
    setSelectedNodeId,
    setSelectedEdgeId,
    setCycleHighlight,
    setActiveCycleIndex,
    setPathResult,
    setPathSel,
    setPathMode,
    setContextMenu
  ]);
}
var import_react7;
var init_useHotkeys = __esm({
  "src/web/hooks/useHotkeys.ts"() {
    "use strict";
    import_react7 = __toESM(require_react());
    init_useGraphStore();
    init_fit();
  }
});

// src/web/lib/search/glob.ts
function globMatch(str, pattern) {
  if (!pattern)
    return false;
  if (!pattern.includes("*") && !pattern.includes("?")) {
    return str.toLowerCase().includes(pattern.toLowerCase());
  }
  let re = "";
  for (const ch of pattern) {
    if (ch === "*")
      re += ".*";
    else if (ch === "?")
      re += ".";
    else if (/[.+^${}()|[\]\\]/.test(ch))
      re += "\\" + ch;
    else
      re += ch;
  }
  return new RegExp("^" + re + "$", "i").test(str);
}
function globContains(str, pattern) {
  if (!pattern)
    return false;
  if (!pattern.includes("*") && !pattern.includes("?")) {
    return str.toLowerCase().includes(pattern.toLowerCase());
  }
  let re = "";
  for (const ch of pattern) {
    if (ch === "*")
      re += ".*";
    else if (ch === "?")
      re += ".";
    else if (/[.+^${}()|[\]\\]/.test(ch))
      re += "\\" + ch;
    else
      re += ch;
  }
  return new RegExp(re, "i").test(str);
}
var init_glob = __esm({
  "src/web/lib/search/glob.ts"() {
    "use strict";
  }
});

// src/web/lib/search/types.ts
var KNOWN_FIELDS;
var init_types = __esm({
  "src/web/lib/search/types.ts"() {
    "use strict";
    KNOWN_FIELDS = /* @__PURE__ */ new Set([
      "entity",
      "attr",
      "attribute",
      "domain",
      "namespace",
      "type",
      "constraint",
      "has",
      "without",
      "inherits",
      "ref",
      "tag",
      "view",
      "viewtype",
      "action",
      "actiontype",
      "linkage",
      "datatype",
      "datarule",
      "effect",
      "mixin",
      "menu",
      "pii",
      "lint",
      "fqid"
    ]);
  }
});

// src/web/lib/search/parser.ts
function parseQuery(raw) {
  const plainTokens = [];
  const filters = [];
  const input = raw.trim();
  if (!input)
    return { plainTokens, filters };
  let i = 0;
  const len = input.length;
  while (i < len) {
    while (i < len && /\s/.test(input[i]))
      i++;
    if (i >= len)
      break;
    let negate = false;
    if (input[i] === "-" || input[i] === "!") {
      negate = true;
      i++;
    }
    const start = i;
    while (i < len && /[a-zA-Z0-9_]/.test(input[i]))
      i++;
    const field = input.slice(start, i).toLowerCase();
    if (i < len && input[i] === ":" && field && KNOWN_FIELDS.has(field)) {
      i++;
      let value = "";
      if (input[i] === '"' || input[i] === "'") {
        const q = input[i++];
        while (i < len && input[i] !== q) {
          if (input[i] === "\\" && i + 1 < len) {
            value += input[i + 1];
            i += 2;
          } else {
            value += input[i];
            i++;
          }
        }
        if (i < len && input[i] === q)
          i++;
      } else {
        const vs = i;
        while (i < len && !/\s/.test(input[i]))
          i++;
        value = input.slice(vs, i);
      }
      if (value) {
        filters.push({ field, value, negate });
        continue;
      }
    }
    i = start;
    let token = "";
    let inQ = null;
    while (i < len) {
      const ch = input[i];
      if (!inQ && /\s/.test(ch))
        break;
      if (ch === '"' || ch === "'") {
        if (inQ === ch) {
          inQ = null;
          i++;
          continue;
        }
        if (!inQ) {
          inQ = ch;
          i++;
          continue;
        }
      }
      token += ch;
      i++;
    }
    if (token)
      plainTokens.push(token);
  }
  return { plainTokens, filters };
}
var init_parser = __esm({
  "src/web/lib/search/parser.ts"() {
    "use strict";
    init_types();
  }
});

// src/web/lib/search/executor.ts
function getEnrichment(index) {
  const cached = enrichmentCache.get(index);
  if (cached)
    return cached;
  const piiByFqid = /* @__PURE__ */ new Map();
  const issuesByFqid = /* @__PURE__ */ new Map();
  for (const h of index.pii.hits) {
    const k = h.entityFqid.toLowerCase();
    piiByFqid.set(k, (piiByFqid.get(k) || 0) + 1);
  }
  for (const issue of index.lint.lintReport.issues) {
    if (!issue.entityFqid)
      continue;
    const k = issue.entityFqid.toLowerCase();
    issuesByFqid.set(k, (issuesByFqid.get(k) || 0) + 1);
  }
  const maps = { piiByFqid, issuesByFqid };
  enrichmentCache.set(index, maps);
  return maps;
}
function scoreText(haystack, needle) {
  const q = needle.toLowerCase();
  let best = 0;
  for (const s of haystack) {
    const h = s.toLowerCase();
    if (!h)
      continue;
    if (h === q)
      best = Math.max(best, 1e3);
    else if (h.startsWith(q))
      best = Math.max(best, 700);
    else if (h.includes(q))
      best = Math.max(best, 400);
  }
  return best;
}
function entityResult(e, score, index, sublabel) {
  let sub = sublabel;
  if (!sub) {
    const parts = [];
    if (e.name && e.name !== e.entityId)
      parts.push(e.name);
    parts.push(`${e.attributes.length} \u0430\u0442\u0440.`);
    const { piiByFqid, issuesByFqid } = getEnrichment(index);
    const key = e.fqid.toLowerCase();
    const pii = piiByFqid.get(key) || 0;
    const issues = issuesByFqid.get(key) || 0;
    if (pii > 0)
      parts.push(`\u{1F512}${pii}`);
    if (issues > 0)
      parts.push(`\u26A0${issues}`);
    parts.push(e.domainId);
    sub = parts.join(" \xB7 ");
  }
  return {
    kind: "entity",
    key: `entity:${e.fqid}`,
    label: e.entityId,
    sublabel: sub,
    domainId: e.domainId,
    fqid: e.fqid,
    entity: e,
    score
  };
}
function attributeResult(e, a, score, sublabel) {
  return {
    kind: "attribute",
    key: `attribute:${e.fqid}#${a.id}`,
    label: `${e.entityId}.${a.id}`,
    sublabel: sublabel ?? `${a.dataType} \xB7 ${e.entityId} \xB7 ${e.domainId}`,
    domainId: e.domainId,
    fqid: e.fqid,
    attributeId: a.id,
    entity: e,
    attribute: a,
    score
  };
}
function scopeDomains(index, filters) {
  const domainFilters = filters.filter(
    (f) => f.field === "domain" || f.field === "namespace"
  );
  if (domainFilters.length === 0)
    return null;
  const included = /* @__PURE__ */ new Set();
  const excluded = /* @__PURE__ */ new Set();
  const domainIds = index.domains.map((d) => d.id);
  for (const f of domainFilters) {
    for (const id of domainIds) {
      const target = f.field === "namespace" ? id.split(".").slice(0, 2).join(".") : id;
      if (globMatch(target, f.value) || globContains(id, f.value)) {
        if (f.negate)
          excluded.add(id);
        else
          included.add(id);
      }
    }
  }
  const result = /* @__PURE__ */ new Set();
  if (included.size > 0) {
    for (const d of included)
      if (!excluded.has(d))
        result.add(d);
  } else if (excluded.size > 0) {
    for (const d of domainIds)
      if (!excluded.has(d))
        result.add(d);
  }
  return result;
}
function applyScope(results, scope) {
  if (!scope)
    return results;
  return results.filter((r) => r.domainId && scope.has(r.domainId));
}
function plainSearch(tokens, index, nodes) {
  if (tokens.length === 0)
    return [];
  const out = [];
  for (const node of nodes) {
    if (node.data.nodeType !== "domain")
      continue;
    const score = scoreText(
      [
        node.data.domainId,
        node.data.name || "",
        node.data.description || "",
        ...node.data.tags || []
      ],
      tokens[0]
    );
    if (score === 0)
      continue;
    const allMatch = tokens.every(
      (t) => scoreText(
        [
          node.data.domainId,
          node.data.name || "",
          node.data.description || "",
          ...node.data.tags || []
        ],
        t
      ) > 0
    );
    if (!allMatch)
      continue;
    out.push({
      kind: "domain",
      key: `domain:${node.data.domainId}`,
      label: node.data.domainId,
      sublabel: node.data.name,
      domainId: node.data.domainId,
      node,
      score
    });
  }
  for (const e of index.entities) {
    const eScore = tokens.reduce(
      (s, t) => Math.min(s, scoreText([e.entityId, e.name, e.description], t)),
      Infinity
    );
    if (eScore > 0 && Number.isFinite(eScore)) {
      out.push(entityResult(e, eScore, index));
    }
    for (const a of e.attributes) {
      const aScore = tokens.reduce(
        (s, t) => Math.min(s, scoreText([a.id, a.name, a.description], t)),
        Infinity
      );
      if (aScore > 0 && Number.isFinite(aScore)) {
        out.push(attributeResult(e, a, Math.min(aScore, 300)));
      }
    }
  }
  for (const [domainId, schema] of Object.entries(index.schemasByDomain)) {
    for (const v of schema.allViews || []) {
      const score = tokens.reduce(
        (s, t) => Math.min(s, scoreText([v.id, v.label || ""], t)),
        Infinity
      );
      if (score > 0 && Number.isFinite(score)) {
        out.push({
          kind: "view",
          key: `view:${domainId}#${v.id}`,
          label: v.id,
          sublabel: `${v.type} \xB7 ${domainId}`,
          domainId,
          viewItem: v,
          score: Math.min(score, 300)
        });
      }
    }
  }
  return out;
}
function entitySetOf(list) {
  const s = /* @__PURE__ */ new Set();
  for (const r of list)
    if (r.fqid)
      s.add(r.fqid.toLowerCase());
  return s;
}
function intersect(a, b) {
  const aAttr = a.some((r) => r.kind === "attribute");
  const bAttr = b.some((r) => r.kind === "attribute");
  if (!aAttr && !bAttr) {
    const bMap = new Map(b.map((r) => [r.key, r]));
    return a.filter((ra) => bMap.has(ra.key)).map((ra) => ({
      ...ra,
      score: Math.max(ra.score, bMap.get(ra.key).score)
    }));
  }
  const attrSide = aAttr ? a : b;
  const entSide = aAttr ? b : a;
  const allowed = entitySetOf(entSide);
  return attrSide.filter((r) => r.fqid && allowed.has(r.fqid.toLowerCase()));
}
function applyPlainFilter(results, tokens) {
  if (tokens.length === 0)
    return results;
  return results.filter(
    (r) => tokens.every((t) => scoreText([r.label, r.sublabel || ""], t) > 0)
  );
}
function executeSearch(rawQuery, index, nodes, limit = DEFAULT_LIMIT) {
  const parsed = parseQuery(rawQuery);
  const scopeFilters = parsed.filters.filter((f) => SCOPE_FIELDS.has(f.field));
  const selectorFilters = parsed.filters.filter(
    (f) => !SCOPE_FIELDS.has(f.field)
  );
  if (parsed.plainTokens.length === 0 && selectorFilters.length === 0 && scopeFilters.length === 0) {
    return { results: [], total: 0, truncated: false, error: null, parsed, ready: true };
  }
  const scope = scopeDomains(index, scopeFilters);
  if (selectorFilters.length === 0 && parsed.plainTokens.length === 0 && scopeFilters.length > 0) {
    const results = [];
    for (const node of nodes) {
      if (node.data.nodeType !== "domain")
        continue;
      if (scope && !scope.has(node.data.domainId))
        continue;
      results.push({
        kind: "domain",
        key: `domain:${node.data.domainId}`,
        label: node.data.domainId,
        sublabel: node.data.name,
        domainId: node.data.domainId,
        node,
        score: 500
      });
    }
    return {
      results: results.slice(0, limit),
      total: results.length,
      truncated: results.length > limit,
      error: null,
      parsed,
      ready: true
    };
  }
  let candidates = null;
  for (const f of selectorFilters) {
    const selector = SELECTORS[f.field];
    if (!selector)
      continue;
    const results = selector(f, index);
    const filtered = f.negate ? (
      // Отрицание: берём базовый набор («все X») и вычитаем
      selector({ ...f, negate: false }, index).length > 0 ? (
        // уже отсортировано; инверсия — все, кроме этого
        buildNegative(f, index)
      ) : []
    ) : results;
    candidates = candidates === null ? filtered : intersect(candidates, filtered);
    if (candidates.length === 0)
      break;
  }
  if (candidates === null) {
    candidates = plainSearch(parsed.plainTokens, index, nodes);
  } else if (parsed.plainTokens.length > 0) {
    candidates = applyPlainFilter(candidates, parsed.plainTokens);
  }
  candidates = applyScope(candidates, scope);
  const seen = /* @__PURE__ */ new Set();
  const deduped = [];
  for (const r of candidates) {
    if (seen.has(r.key))
      continue;
    seen.add(r.key);
    deduped.push(r);
  }
  deduped.sort((a, b) => b.score - a.score);
  return {
    results: deduped.slice(0, limit),
    total: deduped.length,
    truncated: deduped.length > limit,
    error: null,
    parsed,
    ready: true
  };
}
function buildNegative(f, index) {
  const positive = SELECTORS[f.field]({ ...f, negate: false }, index);
  const excludeKeys = new Set(positive.map((r) => r.key));
  const base = [];
  switch (f.field) {
    case "entity":
    case "inherits":
    case "has":
    case "without":
    case "tag":
      for (const e of index.entities) {
        if (!excludeKeys.has(`entity:${e.fqid}`))
          base.push(entityResult(e, 200, index));
      }
      break;
    case "attr":
    case "attribute":
    case "type":
    case "constraint":
      for (const e of index.entities) {
        for (const a of e.attributes) {
          const key = `attribute:${e.fqid}#${a.id}`;
          if (!excludeKeys.has(key))
            base.push(attributeResult(e, a, 200));
        }
      }
      break;
    default:
      break;
  }
  return base;
}
var DEFAULT_LIMIT, enrichmentCache, selectEntity, selectAttribute, selectType, selectConstraint, selectHas, selectWithout, selectInherits, selectRef, selectTag, selectView, selectViewType, selectAction, selectActionType, selectLinkage, selectDataType, selectDataRule, selectEffect, selectMixin, selectMenu, selectPii, selectLint, selectFqid, SELECTORS, SCOPE_FIELDS;
var init_executor = __esm({
  "src/web/lib/search/executor.ts"() {
    "use strict";
    init_glob();
    init_parser();
    DEFAULT_LIMIT = 200;
    enrichmentCache = /* @__PURE__ */ new WeakMap();
    selectEntity = (f, index) => {
      const out = [];
      for (const e of index.entities) {
        const score = scoreText([e.entityId, e.name, e.description], f.value);
        if (score > 0)
          out.push(entityResult(e, score, index));
      }
      return out;
    };
    selectAttribute = (f, index) => {
      const out = [];
      for (const e of index.entities) {
        for (const a of e.attributes) {
          const score = scoreText([a.id, a.name, a.description], f.value);
          if (score > 0)
            out.push(attributeResult(e, a, score));
        }
      }
      return out;
    };
    selectType = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      for (const e of index.entities) {
        for (const a of e.attributes) {
          if (a.dataType.toLowerCase() !== want)
            continue;
          out.push(attributeResult(e, a, 500, `${a.dataType} \xB7 ${e.domainId}`));
        }
      }
      return out;
    };
    selectConstraint = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      for (const e of index.entities) {
        for (const a of e.attributes) {
          if (!a.constraints.some((c) => c.toLowerCase() === want))
            continue;
          out.push(
            attributeResult(
              e,
              a,
              500,
              `${a.constraints.join(", ")} \xB7 ${e.domainId}`
            )
          );
        }
      }
      return out;
    };
    selectHas = (f, index) => {
      const out = [];
      const flag = f.value.toLowerCase();
      const entityHas = (e) => {
        switch (flag) {
          case "mixin":
          case "mixins":
            return (index.mixinsByEntityFqid[e.fqid] || []).length > 0;
          case "children":
            return (index.entityChildrenByFqid[e.fqid] || []).length > 0;
          case "inherits":
          case "parent":
            return !!e.inherits;
          case "pii":
            return index.pii.hits.some((h) => h.entityFqid === e.fqid);
          case "issues":
            return index.lint.lintReport.issues.some(
              (i) => i.entityFqid === e.fqid
            );
          case "views": {
            const fqidLower = e.fqid.toLowerCase();
            return Object.values(index.viewElementsByDomain).some(
              (byView) => Object.keys(byView).length > 0 && Object.entries(index.schemasByDomain).some(
                ([domId, schema]) => domId.toLowerCase() === e.domainId.toLowerCase() && (schema.allViews || []).some(
                  (v) => v.type === "entity" && (v.entity || "").toLowerCase() === fqidLower || v.type === "list" && (v.sourceEntity || "").toLowerCase() === fqidLower
                )
              )
            );
          }
          case "rules":
            return index.dataRules.some((r) => r.entity === e.fqid);
          case "linkages":
            return index.entityLinkages.some(
              (l) => l.side1Fqid === e.fqid || l.side2Fqid === e.fqid
            );
          case "table":
          case "workflow":
          case "enum":
          case "identifier":
          case "counter":
          case "reference":
          case "attachment": {
            const kind = flag === "table" ? "Table" : flag === "workflow" ? "Workflow" : flag === "enum" ? "Enum" : flag === "identifier" ? "Identifier" : flag === "counter" ? "Counter" : flag === "reference" ? "Reference" : "Attachment";
            return e.attributes.some((a) => {
              if (a.dataType === kind)
                return true;
              if (a.itemDataType === kind)
                return true;
              if (a.dataTypeKind === "custom") {
                const dt = index.dataTypes.find(
                  (d) => d.domainId === e.domainId && d.id === a.dataType
                );
                if (dt && dt.kind === kind)
                  return true;
              }
              return false;
            });
          }
          case "readonly":
            return e.attributes.some((a) => a.readonly);
          default:
            return false;
        }
      };
      for (const e of index.entities) {
        if (entityHas(e))
          out.push(entityResult(e, 300, index));
      }
      return out;
    };
    selectWithout = (f, index) => {
      const flag = f.value.toLowerCase();
      const out = [];
      for (const e of index.entities) {
        let matches = false;
        if (flag === "description")
          matches = !e.description;
        else if (flag === "label")
          matches = !e.label;
        else if (flag === "views" || flag === "rules" || flag === "issues" || flag === "pii") {
          const inverted = selectHas(
            { field: "has", value: flag, negate: false },
            index
          );
          const set = new Set(inverted.map((r) => r.fqid));
          matches = !set.has(e.fqid);
        }
        if (matches)
          out.push(entityResult(e, 250, index));
      }
      return out;
    };
    selectInherits = (f, index) => {
      const out = [];
      for (const e of index.entities) {
        if (!e.inherits)
          continue;
        if (globMatch(e.inherits, f.value) || globContains(e.inherits, f.value)) {
          out.push(entityResult(e, 500, index));
        }
      }
      return out;
    };
    selectRef = (f, index) => {
      const out = [];
      for (const e of index.entities) {
        for (const a of e.attributes) {
          const t = a.referenceEntity || a.itemReferenceEntity;
          if (!t)
            continue;
          if (globMatch(t, f.value) || globContains(t, f.value)) {
            out.push(attributeResult(e, a, 500, `\u2192 ${t} \xB7 ${e.domainId}`));
          }
        }
      }
      return out;
    };
    selectTag = (f, index) => {
      const out = [];
      for (const e of index.entities) {
        if (e.domainTags.some((t) => globMatch(t, f.value))) {
          out.push(entityResult(e, 300, index, `\u0442\u0435\u0433: ${f.value}`));
        }
      }
      return out;
    };
    selectView = (f, index) => {
      const out = [];
      for (const [domainId, schema] of Object.entries(index.schemasByDomain)) {
        for (const v of schema.allViews || []) {
          const score = scoreText([v.id, v.label || ""], f.value);
          if (score === 0)
            continue;
          out.push({
            kind: "view",
            key: `view:${domainId}#${v.id}`,
            label: v.id,
            sublabel: `${v.type}${v.parentViewId ? " \xB7 nested" : ""} \xB7 ${domainId}`,
            domainId,
            viewItem: v,
            score
          });
        }
      }
      return out;
    };
    selectViewType = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      for (const [domainId, schema] of Object.entries(index.schemasByDomain)) {
        for (const v of schema.allViews || []) {
          if ((v.type || "").toLowerCase() !== want)
            continue;
          out.push({
            kind: "view",
            key: `view:${domainId}#${v.id}`,
            label: v.id,
            sublabel: `${v.type} \xB7 ${domainId}`,
            domainId,
            viewItem: v,
            score: 500
          });
        }
      }
      return out;
    };
    selectAction = (f, index) => {
      const out = [];
      for (const a of index.actions || []) {
        const score = scoreText([a.id, a.name], f.value);
        if (score === 0)
          continue;
        out.push({
          kind: "action",
          key: `action:${a.domainId}#${a.id}`,
          label: a.id,
          sublabel: `${a.type}${a.entity ? " \xB7 " + a.entity.split("/")[1] : ""} \xB7 ${a.domainId}`,
          domainId: a.domainId,
          actionRecord: a,
          score
        });
      }
      return out;
    };
    selectActionType = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      for (const a of index.actions || []) {
        if ((a.type || "").toLowerCase() !== want)
          continue;
        out.push({
          kind: "action",
          key: `action:${a.domainId}#${a.id}`,
          label: a.id,
          sublabel: `${a.type} \xB7 ${a.domainId}`,
          domainId: a.domainId,
          actionRecord: a,
          score: 500
        });
      }
      return out;
    };
    selectLinkage = (f, index) => {
      const out = [];
      for (const l of index.entityLinkages) {
        const score = scoreText([l.id, l.name], f.value);
        if (score === 0)
          continue;
        out.push({
          kind: "linkage",
          key: `linkage:${l.domainId}#${l.id}`,
          label: l.id,
          sublabel: `${l.type} \xB7 ${l.side1Fqid.split("/")[1]} \u2192 ${l.side2Fqid.split("/")[1]} \xB7 ${l.domainId}`,
          domainId: l.domainId,
          linkage: l,
          score
        });
      }
      return out;
    };
    selectDataType = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      const kinds = /* @__PURE__ */ new Set(["enum", "workflow", "table"]);
      for (const dt of index.dataTypes) {
        const kindMatch = kinds.has(want) && dt.kind.toLowerCase() === want;
        const score = kindMatch ? 500 : scoreText([dt.id, dt.name], f.value);
        if (score === 0)
          continue;
        out.push({
          kind: "dataType",
          key: `dataType:${dt.domainId}#${dt.id}`,
          label: dt.id,
          sublabel: `${dt.kind} \xB7 ${dt.domainId}`,
          domainId: dt.domainId,
          dataTypeRecord: dt,
          score
        });
      }
      return out;
    };
    selectDataRule = (f, index) => {
      const out = [];
      for (const r of index.dataRules) {
        const score = scoreText([r.id, r.name], f.value);
        if (score === 0)
          continue;
        out.push({
          kind: "dataRule",
          key: `dataRule:${r.domainId}#${r.id}`,
          label: r.id,
          sublabel: `${r.effect} \xB7 ${r.domainId}`,
          domainId: r.domainId,
          dataRule: r,
          score
        });
      }
      return out;
    };
    selectEffect = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      for (const r of index.dataRules) {
        if (r.effect !== want)
          continue;
        out.push({
          kind: "dataRule",
          key: `dataRule:${r.domainId}#${r.id}`,
          label: r.id,
          sublabel: `dataRule \xB7 ${r.effect} \xB7 ${r.domainId}`,
          domainId: r.domainId,
          dataRule: r,
          score: 500
        });
      }
      for (const r of index.uiRules) {
        if (r.effect !== want)
          continue;
        out.push({
          kind: "dataRule",
          key: `uiRule:${r.domainId}#${r.id}`,
          label: r.id,
          sublabel: `uiRule \xB7 ${r.effect} \xB7 ${r.domainId}`,
          domainId: r.domainId,
          score: 500
        });
      }
      return out;
    };
    selectMixin = (f, index) => {
      const out = [];
      for (const m of index.mixins) {
        const score = scoreText([m.id], f.value);
        if (score === 0)
          continue;
        out.push({
          kind: "mixin",
          key: `mixin:${m.domainId}#${m.id}`,
          label: m.id,
          sublabel: `${m.type} \xB7 ${m.domainId}`,
          domainId: m.domainId,
          mixin: m,
          score
        });
      }
      return out;
    };
    selectMenu = (f, index) => {
      const out = [];
      for (const m of index.menus) {
        const score = scoreText([m.id, m.label, m.route], f.value);
        if (score > 0) {
          out.push({
            kind: "menu",
            key: `menu:${m.domainId}#${m.id}`,
            label: m.label || m.id,
            sublabel: `${m.route} \xB7 ${m.domainId}`,
            domainId: m.domainId,
            menuItem: {
              id: m.id,
              route: m.route,
              label: m.label,
              domainId: m.domainId
            },
            score
          });
        }
        for (const it of m.items || []) {
          const s2 = scoreText([it.id, it.label, it.route], f.value);
          if (s2 > 0) {
            out.push({
              kind: "menu",
              key: `menuItem:${m.domainId}#${it.id}`,
              label: it.label || it.id,
              sublabel: `${it.route} \xB7 ${m.domainId}`,
              domainId: m.domainId,
              menuItem: {
                id: it.id,
                route: it.route,
                label: it.label,
                domainId: m.domainId
              },
              score: s2
            });
          }
        }
      }
      return out;
    };
    selectPii = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      const severities = /* @__PURE__ */ new Set(["critical", "high", "medium", "low"]);
      for (const h of index.pii.hits) {
        if (severities.has(want) && h.severity !== want)
          continue;
        if (!severities.has(want) && !h.attributeId.toLowerCase().includes(want))
          continue;
        out.push({
          kind: "pii",
          key: `pii:${h.key}`,
          label: `${h.entityFqid.split("/")[1]}.${h.attributeId}`,
          sublabel: `${h.severity} \xB7 ${h.category} \xB7 ${h.entityFqid.split("/")[0]}`,
          domainId: h.entityFqid.split("/")[0],
          fqid: h.entityFqid,
          attributeId: h.attributeId,
          piiHit: h,
          score: h.severity === "critical" ? 900 : h.severity === "high" ? 700 : 400
        });
      }
      return out;
    };
    selectLint = (f, index) => {
      const out = [];
      const want = f.value.toLowerCase();
      const severities = /* @__PURE__ */ new Set(["error", "warning", "info"]);
      for (const issue of index.lint.lintReport.issues) {
        const sevMatch = severities.has(want) && issue.severity === want;
        const ruleMatch = !severities.has(want) && (issue.ruleId.toLowerCase().includes(want) || issue.rule.toLowerCase().includes(want));
        if (!sevMatch && !ruleMatch)
          continue;
        out.push({
          kind: "lint",
          key: `lint:${issue.domainId}#${issue.ruleId}#${issue.message.slice(0, 40)}`,
          label: issue.rule,
          sublabel: `${issue.severity} \xB7 ${issue.domainId}${issue.entityFqid ? " \xB7 " + issue.entityFqid.split("/")[1] : ""}`,
          domainId: issue.domainId,
          lintIssue: issue,
          score: issue.severity === "error" ? 900 : issue.severity === "warning" ? 600 : 300
        });
      }
      return out;
    };
    selectFqid = (f, index) => {
      const out = [];
      const raw = f.value.toLowerCase();
      if (raw.includes("/")) {
        const e = index.entitiesByFqid[raw];
        if (e)
          out.push(entityResult(e, 1e3, index));
      } else {
        for (const e of index.entities) {
          if (globMatch(e.fqid, f.value) || globContains(e.fqid, f.value)) {
            out.push(entityResult(e, 800, index));
          }
        }
      }
      return out;
    };
    SELECTORS = {
      entity: selectEntity,
      attr: selectAttribute,
      attribute: selectAttribute,
      type: selectType,
      constraint: selectConstraint,
      has: selectHas,
      without: selectWithout,
      inherits: selectInherits,
      ref: selectRef,
      tag: selectTag,
      view: selectView,
      viewtype: selectViewType,
      action: selectAction,
      actiontype: selectActionType,
      linkage: selectLinkage,
      datatype: selectDataType,
      datarule: selectDataRule,
      effect: selectEffect,
      mixin: selectMixin,
      menu: selectMenu,
      pii: selectPii,
      lint: selectLint,
      fqid: selectFqid
    };
    SCOPE_FIELDS = /* @__PURE__ */ new Set(["domain", "namespace"]);
  }
});

// src/web/hooks/useSearch.ts
function useSearch() {
  const nodes = useGraphStore((s) => s.nodes);
  const rawQuery = useGraphStore((s) => s.searchQuery);
  const { index, loading, error } = useModelIndex();
  const [debouncedQuery, setDebouncedQuery] = (0, import_react8.useState)(rawQuery);
  (0, import_react8.useEffect)(() => {
    if (rawQuery.trim() === "") {
      setDebouncedQuery("");
      return;
    }
    const t = setTimeout(() => setDebouncedQuery(rawQuery), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [rawQuery]);
  return (0, import_react8.useMemo)(() => {
    if (loading) {
      return {
        results: [],
        total: 0,
        truncated: false,
        error: null,
        parsed: { plainTokens: [], filters: [] },
        ready: false
      };
    }
    if (!debouncedQuery.trim() || !index) {
      return {
        results: [],
        total: 0,
        truncated: false,
        error: null,
        parsed: { plainTokens: [], filters: [] },
        ready: true
      };
    }
    try {
      return executeSearch(debouncedQuery, index, nodes, 200);
    } catch (e) {
      return {
        results: [],
        total: 0,
        truncated: false,
        error: e?.message || String(e),
        parsed: { plainTokens: [], filters: [] },
        ready: true
      };
    }
  }, [debouncedQuery, index, nodes, loading]);
}
var import_react8, SEARCH_DEBOUNCE_MS;
var init_useSearch = __esm({
  "src/web/hooks/useSearch.ts"() {
    "use strict";
    import_react8 = __toESM(require_react());
    init_useGraphStore();
    init_useModelIndex();
    init_executor();
    SEARCH_DEBOUNCE_MS = 120;
  }
});

// src/web/hooks/useMonaco.ts
var import_react9;
var init_useMonaco = __esm({
  "src/web/hooks/useMonaco.ts"() {
    "use strict";
    import_react9 = __toESM(require_react());
  }
});

// src/web/lib/commands.ts
function buildCommands(ctx) {
  const commands = [
    // Навигация
    {
      section: "\u041D\u0430\u0432\u0438\u0433\u0430\u0446\u0438\u044F",
      icon: "\u26F6",
      label: "\u0412\u043F\u0438\u0441\u0430\u0442\u044C \u0432 \u044D\u043A\u0440\u0430\u043D",
      hotkey: "F",
      keywords: "fit zoom",
      run: () => ctx.rfInstance?.fitView({ duration: 500 })
    },
    {
      section: "\u041D\u0430\u0432\u0438\u0433\u0430\u0446\u0438\u044F",
      icon: "\u2190",
      label: "\u041D\u0430\u0437\u0430\u0434 \u043F\u043E \u0438\u0441\u0442\u043E\u0440\u0438\u0438",
      hotkey: "Alt+\u2190",
      keywords: "back",
      run: ctx.navBack
    },
    {
      section: "\u041D\u0430\u0432\u0438\u0433\u0430\u0446\u0438\u044F",
      icon: "\u2192",
      label: "\u0412\u043F\u0435\u0440\u0451\u0434 \u043F\u043E \u0438\u0441\u0442\u043E\u0440\u0438\u0438",
      hotkey: "Alt+\u2192",
      keywords: "forward",
      run: ctx.navForward
    },
    // Раскладка
    {
      section: "\u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430",
      icon: "\u{1F4D0}",
      label: "\u0413\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430\u043B\u044C\u043D\u0430\u044F (LR)",
      keywords: "layout",
      run: () => ctx.setLayoutType("LR")
    },
    {
      section: "\u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430",
      icon: "\u{1F4D0}",
      label: "\u0412\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u044C\u043D\u0430\u044F (TB)",
      keywords: "layout vertical",
      run: () => ctx.setLayoutType("TB")
    },
    {
      section: "\u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430",
      icon: "\u{1F4D0}",
      label: "Force-directed",
      keywords: "layout force physics",
      run: () => ctx.setLayoutType("force")
    },
    {
      section: "\u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430",
      icon: "\u{1F4D0}",
      label: "\u041A\u0440\u0443\u0433\u043E\u0432\u0430\u044F",
      keywords: "layout circular",
      run: () => ctx.setLayoutType("circular")
    },
    {
      section: "\u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430",
      icon: "\u{1F5C2}",
      label: "\u041F\u043E \u0441\u0435\u043C\u0435\u0439\u0441\u0442\u0432\u0430\u043C",
      keywords: "cluster namespace",
      run: () => ctx.setLayoutType("cluster")
    },
    {
      section: "\u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430",
      icon: "\u{1F4C1}",
      label: "\u041F\u043E \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430\u043C",
      keywords: "folder directory",
      run: () => ctx.setLayoutType("folder")
    },
    // Вид
    {
      section: "\u0412\u0438\u0434",
      icon: ctx.theme === "dark" ? "\u2600\uFE0F" : "\u{1F319}",
      label: "\u041F\u0435\u0440\u0435\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0442\u0435\u043C\u0443",
      keywords: "theme dark light",
      run: () => ctx.setTheme(ctx.theme === "dark" ? "light" : "dark")
    },
    {
      section: "\u0412\u0438\u0434",
      icon: "\u26AB",
      label: ctx.compact ? "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u043A\u043E\u043C\u043F\u0430\u043A\u0442\u043D\u044B\u0439 \u0440\u0435\u0436\u0438\u043C" : "\u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u043A\u043E\u043C\u043F\u0430\u043A\u0442\u043D\u044B\u0439 \u0440\u0435\u0436\u0438\u043C",
      keywords: "compact small",
      run: () => ctx.setCompact((v) => !v)
    },
    {
      section: "\u0412\u0438\u0434",
      icon: "\u{1F5C2}",
      label: ctx.showGroups ? "\u0421\u043A\u0440\u044B\u0442\u044C \u0433\u0440\u0443\u043F\u043F\u0438\u0440\u043E\u0432\u043A\u0443" : "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0433\u0440\u0443\u043F\u043F\u0438\u0440\u043E\u0432\u043A\u0443",
      keywords: "groups boxes",
      run: () => ctx.setShowGroups(!ctx.showGroups)
    },
    {
      section: "\u0412\u0438\u0434",
      icon: "\u21C4",
      label: ctx.bidirectional ? "\u0420\u0430\u0437\u044A\u0435\u0434\u0438\u043D\u0438\u0442\u044C A\u2194B" : "\u041E\u0431\u044A\u0435\u0434\u0438\u043D\u044F\u0442\u044C A\u2194B",
      keywords: "bidirectional",
      run: () => ctx.setBidirectional(!ctx.bidirectional)
    },
    {
      section: "\u0412\u0438\u0434",
      icon: "\u{1F3F7}",
      label: ctx.showEdgeLabels ? "\u0421\u043A\u0440\u044B\u0442\u044C \u043F\u043E\u0434\u043F\u0438\u0441\u0438 \u0441\u0432\u044F\u0437\u0435\u0439" : "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043F\u043E\u0434\u043F\u0438\u0441\u0438 \u0441\u0432\u044F\u0437\u0435\u0439",
      keywords: "labels edges",
      run: () => ctx.setShowEdgeLabels(!ctx.showEdgeLabels)
    },
    {
      section: "\u0412\u0438\u0434",
      icon: ctx.tooltipsEnabled ? "\u{1F6AB}" : "\u{1F4AC}",
      label: ctx.tooltipsEnabled ? "\u0421\u043A\u0440\u044B\u0442\u044C \u0442\u0443\u043B\u0442\u0438\u043F\u044B" : "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0442\u0443\u043B\u0442\u0438\u043F\u044B",
      hotkey: "T",
      keywords: "tooltip",
      run: () => ctx.setTooltipsEnabled((v) => !v)
    },
    // Heatmap
    {
      section: "Heatmap",
      icon: "\u{1F525}",
      label: ctx.heatmap === "health" ? "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C heatmap" : "Heatmap: Health score",
      keywords: "heatmap",
      run: () => ctx.setHeatmap(ctx.heatmap === "health" ? "none" : "health")
    },
    {
      section: "Heatmap",
      icon: "\u{1F525}",
      label: ctx.heatmap === "degree" ? "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C heatmap" : "Heatmap: \u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0441\u0432\u044F\u0437\u0435\u0439",
      keywords: "heatmap degree",
      run: () => ctx.setHeatmap(ctx.heatmap === "degree" ? "none" : "degree")
    },
    {
      section: "Heatmap",
      icon: "\u{1F525}",
      label: ctx.heatmap === "entities" ? "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C heatmap" : "Heatmap: Entities",
      keywords: "heatmap entities",
      run: () => ctx.setHeatmap(ctx.heatmap === "entities" ? "none" : "entities")
    },
    {
      section: "Heatmap",
      icon: "\u{1F525}",
      label: ctx.heatmap === "fqid" ? "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C heatmap" : "Heatmap: FQID-\u0441\u0441\u044B\u043B\u043A\u0438",
      keywords: "heatmap fqid",
      run: () => ctx.setHeatmap(ctx.heatmap === "fqid" ? "none" : "fqid")
    },
    // Анализ
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u{1F501}",
      label: "\u041D\u0430\u0439\u0442\u0438 \u0446\u0438\u043A\u043B\u044B",
      hotkey: "C",
      keywords: "cycles scc",
      run: ctx.handleFindCycles
    },
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u25EF",
      label: ctx.isolatedOnly ? "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432\u0441\u0435 \u0434\u043E\u043C\u0435\u043D\u044B" : "\u0422\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u043E\u043B\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435",
      hotkey: "I",
      keywords: "isolated",
      run: () => ctx.setIsolatedOnly((v) => !v)
    },
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u{1F5C2}",
      label: ctx.nsMode ? "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0430\u0433\u0440\u0435\u0433\u0430\u0446\u0438\u044E" : "\u0421\u0445\u043B\u043E\u043F\u043D\u0443\u0442\u044C \u0432 \u0441\u0435\u043C\u0435\u0439\u0441\u0442\u0432\u0430",
      hotkey: "S",
      keywords: "namespace aggregate",
      run: () => ctx.setNsMode((v) => !v)
    },
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u{1F4E6}",
      label: "\u041F\u043E\u0440\u044F\u0434\u043E\u043A \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 (\u0442\u043E\u043F\u043E\u0441\u043E\u0440\u0442)",
      keywords: "topo install order",
      run: () => ctx.setTopoOpen(true)
    },
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u{1F3AF}",
      label: ctx.focusNode ? "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u043E\u043A\u0443\u0441" : "\u0424\u043E\u043A\u0443\u0441 \u043D\u0430 \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u043D\u043E\u043C",
      keywords: "focus",
      run: () => {
        if (ctx.focusNode)
          ctx.setFocusNode(null);
        else if (ctx.selectedNodeId)
          ctx.setFocusNode(ctx.selectedNodeId);
      }
    },
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u{1F6E4}\uFE0F",
      label: "\u041D\u0430\u0439\u0442\u0438 \u043F\u0443\u0442\u044C \u043C\u0435\u0436\u0434\u0443 \u0434\u0432\u0443\u043C\u044F \u0443\u0437\u043B\u0430\u043C\u0438",
      hotkey: "P",
      keywords: "path",
      run: ctx.handleRunPath
    },
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u{1F4D6}",
      label: ctx.tour ? "\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u044D\u043A\u0441\u043A\u0443\u0440\u0441\u0438\u044E" : "\u041F\u0443\u0442\u044C \u0438\u0437\u0443\u0447\u0435\u043D\u0438\u044F \u0430\u0440\u0445\u0438\u0442\u0435\u043A\u0442\u0443\u0440\u044B",
      keywords: "learning path tour",
      run: () => {
        if (ctx.tour)
          ctx.tourStop();
        else
          ctx.setLearningPathOpen(true);
      }
    },
    {
      section: "\u0410\u043D\u0430\u043B\u0438\u0437",
      icon: "\u{1F9EC}",
      label: "\u0418\u0435\u0440\u0430\u0440\u0445\u0438\u044F \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439",
      keywords: "entity hierarchy inherits",
      run: () => {
        ctx.setEntityHierarchyInitialKey(null);
        ctx.setEntityHierarchyOpen(true);
      }
    },
    // Фильтры
    {
      section: "\u0424\u0438\u043B\u044C\u0442\u0440\u044B",
      icon: "\u2605",
      label: ctx.bookmarksOnly ? "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432\u0441\u0435 \u0434\u043E\u043C\u0435\u043D\u044B" : "\u0422\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435",
      keywords: "bookmarks",
      run: () => ctx.setBookmarksOnly(!ctx.bookmarksOnly)
    },
    {
      section: "\u0424\u0438\u043B\u044C\u0442\u0440\u044B",
      icon: "\u274C",
      label: ctx.onlyInvalid ? "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432\u0441\u0435 \u0434\u043E\u043C\u0435\u043D\u044B" : "\u0422\u043E\u043B\u044C\u043A\u043E \u043D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0435",
      keywords: "invalid validation",
      run: () => ctx.setOnlyInvalid(!ctx.onlyInvalid)
    },
    {
      section: "\u0424\u0438\u043B\u044C\u0442\u0440\u044B",
      icon: "\u{1F5D1}",
      label: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u044B",
      keywords: "reset clear filters",
      run: ctx.resetAll
    },
    // Данные
    {
      section: "\u0414\u0430\u043D\u043D\u044B\u0435",
      icon: "\u{1F4BE}",
      label: "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u0433\u0440\u0430\u0444\u0430 \u0432 JSON",
      keywords: "export json",
      run: ctx.handleExportJSON
    },
    {
      section: "\u0414\u0430\u043D\u043D\u044B\u0435",
      icon: "\u{1F4DD}",
      label: "\u041E\u0442\u0447\u0451\u0442 \u0432 Markdown",
      keywords: "export markdown report",
      run: ctx.handleExportMarkdown
    },
    {
      section: "\u0414\u0430\u043D\u043D\u044B\u0435",
      icon: "\u{1F5BC}\uFE0F",
      label: "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u0433\u0440\u0430\u0444\u0430 \u0432 PNG",
      keywords: "export png",
      run: ctx.handleExportPNG
    },
    ctx.validationAvailable ? {
      section: "\u0414\u0430\u043D\u043D\u044B\u0435",
      icon: "\u{1F50D}",
      label: "\u041C\u0430\u0441\u0441\u043E\u0432\u0430\u044F \u0432\u0430\u043B\u0438\u0434\u0430\u0446\u0438\u044F \u0434\u043E\u043C\u0435\u043D\u043E\u0432",
      keywords: "validate check",
      run: () => ctx.setValidationOpen(true)
    } : null,
    // Справка
    {
      section: "\u0421\u043F\u0440\u0430\u0432\u043A\u0430",
      icon: "\u{1F4D6}",
      label: "\u0420\u0443\u043A\u043E\u0432\u043E\u0434\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044F",
      hotkey: "F1",
      keywords: "guide help",
      run: () => ctx.setHelpOpen(true)
    },
    {
      section: "\u0421\u043F\u0440\u0430\u0432\u043A\u0430",
      icon: "\u2328\uFE0F",
      label: "\u0421\u043F\u0438\u0441\u043E\u043A \u0433\u043E\u0440\u044F\u0447\u0438\u0445 \u043A\u043B\u0430\u0432\u0438\u0448",
      keywords: "hotkeys",
      run: () => ctx.setHotkeysOpen(true)
    }
  ];
  return commands.filter((c) => c !== null);
}
var init_commands = __esm({
  "src/web/lib/commands.ts"() {
    "use strict";
  }
});

// src/web/lib/events.ts
var EVT_FIND_CYCLES;
var init_events = __esm({
  "src/web/lib/events.ts"() {
    "use strict";
    EVT_FIND_CYCLES = "dg:find-cycles";
  }
});

// src/web/lib/algorithms/path.ts
function findPath(startId, endId, edges) {
  if (!startId || !endId || startId === endId)
    return null;
  const adjacency = /* @__PURE__ */ new Map();
  edges.forEach((e) => {
    if (!adjacency.has(e.source))
      adjacency.set(e.source, []);
    adjacency.get(e.source).push({ node: e.target, edge: e.id });
  });
  const visited = /* @__PURE__ */ new Set([startId]);
  const queue = [
    { id: startId, path: [startId], edges: [] }
  ];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.id === endId)
      return { nodes: cur.path, edges: cur.edges };
    const neighbors = adjacency.get(cur.id) || [];
    for (const n of neighbors) {
      if (visited.has(n.node))
        continue;
      visited.add(n.node);
      queue.push({
        id: n.node,
        path: cur.path.concat([n.node]),
        edges: cur.edges.concat([n.edge])
      });
    }
  }
  return null;
}
var init_path = __esm({
  "src/web/lib/algorithms/path.ts"() {
    "use strict";
  }
});

// src/web/hooks/useCommands.ts
function useCommands({
  filteredEdges,
  navBack,
  navForward,
  onExportJSON,
  onExportMarkdown,
  onExportPNG
}) {
  const theme = useGraphStore((s) => s.theme);
  const setTheme = useGraphStore((s) => s.setTheme);
  const compact = useGraphStore((s) => s.compact);
  const setCompact = useGraphStore((s) => s.setCompact);
  const showGroups = useGraphStore((s) => s.showGroups);
  const setShowGroups = useGraphStore((s) => s.setShowGroups);
  const bidirectional = useGraphStore((s) => s.bidirectional);
  const setBidirectional = useGraphStore((s) => s.setBidirectional);
  const showEdgeLabels = useGraphStore((s) => s.showEdgeLabels);
  const setShowEdgeLabels = useGraphStore((s) => s.setShowEdgeLabels);
  const tooltipsEnabled = useGraphStore((s) => s.tooltipsEnabled);
  const setTooltipsEnabled = useGraphStore((s) => s.setTooltipsEnabled);
  const heatmap = useGraphStore((s) => s.heatmap);
  const setHeatmap = useGraphStore((s) => s.setHeatmap);
  const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
  const setIsolatedOnly = useGraphStore((s) => s.setIsolatedOnly);
  const nsMode = useGraphStore((s) => s.nsMode);
  const setNsMode = useGraphStore((s) => s.setNsMode);
  const focusNode = useGraphStore((s) => s.focusNode);
  const setFocusNode = useGraphStore((s) => s.setFocusNode);
  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const bookmarksOnly = useGraphStore((s) => s.bookmarksOnly);
  const setBookmarksOnly = useGraphStore((s) => s.setBookmarksOnly);
  const onlyInvalid = useGraphStore((s) => s.onlyInvalid);
  const setOnlyInvalid = useGraphStore((s) => s.setOnlyInvalid);
  const validationAvailable = useGraphStore((s) => s.validationAvailable);
  const setLayoutType = useGraphStore((s) => s.setLayoutType);
  const setTopoOpen = useGraphStore((s) => s.setTopoOpen);
  const setLearningPathOpen = useGraphStore((s) => s.setLearningPathOpen);
  const setEntityHierarchyOpen = useGraphStore((s) => s.setEntityHierarchyOpen);
  const setEntityHierarchyInitialKey = useGraphStore(
    (s) => s.setEntityHierarchyInitialKey
  );
  const setHelpOpen = useGraphStore((s) => s.setHelpOpen);
  const setHotkeysOpen = useGraphStore((s) => s.setHotkeysOpen);
  const setValidationOpen = useGraphStore((s) => s.setValidationOpen);
  const setPathMode = useGraphStore((s) => s.setPathMode);
  const setPathSel = useGraphStore((s) => s.setPathSel);
  const setPathResult = useGraphStore((s) => s.setPathResult);
  const pathSel = useGraphStore((s) => s.pathSel);
  const tour = useGraphStore((s) => s.tour);
  const setTour = useGraphStore((s) => s.setTour);
  const rfInstance = useGraphStore((s) => s.rfInstance);
  const resetAll = useGraphStore((s) => s.resetAll);
  const setFilters = useGraphStore((s) => s.setFilters);
  const setNamespaceFilter = useGraphStore((s) => s.setNamespaceFilter);
  const setTagFilters = useGraphStore((s) => s.setTagFilters);
  const resetHiddenNodes = useGraphStore((s) => s.resetHiddenNodes);
  return (0, import_react10.useMemo)(
    () => buildCommands({
      theme,
      setTheme,
      compact,
      setCompact,
      showGroups,
      setShowGroups,
      bidirectional,
      setBidirectional,
      showEdgeLabels,
      setShowEdgeLabels,
      tooltipsEnabled,
      setTooltipsEnabled,
      heatmap,
      setHeatmap,
      isolatedOnly,
      setIsolatedOnly,
      nsMode,
      setNsMode,
      focusNode,
      setFocusNode,
      selectedNodeId,
      bookmarksOnly,
      setBookmarksOnly,
      onlyInvalid,
      setOnlyInvalid,
      validationAvailable,
      setLayoutType,
      setTopoOpen,
      setLearningPathOpen,
      setEntityHierarchyOpen,
      setHelpOpen,
      setHotkeysOpen,
      setValidationOpen,
      setEntityHierarchyInitialKey,
      tour,
      tourStop: () => setTour(null),
      rfInstance,
      navBack,
      navForward,
      handleFindCycles: () => document.dispatchEvent(new CustomEvent(EVT_FIND_CYCLES)),
      handleRunPath: () => {
        if (pathSel.length === 2) {
          const res = findPath(pathSel[0], pathSel[1], filteredEdges);
          if (res)
            setPathResult(res);
          else
            void alertDialog("\u041F\u0443\u0442\u044C \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D", {
              variant: "warning",
              detail: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043D\u0430\u0439\u0442\u0438 \u043F\u0443\u0442\u044C \u043C\u0435\u0436\u0434\u0443 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u043C\u0438 \u0443\u0437\u043B\u0430\u043C\u0438."
            });
        } else {
          setPathMode({ anchorId: null });
          setPathSel([]);
          setPathResult(null);
        }
      },
      handleExportJSON: onExportJSON,
      handleExportMarkdown: onExportMarkdown,
      handleExportPNG: onExportPNG,
      resetAll,
      setFilters,
      setNamespaceFilter,
      setTagFilters,
      resetHiddenNodes
    }),
    [
      theme,
      compact,
      showGroups,
      bidirectional,
      showEdgeLabels,
      tooltipsEnabled,
      heatmap,
      isolatedOnly,
      nsMode,
      focusNode,
      selectedNodeId,
      bookmarksOnly,
      onlyInvalid,
      validationAvailable,
      tour,
      rfInstance,
      pathSel,
      filteredEdges,
      navBack,
      navForward,
      onExportJSON,
      onExportMarkdown,
      onExportPNG
    ]
  );
}
var import_react10;
var init_useCommands = __esm({
  "src/web/hooks/useCommands.ts"() {
    "use strict";
    import_react10 = __toESM(require_react());
    init_useGraphStore();
    init_commands();
    init_events();
    init_path();
    init_dialogs();
  }
});

// src/web/lib/diff.ts
function createSnapshot(nodes, edges, server) {
  return {
    savedAt: (/* @__PURE__ */ new Date()).toISOString(),
    server,
    stats: { nodes: nodes.length, edges: edges.length },
    nodes: nodes.map((n) => ({
      id: n.id,
      domainId: n.data.domainId,
      nodeType: n.data.nodeType
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      kind: e.data && e.data.kind,
      fullLabel: e.data && e.data.fullLabel,
      refCount: e.data && e.data.refCount
    }))
  };
}
function computeDiff(nodes, edges, snap) {
  if (!snap || !Array.isArray(snap.nodes) || !Array.isArray(snap.edges))
    return null;
  const snapEdgeIds = new Set(snap.edges.map((x) => x.id));
  const snapNodeIds = new Set(snap.nodes.map((x) => x.id));
  const curEdgeIds = new Set(edges.map((x) => x.id));
  const curNodeIds = new Set(nodes.map((x) => x.id));
  const addedEdges = /* @__PURE__ */ new Set();
  const removedEdges = /* @__PURE__ */ new Set();
  const addedNodes = /* @__PURE__ */ new Set();
  const removedNodes = /* @__PURE__ */ new Set();
  curEdgeIds.forEach((id) => {
    if (!snapEdgeIds.has(id))
      addedEdges.add(id);
  });
  snapEdgeIds.forEach((id) => {
    if (!curEdgeIds.has(id))
      removedEdges.add(id);
  });
  curNodeIds.forEach((id) => {
    if (!snapNodeIds.has(id))
      addedNodes.add(id);
  });
  snapNodeIds.forEach((id) => {
    if (!curNodeIds.has(id))
      removedNodes.add(id);
  });
  return { addedNodes, removedNodes, addedEdges, removedEdges };
}
var init_diff = __esm({
  "src/web/lib/diff.ts"() {
    "use strict";
  }
});

// src/web/hooks/useSnapshots.ts
function useSnapshots(serverName) {
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const snapshotA = useGraphStore((s) => s.snapshotA);
  const snapshotB = useGraphStore((s) => s.snapshotB);
  const setSnapshotA = useGraphStore((s) => s.setSnapshotA);
  const setSnapshotB = useGraphStore((s) => s.setSnapshotB);
  const setDiffMode = useGraphStore((s) => s.setDiffMode);
  const showSnackbar = useGraphStore((s) => s.showSnackbar);
  const applyDiff = (0, import_react11.useCallback)(
    async (snap) => {
      const diff = computeDiff(nodes, edges, snap);
      if (!diff) {
        await alertDialog("\u0421\u043D\u0438\u043C\u043E\u043A \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u0435\u043D", {
          detail: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0441\u0442\u0440\u043E\u0438\u0442\u044C diff \u2014 \u0432\u043E\u0437\u043C\u043E\u0436\u043D\u043E, \u0444\u0430\u0439\u043B \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0451\u043D.",
          variant: "warning"
        });
        return;
      }
      setDiffMode({ ...diff, snapshot: snap });
    },
    [nodes, edges, setDiffMode]
  );
  const save = (0, import_react11.useCallback)(
    (slot) => {
      const snap = createSnapshot(nodes, edges, serverName);
      if (slot === "A")
        setSnapshotA(snap);
      else
        setSnapshotB(snap);
      showSnackbar(
        `\u0421\u043D\u0438\u043C\u043E\u043A \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D \u0432 ${slot} (${snap.stats.nodes} \u0443\u0437\u043B\u043E\u0432, ${snap.stats.edges} \u0441\u0432\u044F\u0437\u0435\u0439)`
      );
    },
    [nodes, edges, serverName, setSnapshotA, setSnapshotB, showSnackbar]
  );
  const load = (0, import_react11.useCallback)(
    async (slot) => {
      const snap = slot === "A" ? snapshotA : snapshotB;
      if (!snap)
        return;
      await applyDiff(snap);
      showSnackbar(
        `\u0421\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435 \u0441\u043E \u0441\u043D\u0438\u043C\u043A\u043E\u043C ${slot} \u043E\u0442 ` + new Date(snap.savedAt).toLocaleString("ru-RU", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit"
        })
      );
    },
    [snapshotA, snapshotB, applyDiff, showSnackbar]
  );
  const clear = (0, import_react11.useCallback)(
    async (slot) => {
      const ok = await confirmDialog(`\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u043D\u0438\u043C\u043E\u043A ${slot}?`, {
        detail: "\u0421\u043D\u0438\u043C\u043E\u043A \u0431\u0443\u0434\u0435\u0442 \u0443\u0434\u0430\u043B\u0451\u043D \u0438\u0437 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E\u0433\u043E \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0430.",
        danger: true,
        confirmLabel: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C"
      });
      if (!ok)
        return;
      if (slot === "A")
        setSnapshotA(null);
      else
        setSnapshotB(null);
    },
    [setSnapshotA, setSnapshotB]
  );
  const upload = (0, import_react11.useCallback)(
    (e) => {
      const file = e.target.files?.[0];
      if (!file)
        return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const snap = JSON.parse(ev.target?.result);
          await applyDiff(snap);
          showSnackbar("\u0421\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435 \u0441 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043D\u044B\u043C \u0444\u0430\u0439\u043B\u043E\u043C");
        } catch (err) {
          await alertDialog("\u041E\u0448\u0438\u0431\u043A\u0430 \u0447\u0442\u0435\u043D\u0438\u044F \u0441\u043D\u0438\u043C\u043A\u0430", {
            detail: err.message,
            variant: "danger"
          });
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [applyDiff, showSnackbar]
  );
  return { save, load, clear, upload };
}
var import_react11;
var init_useSnapshots = __esm({
  "src/web/hooks/useSnapshots.ts"() {
    "use strict";
    import_react11 = __toESM(require_react());
    init_useGraphStore();
    init_diff();
    init_dialogs();
  }
});

// src/web/hooks/useExports.ts
function useExports({
  visibleNodes,
  visibleEdges,
  counts,
  isolatedCount,
  cyclesCount,
  healthMap,
  cyclesInfo
}) {
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const namespaceFilter = useGraphStore((s) => s.namespaceFilter);
  const filters = useGraphStore((s) => s.filters);
  const exportJSON = (0, import_react12.useCallback)(() => {
    exportGraphJSON(nodes, edges);
  }, [nodes, edges]);
  const exportMarkdown = (0, import_react12.useCallback)(() => {
    const md = generateMarkdownReport({
      nodes,
      edges,
      cyclesInfo,
      healthMap,
      namespaceFilter,
      filters
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "domain-report-" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:.]/g, "-") + ".md";
    a.click();
    URL.revokeObjectURL(url);
  }, [nodes, edges, cyclesInfo, healthMap, namespaceFilter, filters]);
  const exportPNGFile = (0, import_react12.useCallback)(() => {
    exportPNG();
  }, []);
  const exportMermaidFile = (0, import_react12.useCallback)(() => {
    exportMermaid(visibleNodes, visibleEdges);
  }, [visibleNodes, visibleEdges]);
  const exportStats = (0, import_react12.useCallback)(() => {
    const deg = /* @__PURE__ */ new Map();
    nodes.forEach((n) => deg.set(n.id, 0));
    edges.forEach((e) => {
      if (deg.has(e.source))
        deg.set(e.source, deg.get(e.source) + 1);
      if (deg.has(e.target))
        deg.set(e.target, deg.get(e.target) + 1);
    });
    const topConnected = nodes.map((n) => ({ node: n, degree: deg.get(n.id) || 0 })).filter((x) => x.degree > 0).sort((a, b) => b.degree - a.degree).slice(0, 5);
    const worstHealth = nodes.filter((n) => n.data.nodeType === "domain").map((n) => {
      const h = healthMap.get(n.id);
      const score = h && typeof h === "object" ? h.score : typeof h === "number" ? h : 0;
      return { node: n, health: score };
    }).sort((a, b) => a.health - b.health).slice(0, 5);
    const nsMap = /* @__PURE__ */ new Map();
    nodes.forEach((n) => {
      if (n.data.nodeType !== "domain")
        return;
      const ns = n.data.domainId.split(".").slice(0, 2).join(".");
      nsMap.set(ns, (nsMap.get(ns) || 0) + 1);
    });
    const namespaces = Array.from(nsMap.entries()).sort((a, b) => b[1] - a[1]);
    const tagMap = /* @__PURE__ */ new Map();
    nodes.forEach((n) => {
      (n.data.tags || []).forEach(
        (t) => tagMap.set(String(t), (tagMap.get(String(t)) || 0) + 1)
      );
    });
    const tagCloud = Array.from(tagMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 14);
    exportStatsMarkdown(
      nodes,
      edges,
      counts,
      isolatedCount,
      cyclesCount,
      topConnected,
      worstHealth,
      namespaces,
      tagCloud
    );
  }, [nodes, edges, counts, isolatedCount, cyclesCount, healthMap]);
  return {
    exportJSON,
    exportMarkdown,
    exportPNGFile,
    exportMermaidFile,
    exportStats
  };
}
var import_react12;
var init_useExports = __esm({
  "src/web/hooks/useExports.ts"() {
    "use strict";
    import_react12 = __toESM(require_react());
    init_useGraphStore();
    init_export();
    init_markdown();
  }
});

// src/web/hooks/useInitialFit.ts
function useInitialFit(visibleNodesCount) {
  const rfInstance = useGraphStore((s) => s.rfInstance);
  const didInitialFit = useGraphStore((s) => s.didInitialFit);
  const setDidInitialFit = useGraphStore((s) => s.setDidInitialFit);
  const pendingCenterNodeId = useGraphStore((s) => s.pendingCenterNodeId);
  (0, import_react13.useEffect)(() => {
    if (didInitialFit)
      return;
    if (visibleNodesCount === 0)
      return;
    if (!rfInstance)
      return;
    if (pendingCenterNodeId) {
      setDidInitialFit(true);
      return;
    }
    const t = setTimeout(() => {
      if (!rfInstance)
        return;
      try {
        rfInstance.fitView({ duration: 0, padding: 0.2 });
        setDidInitialFit(true);
      } catch {
      }
    }, 250);
    return () => clearTimeout(t);
  }, [visibleNodesCount, rfInstance, didInitialFit, setDidInitialFit, pendingCenterNodeId]);
}
var import_react13;
var init_useInitialFit = __esm({
  "src/web/hooks/useInitialFit.ts"() {
    "use strict";
    import_react13 = __toESM(require_react());
    init_useGraphStore();
  }
});

// src/web/hooks/usePanelNode.ts
var import_react14;
var init_usePanelNode = __esm({
  "src/web/hooks/usePanelNode.ts"() {
    "use strict";
    import_react14 = __toESM(require_react());
    init_useGraphStore();
  }
});

// src/web/lib/algorithms/cycles.ts
function findCycles(nodes, edges) {
  const adjacency = /* @__PURE__ */ new Map();
  nodes.forEach((n) => adjacency.set(n.id, []));
  edges.forEach((e) => {
    if (adjacency.has(e.source))
      adjacency.get(e.source).push(e.target);
  });
  let index = 0;
  const stack = [];
  const onStack = /* @__PURE__ */ new Set();
  const indices = /* @__PURE__ */ new Map();
  const lowlinks = /* @__PURE__ */ new Map();
  const sccs = [];
  function strongconnect(v) {
    indices.set(v, index);
    lowlinks.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);
    const neighbors = adjacency.get(v) || [];
    for (const to of neighbors) {
      if (!adjacency.has(to))
        continue;
      if (!indices.has(to)) {
        strongconnect(to);
        lowlinks.set(v, Math.min(lowlinks.get(v), lowlinks.get(to)));
      } else if (onStack.has(to)) {
        lowlinks.set(v, Math.min(lowlinks.get(v), indices.get(to)));
      }
    }
    if (lowlinks.get(v) === indices.get(v)) {
      const scc = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      if (scc.length > 1)
        sccs.push(scc);
    }
  }
  for (const n of nodes) {
    if (!indices.has(n.id))
      strongconnect(n.id);
  }
  const nodeToScc = /* @__PURE__ */ new Map();
  sccs.forEach((scc, i) => {
    scc.forEach((n) => nodeToScc.set(n, i));
  });
  const cycleNodes = /* @__PURE__ */ new Set();
  sccs.forEach((scc) => scc.forEach((n) => cycleNodes.add(n)));
  const sccEdgeSets = sccs.map(() => /* @__PURE__ */ new Set());
  edges.forEach((e) => {
    const s = nodeToScc.get(e.source);
    const t = nodeToScc.get(e.target);
    if (s !== void 0 && s === t) {
      sccEdgeSets[s].add(e.id);
    }
  });
  const cycleEdges = /* @__PURE__ */ new Set();
  sccEdgeSets.forEach((set) => set.forEach((id) => cycleEdges.add(id)));
  const cycles = sccs.map((scc, idx) => ({
    nodeIds: new Set(scc),
    edgeIds: sccEdgeSets[idx]
  }));
  return { sccs, cycleNodes, cycleEdges, cycles };
}
var init_cycles = __esm({
  "src/web/lib/algorithms/cycles.ts"() {
    "use strict";
  }
});

// src/web/hooks/useGraphEvents.ts
function useGraphEvents({
  displayNodes,
  displayEdges
}) {
  const setCycleHighlight = useGraphStore((s) => s.setCycleHighlight);
  const cycleHighlight = useGraphStore((s) => s.cycleHighlight);
  const setSelectedNodeId = useGraphStore((s) => s.setSelectedNodeId);
  const setFocusNode = useGraphStore((s) => s.setFocusNode);
  const setPathResult = useGraphStore((s) => s.setPathResult);
  const setPathSel = useGraphStore((s) => s.setPathSel);
  const rfInstance = useGraphStore((s) => s.rfInstance);
  (0, import_react15.useEffect)(() => {
    const onFindCycles = () => {
      if (cycleHighlight) {
        setCycleHighlight(null);
        return;
      }
      const info = findCycles(displayNodes, displayEdges);
      if (info.cycleNodes.size === 0) {
        void alertDialog("\u0426\u0438\u043A\u043B\u044B \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B", {
          variant: "info",
          detail: "\u0412 \u0433\u0440\u0430\u0444\u0435 \u043D\u0435\u0442 \u0446\u0438\u043A\u043B\u0438\u0447\u0435\u0441\u043A\u0438\u0445 \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0435\u0439."
        });
        return;
      }
      setCycleHighlight({ cycles: info.cycles, activeIndex: 0 });
      setSelectedNodeId(null);
      setFocusNode(null);
      setPathResult(null);
      setPathSel([]);
    };
    document.addEventListener(EVT_FIND_CYCLES, onFindCycles);
    return () => {
      document.removeEventListener(EVT_FIND_CYCLES, onFindCycles);
    };
  }, [
    displayNodes,
    displayEdges,
    cycleHighlight,
    setCycleHighlight,
    setSelectedNodeId,
    setFocusNode,
    setPathResult,
    setPathSel,
    rfInstance
  ]);
  (0, import_react15.useEffect)(() => {
    if (!cycleHighlight)
      return;
    const t = setTimeout(() => {
      fitActiveOrAll();
    }, 30);
    return () => clearTimeout(t);
  }, [cycleHighlight?.activeIndex, cycleHighlight?.cycles]);
}
var import_react15;
var init_useGraphEvents = __esm({
  "src/web/hooks/useGraphEvents.ts"() {
    "use strict";
    import_react15 = __toESM(require_react());
    init_useGraphStore();
    init_cycles();
    init_events();
    init_fit();
    init_dialogs();
  }
});

// src/web/lib/tooltip-builders.ts
function escapeHtml(s) {
  if (s === null || s === void 0)
    return "";
  return String(s).replace(/[&<>"']/g, (c) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return map[c];
  });
}
function buildNodeTooltip(node) {
  const d = node.data;
  const typeLabel = d.nodeType === "domain" ? "\u041A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0434\u043E\u043C\u0435\u043D" : d.nodeType === "missing" ? "\u041D\u0435\u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439 \u0434\u043E\u043C\u0435\u043D" : "\u0411\u0438\u0442\u044B\u0439 YAML";
  const typeColor = d.nodeType === "domain" ? "#10b981" : d.nodeType === "missing" ? "#f59e0b" : "#ef4444";
  let html = `<div class="tooltip__header" style="color:${typeColor}">${escapeHtml(
    typeLabel
  )}</div>`;
  html += '<div class="tooltip__body">';
  html += `<div class="tooltip__row"><span class="tooltip__label">ID:</span><span class="tooltip__value">${escapeHtml(
    d.domainId
  )}</span></div>`;
  if (d.label && d.label !== d.domainId) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435:</span><span class="tooltip__value">${escapeHtml(
      d.label
    )}</span></div>`;
  }
  if (d.version) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u0412\u0435\u0440\u0441\u0438\u044F:</span><span class="tooltip__value">${escapeHtml(
      d.version
    )}</span></div>`;
  }
  if (d.author) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u0410\u0432\u0442\u043E\u0440:</span><span class="tooltip__value">${escapeHtml(
      d.author
    )}</span></div>`;
  }
  if (d.entitiesCount != null) {
    html += `<div class="tooltip__row"><span class="tooltip__label">Entities:</span><span class="tooltip__value">${d.entitiesCount}</span></div>`;
  }
  if (d.updatedAt) {
    let dt = String(d.updatedAt);
    try {
      dt = new Date(d.updatedAt).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
    }
    html += `<div class="tooltip__row"><span class="tooltip__label">\u041E\u0431\u043D\u043E\u0432\u043B\u0451\u043D:</span><span class="tooltip__value">${escapeHtml(
      dt
    )}</span></div>`;
  }
  const healthScore = d.health && typeof d.health === "object" ? d.health.score : d.health;
  if (healthScore != null && d.nodeType === "domain") {
    const healthCls = healthScore >= 80 ? "good" : healthScore >= 50 ? "mid" : "bad";
    html += `<div class="tooltip__row"><span class="tooltip__label">Health:</span><span class="tooltip__value tooltip__value--${healthCls}">${healthScore}/100</span></div>`;
  }
  if (d.__validationStatus === "invalid" && (d.__validationCount ?? 0) > 0) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u0412\u0430\u043B\u0438\u0434\u0430\u0446\u0438\u044F:</span><span class="tooltip__value tooltip__value--bad">${d.__validationCount} \u043F\u0440\u043E\u0431\u043B\u0435\u043C</span></div>`;
  }
  if (d.hasDraft === true) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u0427\u0435\u0440\u043D\u043E\u0432\u0438\u043A:</span><span class="tooltip__value" style="color:#f59e0b">\u0435\u0441\u0442\u044C \u043D\u0435\u043E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F</span></div>`;
  }
  if (d.status) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u0421\u0442\u0430\u0442\u0443\u0441:</span><span class="tooltip__value" style="color:${d.status === "DISABLED" ? "#ef4444" : "#10b981"}">${d.status === "DISABLED" ? "\u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D" : "\u0432\u043A\u043B\u044E\u0447\u0451\u043D"}</span></div>`;
  }
  if (d.description) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435:</span><span class="tooltip__value">${escapeHtml(
      d.description
    )}</span></div>`;
  }
  if (d.tags && d.tags.length > 0) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u0422\u0435\u0433\u0438:</span><span class="tooltip__value">${d.tags.map(escapeHtml).join(", ")}</span></div>`;
  }
  if (d.filePath) {
    html += `<div class="tooltip__row"><span class="tooltip__label">\u0424\u0430\u0439\u043B:</span><span class="tooltip__value" style="font-size:11px">${escapeHtml(
      d.filePath
    )}</span></div>`;
    html += `<div style="margin-top:10px"><button class="tooltip__btn js-open-file" data-file="${escapeHtml(
      d.filePath
    )}">\u{1F4C2} \u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B</button></div>`;
  }
  const refs = d.fqidRefs || [];
  if (refs.length > 0) {
    html += '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">';
    html += `<div class="tooltip__label" style="margin-bottom:8px">FQID \u0441\u0441\u044B\u043B\u043A\u0438 (${refs.length}):</div>`;
    html += '<div class="tooltip__fqid-list">';
    refs.forEach((ref) => {
      html += '<div class="tooltip__ref">';
      html += `<div class="tooltip__fqid js-open-file" data-file="${escapeHtml(
        ref.filePath || ""
      )}" data-fqid="${escapeHtml(ref.fullFQID || "")}" style="cursor:pointer; color:var(--accent-hover); text-decoration:underline dotted">${escapeHtml(ref.fullFQID)}</div>`;
      html += `<div class="tooltip__path">${escapeHtml(ref.propertyPath)}</div>`;
      html += `<button class="tooltip__btn js-open-file" data-file="${escapeHtml(
        ref.filePath || ""
      )}" data-fqid="${escapeHtml(ref.fullFQID || "")}">\u{1F4C2} \u041E\u0442\u043A\u0440\u044B\u0442\u044C</button>`;
      html += "</div>";
    });
    html += "</div></div>";
  }
  html += "</div>";
  return html;
}
function buildEdgeTooltip(edge, refs) {
  const fullLabel = edge.data && edge.data.fullLabel || edge.label || edge.id;
  const link = edge.data && edge.data.linkData || {};
  const nameFrom = link.nameFrom || {};
  const side1Text = nameFrom.side1 || link.sourceEntity || null;
  const side2Text = nameFrom.side2 || link.targetEntity || null;
  const side1Domain = edge.data && edge.data.side1Domain;
  const side2Domain = edge.data && edge.data.side2Domain;
  function renderSide(labelText, text, domain) {
    if (!text)
      return "";
    const clickable = !!domain;
    let h = `<div class="tooltip__row"><span class="tooltip__label">${labelText}</span>`;
    if (clickable) {
      h += `<span class="tooltip__value js-goto-domain" data-domain="${escapeHtml(
        domain
      )}" style="cursor:pointer;color:var(--accent-hover);text-decoration:underline dotted">${escapeHtml(
        text
      )}</span>`;
    } else {
      h += `<span class="tooltip__value" style="color:var(--text-400)">${escapeHtml(
        text
      )}</span>`;
    }
    return h + "</div>";
  }
  let html = `<div class="tooltip__header">\u0421\u0432\u044F\u0437\u044C: ${escapeHtml(fullLabel)}</div>`;
  html += '<div class="tooltip__body">';
  html += renderSide("\u0421\u0442\u043E\u0440\u043E\u043D\u0430 1:", side1Text, side1Domain);
  html += renderSide("\u0421\u0442\u043E\u0440\u043E\u043D\u0430 2:", side2Text, side2Domain);
  if (refs.length > 0) {
    html += `<div class="tooltip__label" style="margin-top:8px;margin-bottom:8px">FQID \u0441\u0441\u044B\u043B\u043A\u0438 (${refs.length}):</div>`;
    html += '<div class="tooltip__fqid-list">';
    refs.forEach((ref) => {
      html += '<div class="tooltip__ref">';
      html += `<div class="tooltip__fqid">${escapeHtml(ref.fullFQID)}</div>`;
      if (ref.propertyPath) {
        html += `<div class="tooltip__path">${escapeHtml(ref.propertyPath)}</div>`;
      }
      html += `<button class="tooltip__btn js-open-file" data-file="${escapeHtml(
        ref.filePath || ""
      )}" data-fqid="${escapeHtml(ref.fullFQID || "")}">\u{1F4C2} \u041E\u0442\u043A\u0440\u044B\u0442\u044C</button>`;
      html += "</div>";
    });
    html += "</div>";
  }
  html += "</div>";
  return html;
}
var init_tooltip_builders = __esm({
  "src/web/lib/tooltip-builders.ts"() {
    "use strict";
  }
});

// src/web/hooks/useNodeInteractions.ts
function useNodeInteractions({
  filteredEdges
}) {
  const tooltip = useTooltip();
  const { goto } = useNavigation();
  const store = useGraphStore;
  const handleNodeClick = (0, import_react16.useCallback)(
    (_e, node) => {
      tooltip.hide();
      const s = store.getState();
      if (s.pathMode) {
        if (!s.pathMode.anchorId) {
          s.setPathMode({
            kind: s.pathMode.kind,
            anchorId: node.id,
            anchorDomainId: node.data.domainId
          });
          s.setPathSel([node.id]);
          return;
        }
        const anchorId = s.pathMode.anchorId;
        const clickedId = node.id;
        if (anchorId === clickedId) {
          s.setPathMode(null);
          s.setPathSel([]);
          return;
        }
        const [startId, endId] = s.pathMode.kind === "to" ? [clickedId, anchorId] : [anchorId, clickedId];
        const res = findPath(startId, endId, filteredEdges);
        if (res) {
          s.setPathResult(res);
          s.setPathMode(null);
          s.setPathSel([]);
        } else {
          void alertDialog("\u041F\u0443\u0442\u044C \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D", {
            variant: "warning",
            detail: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043D\u0430\u0439\u0442\u0438 \u043F\u0443\u0442\u044C \u043C\u0435\u0436\u0434\u0443 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u043C\u0438 \u0443\u0437\u043B\u0430\u043C\u0438."
          });
          s.setPathMode(null);
          s.setPathSel([]);
        }
        return;
      }
      s.setSelectedEdgeId(null);
      s.setPathResult(null);
      s.setPathSel([]);
      s.setSelectedNodeId(node.id);
      s.setFocusNode(null);
      s.pushNav(node.data.domainId);
      if (s.sidePanelEnabled) {
        s.setPanelNodeId(node.id);
        s.setPanelTab("details");
        s.setPanelOpen(true);
      }
    },
    [tooltip, filteredEdges, store]
  );
  const handleNodeDoubleClick = (0, import_react16.useCallback)(
    (_e, node) => {
      const s = store.getState();
      if (s.focusNode === node.id) {
        s.setFocusNode(null);
      } else {
        s.setFocusNode(node.id);
        s.setSelectedNodeId(node.id);
      }
    },
    [store]
  );
  const handleNodeContextMenu = (0, import_react16.useCallback)(
    (e, node) => {
      e.preventDefault();
      tooltip.hide();
      store.getState().setContextMenu({
        x: e.clientX,
        y: e.clientY,
        nodeId: node.id
      });
    },
    [tooltip, store]
  );
  const handleNodeMouseEnter = (0, import_react16.useCallback)(
    (e, node) => {
      const s = store.getState();
      if (!s.tooltipsEnabled)
        return;
      if (s.pathSel.length > 0 || s.pathMode)
        return;
      const curZoom = s.rfInstance ? s.rfInstance.getZoom() : 1;
      if (curZoom < 0.15)
        return;
      tooltip.showForNode(node.id, () => buildNodeTooltip(node), e);
    },
    [tooltip, store]
  );
  const handleEdgeMouseEnter = (0, import_react16.useCallback)(
    (e, edge) => {
      const s = store.getState();
      if (!s.tooltipsEnabled)
        return;
      if (s.pathSel.length > 0 || s.pathMode)
        return;
      const refs = edge.data && edge.data.fqidRefs || [];
      tooltip.showForNode(
        "edge:" + edge.id,
        () => buildEdgeTooltip(edge, refs),
        e
      );
    },
    [tooltip, store]
  );
  const handleEdgeClick = (0, import_react16.useCallback)(
    (_e, edge) => {
      const s = store.getState();
      const realId = edge.data && edge.data.originalId || edge.id;
      s.setSelectedEdgeId(realId);
      if (s.sidePanelEnabled) {
        s.setPanelTab("edge");
        s.setPanelOpen(true);
      }
      tooltip.hide();
    },
    [tooltip, store]
  );
  const handlePaneClick = (0, import_react16.useCallback)(() => {
    document.dispatchEvent(new CustomEvent("close-all-popovers"));
    tooltip.hide();
    const s = store.getState();
    s.setSelectedNodeId(null);
    s.setSelectedEdgeId(null);
    s.setFocusNode(null);
    s.setPathResult(null);
    s.setPathSel([]);
    s.setPathMode(null);
    s.setContextMenu(null);
    s.setPanelNodeId(null);
    s.setPanelOpen(false);
  }, [tooltip, store]);
  const handlePaneContextMenu = (0, import_react16.useCallback)((e) => {
    e.preventDefault();
  }, []);
  const handleContextAction = (0, import_react16.useCallback)(
    (action, nodeId) => {
      const s = store.getState();
      const node = s.nodes.find((n) => n.id === nodeId);
      if (!node)
        return;
      switch (action) {
        case "focus":
          s.setFocusNode(nodeId);
          s.setSelectedNodeId(null);
          break;
        case "dependents":
          s.setFocusNode(nodeId);
          s.setFocusDepth(3);
          break;
        case "path-from":
          s.setPathMode({ kind: "from", anchorId: nodeId });
          s.setPathSel([]);
          s.setPathResult(null);
          break;
        case "path-to":
          s.setPathMode({ kind: "to", anchorId: nodeId });
          s.setPathSel([]);
          s.setPathResult(null);
          break;
        case "open-file":
          if (node.data.filePath)
            openFileInEditor(node.data.filePath, null, node.data.domainId);
          break;
        case "copy-id":
          navigator.clipboard.writeText(node.data.domainId);
          break;
        case "hide":
          s.hideNode(nodeId);
          break;
        case "bookmark":
          s.toggleBookmark(nodeId);
          break;
      }
    },
    [store, openFileInEditor]
  );
  return {
    handleNodeClick,
    handleNodeDoubleClick,
    handleNodeContextMenu,
    handleNodeMouseEnter,
    handleNodeMouseLeave: tooltip.scheduleHide,
    handleEdgeClick,
    handleEdgeMouseEnter,
    handleEdgeMouseLeave: tooltip.scheduleHide,
    handlePaneClick,
    handlePaneContextMenu,
    handleContextAction
  };
}
var import_react16;
var init_useNodeInteractions = __esm({
  "src/web/hooks/useNodeInteractions.ts"() {
    "use strict";
    import_react16 = __toESM(require_react());
    init_useGraphStore();
    init_useNavigation();
    init_useTooltip();
    init_path();
    init_tooltip_builders();
    init_open_file();
    init_dialogs();
  }
});

// src/web/hooks/useGraphLayout.ts
function useGraphLayout({
  filteredNodes,
  filteredEdges,
  filteredIdsHash
}) {
  const layoutType = useGraphStore((s) => s.layoutType);
  const clusterDepth = useGraphStore((s) => s.clusterDepth);
  const compact = useGraphStore((s) => s.compact);
  const setNodes = useGraphStore((s) => s.setNodes);
  const setClusterBoxes = useGraphStore((s) => s.setClusterBoxes);
  const setClusterGroupCount = useGraphStore((s) => s.setClusterGroupCount);
  const rfInstance = useGraphStore((s) => s.rfInstance);
  const appliedRef = (0, import_react17.useRef)(null);
  const nodesRef = (0, import_react17.useRef)([]);
  const edgesRef = (0, import_react17.useRef)([]);
  const nsMode = useGraphStore((s) => s.nsMode);
  nodesRef.current = useGraphStore.getState().nodes;
  edgesRef.current = filteredEdges;
  const applyLayout = (0, import_react17.useCallback)(
    (type, depth) => {
      const layoutInput = filteredNodes.map((n) => ({
        ...n,
        data: { ...n.data, __compact: compact }
      }));
      if (layoutInput.length === 0)
        return;
      const result = runLayout(layoutInput, filteredEdges, type, { depth });
      const posMap = /* @__PURE__ */ new Map();
      result.nodes.forEach((n) => posMap.set(n.id, n.position));
      setClusterBoxes(
        type === "cluster" || type === "folder" ? result.boxes : []
      );
      setClusterGroupCount(result.boxes.length);
      const visibleIds = new Set(filteredNodes.map((n) => n.id));
      setNodes(
        (prev) => prev.map((n) => {
          const visible = visibleIds.has(n.id);
          const newPos = posMap.get(n.id);
          const w = compact ? NODE_W_COMPACT : NODE_W_NORMAL;
          const h = compact ? NODE_H_COMPACT : NODE_H_NORMAL;
          if (visible && newPos) {
            return {
              ...n,
              position: newPos,
              hidden: false,
              width: w,
              height: h
            };
          }
          return { ...n, hidden: !visible };
        })
      );
    },
    [
      filteredNodes,
      filteredEdges,
      compact,
      setNodes,
      setClusterBoxes,
      setClusterGroupCount
    ]
  );
  (0, import_react17.useEffect)(() => {
    if (!filteredIdsHash)
      return;
    if (nsMode) {
      setClusterBoxes([]);
      setClusterGroupCount(0);
      appliedRef.current = null;
      return;
    }
    const key = `${layoutType}:${clusterDepth}:${compact}:${filteredIdsHash}`;
    if (appliedRef.current === key)
      return;
    appliedRef.current = key;
    applyLayout(layoutType, clusterDepth);
    setTimeout(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (rfInstance) {
            try {
              rfInstance.fitView({ duration: 400, padding: 0.15 });
            } catch {
            }
          }
        });
      });
    }, 80);
  }, [
    filteredIdsHash,
    layoutType,
    clusterDepth,
    compact,
    applyLayout,
    rfInstance,
    nsMode,
    setClusterBoxes,
    setClusterGroupCount
  ]);
  (0, import_react17.useEffect)(() => {
    const w = compact ? NODE_W_COMPACT : NODE_W_NORMAL;
    const h = compact ? NODE_H_COMPACT : NODE_H_NORMAL;
    setNodes(
      (prev) => prev.map(
        (n) => n.width === w && n.height === h ? n : { ...n, width: w, height: h }
      )
    );
  }, [compact, setNodes]);
  const relayout = (0, import_react17.useCallback)(() => {
    appliedRef.current = null;
    if (nsMode) {
      setNodes((prev) => [...prev]);
      return;
    }
    applyLayout(layoutType, clusterDepth);
    setTimeout(() => {
      if (rfInstance) {
        try {
          rfInstance.fitView({ duration: 500 });
        } catch {
        }
      }
    }, 100);
  }, [applyLayout, layoutType, clusterDepth, rfInstance, nsMode, setNodes]);
  const invalidate = (0, import_react17.useCallback)(() => {
    appliedRef.current = null;
  }, []);
  return { relayout, invalidate };
}
var import_react17, NODE_W_NORMAL, NODE_H_NORMAL, NODE_W_COMPACT, NODE_H_COMPACT;
var init_useGraphLayout = __esm({
  "src/web/hooks/useGraphLayout.ts"() {
    "use strict";
    import_react17 = __toESM(require_react());
    init_useGraphStore();
    init_layout();
    NODE_W_NORMAL = 300;
    NODE_H_NORMAL = 88;
    NODE_W_COMPACT = 42;
    NODE_H_COMPACT = 42;
  }
});

// src/web/hooks/useGlobalClickDelegation.ts
function useGlobalClickDelegation(goto, hideTooltip) {
  (0, import_react18.useEffect)(() => {
    const handler = (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function")
        return;
      const openBtn = target.closest(".js-open-file");
      if (openBtn) {
        e.stopPropagation();
        e.preventDefault();
        const file = openBtn.getAttribute("data-file");
        const fqid = openBtn.getAttribute("data-fqid");
        hideTooltip();
        if (file)
          openFileInEditor(file, fqid);
        return;
      }
      const gotoBtn = target.closest(".js-goto-domain");
      if (gotoBtn) {
        e.stopPropagation();
        e.preventDefault();
        const domain = gotoBtn.getAttribute("data-domain");
        if (!domain)
          return;
        goto(domain);
        hideTooltip();
        return;
      }
    };
    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, [goto, hideTooltip]);
}
var import_react18;
var init_useGlobalClickDelegation = __esm({
  "src/web/hooks/useGlobalClickDelegation.ts"() {
    "use strict";
    import_react18 = __toESM(require_react());
    init_open_file();
  }
});

// src/web/hooks/useDependencyFreshness.ts
function useDependencyFreshness() {
  const { index } = useModelIndex();
  const remoteInfo = readRemoteInfo();
  const { outdated } = useOutdatedDomains(remoteInfo);
  const setFreshness = useGraphStore((s) => s.setFreshnessMap);
  (0, import_react19.useEffect)(() => {
    if (!index || outdated.size === 0) {
      setFreshness(/* @__PURE__ */ new Map());
      return;
    }
    const map = /* @__PURE__ */ new Map();
    outdated.forEach((info, changedDomainId) => {
      const report = computeFreshness(
        index,
        changedDomainId,
        info?.serverVersion || ""
      );
      for (const { domainId: staleDomain, refs } of report.staleDomains) {
        map.set(staleDomain, (map.get(staleDomain) || 0) + refs.length);
      }
    });
    setFreshness(map);
  }, [index, outdated, setFreshness]);
}
var import_react19;
var init_useDependencyFreshness = __esm({
  "src/web/hooks/useDependencyFreshness.ts"() {
    "use strict";
    import_react19 = __toESM(require_react());
    init_useModelIndex();
    init_useOutdatedDomains();
    init_useGraphStore();
    init_initial();
    init_dependency_freshness();
  }
});

// src/web/hooks/index.ts
var init_hooks = __esm({
  "src/web/hooks/index.ts"() {
    "use strict";
    init_useGraphFilters();
    init_useGraphHighlight();
    init_useHeatmapValues();
    init_useVisibleNodes();
    init_useVisibleEdges();
    init_useTooltip();
    init_useHotkeys();
    init_useSearch();
    init_useValidation();
    init_useNavigation();
    init_useMonaco();
    init_useMarked();
    init_useCommands();
    init_useSnapshots();
    init_useExports();
    init_useInitialFit();
    init_usePanelNode();
    init_useGraphEvents();
    init_useNodeInteractions();
    init_useGraphLayout();
    init_useGlobalClickDelegation();
    init_useDependencyFreshness();
  }
});

// src/web/components/modals/WhatsNewModal.tsx
function readAck(server) {
  try {
    return localStorage.getItem(ACK_KEY(server));
  } catch {
    return null;
  }
}
function writeAck(server, ts) {
  try {
    localStorage.setItem(ACK_KEY(server), ts);
  } catch {
  }
}
function semanticDiffTotal(d) {
  if (!d)
    return 0;
  const s = d.stats;
  return s.entitiesAdded + s.entitiesRemoved + s.entitiesChanged + s.attributesAdded + s.attributesRemoved + s.attributesChanged + s.inheritanceChanged + s.mixinsAdded + s.mixinsRemoved + s.dataTypesAdded + s.dataTypesRemoved + s.domainsAdded + s.domainsRemoved + s.domainsChanged + (s.genericAdded ?? 0) + (s.genericRemoved ?? 0) + (s.genericChanged ?? 0);
}
function semanticDiffFingerprint(d) {
  return d ? JSON.stringify(d.stats) : "";
}
function readModelAck(server) {
  try {
    return localStorage.getItem(MODEL_ACK_KEY(server));
  } catch {
    return null;
  }
}
function writeModelAck(server, fp) {
  try {
    localStorage.setItem(MODEL_ACK_KEY(server), fp);
  } catch {
  }
}
function WhatsNewModal({ diff, server }) {
  const open = useGraphStore((s) => s.whatsNewOpen);
  const setOpen = useGraphStore((s) => s.setWhatsNewOpen);
  const { diff: modelDiff } = useModelDiff();
  const ackedAt = readAck(server);
  const isAcked = !!(ackedAt && diff?.currentFetchedAt && ackedAt === diff.currentFetchedAt);
  const modelTotal = semanticDiffTotal(modelDiff);
  const modelFp = semanticDiffFingerprint(modelDiff);
  const isModelAcked = modelTotal > 0 && readModelAck(server) === modelFp;
  const [ackChecked, setAckChecked] = (0, import_react20.useState)(isAcked);
  (0, import_react20.useEffect)(() => {
    if (open)
      setAckChecked(isAcked && (modelTotal === 0 || isModelAcked));
  }, [open, isAcked, isModelAcked, modelTotal]);
  if (!open)
    return null;
  const total = diff ? diff.added.length + diff.removed.length + diff.changed.length : 0;
  if (total === 0 && modelTotal === 0)
    return null;
  const close = () => setOpen(false);
  const persistAck = () => {
    if (diff?.currentFetchedAt) {
      writeAck(server, diff.currentFetchedAt);
    }
    if (modelTotal > 0)
      writeModelAck(server, modelFp);
  };
  const acknowledge = () => {
    if (!ackChecked)
      return;
    persistAck();
    setOpen(false);
  };
  return (0, import_react_dom.createPortal)(
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "div",
      {
        className: "dialog-overlay",
        onMouseDown: isAcked ? close : void 0,
        children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "div",
          {
            className: "dialog dialog--wide",
            style: { maxWidth: 640 },
            role: "dialog",
            "aria-modal": "true",
            onMouseDown: (e) => e.stopPropagation(),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dialog__header", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dialog__icon dialog__icon--info", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MIcon, { name: "celebration" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { id: "dg-whatsnew-title", className: "dialog__title", children: "\u0427\u0442\u043E \u043D\u043E\u0432\u043E\u0433\u043E" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                "div",
                {
                  className: "dialog__body",
                  style: { maxHeight: "60vh", overflowY: "auto" },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                      "div",
                      {
                        style: {
                          color: "var(--text-400)",
                          fontSize: 12,
                          marginBottom: 14
                        },
                        children: diff ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                          formatDate(diff.previousFetchedAt),
                          " \u2192",
                          " ",
                          formatDate(diff.currentFetchedAt),
                          " \xB7 ",
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: total }),
                          " ",
                          total === 1 ? "\u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435" : "\u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439"
                        ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F \u0432 \u043C\u043E\u0434\u0435\u043B\u0438 \u0434\u043E\u043C\u0435\u043D\u043E\u0432" })
                      }
                    ),
                    modelDiff && modelTotal > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                      Section,
                      {
                        title: "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F \u0432 \u043C\u043E\u0434\u0435\u043B\u0438",
                        count: modelTotal,
                        color: "#38bdf8",
                        icon: "difference",
                        children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                          "div",
                          {
                            style: {
                              padding: "6px 10px",
                              borderRadius: 4,
                              background: "var(--bg-800, #0d1424)",
                              border: "1px solid var(--border, #334155)",
                              fontSize: 12,
                              color: "var(--text-400)",
                              display: "flex",
                              flexDirection: "column",
                              gap: 4
                            },
                            children: [
                              modelDiff.stats.entitiesRemoved > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                                "\u0423\u0434\u0430\u043B\u0435\u043D\u043E \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439:",
                                " ",
                                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { style: { color: "#ef4444" }, children: modelDiff.stats.entitiesRemoved }),
                                modelDiff.entities.removed.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { color: "var(--text-500)" }, children: [
                                  " \u2014 ",
                                  modelDiff.entities.removed.slice(0, 5).map((e) => e.entityId ?? e.fqid).join(", "),
                                  modelDiff.entities.removed.length > 5 && "\u2026"
                                ] })
                              ] }),
                              modelDiff.stats.entitiesAdded > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                                "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439:",
                                " ",
                                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { style: { color: "#22c55e" }, children: modelDiff.stats.entitiesAdded })
                              ] }),
                              modelDiff.stats.entitiesChanged > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                                "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u043E \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439:",
                                " ",
                                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { style: { color: "#f59e0b" }, children: modelDiff.stats.entitiesChanged }),
                                " (\u0430\u0442\u0440\u0438\u0431\u0443\u0442\u044B: +",
                                modelDiff.stats.attributesAdded,
                                " / \u2212",
                                modelDiff.stats.attributesRemoved,
                                " / ~",
                                modelDiff.stats.attributesChanged,
                                ")"
                              ] }),
                              modelDiff.stats.mixinsAdded + modelDiff.stats.mixinsRemoved > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                                "\u041F\u0440\u0438\u043C\u0435\u0441\u0438: +",
                                modelDiff.stats.mixinsAdded,
                                " / \u2212",
                                modelDiff.stats.mixinsRemoved
                              ] }),
                              modelDiff.stats.dataTypesAdded + modelDiff.stats.dataTypesRemoved > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                                "\u0422\u0438\u043F\u044B \u0434\u0430\u043D\u043D\u044B\u0445: +",
                                modelDiff.stats.dataTypesAdded,
                                " / \u2212",
                                modelDiff.stats.dataTypesRemoved
                              ] }),
                              (modelDiff.stats.genericAdded ?? 0) + (modelDiff.stats.genericRemoved ?? 0) + (modelDiff.stats.genericChanged ?? 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                                "\u041F\u0440\u043E\u0447\u0438\u0435 \u0441\u0435\u043A\u0446\u0438\u0438: +",
                                modelDiff.stats.genericAdded ?? 0,
                                " / \u2212",
                                modelDiff.stats.genericRemoved ?? 0,
                                " / ~",
                                modelDiff.stats.genericChanged ?? 0
                              ] }),
                              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                                "button",
                                {
                                  className: "btn",
                                  style: { marginTop: 6, alignSelf: "flex-start" },
                                  onClick: () => {
                                    if (ackChecked)
                                      persistAck();
                                    setOpen(false);
                                    useGraphStore.getState().setModelDiffOpen(true);
                                  },
                                  children: [
                                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MIcon, { name: "difference", size: "sm" }),
                                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435: \u0447\u0442\u043E \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u043E\u0441\u044C \u0432 \u043C\u043E\u0434\u0435\u043B\u0438" })
                                  ]
                                }
                              )
                            ]
                          }
                        )
                      }
                    ),
                    diff && diff.added.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                      Section,
                      {
                        title: "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E",
                        count: diff.added.length,
                        color: "#22c55e",
                        icon: "add_circle",
                        children: diff.added.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Entry, { entry: e, kind: "added" }, e.sourceId))
                      }
                    ),
                    diff && diff.removed.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                      Section,
                      {
                        title: "\u0423\u0434\u0430\u043B\u0435\u043D\u043E",
                        count: diff.removed.length,
                        color: "#ef4444",
                        icon: "remove_circle",
                        children: diff.removed.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Entry, { entry: e, kind: "removed" }, e.sourceId))
                      }
                    ),
                    diff && diff.changed.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                      Section,
                      {
                        title: "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u043E",
                        count: diff.changed.length,
                        color: "#f59e0b",
                        icon: "change_circle",
                        children: diff.changed.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Entry, { entry: e, kind: "changed" }, e.sourceId))
                      }
                    )
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dialog__footer", children: isAcked ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "btn btn--primary", onClick: close, children: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                  "label",
                  {
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      marginRight: "auto",
                      cursor: "pointer",
                      userSelect: "none",
                      fontSize: 13
                    },
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                        "input",
                        {
                          type: "checkbox",
                          checked: ackChecked,
                          onChange: (e) => setAckChecked(e.target.checked)
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u041E\u0437\u043D\u0430\u043A\u043E\u043C\u043B\u0435\u043D(\u0430) \u0441 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F\u043C\u0438" })
                    ]
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "button",
                  {
                    className: "btn btn--primary",
                    onClick: acknowledge,
                    disabled: !ackChecked,
                    style: !ackChecked ? { opacity: 0.5, cursor: "not-allowed" } : void 0,
                    children: "OK"
                  }
                )
              ] }) })
            ]
          }
        )
      }
    ),
    document.body
  );
}
function Section({
  title,
  count,
  color,
  icon,
  children
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginBottom: 18 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 8,
          fontSize: 12,
          fontWeight: 600,
          color,
          textTransform: "uppercase",
          letterSpacing: "0.4px"
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MIcon, { name: icon, size: "sm", style: { color } }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: title }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "span",
            {
              style: {
                padding: "1px 6px",
                borderRadius: 8,
                background: color + "22",
                color,
                fontWeight: 500,
                fontSize: 11
              },
              children: count
            }
          )
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: 4
        },
        children
      }
    )
  ] });
}
function Entry({
  entry,
  kind
}) {
  const name = entry.name || entry.sourceId || "\u2014";
  const version = entry.version ? `v${entry.version}` : null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      style: {
        padding: "6px 10px",
        borderRadius: 4,
        background: "var(--bg-800, #0d1424)",
        border: "1px solid var(--border, #334155)",
        fontSize: 13
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "baseline", gap: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: name }),
          version && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--text-500)", fontSize: 11 }, children: version })
        ] }),
        kind === "changed" && entry.changes && entry.changes.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "div",
          {
            style: {
              marginTop: 4,
              fontSize: 11,
              color: "var(--text-400)",
              fontFamily: "JetBrains Mono, monospace"
            },
            children: entry.changes.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              c.field,
              ":",
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "#ef4444" }, children: String(c.from ?? "\u2205") }),
              " ",
              "\u2192",
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "#22c55e" }, children: String(c.to ?? "\u2205") })
            ] }, i))
          }
        ),
        entry.tags && entry.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "div",
          {
            style: {
              marginTop: 4,
              display: "flex",
              flexWrap: "wrap",
              gap: 4
            },
            children: entry.tags.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "span",
              {
                style: {
                  fontSize: 10,
                  padding: "1px 6px",
                  borderRadius: 8,
                  background: "var(--bg-750, #1e293b)",
                  color: "var(--text-400)"
                },
                children: t
              },
              t
            ))
          }
        )
      ]
    }
  );
}
var import_react20, import_react_dom, import_jsx_runtime, ACK_KEY, MODEL_ACK_KEY;
var init_WhatsNewModal = __esm({
  "src/web/components/modals/WhatsNewModal.tsx"() {
    "use strict";
    import_react20 = __toESM(require_react());
    import_react_dom = __toESM(require_react_dom());
    init_useGraphStore();
    init_useModelDiff();
    init_MIcon();
    init_format();
    import_jsx_runtime = __toESM(require_jsx_runtime());
    ACK_KEY = (server) => `dg-whatsnew-ack:${server || "__local__"}`;
    MODEL_ACK_KEY = (server) => `dg-whatsnew-ack-model:${server || "__local__"}`;
  }
});

// src/web/lib/health.ts
function scoreNode(node, degree, domains, cycleNodes) {
  if (node.data.nodeType === "broken" || node.data.nodeType === "missing") {
    return {
      score: 0,
      breakdown: [{ reason: "\u0423\u0437\u0435\u043B \u0431\u0438\u0442\u044B\u0439 \u0438\u043B\u0438 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442", delta: -100 }]
    };
  }
  const breakdown = [];
  let score = 100;
  if (!degree || degree.in + degree.out === 0) {
    score -= 40;
    breakdown.push({ reason: "\u0414\u043E\u043C\u0435\u043D \u0438\u0437\u043E\u043B\u0438\u0440\u043E\u0432\u0430\u043D (\u043D\u0435\u0442 \u0441\u0432\u044F\u0437\u0435\u0439)", delta: -40 });
  }
  if (cycleNodes && cycleNodes.has(node.id)) {
    score -= 30;
    breakdown.push({ reason: "\u0423\u0447\u0430\u0441\u0442\u0432\u0443\u0435\u0442 \u0432 \u0446\u0438\u043A\u043B\u0435", delta: -30 });
  }
  const refs = node.data.fqidRefs || [];
  let missingRefs = 0;
  for (const r of refs) {
    if (!domains.has((r.targetDomainId || "").toLowerCase()))
      missingRefs++;
  }
  if (missingRefs > 0) {
    const delta = -Math.min(missingRefs * 3, 20);
    score -= Math.abs(delta);
    breakdown.push({ reason: "\u0411\u0438\u0442\u044B\u0445 FQID-\u0441\u0441\u044B\u043B\u043E\u043A: " + missingRefs, delta });
  }
  return { score: Math.max(0, Math.round(score)), breakdown };
}
function computeHealthMap(nodes, edges, cycleNodes) {
  const degree = /* @__PURE__ */ new Map();
  for (const e of edges) {
    let s = degree.get(e.source);
    if (!s) {
      s = { in: 0, out: 0 };
      degree.set(e.source, s);
    }
    s.out++;
    let t = degree.get(e.target);
    if (!t) {
      t = { in: 0, out: 0 };
      degree.set(e.target, t);
    }
    t.in++;
  }
  const domains = /* @__PURE__ */ new Set();
  for (const n of nodes)
    domains.add((n.data.domainId || "").toLowerCase());
  const map = /* @__PURE__ */ new Map();
  for (const n of nodes) {
    map.set(n.id, scoreNode(n, degree.get(n.id), domains, cycleNodes));
  }
  return map;
}
var init_health = __esm({
  "src/web/lib/health.ts"() {
    "use strict";
  }
});

// src/web/components/popovers/FilterMenu.tsx
function FilterMenu({ counts }) {
  const filters = useGraphStore((s) => s.filters);
  const setFilters = useGraphStore((s) => s.setFilters);
  const namespaceFilter = useGraphStore((s) => s.namespaceFilter);
  const setNamespaceFilter = useGraphStore((s) => s.setNamespaceFilter);
  const bookmarksOnly = useGraphStore((s) => s.bookmarksOnly);
  const setBookmarksOnly = useGraphStore((s) => s.setBookmarksOnly);
  const onlyInvalid = useGraphStore((s) => s.onlyInvalid);
  const setOnlyInvalid = useGraphStore((s) => s.setOnlyInvalid);
  const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
  const setIsolatedOnly = useGraphStore((s) => s.setIsolatedOnly);
  const tooltipsEnabled = useGraphStore((s) => s.tooltipsEnabled);
  const setTooltipsEnabled = useGraphStore((s) => s.setTooltipsEnabled);
  const sidePanelEnabled = useGraphStore((s) => s.sidePanelEnabled);
  const setSidePanelEnabled = useGraphStore((s) => s.setSidePanelEnabled);
  const setAll = (val) => setFilters((f) => ({ ...f, domain: val, missing: val, broken: val, linkage: val, fqid: val }));
  const resetAll = () => {
    setAll(true);
    setNamespaceFilter("");
    setBookmarksOnly(false);
    setOnlyInvalid(false);
    setIsolatedOnly(false);
  };
  const nodeRows = [
    { key: "domain", label: "\u0414\u043E\u043C\u0435\u043D", color: "var(--success)" },
    { key: "missing", label: "\u041E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439", color: "var(--warning)" },
    { key: "broken", label: "\u0411\u0438\u0442\u044B\u0439", color: "var(--danger)" }
  ];
  const edgeRows = [
    { key: "linkage", label: "Linkage", color: LINKAGE_COLOR },
    { key: "fqid", label: "FQID", color: FQID_COLOR }
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "menu", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "menu__header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u0424\u0438\u043B\u044C\u0442\u0440\u044B" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { className: "menu__action", onClick: resetAll, children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "menu__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "menu__label", children: "\u0422\u0438\u043F \u0443\u0437\u043B\u043E\u0432" }),
      nodeRows.map((it) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: !!filters[it.key],
            onChange: () => setFilters((f) => ({ ...f, [it.key]: !f[it.key] }))
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__dot", style: { background: it.color } }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__text", children: it.label }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__count", children: counts[it.key] })
      ] }, it.key))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "menu__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "menu__label", children: "\u0422\u0438\u043F \u0441\u0432\u044F\u0437\u0435\u0439" }),
      edgeRows.map((it) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: !!filters[it.key],
            onChange: () => setFilters((f) => ({ ...f, [it.key]: !f[it.key] }))
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__dot", style: { background: it.color } }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__text", children: it.label }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__count", children: counts[it.key] })
      ] }, it.key))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "menu__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "menu__label", children: "Namespace" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "input",
        {
          className: "menu__input",
          type: "text",
          placeholder: "sgrc.risk.*, !test.*",
          value: namespaceFilter,
          onChange: (e) => setNamespaceFilter(e.target.value),
          onKeyDown: (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              document.dispatchEvent(new CustomEvent("close-all-popovers"));
            }
          }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "menu__hint", children: [
        "\u041D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u043C\u0430\u0441\u043E\u043A \u0447\u0435\u0440\u0435\u0437 , ; \u0438\u043B\u0438 \u043F\u0440\u043E\u0431\u0435\u043B. ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { children: "!" }),
        " \u2014 \u0438\u0441\u043A\u043B\u044E\u0447\u0438\u0442\u044C. ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { children: "*" }),
        " \u2014 \u043B\u044E\u0431\u043E\u0439 \u0441\u0438\u043C\u0432\u043E\u043B."
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "menu__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "menu__label", children: "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { type: "checkbox", checked: bookmarksOnly, onChange: () => setBookmarksOnly(!bookmarksOnly) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__text", children: "\u0422\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435 (\u2605)" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { type: "checkbox", checked: onlyInvalid, onChange: () => setOnlyInvalid(!onlyInvalid) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__text", children: "\u0422\u043E\u043B\u044C\u043A\u043E \u043D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0435 (\u274C)" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { type: "checkbox", checked: isolatedOnly, onChange: () => setIsolatedOnly((v) => !v) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__text", children: "\u0422\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u043E\u043B\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 (\u25EF)" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "menu__divider" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: !sidePanelEnabled,
            onChange: () => setSidePanelEnabled((v) => !v)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__text", children: "\u041D\u0435 \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C \u043F\u0440\u0430\u0432\u0443\u044E \u043F\u0430\u043D\u0435\u043B\u044C (D)" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: !tooltipsEnabled,
            onChange: () => setTooltipsEnabled((v) => !v)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "menu__text", children: "\u0421\u043A\u0440\u044B\u0432\u0430\u0442\u044C \u0442\u0443\u043B\u0442\u0438\u043F\u044B" })
      ] })
    ] })
  ] });
}
var import_jsx_runtime2;
var init_FilterMenu = __esm({
  "src/web/components/popovers/FilterMenu.tsx"() {
    "use strict";
    init_useGraphStore();
    init_graph_transforms();
    import_jsx_runtime2 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/popovers/AnalysisMenu.tsx
function AnalysisMenu(props) {
  const viewMode = useGraphStore((s) => s.viewMode);
  const pathMode = useGraphStore((s) => s.pathMode);
  const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
  const nsMode = useGraphStore((s) => s.isolatedOnly);
  const focusDepth = useGraphStore((s) => s.focusDepth);
  const focusNode = useGraphStore((s) => s.focusNode);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "menu", children: [
    viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "button",
      {
        className: "menu__item" + (props.cycleHighlight ? " menu__item--active" : ""),
        onClick: () => {
          props.onFindCycles();
          props.close();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__icon", children: "\u{1F501}" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__text", children: "\u041D\u0430\u0439\u0442\u0438 \u0446\u0438\u043A\u043B\u044B" }),
          props.cycleHighlight && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__count", children: props.cycleHighlight.sccCount })
        ]
      }
    ),
    viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "button",
      {
        className: "menu__item" + (pathMode ? " menu__item--active" : ""),
        onClick: () => {
          props.onStartPathFinder();
          props.close();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(MIcon, { name: "route", size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__text", children: "\u041D\u0430\u0439\u0442\u0438 \u043F\u0443\u0442\u044C \u043C\u0435\u0436\u0434\u0443 \u0443\u0437\u043B\u0430\u043C\u0438" })
        ]
      }
    ),
    viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
        "button",
        {
          className: "menu__item" + (nsMode ? " menu__item--active" : ""),
          onClick: () => {
            useGraphStore.getState().setNsMode((v) => !v);
            props.close();
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__icon", children: "\u{1F5C2}" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__text", children: "\u0421\u0445\u043B\u043E\u043F\u043D\u0443\u0442\u044C \u0432 \u0441\u0435\u043C\u0435\u0439\u0441\u0442\u0432\u0430" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "menu__hint", style: { paddingLeft: 12, paddingRight: 12 }, children: [
        "\u0414\u043E\u043C\u0435\u043D\u044B \u0437\u0430\u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F \u043D\u0430 \u0443\u0437\u043B\u044B-\u0441\u0435\u043C\u0435\u0439\u0441\u0442\u0432\u0430. \u0415\u0441\u043B\u0438 \u043D\u0443\u0436\u043D\u044B",
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { children: "\u0440\u0430\u043C\u043A\u0438 \u0432\u043E\u043A\u0440\u0443\u0433 \u0434\u043E\u043C\u0435\u043D\u043E\u0432" }),
        " \u2014 \u0432\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u044D\u0442\u0443 \u043E\u043F\u0446\u0438\u044E \u0438 \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435",
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { children: "\u0412\u0438\u0434 \u2192 \u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430 \u2192 \u041F\u043E \u0441\u0435\u043C\u0435\u0439\u0441\u0442\u0432\u0430\u043C" }),
        "."
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "menu__divider" }),
    viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "button",
      {
        className: "menu__item" + (props.ruleViolationsCount > 0 ? " menu__item--active" : ""),
        onClick: () => {
          props.onOpenRules();
          props.close();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(MIcon, { name: "block", size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__text", children: "\u041F\u0440\u0430\u0432\u0438\u043B\u0430 \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0435\u0439" }),
          props.ruleViolationsCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__count", children: props.ruleViolationsCount })
        ]
      }
    ),
    viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "menu__divider" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "menu__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { style: { fontSize: 12, color: "var(--text-400)", minWidth: 100 }, children: "\u0413\u043B\u0443\u0431\u0438\u043D\u0430 \u0444\u043E\u043A\u0443\u0441\u0430:" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          "input",
          {
            className: "menu__slider",
            type: "range",
            min: 1,
            max: 4,
            value: focusDepth,
            onChange: (e) => useGraphStore.getState().setFocusDepth(parseInt(e.target.value, 10))
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          "span",
          {
            style: {
              fontSize: 12,
              fontWeight: 700,
              color: "var(--accent-hover)",
              minWidth: 12,
              textAlign: "center"
            },
            children: focusDepth
          }
        )
      ] })
    ] }),
    viewMode === "graph" && focusNode && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "button",
      {
        className: "menu__item menu__item--danger",
        onClick: () => {
          useGraphStore.getState().setFocusNode(null);
          useGraphStore.getState().setSelectedNodeId(null);
          useGraphStore.getState().setSelectedEdgeId(null);
          props.close();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__icon", children: "\u2715" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "menu__text", children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u043E\u043A\u0443\u0441" })
        ]
      }
    )
  ] });
}
var import_jsx_runtime3;
var init_AnalysisMenu = __esm({
  "src/web/components/popovers/AnalysisMenu.tsx"() {
    "use strict";
    init_useGraphStore();
    init_MIcon();
    import_jsx_runtime3 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/popovers/ViewMenu.tsx
function ViewMenu({ close }) {
  const layoutType = useGraphStore((s) => s.layoutType);
  const heatmap = useGraphStore((s) => s.heatmap);
  const compact = useGraphStore((s) => s.compact);
  const showGroups = useGraphStore((s) => s.showGroups);
  const bidirectional = useGraphStore((s) => s.bidirectional);
  const showEdgeLabels = useGraphStore((s) => s.showEdgeLabels);
  const edgeLineMode = useGraphStore((s) => s.edgeLineMode);
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "menu", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "menu__label", children: "\u0420\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0430" }),
    LAYOUTS.map((l) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
      "button",
      {
        className: "menu__item" + (layoutType === l.key ? " menu__item--active" : ""),
        onClick: () => useGraphStore.getState().setLayoutType(l.key),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__icon", children: layoutType === l.key ? "\u25CF" : "\u25CB" }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__text", children: l.label })
        ]
      },
      l.key
    )),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "menu__label", children: "Heatmap" }),
    HEATMAPS2.map((h) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
      "button",
      {
        className: "menu__item" + (heatmap === h.key ? " menu__item--active" : ""),
        onClick: () => {
          useGraphStore.getState().setHeatmap(h.key);
          close();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__icon", children: heatmap === h.key ? "\u25CF" : "\u25CB" }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__text", children: h.label })
        ]
      },
      h.key
    )),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "menu__label", children: "\u041E\u0442\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435" }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "menu__checkbox", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "input",
        {
          type: "checkbox",
          checked: compact,
          onChange: () => useGraphStore.getState().setCompact((v) => !v)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__check" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__text", children: "\u041A\u043E\u043C\u043F\u0430\u043A\u0442\u043D\u044B\u0439 \u0440\u0435\u0436\u0438\u043C" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "menu__checkbox", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "input",
        {
          type: "checkbox",
          checked: showGroups,
          onChange: () => useGraphStore.getState().setShowGroups(!showGroups)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__check" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__text", children: "\u0413\u0440\u0443\u043F\u043F\u0438\u0440\u043E\u0432\u043A\u0430 \u0432 \u0440\u0430\u043C\u043A\u0438" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "menu__checkbox", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "input",
        {
          type: "checkbox",
          checked: bidirectional,
          onChange: () => useGraphStore.getState().setBidirectional(!bidirectional)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__check" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__text", children: "\u041E\u0431\u044A\u0435\u0434\u0438\u043D\u044F\u0442\u044C A\u2194B" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "menu__checkbox", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "input",
        {
          type: "checkbox",
          checked: showEdgeLabels,
          onChange: () => useGraphStore.getState().setShowEdgeLabels(!showEdgeLabels)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__check" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__text", children: "\u041F\u043E\u0434\u043F\u0438\u0441\u0438 \u0441\u0432\u044F\u0437\u0435\u0439" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "menu__label", children: "\u041B\u0438\u043D\u0438\u0438 \u0441\u0432\u044F\u0437\u0435\u0439" }),
    EDGE_LINES.map((m) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
      "button",
      {
        className: "menu__item" + (edgeLineMode === m.key ? " menu__item--active" : ""),
        title: m.hint,
        onClick: () => useGraphStore.getState().setEdgeLineMode(m.key),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__icon", children: edgeLineMode === m.key ? "\u25CF" : "\u25CB" }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "menu__text", children: m.label })
        ]
      },
      m.key
    ))
  ] });
}
var import_jsx_runtime4, LAYOUTS, EDGE_LINES, HEATMAPS2;
var init_ViewMenu = __esm({
  "src/web/components/popovers/ViewMenu.tsx"() {
    "use strict";
    init_useGraphStore();
    import_jsx_runtime4 = __toESM(require_jsx_runtime());
    LAYOUTS = [
      { key: "LR", label: "\u0413\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430\u043B\u044C\u043D\u0430\u044F (LR)" },
      { key: "TB", label: "\u0412\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u044C\u043D\u0430\u044F (TB)" },
      { key: "force", label: "Force-directed" },
      { key: "circular", label: "\u041A\u0440\u0443\u0433\u043E\u0432\u043E\u0439" },
      { key: "cluster", label: "\u041F\u043E \u0441\u0435\u043C\u0435\u0439\u0441\u0442\u0432\u0430\u043C" },
      { key: "folder", label: "\u041F\u043E \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430\u043C" }
    ];
    EDGE_LINES = [
      { key: "smoothstep", label: "\u041B\u043E\u043C\u0430\u043D\u0430\u044F", hint: "\u0441\u0442\u0443\u043F\u0435\u043D\u0447\u0430\u0442\u0430\u044F \u0441 \u0437\u0430\u043A\u0440\u0443\u0433\u043B\u0435\u043D\u0438\u044F\u043C\u0438" },
      { key: "bezier", label: "\u041F\u043B\u0430\u0432\u043D\u0430\u044F", hint: "\u043A\u0440\u0438\u0432\u0430\u044F \u0411\u0435\u0437\u044C\u0435" },
      { key: "straight", label: "\u041F\u0440\u044F\u043C\u0430\u044F", hint: "\u0431\u044B\u0441\u0442\u0440\u0435\u0435 \u0432\u0441\u0435\u0433\u043E \u043D\u0430 1000+ \u0441\u0432\u044F\u0437\u0435\u0439" }
    ];
    HEATMAPS2 = [
      { key: "none", label: "\u0412\u044B\u043A\u043B\u044E\u0447\u0435\u043D" },
      { key: "health", label: "Health score" },
      { key: "degree", label: "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0441\u0432\u044F\u0437\u0435\u0439" },
      { key: "entities", label: "Entities" },
      { key: "fqid", label: "\u0418\u0441\u0445\u043E\u0434\u044F\u0449\u0438\u0435 FQID" }
    ];
  }
});

// src/web/components/popovers/diff-colors.ts
var DIFF_ADDED2, DIFF_REMOVED2;
var init_diff_colors = __esm({
  "src/web/components/popovers/diff-colors.ts"() {
    "use strict";
    DIFF_ADDED2 = "#22c55e";
    DIFF_REMOVED2 = "#ef4444";
  }
});

// src/web/components/popovers/DataMenu.tsx
function DataMenu(props) {
  const viewMode = useGraphStore((s) => s.viewMode);
  const diffMode = useGraphStore((s) => s.diffMode);
  const fileInputRef = (0, import_react21.useRef)(null);
  const snapshotA = useGraphStore((s) => s.snapshotA);
  const snapshotB = useGraphStore((s) => s.snapshotB);
  const validationAvailable = useGraphStore((s) => s.validationAvailable);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "menu", children: [
    viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "menu__label", style: { paddingLeft: 12, paddingTop: 6 }, children: "\u042D\u043A\u0441\u043F\u043E\u0440\u0442" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          className: "menu__item",
          onClick: () => {
            props.onExportJSON();
            props.close();
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__icon", children: "\u{1F4BE}" }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__text", children: "\u0413\u0440\u0430\u0444 \u0432 JSON" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          className: "menu__item",
          onClick: () => {
            props.onExportMarkdown();
            props.close();
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__icon", children: "\u{1F4DD}" }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__text", children: "\u041E\u0442\u0447\u0451\u0442 \u0432 Markdown" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          className: "menu__item",
          onClick: () => {
            props.onExportPNG();
            props.close();
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__icon", children: "\u{1F5BC}\uFE0F" }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__text", children: "\u0413\u0440\u0430\u0444 \u0432 PNG" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          className: "menu__item",
          onClick: () => {
            props.onExportMermaid();
            props.close();
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "schema", size: "sm" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__text", children: "\u0414\u0438\u0430\u0433\u0440\u0430\u043C\u043C\u0430 Mermaid" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "menu__divider" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "menu__label", style: { paddingLeft: 12, paddingTop: 6 }, children: "\u041C\u043E\u0434\u0435\u043B\u044C" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
      "button",
      {
        className: "menu__item",
        onClick: () => {
          useGraphStore.getState().setModelDiffOpen(true);
          props.close();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "history", size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__text", children: "\u0427\u0442\u043E \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u043E\u0441\u044C \u0432 \u043C\u043E\u0434\u0435\u043B\u0438" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "menu__label", style: { paddingLeft: 12, paddingTop: 6 }, children: "\u0421\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
      "button",
      {
        className: "menu__item",
        onClick: () => fileInputRef.current?.click(),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__icon", children: "\u21C4" }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "menu__text", children: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u043D\u0438\u043C\u043E\u043A" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "input",
      {
        ref: fileInputRef,
        type: "file",
        accept: "application/json",
        style: { display: "none" },
        onChange: (e) => {
          props.onSnapshotUpload(e);
          props.close();
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "menu__label", style: { paddingLeft: 12, paddingTop: 6 }, children: "\u0421\u043D\u0438\u043C\u043A\u0438 (\u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E)" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__info", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "snap-slot__badge snap-slot__badge--a", children: "A" }),
        snapshotA ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "snap-slot__time", children: formatSavedAt(snapshotA.savedAt) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__stats", children: [
            snapshotA.stats.nodes,
            " \u0443\u0437\u043B\u043E\u0432 \xB7 ",
            snapshotA.stats.edges,
            " \u0441\u0432\u044F\u0437\u0435\u0439"
          ] })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "snap-slot__empty", children: "\u043F\u0443\u0441\u0442\u043E" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "snap-btn",
            onClick: () => props.onSaveSnapshot("A"),
            title: "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0442\u0435\u043A\u0443\u0449\u0435\u0435 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u0432 A",
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "save", size: "sm" })
          }
        ),
        snapshotA && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "snap-btn snap-btn--primary",
            onClick: () => {
              props.onLoadSnapshot("A");
              props.close();
            },
            title: "\u0421\u0440\u0430\u0432\u043D\u0438\u0442\u044C \u0442\u0435\u043A\u0443\u0449\u0435\u0435 \u0441 A",
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "compare_arrows", size: "sm" })
          }
        ),
        snapshotA && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "snap-btn snap-btn--danger",
            onClick: () => props.onClearSnapshot("A"),
            title: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u043D\u0438\u043C\u043E\u043A A",
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "close", size: "sm" })
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__info", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "snap-slot__badge snap-slot__badge--b", children: "B" }),
        snapshotB ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "snap-slot__time", children: formatSavedAt(snapshotB.savedAt) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__stats", children: [
            snapshotB.stats.nodes,
            " \u0443\u0437\u043B\u043E\u0432 \xB7 ",
            snapshotB.stats.edges,
            " \u0441\u0432\u044F\u0437\u0435\u0439"
          ] })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "snap-slot__empty", children: "\u043F\u0443\u0441\u0442\u043E" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "snap-slot__actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "snap-btn",
            onClick: () => props.onSaveSnapshot("B"),
            title: "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0442\u0435\u043A\u0443\u0449\u0435\u0435 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u0432 B",
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "save", size: "sm" })
          }
        ),
        snapshotB && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "snap-btn snap-btn--primary",
            onClick: () => {
              props.onLoadSnapshot("B");
              props.close();
            },
            title: "\u0421\u0440\u0430\u0432\u043D\u0438\u0442\u044C \u0442\u0435\u043A\u0443\u0449\u0435\u0435 \u0441 B",
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "compare_arrows", size: "sm" })
          }
        ),
        snapshotB && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "snap-btn snap-btn--danger",
            onClick: () => props.onClearSnapshot("B"),
            title: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u043D\u0438\u043C\u043E\u043A B",
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "close", size: "sm" })
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "menu__hint", style: { paddingLeft: 12, paddingRight: 12 }, children: [
      "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0435 \xAB\u0434\u043E\xBB, \u0441\u0434\u0435\u043B\u0430\u0439\u0442\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F, \u043D\u0430\u0436\u043C\u0438\u0442\u0435 ",
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "compare_arrows", size: "sm" }),
      " \u2014 \u0443\u0432\u0438\u0434\u0438\u0442\u0435 \u0440\u0430\u0437\u043D\u0438\u0446\u0443 \u043D\u0430 \u0433\u0440\u0430\u0444\u0435."
    ] }),
    diffMode && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "diff-legend", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "diff-legend__item", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "diff-legend__dot", style: { background: DIFF_ADDED2 } }),
        "+",
        diffMode.addedNodes.size,
        "n / +",
        diffMode.addedEdges.size,
        "e"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "diff-legend__item", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "diff-legend__dot", style: { background: DIFF_REMOVED2 } }),
        "\u2212",
        diffMode.removedNodes.size,
        "n / \u2212",
        diffMode.removedEdges.size,
        "e"
      ] }),
      diffMode.snapshot && diffMode.snapshot.savedAt && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "diff-legend__scope", title: "\u0421 \u0447\u0435\u043C \u0441\u0440\u0430\u0432\u043D\u0438\u0432\u0430\u0435\u043C", children: [
        "vs",
        " ",
        new Date(diffMode.snapshot.savedAt).toLocaleString("ru-RU", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit"
        })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "button",
        {
          className: "diff-legend__close",
          onClick: () => useGraphStore.getState().setDiffMode(null),
          title: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C diff",
          children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(MIcon, { name: "close", size: "sm" })
        }
      )
    ] })
  ] });
}
var import_react21, import_jsx_runtime5;
var init_DataMenu = __esm({
  "src/web/components/popovers/DataMenu.tsx"() {
    "use strict";
    import_react21 = __toESM(require_react());
    init_useGraphStore();
    init_MIcon();
    init_format();
    init_diff_colors();
    import_jsx_runtime5 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/popovers/ModelMenu.tsx
function ModelMenu({ close }) {
  const setEntityCatalogOpen = useGraphStore((s) => s.setEntityCatalogOpen);
  const setAttributeFinderOpen = useGraphStore((s) => s.setAttributeFinderOpen);
  const setEntityMatrixOpen = useGraphStore((s) => s.setEntityMatrixOpen);
  const validationAvailable = useGraphStore((s) => s.validationAvailable);
  const run = (fn) => () => {
    fn();
    close();
  };
  const column1 = [
    {
      id: "catalogs",
      label: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433\u0438",
      items: [
        {
          icon: "menu_book",
          label: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439",
          hotkey: "\u21E7\u2318E",
          onClick: run(() => {
            useGraphStore.getState().setEntityCatalogInitialFqid(null);
            setEntityCatalogOpen(true);
          })
        },
        {
          icon: "data_object",
          label: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u0442\u0438\u043F\u043E\u0432 \u0434\u0430\u043D\u043D\u044B\u0445",
          onClick: run(
            () => useGraphStore.getState().setDataTypeCatalogOpen(true)
          )
        },
        {
          icon: "bolt",
          label: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439",
          onClick: run(
            () => useGraphStore.getState().setActionCatalogOpen(true)
          )
        },
        {
          icon: "play_circle",
          label: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u0441\u0446\u0435\u043D\u0430\u0440\u0438\u0435\u0432",
          onClick: run(
            () => useGraphStore.getState().setScenarioCatalogOpen(true)
          )
        },
        {
          icon: "search",
          label: "\u041F\u043E\u0438\u0441\u043A \u0430\u0442\u0440\u0438\u0431\u0443\u0442\u043E\u0432",
          hotkey: "\u21E7\u2318A",
          onClick: run(() => setAttributeFinderOpen(true))
        },
        {
          icon: "hub",
          label: "\u041F\u043E\u0438\u0441\u043A \u0441\u0432\u044F\u0437\u0435\u0439",
          hotkey: "\u21E7\u2318J",
          onClick: run(
            () => useGraphStore.getState().setLinkageFinderOpen(true)
          )
        }
      ]
    },
    {
      id: "matrices",
      label: "\u041C\u0430\u0442\u0440\u0438\u0446\u044B",
      items: [
        {
          icon: "grid_on",
          label: "\u041C\u0430\u0442\u0440\u0438\u0446\u0430 \u0441\u0432\u044F\u0437\u0435\u0439",
          hotkey: "\u21E7\u2318M",
          onClick: run(() => setEntityMatrixOpen(true))
        },
        {
          icon: "grid_view",
          label: "\u041C\u0430\u0442\u0440\u0438\u0446\u0430 \u0430\u0442\u0440\u0438\u0431\u0443\u0442\u043E\u0432",
          hotkey: "\u21E7\u2318B",
          onClick: run(
            () => useGraphStore.getState().setAttributeMatrixOpen(true)
          )
        },
        {
          icon: "grid_on",
          label: "\u041C\u0430\u0442\u0440\u0438\u0446\u0430 \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0435\u0439 \u0434\u043E\u043C\u0435\u043D\u043E\u0432",
          onClick: run(
            () => useGraphStore.getState().setDomainMatrixOpen(true)
          )
        }
      ]
    }
  ];
  const column2 = [
    {
      id: "graphs",
      label: "\u0413\u0440\u0430\u0444\u044B \u0438 \u0438\u0435\u0440\u0430\u0440\u0445\u0438\u044F",
      items: [
        {
          icon: "account_tree",
          label: "\u0413\u0440\u0430\u0444 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439",
          hotkey: "\u21E7\u2318K",
          onClick: run(
            () => useGraphStore.getState().setEntityGraphOpen(true)
          )
        },
        {
          icon: "schema",
          label: "\u0413\u0440\u0430\u0444 \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0435\u0439 views",
          hotkey: "\u21E7\u2318R",
          onClick: run(
            () => useGraphStore.getState().setViewGraphOpen(true)
          )
        },
        {
          icon: "account_tree",
          label: "\u0418\u0435\u0440\u0430\u0440\u0445\u0438\u044F \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439",
          onClick: run(() => {
            const st = useGraphStore.getState();
            st.setEntityHierarchyInitialKey(null);
            st.setEntityHierarchyOpen(true);
          })
        },
        {
          icon: "extension",
          label: "\u041A\u0430\u0440\u0442\u0430 \u043F\u0440\u0438\u043C\u0435\u0441\u0435\u0439",
          onClick: run(
            () => useGraphStore.getState().setMixinMapOpen(true)
          )
        },
        {
          icon: "account_tree",
          label: "\u0410\u043D\u0430\u043B\u0438\u0437\u0430\u0442\u043E\u0440 \u0438\u0435\u0440\u0430\u0440\u0445\u0438\u0439",
          onClick: run(
            () => useGraphStore.getState().setHierarchyAnalyzerOpen(true)
          )
        }
      ]
    },
    {
      id: "rules",
      label: "\u0410\u043D\u0430\u043B\u0438\u0437 \u043F\u0440\u0430\u0432\u0438\u043B",
      items: [
        {
          icon: "rule",
          label: "\u041A\u0430\u0440\u0442\u0430 \u043F\u0440\u0430\u0432\u0438\u043B \u0434\u0430\u043D\u043D\u044B\u0445",
          onClick: run(
            () => useGraphStore.getState().setDataRulesMapOpen(true)
          )
        },
        {
          icon: "tune",
          label: "\u0410\u043D\u0430\u043B\u0438\u0437\u0430\u0442\u043E\u0440 UI-\u043F\u0440\u0430\u0432\u0438\u043B",
          onClick: run(
            () => useGraphStore.getState().setUiRulesAnalyzerOpen(true)
          )
        },
        {
          icon: "code",
          label: "\u041A\u0430\u0440\u0442\u0430 RQL",
          onClick: run(
            () => useGraphStore.getState().setRqlMapOpen(true)
          )
        },
        {
          icon: "functions",
          label: "RQL-\u043F\u0435\u0441\u043E\u0447\u043D\u0438\u0446\u0430",
          hotkey: "\u21E7\u2318Q",
          onClick: run(
            () => useGraphStore.getState().setRqlSandboxOpen(true)
          )
        },
        {
          icon: "inventory_2",
          label: "\u041F\u043E\u0440\u044F\u0434\u043E\u043A \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438",
          onClick: run(
            () => useGraphStore.getState().setTopoOpen(true)
          )
        }
      ]
    },
    {
      id: "reference",
      label: "\u0421\u043F\u0440\u0430\u0432\u043A\u0430",
      items: [
        {
          icon: "menu_book",
          label: "\u041F\u0443\u0442\u044C \u0438\u0437\u0443\u0447\u0435\u043D\u0438\u044F",
          onClick: run(
            () => useGraphStore.getState().setLearningPathOpen(true)
          )
        },
        {
          icon: "menu_book",
          label: "\u0428\u043F\u0430\u0440\u0433\u0430\u043B\u043A\u0430 \u043F\u043E \u0441\u0445\u0435\u043C\u0435",
          onClick: run(
            () => useGraphStore.getState().setCheatsheetOpen(true)
          )
        },
        {
          icon: "menu_book",
          label: "\u0413\u043B\u043E\u0441\u0441\u0430\u0440\u0438\u0439",
          hotkey: "\u21E7\u2318G",
          onClick: run(
            () => useGraphStore.getState().setGlossaryOpen(true)
          )
        }
      ]
    }
  ];
  const column3 = [
    {
      id: "quality",
      label: "\u041A\u0430\u0447\u0435\u0441\u0442\u0432\u043E \u0438 \u043C\u0435\u0442\u0440\u0438\u043A\u0438",
      items: [
        {
          icon: "dashboard",
          label: "Health Dashboard",
          hotkey: "\u21E7\u2318H",
          onClick: run(
            () => useGraphStore.getState().setHealthDashboardOpen(true)
          )
        },
        {
          icon: "rule",
          label: "\u041B\u0438\u043D\u0442\u0435\u0440 \u0441\u0445\u0435\u043C",
          hotkey: "\u21E7\u2318L",
          onClick: run(
            () => useGraphStore.getState().setLintOpen(true)
          )
        },
        {
          icon: "verified",
          label: "\u0412\u0430\u043B\u0438\u0434\u0430\u0446\u0438\u044F \u043C\u043E\u0434\u0435\u043B\u0438",
          hotkey: "\u21E7\u2318V",
          onClick: run(
            () => useGraphStore.getState().setModelValidationOpen(true)
          )
        },
        ...validationAvailable ? [
          {
            icon: "cloud_upload",
            label: "\u041C\u0430\u0441\u0441\u043E\u0432\u0430\u044F \u0432\u0430\u043B\u0438\u0434\u0430\u0446\u0438\u044F",
            onClick: run(
              () => useGraphStore.getState().setValidationOpen(true)
            )
          }
        ] : [],
        {
          icon: "scatter_plot",
          label: "\u0410\u0440\u0445\u0438\u0442\u0435\u043A\u0442\u0443\u0440\u043D\u044B\u0435 \u043C\u0435\u0442\u0440\u0438\u043A\u0438",
          hotkey: "\u21E7\u2318Y",
          onClick: run(
            () => useGraphStore.getState().setMartinOpen(true)
          )
        },
        {
          icon: "shield_lock",
          label: "PII-\u0430\u0442\u0440\u0438\u0431\u0443\u0442\u044B",
          hotkey: "\u21E7\u2318P",
          onClick: run(
            () => useGraphStore.getState().setPiiOpen(true)
          )
        },
        {
          icon: "security",
          label: "Security-audit: PII \xD7 \u0434\u043E\u0441\u0442\u0443\u043F",
          onClick: run(
            () => useGraphStore.getState().setSecurityAuditOpen(true)
          )
        },
        {
          icon: "cleaning_services",
          label: "\u0427\u0438\u0441\u0442\u043A\u0430 \u043C\u043E\u0434\u0435\u043B\u0438",
          onClick: run(
            () => useGraphStore.getState().setModelCleanupOpen(true)
          )
        }
      ]
    },
    {
      id: "search-history",
      label: "\u041F\u043E\u0438\u0441\u043A \u0438 \u0438\u0441\u0442\u043E\u0440\u0438\u044F",
      items: [
        {
          icon: "search",
          label: "\u041F\u043E\u043B\u043D\u043E\u0442\u0435\u043A\u0441\u0442\u043E\u0432\u044B\u0439 \u043F\u043E\u0438\u0441\u043A",
          hotkey: "\u21E7\u2318U",
          onClick: run(
            () => useGraphStore.getState().setYamlFulltextSearchOpen(true)
          )
        },
        {
          icon: "history_edu",
          label: "CHANGELOG \u0438 \u0432\u0435\u0440\u0441\u0438\u0438",
          hotkey: "\u21E7\u2318O",
          onClick: run(
            () => useGraphStore.getState().setChangelogOpen(true)
          )
        },
        {
          icon: "compare_arrows",
          label: "\u0421\u0440\u0430\u0432\u043D\u0438\u0442\u044C \u0434\u043E\u043C\u0435\u043D\u044B",
          onClick: run(
            () => useGraphStore.getState().setDomainCompareOpen(true)
          )
        }
      ]
    }
  ];
  const renderColumn = (sections) => sections.map((section) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "menu__section", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "menu__label", children: section.label }),
    section.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "button",
      {
        className: "menu__item",
        onClick: item.onClick,
        title: item.label,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(MIcon, { name: item.icon, size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "menu__text", children: item.label }),
          item.hotkey && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("kbd", { className: "menu__hotkey", children: item.hotkey })
        ]
      },
      item.label
    ))
  ] }, section.id));
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "menu menu--three-col", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "menu__col", children: renderColumn(column1) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "menu__col", children: renderColumn(column2) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "menu__col", children: renderColumn(column3) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "menu__hint menu__hint--footer", children: "\u0412\u0441\u0435 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0438, \u0430\u0442\u0440\u0438\u0431\u0443\u0442\u044B \u0438 \u0441\u0432\u044F\u0437\u0438 \u0432\u0441\u0435\u0445 \u0434\u043E\u043C\u0435\u043D\u043E\u0432 \u2014 \u043A\u0430\u043A \u0435\u0434\u0438\u043D\u0430\u044F \u043C\u043E\u0434\u0435\u043B\u044C \u0434\u0430\u043D\u043D\u044B\u0445." })
  ] });
}
var import_jsx_runtime6;
var init_ModelMenu = __esm({
  "src/web/components/popovers/ModelMenu.tsx"() {
    "use strict";
    init_useGraphStore();
    init_MIcon();
    import_jsx_runtime6 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/popovers/CacheMenu.tsx
function CacheMenu({ remoteInfo, close }) {
  const [refreshing, setRefreshing] = (0, import_react22.useState)(false);
  const [error, setError] = (0, import_react22.useState)(null);
  const [success, setSuccess] = (0, import_react22.useState)(null);
  const isRemote = remoteInfo?.mode !== "hybrid" && !!remoteInfo?.server;
  const onRefresh = async () => {
    setRefreshing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/refresh-cache", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error || data.ok === false) {
        setError(data.error || `HTTP ${res.status}`);
        setRefreshing(false);
        return;
      }
      setSuccess(
        `\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E: ${data.domainCount} \u0434\u043E\u043C\u0435\u043D\u043E\u0432, ${data.entityCount} \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439. \u041F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430...`
      );
      setTimeout(() => {
        const url = new URL(window.location.href);
        window.location.replace(url.toString());
      }, 900);
    } catch (err) {
      setError(err.message || "\u0421\u0435\u0442\u0435\u0432\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430");
      setRefreshing(false);
    }
  };
  const fetchedAt = remoteInfo?.fetchedAt;
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "menu", style: { padding: 12 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(MIcon, { name: "database", size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: "\u041A\u0435\u0448 \u0434\u043E\u043C\u0435\u043D\u043E\u0432" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__rows", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "cache-menu__label", children: "\u0420\u0435\u0436\u0438\u043C" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "cache-menu__value", children: remoteInfo?.mode === "hybrid" ? "hybrid" : "remote" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "cache-menu__label", children: "\u0421\u0435\u0440\u0432\u0435\u0440" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("code", { className: "cache-menu__value", title: remoteInfo?.server, children: remoteInfo?.server || "\u2014" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "cache-menu__label", children: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("code", { className: "cache-menu__value", title: remoteInfo?.cacheDir, children: remoteInfo?.cacheDir || "\u2014" })
      ] }),
      fetchedAt && /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "cache-menu__label", children: "\u041E\u0431\u043D\u043E\u0432\u043B\u0451\u043D" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "cache-menu__value", children: new Date(fetchedAt).toLocaleString("ru-RU") })
      ] })
    ] }),
    error && /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__error", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(MIcon, { name: "error", size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: error })
    ] }),
    success && /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__success", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(MIcon, { name: "check_circle", size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: success })
    ] }),
    isRemote && /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
      "button",
      {
        className: "btn btn--primary cache-menu__refresh",
        onClick: onRefresh,
        disabled: refreshing,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            MIcon,
            {
              name: refreshing ? "hourglass_top" : "refresh",
              size: "sm"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { children: refreshing ? "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435..." : "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u043A\u0435\u0448" })
        ]
      }
    ),
    !isRemote && /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "cache-menu__hint", children: [
      "\u0413\u0438\u0431\u0440\u0438\u0434\u043D\u044B\u0439 \u0440\u0435\u0436\u0438\u043C: \u0444\u0430\u0439\u043B\u044B \u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F \u0438\u0437 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E\u0433\u043E \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430, \u043A\u0435\u0448 \u043D\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u2014 \u043F\u0435\u0440\u0435\u0437\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C CLI \u0441",
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("code", { children: "--refresh" }),
      "."
    ] })
  ] });
}
var import_react22, import_jsx_runtime7;
var init_CacheMenu = __esm({
  "src/web/components/popovers/CacheMenu.tsx"() {
    "use strict";
    import_react22 = __toESM(require_react());
    init_MIcon();
    import_jsx_runtime7 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/popovers/index.ts
var init_popovers = __esm({
  "src/web/components/popovers/index.ts"() {
    "use strict";
    init_FilterMenu();
    init_AnalysisMenu();
    init_ViewMenu();
    init_DataMenu();
    init_diff_colors();
    init_ModelMenu();
    init_CacheMenu();
  }
});

// src/web/lib/types.ts
var init_types2 = __esm({
  "src/web/lib/types.ts"() {
    "use strict";
  }
});

// src/web/lib/index.ts
var init_lib = __esm({
  "src/web/lib/index.ts"() {
    "use strict";
    init_types2();
    init_format();
    init_namespace_filter();
    init_health();
    init_heatmap();
    init_rules();
    init_markdown();
    init_layout();
    init_graph_transforms();
    init_cycles();
    init_path();
    init_reachable();
    init_topological();
    init_learning_path();
    init_entities();
    init_tree();
  }
});

// src/web/components/layout/ActiveModesBar.tsx
function ActiveModesBar({ ruleViolationsCount }) {
  const nodes = useGraphStore((s) => s.nodes);
  const cycleHighlight = useGraphStore((s) => s.cycleHighlight);
  const focusNode = useGraphStore((s) => s.focusNode);
  const focusDepth = useGraphStore((s) => s.focusDepth);
  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const pathResult = useGraphStore((s) => s.pathResult);
  const pathSel = useGraphStore((s) => s.pathSel);
  const pathMode = useGraphStore((s) => s.pathMode);
  const hiddenNodeIds = useGraphStore((s) => s.hiddenNodeIds);
  const onlyInvalid = useGraphStore((s) => s.onlyInvalid);
  const bookmarksOnly = useGraphStore((s) => s.bookmarksOnly);
  const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
  const nsMode = useGraphStore((s) => s.nsMode);
  const diffMode = useGraphStore((s) => s.diffMode);
  const rulesHighlighted = useGraphStore((s) => s.rulesHighlighted);
  const tooltipsEnabled = useGraphStore((s) => s.tooltipsEnabled);
  const sidePanelEnabled = useGraphStore((s) => s.sidePanelEnabled);
  const namespaceFilter = useGraphStore((s) => s.namespaceFilter);
  const filters = useGraphStore((s) => s.filters);
  const topoLevelMap = useGraphStore((s) => s.topoLevelMap);
  const tagFilters = useGraphStore((s) => s.tagFilters);
  const modes = (0, import_react23.useMemo)(() => {
    const result = [];
    if (cycleHighlight) {
      const total = cycleHighlight.cycles.length;
      const idx = cycleHighlight.activeIndex;
      const active = cycleHighlight.cycles[idx];
      const size = active?.nodeIds.size ?? 0;
      const preview = active ? nodes.filter((n) => active.nodeIds.has(n.id)).slice(0, 5).map((n) => n.data.domainId).join(" \u2192 ") + (active.nodeIds.size > 5 ? ` \u2192 \u2026 (+${active.nodeIds.size - 5})` : "") : "";
      result.push({
        iconName: "cycle",
        label: total === 1 ? `\u0426\u0438\u043A\u043B (${size} ${pluralFew(size, "\u0443\u0437\u0435\u043B", "\u0443\u0437\u043B\u0430", "\u0443\u0437\u043B\u043E\u0432")})` : `\u0426\u0438\u043A\u043B ${idx + 1} / ${total} (${size} \u0443\u0437\u043B.)`,
        color: "orange",
        title: preview || void 0,
        nav: total > 1 ? {
          onPrev: () => useGraphStore.getState().setActiveCycleIndex(idx - 1),
          onNext: () => useGraphStore.getState().setActiveCycleIndex(idx + 1),
          hotkeyHint: "[ / ]"
        } : void 0,
        onClear: () => {
          const st = useGraphStore.getState();
          st.setCycleHighlight(null);
          st.setSelectedNodeId(null);
          st.setSelectedEdgeId(null);
        }
      });
    }
    if (focusNode) {
      const fn = nodes.find((n) => n.id === focusNode);
      result.push({
        iconName: "my_location",
        label: "\u0424\u043E\u043A\u0443\u0441 N=" + focusDepth + (fn ? ": " + fn.data.domainId : ""),
        color: "cyan",
        onClear: () => {
          const st = useGraphStore.getState();
          st.setFocusNode(null);
          st.setSelectedNodeId(null);
          st.setSelectedEdgeId(null);
        }
      });
    } else if (selectedNodeId) {
      const sn = nodes.find((n) => n.id === selectedNodeId);
      result.push({
        iconName: "visibility",
        label: sn ? sn.data.domainId : "\u0443\u0437\u0435\u043B",
        color: "accent",
        onClear: () => {
          const st = useGraphStore.getState();
          st.setSelectedNodeId(null);
          st.setSelectedEdgeId(null);
        }
      });
    }
    if (pathResult || pathSel.length > 0) {
      result.push({
        iconName: "route",
        label: pathResult ? "\u041F\u0443\u0442\u044C \u043D\u0430\u0439\u0434\u0435\u043D" : "\u0412\u044B\u0431\u043E\u0440 \u043F\u0443\u0442\u0438 (" + pathSel.length + "/2)",
        color: "yellow",
        onClear: () => {
          const st = useGraphStore.getState();
          st.setPathResult(null);
          st.setPathSel([]);
          st.setPathMode(null);
          st.setSelectedNodeId(null);
          st.setSelectedEdgeId(null);
        }
      });
    }
    if (hiddenNodeIds.size > 0) {
      result.push({
        iconName: "visibility_off",
        label: "\u0421\u043A\u0440\u044B\u0442\u043E: " + hiddenNodeIds.size,
        color: "gray",
        onClear: () => useGraphStore.getState().resetHiddenNodes()
      });
    }
    if (onlyInvalid) {
      result.push({
        iconName: "cancel",
        label: "\u0422\u043E\u043B\u044C\u043A\u043E \u043D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0435",
        color: "red",
        onClear: () => useGraphStore.getState().setOnlyInvalid(false)
      });
    }
    if (bookmarksOnly) {
      result.push({
        iconName: "star",
        label: "\u0422\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435",
        color: "yellow",
        onClear: () => useGraphStore.getState().setBookmarksOnly(false)
      });
    }
    if (nsMode) {
      result.push({
        iconName: "category",
        label: "\u0421\u0445\u043B\u043E\u043F\u043D\u0443\u0442\u044C \u0432 \u0441\u0435\u043C\u0435\u0439\u0441\u0442\u0432\u0430",
        color: "purple",
        onClear: () => useGraphStore.getState().setNsMode(false)
      });
    }
    if (diffMode) {
      const added = diffMode.addedEdges.size + diffMode.addedNodes.size;
      const removed = diffMode.removedEdges.size + diffMode.removedNodes.size;
      result.push({
        iconName: "swap_horiz",
        label: "Diff +" + added + "/\u2212" + removed,
        color: "blue",
        onClear: () => useGraphStore.getState().setDiffMode(null)
      });
    }
    if (ruleViolationsCount > 0 && rulesHighlighted) {
      result.push({
        iconName: "block",
        label: "\u041D\u0430\u0440\u0443\u0448\u0435\u043D\u0438\u044F: " + ruleViolationsCount,
        color: "red",
        onClear: () => useGraphStore.getState().setRulesHighlighted(false)
      });
    }
    if (!tooltipsEnabled) {
      result.push({
        iconName: "block",
        label: "\u0422\u0443\u043B\u0442\u0438\u043F\u044B \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u044B",
        color: "gray",
        onClear: () => useGraphStore.getState().setTooltipsEnabled(true)
      });
    }
    if (topoLevelMap) {
      result.push({
        iconName: "inventory_2",
        label: "\u0423\u0440\u043E\u0432\u043D\u0438 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438",
        color: "green",
        onClear: () => useGraphStore.getState().setTopoLevelMap(null)
      });
    }
    if (!sidePanelEnabled) {
      result.push({
        iconName: "block",
        label: "\u041F\u0430\u043D\u0435\u043B\u044C \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u0430",
        color: "gray",
        onClear: () => useGraphStore.getState().setSidePanelEnabled(true)
      });
    }
    if (!filters.linkage && !filters.fqid) {
      result.push({
        iconName: "power_off",
        label: "\u0421\u0432\u044F\u0437\u0438 \u0441\u043A\u0440\u044B\u0442\u044B",
        color: "gray",
        onClear: () => useGraphStore.getState().setFilters((f) => ({ ...f, linkage: true, fqid: true }))
      });
    }
    if (namespaceFilter && namespaceFilter.trim()) {
      result.push({
        iconName: "filter_alt",
        label: "\u0424\u0438\u043B\u044C\u0442\u0440: " + (namespaceFilter.length > 30 ? namespaceFilter.slice(0, 30) + "\u2026" : namespaceFilter),
        color: "cyan",
        onClear: () => useGraphStore.getState().setNamespaceFilter("")
      });
    }
    if (isolatedOnly) {
      result.push({
        iconName: "radio_button_unchecked",
        label: "\u0422\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u043E\u043B\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435",
        color: "orange",
        onClear: () => useGraphStore.getState().setIsolatedOnly(false)
      });
    }
    if (pathMode) {
      result.push({
        iconName: "route",
        label: pathMode.anchorId ? "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0432\u0442\u043E\u0440\u043E\u0439 \u0443\u0437\u0435\u043B" : "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0435\u0440\u0432\u044B\u0439 \u0443\u0437\u0435\u043B",
        color: "yellow",
        onClear: () => {
          const st = useGraphStore.getState();
          st.setPathMode(null);
          st.setPathSel([]);
        }
      });
    }
    if (tagFilters.size > 0) {
      result.push({
        iconName: "label",
        label: "\u0422\u0435\u0433\u0438: " + Array.from(tagFilters).join(", "),
        color: "purple",
        onClear: () => useGraphStore.getState().setTagFilters(/* @__PURE__ */ new Set())
      });
    }
    return result;
  }, [
    cycleHighlight,
    focusNode,
    focusDepth,
    selectedNodeId,
    pathResult,
    pathSel,
    pathMode,
    hiddenNodeIds,
    onlyInvalid,
    bookmarksOnly,
    isolatedOnly,
    nsMode,
    diffMode,
    rulesHighlighted,
    tooltipsEnabled,
    sidePanelEnabled,
    namespaceFilter,
    filters.linkage,
    filters.fqid,
    topoLevelMap,
    tagFilters,
    ruleViolationsCount,
    nodes
  ]);
  if (modes.length === 0)
    return null;
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "active-modes", children: modes.map((m, i) => /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "active-mode active-mode--" + (m.color || "accent"), title: m.title, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "active-mode__icon", children: m.iconName ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(MIcon, { name: m.iconName, size: "sm" }) : m.icon }),
    m.nav && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
      "button",
      {
        className: "active-mode__nav",
        onClick: m.nav.onPrev,
        title: `\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u0439 \u0446\u0438\u043A\u043B (${m.nav.hotkeyHint})`,
        children: "\u25C0"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "active-mode__label", children: m.label }),
    m.nav && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
      "button",
      {
        className: "active-mode__nav",
        onClick: m.nav.onNext,
        title: `\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0446\u0438\u043A\u043B (${m.nav.hotkeyHint})`,
        children: "\u25B6"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { className: "active-mode__close", onClick: m.onClear, title: "\u041E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u044C", children: "\u2715" })
  ] }, i)) });
}
var import_react23, import_jsx_runtime8;
var init_ActiveModesBar = __esm({
  "src/web/components/layout/ActiveModesBar.tsx"() {
    "use strict";
    import_react23 = __toESM(require_react());
    init_useGraphStore();
    init_MIcon();
    init_lib();
    import_jsx_runtime8 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/Toolbar.tsx
function Toolbar(props) {
  const { back, forward, navStack } = useNavigation();
  const viewMode = useGraphStore((s) => s.viewMode);
  const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
  const nsMode = useGraphStore((s) => s.nsMode);
  const focusNode = useGraphStore((s) => s.focusNode);
  const diffMode = useGraphStore((s) => s.diffMode);
  const rfInstance = useGraphStore((s) => s.rfInstance);
  const theme = useGraphStore((s) => s.theme);
  const setViewMode = useGraphStore((s) => s.setViewMode);
  const { cacheDiff } = props;
  const cycleActive = !!props.cycleHighlight;
  const analysisActive = cycleActive || isolatedOnly || nsMode || !!focusNode;
  const dataActive = !!diffMode;
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "toolbar", children: [
      viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "toolbar__group", children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: "btn btn--icon", onClick: () => fitActiveOrAll(), title: "\u0412\u043F\u0438\u0441\u0430\u0442\u044C (F)", children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "fit_screen" }) }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: "btn btn--icon", onClick: props.onRelayout, title: "\u041F\u0435\u0440\u0435\u0443\u043B\u043E\u0436\u0438\u0442\u044C", children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "refresh" }) }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          "button",
          {
            className: "btn btn--icon",
            onClick: async () => {
              const ok = await confirmDialog(
                "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u044B, \u0440\u0435\u0436\u0438\u043C\u044B \u0438 \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u0438\u044F?",
                { variant: "warning", confirmLabel: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C" }
              );
              if (!ok)
                return;
              props.onResetAll();
            },
            title: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0451",
            children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "restart_alt" })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: "btn btn--icon", onClick: back, disabled: navStack.index <= 0, title: "\u041D\u0430\u0437\u0430\u0434 (Alt+\u2190)", children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "arrow_back" }) }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: "btn btn--icon", onClick: forward, disabled: navStack.index >= navStack.items.length - 1, title: "\u0412\u043F\u0435\u0440\u0451\u0434 (Alt+\u2192)", children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "arrow_forward" }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
        "button",
        {
          className: "btn",
          onClick: () => useGraphStore.getState().setSearchOpen(true),
          title: "\u041F\u043E\u0438\u0441\u043A (Shift+Tab)",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "search" }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("kbd", { className: "btn-kbd", children: "\u21E7 Tab" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Popover, { width: 780, trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("button", { className: "btn" + (open ? " btn--active" : ""), children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "psychology" }),
        " \u041C\u043E\u0434\u0435\u043B\u044C"
      ] }), children: (close) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ModelMenu, { close }) }),
      viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Popover, { width: 320, trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("button", { className: "btn" + (open || props.activeFiltersCount > 0 ? " btn--active" : ""), children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "tune" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { style: { marginLeft: 6 }, children: "\u0424\u0438\u043B\u044C\u0442\u0440\u044B" }),
        props.activeFiltersCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "btn__badge", children: props.activeFiltersCount })
      ] }), children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(FilterMenu, { counts: props.counts }) }),
      viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Popover, { width: 280, trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("button", { className: "btn" + (open || analysisActive ? " btn--active" : ""), children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "bar_chart" }),
        " \u0410\u043D\u0430\u043B\u0438\u0437"
      ] }), children: (close) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        AnalysisMenu,
        {
          cycleHighlight: props.cycleHighlight,
          onFindCycles: props.onFindCycles,
          onStartPathFinder: props.onStartPathFinder,
          onOpenTopo: props.onOpenTopo,
          onOpenLearningPath: props.onOpenLearningPath,
          onOpenRules: props.onOpenRules,
          onOpenEntityHierarchy: props.onOpenEntityHierarchy,
          ruleViolationsCount: props.ruleViolationsCount,
          close
        }
      ) }),
      viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Popover, { width: 300, trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("button", { className: "btn" + (open ? " btn--active" : ""), children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "palette" }),
        " \u0412\u0438\u0434"
      ] }), children: (close) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ViewMenu, { close }) }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Popover, { width: 260, trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("button", { className: "btn" + (open || dataActive ? " btn--active" : ""), children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "save" }),
        " \u0414\u0430\u043D\u043D\u044B\u0435"
      ] }), children: (close) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        DataMenu,
        {
          close,
          onExportJSON: props.onExportJSON,
          onExportMarkdown: props.onExportMarkdown,
          onExportPNG: props.onExportPNG,
          onExportMermaid: props.onExportMermaid,
          onSaveSnapshot: props.onSaveSnapshot,
          onLoadSnapshot: props.onLoadSnapshot,
          onClearSnapshot: props.onClearSnapshot,
          onSnapshotUpload: props.onSnapshotUpload,
          onOpenValidation: props.onOpenValidation
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "toolbar__spacer" }),
      cacheDiff && cacheDiff.added.length + cacheDiff.removed.length + cacheDiff.changed.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
        "button",
        {
          className: "btn btn--small",
          onClick: () => useGraphStore.getState().setWhatsNewOpen(true),
          title: "\u0427\u0442\u043E \u043D\u043E\u0432\u043E\u0433\u043E \u0441 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0433\u043E \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "celebration", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: "\u0427\u0442\u043E \u043D\u043E\u0432\u043E\u0433\u043E" }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "badge", children: cacheDiff.added.length + cacheDiff.removed.length + cacheDiff.changed.length })
          ]
        }
      ),
      props.remoteInfo?.server && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        Popover,
        {
          width: 380,
          align: "right",
          trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
            "button",
            {
              className: "toolbar__cache-btn" + (open ? " toolbar__cache-btn--active" : ""),
              title: props.remoteInfo.mode === "hybrid" ? `\u041B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0439 \u043A\u0430\u0442\u0430\u043B\u043E\u0433: ${props.remoteInfo.cacheDir}
\u0421\u0435\u0440\u0432\u0435\u0440: ${props.remoteInfo.server}
\u0412\u0430\u043B\u0438\u0434\u0430\u0446\u0438\u044F \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430, \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435 \u2014 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E\u0435` : `\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A: ${props.remoteInfo.server}
\u041E\u0431\u043D\u043E\u0432\u043B\u0451\u043D: ${props.remoteInfo.fetchedAt ? new Date(props.remoteInfo.fetchedAt).toLocaleString("ru-RU") : "\u2014"}
\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435 = \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u044F (\u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u043F\u043E\u0432\u044B\u0448\u0435\u043D\u0438\u044F version)`,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                  MIcon,
                  {
                    name: props.remoteInfo.mode === "hybrid" ? "folder" : "database"
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: props.remoteInfo.mode === "hybrid" ? "\u041B\u043E\u043A\u0430\u043B\u044C\u043D\u043E + \u0441\u0435\u0440\u0432\u0435\u0440" : props.remoteInfo.fetchedAt ? `\u041F\u043E\u043B\u0443\u0447\u0435\u043D\u043E ${relativeTime(props.remoteInfo.fetchedAt)}` : "\u041A\u0435\u0448" })
              ]
            }
          ),
          children: (close) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(CacheMenu, { remoteInfo: props.remoteInfo, close })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          className: "btn btn--icon",
          onClick: () => useGraphStore.getState().setTheme(theme === "dark" ? "light" : "dark"),
          title: theme === "dark" ? "\u0421\u0432\u0435\u0442\u043B\u0430\u044F \u0442\u0435\u043C\u0430" : "\u0422\u0451\u043C\u043D\u0430\u044F \u0442\u0435\u043C\u0430",
          children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: theme === "dark" ? "light_mode" : "dark_mode" })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          className: "btn btn--icon",
          onClick: () => useGraphStore.getState().setHotkeysOpen(true),
          title: "\u0413\u043E\u0440\u044F\u0447\u0438\u0435 \u043A\u043B\u0430\u0432\u0438\u0448\u0438 (?)",
          children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "keyboard" })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          className: "btn btn--icon",
          onClick: () => useGraphStore.getState().setHelpOpen(true),
          title: "\u0420\u0443\u043A\u043E\u0432\u043E\u0434\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044F (F1)",
          children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "menu_book" })
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "toolbar-row2", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "toolbar-row2__modes", children: [
        viewMode === "list" && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
          "button",
          {
            className: "btn btn--primary btn--primary--small",
            onClick: () => useGraphStore.getState().setCreateDomainOpen(true),
            title: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u0434\u043E\u043C\u0435\u043D",
            style: { marginRight: 8 },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "add" }),
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: "\u041D\u043E\u0432\u044B\u0439 \u0434\u043E\u043C\u0435\u043D" })
            ]
          }
        ),
        viewMode === "graph" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(ActiveModesBar, { ruleViolationsCount: props.ruleViolationsCount })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "toolbar-row2__right", children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { className: "toolbar-row2__stats", children: [
          props.visibleNodesCount,
          " / ",
          props.totalNodesCount,
          " \u0443\u0437\u043B\u043E\u0432 \xB7",
          " ",
          props.visibleEdgesCount,
          " / ",
          props.totalEdgesCount,
          " \u0441\u0432\u044F\u0437\u0435\u0439"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "toolbar__mode-toggle", children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
            "button",
            {
              className: "toolbar__mode-btn" + (viewMode === "list" ? " toolbar__mode-btn--active" : ""),
              onClick: () => setViewMode("list"),
              title: "\u0421\u043F\u0438\u0441\u043E\u043A \u0434\u043E\u043C\u0435\u043D\u043E\u0432",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "list", size: "sm" }),
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: "\u0421\u043F\u0438\u0441\u043E\u043A" })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
            "button",
            {
              className: "toolbar__mode-btn" + (viewMode === "graph" ? " toolbar__mode-btn--active" : ""),
              onClick: () => setViewMode("graph"),
              title: "\u0413\u0440\u0430\u0444 \u0434\u043E\u043C\u0435\u043D\u043E\u0432",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(MIcon, { name: "schema", size: "sm" }),
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: "\u0413\u0440\u0430\u0444" })
              ]
            }
          )
        ] })
      ] })
    ] })
  ] });
}
var import_jsx_runtime9;
var init_Toolbar = __esm({
  "src/web/components/layout/Toolbar.tsx"() {
    "use strict";
    init_useGraphStore();
    init_useNavigation();
    init_Popover();
    init_MIcon();
    init_FilterMenu();
    init_AnalysisMenu();
    init_ViewMenu();
    init_DataMenu();
    init_format();
    init_popovers();
    init_ActiveModesBar();
    init_CacheMenu();
    init_fit();
    init_dialogs();
    import_jsx_runtime9 = __toESM(require_jsx_runtime());
  }
});

// src/web/hooks/useSidebarStats.ts
function useSidebarStats(healthMap) {
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const topConnected = (0, import_react24.useMemo)(() => {
    const deg = /* @__PURE__ */ new Map();
    nodes.forEach((n) => deg.set(n.id, 0));
    edges.forEach((e) => {
      if (deg.has(e.source))
        deg.set(e.source, deg.get(e.source) + 1);
      if (deg.has(e.target))
        deg.set(e.target, deg.get(e.target) + 1);
    });
    return nodes.map((n) => ({ node: n, degree: deg.get(n.id) || 0 })).filter((x) => x.degree > 0).sort((a, b) => b.degree - a.degree).slice(0, 5);
  }, [nodes, edges]);
  const worstHealth = (0, import_react24.useMemo)(() => {
    return nodes.filter((n) => n.data.nodeType === "domain").map((n) => {
      const h = healthMap.get(n.id);
      const score = h && typeof h === "object" ? h.score : typeof h === "number" ? h : 0;
      return { node: n, health: score };
    }).sort((a, b) => a.health - b.health).slice(0, 5);
  }, [nodes, healthMap]);
  const namespaces = (0, import_react24.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    nodes.forEach((n) => {
      if (n.data.nodeType !== "domain")
        return;
      const ns = n.data.domainId.split(".").slice(0, 2).join(".");
      map.set(ns, (map.get(ns) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [nodes]);
  const tagCloud = (0, import_react24.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    nodes.forEach((n) => {
      (n.data.tags || []).forEach(
        (t) => m.set(String(t), (m.get(String(t)) || 0) + 1)
      );
    });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, [nodes]);
  const isolatedCount = (0, import_react24.useMemo)(() => {
    const conn = /* @__PURE__ */ new Set();
    edges.forEach((e) => {
      conn.add(e.source);
      conn.add(e.target);
    });
    return nodes.filter((n) => n.data.nodeType === "domain" && !conn.has(n.id)).length;
  }, [nodes, edges]);
  const topMissingRefs = (0, import_react24.useMemo)(() => {
    const result = [];
    const domainIds = /* @__PURE__ */ new Set();
    nodes.forEach((n) => {
      if (n.data.nodeType === "domain")
        domainIds.add(n.data.domainId.toLowerCase());
    });
    nodes.forEach((n) => {
      if (n.data.nodeType !== "domain")
        return;
      const refs = n.data.fqidRefs || [];
      const missing = refs.filter(
        (r) => !domainIds.has((r.targetDomainId || "").toLowerCase())
      );
      if (missing.length === 0)
        return;
      const targets = /* @__PURE__ */ new Set();
      missing.forEach((r) => targets.add(r.targetDomainId));
      result.push({
        node: n,
        count: missing.length,
        uniqueTargets: Array.from(targets)
      });
    });
    return result.sort((a, b) => b.count - a.count).slice(0, 10);
  }, [nodes]);
  const counts = (0, import_react24.useMemo)(
    () => ({
      domain: nodes.filter((n) => n.data.nodeType === "domain").length,
      missing: nodes.filter((n) => n.data.nodeType === "missing").length,
      broken: nodes.filter((n) => n.data.nodeType === "broken").length,
      linkage: edges.filter((e) => e.data && e.data.kind === "linkage").length,
      fqid: edges.filter((e) => e.data && e.data.kind === "fqid").length
    }),
    [nodes, edges]
  );
  return {
    topConnected,
    worstHealth,
    namespaces,
    tagCloud,
    isolatedCount,
    topMissingRefs,
    counts
  };
}
var import_react24;
var init_useSidebarStats = __esm({
  "src/web/hooks/useSidebarStats.ts"() {
    "use strict";
    import_react24 = __toESM(require_react());
    init_useGraphStore();
  }
});

// src/web/lib/sidebar-search.ts
function searchSidebarModel(query, nodes, entitiesByFqid) {
  const q = query.trim().toLowerCase();
  if (!q)
    return EMPTY;
  const rank = (a, b) => {
    const as = a.toLowerCase().startsWith(q) ? 0 : 1;
    const bs = b.toLowerCase().startsWith(q) ? 0 : 1;
    return as - bs || a.localeCompare(b);
  };
  const domains = nodes.filter((n) => n.data.nodeType === "domain").filter(
    (n) => n.data.domainId.toLowerCase().includes(q) || (n.data.name || "").toLowerCase().includes(q)
  ).map((n) => ({
    nodeId: n.id,
    domainId: n.data.domainId,
    name: n.data.name || ""
  })).sort((a, b) => rank(a.domainId, b.domainId)).slice(0, 8);
  const entities = [];
  if (entitiesByFqid) {
    for (const e of Object.values(entitiesByFqid)) {
      if (e.entityId.toLowerCase().includes(q) || (e.name || "").toLowerCase().includes(q) || e.fqid.includes(q)) {
        entities.push({
          fqid: e.fqid,
          entityId: e.entityId,
          name: e.name || "",
          domainId: e.domainId
        });
      }
    }
    entities.sort((a, b) => rank(a.entityId, b.entityId));
    entities.splice(8);
  }
  const tagCounts = /* @__PURE__ */ new Map();
  for (const n of nodes) {
    for (const t of n.data.tags || []) {
      const tag = String(t);
      if (tag.toLowerCase().includes(q))
        tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const tags = Array.from(tagCounts.entries()).map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)).slice(0, 6);
  return { domains, entities, tags };
}
var EMPTY;
var init_sidebar_search = __esm({
  "src/web/lib/sidebar-search.ts"() {
    "use strict";
    EMPTY = { domains: [], entities: [], tags: [] };
  }
});

// src/web/components/layout/sections/StickyKpiHeader.tsx
function StickyKpiHeader(props) {
  const bookmarks = useGraphStore((s) => s.bookmarks);
  const entityFavorites = useGraphStore((s) => s.entityFavorites);
  const setEntityCatalogOpen = useGraphStore((s) => s.setEntityCatalogOpen);
  const setEntityCatalogInitialFqid = useGraphStore(
    (s) => s.setEntityCatalogInitialFqid
  );
  const totalFavorites = bookmarks.size + entityFavorites.size;
  const totalProblems = props.counts.missing + props.counts.broken + props.problemDomainsCount + props.cyclesCount + props.schemaBrokenRefsCount;
  const openCatalog = () => {
    setEntityCatalogInitialFqid(null);
    setEntityCatalogOpen(true);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "sidebar-kpi", children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
      "button",
      {
        className: "sidebar-kpi__item",
        onClick: () => useGraphStore.getState().setViewMode("list"),
        title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0441\u043F\u0438\u0441\u043E\u043A \u0434\u043E\u043C\u0435\u043D\u043E\u0432",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sidebar-kpi__value", children: props.counts.domain }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sidebar-kpi__label", children: "\u0434\u043E\u043C\u0435\u043D\u044B" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
      "button",
      {
        className: "sidebar-kpi__item",
        onClick: openCatalog,
        title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0442\u0430\u043B\u043E\u0433 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sidebar-kpi__value", children: props.entitiesCount }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sidebar-kpi__label", children: "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0438" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
      "button",
      {
        className: "sidebar-kpi__item" + (totalProblems > 0 ? " sidebar-kpi__item--warn" : ""),
        onClick: props.onShowProblems,
        title: totalProblems > 0 ? `\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B: ${props.counts.missing} missing \xB7 ${props.counts.broken} broken \xB7 ${props.problemDomainsCount} \u043D\u0435\u0432\u0430\u043B\u0438\u0434. \xB7 ${props.cyclesCount} \u0446\u0438\u043A\u043B. \xB7 ${props.schemaBrokenRefsCount} \u0431\u0438\u0442\u044B\u0445 \u0441\u0441\u044B\u043B\u043E\u043A` : "\u041F\u0440\u043E\u0431\u043B\u0435\u043C \u043D\u0435 \u043E\u0431\u043D\u0430\u0440\u0443\u0436\u0435\u043D\u043E",
        disabled: totalProblems === 0,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sidebar-kpi__value", children: totalProblems }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sidebar-kpi__label", children: "\u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
      "button",
      {
        className: "sidebar-kpi__item",
        onClick: props.onShowFavorites,
        title: `\u041A \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u043C\u0443: ${bookmarks.size} \u0434\u043E\u043C\u0435\u043D\u043E\u0432, ${entityFavorites.size} \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439`,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "sidebar-kpi__value", children: [
            totalFavorites,
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(MIcon, { name: "star", size: "sm", className: "sidebar-kpi__star", fill: true })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sidebar-kpi__label", children: "\u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435" })
        ]
      }
    )
  ] });
}
var import_jsx_runtime10;
var init_StickyKpiHeader = __esm({
  "src/web/components/layout/sections/StickyKpiHeader.tsx"() {
    "use strict";
    init_useGraphStore();
    init_MIcon();
    import_jsx_runtime10 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/Section.tsx
function Section2({
  id,
  title,
  icon,
  badge,
  badgeVariant = "default",
  right,
  children
}) {
  const collapsed = useGraphStore((s) => s.collapsedSections.has(id));
  const toggle = useGraphStore((s) => s.toggleCollapsedSection);
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
    "div",
    {
      className: "section" + (collapsed ? " section--collapsed" : ""),
      "data-section": id,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "section__header-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
            "button",
            {
              className: "section__header",
              onClick: () => toggle(id, collapsed),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                  MIcon,
                  {
                    name: collapsed ? "chevron_right" : "expand_more",
                    size: "sm"
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "section__icon", children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(MIcon, { name: icon, size: "sm" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "section__title", children: title }),
                badge != null && badge > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                  "span",
                  {
                    className: "section__badge section__badge--" + badgeVariant,
                    children: badge
                  }
                )
              ]
            }
          ),
          right && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "section__right", children: right })
        ] }),
        !collapsed && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "section__body", children })
      ]
    }
  );
}
function SectionTabs({
  value,
  onChange,
  options
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "section-tabs", children: options.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
    "button",
    {
      type: "button",
      className: "section-tab" + (opt.value === value ? " active" : ""),
      onClick: (e) => {
        e.stopPropagation();
        onChange(opt.value);
      },
      title: opt.label,
      children: [
        opt.icon && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(MIcon, { name: opt.icon, size: "sm" }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: opt.label })
      ]
    },
    opt.value
  )) });
}
var import_jsx_runtime11;
var init_Section = __esm({
  "src/web/components/layout/Section.tsx"() {
    "use strict";
    init_useGraphStore();
    init_MIcon();
    import_jsx_runtime11 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/sections/RatingsSection.tsx
function RatingsSection({
  topConnected,
  worstHealth,
  brokenRefsDomains,
  compact
}) {
  const { goto } = useNavigation();
  const { index } = useModelIndex();
  const [tab, setTab] = (0, import_react25.useState)("attention");
  const attention = (0, import_react25.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    const add = (domainId, label, severity) => {
      if (!domainId)
        return;
      const key = domainId.toLowerCase();
      let item = map.get(key);
      if (!item) {
        item = { domainId, reasons: [] };
        map.set(key, item);
      }
      item.reasons.push({ label, severity });
    };
    for (const m of index?.martin.stats.painZone || [])
      add(m.domainId, "\u0417\u043E\u043D\u0430 \u0431\u043E\u043B\u0438", "bad");
    for (const w of worstHealth)
      if (w.health < 60)
        add(w.node.data.domainId, `Health ${w.health}`, w.health < 50 ? "bad" : "warn");
    for (const b of brokenRefsDomains)
      add(b.node.data.domainId, `\u0411\u0438\u0442\u044B\u0435 FQID: ${b.count}`, "warn");
    return Array.from(map.values()).sort((a, b) => {
      const aw = a.reasons.some((r) => r.severity === "bad") ? 0 : 1;
      const bw = b.reasons.some((r) => r.severity === "bad") ? 0 : 1;
      return aw - bw || b.reasons.length - a.reasons.length;
    });
  }, [index, worstHealth, brokenRefsDomains]);
  if (attention.length === 0 && topConnected.length === 0)
    return null;
  const limit = compact ? 5 : 10;
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
    Section2,
    {
      id: "ratings",
      title: "\u0422\u0440\u0435\u0431\u0443\u044E\u0442 \u0432\u043D\u0438\u043C\u0430\u043D\u0438\u044F",
      icon: "priority_high",
      badge: attention.length,
      badgeVariant: attention.length > 0 ? "warning" : "default",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "section-tabs-row", children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
          SectionTabs,
          {
            value: tab,
            onChange: setTab,
            options: [
              { value: "attention", label: `\u0412\u043D\u0438\u043C\u0430\u043D\u0438\u0435 (${attention.length})`, icon: "priority_high" },
              { value: "connected", label: "\u0421\u0432\u044F\u0437\u0438", icon: "link" }
            ]
          }
        ) }),
        tab === "attention" && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "rank-list", children: [
          attention.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "rank-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(MIcon, { name: "check_circle", size: "sm" }),
            " \u0412\u0441\u0451 \u0432 \u043F\u043E\u0440\u044F\u0434\u043A\u0435"
          ] }),
          attention.slice(0, limit).map((item) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
            "button",
            {
              className: "rank-item rank-item--attention",
              onClick: () => goto(item.domainId),
              title: item.reasons.map((r) => r.label).join(" \xB7 "),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "rank-item__label", children: item.domainId }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "attention-reasons", children: item.reasons.slice(0, 2).map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                  "span",
                  {
                    className: "attention-reason attention-reason--" + r.severity,
                    children: r.label
                  },
                  i
                )) })
              ]
            },
            item.domainId
          ))
        ] }),
        tab === "connected" && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "rank-list", children: [
          topConnected.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "rank-empty", children: "\u041D\u0435\u0442 \u0441\u0432\u044F\u0437\u0435\u0439" }),
          topConnected.slice(0, limit).map((item, i) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
            "button",
            {
              className: "rank-item",
              onClick: () => goto(item.node.data.domainId),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "rank-item__num", children: i + 1 }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "rank-item__label", children: item.node.data.domainId }),
                /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "rank-item__value", children: item.degree })
              ]
            },
            item.node.id
          ))
        ] })
      ]
    }
  );
}
var import_react25, import_jsx_runtime12;
var init_RatingsSection = __esm({
  "src/web/components/layout/sections/RatingsSection.tsx"() {
    "use strict";
    import_react25 = __toESM(require_react());
    init_useModelIndex();
    init_useNavigation();
    init_MIcon();
    init_Section();
    import_jsx_runtime12 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/sections/CloudsSection.tsx
function CloudsSection({ namespaces, tagCloud }) {
  const viewMode = useGraphStore((s) => s.viewMode);
  const setNamespaceFilter = useGraphStore((s) => s.setNamespaceFilter);
  const setListSearchQuery = useGraphStore((s) => s.setListSearchQuery);
  const listQuery = useGraphStore((s) => s.listSearchQuery);
  const tagFilters = useGraphStore((s) => s.tagFilters);
  const [tab, setTab] = (0, import_react26.useState)(
    namespaces.length > 0 ? "namespaces" : "tags"
  );
  if (namespaces.length === 0 && tagCloud.length === 0)
    return null;
  const nsMax = namespaces.length > 0 ? namespaces[0][1] : 1;
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
    Section2,
    {
      id: "clouds",
      title: "\u041E\u0431\u043B\u0430\u043A\u0430",
      icon: "cloud",
      right: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
        SectionTabs,
        {
          value: tab,
          onChange: setTab,
          options: [
            {
              value: "namespaces",
              label: "NS",
              icon: "category"
            },
            { value: "tags", label: "\u0422\u0435\u0433\u0438", icon: "label" }
          ]
        }
      ),
      children: [
        tab === "namespaces" && /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "bar-list", children: [
          namespaces.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { className: "rank-empty", children: "\u041D\u0435\u0442 \u043D\u0435\u0439\u043C\u0441\u043F\u0435\u0439\u0441\u043E\u0432" }),
          namespaces.map((entry) => {
            const [ns, count] = entry;
            const isActive = viewMode === "list" ? listQuery === ns : false;
            return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
              "button",
              {
                className: "bar-item" + (isActive ? " bar-item--active" : ""),
                onClick: () => {
                  if (viewMode === "list") {
                    setListSearchQuery(isActive ? "" : ns);
                  } else {
                    setNamespaceFilter(ns);
                  }
                },
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "bar-item__label", children: ns }),
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "bar-item__value", children: count }),
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "bar-item__track", children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
                    "span",
                    {
                      className: "bar-item__fill",
                      style: { width: count / nsMax * 100 + "%" }
                    }
                  ) })
                ]
              },
              ns
            );
          })
        ] }),
        tab === "tags" && /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "tag-cloud", children: [
          tagCloud.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { className: "rank-empty", children: "\u041D\u0435\u0442 \u0442\u0435\u0433\u043E\u0432" }),
          tagCloud.map((entry) => {
            const [tag, count] = entry;
            const active = viewMode === "list" ? listQuery === tag : tagFilters.has(tag);
            return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
              "button",
              {
                className: "tag" + (active ? " tag--active" : ""),
                onClick: () => {
                  const st = useGraphStore.getState();
                  if (viewMode === "list") {
                    st.setListSearchQuery(active ? "" : tag);
                  } else {
                    st.toggleTagFilter(tag);
                  }
                },
                children: [
                  tag,
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "tag__count", children: count })
                ]
              },
              tag
            );
          })
        ] })
      ]
    }
  );
}
var import_react26, import_jsx_runtime13;
var init_CloudsSection = __esm({
  "src/web/components/layout/sections/CloudsSection.tsx"() {
    "use strict";
    import_react26 = __toESM(require_react());
    init_useGraphStore();
    init_Section();
    import_jsx_runtime13 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/sections/FavoritesSection.tsx
function FavoritesSection() {
  const bookmarks = useGraphStore((s) => s.bookmarks);
  const entityFavorites = useGraphStore((s) => s.entityFavorites);
  const recent = useGraphStore((s) => s.recentEntities);
  const compact = useGraphStore((s) => s.sidebarCompact);
  const viewMode = useGraphStore((s) => s.viewMode);
  const bookmarksOnly = useGraphStore((s) => s.bookmarksOnly);
  const nodes = useGraphStore((s) => s.nodes);
  const { index } = useModelIndex();
  const { goto } = useNavigation();
  const [tab, setTab] = (0, import_react27.useState)(
    bookmarks.size > 0 ? "domains" : entityFavorites.size > 0 ? "entities" : "recent"
  );
  const total = bookmarks.size + entityFavorites.size + recent.length;
  if (total === 0)
    return null;
  const limit = compact ? MAX_COMPACT : MAX_FULL;
  const openEntity = (fqid) => {
    const st = useGraphStore.getState();
    st.setEntityCatalogInitialFqid(fqid);
    st.setEntityCatalogOpen(true);
  };
  const favoriteDomains = Array.from(bookmarks).slice(0, limit).map((id) => nodes.find((n) => n.id === id)).filter((n) => !!n);
  const favoriteEntities = Array.from(entityFavorites).slice(0, limit).map((fqid) => {
    const entity = index?.entitiesByFqid[fqid];
    return entity ? { fqid, entity } : null;
  }).filter((x) => x !== null);
  const recentEntities = recent.slice(0, limit).map((r) => {
    const entity = index?.entitiesByFqid[r.fqid];
    return entity ? { ...r, entity } : null;
  }).filter((x) => x !== null);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
    Section2,
    {
      id: "favorites",
      title: "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435",
      icon: "star",
      badge: bookmarks.size + entityFavorites.size,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "section-tabs-row", children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          SectionTabs,
          {
            value: tab,
            onChange: setTab,
            options: [
              {
                value: "domains",
                label: `\u0414\u043E\u043C (${bookmarks.size})`,
                icon: "folder"
              },
              {
                value: "entities",
                label: `\u0421\u0443\u0449 (${entityFavorites.size})`,
                icon: "data_object"
              },
              {
                value: "recent",
                label: `\u041D\u0435\u0434\u0430\u0432 (${recent.length})`,
                icon: "history"
              }
            ]
          }
        ) }),
        tab === "domains" && /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "rank-list", children: [
          viewMode === "graph" && bookmarks.size > 0 && /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
            "button",
            {
              className: "favorites-filter-toggle" + (bookmarksOnly ? " favorites-filter-toggle--on" : ""),
              onClick: () => useGraphStore.getState().setBookmarksOnly(!bookmarksOnly),
              title: "\u0424\u0438\u043B\u044C\u0442\u0440 \u0433\u0440\u0430\u0444\u0430: \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u0434\u043E\u043C\u0435\u043D\u044B",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                  MIcon,
                  {
                    name: bookmarksOnly ? "filter_alt_off" : "filter_alt",
                    size: "sm"
                  }
                ),
                bookmarksOnly ? "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432\u0441\u0435 \u0434\u043E\u043C\u0435\u043D\u044B \u043D\u0430 \u0433\u0440\u0430\u0444\u0435" : "\u0422\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u043D\u0430 \u0433\u0440\u0430\u0444\u0435"
              ]
            }
          ),
          favoriteDomains.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "rank-empty", children: "\u041D\u0435\u0442 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0445 \u0434\u043E\u043C\u0435\u043D\u043E\u0432" }),
          favoriteDomains.map((n) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
            "div",
            {
              className: "rank-item",
              style: { cursor: "pointer" },
              onClick: () => goto(n.data.domainId),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "rank-item__num", children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MIcon, { name: "star", size: "sm", fill: true }) }),
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "rank-item__label", children: n.data.domainId }),
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                  "button",
                  {
                    className: "rank-item__remove",
                    onClick: (ev) => {
                      ev.stopPropagation();
                      useGraphStore.getState().toggleBookmark(n.id);
                    },
                    title: "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E",
                    children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MIcon, { name: "close", size: "sm" })
                  }
                )
              ]
            },
            n.id
          ))
        ] }),
        tab === "entities" && /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "recent-entities", children: [
          favoriteEntities.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "rank-empty", children: "\u041D\u0435\u0442 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0445 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439" }),
          favoriteEntities.map((r) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
            "div",
            {
              className: "recent-entity-item recent-entity-item--fav",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
                  "button",
                  {
                    className: "recent-entity-item__open",
                    onClick: () => openEntity(r.fqid),
                    title: r.fqid,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MIcon, { name: "star", size: "sm", fill: true }),
                      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "recent-entity-item__id", children: r.entity.entityId }),
                      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "recent-entity-item__domain", children: r.entity.domainId })
                    ]
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                  "button",
                  {
                    className: "recent-entity-item__remove",
                    onClick: () => useGraphStore.getState().toggleEntityFavorite(r.fqid),
                    title: "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E",
                    children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MIcon, { name: "close", size: "sm" })
                  }
                )
              ]
            },
            r.fqid
          ))
        ] }),
        tab === "recent" && /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "recent-entities", children: [
          recentEntities.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "rank-empty", children: "\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u043F\u0443\u0441\u0442\u0430" }),
          recentEntities.map((r) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
            "button",
            {
              className: "recent-entity-item",
              onClick: () => openEntity(r.fqid),
              title: r.fqid,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MIcon, { name: "data_object", size: "sm" }),
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "recent-entity-item__id", children: r.entity.entityId }),
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { className: "recent-entity-item__domain", children: r.entity.domainId })
              ]
            },
            r.fqid
          )),
          recentEntities.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
            "button",
            {
              className: "recent-entities__clear",
              onClick: () => useGraphStore.getState().clearRecentEntities(),
              title: "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C \u0438\u0441\u0442\u043E\u0440\u0438\u044E",
              children: "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C \u0438\u0441\u0442\u043E\u0440\u0438\u044E"
            }
          )
        ] })
      ]
    }
  );
}
var import_react27, import_jsx_runtime14, MAX_FULL, MAX_COMPACT;
var init_FavoritesSection = __esm({
  "src/web/components/layout/sections/FavoritesSection.tsx"() {
    "use strict";
    import_react27 = __toESM(require_react());
    init_useGraphStore();
    init_useModelIndex();
    init_useNavigation();
    init_MIcon();
    init_Section();
    import_jsx_runtime14 = __toESM(require_jsx_runtime());
    MAX_FULL = 15;
    MAX_COMPACT = 6;
  }
});

// src/web/components/layout/sections/ProjectHealthSection.tsx
function computeGrade(score) {
  if (score >= 90)
    return "A";
  if (score >= 75)
    return "B";
  if (score >= 60)
    return "C";
  if (score >= 40)
    return "D";
  return "E";
}
function ProjectHealthSection() {
  const { index, loading, error } = useModelIndex();
  const openLint = (0, import_react28.useMemo)(
    () => () => useGraphStore.getState().setLintOpen(true),
    []
  );
  const openMartin = (0, import_react28.useMemo)(
    () => () => useGraphStore.getState().setMartinOpen(true),
    []
  );
  const openPii = (0, import_react28.useMemo)(
    () => () => useGraphStore.getState().setPiiOpen(true),
    []
  );
  const data = (0, import_react28.useMemo)(() => {
    if (!index)
      return null;
    const sonarScore = index.lint.sonar.overall.score;
    const sonarGrade = index.lint.sonar.overall.grade;
    const painCount = index.martin.stats.painZone.length;
    const piiCritical = index.pii.stats.bySeverity.critical;
    const cyclesCount = index.stats.circularInheritance.length;
    const brokenRefs = index.stats.unknownReferences.length;
    const martinPart = Math.max(0, 100 - painCount * 3);
    const piiPart = Math.max(0, 100 - piiCritical * 2);
    const structuralPart = Math.max(
      0,
      100 - cyclesCount * 10 - brokenRefs * 2
    );
    const overall = Math.round(
      sonarScore * 0.35 + martinPart * 0.2 + piiPart * 0.2 + structuralPart * 0.25
    );
    const overallGrade = computeGrade(overall);
    const sonarSeverity = sonarScore >= 80 ? "ok" : sonarScore >= 60 ? "warn" : "bad";
    const painSeverity = painCount === 0 ? "ok" : painCount <= 5 ? "warn" : "bad";
    const piiSeverity = piiCritical === 0 ? "ok" : piiCritical <= 10 ? "warn" : "bad";
    const cyclesSeverity = cyclesCount === 0 ? "ok" : cyclesCount <= 2 ? "warn" : "bad";
    const refsSeverity = brokenRefs === 0 ? "ok" : brokenRefs <= 5 ? "warn" : "bad";
    return {
      sonarScore,
      sonarGrade,
      painCount,
      piiCritical,
      cyclesCount,
      brokenRefs,
      overall,
      overallGrade,
      sonarSeverity,
      painSeverity,
      piiSeverity,
      cyclesSeverity,
      refsSeverity
    };
  }, [index]);
  if (loading || error || !data)
    return null;
  const rows = [
    {
      id: "sonar",
      icon: "science",
      label: "Sonar",
      value: `${data.sonarScore} / 100`,
      severity: data.sonarSeverity,
      onClick: openLint,
      title: "\u041E\u0446\u0435\u043D\u043A\u0430 \u043F\u043E \u043B\u0438\u043D\u0442\u0435\u0440\u0443 \u0441\u0445\u0435\u043C (Sonar-\u043E\u0446\u0435\u043D\u043A\u0430)"
    },
    {
      id: "martin-pain",
      icon: "favorite",
      label: "\u0417\u043E\u043D\u0430 \u0431\u043E\u043B\u0438",
      value: data.painCount === 0 ? "\u2014" : `${data.painCount} \u0434\u043E\u043C\u0435\u043D\u043E\u0432`,
      severity: data.painSeverity,
      onClick: openMartin,
      title: "\u0414\u043E\u043C\u0435\u043D\u044B \u0432 \xAB\u0437\u043E\u043D\u0435 \u0431\u043E\u043B\u0438\xBB \u043F\u043E \u043C\u0435\u0442\u0440\u0438\u043A\u0430\u043C \u041C\u0430\u0440\u0442\u0438\u043D\u0430 \u2014 \u0441\u0442\u0430\u0431\u0438\u043B\u044C\u043D\u044B\u0435 \u0438 \u043A\u043E\u043D\u043A\u0440\u0435\u0442\u043D\u044B\u0435"
    },
    {
      id: "pii-critical",
      icon: "shield_lock",
      label: "PII critical",
      value: data.piiCritical === 0 ? "\u2014" : `${data.piiCritical} \u043F\u043E\u043B\u0435\u0439`,
      severity: data.piiSeverity,
      onClick: openPii,
      title: "\u0410\u0442\u0440\u0438\u0431\u0443\u0442\u044B \u0441\u043E \u0441\u043F\u0435\u0446\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F\u043C\u0438 PII (GDPR Art. 9 / 152-\u0424\u0417)"
    }
  ];
  const gradeClass = data.overallGrade.toLowerCase();
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    Section2,
    {
      id: "project-health",
      title: "\u0417\u0434\u043E\u0440\u043E\u0432\u044C\u0435 \u043C\u043E\u0434\u0435\u043B\u0438",
      icon: "monitor_heart",
      children: /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "project-health", children: [
        /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
          "div",
          {
            className: "project-health__overall",
            title: "Sonar\xD735% + Martin\xD720% + PII\xD720% + \u0421\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u043D\u044B\u0435\xD725%",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "project-health__overall-head", children: [
                /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
                  "div",
                  {
                    className: `project-health__score project-health__score--${gradeClass}`,
                    children: data.overall
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { className: "project-health__grade", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
                    "span",
                    {
                      className: `project-health__grade-badge project-health__grade-badge--${gradeClass}`,
                      children: data.overallGrade
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "project-health__grade-label", children: "\u0438\u0437 100" })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "project-health__bar", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
                "div",
                {
                  className: `project-health__bar-fill project-health__bar-fill--${gradeClass}`,
                  style: { width: `${data.overall}%` }
                }
              ) })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "project-health__rows", children: rows.map((row) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
          "button",
          {
            className: `project-health__row project-health__row--${row.severity}`,
            onClick: row.onClick,
            title: row.title,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(MIcon, { name: row.icon, size: "sm" }),
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "project-health__row-label", children: row.label }),
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { className: "project-health__row-value", children: row.value })
            ]
          },
          row.id
        )) })
      ] })
    }
  );
}
var import_react28, import_jsx_runtime15;
var init_ProjectHealthSection = __esm({
  "src/web/components/layout/sections/ProjectHealthSection.tsx"() {
    "use strict";
    import_react28 = __toESM(require_react());
    init_useGraphStore();
    init_useModelIndex();
    init_MIcon();
    init_Section();
    import_jsx_runtime15 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/sections/ProblemsSection.tsx
function ProblemsSection(props) {
  const { goto } = useNavigation();
  const viewMode = useGraphStore((s) => s.viewMode);
  const { index } = useModelIndex();
  const brokenSchemaRefs = (0, import_react29.useMemo)(() => {
    const refs = index?.stats.unknownReferences || [];
    const byDomain = /* @__PURE__ */ new Map();
    for (const r of refs) {
      const domain = (r.from || "").split("/")[0];
      if (!domain)
        continue;
      byDomain.set(domain, (byDomain.get(domain) || 0) + 1);
    }
    return {
      total: refs.length,
      top: Array.from(byDomain.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5)
    };
  }, [index]);
  const openValidation = () => useGraphStore.getState().setModelValidationOpen(true);
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
    Section2,
    {
      id: "problems",
      title: "\u041F\u0440\u043E\u0431\u043B\u0435\u043C\u044B",
      icon: "warning",
      badge: props.totalProblems,
      badgeVariant: "danger",
      children: [
        props.problemDomains.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group__title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(MIcon, { name: "cancel", size: "sm" }),
            " \u041D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0435 (",
            props.problemDomains.length,
            ")"
          ] }),
          props.problemDomains.map((item) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
            "button",
            {
              className: "rank-item",
              onClick: () => {
                if (viewMode === "list") {
                  const st = useGraphStore.getState();
                  st.setDomainSchemaDomainId(item.node.data.domainId);
                  st.setDomainSchemaPrefillOnlyProblematic(true);
                  st.setDomainSchemaOpen(true);
                } else {
                  goto(item.node.data.domainId);
                }
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "rank-item__label", children: item.node.data.domainId }),
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "rank-item__value", style: { color: "var(--danger)" }, children: item.count })
              ]
            },
            item.node.id
          ))
        ] }),
        props.brokenRefsDomains.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group__title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(MIcon, { name: "link_off", size: "sm" }),
            " \u0411\u0438\u0442\u044B\u0435 FQID (",
            props.brokenRefsDomains.length,
            ")"
          ] }),
          props.brokenRefsDomains.map((item) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
            "button",
            {
              className: "rank-item",
              onClick: () => goto(item.node.data.domainId),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "rank-item__label", children: item.node.data.domainId }),
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "rank-item__value", style: { color: "var(--warning)" }, children: item.count })
              ]
            },
            item.node.id
          ))
        ] }),
        brokenSchemaRefs.total > 0 && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group__title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(MIcon, { name: "link_off", size: "sm" }),
            " \u0411\u0438\u0442\u044B\u0435 \u0441\u0441\u044B\u043B\u043A\u0438 \u0441\u0445\u0435\u043C (",
            brokenSchemaRefs.total,
            ")"
          ] }),
          brokenSchemaRefs.top.map(([domainId, count]) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
            "button",
            {
              className: "rank-item",
              onClick: () => goto(domainId),
              title: "inherits / Reference / mixin \u043D\u0430 \u043D\u0435\u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0435 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0438",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "rank-item__label", children: domainId }),
                /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { className: "rank-item__value", style: { color: "var(--danger)" }, children: count })
              ]
            },
            domainId
          )),
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { className: "problems-group__action", onClick: openValidation, children: "\u0412\u0441\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438" })
        ] }),
        viewMode === "graph" && props.isolatedCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group__title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(MIcon, { name: "radio_button_unchecked", size: "sm" }),
            " \u0418\u0437\u043E\u043B\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 (",
            props.isolatedCount,
            ")"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
            "button",
            {
              className: "problems-group__action",
              onClick: () => useGraphStore.getState().setIsolatedOnly(true),
              children: "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C"
            }
          )
        ] }),
        props.cyclesCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "problems-group__title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(MIcon, { name: "cycle", size: "sm" }),
            " \u0426\u0438\u043A\u043B\u044B \u043D\u0430\u0441\u043B\u0435\u0434\u043E\u0432\u0430\u043D\u0438\u044F (",
            props.cyclesCount,
            ")"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
            "button",
            {
              className: "problems-group__action",
              onClick: () => {
                if (viewMode === "graph")
                  document.dispatchEvent(new CustomEvent("dg:find-cycles"));
                else
                  openValidation();
              },
              children: viewMode === "graph" ? "\u041F\u043E\u0434\u0441\u0432\u0435\u0442\u0438\u0442\u044C" : "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435"
            }
          )
        ] })
      ]
    }
  );
}
var import_react29, import_jsx_runtime16;
var init_ProblemsSection = __esm({
  "src/web/components/layout/sections/ProblemsSection.tsx"() {
    "use strict";
    import_react29 = __toESM(require_react());
    init_useGraphStore();
    init_useModelIndex();
    init_useNavigation();
    init_MIcon();
    init_Section();
    import_jsx_runtime16 = __toESM(require_jsx_runtime());
  }
});

// src/web/lib/activity.ts
function buildActivityBuckets(nodes, days) {
  const now = /* @__PURE__ */ new Date();
  now.setHours(23, 59, 59, 999);
  const startMs = now.getTime() - (days - 1) * 24 * 60 * 60 * 1e3;
  const arr = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(startMs + i * 24 * 60 * 60 * 1e3);
    arr.push({ date: d, day: d.getDate(), month: d.getMonth(), count: 0 });
  }
  nodes.forEach((n) => {
    if (!n.data || n.data.nodeType !== "domain")
      return;
    if (!n.data.updatedAt)
      return;
    let t;
    try {
      t = new Date(n.data.updatedAt).getTime();
    } catch {
      return;
    }
    if (isNaN(t) || t < startMs)
      return;
    const idx = Math.floor((t - startMs) / (24 * 60 * 60 * 1e3));
    if (idx >= 0 && idx < days)
      arr[idx].count++;
  });
  return arr;
}
var init_activity = __esm({
  "src/web/lib/activity.ts"() {
    "use strict";
  }
});

// src/web/components/layout/ActivityChart.tsx
function ActivityChart({ nodes, days, onSelectDay, selectedDay }) {
  const buckets = (0, import_react30.useMemo)(() => buildActivityBuckets(nodes, days), [nodes, days]);
  const max = (0, import_react30.useMemo)(() => {
    const m = Math.max(...buckets.map((b) => b.count));
    return m === 0 ? 1 : m;
  }, [buckets]);
  const selectedMs = selectedDay ? new Date(selectedDay.getFullYear(), selectedDay.getMonth(), selectedDay.getDate()).getTime() : null;
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "activity-chart", children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: "activity-chart__bars", children: buckets.map((b, i) => {
      const height = b.count / max * 100;
      const isToday = i === buckets.length - 1;
      const dayMs = new Date(b.date.getFullYear(), b.date.getMonth(), b.date.getDate()).getTime();
      const isSelected = selectedMs === dayMs;
      const cls = "activity-chart__bar" + (isToday ? " activity-chart__bar--today" : "") + (isSelected ? " activity-chart__bar--selected" : "") + (onSelectDay ? " activity-chart__bar--clickable" : "");
      const title = b.date.toLocaleDateString("ru-RU") + ": " + b.count + " \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439";
      return onSelectDay ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "button",
        {
          type: "button",
          className: cls,
          style: { height: Math.max(height, b.count > 0 ? 8 : 2) + "%" },
          title: title + (b.count > 0 ? " \u2014 \u043D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0434\u043E\u043C\u0435\u043D\u044B" : ""),
          onClick: () => onSelectDay(b.date)
        },
        i
      ) : /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "div",
        {
          className: cls,
          style: { height: Math.max(height, b.count > 0 ? 8 : 0) + "%" },
          title
        },
        i
      );
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: "activity-chart__legend", children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { children: [
        days,
        " \u0434\u043D\u0435\u0439 \u043D\u0430\u0437\u0430\u0434"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: { color: "var(--text-200)" }, children: "\u0441\u0435\u0433\u043E\u0434\u043D\u044F" }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { children: [
        "\u043C\u0430\u043A\u0441: ",
        max
      ] })
    ] })
  ] });
}
var import_react30, import_jsx_runtime17;
var init_ActivityChart = __esm({
  "src/web/components/layout/ActivityChart.tsx"() {
    "use strict";
    import_react30 = __toESM(require_react());
    init_activity();
    import_jsx_runtime17 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/sections/ActivitySection.tsx
function ActivitySection() {
  const nodes = useGraphStore((s) => s.nodes);
  const period = useGraphStore((s) => s.activityPeriod);
  const setPeriod = useGraphStore((s) => s.setActivityPeriod);
  const { goto } = useNavigation();
  const [selectedDay, setSelectedDay] = (0, import_react31.useState)(null);
  const dayDomains = (0, import_react31.useMemo)(() => {
    if (!selectedDay)
      return [];
    const start = new Date(selectedDay.getFullYear(), selectedDay.getMonth(), selectedDay.getDate()).getTime();
    const end = start + 24 * 60 * 60 * 1e3;
    return nodes.filter((n) => {
      if (n.data.nodeType !== "domain" || !n.data.updatedAt)
        return false;
      const t = new Date(n.data.updatedAt).getTime();
      return !isNaN(t) && t >= start && t < end;
    }).sort(
      (a, b) => String(b.data.updatedAt).localeCompare(String(a.data.updatedAt))
    );
  }, [nodes, selectedDay]);
  return /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)(Section2, { id: "activity", title: "\u0410\u043A\u0442\u0438\u0432\u043D\u043E\u0441\u0442\u044C", icon: "trending_up", children: [
    /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("div", { className: "activity-periods", children: [7, 30, 90].map((d) => /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)(
      "button",
      {
        className: "period-btn" + (period === d ? " period-btn--active" : ""),
        onClick: () => {
          setPeriod(d);
          setSelectedDay(null);
        },
        children: [
          d,
          "\u0434"
        ]
      },
      d
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
      ActivityChart,
      {
        nodes,
        days: period,
        selectedDay,
        onSelectDay: (d) => setSelectedDay(
          (prev) => prev && prev.toDateString() === d.toDateString() ? null : d
        )
      }
    ),
    selectedDay && /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)("div", { className: "activity-day", children: [
      /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)("div", { className: "activity-day__head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(MIcon, { name: "event", size: "sm" }),
        /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)("span", { children: [
          selectedDay.toLocaleDateString("ru-RU", { day: "2-digit", month: "long" }),
          " \xB7 ",
          dayDomains.length,
          " ",
          dayDomains.length === 1 ? "\u0434\u043E\u043C\u0435\u043D" : "\u0434\u043E\u043C\u0435\u043D\u043E\u0432"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
          "button",
          {
            className: "activity-day__close",
            onClick: () => setSelectedDay(null),
            title: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C",
            children: "\u2715"
          }
        )
      ] }),
      dayDomains.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("div", { className: "rank-empty", children: "\u0412 \u044D\u0442\u043E\u0442 \u0434\u0435\u043D\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439 \u043D\u0435 \u0431\u044B\u043B\u043E" }),
      dayDomains.slice(0, 12).map((n) => /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)(
        "button",
        {
          className: "rank-item",
          onClick: () => goto(n.data.domainId),
          title: n.data.name || n.data.domainId,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("span", { className: "rank-item__label", children: n.data.domainId }),
            /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("span", { className: "rank-item__value", style: { fontSize: 10 }, children: new Date(n.data.updatedAt).toLocaleTimeString("ru-RU", {
              hour: "2-digit",
              minute: "2-digit"
            }) })
          ]
        },
        n.id
      ))
    ] })
  ] });
}
var import_react31, import_jsx_runtime18;
var init_ActivitySection = __esm({
  "src/web/components/layout/sections/ActivitySection.tsx"() {
    "use strict";
    import_react31 = __toESM(require_react());
    init_useGraphStore();
    init_useNavigation();
    init_MIcon();
    init_Section();
    init_ActivityChart();
    import_jsx_runtime18 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/sections/NewsSection.tsx
function NewsSection({ cacheDiff }) {
  const { goto } = useNavigation();
  if (!cacheDiff)
    return null;
  const newsCount = cacheDiff.added.length + cacheDiff.changed.length + cacheDiff.removed.length;
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(Section2, { id: "news", title: "\u0427\u0442\u043E \u043D\u043E\u0432\u043E\u0433\u043E", icon: "new_releases", badge: newsCount, children: [
    newsCount === 0 && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "news-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(MIcon, { name: "history_toggle_off", size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { children: "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439 \u043D\u0435\u0442" }),
        cacheDiff.previousFetchedAt && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { style: { fontSize: 11, color: "var(--text-500)", marginTop: 4 }, children: [
          "\u0441",
          " ",
          new Date(cacheDiff.previousFetchedAt).toLocaleString("ru-RU", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit"
          })
        ] })
      ] })
    ] }),
    newsCount > 0 && cacheDiff.previousFetchedAt && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "news-since", children: [
      "\u0441",
      " ",
      new Date(cacheDiff.previousFetchedAt).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      })
    ] }),
    cacheDiff.added.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "problems-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "problems-group__title", style: { color: "var(--success)" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(MIcon, { name: "add_circle", size: "sm" }),
        " \u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E (",
        cacheDiff.added.length,
        ")"
      ] }),
      cacheDiff.added.slice(0, 5).map((d) => /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("button", { className: "rank-item", onClick: () => goto(d.sourceId), children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "rank-item__label", children: d.sourceId }),
        d.version && /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "rank-item__value", children: d.version })
      ] }, d.sourceId)),
      cacheDiff.added.length > 5 && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "news-more", children: [
        "...\u0438 \u0435\u0449\u0451 ",
        cacheDiff.added.length - 5
      ] })
    ] }),
    cacheDiff.changed.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "problems-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "problems-group__title", style: { color: "var(--accent-hover)" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(MIcon, { name: "update", size: "sm" }),
        " \u0418\u0437\u043C\u0435\u043D\u0435\u043D\u043E (",
        cacheDiff.changed.length,
        ")"
      ] }),
      cacheDiff.changed.slice(0, 5).map((d) => /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("button", { className: "rank-item", onClick: () => goto(d.sourceId), children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { className: "rank-item__label", children: d.sourceId }),
        d.version && /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
          "span",
          {
            className: "rank-item__value",
            style: { fontSize: 10, fontFamily: "monospace" },
            children: d.oldVersion && d.newVersion ? d.oldVersion + " \u2192 " + d.newVersion : d.version
          }
        )
      ] }, d.sourceId)),
      cacheDiff.changed.length > 5 && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "news-more", children: [
        "...\u0438 \u0435\u0449\u0451 ",
        cacheDiff.changed.length - 5
      ] })
    ] }),
    cacheDiff.removed.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "problems-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "problems-group__title", style: { color: "var(--danger)" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(MIcon, { name: "remove_circle", size: "sm" }),
        " \u0423\u0434\u0430\u043B\u0435\u043D\u043E (",
        cacheDiff.removed.length,
        ")"
      ] }),
      cacheDiff.removed.slice(0, 5).map((d) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("div", { className: "rank-item", style: { cursor: "default" }, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        "span",
        {
          className: "rank-item__label",
          style: { textDecoration: "line-through", opacity: 0.6 },
          children: d.sourceId
        }
      ) }, d.sourceId)),
      cacheDiff.removed.length > 5 && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { className: "news-more", children: [
        "...\u0438 \u0435\u0449\u0451 ",
        cacheDiff.removed.length - 5
      ] })
    ] })
  ] });
}
var import_jsx_runtime19;
var init_NewsSection = __esm({
  "src/web/components/layout/sections/NewsSection.tsx"() {
    "use strict";
    init_useNavigation();
    init_MIcon();
    init_Section();
    import_jsx_runtime19 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/sections/LegendSection.tsx
function LegendSection() {
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(Section2, { id: "legend", title: "\u041B\u0435\u0433\u0435\u043D\u0434\u0430", icon: "palette", children: /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "legend-list", children: [
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "legend-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "legend-dot", style: { background: "var(--success)" } }),
      " Domain"
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "legend-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "legend-dot", style: { background: "var(--warning)" } }),
      " Missing"
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "legend-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "legend-dot", style: { background: "var(--danger)" } }),
      " Broken"
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "legend-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "legend-line", style: { background: LINKAGE_COLOR } }),
      " Linkage"
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "legend-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "legend-line", style: { background: FQID_COLOR } }),
      " FQID"
    ] })
  ] }) });
}
var import_jsx_runtime20;
var init_LegendSection = __esm({
  "src/web/components/layout/sections/LegendSection.tsx"() {
    "use strict";
    init_Section();
    init_graph_transforms();
    import_jsx_runtime20 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/domain-list/domain-tree.ts
function buildDomainTree(domains) {
  const root = { segment: "", label: "", path: "", children: [], domains: [], count: 0 };
  const mkNode = (segment, path) => ({
    segment,
    label: segment,
    path,
    children: [],
    domains: [],
    count: 0
  });
  for (const d of domains) {
    const segs = (d.domainId || "").split(".").filter(Boolean).reverse();
    if (!segs.length)
      continue;
    const prefix = segs.length > 1 ? segs.slice(0, -1) : segs;
    let node = root;
    let path = "";
    for (const seg of prefix) {
      path = path ? `${path}/${seg}` : seg;
      let child = node.children.find((c) => c.segment === seg);
      if (!child) {
        child = mkNode(seg, path);
        node.children.push(child);
      }
      node = child;
    }
    node.domains.push(d);
  }
  const finalize = (node) => {
    node.children.sort((a, b) => a.segment.localeCompare(b.segment));
    node.domains.sort((a, b) => a.domainId.localeCompare(b.domainId));
    let c = node.domains.length;
    for (const ch of node.children)
      c += finalize(ch);
    node.count = c;
    return c;
  };
  for (const ch of root.children)
    finalize(ch);
  const collapse = (node) => {
    const segs = [node.segment];
    let cur = node;
    while (cur.domains.length === 0 && cur.children.length === 1) {
      cur = cur.children[0];
      segs.push(cur.segment);
    }
    return {
      segment: segs.join("/"),
      label: segs.slice().reverse().join("."),
      path: cur.path,
      children: cur.children.map(collapse),
      domains: cur.domains,
      count: cur.count
    };
  };
  return root.children.map(collapse);
}
function flattenDomainTree(nodes) {
  const out = [];
  const walk = (node) => {
    for (const ch of node.children)
      walk(ch);
    for (const d of node.domains)
      out.push(d);
  };
  for (const n of nodes)
    walk(n);
  return out;
}
function domainNamespace(domainId) {
  const parts = (domainId || "").split(".").filter(Boolean);
  return parts.slice(1).join(".") || domainId;
}
var init_domain_tree = __esm({
  "src/web/components/layout/domain-list/domain-tree.ts"() {
    "use strict";
  }
});

// src/web/components/layout/sections/DomainNavSection.tsx
function DomainNavSection() {
  const nodes = useGraphStore((s) => s.nodes);
  const recentDomains = useGraphStore((s) => s.recentDomains);
  const bookmarks = useGraphStore((s) => s.bookmarks);
  const validationResults = useGraphStore((s) => s.validationResults);
  const { goto } = useNavigation();
  const [query, setQuery] = (0, import_react32.useState)("");
  const [collapsed, setCollapsed] = (0, import_react32.useState)(/* @__PURE__ */ new Set());
  const domainNodes = (0, import_react32.useMemo)(
    () => nodes.filter((n) => n.data.nodeType === "domain"),
    [nodes]
  );
  const byId = (0, import_react32.useMemo)(
    () => new Map(domainNodes.map((n) => [n.data.domainId.toLowerCase(), n])),
    [domainNodes]
  );
  const tree = (0, import_react32.useMemo)(
    () => buildDomainTree(domainNodes.map((n) => ({ domainId: n.data.domainId }))),
    [domainNodes]
  );
  const q = query.trim().toLowerCase();
  const filtered = (0, import_react32.useMemo)(() => {
    if (!q)
      return [];
    return domainNodes.filter(
      (n) => n.data.domainId.toLowerCase().includes(q) || (n.data.name || "").toLowerCase().includes(q)
    ).sort((a, b) => a.data.domainId.localeCompare(b.data.domainId)).slice(0, 30);
  }, [domainNodes, q]);
  const recent = (0, import_react32.useMemo)(
    () => recentDomains.map((r) => byId.get(r.domainId.toLowerCase())).filter((n) => !!n).slice(0, 6),
    [recentDomains, byId]
  );
  const isInvalid = (domainId) => validationResults?.get(domainId)?.status === "invalid";
  const toggle = (path) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(path))
      next.delete(path);
    else
      next.add(path);
    return next;
  });
  const leaf = (n, indent) => /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)(
    "button",
    {
      type: "button",
      className: "dnav-leaf",
      style: { paddingLeft: indent },
      onClick: () => goto(n.data.domainId),
      title: `${n.data.name || n.data.domainId}
${n.data.domainId}`,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(MIcon, { name: "description", size: "sm" }),
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("span", { className: "dnav-leaf__id", children: n.data.domainId }),
        isInvalid(n.data.domainId) && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("span", { className: "dnav-leaf__dot dnav-leaf__dot--bad", title: "\u041D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u0430\u044F \u0441\u0445\u0435\u043C\u0430" }),
        bookmarks.has(n.id) && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(MIcon, { name: "star", size: "sm", className: "dnav-leaf__star", fill: true })
      ]
    },
    n.id
  );
  const renderNode = (node, depth) => {
    const isCollapsed = collapsed.has(node.path);
    const indent = depth * 14;
    return /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)(
        "button",
        {
          type: "button",
          className: "domain-tree__node",
          style: { paddingLeft: indent + 6 },
          onClick: () => toggle(node.path),
          title: isCollapsed ? "\u0420\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C" : "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(MIcon, { name: isCollapsed ? "chevron_right" : "expand_more", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(MIcon, { name: isCollapsed ? "folder" : "folder_open", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("code", { className: "domain-tree__segment", children: node.label }),
            /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("span", { className: "domain-tree__count", children: node.count })
          ]
        }
      ),
      !isCollapsed && /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)(import_jsx_runtime21.Fragment, { children: [
        node.children.map((ch) => renderNode(ch, depth + 1)),
        node.domains.map((d) => {
          const n = byId.get(d.domainId.toLowerCase());
          return n ? leaf(n, indent + 20) : null;
        })
      ] })
    ] }, node.path);
  };
  if (domainNodes.length === 0)
    return null;
  return /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Section2, { id: "domains", title: "\u0414\u043E\u043C\u0435\u043D\u044B", icon: "folder", badge: domainNodes.length, children: /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { className: "dnav", children: [
    /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { className: "dnav__search", children: [
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(MIcon, { name: "search", size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(
        "input",
        {
          type: "text",
          placeholder: "\u041F\u043E\u0438\u0441\u043A \u0434\u043E\u043C\u0435\u043D\u0430\u2026",
          value: query,
          onChange: (e) => setQuery(e.target.value),
          spellCheck: false
        }
      ),
      query && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("button", { className: "dnav__search-clear", onClick: () => setQuery(""), title: "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C", children: "\u2715" })
    ] }),
    q ? /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { className: "dnav__results", children: [
      filtered.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { className: "rank-empty", children: "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" }),
      filtered.map((n) => leaf(n, 6))
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)(import_jsx_runtime21.Fragment, { children: [
      recent.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { className: "dnav__recent", children: [
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { className: "dnav__label", children: "\u041D\u0435\u0434\u0430\u0432\u043D\u0438\u0435" }),
        recent.map((n) => leaf(n, 6))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { className: "dnav__label", children: "\u0412\u0441\u0435 \u0434\u043E\u043C\u0435\u043D\u044B" }),
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { className: "dnav-tree", children: tree.map((n) => renderNode(n, 0)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)(
      "button",
      {
        type: "button",
        className: "dnav__open-list",
        onClick: () => useGraphStore.getState().setViewMode("list"),
        title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043F\u043E\u043B\u043D\u044B\u0439 \u0441\u043F\u0438\u0441\u043E\u043A \u0434\u043E\u043C\u0435\u043D\u043E\u0432 \u0441 \u0444\u0438\u043B\u044C\u0442\u0440\u0430\u043C\u0438",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(MIcon, { name: "table_rows", size: "sm" }),
          "\u0421\u043F\u0438\u0441\u043E\u043A \u0434\u043E\u043C\u0435\u043D\u043E\u0432"
        ]
      }
    )
  ] }) });
}
var import_react32, import_jsx_runtime21;
var init_DomainNavSection = __esm({
  "src/web/components/layout/sections/DomainNavSection.tsx"() {
    "use strict";
    import_react32 = __toESM(require_react());
    init_useGraphStore();
    init_useNavigation();
    init_MIcon();
    init_Section();
    init_domain_tree();
    import_jsx_runtime21 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/SidebarMenu.tsx
function SidebarMenu({
  sections,
  onCollapseAll,
  onExpandAll,
  onExportStats,
  onClose
}) {
  const hidden = useGraphStore((s) => s.hiddenSidebarSections);
  const toggleHidden = useGraphStore((s) => s.toggleHiddenSidebarSection);
  const focusMode = useGraphStore((s) => s.sidebarFocusMode);
  const applyPreset = (preset) => {
    const st = useGraphStore.getState();
    const known = sections.map((s) => s.id);
    const order = preset.hideRest ? [...preset.order, ...known.filter((id) => !preset.order.includes(id))] : preset.order;
    st.setSidebarSectionOrder(order);
    for (const id of known) {
      const shouldHide = preset.hideRest && !preset.order.includes(id);
      if (shouldHide !== st.hiddenSidebarSections.has(id))
        st.toggleHiddenSidebarSection(id);
    }
    if (preset.hideRest)
      st.setSidebarFocusMode(false);
    onClose();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { className: "menu", style: { padding: 6 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "menu__label", children: "\u041F\u0440\u0435\u0441\u0435\u0442" }),
    PRESETS.map((p) => /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)(
      "button",
      {
        className: "menu__item",
        onClick: () => applyPreset(p),
        title: p.hideRest ? "\u0422\u043E\u043B\u044C\u043A\u043E \u0434\u043E\u043C\u0435\u043D\u044B, \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B \u0438 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435" : "\u041F\u043E\u0440\u044F\u0434\u043E\u043A \u0441\u0435\u043A\u0446\u0438\u0439: " + p.label.toLowerCase(),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(MIcon, { name: p.icon, size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__text", children: p.label })
        ]
      },
      p.id
    )),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("label", { className: "menu__checkbox", children: [
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
        "input",
        {
          type: "checkbox",
          checked: focusMode,
          onChange: () => useGraphStore.getState().setSidebarFocusMode(!focusMode)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__check" }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(MIcon, { name: "center_focus_strong", size: "sm", className: "menu__icon" }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__text", children: "\u0424\u043E\u043A\u0443\u0441-\u0440\u0435\u0436\u0438\u043C" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "menu__label", children: "\u0421\u0435\u043A\u0446\u0438\u0438" }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)(
      "button",
      {
        className: "menu__item",
        onClick: () => {
          onCollapseAll();
          onClose();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(MIcon, { name: "unfold_less", size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__text", children: "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C \u0432\u0441\u0435" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)(
      "button",
      {
        className: "menu__item",
        onClick: () => {
          onExpandAll();
          onClose();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(MIcon, { name: "unfold_more", size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__text", children: "\u0420\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C \u0432\u0441\u0435" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "menu__label", children: "\u041F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C \u0441\u0435\u043A\u0446\u0438\u0438" }),
    sections.map((s) => {
      const isHidden = hidden.has(s.id);
      return /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("label", { className: "menu__checkbox", children: [
        /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
          "input",
          {
            type: "checkbox",
            checked: !isHidden,
            onChange: () => toggleHidden(s.id)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__check" }),
        /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(MIcon, { name: s.icon, size: "sm", className: "menu__icon" }),
        /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__text", children: s.title })
      ] }, s.id);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "menu__divider" }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)(
      "button",
      {
        className: "menu__item",
        onClick: () => {
          onExportStats();
          onClose();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(MIcon, { name: "download", size: "sm" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "menu__text", children: "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0438 (MD)" })
        ]
      }
    )
  ] });
}
var import_jsx_runtime22, PRESETS;
var init_SidebarMenu = __esm({
  "src/web/components/layout/SidebarMenu.tsx"() {
    "use strict";
    init_useGraphStore();
    init_MIcon();
    import_jsx_runtime22 = __toESM(require_jsx_runtime());
    PRESETS = [
      {
        id: "analyst",
        label: "\u0410\u043D\u0430\u043B\u0438\u0442\u0438\u043A",
        icon: "monitor_heart",
        order: [
          "project-health",
          "problems",
          "ratings",
          "activity",
          "clouds",
          "domains",
          "favorites",
          "my-todos",
          "news",
          "legend"
        ],
        hideRest: false
      },
      {
        id: "navigator",
        label: "\u041D\u0430\u0432\u0438\u0433\u0430\u0442\u043E\u0440",
        icon: "explore",
        order: [
          "domains",
          "favorites",
          "problems",
          "project-health",
          "my-todos",
          "news",
          "ratings",
          "activity",
          "clouds",
          "legend"
        ],
        hideRest: false
      },
      {
        id: "minimal",
        label: "\u041C\u0438\u043D\u0438\u043C\u0443\u043C",
        icon: "crop_free",
        order: ["domains", "problems", "favorites"],
        hideRest: true
      }
    ];
  }
});

// src/web/components/annotations/AnnotationsPanel.tsx
function formatTarget(a) {
  const t = a.target;
  if (t.startsWith("domain:")) {
    return t.slice("domain:".length);
  }
  if (t.startsWith("line:")) {
    const m = t.match(/:(\d+)$/);
    const line = m ? m[1] : "?";
    return `${a.domainId} :${line}`;
  }
  if (t.startsWith("edge:")) {
    return `${a.domainId} \xB7 \u0441\u0432\u044F\u0437\u044C`;
  }
  if (t.startsWith("entity:") || t.startsWith("attr:")) {
    const rest = t.slice(t.indexOf(":") + 1);
    return `${a.domainId} \xB7 ${rest}`;
  }
  return t;
}
function AnnotationsPanel({ domainId }) {
  const [all, setAll] = (0, import_react33.useState)([]);
  const [loading, setLoading] = (0, import_react33.useState)(true);
  (0, import_react33.useEffect)(() => {
    let cancelled = false;
    const load = () => {
      annotationsStore.list().then((list) => {
        if (cancelled)
          return;
        const filtered = list.filter((a) => {
          if (a.resolvedAt)
            return false;
          if (domainId && a.domainId !== domainId)
            return false;
          return true;
        });
        setAll(filtered);
        setLoading(false);
      }).catch(() => {
        if (!cancelled)
          setLoading(false);
      });
    };
    setLoading(true);
    load();
    const unsub = annotationsStore.subscribe(load);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [domainId]);
  if (loading)
    return null;
  if (all.length === 0)
    return null;
  return /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "annotations-panel", children: [
    /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "annotations-panel__title", children: [
      /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(MIcon, { name: "push_pin", size: "sm" }),
      "\u0417\u0430\u043C\u0435\u0442\u043A\u0438 (",
      all.length,
      ")"
    ] }),
    all.map((a) => /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)(
      "div",
      {
        className: "annotations-panel__item annotations-panel__item--" + (a.color || "yellow"),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("code", { children: formatTarget(a) }),
          /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { children: a.text })
        ]
      },
      a.id
    ))
  ] });
}
var import_react33, import_jsx_runtime23;
var init_AnnotationsPanel = __esm({
  "src/web/components/annotations/AnnotationsPanel.tsx"() {
    "use strict";
    import_react33 = __toESM(require_react());
    init_annotations();
    init_MIcon();
    import_jsx_runtime23 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/Sidebar.tsx
function Sidebar(props) {
  const stats = useSidebarStats(props.healthMap);
  const viewMode = useGraphStore((s) => s.viewMode);
  const validationResults = useGraphStore((s) => s.validationResults);
  const nodes = useGraphStore((s) => s.nodes);
  const sidebarCollapsed = useGraphStore((s) => s.sidebarCollapsed);
  const sidebarCompact = useGraphStore((s) => s.sidebarCompact);
  const sidebarWidth = useGraphStore((s) => s.sidebarWidth);
  const setSidebarWidth = useGraphStore((s) => s.setSidebarWidth);
  const hidden = useGraphStore((s) => s.hiddenSidebarSections);
  const collapsedSections = useGraphStore((s) => s.collapsedSections);
  const setCollapsedSections = useGraphStore((s) => s.setCollapsedSections);
  const sectionOrder = useGraphStore((s) => s.sidebarSectionOrder);
  const focusMode = useGraphStore((s) => s.sidebarFocusMode);
  const { index } = useModelIndex();
  const { goto } = useNavigation();
  const [searchOpen, setSearchOpen] = (0, import_react34.useState)(false);
  const [searchQuery, setSearchQuery] = (0, import_react34.useState)("");
  const [searchMode, setSearchMode] = (0, import_react34.useState)("model");
  const [resizing, setResizing] = (0, import_react34.useState)(false);
  const [todoCount, setTodoCount] = (0, import_react34.useState)(0);
  const searchInputRef = (0, import_react34.useRef)(null);
  const asideRef = (0, import_react34.useRef)(null);
  (0, import_react34.useEffect)(() => {
    let alive = true;
    const load = () => {
      annotationsStore.list().then((a) => {
        if (alive)
          setTodoCount(a.length);
      }).catch(() => {
      });
    };
    load();
    const unsub = annotationsStore.subscribe(load);
    return () => {
      alive = false;
      unsub();
    };
  }, []);
  const allSections = (0, import_react34.useMemo)(
    () => sectionOrder.filter((id) => SECTION_META[id]).map((id) => ({ id, ...SECTION_META[id] })),
    [sectionOrder]
  );
  const problemDomains = (0, import_react34.useMemo)(() => {
    if (!validationResults)
      return [];
    const result = [];
    nodes.forEach((n) => {
      const v = validationResults.get(n.data.domainId);
      if (v && v.status === "invalid") {
        result.push({ node: n, count: (v.diagnostics || []).length });
      }
    });
    return result.sort((a, b) => b.count - a.count).slice(0, 5);
  }, [nodes, validationResults]);
  const brokenRefsDomains = (0, import_react34.useMemo)(() => {
    const result = [];
    const domainIds = /* @__PURE__ */ new Set();
    nodes.forEach((n) => {
      if (n.data.nodeType === "domain")
        domainIds.add(n.data.domainId.toLowerCase());
    });
    nodes.forEach((n) => {
      if (n.data.nodeType !== "domain")
        return;
      const refs = n.data.fqidRefs || [];
      const broken = refs.filter(
        (r) => !domainIds.has((r.targetDomainId || "").toLowerCase())
      );
      if (broken.length > 0)
        result.push({ node: n, count: broken.length });
    });
    return result.sort((a, b) => b.count - a.count).slice(0, 5);
  }, [nodes]);
  const totalEntities = (0, import_react34.useMemo)(
    () => nodes.filter((n) => n.data.nodeType === "domain").reduce((s, n) => s + (n.data.entitiesCount || 0), 0),
    [nodes]
  );
  const schemaBrokenRefs = index?.stats.unknownReferences.length ?? 0;
  const totalProblems = stats.counts.missing + stats.counts.broken + problemDomains.length + props.cyclesCount + schemaBrokenRefs;
  const hasProblems = totalProblems > 0 || stats.isolatedCount > 0;
  const hasNews = !!props.cacheDiff;
  const q = searchQuery.trim().toLowerCase();
  const modelSearchActive = searchOpen && !!q && searchMode === "model";
  const sectionSearchActive = searchOpen && !!q && searchMode === "sections";
  const hits = (0, import_react34.useMemo)(
    () => modelSearchActive ? searchSidebarModel(searchQuery, nodes, index?.entitiesByFqid) : null,
    [modelSearchActive, searchQuery, nodes, index]
  );
  const matches = (0, import_react34.useCallback)(
    (title) => !q || title.toLowerCase().includes(q),
    [q]
  );
  (0, import_react34.useEffect)(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setSearchQuery("");
    }
  }, [searchOpen]);
  (0, import_react34.useEffect)(() => {
    const handler = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey)
        return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable || t.closest(".monaco-editor"))) {
        return;
      }
      e.preventDefault();
      setSearchMode("model");
      setSearchOpen(true);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const showSection = (0, import_react34.useCallback)((id) => {
    const st = useGraphStore.getState();
    if (st.hiddenSidebarSections.has(id))
      st.toggleHiddenSidebarSection(id);
    if (st.collapsedSections.has(id))
      st.toggleCollapsedSection(id, true);
    requestAnimationFrame(() => {
      asideRef.current?.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);
  const startResize = (e) => {
    e.preventDefault();
    setResizing(true);
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev) => {
      const delta = ev.clientX - startX;
      setSidebarWidth(startW + delta);
    };
    const onUp = () => {
      setResizing(false);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };
  const collapseAll = (0, import_react34.useCallback)(() => {
    setCollapsedSections(new Set(allSections.map((s) => s.id)));
  }, [allSections, setCollapsedSections]);
  const expandAll = (0, import_react34.useCallback)(() => {
    setCollapsedSections(/* @__PURE__ */ new Set());
  }, [setCollapsedSections]);
  const applyTag = (0, import_react34.useCallback)(
    (tag) => {
      const st = useGraphStore.getState();
      if (st.viewMode === "list") {
        st.setListSearchQuery(st.listSearchQuery === tag ? "" : tag);
      } else {
        st.toggleTagFilter(tag);
      }
    },
    []
  );
  const openEntity = (0, import_react34.useCallback)((fqid) => {
    const st = useGraphStore.getState();
    st.setEntityCatalogInitialFqid(fqid);
    st.setEntityCatalogOpen(true);
  }, []);
  const renderSection = (id) => {
    if (hidden.has(id))
      return null;
    if (focusMode && !FOCUS_SECTIONS.has(id))
      return null;
    if (sectionSearchActive && !matches(SECTION_META[id]?.title || ""))
      return null;
    switch (id) {
      case "domains":
        return /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(DomainNavSection, {});
      case "project-health":
        return /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(ProjectHealthSection, {});
      case "my-todos":
        return /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(Section2, { id: "my-todos", title: "\u041C\u043E\u0438 TODO", icon: "push_pin", badge: todoCount, children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(AnnotationsPanel, {}) });
      case "problems":
        return hasProblems ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          ProblemsSection,
          {
            isolatedCount: stats.isolatedCount,
            cyclesCount: props.cyclesCount,
            problemDomains,
            brokenRefsDomains,
            totalProblems
          }
        ) : null;
      case "activity":
        return /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(ActivitySection, {});
      case "ratings":
        return /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          RatingsSection,
          {
            topConnected: stats.topConnected,
            worstHealth: stats.worstHealth,
            brokenRefsDomains,
            compact: sidebarCompact
          }
        );
      case "clouds":
        return stats.namespaces.length > 0 || stats.tagCloud.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          CloudsSection,
          {
            namespaces: stats.namespaces,
            tagCloud: stats.tagCloud
          }
        ) : null;
      case "favorites":
        return /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(FavoritesSection, {});
      case "news":
        return hasNews ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(NewsSection, { cacheDiff: props.cacheDiff }) : null;
      case "legend":
        return viewMode === "graph" ? /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(LegendSection, {}) : null;
      default:
        return null;
    }
  };
  if (sidebarCollapsed) {
    return /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("aside", { className: "sidebar sidebar--collapsed", children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
      "button",
      {
        className: "sidebar__expand",
        onClick: () => useGraphStore.getState().setSidebarCollapsed(false),
        title: "\u0420\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C \u043F\u0430\u043D\u0435\u043B\u044C",
        children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "chevron_right" })
      }
    ) });
  }
  const nothingFound = modelSearchActive && hits && hits.domains.length === 0 && hits.entities.length === 0 && hits.tags.length === 0;
  const sectionSearchEmpty = sectionSearchActive && !allSections.some((s) => matches(s.title));
  return /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)(
    "aside",
    {
      ref: asideRef,
      className: "sidebar" + (sidebarCompact ? " sidebar--compact" : "") + (resizing ? " sidebar--resizing" : "") + (focusMode ? " sidebar--focus" : ""),
      style: { width: sidebarWidth },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar__header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "sidebar__logo", children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "hub" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { style: { flex: 1, minWidth: 0 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "sidebar__title", children: "Domains" }),
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "sidebar__subtitle", children: "Analyzer" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            "button",
            {
              className: "sidebar__icon-btn" + (searchOpen ? " active" : ""),
              onClick: () => setSearchOpen(!searchOpen),
              title: searchOpen ? "\u0421\u043A\u0440\u044B\u0442\u044C \u043F\u043E\u0438\u0441\u043A" : "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u043C\u043E\u0434\u0435\u043B\u0438 (/)",
              children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: searchOpen ? "close" : "search", size: "sm" })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            "button",
            {
              className: "sidebar__icon-btn" + (focusMode ? " active" : ""),
              onClick: () => useGraphStore.getState().setSidebarFocusMode(!focusMode),
              title: focusMode ? "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0444\u043E\u043A\u0443\u0441-\u0440\u0435\u0436\u0438\u043C" : "\u0424\u043E\u043A\u0443\u0441-\u0440\u0435\u0436\u0438\u043C: \u0442\u043E\u043B\u044C\u043A\u043E \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B \u0438 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435",
              children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "center_focus_strong", size: "sm" })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            Popover,
            {
              width: 260,
              align: "right",
              trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
                "button",
                {
                  className: "sidebar__icon-btn" + (open ? " active" : ""),
                  title: "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0441\u0435\u043A\u0446\u0438\u0439",
                  children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "more_horiz", size: "sm" })
                }
              ),
              children: (close) => /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
                SidebarMenu,
                {
                  sections: allSections,
                  onCollapseAll: collapseAll,
                  onExpandAll: expandAll,
                  onExportStats: props.onExportStats,
                  onClose: close
                }
              )
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            "button",
            {
              className: "sidebar__icon-btn",
              onClick: () => useGraphStore.getState().setSidebarCollapsed(true),
              title: "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C \u043F\u0430\u043D\u0435\u043B\u044C",
              children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "chevron_left", size: "sm" })
            }
          )
        ] }),
        searchOpen && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar__search", children: [
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "search", size: "sm" }),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            "input",
            {
              ref: searchInputRef,
              type: "text",
              placeholder: searchMode === "model" ? "\u0414\u043E\u043C\u0435\u043D\u044B, \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0438, \u0442\u0435\u0433\u0438\u2026" : "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u0441\u0435\u043A\u0446\u0438\u044F\u043C\u2026",
              value: searchQuery,
              onChange: (e) => setSearchQuery(e.target.value),
              spellCheck: false
            }
          ),
          searchQuery && /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            "button",
            {
              className: "sidebar__search-clear",
              onClick: () => setSearchQuery(""),
              title: "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C",
              children: "\u2715"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            "button",
            {
              className: "sidebar__search-mode",
              onClick: () => setSearchMode(
                (m) => m === "model" ? "sections" : "model"
              ),
              title: searchMode === "model" ? "\u041F\u0435\u0440\u0435\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u043D\u0430 \u043F\u043E\u0438\u0441\u043A \u043F\u043E \u0441\u0435\u043A\u0446\u0438\u044F\u043C" : "\u041F\u0435\u0440\u0435\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u043D\u0430 \u043F\u043E\u0438\u0441\u043A \u043F\u043E \u043C\u043E\u0434\u0435\u043B\u0438",
              children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
                MIcon,
                {
                  name: searchMode === "model" ? "hub" : "view_list",
                  size: "sm"
                }
              )
            }
          )
        ] }),
        !modelSearchActive && !sectionSearchActive && !focusMode && /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          StickyKpiHeader,
          {
            counts: stats.counts,
            entitiesCount: totalEntities,
            problemDomainsCount: problemDomains.length,
            cyclesCount: props.cyclesCount,
            schemaBrokenRefsCount: schemaBrokenRefs,
            onShowProblems: () => showSection("problems"),
            onShowFavorites: () => showSection("favorites")
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar__body", children: [
          focusMode && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar__focus-hint", children: [
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "center_focus_strong", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("span", { children: "\u0424\u043E\u043A\u0443\u0441: \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B \u0438 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435" }),
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
              "button",
              {
                onClick: () => useGraphStore.getState().setSidebarFocusMode(false),
                children: "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C"
              }
            )
          ] }),
          modelSearchActive && hits && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar-results", children: [
            hits.domains.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar-results__group", children: [
              /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar-results__title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "folder", size: "sm" }),
                " \u0414\u043E\u043C\u0435\u043D\u044B"
              ] }),
              hits.domains.map((d) => /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)(
                "button",
                {
                  className: "sidebar-results__item",
                  onClick: () => goto(d.domainId),
                  title: d.name || d.domainId,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("span", { className: "sidebar-results__label", children: d.domainId }),
                    d.name && /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("span", { className: "sidebar-results__sub", children: d.name })
                  ]
                },
                d.nodeId
              ))
            ] }),
            hits.entities.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar-results__group", children: [
              /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar-results__title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "data_object", size: "sm" }),
                " \u0421\u0443\u0449\u043D\u043E\u0441\u0442\u0438"
              ] }),
              hits.entities.map((e) => /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)(
                "button",
                {
                  className: "sidebar-results__item",
                  onClick: () => openEntity(e.fqid),
                  title: e.fqid,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("span", { className: "sidebar-results__label", children: e.entityId }),
                    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("span", { className: "sidebar-results__sub", children: e.domainId })
                  ]
                },
                e.fqid
              ))
            ] }),
            hits.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar-results__group", children: [
              /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar-results__title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "label", size: "sm" }),
                " \u0422\u0435\u0433\u0438"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: "tag-cloud", children: hits.tags.map((t) => /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)(
                "button",
                {
                  className: "tag",
                  onClick: () => applyTag(t.tag),
                  title: "\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u0444\u0438\u043B\u044C\u0442\u0440 \u043F\u043E \u0442\u0435\u0433\u0443",
                  children: [
                    t.tag,
                    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("span", { className: "tag__count", children: t.count })
                  ]
                },
                t.tag
              )) })
            ] }),
            nothingFound && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar__empty-search", children: [
              /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "search_off", size: "lg" }),
              /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { children: "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" }),
              /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
                "button",
                {
                  className: "btn btn--small",
                  onClick: () => setSearchQuery(""),
                  children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u043F\u043E\u0438\u0441\u043A"
                }
              )
            ] })
          ] }),
          !modelSearchActive && sectionOrder.map((id) => /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(import_react34.default.Fragment, { children: renderSection(id) }, id)),
          sectionSearchEmpty && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar__empty-search", children: [
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "search_off", size: "lg" }),
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { children: "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" }),
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
              "button",
              {
                className: "btn btn--small",
                onClick: () => setSearchQuery(""),
                children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u043F\u043E\u0438\u0441\u043A"
              }
            )
          ] }),
          hidden.size > 0 && !q && !focusMode && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("div", { className: "sidebar__hidden-hint", children: [
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "visibility_off", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("span", { children: [
              hidden.size,
              " ",
              hidden.size === 1 ? "\u0441\u0435\u043A\u0446\u0438\u044F \u0441\u043A\u0440\u044B\u0442\u0430" : "\u0441\u0435\u043A\u0446\u0438\u0438 \u0441\u043A\u0440\u044B\u0442\u043E"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
              "button",
              {
                className: "sidebar__hidden-hint__show",
                onClick: () => {
                  const st = useGraphStore.getState();
                  for (const id of Array.from(
                    st.hiddenSidebarSections
                  )) {
                    st.toggleHiddenSidebarSection(id);
                  }
                },
                children: "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432\u0441\u0435"
              }
            )
          ] }),
          collapsedSections.size === 0 && !q && !focusMode && /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
            "button",
            {
              className: "sidebar__collapse-all-float",
              onClick: collapseAll,
              title: "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C \u0432\u0441\u0435 \u0441\u0435\u043A\u0446\u0438\u0438",
              children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(MIcon, { name: "unfold_less", size: "sm" })
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(
          "div",
          {
            className: "sidebar__resizer" + (resizing ? " sidebar__resizer--active" : ""),
            onMouseDown: startResize,
            title: "\u041F\u043E\u0442\u044F\u043D\u0443\u0442\u044C, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0448\u0438\u0440\u0438\u043D\u0443"
          }
        )
      ]
    }
  );
}
var import_react34, import_jsx_runtime24, SECTION_META, FOCUS_SECTIONS;
var init_Sidebar = __esm({
  "src/web/components/layout/Sidebar.tsx"() {
    "use strict";
    import_react34 = __toESM(require_react());
    init_useGraphStore();
    init_useSidebarStats();
    init_useModelIndex();
    init_useNavigation();
    init_sidebar_search();
    init_annotations();
    init_MIcon();
    init_Popover();
    init_StickyKpiHeader();
    init_RatingsSection();
    init_CloudsSection();
    init_FavoritesSection();
    init_ProjectHealthSection();
    init_ProblemsSection();
    init_ActivitySection();
    init_NewsSection();
    init_LegendSection();
    init_DomainNavSection();
    init_SidebarMenu();
    init_AnnotationsPanel();
    init_Section();
    import_jsx_runtime24 = __toESM(require_jsx_runtime());
    SECTION_META = {
      domains: { title: "\u0414\u043E\u043C\u0435\u043D\u044B", icon: "folder" },
      "project-health": { title: "\u0417\u0434\u043E\u0440\u043E\u0432\u044C\u0435 \u043C\u043E\u0434\u0435\u043B\u0438", icon: "monitor_heart" },
      "my-todos": { title: "\u041C\u043E\u0438 TODO", icon: "push_pin" },
      problems: { title: "\u041F\u0440\u043E\u0431\u043B\u0435\u043C\u044B", icon: "warning" },
      activity: { title: "\u0410\u043A\u0442\u0438\u0432\u043D\u043E\u0441\u0442\u044C", icon: "trending_up" },
      ratings: { title: "\u0422\u0440\u0435\u0431\u0443\u044E\u0442 \u0432\u043D\u0438\u043C\u0430\u043D\u0438\u044F", icon: "priority_high" },
      clouds: { title: "\u041E\u0431\u043B\u0430\u043A\u0430", icon: "cloud" },
      favorites: { title: "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435", icon: "star" },
      news: { title: "\u0427\u0442\u043E \u043D\u043E\u0432\u043E\u0433\u043E", icon: "new_releases" },
      legend: { title: "\u041B\u0435\u0433\u0435\u043D\u0434\u0430", icon: "palette" }
    };
    FOCUS_SECTIONS = /* @__PURE__ */ new Set(["problems", "favorites"]);
  }
});

// src/web/components/graph/DomainNode.tsx
function formatAge(iso) {
  if (!iso)
    return null;
  const diffMs = Date.now() - new Date(iso).getTime();
  if (isNaN(diffMs) || diffMs < 0)
    return null;
  const min = Math.floor(diffMs / 6e4);
  if (min < 1)
    return "now";
  if (min < 60)
    return min + "m";
  const h = Math.floor(min / 60);
  if (h < 24)
    return h + "h";
  const d = Math.floor(h / 24);
  if (d < 30)
    return d + "d";
  if (d < 365)
    return Math.floor(d / 30) + "mo";
  return Math.floor(d / 365) + "y";
}
function healthClass(score) {
  return score >= 80 ? "good" : score >= 50 ? "mid" : "bad";
}
function DomainNodeImpl({ data, selected }) {
  const isDisabled = data.status === "DISABLED";
  const isInvalid = data.__invalid === true;
  const hasDraft = data.hasDraft === true;
  const domainIdForFreshness = data.domainId;
  const staleCount = useGraphStore(
    (s) => s.freshnessMap?.get(domainIdForFreshness)
  );
  const healthScore = data.health && typeof data.health === "object" ? data.health.score : data.health;
  const hc = healthScore != null ? healthClass(healthScore) : null;
  if (data.__compact) {
    const cls2 = [
      "rf-compact",
      "rf-compact--" + data.nodeType,
      selected ? "rf-compact--selected" : "",
      isDisabled ? "rf-compact--disabled" : "",
      isInvalid ? "rf-compact--invalid" : ""
    ].filter(Boolean).join(" ");
    const initial = (data.domainId || "?").charAt(0).toUpperCase();
    const style = {};
    if (data.__heatColor) {
      style.background = data.__heatColor;
      style.borderColor = data.__heatColor;
      style.color = "#ffffff";
    }
    return /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)(import_jsx_runtime25.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(Handle$1, { type: "target", position: Position.Left, className: "rf-handle" }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("div", { className: cls2, style, children: [
        initial,
        isInvalid && /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: "rf-compact__dot rf-compact__dot--err" }),
        isDisabled && /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: "rf-compact__dot rf-compact__dot--off" }),
        hasDraft && !isInvalid && !isDisabled && /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: "rf-compact__dot rf-compact__dot--draft" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(Handle$1, { type: "source", position: Position.Right, className: "rf-handle" })
    ] });
  }
  const cls = ["rf-node", "rf-node--" + data.nodeType];
  if (selected)
    cls.push("rf-node--selected");
  if (data.dimmed)
    cls.push("rf-node--dimmed");
  if (data.__inPath)
    cls.push("rf-node--path");
  if (data.__isPathEndpoint)
    cls.push("rf-node--path-endpoint");
  if (data.__failed)
    cls.push("rf-node--failed");
  if (data.__pendingFail)
    cls.push("rf-node--pending-fail");
  if (data.__failureRoot)
    cls.push("rf-node--failure-root");
  if (data.__selectedHighlight)
    cls.push("rf-node--selected-soft");
  if (isDisabled)
    cls.push("rf-node--disabled");
  const icon = data.nodeType === "domain" ? "\u25CF" : data.nodeType === "missing" ? "\u25B2" : "\u2715";
  const nodeStyle = {};
  if (data.__heatColor) {
    nodeStyle.background = data.__heatColor;
    nodeStyle.borderColor = data.__heatColor;
    nodeStyle.color = "#ffffff";
  }
  const onHealthEnter = (e) => {
    if (!data.__tooltipsEnabled)
      return;
    e.stopPropagation();
    const items = (data.healthBreakdown || []).map(
      (b) => `<div style="margin:3px 0;display:flex;justify-content:space-between;gap:12px;"><span>${escapeHtml2(b.reason)}</span><span style="color:${b.delta < 0 ? "#ef4444" : "#10b981"};font-weight:700;">${b.delta > 0 ? "+" + b.delta : b.delta}</span></div>`
    ).join("");
    const html = `<div style="padding:8px 10px;"><div style="font-weight:700;margin-bottom:6px;">Health score: ${healthScore}/100</div>` + (items || `<div style="color:#64748b;">\u0412\u0441\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u0438 \u0432 \u043D\u043E\u0440\u043C\u0435</div>`) + `</div>`;
    window.__healthTooltip = { html, x: e.clientX, y: e.clientY };
    document.dispatchEvent(new CustomEvent("show-health-tooltip"));
  };
  const onHealthLeave = () => {
    document.dispatchEvent(new CustomEvent("hide-health-tooltip"));
  };
  const entitiesBadge = data.entitiesCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: "rf-node__badge rf-node__badge--count", children: data.entitiesCount }) : null;
  let healthBadge = null;
  if (healthScore != null && data.nodeType === "domain" && !data.__heatColor) {
    healthBadge = /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
      "span",
      {
        className: "rf-node__health rf-node__health--" + hc,
        onMouseEnter: onHealthEnter,
        onMouseLeave: onHealthLeave,
        style: { cursor: "help" },
        children: healthScore
      }
    );
  }
  const validationBadge = data.__validationStatus === "invalid" && data.__validationCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { className: "rf-node__issues", children: [
    "\u26A0",
    data.__validationCount
  ] }) : null;
  const metaItems = [];
  if (data.version) {
    metaItems.push(
      /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { className: "rf-node__meta-item rf-node__meta-item--version", children: [
        "v",
        data.version
      ] }, "v")
    );
  }
  if (hasDraft) {
    metaItems.push(
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: "rf-node__meta-item rf-node__meta-item--draft", children: "\u270E \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A" }, "draft")
    );
  }
  if (isDisabled) {
    metaItems.push(
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: "rf-node__meta-item rf-node__meta-item--off", children: "OFF" }, "off")
    );
  }
  const age = formatAge(data.updatedAt);
  if (age) {
    metaItems.push(
      /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { className: "rf-node__meta-item rf-node__meta-item--age", children: [
        "\u{1F552} ",
        age
      ] }, "age")
    );
  }
  if (data.tags && data.tags.length > 0) {
    metaItems.push(
      /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { className: "rf-node__meta-item rf-node__meta-item--tags", children: [
        data.tags.slice(0, 3).map((_, i) => /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: "rf-node__tag-dot" }, i)),
        data.tags.length > 3 && /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { className: "rf-node__tag-more", children: [
          "+",
          data.tags.length - 3
        ] })
      ] }, "tags")
    );
  }
  return /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)(import_jsx_runtime25.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(Handle$1, { type: "target", position: Position.Left, className: "rf-handle" }),
    /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("div", { className: cls.join(" "), style: nodeStyle, children: [
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("div", { className: "rf-node__icon", children: icon }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("div", { className: "rf-node__content", children: [
        /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("div", { className: "rf-node__id-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
            "span",
            {
              className: "rf-node__id" + (isInvalid ? " rf-node__id--invalid" : ""),
              children: data.domainId
            }
          ),
          entitiesBadge,
          healthBadge,
          validationBadge,
          staleCount != null && staleCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)(
            "span",
            {
              className: "rf-node__stale",
              title: `${staleCount} \u0441\u0441\u044B\u043B\u043E\u043A \u0438\u0437 \u0434\u0440\u0443\u0433\u0438\u0445 \u0434\u043E\u043C\u0435\u043D\u043E\u0432 \u0443\u0441\u0442\u0430\u0440\u0435\u043B\u0438 \u2014 target \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F`,
              children: [
                "\u21BB ",
                staleCount
              ]
            }
          ),
          data.__topoLevel != null && /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { className: "topo-badge", children: [
            "L",
            data.__topoLevel
          ] })
        ] }),
        data.label && data.label !== data.domainId && /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("div", { className: "rf-node__name", children: data.label }),
        metaItems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("div", { className: "rf-node__meta-row", children: metaItems })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(Handle$1, { type: "source", position: Position.Right, className: "rf-handle" })
  ] });
}
function escapeHtml2(s) {
  if (s === null || s === void 0)
    return "";
  return String(s).replace(/[&<>"']/g, (c) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return map[c];
  });
}
var import_react35, import_jsx_runtime25, DomainNode;
var init_DomainNode = __esm({
  "src/web/components/graph/DomainNode.tsx"() {
    "use strict";
    import_react35 = __toESM(require_react());
    init_esm();
    init_useGraphStore();
    import_jsx_runtime25 = __toESM(require_jsx_runtime());
    DomainNode = import_react35.default.memo(DomainNodeImpl);
  }
});

// src/web/components/graph/GroupsOverlay.tsx
function GroupsOverlay({ boxes }) {
  const svgRef = (0, import_react36.useRef)(null);
  const viewport = useViewport();
  (0, import_react36.useEffect)(() => {
    const svg = svgRef.current;
    if (!svg)
      return;
    svg.style.transform = `translate(${viewport.x}px,${viewport.y}px) scale(${viewport.zoom})`;
  }, [viewport.x, viewport.y, viewport.zoom]);
  if (!boxes || boxes.length === 0)
    return null;
  return /* @__PURE__ */ (0, import_jsx_runtime26.jsx)(
    "svg",
    {
      ref: svgRef,
      className: "groups-overlay",
      style: {
        position: "absolute",
        top: 0,
        left: 0,
        width: 1,
        height: 1,
        overflow: "visible",
        pointerEvents: "none",
        transformOrigin: "0 0",
        willChange: "transform"
      },
      children: boxes.map((b) => /* @__PURE__ */ (0, import_jsx_runtime26.jsxs)("g", { transform: `translate(${b.x},${b.y})`, children: [
        /* @__PURE__ */ (0, import_jsx_runtime26.jsx)(
          "rect",
          {
            width: b.w,
            height: b.h,
            rx: 12,
            fill: "rgba(99,102,241,0.05)",
            stroke: "rgba(99,102,241,0.4)",
            strokeDasharray: "6 4",
            strokeWidth: 1.5
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime26.jsxs)(
          "text",
          {
            x: 14,
            y: 22,
            fill: "var(--accent-hover)",
            fontSize: 13,
            fontWeight: 700,
            fontFamily: "Inter, sans-serif",
            children: [
              b.label,
              " \xB7 ",
              b.count
            ]
          }
        )
      ] }, b.id))
    }
  );
}
var import_react36, import_jsx_runtime26;
var init_GroupsOverlay = __esm({
  "src/web/components/graph/GroupsOverlay.tsx"() {
    "use strict";
    import_react36 = __toESM(require_react());
    init_esm();
    import_jsx_runtime26 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/graph/GraphLegend.tsx
function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}
function GraphLegend() {
  const [collapsed, setCollapsed] = (0, import_react37.useState)(readCollapsed);
  const toggle = (v) => {
    setCollapsed(v);
    try {
      localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0");
    } catch {
    }
  };
  if (collapsed) {
    return /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)(
      "button",
      {
        type: "button",
        className: "graph-legend-toggle",
        onClick: () => toggle(false),
        title: "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043B\u0435\u0433\u0435\u043D\u0434\u0443",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime27.jsx)(MIcon, { name: "legend_toggle", size: "sm" }),
          /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u041B\u0435\u0433\u0435\u043D\u0434\u0430" })
        ]
      }
    );
  }
  return /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend", children: [
    /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__title", children: "\u041B\u0435\u0433\u0435\u043D\u0434\u0430" }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsx)(
        "button",
        {
          type: "button",
          className: "graph-legend__collapse",
          onClick: () => toggle(true),
          title: "\u0421\u043A\u0440\u044B\u0442\u044C (\u0437\u0430\u043F\u043E\u043C\u0438\u043D\u0430\u0435\u0442\u0441\u044F)",
          children: /* @__PURE__ */ (0, import_jsx_runtime27.jsx)(MIcon, { name: "close", size: "sm" })
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("div", { className: "graph-legend__section-title", children: "\u0423\u0437\u043B\u044B" }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__dot", style: { background: "var(--success)" } }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0414\u043E\u043C\u0435\u043D" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__dot", style: { background: "var(--warning)" } }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u041E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__dot", style: { background: "var(--danger)" } }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0411\u0438\u0442\u044B\u0439" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("div", { className: "graph-legend__section-title", children: "\u0421\u0432\u044F\u0437\u0438" }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__line", style: { background: "#6366a1" } }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "Linkage" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__line", style: { background: "#4b7c6c" } }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "FQID-\u0441\u0441\u044B\u043B\u043A\u0430" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("div", { className: "graph-legend__section-title", children: "\u0411\u0435\u0439\u0434\u0436\u0438" }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__badge graph-legend__badge--count", children: "25" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0421\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__badge graph-legend__badge--health-good", children: "87" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "Health score" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__badge graph-legend__badge--health-mid", children: "65" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0422\u0440\u0435\u0431\u0443\u0435\u0442 \u0432\u043D\u0438\u043C\u0430\u043D\u0438\u044F" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__badge graph-legend__badge--health-bad", children: "32" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u041F\u043B\u043E\u0445\u043E\u0435 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__badge graph-legend__badge--warn", children: "\u26A03" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u041F\u0440\u043E\u0431\u043B\u0435\u043C\u044B \u0432\u0430\u043B\u0438\u0434\u0430\u0446\u0438\u0438" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__badge graph-legend__badge--topo", children: "L2" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0423\u0440\u043E\u0432\u0435\u043D\u044C \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("div", { className: "graph-legend__section-title", children: "\u041C\u0435\u0442\u0430" }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__meta-chip", children: "v2.0" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0412\u0435\u0440\u0441\u0438\u044F" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__meta-chip graph-legend__meta-chip--draft", children: "\u270E" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0427\u0435\u0440\u043D\u043E\u0432\u0438\u043A" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__meta-chip graph-legend__meta-chip--off", children: "OFF" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0412\u044B\u043A\u043B\u044E\u0447\u0435\u043D" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime27.jsxs)("div", { className: "graph-legend__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { className: "graph-legend__meta-chip", children: "\u{1F552} 3d" }),
        /* @__PURE__ */ (0, import_jsx_runtime27.jsx)("span", { children: "\u0414\u0430\u0432\u043D\u043E\u0441\u0442\u044C \u043F\u0440\u0430\u0432\u043A\u0438" })
      ] })
    ] })
  ] });
}
var import_react37, import_jsx_runtime27, COLLAPSE_KEY;
var init_GraphLegend = __esm({
  "src/web/components/graph/GraphLegend.tsx"() {
    "use strict";
    import_react37 = __toESM(require_react());
    init_MIcon();
    import_jsx_runtime27 = __toESM(require_jsx_runtime());
    COLLAPSE_KEY = "dg-graph-legend-collapsed";
  }
});

// src/web/components/graph/GraphView.tsx
function GraphView(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(ReactFlowProvider, { children: /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(GraphViewInner, { ...props }) });
}
var import_react38, import_jsx_runtime28, nodeTypes, GraphViewInner;
var init_GraphView = __esm({
  "src/web/components/graph/GraphView.tsx"() {
    "use strict";
    import_react38 = __toESM(require_react());
    init_esm();
    init_useGraphStore();
    init_DomainNode();
    init_GroupsOverlay();
    init_esm();
    init_GraphLegend();
    import_jsx_runtime28 = __toESM(require_jsx_runtime());
    nodeTypes = { domainNode: DomainNode };
    GraphViewInner = import_react38.default.memo(function GraphViewInner2(props) {
      const rf = useReactFlow();
      const setRfInstance = useGraphStore((s) => s.setRfInstance);
      const pendingCenterNodeId = useGraphStore((s) => s.pendingCenterNodeId);
      const [centeredOnce, setCenteredOnce] = (0, import_react38.useState)(false);
      (0, import_react38.useEffect)(() => {
        setRfInstance(rf);
      }, [rf, setRfInstance]);
      (0, import_react38.useEffect)(() => {
        if (!pendingCenterNodeId)
          return;
        const node = props.nodes.find((n) => n.id === pendingCenterNodeId);
        if (!node) {
          useGraphStore.getState().setPendingCenterNodeId(null);
          setCenteredOnce(true);
          try {
            rf.fitView({ padding: 0.2 });
          } catch {
          }
          return;
        }
        const t = setTimeout(() => {
          const st = useGraphStore.getState();
          const w = st.compact ? 42 : 300;
          const h = st.compact ? 42 : 88;
          try {
            rf.setCenter(node.position.x + w / 2, node.position.y + h / 2, {
              zoom: 1.2,
              duration: 500
            });
          } catch {
          }
          st.setPendingCenterNodeId(null);
          setCenteredOnce(true);
        }, 300);
        return () => clearTimeout(t);
      }, [pendingCenterNodeId, props.nodes, rf]);
      const zoomClass = useStore((s) => s.transform[2] < 0.5 ? "hide" : "show");
      (0, import_react38.useEffect)(() => {
        const el = document.querySelector(".graph-container");
        if (!el)
          return;
        el.classList.toggle("hide-labels", zoomClass === "hide");
      }, [zoomClass]);
      (0, import_react38.useEffect)(() => {
        const el = document.querySelector(".graph-container");
        if (!el)
          return;
        el.classList.toggle("perf-mode", !!props.perfMode);
      }, [props.perfMode]);
      const edgeLineMode = useGraphStore((s) => s.edgeLineMode);
      const defaultEdgeOptions = (0, import_react38.useMemo)(
        () => ({
          type: edgeLineMode === "bezier" ? "default" : edgeLineMode,
          animated: false
        }),
        [edgeLineMode]
      );
      return /* @__PURE__ */ (0, import_jsx_runtime28.jsxs)(
        ReactFlow,
        {
          nodes: props.nodes,
          edges: props.edges,
          onNodesChange: props.onNodesChange,
          onEdgesChange: props.onEdgesChange,
          onEdgeClick: props.onEdgeClick,
          nodeTypes,
          onNodeClick: props.onNodeClick,
          onNodeDoubleClick: props.onNodeDoubleClick,
          onNodeContextMenu: props.onNodeContextMenu,
          onNodeMouseEnter: props.onNodeMouseEnter,
          onNodeMouseLeave: props.onNodeMouseLeave,
          onEdgeMouseEnter: props.onEdgeMouseEnter,
          onEdgeMouseLeave: props.onEdgeMouseLeave,
          onPaneClick: props.onPaneClick,
          onPaneContextMenu: props.onPaneContextMenu,
          fitView: !pendingCenterNodeId && !centeredOnce,
          fitViewOptions: { padding: 0.2 },
          minZoom: 0.05,
          maxZoom: 4,
          proOptions: { hideAttribution: true },
          nodesDraggable: true,
          nodesConnectable: false,
          elementsSelectable: true,
          onlyRenderVisibleElements: props.perfMode,
          defaultEdgeOptions,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(Background$1, { variant: BackgroundVariant.Dots, gap: 20, size: 1, color: "var(--graph-dots)" }),
            /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(Controls$1, { position: "bottom-left" }),
            /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(
              MiniMap$1,
              {
                position: "bottom-right",
                nodeColor: (n) => {
                  const t = n.data && n.data.nodeType;
                  if (t === "missing")
                    return "#f59e0b";
                  if (t === "broken")
                    return "#ef4444";
                  return "#10b981";
                },
                maskColor: "rgba(10,14,26,0.7)",
                style: { width: 180, height: 130 }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(Panel, { position: "top-right", style: { margin: 8 }, children: /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(GraphLegend, {}) }),
            props.showGroups && props.clusterBoxes.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime28.jsx)(GroupsOverlay, { boxes: props.clusterBoxes })
          ]
        }
      );
    });
  }
});

// src/web/components/panels/CollapsibleSection.tsx
function CollapsibleSection({
  id,
  title,
  icon,
  count,
  badgeVariant = "default",
  right,
  children
}) {
  const collapsed = useGraphStore((s) => s.collapsedSections.has(id));
  const toggle = useGraphStore((s) => s.toggleCollapsedSection);
  const isOpen = !collapsed;
  return /* @__PURE__ */ (0, import_jsx_runtime29.jsxs)("div", { className: "details__field", children: [
    /* @__PURE__ */ (0, import_jsx_runtime29.jsxs)("div", { className: "details__field-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime29.jsxs)(
        "button",
        {
          className: "details__field-label details__field-label--btn",
          onClick: () => toggle(id, !isOpen),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime29.jsx)(MIcon, { name: isOpen ? "expand_more" : "chevron_right", size: "sm" }),
            icon && /* @__PURE__ */ (0, import_jsx_runtime29.jsx)("span", { className: "details__field-icon", children: /* @__PURE__ */ (0, import_jsx_runtime29.jsx)(MIcon, { name: icon, size: "sm" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime29.jsx)("span", { children: title }),
            count != null && /* @__PURE__ */ (0, import_jsx_runtime29.jsx)(
              "span",
              {
                className: "details__field-count details__field-count--" + badgeVariant,
                children: count
              }
            )
          ]
        }
      ),
      right && /* @__PURE__ */ (0, import_jsx_runtime29.jsx)("div", { className: "details__field-right", children: right })
    ] }),
    isOpen && /* @__PURE__ */ (0, import_jsx_runtime29.jsx)("div", { className: "details__field-body", children })
  ] });
}
var import_jsx_runtime29;
var init_CollapsibleSection = __esm({
  "src/web/components/panels/CollapsibleSection.tsx"() {
    "use strict";
    init_useGraphStore();
    init_MIcon();
    import_jsx_runtime29 = __toESM(require_jsx_runtime());
  }
});

// src/web/lib/model/domain-mixins.ts
function computeDomainMixins(domainId, index) {
  const domainIdLower = domainId.toLowerCase();
  const entities = index.entities.filter(
    (e) => e.domainId.toLowerCase() === domainIdLower
  );
  const entityByFqid = new Map(entities.map((e) => [e.fqid, e]));
  const allMixins = [];
  entities.forEach((e) => {
    const ms = index.mixinsByEntityFqid[e.fqid] || [];
    allMixins.push(...ms);
  });
  const groupsMap = /* @__PURE__ */ new Map();
  allMixins.forEach((m) => {
    if (!groupsMap.has(m.domainId))
      groupsMap.set(m.domainId, []);
    groupsMap.get(m.domainId).push(m);
  });
  const groups = Array.from(groupsMap.entries()).map(
    ([sourceDomain, mixins]) => {
      const targetFqids = new Set(mixins.map((m) => m.targetEntityFqid));
      const targetEntities = Array.from(targetFqids).map((fqid) => entityByFqid.get(fqid)).filter((x) => !!x);
      return {
        sourceDomain,
        mixins,
        targetEntities,
        totalTabs: mixins.reduce((s, m) => s + m.addedTabs.length, 0),
        totalComponents: mixins.reduce(
          (s, m) => s + m.addedComponents.length,
          0
        ),
        totalBlocks: mixins.reduce((s, m) => s + m.addedBlocks.length, 0)
      };
    }
  );
  groups.sort((a, b) => b.mixins.length - a.mixins.length);
  const affectedFqids = new Set(allMixins.map((m) => m.targetEntityFqid));
  const affectedEntities = Array.from(affectedFqids).map((fqid) => entityByFqid.get(fqid)).filter((x) => !!x);
  const countPerEntity = /* @__PURE__ */ new Map();
  allMixins.forEach((m) => {
    countPerEntity.set(
      m.targetEntityFqid,
      (countPerEntity.get(m.targetEntityFqid) || 0) + 1
    );
  });
  const heavyTargets = Array.from(countPerEntity.entries()).map(([fqid, cnt]) => ({
    entity: entityByFqid.get(fqid),
    mixinCount: cnt
  })).filter((x) => x.entity && x.mixinCount >= 2).sort((a, b) => b.mixinCount - a.mixinCount);
  const conflicts = [];
  const byTarget = /* @__PURE__ */ new Map();
  allMixins.forEach((m) => {
    if (!byTarget.has(m.targetEntityFqid))
      byTarget.set(m.targetEntityFqid, []);
    byTarget.get(m.targetEntityFqid).push(m);
  });
  byTarget.forEach((mixins, fqid) => {
    const tabSources = /* @__PURE__ */ new Map();
    mixins.forEach((m) => {
      m.addedTabs.forEach((tab) => {
        if (!tabSources.has(tab))
          tabSources.set(tab, /* @__PURE__ */ new Set());
        tabSources.get(tab).add(m.domainId);
      });
    });
    tabSources.forEach((sources, tab) => {
      if (sources.size > 1) {
        conflicts.push({
          entityFqid: fqid,
          tab,
          sources: Array.from(sources).sort()
        });
      }
    });
  });
  return {
    domainId,
    groups,
    affectedEntities,
    stats: {
      totalMixins: allMixins.length,
      totalSourceDomains: groupsMap.size,
      affectedEntitiesCount: affectedEntities.length,
      heavyTargets,
      conflicts
    }
  };
}
function computeDomainMixinsReverse(domainId, index) {
  const domainLower = domainId.toLowerCase();
  const givesToMap = /* @__PURE__ */ new Map();
  const targetEntityByFqid = /* @__PURE__ */ new Map();
  for (const m of index.mixins || []) {
    if ((m.domainId || "").toLowerCase() !== domainLower)
      continue;
    const targetDomain = m.targetEntityFqid.split("/")[0].toLowerCase();
    if (targetDomain === domainLower)
      continue;
    if (!givesToMap.has(targetDomain))
      givesToMap.set(targetDomain, []);
    givesToMap.get(targetDomain).push(m);
    const target = index.entitiesByFqid[m.targetEntityFqid];
    if (target)
      targetEntityByFqid.set(m.targetEntityFqid, target);
  }
  const givesTo = [];
  givesToMap.forEach((mixins, targetDomain) => {
    const targetFqids = new Set(mixins.map((m) => m.targetEntityFqid));
    const targetEntities = Array.from(targetFqids).map((fqid) => targetEntityByFqid.get(fqid)).filter((x) => !!x);
    givesTo.push({ targetDomain, targetEntities, mixins });
  });
  givesTo.sort((a, b) => b.mixins.length - a.mixins.length);
  return {
    givesTo,
    targetDomains: givesTo.map((g) => g.targetDomain),
    totalGivenMixins: givesTo.reduce((s, g) => s + g.mixins.length, 0)
  };
}
var init_domain_mixins = __esm({
  "src/web/lib/model/domain-mixins.ts"() {
    "use strict";
  }
});

// src/web/hooks/useDomainMixins.ts
function useDomainMixins(domainId) {
  const { index, loading, error } = useModelIndex();
  const data = (0, import_react39.useMemo)(() => {
    if (!index || !domainId)
      return null;
    return computeDomainMixins(domainId, index);
  }, [index, domainId]);
  return { data, loading, error };
}
var import_react39;
var init_useDomainMixins = __esm({
  "src/web/hooks/useDomainMixins.ts"() {
    "use strict";
    import_react39 = __toESM(require_react());
    init_useModelIndex();
    init_domain_mixins();
  }
});

// src/web/components/panels/DomainMixinsPanel.tsx
function DomainMixinsPanel({ domainId }) {
  const { index } = useModelIndex();
  const { data, loading, error } = useDomainMixins(domainId);
  const { goto } = useNavigation();
  const [expandedGroups, setExpandedGroups] = (0, import_react40.useState)(/* @__PURE__ */ new Set());
  const toggleGroup = (source) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(source))
        next.delete(source);
      else
        next.add(source);
      return next;
    });
  };
  const [tab, setTab] = (0, import_react40.useState)("receives");
  const reverse = (0, import_react40.useMemo)(() => index ? computeDomainMixinsReverse(domainId, index) : { givesTo: [], targetDomains: [], totalGivenMixins: 0 }, [index, domainId]);
  if (loading) {
    return /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "details__field-value", style: { color: "var(--text-500)" }, children: "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0438\u043D\u0434\u0435\u043A\u0441\u0430..." });
  }
  if (error) {
    return /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "details__field-value", style: { color: "var(--danger)" }, children: [
      "\u041E\u0448\u0438\u0431\u043A\u0430: ",
      error
    ] });
  }
  if (!data || data.stats.totalMixins === 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "details__field-value", style: { color: "var(--text-500)" }, children: "\u042D\u0442\u043E\u0442 \u0434\u043E\u043C\u0435\u043D \u043D\u0435 \u0440\u0430\u0441\u0448\u0438\u0440\u044F\u0435\u0442\u0441\u044F \u043C\u0438\u043A\u0441\u0438\u043D\u0430\u043C\u0438" });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins", children: [
    /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__summary", children: [
      /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__summary-item", children: [
        /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__summary-value", children: data.stats.affectedEntitiesCount }),
        /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__summary-label", children: "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439 \u0437\u0430\u0442\u0440\u043E\u043D\u0443\u0442\u043E" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__summary-item", children: [
        /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__summary-value", children: data.stats.totalSourceDomains }),
        /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__summary-label", children: "\u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u043E\u0432" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__tabs", children: [
      /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)(
        "button",
        {
          className: "domain-mixins__tab" + (tab === "receives" ? " active" : ""),
          onClick: () => setTab("receives"),
          children: [
            "\u2190 \u041F\u043E\u043B\u0443\u0447\u0430\u0435\u0442 (",
            data.stats.totalMixins,
            ")"
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)(
        "button",
        {
          className: "domain-mixins__tab" + (tab === "gives" ? " active" : ""),
          onClick: () => setTab("gives"),
          children: [
            "\u2192 \u041E\u0442\u0434\u0430\u0451\u0442 (",
            reverse.totalGivenMixins,
            ")"
          ]
        }
      )
    ] }),
    tab === "gives" && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__gives", children: [
      reverse.givesTo.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "details__field-value", children: "\u042D\u0442\u043E\u0442 \u0434\u043E\u043C\u0435\u043D \u043D\u0435 \u0440\u0430\u0441\u0448\u0438\u0440\u044F\u0435\u0442 \u0434\u0440\u0443\u0433\u0438\u0435" }),
      reverse.givesTo.map((g) => /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__group open", children: [
        /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__group-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime30.jsx)(MIcon, { name: "arrow_forward", size: "sm" }),
          /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__source", children: g.targetDomain }),
          /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("span", { className: "domain-mixins__counts", children: [
            g.mixins.length,
            " \u043C\u0438\u043A\u0441."
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "domain-mixins__group-body", children: g.mixins.map((m) => /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__mixin", children: [
          /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("code", { children: m.id }),
          /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("span", { children: [
            " \u2192 ",
            m.targetEntityFqid.split("/").pop()
          ] })
        ] }, m.id)) })
      ] }, g.targetDomain))
    ] }),
    data.stats.conflicts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__alert domain-mixins__alert--warn", children: [
      /* @__PURE__ */ (0, import_jsx_runtime30.jsx)(MIcon, { name: "warning", size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("span", { children: [
        "\u041A\u043E\u043D\u0444\u043B\u0438\u043A\u0442\u043E\u0432: ",
        data.stats.conflicts.length,
        " \u2014 \u0432\u043A\u043B\u0430\u0434\u043A\u0438 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u044E\u0442\u0441\u044F \u0438\u0437 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u0438\u0445 \u043C\u0438\u043A\u0441\u0438\u043D\u043E\u0432"
      ] })
    ] }),
    data.stats.heavyTargets.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__heavy", children: [
      /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "domain-mixins__subtitle", children: "\u0421\u0443\u0449\u043D\u043E\u0441\u0442\u0438 \u0441 2+ \u043C\u0438\u043A\u0441\u0438\u043D\u0430\u043C\u0438" }),
      data.stats.heavyTargets.slice(0, 5).map(({ entity, mixinCount }) => /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)(
        "button",
        {
          className: "rank-item",
          onClick: () => {
            const st = useGraphStore.getState();
            st.setEntityCatalogInitialFqid(entity.fqid);
            st.setEntityCatalogOpen(true);
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "rank-item__num", children: mixinCount }),
            /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "rank-item__label", children: entity.entityId }),
            /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "rank-item__value", children: "\u043C\u0438\u043A\u0441\u0438\u043D\u043E\u0432" })
          ]
        },
        entity.fqid
      ))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "domain-mixins__groups", children: data.groups.map((g) => {
      const isOpen = expandedGroups.has(g.sourceDomain);
      return /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)(
        "div",
        {
          className: "domain-mixins__group" + (isOpen ? " open" : ""),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)(
              "button",
              {
                className: "domain-mixins__group-header",
                onClick: () => toggleGroup(g.sourceDomain),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__chevron", children: isOpen ? "\u25BE" : "\u25B8" }),
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__source", children: g.sourceDomain }),
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("span", { className: "domain-mixins__counts", children: [
                    g.mixins.length,
                    " \u043C\u0438\u043A\u0441.",
                    g.totalTabs > 0 && ` \xB7 ${g.totalTabs} \u0432\u043A\u043B.`,
                    g.totalComponents > 0 && ` \xB7 ${g.totalComponents} \u043A\u043E\u043C\u043F.`
                  ] })
                ]
              }
            ),
            isOpen && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__group-body", children: [
              g.mixins.map((m) => /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__mixin", children: [
                /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__mixin-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("code", { className: "domain-mixins__mixin-id", children: m.id }),
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__mixin-type", children: m.type }),
                  m.changeAction === "replace" && /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__mixin-badge", children: "replace" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__mixin-target", children: [
                  "\u2192",
                  " ",
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)(
                    "button",
                    {
                      className: "domain-mixins__entity-link",
                      onClick: () => {
                        const st = useGraphStore.getState();
                        st.setEntityCatalogInitialFqid(m.targetEntityFqid);
                        st.setEntityCatalogOpen(true);
                      },
                      children: m.targetEntityFqid.split("/")[1]
                    }
                  ),
                  m.targetPanel && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("span", { className: "domain-mixins__target-panel", children: [
                    " ",
                    "\u043F\u0430\u043D\u0435\u043B\u044C ",
                    /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("code", { children: m.targetPanel })
                  ] }),
                  m.targetTab && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("span", { className: "domain-mixins__target-panel", children: [
                    " ",
                    "\u0432\u043A\u043B\u0430\u0434\u043A\u0430 ",
                    /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("code", { children: m.targetTab })
                  ] })
                ] }),
                m.addedTabs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__adds", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__adds-label", children: "\u0412\u043A\u043B\u0430\u0434\u043A\u0438:" }),
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "domain-mixins__chips", children: m.addedTabs.map((t) => /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("code", { className: "domain-mixins__chip", children: t }, t)) })
                ] }),
                m.addedBlocks.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__adds", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__adds-label", children: "\u0411\u043B\u043E\u043A\u0438:" }),
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "domain-mixins__chips", children: m.addedBlocks.map((b) => /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("code", { className: "domain-mixins__chip", children: b }, b)) })
                ] }),
                m.addedComponents.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__adds", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__adds-label", children: "\u041A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442\u044B:" }),
                  /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__count-only", children: m.addedComponents.length })
                ] })
              ] }, `${m.id}`)),
              /* @__PURE__ */ (0, import_jsx_runtime30.jsxs)("div", { className: "domain-mixins__targets", children: [
                /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("span", { className: "domain-mixins__adds-label", children: "\u0417\u0430\u0442\u0440\u043E\u043D\u0443\u0442\u044B:" }),
                /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "domain-mixins__chips", children: g.targetEntities.map((e) => /* @__PURE__ */ (0, import_jsx_runtime30.jsx)(
                  "button",
                  {
                    className: "domain-mixins__chip domain-mixins__chip--entity",
                    onClick: () => {
                      const st = useGraphStore.getState();
                      st.setEntityCatalogInitialFqid(e.fqid);
                      st.setEntityCatalogOpen(true);
                    },
                    children: e.entityId
                  },
                  e.fqid
                )) })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime30.jsx)("div", { className: "domain-mixins__actions", children: /* @__PURE__ */ (0, import_jsx_runtime30.jsx)(
                "button",
                {
                  className: "btn",
                  onClick: () => goto(g.sourceDomain),
                  children: "\u{1F3AF} \u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u043A \u0434\u043E\u043C\u0435\u043D\u0443"
                }
              ) })
            ] })
          ]
        },
        g.sourceDomain
      );
    }) })
  ] });
}
var import_react40, import_jsx_runtime30;
var init_DomainMixinsPanel = __esm({
  "src/web/components/panels/DomainMixinsPanel.tsx"() {
    "use strict";
    import_react40 = __toESM(require_react());
    init_MIcon();
    init_useDomainMixins();
    init_useNavigation();
    init_useGraphStore();
    init_domain_mixins();
    init_useModelIndex();
    import_jsx_runtime30 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/panels/DomainSonarPanel.tsx
function DomainSonarPanel({ domainId }) {
  const { index } = useModelIndex();
  if (!index)
    return null;
  const sonar = index.lint.sonar.byDomain[domainId];
  if (!sonar)
    return null;
  const gradeClass = "sonar-grade--" + sonar.grade.toLowerCase();
  return /* @__PURE__ */ (0, import_jsx_runtime31.jsxs)("div", { className: "details__field domain-sonar", children: [
    /* @__PURE__ */ (0, import_jsx_runtime31.jsx)("div", { className: "details__field-label", children: "Sonar-\u043E\u0446\u0435\u043D\u043A\u0430" }),
    /* @__PURE__ */ (0, import_jsx_runtime31.jsxs)("div", { className: "domain-sonar__head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime31.jsx)("div", { className: "domain-sonar__grade " + gradeClass, children: sonar.grade }),
      /* @__PURE__ */ (0, import_jsx_runtime31.jsxs)("div", { className: "domain-sonar__score", children: [
        sonar.score,
        "/100"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime31.jsx)("div", { className: "domain-sonar__bar", children: /* @__PURE__ */ (0, import_jsx_runtime31.jsx)(
      "div",
      {
        className: "domain-sonar__fill " + gradeClass,
        style: { width: sonar.score + "%" }
      }
    ) }),
    /* @__PURE__ */ (0, import_jsx_runtime31.jsx)("div", { className: "domain-sonar__breakdown", children: sonar.breakdown.filter((b) => b.issueCount > 0).sort((a, b) => a.score - b.score).map((b) => /* @__PURE__ */ (0, import_jsx_runtime31.jsxs)("div", { className: "domain-sonar__row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime31.jsx)("span", { className: "domain-sonar__row-label", children: b.label }),
      /* @__PURE__ */ (0, import_jsx_runtime31.jsx)(
        "span",
        {
          className: "domain-sonar__row-score" + (b.score < 60 ? " bad" : b.score < 80 ? " mid" : " good"),
          children: b.score
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime31.jsxs)("span", { className: "domain-sonar__row-count", children: [
        b.issueCount,
        " \u043F\u0440\u043E\u0431\u043B\u0435\u043C"
      ] })
    ] }, b.category)) })
  ] });
}
var import_jsx_runtime31;
var init_DomainSonarPanel = __esm({
  "src/web/components/panels/DomainSonarPanel.tsx"() {
    "use strict";
    init_useModelIndex();
    import_jsx_runtime31 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/panels/DetailsTab.tsx
function healthClass2(score) {
  if (score >= 80)
    return "good";
  if (score >= 50)
    return "mid";
  return "bad";
}
function MetricTile({
  icon,
  label,
  value,
  onClick
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
    "button",
    {
      type: "button",
      className: "details-metric" + (onClick ? " details-metric--clickable" : ""),
      onClick,
      disabled: !onClick,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: icon, size: "sm" }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details-metric__value", children: value }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details-metric__label", children: label })
      ]
    }
  );
}
function KindGroupTitle({
  kind,
  count
}) {
  const meta = kind === "linkage" ? { icon: "link", label: "Linkage", color: "#10b981" } : kind === "fqid" ? { icon: "call_made", label: "FQID", color: "#4b7c6c" } : { icon: "arrow_forward", label: kind, color: "var(--text-500)" };
  return /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-ref-group__head", children: [
    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: meta.icon, size: "sm", style: { color: meta.color } }),
    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-ref-group__title", style: { color: meta.color }, children: meta.label }),
    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-ref-group__count", children: count })
  ] });
}
function DetailsTab({
  node,
  allNodes,
  allEdges,
  ruleViolations
}) {
  const { goto } = useNavigation();
  const { index } = useModelIndex();
  const setDomainSchemaDomainId = useGraphStore((s) => s.setDomainSchemaDomainId);
  const setDomainSchemaOpen = useGraphStore((s) => s.setDomainSchemaOpen);
  const setEntityCatalogInitialFqid = useGraphStore(
    (s) => s.setEntityCatalogInitialFqid
  );
  const setEntityCatalogOpen = useGraphStore((s) => s.setEntityCatalogOpen);
  const setLintOpen = useGraphStore((s) => s.setLintOpen);
  const setPiiOpen = useGraphStore((s) => s.setPiiOpen);
  const setHealthDashboardOpen = useGraphStore(
    (s) => s.setHealthDashboardOpen
  );
  const setDeletionSimulationFqid = useGraphStore(
    (s) => s.setDeletionSimulationFqid
  );
  const setDeletionSimulationOpen = useGraphStore(
    (s) => s.setDeletionSimulationOpen
  );
  const remoteInfo = (0, import_react41.useMemo)(() => readRemoteInfo(), []);
  const [fqidQuery, setFqidQuery] = (0, import_react41.useState)("");
  if (!node) {
    return /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details", children: /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "touch_app", size: "xl" }),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { children: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0443\u0437\u0435\u043B \u043D\u0430 \u0433\u0440\u0430\u0444\u0435 \u0438\u043B\u0438 \u0432 \u0441\u043F\u0438\u0441\u043A\u0435" })
    ] }) });
  }
  const d = node.data;
  const isDomain = d.nodeType === "domain";
  const domainId = d.domainId;
  const domainLower = domainId.toLowerCase();
  const incoming = (0, import_react41.useMemo)(
    () => allEdges.filter((e) => e.target === node.id),
    [allEdges, node.id]
  );
  const outgoing = (0, import_react41.useMemo)(
    () => allEdges.filter((e) => e.source === node.id),
    [allEdges, node.id]
  );
  const refs = d.fqidRefs || [];
  const metrics = (0, import_react41.useMemo)(() => {
    if (!index || !isDomain)
      return null;
    const domainEntities = index.entities.filter(
      (e) => e.domainId === domainId
    );
    const attributeCount = domainEntities.reduce((s, e) => {
      let c = e.attributes.length;
      for (const a of e.attributes) {
        if (a.nestedAttributes)
          c += a.nestedAttributes.length;
      }
      return s + c;
    }, 0);
    const linkageCount = index.entityLinkages.filter(
      (l) => l.domainId === domainId
    ).length;
    const schema = index.schemasByDomain[domainId];
    return {
      entities: domainEntities.length,
      attributes: attributeCount,
      linkages: linkageCount,
      views: schema?.sections.views.count ?? 0,
      actions: schema?.sections.actions.count ?? 0,
      dataTypes: index.dataTypes.filter(
        (dt) => dt.domainId === domainId
      ).length
    };
  }, [index, domainId, isDomain]);
  const health = d.health;
  const healthBreakdown = d.healthBreakdown || [];
  const hc = health != null ? healthClass2(health) : null;
  const validationResults = useGraphStore((s) => s.validationResults);
  const validation = validationResults && isDomain ? validationResults.get(domainId) : null;
  const validationDiagnostics = validation?.diagnostics ?? [];
  const domainLintIssues = (0, import_react41.useMemo)(() => {
    if (!index || !isDomain)
      return [];
    return index.lint.lintReport.issues.filter(
      (i) => i.domainId === domainId
    );
  }, [index, domainId, isDomain]);
  const domainPii = (0, import_react41.useMemo)(() => {
    if (!index || !isDomain)
      return [];
    return index.pii.hits.filter(
      (h) => h.entityFqid.toLowerCase().startsWith(domainLower + "/")
    );
  }, [index, domainLower, isDomain]);
  const filteredRefs = (0, import_react41.useMemo)(() => {
    const q = fqidQuery.trim().toLowerCase();
    if (!q)
      return refs;
    return refs.filter(
      (r) => r.fullFQID.toLowerCase().includes(q) || (r.targetDomainId || "").toLowerCase().includes(q) || r.propertyPath.toLowerCase().includes(q)
    );
  }, [refs, fqidQuery]);
  const incomingByKind = (0, import_react41.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    for (const e of incoming) {
      const k = e.data?.kind || "fqid";
      if (!m.has(k))
        m.set(k, []);
      m.get(k).push(e);
    }
    return Array.from(m.entries()).sort(
      (a, b) => b[1].length - a[1].length
    );
  }, [incoming]);
  const outgoingByKind = (0, import_react41.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    for (const e of outgoing) {
      const k = e.data?.kind || "fqid";
      if (!m.has(k))
        m.set(k, []);
      m.get(k).push(e);
    }
    return Array.from(m.entries()).sort(
      (a, b) => b[1].length - a[1].length
    );
  }, [outgoing]);
  const totalProblems = domainLintIssues.length + validationDiagnostics.length + ruleViolations.length;
  const problemSeverity = domainLintIssues.some((i) => i.severity === "error") || validationDiagnostics.some((x) => x.severity === "ERROR") ? "error" : totalProblems > 0 ? "warning" : null;
  const openSchema = () => {
    setDomainSchemaDomainId(domainId);
    setDomainSchemaOpen(true);
  };
  const openFile = () => {
    if (d.filePath) {
      openFileInEditor(d.filePath, null, domainId);
    }
  };
  const openCatalog = () => {
    setEntityCatalogInitialFqid(null);
    setEntityCatalogOpen(true);
  };
  const openDeletionSim = () => {
    setDeletionSimulationFqid(null);
    setDeletionSimulationOpen(true);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details details--v2", children: [
    metrics && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-metrics-grid", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        MetricTile,
        {
          icon: "data_object",
          label: "\u0441\u0443\u0449.",
          value: metrics.entities,
          onClick: openCatalog
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        MetricTile,
        {
          icon: "edit_note",
          label: "\u0430\u0442\u0440.",
          value: metrics.attributes,
          onClick: openSchema
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        MetricTile,
        {
          icon: "link",
          label: "\u0441\u0432\u044F\u0437\u0438",
          value: metrics.linkages,
          onClick: openSchema
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        MetricTile,
        {
          icon: "view_quilt",
          label: "views",
          value: metrics.views,
          onClick: openSchema
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        MetricTile,
        {
          icon: "bolt",
          label: "actions",
          value: metrics.actions,
          onClick: openSchema
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        MetricTile,
        {
          icon: "category",
          label: "\u0442\u0438\u043F\u044B",
          value: metrics.dataTypes,
          onClick: openSchema
        }
      )
    ] }),
    isDomain && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-actions-strip", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
        "button",
        {
          className: "btn btn--primary btn--small",
          onClick: openSchema,
          title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0441\u0445\u0435\u043C\u0443 \u0434\u043E\u043C\u0435\u043D\u0430",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "menu_book", size: "sm" }),
            "\u0421\u0445\u0435\u043C\u0430"
          ]
        }
      ),
      d.filePath && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
        "button",
        {
          className: "btn btn--small",
          onClick: openFile,
          title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C YAML",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "description", size: "sm" }),
            "YAML"
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
        "button",
        {
          className: "btn btn--small",
          onClick: openCatalog,
          title: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "category", size: "sm" }),
            "\u041A\u0430\u0442\u0430\u043B\u043E\u0433"
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        "button",
        {
          className: "btn btn--small",
          onClick: () => setHealthDashboardOpen(true),
          title: "Health Dashboard",
          children: /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "dashboard", size: "sm" })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        PinButton,
        {
          target: `domain:${domainId}`,
          domainId,
          kind: "domain",
          label: domainId
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-status-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details__badge details__badge--" + d.nodeType, children: d.nodeType }),
      d.version && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { className: "details__badge", children: [
        "v",
        d.version
      ] }),
      d.hasDraft === true && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { className: "details__badge details__badge--draft", children: [
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "edit_note", size: "sm" }),
        "\u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A"
      ] }),
      d.status && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        "span",
        {
          className: "details__badge details__badge--" + (d.status === "DISABLED" ? "disabled" : "enabled"),
          children: d.status === "DISABLED" ? "\u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D" : "\u0432\u043A\u043B\u044E\u0447\u0451\u043D"
        }
      ),
      hc && health != null && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
        "span",
        {
          className: "details__badge details__badge--health-" + hc,
          title: healthBreakdown.map((b) => `${b.reason}: ${b.delta}`).join("\n"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "favorite", size: "sm" }),
            "Health ",
            health
          ]
        }
      )
    ] }),
    isDomain && totalProblems > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
      "div",
      {
        className: "details-problems-card details-problems-card--" + (problemSeverity || "warning"),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-problems-card__head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
              MIcon,
              {
                name: problemSeverity === "error" ? "error" : "warning",
                size: "sm"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { className: "details-problems-card__title", children: [
              "\u041F\u0440\u043E\u0431\u043B\u0435\u043C\u044B: ",
              totalProblems
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-problems-card__stats", children: [
            domainLintIssues.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
              "button",
              {
                className: "details-problems-card__stat",
                onClick: () => {
                  useGraphStore.getState().setLintInitialDomain(domainId);
                  setLintOpen(true);
                },
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "rule", size: "sm" }),
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { children: [
                    "\u041B\u0438\u043D\u0442\u0435\u0440: ",
                    domainLintIssues.length
                  ] })
                ]
              }
            ),
            validationDiagnostics.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
              "button",
              {
                className: "details-problems-card__stat",
                onClick: () => useGraphStore.getState().setValidationOpen(true),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "cloud_upload", size: "sm" }),
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { children: [
                    "\u0421\u0435\u0440\u0432\u0435\u0440: ",
                    validationDiagnostics.length
                  ] })
                ]
              }
            ),
            ruleViolations.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
              "button",
              {
                className: "details-problems-card__stat",
                onClick: () => useGraphStore.getState().setRulesOpen(true),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "block", size: "sm" }),
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { children: [
                    "\u041F\u0440\u0430\u0432\u0438\u043B\u0430: ",
                    ruleViolations.length
                  ] })
                ]
              }
            )
          ] })
        ]
      }
    ),
    isDomain && domainPii.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
      "button",
      {
        className: "details-pii-card",
        onClick: () => {
          useGraphStore.getState().setPiiInitialDomain(domainId);
          setPiiOpen(true);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "shield_lock", size: "sm" }),
          /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-pii-card__label", children: "PII-\u0430\u0442\u0440\u0438\u0431\u0443\u0442\u043E\u0432 \u0432 \u0434\u043E\u043C\u0435\u043D\u0435" }),
          /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-pii-card__value", children: domainPii.length }),
          domainPii.some((h) => h.severity === "critical") && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { className: "details-pii-card__badge", children: [
            domainPii.filter((h) => h.severity === "critical").length,
            " ",
            "critical"
          ] })
        ]
      }
    ),
    hc && healthBreakdown.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-health-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-health-card__head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          "span",
          {
            className: "details-health-card__score details-health-card__score--" + hc,
            children: health
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-health-card__label", children: "Health score" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details-health-card__bar", children: /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
        "div",
        {
          className: "details-health-card__fill details-health-card__fill--" + hc,
          style: { width: (health ?? 0) + "%" }
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details-health-card__rows", children: healthBreakdown.map((b, i) => /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-health-card__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-health-card__reason", children: b.reason }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          "span",
          {
            className: "details-health-card__delta " + (b.delta < 0 ? "details-health-card__delta--neg" : "details-health-card__delta--pos"),
            children: b.delta > 0 ? "+" + b.delta : b.delta
          }
        )
      ] }, i)) })
    ] }),
    d.description && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__field", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-label", children: "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435" }),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-value", children: d.description })
    ] }),
    d.tags && d.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__field", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-label", children: "\u0422\u0435\u0433\u0438" }),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__tags", children: d.tags.map((t, i) => /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "tag", children: t }, i)) })
    ] }),
    (d.updatedAt || d.createdAt) && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-timeline", children: [
      d.updatedAt && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-timeline__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          MIcon,
          {
            name: sourceIcon(d.updatedAtSource),
            size: "sm",
            title: sourceLabel(d.updatedAtSource)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-timeline__label", children: "\u041E\u0431\u043D\u043E\u0432\u043B\u0451\u043D" }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-timeline__value", children: formatDate(d.updatedAt) }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          "span",
          {
            className: "details-timeline__source",
            style: { color: sourceColor(d.updatedAtSource) },
            children: d.updatedAtSource === "graphql" ? "server" : d.updatedAtSource === "fs" ? "local" : "\u2014"
          }
        )
      ] }),
      d.createdAt && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-timeline__row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          MIcon,
          {
            name: sourceIcon(d.createdAtSource),
            size: "sm"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-timeline__label", children: "\u0421\u043E\u0437\u0434\u0430\u043D" }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-timeline__value", children: formatDate(d.createdAt) }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          "span",
          {
            className: "details-timeline__source",
            style: { color: sourceColor(d.createdAtSource) },
            children: d.createdAtSource === "graphql" ? "server" : d.createdAtSource === "fs" ? "local" : "\u2014"
          }
        )
      ] })
    ] }),
    refs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
      CollapsibleSection,
      {
        id: "fqid-out",
        title: "\u0418\u0441\u0445\u043E\u0434\u044F\u0449\u0438\u0435 FQID",
        icon: "call_made",
        count: refs.length,
        right: refs.length > 5 && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          "input",
          {
            type: "text",
            className: "details__field-inline-input",
            placeholder: "\u041F\u043E\u0438\u0441\u043A\u2026",
            value: fqidQuery,
            onChange: (e) => setFqidQuery(e.target.value),
            onClick: (e) => e.stopPropagation()
          }
        ),
        children: filteredRefs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-value details__field-value--muted", children: "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" }) : /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__refs", children: [
          filteredRefs.slice(0, 100).map((r, i) => {
            const targetExists = allNodes.some(
              (n) => (n.data.domainId || "").toLowerCase() === (r.targetDomainId || "").toLowerCase()
            );
            return /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
              "div",
              {
                className: "details__ref" + (targetExists ? "" : " details__ref--missing"),
                onClick: () => targetExists && goto(r.targetDomainId),
                title: !targetExists ? "\u0426\u0435\u043B\u0435\u0432\u043E\u0439 \u0434\u043E\u043C\u0435\u043D \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 \u043A\u044D\u0448\u0435" : `\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u043A ${r.targetDomainId}`,
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__ref-main", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
                      MIcon,
                      {
                        name: targetExists ? "arrow_outward" : "link_off",
                        size: "sm"
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { children: r.fullFQID })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__ref-path", children: r.propertyPath })
                ]
              },
              i
            );
          }),
          filteredRefs.length > 100 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__ref-more", children: [
            "\u2026\u0438 \u0435\u0449\u0451 ",
            filteredRefs.length - 100
          ] })
        ] })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
      CollapsibleSection,
      {
        id: "incoming",
        title: "\u0412\u0445\u043E\u0434\u044F\u0449\u0438\u0435 \u0441\u0432\u044F\u0437\u0438",
        icon: "call_received",
        count: incoming.length,
        children: incoming.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-value details__field-value--muted", children: "\u041D\u0435\u0442 \u0432\u0445\u043E\u0434\u044F\u0449\u0438\u0445 \u0441\u0432\u044F\u0437\u0435\u0439" }) : /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details-ref-groups", children: incomingByKind.map(([kind, edges]) => /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-ref-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(KindGroupTitle, { kind, count: edges.length }),
          edges.slice(0, 30).map((e, i) => {
            const src = allNodes.find(
              (n) => n.id === e.source
            );
            return /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
              "div",
              {
                className: "details-ref-group__item",
                onClick: () => src && goto(src.data.domainId),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-ref-group__dot" }),
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-ref-group__label", children: src ? src.data.domainId : e.source }),
                  e.data?.fullLabel && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
                    "span",
                    {
                      className: "details-ref-group__sublabel",
                      title: e.data.fullLabel,
                      children: e.data.fullLabel
                    }
                  )
                ]
              },
              i
            );
          }),
          edges.length > 30 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__ref-more", children: [
            "\u2026\u0438 \u0435\u0449\u0451 ",
            edges.length - 30
          ] })
        ] }, kind)) })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
      CollapsibleSection,
      {
        id: "outgoing",
        title: "\u0418\u0441\u0445\u043E\u0434\u044F\u0449\u0438\u0435 \u0441\u0432\u044F\u0437\u0438",
        icon: "call_made",
        count: outgoing.length,
        children: outgoing.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-value details__field-value--muted", children: "\u041D\u0435\u0442 \u0438\u0441\u0445\u043E\u0434\u044F\u0449\u0438\u0445 \u0441\u0432\u044F\u0437\u0435\u0439" }) : /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details-ref-groups", children: outgoingByKind.map(([kind, edges]) => /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-ref-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(KindGroupTitle, { kind, count: edges.length }),
          edges.slice(0, 30).map((e, i) => {
            const tgt = allNodes.find(
              (n) => n.id === e.target
            );
            return /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
              "div",
              {
                className: "details-ref-group__item",
                onClick: () => tgt && goto(tgt.data.domainId),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-ref-group__dot" }),
                  /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-ref-group__label", children: tgt ? tgt.data.domainId : e.target }),
                  e.data?.fullLabel && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
                    "span",
                    {
                      className: "details-ref-group__sublabel",
                      title: e.data.fullLabel,
                      children: e.data.fullLabel
                    }
                  )
                ]
              },
              i
            );
          }),
          edges.length > 30 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__ref-more", children: [
            "\u2026\u0438 \u0435\u0449\u0451 ",
            edges.length - 30
          ] })
        ] }, kind)) })
      }
    ),
    isDomain && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(CollapsibleSection, { id: "mixins", title: "\u041C\u0438\u043A\u0441\u0438\u043D\u044B", icon: "merge", children: /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(DomainMixinsPanel, { domainId }) }),
    isDomain && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
      CollapsibleSection,
      {
        id: "sonar",
        title: "Sonar-\u043E\u0446\u0435\u043D\u043A\u0430",
        icon: "science",
        children: /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(DomainSonarPanel, { domainId })
      }
    ),
    isDomain && validationDiagnostics.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
      CollapsibleSection,
      {
        id: "validation",
        title: "\u0421\u0435\u0440\u0432\u0435\u0440\u043D\u0430\u044F \u0432\u0430\u043B\u0438\u0434\u0430\u0446\u0438\u044F",
        icon: "cloud_upload",
        count: validationDiagnostics.length,
        badgeVariant: "danger",
        children: /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-validation", children: [
          validationDiagnostics.slice(0, 20).map((x, i) => /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
            "div",
            {
              className: "details-validation__row details-validation__row--" + (x.severity === "ERROR" ? "error" : x.severity === "WARNING" ? "warning" : "info"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-validation__severity", children: x.severity }),
                /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "details-validation__message", children: x.message })
              ]
            },
            i
          )),
          validationDiagnostics.length > 20 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__ref-more", children: [
            "\u2026\u0438 \u0435\u0449\u0451 ",
            validationDiagnostics.length - 20
          ] })
        ] })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
      CollapsibleSection,
      {
        id: "violations",
        title: "\u041D\u0430\u0440\u0443\u0448\u0435\u043D\u0438\u044F \u043F\u0440\u0430\u0432\u0438\u043B",
        icon: "block",
        count: ruleViolations.length,
        badgeVariant: "danger",
        children: ruleViolations.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-value details__field-value--muted", children: "\u041D\u0435\u0442 \u043D\u0430\u0440\u0443\u0448\u0435\u043D\u0438\u0439" }) : /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__refs", children: ruleViolations.slice(0, 10).map((v, i) => /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
          "div",
          {
            className: "rank-item",
            style: { cursor: "pointer" },
            onClick: () => goto(v.fromId),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("span", { className: "rank-item__num", children: /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
                MIcon,
                {
                  name: v.severity === "forbid" ? "block" : "warning",
                  size: "sm"
                }
              ) }),
              /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("span", { className: "rank-item__label", children: [
                v.fromId,
                " \u2192 ",
                v.toId
              ] })
            ]
          },
          i
        )) })
      }
    ),
    !remoteInfo?.server && d.filePath && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__field", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-label", children: "\u0424\u0430\u0439\u043B" }),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-file", children: [
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("code", { className: "details-file__path", children: d.filePath }),
        /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(
          "button",
          {
            className: "details__copy",
            onClick: openFile,
            title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0432 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0435",
            children: /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "open_in_new", size: "sm" })
          }
        )
      ] }),
      d.fileSize != null && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details-file__size", children: [
        (d.fileSize / 1024).toFixed(1),
        " KB"
      ] })
    ] }),
    remoteInfo?.server && d.folderPath && d.folderPath.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)("div", { className: "details__field", children: [
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-label", children: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433" }),
      /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details__field-value", children: d.folderPath.join(" / ") })
    ] }),
    isDomain && /* @__PURE__ */ (0, import_jsx_runtime32.jsx)("div", { className: "details-danger-zone", children: /* @__PURE__ */ (0, import_jsx_runtime32.jsxs)(
      "button",
      {
        className: "btn btn--danger btn--small",
        onClick: () => {
          useGraphStore.getState().setDeleteDomainTarget({ domainId });
        },
        title: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0434\u043E\u043C\u0435\u043D",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime32.jsx)(MIcon, { name: "delete_forever", size: "sm" }),
          "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0434\u043E\u043C\u0435\u043D"
        ]
      }
    ) })
  ] });
}
var import_react41, import_jsx_runtime32;
var init_DetailsTab = __esm({
  "src/web/components/panels/DetailsTab.tsx"() {
    "use strict";
    import_react41 = __toESM(require_react());
    init_useGraphStore();
    init_useNavigation();
    init_useModelIndex();
    init_MIcon();
    init_CollapsibleSection();
    init_format();
    init_initial();
    init_DomainMixinsPanel();
    init_open_file();
    init_DomainSonarPanel();
    init_PinButton();
    import_jsx_runtime32 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/panels/EdgeTab.tsx
function EdgeTab({ edge, allNodes }) {
  const { goto } = useNavigation();
  const setEntityCatalogInitialFqid = useGraphStore(
    (s) => s.setEntityCatalogInitialFqid
  );
  const setEntityCatalogOpen = useGraphStore((s) => s.setEntityCatalogOpen);
  const setDomainSchemaDomainId = useGraphStore(
    (s) => s.setDomainSchemaDomainId
  );
  const setDomainSchemaOpen = useGraphStore((s) => s.setDomainSchemaOpen);
  const setDomainSchemaPrefillQuery = useGraphStore((s) => s.setDomainSchemaPrefillQuery);
  if (!edge) {
    return /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "details", children: /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "details__empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: "touch_app", size: "xl" }),
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { children: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0432\u044F\u0437\u044C \u043D\u0430 \u0433\u0440\u0430\u0444\u0435" })
    ] }) });
  }
  const data = edge.data || {};
  const link = data.linkData || {};
  const refs = data.fqidRefs || [];
  const kind = data.kind || "fqid";
  const kindMeta = KIND_META[kind] || KIND_META.fqid;
  const fullLabel = data.fullLabel || edge.label || edge.id;
  const srcNode = allNodes.find((n) => n.id === edge.source);
  const tgtNode = allNodes.find((n) => n.id === edge.target);
  const isBidirectional = data.isBidirectional === true;
  const refCount = data.refCount;
  const side1Text = link.nameFrom?.side1 || link.sourceEntity || null;
  const side2Text = link.nameFrom?.side2 || link.targetEntity || null;
  const side1Domain = data.side1Domain;
  const side2Domain = data.side2Domain;
  const openLinkageInSchema = () => {
    if (!link.domainId)
      return;
    setDomainSchemaDomainId(link.domainId);
    setDomainSchemaPrefillQuery?.(link.originalId);
    setDomainSchemaOpen(true);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab", children: [
    /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__kind-strip", children: [
      /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)(
        "span",
        {
          className: "edge-tab__kind-badge",
          style: {
            background: kindMeta.color + "22",
            color: kindMeta.color,
            borderColor: kindMeta.color + "55"
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: kindMeta.icon, size: "sm" }),
            kindMeta.label
          ]
        }
      ),
      isBidirectional && /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__badge", children: "\u21C4 \u0434\u0432\u0443\u043D\u0430\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043D\u0430\u044F" }),
      refCount != null && refCount > 1 && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("span", { className: "edge-tab__badge", children: [
        refCount,
        " refs"
      ] }),
      link.type && /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__badge", children: link.type }),
      link.undirected && /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__badge", children: "\u043D\u0435\u043D\u0430\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043D\u0430\u044F" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(
      PinButton,
      {
        target: `edge:${edge.id}`,
        domainId: link.domainId,
        kind: "edge",
        label: fullLabel
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__title", children: fullLabel }),
    link.originalId && /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__subtitle", children: /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("code", { children: link.originalId }) }),
    /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__actions", children: [
      link.domainId && kind === "linkage" && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)(
        "button",
        {
          className: "btn btn--primary btn--small",
          onClick: openLinkageInSchema,
          title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C linkage \u0432 \u0441\u0445\u0435\u043C\u0435 \u0434\u043E\u043C\u0435\u043D\u0430",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: "menu_book", size: "sm" }),
            "\u0421\u0445\u0435\u043C\u0430"
          ]
        }
      ),
      srcNode && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)(
        "button",
        {
          className: "btn btn--small",
          onClick: () => goto(srcNode.data.domainId),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: "arrow_back", size: "sm" }),
            "\u041A \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0443"
          ]
        }
      ),
      tgtNode && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)(
        "button",
        {
          className: "btn btn--small",
          onClick: () => goto(tgtNode.data.domainId),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: "arrow_forward", size: "sm" }),
            "\u041A \u0446\u0435\u043B\u0438"
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(
        "button",
        {
          className: "btn btn--icon btn--small",
          onClick: () => {
            const text = link.originalId || edge.id;
            navigator.clipboard.writeText(text).then(
              () => useGraphStore.getState().showSnackbar("ID \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D")
            ).catch(() => {
            });
          },
          title: "\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C ID",
          children: /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: "content_copy", size: "sm" })
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__sides", children: [
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(
        SideCard,
        {
          label: "\u0421\u0442\u043E\u0440\u043E\u043D\u0430 1",
          node: srcNode,
          entityText: side1Text,
          domainText: side1Domain,
          onGotoDomain: () => srcNode && goto(srcNode.data.domainId),
          onOpenEntity: (fqid) => {
            setEntityCatalogInitialFqid(fqid);
            setEntityCatalogOpen(true);
          }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__sides-arrow", children: /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(
        MIcon,
        {
          name: link.undirected ? "swap_horiz" : "arrow_forward",
          size: "sm"
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(
        SideCard,
        {
          label: "\u0421\u0442\u043E\u0440\u043E\u043D\u0430 2",
          node: tgtNode,
          entityText: side2Text,
          domainText: side2Domain,
          onGotoDomain: () => tgtNode && goto(tgtNode.data.domainId),
          onOpenEntity: (fqid) => {
            setEntityCatalogInitialFqid(fqid);
            setEntityCatalogOpen(true);
          }
        }
      )
    ] }),
    kind === "linkage" && (link.type || link.nameFrom || link.undirected) && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__section-title", children: "\u041C\u0435\u0442\u0430\u0434\u0430\u043D\u043D\u044B\u0435 \u0441\u0432\u044F\u0437\u0438" }),
      /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__rows", children: [
        link.type && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__row-label", children: "\u0422\u0438\u043F" }),
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("code", { children: link.type })
        ] }),
        link.domainId && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__row-label", children: "\u0414\u043E\u043C\u0435\u043D" }),
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(
            "button",
            {
              className: "edge-tab__link",
              onClick: () => {
                setDomainSchemaDomainId(link.domainId);
                setDomainSchemaOpen(true);
              },
              children: link.domainId
            }
          )
        ] }),
        link.nameFrom?.side1 && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__row-label", children: "\u0421\u0442\u043E\u0440\u043E\u043D\u0430 1 \u2192" }),
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { children: link.nameFrom.side1 })
        ] }),
        link.nameFrom?.side2 && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__row-label", children: "\u0421\u0442\u043E\u0440\u043E\u043D\u0430 2 \u2192" }),
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { children: link.nameFrom.side2 })
        ] })
      ] })
    ] }),
    refs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__section-title", children: [
        "FQID-\u0441\u0441\u044B\u043B\u043A\u0438 (",
        refs.length,
        ")"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__refs", children: [
        refs.slice(0, 50).map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)(
          "div",
          {
            className: "edge-tab__ref",
            onClick: () => r.targetDomainId && goto(r.targetDomainId),
            title: `\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u043A ${r.targetDomainId}`,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__ref-main", children: [
                /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: "link", size: "sm" }),
                /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("code", { children: r.fullFQID })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__ref-path", children: r.propertyPath })
            ]
          },
          i
        )),
        refs.length > 50 && /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__ref-more", children: [
          "\u2026\u0438 \u0435\u0449\u0451 ",
          refs.length - 50
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__footer", children: [
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("span", { className: "edge-tab__footer-label", children: "ID" }),
      /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("code", { className: "edge-tab__footer-id", children: edge.id })
    ] })
  ] });
}
function SideCard({
  label,
  node,
  entityText,
  domainText,
  onGotoDomain,
  onOpenEntity
}) {
  const domainId = node?.data?.domainId || domainText;
  return /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)("div", { className: "edge-tab__side", children: [
    /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__side-label", children: label }),
    domainId ? /* @__PURE__ */ (0, import_jsx_runtime33.jsxs)(
      "button",
      {
        className: "edge-tab__side-domain",
        onClick: onGotoDomain,
        title: "\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u043A \u0434\u043E\u043C\u0435\u043D\u0443",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime33.jsx)(MIcon, { name: "folder", size: "sm" }),
          domainId
        ]
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__side-domain edge-tab__side-domain--muted", children: "\u2014" }),
    entityText && /* @__PURE__ */ (0, import_jsx_runtime33.jsx)("div", { className: "edge-tab__side-entity", title: entityText, children: entityText })
  ] });
}
var import_jsx_runtime33, KIND_META;
var init_EdgeTab = __esm({
  "src/web/components/panels/EdgeTab.tsx"() {
    "use strict";
    init_useNavigation();
    init_useGraphStore();
    init_MIcon();
    init_PinButton();
    import_jsx_runtime33 = __toESM(require_jsx_runtime());
    KIND_META = {
      linkage: { label: "Linkage", icon: "link", color: "#10b981" },
      fqid: { label: "FQID-\u0441\u0441\u044B\u043B\u043A\u0430", icon: "call_made", color: "#4b7c6c" },
      aggregated: {
        label: "\u0410\u0433\u0440\u0435\u0433\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u043E\u0435",
        icon: "hub",
        color: "var(--text-500)"
      }
    };
  }
});

// src/web/components/panels/EntitiesTab.tsx
function EntitiesTab({
  node,
  entities,
  entityIndex,
  onOpenEntityHierarchy
}) {
  const { index } = useModelIndex();
  const entityFavorites = useGraphStore((s) => s.entityFavorites);
  const [query, setQuery] = (0, import_react42.useState)("");
  const [kindFilter, setKindFilter] = (0, import_react42.useState)("all");
  const [sortBy, setSortBy] = (0, import_react42.useState)("attrs");
  const domainId = node?.data?.domainId || "";
  const domainLower = domainId.toLowerCase();
  const allEnriched = (0, import_react42.useMemo)(() => {
    if (!node || !domainId)
      return [];
    const domainEntities = entities.filter(
      (e) => (e.domainId || "").toLowerCase() === domainLower
    );
    if (domainEntities.length === 0)
      return [];
    const modelIndex = index;
    return domainEntities.map((e) => {
      const fqid = `${e.domainId}/${e.entityId}`.toLowerCase();
      const full = modelIndex?.entitiesByFqid[fqid];
      const children = (entityIndex?.children.get(fqid) || []).length;
      const mixins = modelIndex?.mixinsByEntityFqid[fqid] || [];
      const attrsCount = full ? full.attributes.length : 0;
      const piiHits = modelIndex ? modelIndex.pii.hits.filter(
        (h) => h.entityFqid.toLowerCase() === fqid
      ) : [];
      const issues = modelIndex ? modelIndex.lint.lintReport.issues.filter(
        (i) => i.entityFqid?.toLowerCase() === fqid
      ) : [];
      const kind = full?.kind || "regular";
      return {
        domainId: e.domainId,
        entityId: e.entityId,
        fqid,
        name: e.name,
        inherits: e.inherits,
        attributesCount: attrsCount,
        childrenCount: children,
        mixinsCount: mixins.length,
        isAbstract: kind === "abstract",
        isStatic: kind === "static",
        hasPii: piiHits.length > 0,
        hasIssues: issues.length > 0,
        kindLabel: kind
      };
    });
  }, [node, domainId, domainLower, entities, index, entityIndex]);
  const filtered = (0, import_react42.useMemo)(() => {
    let list = allEnriched;
    if (kindFilter !== "all") {
      list = list.filter((e) => e.kindLabel === kindFilter);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) => e.entityId.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)
      );
    }
    const sorted = [...list];
    switch (sortBy) {
      case "name":
        sorted.sort(
          (a, b) => a.entityId.localeCompare(b.entityId) || a.domainId.localeCompare(b.domainId)
        );
        break;
      case "attrs":
        sorted.sort(
          (a, b) => b.attributesCount - a.attributesCount || a.entityId.localeCompare(b.entityId)
        );
        break;
      case "children":
        sorted.sort(
          (a, b) => b.childrenCount - a.childrenCount || a.entityId.localeCompare(b.entityId)
        );
        break;
      case "issues":
        sorted.sort((a, b) => {
          const ai = (a.hasIssues ? 1 : 0) + (a.hasPii ? 1 : 0);
          const bi = (b.hasIssues ? 1 : 0) + (b.hasPii ? 1 : 0);
          return bi - ai || a.entityId.localeCompare(b.entityId);
        });
        break;
    }
    return sorted;
  }, [allEnriched, kindFilter, query, sortBy]);
  const openInCatalog = (0, import_react42.useCallback)((fqid) => {
    const st = useGraphStore.getState();
    st.setEntityCatalogInitialFqid(fqid);
    st.setEntityCatalogOpen(true);
  }, []);
  const openInYaml = (0, import_react42.useCallback)(
    (entityId) => {
      const st = useGraphStore.getState();
      const fileNode = st.nodes.find(
        (n) => (n.data.domainId || "").toLowerCase() === domainLower
      );
      if (fileNode?.data.filePath) {
        import("./chunks/open-file-F5K6YXPU.js").then(({ openFileInEditor: openFileInEditor2 }) => {
          openFileInEditor2(fileNode.data.filePath, entityId, domainId);
        });
      } else {
        st.showSnackbar("\u0424\u0430\u0439\u043B \u0441\u0445\u0435\u043C\u044B \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
      }
    },
    [domainId, domainLower]
  );
  const toggleFavorite = (0, import_react42.useCallback)((fqid) => {
    useGraphStore.getState().toggleEntityFavorite(fqid);
  }, []);
  if (!node || !domainId) {
    return /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { className: "details", children: /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "details__empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "data_object", size: "xl" }),
      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { children: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u043E\u043C\u0435\u043D" })
    ] }) });
  }
  if (allEnriched.length === 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { className: "details", children: /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "details__empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "data_object", size: "xl" }),
      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { children: "\u0412 \u0434\u043E\u043C\u0435\u043D\u0435 \u043D\u0435\u0442 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439" })
    ] }) });
  }
  const totalCount = allEnriched.length;
  const filteredCount = filtered.length;
  const kindCounts = {
    regular: allEnriched.filter((e) => e.kindLabel === "regular").length,
    abstract: allEnriched.filter((e) => e.kindLabel === "abstract").length,
    static: allEnriched.filter((e) => e.kindLabel === "static").length
  };
  return /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entities-tab", children: [
    /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entities-tab__toolbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entities-tab__search", children: [
        /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "search", size: "sm" }),
        /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
          "input",
          {
            type: "text",
            placeholder: "\u041F\u043E\u0438\u0441\u043A \u043F\u043E id \u0438\u043B\u0438 \u0438\u043C\u0435\u043D\u0438\u2026",
            value: query,
            onChange: (e) => setQuery(e.target.value),
            spellCheck: false
          }
        ),
        query && /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
          "button",
          {
            className: "entities-tab__search-clear",
            onClick: () => setQuery(""),
            title: "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C",
            children: "\u2715"
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entities-tab__selects", children: [
        /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)(
          "select",
          {
            className: "entities-tab__select",
            value: kindFilter,
            onChange: (e) => setKindFilter(e.target.value),
            title: "\u0422\u0438\u043F \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0438",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("option", { value: "all", children: [
                "\u0412\u0441\u0435 (",
                totalCount,
                ")"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("option", { value: "regular", children: [
                "\u041E\u0431\u044B\u0447\u043D\u044B\u0435 (",
                kindCounts.regular,
                ")"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("option", { value: "abstract", children: [
                "\u0410\u0431\u0441\u0442\u0440\u0430\u043A\u0442\u043D\u044B\u0435 (",
                kindCounts.abstract,
                ")"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("option", { value: "static", children: [
                "\u0421\u0442\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0435 (",
                kindCounts.static,
                ")"
              ] })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)(
          "select",
          {
            className: "entities-tab__select",
            value: sortBy,
            onChange: (e) => setSortBy(e.target.value),
            title: "\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("option", { value: "attrs", children: "\u041F\u043E \u0430\u0442\u0440\u0438\u0431\u0443\u0442\u0430\u043C" }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("option", { value: "children", children: "\u041F\u043E \u043D\u0430\u0441\u043B\u0435\u0434\u043D\u0438\u043A\u0430\u043C" }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("option", { value: "name", children: "\u041F\u043E \u0438\u043C\u0435\u043D\u0438" }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("option", { value: "issues", children: "\u041F\u043E \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u0430\u043C" })
            ]
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entities-tab__count", children: [
      "\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u043E ",
      filteredCount,
      " \u0438\u0437 ",
      totalCount
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { className: "entities-tab__list", children: filtered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "details__empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "search_off", size: "lg" }),
      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { children: "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" }),
      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
        "button",
        {
          className: "btn btn--small",
          onClick: () => {
            setQuery("");
            setKindFilter("all");
          },
          children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u0438\u043B\u044C\u0442\u0440\u044B"
        }
      )
    ] }) : filtered.map((e) => {
      const isFav = entityFavorites.has(e.fqid);
      return /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)(
        "div",
        {
          className: "entity-row" + (e.isAbstract ? " entity-row--abstract" : "") + (e.isStatic ? " entity-row--static" : ""),
          onClick: () => openInCatalog(e.fqid),
          title: e.fqid,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entity-row__main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entity-row__id-row", children: [
                /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("span", { className: "entity-row__id", children: e.entityId }),
                e.isAbstract && /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("span", { className: "entity-row__kind-badge entity-row__kind-badge--abstract", children: "abstract" }),
                e.isStatic && /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("span", { className: "entity-row__kind-badge entity-row__kind-badge--static", children: "static" }),
                e.hasPii && /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                  "span",
                  {
                    className: "entity-row__badge entity-row__badge--pii",
                    title: "PII-\u0430\u0442\u0440\u0438\u0431\u0443\u0442\u044B",
                    children: /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "shield_lock", size: "sm" })
                  }
                ),
                e.hasIssues && /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                  "span",
                  {
                    className: "entity-row__badge entity-row__badge--issues",
                    title: "Lint issues",
                    children: /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "bug_report", size: "sm" })
                  }
                )
              ] }),
              e.name && e.name !== e.entityId && /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { className: "entity-row__name", children: e.name }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entity-row__meta", children: [
                e.inherits && /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)(
                  "span",
                  {
                    className: "entity-row__inherits",
                    title: `inherits ${e.inherits}`,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                        MIcon,
                        {
                          name: "arrow_upward",
                          size: "sm"
                        }
                      ),
                      e.inherits.split("/")[1]
                    ]
                  }
                ),
                e.childrenCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)(
                  "span",
                  {
                    className: "entity-row__children",
                    title: "\u041D\u0430\u0441\u043B\u0435\u0434\u043D\u0438\u043A\u0438",
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                        MIcon,
                        {
                          name: "account_tree",
                          size: "sm"
                        }
                      ),
                      e.childrenCount
                    ]
                  }
                ),
                e.mixinsCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)(
                  "span",
                  {
                    className: "entity-row__mixins",
                    title: "\u041C\u0438\u043A\u0441\u0438\u043D\u044B",
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "merge", size: "sm" }),
                      e.mixinsCount
                    ]
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entity-row__attrs", children: [
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { className: "entity-row__attrs-value", children: e.attributesCount }),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)("div", { className: "entity-row__attrs-label", children: "\u0430\u0442\u0440." })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime34.jsxs)("div", { className: "entity-row__actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                "button",
                {
                  className: "entity-row__action" + (isFav ? " active" : ""),
                  onClick: (ev) => {
                    ev.stopPropagation();
                    toggleFavorite(e.fqid);
                  },
                  title: isFav ? "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E" : "\u0412 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435",
                  children: /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                    MIcon,
                    {
                      name: isFav ? "star" : "star_border",
                      size: "sm",
                      fill: isFav
                    }
                  )
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                "button",
                {
                  className: "entity-row__action",
                  onClick: (ev) => {
                    ev.stopPropagation();
                    openInYaml(e.entityId);
                  },
                  title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0432 YAML",
                  children: /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "description", size: "sm" })
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(
                "button",
                {
                  className: "entity-row__action",
                  onClick: (ev) => {
                    ev.stopPropagation();
                    onOpenEntityHierarchy(e.fqid);
                  },
                  title: "\u0418\u0435\u0440\u0430\u0440\u0445\u0438\u044F",
                  children: /* @__PURE__ */ (0, import_jsx_runtime34.jsx)(MIcon, { name: "account_tree", size: "sm" })
                }
              )
            ] })
          ]
        },
        e.fqid
      );
    }) })
  ] });
}
var import_react42, import_jsx_runtime34;
var init_EntitiesTab = __esm({
  "src/web/components/panels/EntitiesTab.tsx"() {
    "use strict";
    import_react42 = __toESM(require_react());
    init_useGraphStore();
    init_useModelIndex();
    init_MIcon();
    import_jsx_runtime34 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/panels/SidePanel.tsx
function readWidth() {
  try {
    const raw = localStorage.getItem(WIDTH_KEY);
    if (!raw)
      return WIDTH_DEFAULT;
    const n = parseInt(raw, 10);
    if (!isFinite(n))
      return WIDTH_DEFAULT;
    return Math.max(WIDTH_MIN, Math.min(WIDTH_MAX, n));
  } catch {
    return WIDTH_DEFAULT;
  }
}
function SidePanel(props) {
  const panelNodeId = useGraphStore((s) => s.panelNodeId);
  const selectedEdgeId = useGraphStore((s) => s.selectedEdgeId);
  const panelOpen = useGraphStore((s) => s.panelOpen);
  const panelTab = useGraphStore((s) => s.panelTab);
  const viewMode = useGraphStore((s) => s.viewMode);
  const setPanelTab = useGraphStore((s) => s.setPanelTab);
  const setPanelOpen = useGraphStore((s) => s.setPanelOpen);
  const validationResults = useGraphStore((s) => s.validationResults);
  const [width, setWidth] = (0, import_react43.useState)(readWidth);
  const [resizing, setResizing] = (0, import_react43.useState)(false);
  const asideRef = (0, import_react43.useRef)(null);
  const panelNode = (0, import_react43.useMemo)(() => {
    if (!panelNodeId)
      return null;
    return props.visibleNodes.find((n) => n.id === panelNodeId) || props.allNodes.find((n) => n.id === panelNodeId) || null;
  }, [panelNodeId, props.visibleNodes, props.allNodes]);
  const panelEdge = (0, import_react43.useMemo)(() => {
    if (!selectedEdgeId)
      return null;
    return props.visibleEdges.find((e) => e.id === selectedEdgeId) || props.allEdges.find((e) => e.id === selectedEdgeId) || null;
  }, [selectedEdgeId, props.visibleEdges, props.allEdges]);
  const ruleViolationsFiltered = (0, import_react43.useMemo)(() => {
    if (!panelNode)
      return [];
    return props.ruleViolations.filter(
      (v) => v.fromId === panelNode.data.domainId || v.toId === panelNode.data.domainId
    );
  }, [props.ruleViolations, panelNode]);
  const breadcrumb = (0, import_react43.useMemo)(() => {
    if (panelTab === "edge" && panelEdge) {
      const kind = panelEdge.data?.kind;
      const label = panelEdge.data?.fullLabel || panelEdge.label || panelEdge.id;
      return {
        kind: kind === "linkage" ? "\u0421\u0432\u044F\u0437\u044C" : kind === "fqid" ? "FQID" : "\u0420\u0435\u0431\u0440\u043E",
        icon: kind === "linkage" ? "link" : "call_made",
        id: String(label)
      };
    }
    if (panelTab === "entities" && panelNode) {
      return {
        kind: "\u0421\u0443\u0449\u043D\u043E\u0441\u0442\u0438",
        icon: "category",
        id: panelNode.data.domainId
      };
    }
    if (panelNode) {
      return {
        kind: panelNode.data.nodeType === "domain" ? "\u0414\u043E\u043C\u0435\u043D" : panelNode.data.nodeType === "missing" ? "\u041E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442" : "\u0411\u0438\u0442\u044B\u0439",
        icon: panelNode.data.nodeType === "domain" ? "folder" : "warning",
        id: panelNode.data.domainId
      };
    }
    return null;
  }, [panelTab, panelNode, panelEdge]);
  const validationCount = (0, import_react43.useMemo)(() => {
    if (!panelNode || !validationResults)
      return 0;
    const v = validationResults.get(panelNode.data.domainId);
    return v?.diagnostics?.length || 0;
  }, [panelNode, validationResults]);
  const entitiesCount = (0, import_react43.useMemo)(() => {
    if (!panelNode)
      return 0;
    return props.entities.filter(
      (e) => e.domainId === panelNode.data.domainId
    ).length;
  }, [props.entities, panelNode]);
  const tabs = (0, import_react43.useMemo)(
    () => [
      {
        key: "details",
        label: "\u0414\u0435\u0442\u0430\u043B\u0438",
        icon: "info",
        badge: panelNode?.data.nodeType === "domain" && (validationCount > 0 || ruleViolationsFiltered.length > 0) ? validationCount + ruleViolationsFiltered.length : 0,
        badgeVariant: "danger",
        show: !!panelNode
      },
      {
        key: "edge",
        label: "\u0421\u0432\u044F\u0437\u044C",
        icon: "link",
        badge: 0,
        badgeVariant: "default",
        show: viewMode === "graph"
      },
      {
        key: "entities",
        label: "\u0421\u0443\u0449\u043D\u043E\u0441\u0442\u0438",
        icon: "category",
        badge: entitiesCount,
        badgeVariant: "success",
        show: !!panelNode && panelNode.data.nodeType === "domain"
      }
    ],
    [
      panelNode,
      validationCount,
      ruleViolationsFiltered.length,
      entitiesCount,
      viewMode
    ]
  );
  const visibleTabs = tabs.filter((t) => t.show);
  (0, import_react43.useEffect)(() => {
    if (panelTab === "entities" && !tabs.find((t) => t.key === "entities")?.show) {
      setPanelTab("details");
    }
    if (panelTab === "edge" && viewMode !== "graph") {
      setPanelTab("details");
    }
  }, [panelTab, tabs, viewMode, setPanelTab]);
  const startResize = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setResizing(true);
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev) => {
      const delta = startX - ev.clientX;
      const next = Math.max(
        WIDTH_MIN,
        Math.min(WIDTH_MAX, startW + delta)
      );
      setWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      try {
        localStorage.setItem(
          WIDTH_KEY,
          String(
            Math.max(
              WIDTH_MIN,
              Math.min(
                WIDTH_MAX,
                parseInt(
                  String(asideRef.current?.offsetWidth || startW),
                  10
                ) || startW
              )
            )
          )
        );
      } catch {
      }
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };
  (0, import_react43.useEffect)(() => {
    if (!panelOpen)
      return;
    const handler = (e) => {
      const target = e.target;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable)
          return;
      }
      if (e.altKey && (e.key === "1" || e.key === "2" || e.key === "3")) {
        const idx = parseInt(e.key, 10) - 1;
        const tab = visibleTabs[idx];
        if (tab) {
          e.preventDefault();
          setPanelTab(tab.key);
        }
        return;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [panelOpen, visibleTabs, setPanelTab]);
  if (!panelOpen)
    return null;
  return /* @__PURE__ */ (0, import_jsx_runtime35.jsxs)(
    "aside",
    {
      ref: asideRef,
      className: "side-panel open" + (resizing ? " side-panel--resizing" : ""),
      style: { width },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime35.jsxs)("div", { className: "side-panel__header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime35.jsx)("div", { className: "side-panel__tabs", children: visibleTabs.map((t, i) => /* @__PURE__ */ (0, import_jsx_runtime35.jsxs)(
            "button",
            {
              className: "side-panel__tab" + (panelTab === t.key ? " active" : ""),
              onClick: () => setPanelTab(t.key),
              title: `${t.label} (Alt+${i + 1})`,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(MIcon, { name: t.icon, size: "sm" }),
                /* @__PURE__ */ (0, import_jsx_runtime35.jsx)("span", { children: t.label }),
                t.badge > 0 && /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
                  "span",
                  {
                    className: "side-panel__tab-badge side-panel__tab-badge--" + t.badgeVariant,
                    children: t.badge > 99 ? "99+" : t.badge
                  }
                )
              ]
            },
            t.key
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
            "button",
            {
              className: "btn btn--icon",
              onClick: () => setPanelOpen(false),
              title: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u043F\u0430\u043D\u0435\u043B\u044C (Esc)",
              children: "\u2715"
            }
          )
        ] }),
        breadcrumb && /* @__PURE__ */ (0, import_jsx_runtime35.jsxs)("div", { className: "side-panel__breadcrumb", children: [
          /* @__PURE__ */ (0, import_jsx_runtime35.jsxs)(
            "span",
            {
              className: "side-panel__breadcrumb-kind side-panel__breadcrumb-kind--" + (panelNode?.data.nodeType === "domain" ? "domain" : panelNode?.data.nodeType === "missing" ? "missing" : panelNode?.data.nodeType === "broken" ? "broken" : "neutral"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(MIcon, { name: breadcrumb.icon, size: "sm" }),
                breadcrumb.kind
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime35.jsx)("code", { className: "side-panel__breadcrumb-id", title: breadcrumb.id, children: breadcrumb.id }),
          /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
            "button",
            {
              className: "side-panel__breadcrumb-copy",
              onClick: () => {
                navigator.clipboard.writeText(breadcrumb.id).then(
                  () => useGraphStore.getState().showSnackbar("\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E")
                ).catch(() => {
                });
              },
              title: "\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C ID",
              children: /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(MIcon, { name: "content_copy", size: "sm" })
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime35.jsxs)("div", { className: "side-panel__body", children: [
          /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
            "div",
            {
              className: "side-panel__pane" + (panelTab !== "details" ? " side-panel__pane--hidden" : ""),
              children: /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
                DetailsTab,
                {
                  node: panelNode,
                  allNodes: props.allNodes,
                  allEdges: props.allEdges,
                  ruleViolations: ruleViolationsFiltered
                }
              )
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
            "div",
            {
              className: "side-panel__pane" + (panelTab !== "edge" ? " side-panel__pane--hidden" : ""),
              children: /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
                EdgeTab,
                {
                  edge: panelEdge,
                  allNodes: props.allNodes
                }
              )
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
            "div",
            {
              className: "side-panel__pane" + (panelTab !== "entities" ? " side-panel__pane--hidden" : ""),
              children: /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
                EntitiesTab,
                {
                  node: panelNode,
                  entities: props.entities,
                  entityIndex: props.entityIndex,
                  onOpenEntityHierarchy: props.onOpenEntityHierarchy
                }
              )
            }
          ),
          panelNode && panelNode.data.domainId && /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
            PinButton,
            {
              target: `domain:${panelNode.data.domainId}`,
              domainId: panelNode.data.domainId,
              kind: "domain",
              label: panelNode.data.domainId
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime35.jsx)(
          "div",
          {
            className: "side-panel__resizer" + (resizing ? " side-panel__resizer--active" : ""),
            onMouseDown: startResize,
            title: "\u041F\u043E\u0442\u044F\u043D\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0448\u0438\u0440\u0438\u043D\u0443"
          }
        )
      ]
    }
  );
}
var import_react43, import_jsx_runtime35, WIDTH_MIN, WIDTH_MAX, WIDTH_DEFAULT, WIDTH_KEY;
var init_SidePanel = __esm({
  "src/web/components/panels/SidePanel.tsx"() {
    "use strict";
    import_react43 = __toESM(require_react());
    init_useGraphStore();
    init_MIcon();
    init_DetailsTab();
    init_EdgeTab();
    init_EntitiesTab();
    init_PinButton();
    import_jsx_runtime35 = __toESM(require_jsx_runtime());
    WIDTH_MIN = 360;
    WIDTH_MAX = 720;
    WIDTH_DEFAULT = 480;
    WIDTH_KEY = "dg-panel-width";
  }
});

// src/web/components/layout/domain-list/DomainListRow.tsx
var import_react44, import_jsx_runtime36, DomainListRow;
var init_DomainListRow = __esm({
  "src/web/components/layout/domain-list/DomainListRow.tsx"() {
    "use strict";
    import_react44 = __toESM(require_react());
    init_useGraphStore();
    init_MIcon();
    init_open_file();
    init_format();
    init_annotations();
    import_jsx_runtime36 = __toESM(require_jsx_runtime());
    DomainListRow = import_react44.default.memo(function DomainListRow2({
      domain,
      isActive,
      isFocused,
      compact,
      onSelect
    }) {
      const d = domain;
      const isProblematic = d.node.data.nodeType !== "domain";
      const isDisabled = d.statusNormalized === "disabled";
      const staleCount = useGraphStore((s) => s.freshnessMap.get(d.domainId));
      const [annCount, setAnnCount] = (0, import_react44.useState)(0);
      (0, import_react44.useEffect)(() => {
        let cancelled = false;
        const load = () => {
          annotationsStore.list().then((list) => {
            if (cancelled)
              return;
            const cnt = list.filter(
              (a) => a.domainId === d.domainId && !a.resolvedAt
            ).length;
            setAnnCount(cnt);
          }).catch(() => {
          });
        };
        load();
        const unsub = annotationsStore.subscribe(load);
        return () => {
          cancelled = true;
          unsub();
        };
      }, [d.domainId]);
      const openSchema = (e) => {
        e.stopPropagation();
        if (isProblematic)
          return;
        const st = useGraphStore.getState();
        st.setDomainSchemaDomainId(d.domainId);
        st.setDomainSchemaOpen(true);
      };
      const openFile = (e) => {
        e.stopPropagation();
        if (!d.filePath)
          return;
        openFileInEditor(d.filePath, null, d.domainId);
      };
      const openGraph = (e) => {
        e.stopPropagation();
        if (isProblematic)
          return;
        const st = useGraphStore.getState();
        st.pushNav(d.domainId);
        st.setSelectedNodeId(d.node.id);
        st.setFocusNode(d.node.id);
        st.setPendingCenterNodeId(d.node.id);
        st.setViewMode("graph");
      };
      const toggleFav = (e) => {
        e.stopPropagation();
        useGraphStore.getState().toggleBookmark(d.node.id);
      };
      const openEntityInCatalog = (e, fqid) => {
        e.stopPropagation();
        const st = useGraphStore.getState();
        st.setEntityCatalogInitialFqid(fqid);
        st.setEntityCatalogOpen(true);
      };
      const cls = [
        "domain-list-row",
        isActive ? "domain-list-row--active" : "",
        isFocused ? "domain-list-row--focused" : "",
        isProblematic ? "domain-list-row--problematic" : "",
        d.isFavorite ? "domain-list-row--fav" : "",
        isDisabled ? "domain-list-row--disabled" : "",
        compact ? "domain-list-row--compact" : ""
      ].filter(Boolean).join(" ");
      return /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(
        "div",
        {
          className: cls,
          onClick: () => !isProblematic && onSelect(),
          title: d.description || void 0,
          "data-node-id": d.node.id,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("div", { className: "domain-list-row__star", children: d.isFavorite && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "star", size: "sm", fill: true }) }),
            /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__name-row", children: [
                /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("span", { className: "domain-list-row__name", children: d.name || d.domainId }),
                isProblematic && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                  "span",
                  {
                    className: "domain-list-row__kind-badge domain-list-row__kind-badge--" + d.node.data.nodeType,
                    children: d.node.data.nodeType === "missing" ? "missing" : "broken"
                  }
                ),
                d.hasDraft && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "domain-list-row__badge domain-list-row__badge--draft",
                    onClick: (e) => {
                      e.stopPropagation();
                      if (d.filePath) {
                        openFileInEditor(d.filePath, null, d.domainId);
                      }
                    },
                    title: "\u0415\u0441\u0442\u044C \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u2014 \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440",
                    children: /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "edit_note", size: "sm" })
                  }
                ),
                d.status && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                  "span",
                  {
                    className: "domain-list-row__kind-badge domain-list-row__kind-badge--" + d.statusNormalized,
                    title: isDisabled ? "\u0414\u043E\u043C\u0435\u043D \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D" : "\u0414\u043E\u043C\u0435\u043D \u0432\u043A\u043B\u044E\u0447\u0451\u043D",
                    children: isDisabled ? "OFF" : "ON"
                  }
                ),
                annCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(
                  "span",
                  {
                    className: "domain-list-row__badge domain-list-row__badge--annotation",
                    title: `${annCount} \u043E\u0442\u043A\u0440\u044B\u0442\u044B\u0445 TODO-\u0437\u0430\u043C\u0435\u0442\u043E\u043A`,
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 3,
                      fontSize: 11,
                      padding: "1px 5px",
                      borderRadius: 4,
                      background: "rgba(245, 158, 11, 0.15)",
                      color: "#f59e0b"
                    },
                    children: [
                      "\u{1F4CC} ",
                      annCount
                    ]
                  }
                ),
                staleCount && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("span", { className: "badge badge--warn", title: `${staleCount} \u0441\u0441\u044B\u043B\u043E\u043A \u0443\u0441\u0442\u0430\u0440\u0435\u043B\u0438`, children: [
                  "\u21BB ",
                  staleCount
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__id-row", children: [
                /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("code", { className: "domain-list-row__id", children: d.domainId }),
                d.updatedAt && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(
                  "span",
                  {
                    className: "domain-list-row__updated",
                    title: new Date(d.updatedAt).toLocaleString("ru-RU"),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "schedule", size: "sm" }),
                      relativeTimeShort(d.updatedAt)
                    ]
                  }
                )
              ] }),
              !compact && d.description && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("div", { className: "domain-list-row__description", title: d.description, children: d.description }),
              d.entityMatches && d.entityMatches.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__entity-matches", children: [
                /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "data_object", size: "sm" }),
                d.entityMatches.slice(0, 4).map((e) => /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "domain-list-row__entity-chip",
                    onClick: (ev) => openEntityInCatalog(ev, e.fqid),
                    title: `\u041E\u0442\u043A\u0440\u044B\u0442\u044C \xAB${e.entityId}\xBB`,
                    children: e.entityId
                  },
                  e.fqid
                )),
                d.entityMatches.length > 4 && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(
                  "span",
                  {
                    className: "domain-list-row__entity-chip domain-list-row__entity-chip--more",
                    title: d.entityMatches.slice(4).map((e) => e.entityId).join(", "),
                    children: [
                      "+",
                      d.entityMatches.length - 4
                    ]
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__meta", children: [
              d.health != null && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                "span",
                {
                  className: "domain-list-row__health domain-list-row__health--" + d.healthLevel,
                  title: `Health ${d.health}/100`,
                  children: d.health
                }
              ),
              d.isInvalid && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                "span",
                {
                  className: "domain-list-row__flag domain-list-row__flag--err",
                  title: "\u041D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0439",
                  children: /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "cancel", size: "sm" })
                }
              ),
              d.lintErrors > 0 && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(
                "span",
                {
                  className: "domain-list-row__flag domain-list-row__flag--err",
                  title: `${d.lintErrors} lint errors`,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "error", size: "sm" }),
                    d.lintErrors
                  ]
                }
              ),
              d.piiCritical > 0 && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(
                "span",
                {
                  className: "domain-list-row__flag domain-list-row__flag--warn",
                  title: `${d.piiCritical} PII critical`,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "shield_lock", size: "sm" }),
                    d.piiCritical
                  ]
                }
              ),
              d.author && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__author", title: `\u0410\u0432\u0442\u043E\u0440: ${d.author}`, children: [
                /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "person", size: "sm" }),
                /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("span", { children: d.author })
              ] }),
              !compact && d.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__tags", children: [
                d.tags.slice(0, 2).map((t) => /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("span", { className: "domain-list-row__tag", children: t }, t)),
                d.tags.length > 2 && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(
                  "span",
                  {
                    className: "domain-list-row__tag",
                    title: d.tags.slice(2).join(", "),
                    children: [
                      "+",
                      d.tags.length - 2
                    ]
                  }
                )
              ] }),
              d.entitiesCount != null && !isProblematic && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__entities", children: [
                d.entitiesCount,
                !compact && " " + plural(d.entitiesCount, "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u044C", "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439")
              ] })
            ] }),
            d.version && !compact && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)("div", { className: "domain-list-row__version", children: [
              "v",
              d.version
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("div", { className: "domain-list-row__actions", children: !isProblematic && /* @__PURE__ */ (0, import_jsx_runtime36.jsxs)(import_jsx_runtime36.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("button", { onClick: openSchema, title: "\u0421\u0445\u0435\u043C\u0430 \u0434\u043E\u043C\u0435\u043D\u0430", children: /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "menu_book", size: "sm" }) }),
              d.filePath && /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("button", { onClick: openFile, title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B", children: /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "description", size: "sm" }) }),
              /* @__PURE__ */ (0, import_jsx_runtime36.jsx)("button", { onClick: openGraph, title: "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043D\u0430 \u0433\u0440\u0430\u0444\u0435", children: /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "my_location", size: "sm" }) }),
              /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                "button",
                {
                  onClick: toggleFav,
                  title: d.isFavorite ? "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E" : "\u0412 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435",
                  className: "domain-list-row__fav-btn" + (d.isFavorite ? " active" : ""),
                  children: /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                    MIcon,
                    {
                      name: d.isFavorite ? "star" : "star_border",
                      size: "sm",
                      fill: d.isFavorite
                    }
                  )
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(
                "button",
                {
                  onClick: (e) => {
                    e.stopPropagation();
                    useGraphStore.getState().setDeleteDomainTarget({
                      domainId: d.domainId
                    });
                  },
                  title: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0434\u043E\u043C\u0435\u043D",
                  className: "domain-list-row__delete-btn",
                  children: /* @__PURE__ */ (0, import_jsx_runtime36.jsx)(MIcon, { name: "delete", size: "sm" })
                }
              )
            ] }) })
          ]
        }
      );
    });
  }
});

// src/web/components/layout/domain-list/DomainTableRow.tsx
var import_react45, import_jsx_runtime37, DomainTableRow;
var init_DomainTableRow = __esm({
  "src/web/components/layout/domain-list/DomainTableRow.tsx"() {
    "use strict";
    import_react45 = __toESM(require_react());
    init_useGraphStore();
    init_MIcon();
    init_open_file();
    init_format();
    init_useModelIndex();
    import_jsx_runtime37 = __toESM(require_jsx_runtime());
    DomainTableRow = import_react45.default.memo(function DomainTableRow2({
      domain,
      isActive,
      isFocused,
      isChecked,
      onSelect,
      onToggleCheck
    }) {
      const d = domain;
      const status = d.statusNormalized;
      const isDisabled = status === "disabled";
      const { index } = useModelIndex();
      const openSchema = (e) => {
        e.stopPropagation();
        const st = useGraphStore.getState();
        st.setDomainSchemaDomainId(d.domainId);
        st.setDomainSchemaOpen(true);
      };
      const openFile = (e) => {
        e.stopPropagation();
        if (!d.filePath)
          return;
        openFileInEditor(d.filePath, null, d.domainId);
      };
      const toggleFav = (e) => {
        e.stopPropagation();
        useGraphStore.getState().toggleBookmark(d.node.id);
      };
      const toggleStatus = async (e) => {
        e.stopPropagation();
        try {
          const res = await fetch("/api/toggle-domain-status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ domainId: d.domainId })
          });
          if (!res.ok) {
            useGraphStore.getState().showSnackbar("\u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043C\u0435\u043D\u044B \u0441\u0442\u0430\u0442\u0443\u0441\u0430");
            return;
          }
          useGraphStore.getState().refreshGraphFromServer(index, true).catch(() => {
          });
        } catch {
        }
      };
      return /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)(
        "tr",
        {
          className: "domain-table-row" + (isActive ? " domain-table-row--active" : "") + (isFocused ? " domain-table-row--focused" : "") + (isDisabled ? " domain-table-row--disabled" : ""),
          onClick: onSelect,
          "data-node-id": d.node.id,
          title: d.description || d.domainId,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__check-cell", children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
              "input",
              {
                type: "checkbox",
                checked: isChecked,
                onChange: onToggleCheck,
                onClick: (e) => e.stopPropagation(),
                "aria-label": `\u0412\u044B\u0431\u0440\u0430\u0442\u044C ${d.domainId}`
              }
            ) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__star-cell", children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
              "button",
              {
                className: "domain-table-row__star" + (d.isFavorite ? " active" : ""),
                onClick: toggleFav,
                title: d.isFavorite ? "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E" : "\u0412 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435",
                children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
                  MIcon,
                  {
                    name: d.isFavorite ? "star" : "star_border",
                    size: "sm",
                    fill: d.isFavorite
                  }
                )
              }
            ) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)("td", { className: "domain-table-row__name-cell", children: [
              /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)("div", { className: "domain-table-row__name-row", children: [
                /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__name", children: d.name || d.domainId }),
                d.hasDraft && /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__badge domain-table-row__badge--draft", children: "\u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("code", { className: "domain-table-row__id", title: d.domainId, children: d.domainId })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__num-cell", children: d.version ? /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)("span", { className: "domain-table-row__version", children: [
              "v",
              d.version
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__dash", children: "\u2014" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__num-cell", children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
              "span",
              {
                className: "domain-table-row__entities" + (d.entitiesCount === 0 ? " domain-table-row__entities--zero" : ""),
                title: `${d.entitiesCount} ${plural(d.entitiesCount, "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u044C", "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439")}`,
                children: d.entitiesCount
              }
            ) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__num-cell", children: d.attrs > 0 ? d.attrs : /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__dash", children: "\u2014" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__num-cell", children: d.views > 0 ? d.views : /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__dash", children: "\u2014" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__health-cell", children: d.health != null ? /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
              "span",
              {
                className: "domain-table-row__health domain-table-row__health--" + d.healthLevel,
                title: `Health ${d.health}/100`,
                children: d.health
              }
            ) : /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__dash", children: "\u2014" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__badges-cell", children: /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)("div", { className: "domain-table-row__badges", children: [
              d.isInvalid && /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
                "span",
                {
                  className: "domain-table-row__badge domain-table-row__badge--err",
                  title: "\u041D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0439 \u0434\u043E\u043C\u0435\u043D",
                  children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(MIcon, { name: "cancel", size: "sm" })
                }
              ),
              d.lintErrors > 0 && /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)(
                "span",
                {
                  className: "domain-table-row__badge domain-table-row__badge--err",
                  title: `${d.lintErrors} lint errors`,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(MIcon, { name: "error", size: "sm" }),
                    d.lintErrors
                  ]
                }
              ),
              d.piiCritical > 0 && /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)(
                "span",
                {
                  className: "domain-table-row__badge domain-table-row__badge--warn",
                  title: `${d.piiCritical} PII critical`,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(MIcon, { name: "shield_lock", size: "sm" }),
                    d.piiCritical
                  ]
                }
              )
            ] }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__tags-cell", children: /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)("div", { className: "domain-table-row__tags", children: [
              d.tags.slice(0, 2).map((t) => /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__tag", children: t }, t)),
              d.tags.length > 2 && /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)(
                "span",
                {
                  className: "domain-table-row__tag",
                  title: d.tags.join(", "),
                  children: [
                    "+",
                    d.tags.length - 2
                  ]
                }
              )
            ] }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__author-cell", children: d.author ? /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__author", title: d.author, children: d.author }) : /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__dash", children: "\u2014" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__updated-cell", children: d.updatedAt ? /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { title: new Date(d.updatedAt).toLocaleString("ru-RU"), children: relativeTimeShort(d.updatedAt) }) : /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("span", { className: "domain-table-row__dash", children: "\u2014" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsx)("td", { className: "domain-table-row__status-cell", children: d.status && /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
              "button",
              {
                className: "domain-table-row__status domain-table-row__status--" + status,
                onClick: toggleStatus,
                title: isDisabled ? "\u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0434\u043E\u043C\u0435\u043D" : "\u0412\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0434\u043E\u043C\u0435\u043D",
                children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
                  MIcon,
                  {
                    name: isDisabled ? "pause_circle" : "play_circle",
                    size: "sm"
                  }
                )
              }
            ) }),
            /* @__PURE__ */ (0, import_jsx_runtime37.jsxs)("td", { className: "domain-table-row__actions-cell", children: [
              /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
                "button",
                {
                  className: "domain-table-row__action",
                  onClick: openSchema,
                  title: "\u0421\u0445\u0435\u043C\u0430 \u0434\u043E\u043C\u0435\u043D\u0430",
                  children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(MIcon, { name: "menu_book", size: "sm" })
                }
              ),
              d.filePath && /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(
                "button",
                {
                  className: "domain-table-row__action",
                  onClick: openFile,
                  title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B",
                  children: /* @__PURE__ */ (0, import_jsx_runtime37.jsx)(MIcon, { name: "description", size: "sm" })
                }
              )
            ] })
          ]
        }
      );
    });
  }
});

// src/web/components/layout/domain-list/types.ts
function hasActiveFilters(f) {
  return !!f.query.trim() || f.authors.size > 0 || f.tags.size > 0 || f.statuses.size > 0 || f.healthLevels.size > 0 || f.onlyPii || f.onlyLintErrors || f.onlyDrafts || f.onlyInvalid || f.onlyFavorites;
}
function countActiveFilters(f) {
  let n = 0;
  if (f.query.trim())
    n++;
  n += f.authors.size;
  n += f.tags.size;
  n += f.statuses.size;
  n += f.healthLevels.size;
  if (f.onlyPii)
    n++;
  if (f.onlyLintErrors)
    n++;
  if (f.onlyDrafts)
    n++;
  if (f.onlyInvalid)
    n++;
  if (f.onlyFavorites)
    n++;
  return n;
}
function loadFilters() {
  try {
    const raw = localStorage.getItem(FILTERS_KEY);
    if (!raw)
      return EMPTY_DOMAIN_FILTERS;
    const p = JSON.parse(raw);
    return {
      query: "",
      // query живёт в сторе (listSearchQuery)
      authors: new Set(Array.isArray(p.authors) ? p.authors : []),
      tags: new Set(Array.isArray(p.tags) ? p.tags : []),
      statuses: new Set(
        (Array.isArray(p.statuses) ? p.statuses : []).filter(
          (s) => s === "enabled" || s === "disabled"
        )
      ),
      healthLevels: new Set(
        (Array.isArray(p.healthLevels) ? p.healthLevels : []).filter(
          (h) => h === "good" || h === "mid" || h === "bad" || h === "unknown"
        )
      ),
      onlyPii: !!p.onlyPii,
      onlyLintErrors: !!p.onlyLintErrors,
      onlyDrafts: !!p.onlyDrafts,
      onlyInvalid: !!p.onlyInvalid,
      onlyFavorites: !!p.onlyFavorites
    };
  } catch {
    return EMPTY_DOMAIN_FILTERS;
  }
}
function saveFilters(f) {
  try {
    const p = {
      authors: Array.from(f.authors),
      tags: Array.from(f.tags),
      statuses: Array.from(f.statuses),
      healthLevels: Array.from(f.healthLevels),
      onlyPii: f.onlyPii,
      onlyLintErrors: f.onlyLintErrors,
      onlyDrafts: f.onlyDrafts,
      onlyInvalid: f.onlyInvalid,
      onlyFavorites: f.onlyFavorites
    };
    localStorage.setItem(FILTERS_KEY, JSON.stringify(p));
  } catch {
  }
}
function loadViewPrefs() {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw)
      return DEFAULT_VIEW;
    return { ...DEFAULT_VIEW, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VIEW;
  }
}
function saveViewPrefs(p) {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(p));
  } catch {
  }
}
var EMPTY_DOMAIN_FILTERS, SORT_LABELS, GROUPING_LABELS, HEALTH_LABELS, FILTERS_KEY, VIEW_KEY, DEFAULT_VIEW;
var init_types3 = __esm({
  "src/web/components/layout/domain-list/types.ts"() {
    "use strict";
    EMPTY_DOMAIN_FILTERS = {
      query: "",
      authors: /* @__PURE__ */ new Set(),
      tags: /* @__PURE__ */ new Set(),
      statuses: /* @__PURE__ */ new Set(),
      healthLevels: /* @__PURE__ */ new Set(),
      onlyPii: false,
      onlyLintErrors: false,
      onlyDrafts: false,
      onlyInvalid: false,
      onlyFavorites: false
    };
    SORT_LABELS = {
      default: "\u041F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
      name: "\u041F\u043E \u0438\u043C\u0435\u043D\u0438",
      version: "\u041F\u043E \u0432\u0435\u0440\u0441\u0438\u0438",
      updated: "\u041F\u043E \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044E",
      entities: "\u041F\u043E \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u044F\u043C",
      health: "\u041F\u043E health",
      views: "\u041F\u043E views",
      attributes: "\u041F\u043E \u0430\u0442\u0440\u0438\u0431\u0443\u0442\u0430\u043C"
    };
    GROUPING_LABELS = {
      flat: "\u041F\u043B\u043E\u0441\u043A\u0438\u0439 \u0441\u043F\u0438\u0441\u043E\u043A",
      namespace: "\u041F\u043E \u043D\u0435\u0439\u043C\u0441\u043F\u0435\u0439\u0441\u0430\u043C",
      folder: "\u041F\u043E \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430\u043C",
      tree: "\u0414\u0435\u0440\u0435\u0432\u043E \u0438\u0434\u0435\u043D\u0442\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u043E\u0432"
    };
    HEALTH_LABELS = {
      good: "\u0425\u043E\u0440\u043E\u0448\u0435\u0435 (80+)",
      mid: "\u0421\u0440\u0435\u0434\u043D\u0435\u0435 (50\u201379)",
      bad: "\u041F\u043B\u043E\u0445\u043E\u0435 (< 50)",
      unknown: "\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445"
    };
    FILTERS_KEY = "dg-domain-filters-v2";
    VIEW_KEY = "dg-domain-view-v2";
    DEFAULT_VIEW = {
      viewMode: "cards",
      grouping: "flat",
      sortKey: "default",
      sortDir: "asc",
      density: "comfortable",
      filtersOpen: false
    };
  }
});

// src/web/components/layout/domain-list/DomainFiltersPanel.tsx
function FilterGroup({
  title,
  icon,
  activeCount,
  collapsed,
  onToggle,
  children
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)("div", { className: "entity-catalog-group entity-catalog-group--collapsible", children: [
    /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)(
      "button",
      {
        type: "button",
        className: "entity-catalog-group__header",
        onClick: onToggle,
        "aria-expanded": !collapsed,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("span", { className: "material-symbols-outlined mi-sm entity-catalog-group__chevron", children: "chevron_right" }),
          /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("span", { className: "material-symbols-outlined mi-sm", children: icon }),
          /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("span", { className: "entity-catalog-group__title-text", children: title }),
          activeCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("span", { className: "entity-catalog-group__active-badge", children: activeCount })
        ]
      }
    ),
    !collapsed && /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("div", { className: "entity-catalog-group__body", children })
  ] });
}
function FilterChip({ label, count, active, onClick, icon }) {
  return /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)(
    "button",
    {
      type: "button",
      className: "entity-catalog-chip" + (active ? " active" : ""),
      onClick,
      children: [
        icon && /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(MIcon, { name: icon, size: "sm" }),
        /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("span", { className: "entity-catalog-chip__label", children: label }),
        /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("span", { className: "entity-catalog-chip__count", children: count })
      ]
    }
  );
}
function DomainFiltersPanel({
  domains,
  filters,
  onChange,
  onReset
}) {
  const [collapsedGroups, setCollapsedGroups] = (0, import_react46.useState)(
    () => /* @__PURE__ */ new Set(["authors", "tags"])
  );
  const toggleGroup = (0, import_react46.useCallback)((id) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id))
        next.delete(id);
      else
        next.add(id);
      return next;
    });
  }, []);
  const facets = (0, import_react46.useMemo)(() => {
    const authorsMap = /* @__PURE__ */ new Map();
    const tagsMap = /* @__PURE__ */ new Map();
    const statusCounts = {
      enabled: 0,
      disabled: 0
    };
    const healthCounts = {
      good: 0,
      mid: 0,
      bad: 0,
      unknown: 0
    };
    let piiDomains = 0;
    let lintErrDomains = 0;
    let draftDomains = 0;
    let invalidDomains = 0;
    let favDomains = 0;
    for (const d of domains) {
      if (d.author) {
        const k = d.author.toLowerCase();
        const cur = authorsMap.get(k);
        if (cur)
          cur.count++;
        else
          authorsMap.set(k, { label: d.author, count: 1 });
      }
      for (const t of d.tags) {
        const k = t.toLowerCase();
        const cur = tagsMap.get(k);
        if (cur)
          cur.count++;
        else
          tagsMap.set(k, { label: t, count: 1 });
      }
      statusCounts[d.statusNormalized]++;
      healthCounts[d.healthLevel]++;
      if (d.piiCritical > 0)
        piiDomains++;
      if (d.lintErrors > 0)
        lintErrDomains++;
      if (d.hasDraft)
        draftDomains++;
      if (d.isInvalid)
        invalidDomains++;
      if (d.isFavorite)
        favDomains++;
    }
    return {
      authors: Array.from(authorsMap.entries()).sort((a, b) => b[1].count - a[1].count).map(([k, v]) => ({ value: k, ...v })),
      tags: Array.from(tagsMap.entries()).sort((a, b) => b[1].count - a[1].count).map(([k, v]) => ({ value: k, ...v })),
      statusCounts,
      healthCounts,
      piiDomains,
      lintErrDomains,
      draftDomains,
      invalidDomains,
      favDomains
    };
  }, [domains]);
  const toggle = (set, v) => {
    const next = new Set(set);
    if (next.has(v))
      next.delete(v);
    else
      next.add(v);
    return next;
  };
  return /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)("div", { className: "domain-filters-panel", children: [
    /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)("div", { className: "domain-filters-panel__head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)("div", { className: "domain-filters-panel__title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(MIcon, { name: "tune", size: "sm" }),
        "\u0424\u0438\u043B\u044C\u0442\u0440\u044B"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)(
        "button",
        {
          className: "domain-filters-panel__reset",
          onClick: onReset,
          title: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u044B",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(MIcon, { name: "filter_alt_off", size: "sm" }),
            "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C"
          ]
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)("div", { className: "domain-filters-panel__body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
        FilterGroup,
        {
          id: "flags",
          title: "\u0411\u044B\u0441\u0442\u0440\u044B\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u044B",
          icon: "bolt",
          activeCount: [filters.onlyPii, filters.onlyLintErrors, filters.onlyDrafts, filters.onlyInvalid, filters.onlyFavorites].filter(Boolean).length,
          collapsed: collapsedGroups.has("flags"),
          onToggle: () => toggleGroup("flags"),
          children: /* @__PURE__ */ (0, import_jsx_runtime38.jsxs)("div", { className: "entity-catalog-chips", children: [
            filters.onlyPii || facets.piiDomains > 0 ? /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
              FilterChip,
              {
                label: "PII critical",
                icon: "shield_lock",
                count: facets.piiDomains,
                active: filters.onlyPii,
                onClick: () => onChange({ ...filters, onlyPii: !filters.onlyPii })
              }
            ) : null,
            filters.onlyLintErrors || facets.lintErrDomains > 0 ? /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
              FilterChip,
              {
                label: "Lint errors",
                icon: "error",
                count: facets.lintErrDomains,
                active: filters.onlyLintErrors,
                onClick: () => onChange({
                  ...filters,
                  onlyLintErrors: !filters.onlyLintErrors
                })
              }
            ) : null,
            filters.onlyDrafts || facets.draftDomains > 0 ? /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
              FilterChip,
              {
                label: "\u0421 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u043E\u043C",
                icon: "edit_note",
                count: facets.draftDomains,
                active: filters.onlyDrafts,
                onClick: () => onChange({
                  ...filters,
                  onlyDrafts: !filters.onlyDrafts
                })
              }
            ) : null,
            filters.onlyInvalid || facets.invalidDomains > 0 ? /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
              FilterChip,
              {
                label: "\u041D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0435",
                icon: "cancel",
                count: facets.invalidDomains,
                active: filters.onlyInvalid,
                onClick: () => onChange({
                  ...filters,
                  onlyInvalid: !filters.onlyInvalid
                })
              }
            ) : null,
            filters.onlyFavorites || facets.favDomains > 0 ? /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
              FilterChip,
              {
                label: "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435",
                icon: "star",
                count: facets.favDomains,
                active: filters.onlyFavorites,
                onClick: () => onChange({
                  ...filters,
                  onlyFavorites: !filters.onlyFavorites
                })
              }
            ) : null
          ] })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
        FilterGroup,
        {
          id: "status",
          title: "\u0421\u0442\u0430\u0442\u0443\u0441",
          icon: "toggle_on",
          activeCount: filters.statuses.size,
          collapsed: collapsedGroups.has("status"),
          onToggle: () => toggleGroup("status"),
          children: /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("div", { className: "entity-catalog-chips", children: ["enabled", "disabled"].map((s) => /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
            FilterChip,
            {
              label: s === "enabled" ? "\u0412\u043A\u043B\u044E\u0447\u0451\u043D" : "\u0412\u044B\u043A\u043B\u044E\u0447\u0435\u043D",
              icon: s === "enabled" ? "play_circle" : "pause_circle",
              count: facets.statusCounts[s],
              active: filters.statuses.has(s),
              onClick: () => onChange({
                ...filters,
                statuses: toggle(filters.statuses, s)
              })
            },
            s
          )) })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
        FilterGroup,
        {
          id: "health",
          title: "Health",
          icon: "favorite",
          activeCount: filters.healthLevels.size,
          collapsed: collapsedGroups.has("health"),
          onToggle: () => toggleGroup("health"),
          children: /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("div", { className: "entity-catalog-chips", children: ["good", "mid", "bad", "unknown"].map((h) => /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
            FilterChip,
            {
              label: HEALTH_LABELS[h],
              icon: h === "good" ? "sentiment_satisfied" : h === "mid" ? "sentiment_neutral" : h === "bad" ? "sentiment_dissatisfied" : "help",
              count: facets.healthCounts[h],
              active: filters.healthLevels.has(h),
              onClick: () => onChange({
                ...filters,
                healthLevels: toggle(filters.healthLevels, h)
              })
            },
            h
          )) })
        }
      ),
      facets.authors.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
        FilterGroup,
        {
          id: "authors",
          title: "\u0410\u0432\u0442\u043E\u0440\u044B",
          icon: "person",
          activeCount: filters.authors.size,
          collapsed: collapsedGroups.has("authors"),
          onToggle: () => toggleGroup("authors"),
          children: /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("div", { className: "entity-catalog-chips entity-catalog-chips--scrollable", children: facets.authors.map((a) => /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
            FilterChip,
            {
              label: a.label,
              count: a.count,
              active: filters.authors.has(a.value),
              onClick: () => onChange({
                ...filters,
                authors: toggle(filters.authors, a.value)
              })
            },
            a.value
          )) })
        }
      ),
      facets.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
        FilterGroup,
        {
          id: "tags",
          title: "\u0422\u0435\u0433\u0438",
          icon: "label",
          activeCount: filters.tags.size,
          collapsed: collapsedGroups.has("tags"),
          onToggle: () => toggleGroup("tags"),
          children: /* @__PURE__ */ (0, import_jsx_runtime38.jsx)("div", { className: "entity-catalog-chips entity-catalog-chips--scrollable", children: facets.tags.map((t) => /* @__PURE__ */ (0, import_jsx_runtime38.jsx)(
            FilterChip,
            {
              label: t.label,
              count: t.count,
              active: filters.tags.has(t.value),
              onClick: () => onChange({
                ...filters,
                tags: toggle(filters.tags, t.value)
              })
            },
            t.value
          )) })
        }
      )
    ] })
  ] });
}
var import_react46, import_jsx_runtime38;
var init_DomainFiltersPanel = __esm({
  "src/web/components/layout/domain-list/DomainFiltersPanel.tsx"() {
    "use strict";
    import_react46 = __toESM(require_react());
    init_MIcon();
    init_types3();
    import_jsx_runtime38 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/domain-list/DomainTreeView.tsx
function DomainTreeView({ nodes, panelNodeId, focusedId, compact, onSelect }) {
  const [collapsed, setCollapsed] = (0, import_react47.useState)(/* @__PURE__ */ new Set());
  const toggle = (path) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(path))
      next.delete(path);
    else
      next.add(path);
    return next;
  });
  const renderRow = (d, indent) => /* @__PURE__ */ (0, import_jsx_runtime39.jsx)("div", { style: { paddingLeft: indent }, children: /* @__PURE__ */ (0, import_jsx_runtime39.jsx)(
    DomainListRow,
    {
      domain: d,
      isActive: panelNodeId === d.node.id,
      isFocused: focusedId === d.node.id,
      compact,
      onSelect: () => onSelect(d)
    }
  ) }, d.node.id);
  const renderNode = (node, depth) => {
    const isCollapsed = collapsed.has(node.path);
    const indent = depth * 18;
    return /* @__PURE__ */ (0, import_jsx_runtime39.jsxs)("div", { className: "domain-tree__branch", children: [
      /* @__PURE__ */ (0, import_jsx_runtime39.jsxs)(
        "button",
        {
          type: "button",
          className: "domain-tree__node",
          style: { paddingLeft: indent + 8 },
          onClick: () => toggle(node.path),
          title: isCollapsed ? "\u0420\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C" : "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime39.jsx)(MIcon, { name: isCollapsed ? "chevron_right" : "expand_more", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime39.jsx)(MIcon, { name: isCollapsed ? "folder" : "folder_open", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime39.jsx)("code", { className: "domain-tree__segment", children: node.label }),
            /* @__PURE__ */ (0, import_jsx_runtime39.jsx)("span", { className: "domain-tree__count", children: node.count })
          ]
        }
      ),
      !isCollapsed && /* @__PURE__ */ (0, import_jsx_runtime39.jsxs)(import_jsx_runtime39.Fragment, { children: [
        node.children.map((ch) => renderNode(ch, depth + 1)),
        node.domains.map((d) => renderRow(d, indent + 18))
      ] })
    ] }, node.path);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime39.jsx)("div", { className: "domain-tree", children: nodes.map((n) => renderNode(n, 0)) });
}
var import_react47, import_jsx_runtime39;
var init_DomainTreeView = __esm({
  "src/web/components/layout/domain-list/DomainTreeView.tsx"() {
    "use strict";
    import_react47 = __toESM(require_react());
    init_MIcon();
    init_DomainListRow();
    import_jsx_runtime39 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/domain-list/DomainList.tsx
function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
function escapeCsv(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function stamp() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:.]/g, "-");
}
function getNamespace(domainId) {
  return domainNamespace(domainId);
}
function DomainList({ healthMap }) {
  const nodes = useGraphStore((s) => s.nodes);
  const bookmarks = useGraphStore((s) => s.bookmarks);
  const validationResults = useGraphStore((s) => s.validationResults);
  const panelNodeId = useGraphStore((s) => s.panelNodeId);
  const { index } = useModelIndex();
  const { goto } = useNavigation();
  const storeQuery = useGraphStore((s) => s.listSearchQuery);
  const setStoreQuery = useGraphStore((s) => s.setListSearchQuery);
  const [filters, setFilters] = (0, import_react48.useState)(() => ({
    ...loadFilters(),
    query: storeQuery || ""
  }));
  const [viewPrefs, setViewPrefs] = (0, import_react48.useState)(() => loadViewPrefs());
  const [focusedIdx, setFocusedIdx] = (0, import_react48.useState)(-1);
  const [selectedForBulk, setSelectedForBulk] = (0, import_react48.useState)(
    () => /* @__PURE__ */ new Set()
  );
  const [filtersPanelOpen, setFiltersPanelOpen] = (0, import_react48.useState)(
    viewPrefs.filtersOpen
  );
  const searchInputRef = (0, import_react48.useRef)(null);
  const bodyRef = (0, import_react48.useRef)(null);
  const deferredQuery = (0, import_react48.useDeferredValue)(filters.query);
  (0, import_react48.useEffect)(() => {
    if (filters.query !== storeQuery) {
      setStoreQuery(filters.query);
    }
  }, [filters.query]);
  (0, import_react48.useEffect)(() => {
    if (storeQuery !== filters.query) {
      setFilters((f) => ({ ...f, query: storeQuery }));
    }
  }, [storeQuery]);
  (0, import_react48.useEffect)(() => saveFilters(filters), [filters]);
  (0, import_react48.useEffect)(() => {
    saveViewPrefs({ ...viewPrefs, filtersOpen: filtersPanelOpen });
  }, [viewPrefs, filtersPanelOpen]);
  const aggregates = (0, import_react48.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    if (!index)
      return m;
    const ensure = (key) => {
      let e = m.get(key);
      if (!e) {
        e = {
          pii: 0,
          piiCritical: 0,
          lint: 0,
          lintErrors: 0,
          attrs: 0,
          views: 0
        };
        m.set(key, e);
      }
      return e;
    };
    for (const h of index.pii.hits) {
      const d = h.entityFqid.split("/")[0].toLowerCase();
      const e = ensure(d);
      e.pii++;
      if (h.severity === "critical")
        e.piiCritical++;
    }
    for (const i of index.lint.lintReport.issues) {
      const d = i.domainId.toLowerCase();
      const e = ensure(d);
      e.lint++;
      if (i.severity === "error")
        e.lintErrors++;
    }
    for (const ent of index.entities) {
      const d = ent.domainId.toLowerCase();
      const e = ensure(d);
      e.attrs += ent.attributes.length;
    }
    for (const [d, schema] of Object.entries(index.schemasByDomain || {})) {
      const key = d.toLowerCase();
      const e = ensure(key);
      e.views = schema.sections.views.count;
    }
    return m;
  }, [index]);
  const entityMatchesByDomain = (0, import_react48.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    const q = deferredQuery.trim().toLowerCase();
    if (!q || !index)
      return m;
    for (const e of index.entities) {
      const entityId = e.entityId.toLowerCase();
      const fqid = e.fqid.toLowerCase();
      if (entityId.indexOf(q) === -1 && fqid.indexOf(q) === -1)
        continue;
      const key = e.domainId.toLowerCase();
      if (!m.has(key))
        m.set(key, []);
      m.get(key).push(e);
    }
    m.forEach(
      (arr) => arr.sort((a, b) => a.entityId.localeCompare(b.entityId))
    );
    return m;
  }, [deferredQuery, index]);
  const allEnriched = (0, import_react48.useMemo)(() => {
    return nodes.filter((n) => n.data.nodeType === "domain").map((n) => {
      const d = n.data;
      const key = d.domainId.toLowerCase();
      const agg = aggregates.get(key) || {
        pii: 0,
        piiCritical: 0,
        lint: 0,
        lintErrors: 0,
        attrs: 0,
        views: 0
      };
      const validation = validationResults?.get(d.domainId);
      const isInvalid = validation?.status === "invalid";
      const rawHealth = healthMap.get(n.id);
      const health = rawHealth && typeof rawHealth === "object" ? rawHealth.score ?? null : typeof rawHealth === "number" ? rawHealth : null;
      const healthLevel = health == null ? "unknown" : health >= 80 ? "good" : health >= 50 ? "mid" : "bad";
      return {
        node: n,
        domainId: d.domainId,
        name: d.name || d.domainId,
        version: d.version || "",
        author: d.author || "",
        description: d.description || "",
        tags: d.tags || [],
        status: d.status || null,
        statusNormalized: d.status === "DISABLED" ? "disabled" : "enabled",
        hasDraft: d.hasDraft === true,
        updatedAt: d.updatedAt || null,
        entitiesCount: d.entitiesCount || 0,
        filePath: d.filePath || null,
        folderPath: d.folderPath || [],
        isFavorite: bookmarks.has(n.id),
        entityMatches: entityMatchesByDomain.get(key),
        health,
        healthLevel,
        pii: agg.pii,
        piiCritical: agg.piiCritical,
        lint: agg.lint,
        lintErrors: agg.lintErrors,
        views: agg.views,
        attrs: agg.attrs,
        isInvalid
      };
    });
  }, [
    nodes,
    aggregates,
    validationResults,
    bookmarks,
    healthMap,
    entityMatchesByDomain
  ]);
  const filtered = (0, import_react48.useMemo)(() => {
    const q = deferredQuery.trim().toLowerCase();
    let result = allEnriched.filter((d) => {
      if (filters.authors.size > 0 && !filters.authors.has(d.author.toLowerCase()))
        return false;
      if (filters.tags.size > 0 && !d.tags.some((t) => filters.tags.has(String(t).toLowerCase())))
        return false;
      if (filters.statuses.size > 0 && !filters.statuses.has(d.statusNormalized))
        return false;
      if (filters.healthLevels.size > 0 && !filters.healthLevels.has(d.healthLevel))
        return false;
      if (filters.onlyPii && d.piiCritical === 0)
        return false;
      if (filters.onlyLintErrors && d.lintErrors === 0)
        return false;
      if (filters.onlyDrafts && !d.hasDraft)
        return false;
      if (filters.onlyInvalid && !d.isInvalid)
        return false;
      if (filters.onlyFavorites && !d.isFavorite)
        return false;
      if (q) {
        const hay = [
          d.domainId,
          d.name,
          d.description,
          d.author,
          ...d.tags
        ].map(String).map((s) => s.toLowerCase()).join(" ");
        if (!hay.includes(q) && !d.entityMatches)
          return false;
      }
      return true;
    });
    const dir = viewPrefs.sortDir === "desc" ? -1 : 1;
    const key = viewPrefs.sortKey;
    result.sort((a, b) => {
      let cmp = 0;
      switch (key) {
        case "name":
          cmp = (a.name || a.domainId).localeCompare(
            b.name || b.domainId
          );
          break;
        case "version":
          cmp = (a.version || "").localeCompare(b.version || "");
          break;
        case "updated": {
          const at = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          const bt = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
          cmp = at - bt;
          break;
        }
        case "entities":
          cmp = a.entitiesCount - b.entitiesCount;
          break;
        case "health":
          cmp = (a.health ?? -1) - (b.health ?? -1);
          break;
        case "views":
          cmp = a.views - b.views;
          break;
        case "attributes":
          cmp = a.attrs - b.attrs;
          break;
        case "default":
        default:
          cmp = a.domainId.localeCompare(b.domainId);
          break;
      }
      if (cmp !== 0)
        return cmp * dir;
      return a.domainId.localeCompare(b.domainId);
    });
    return result;
  }, [allEnriched, filters, deferredQuery, viewPrefs.sortKey, viewPrefs.sortDir]);
  const favorites = (0, import_react48.useMemo)(
    () => filtered.filter((d) => d.isFavorite),
    [filtered]
  );
  const others = (0, import_react48.useMemo)(
    () => filtered.filter((d) => !d.isFavorite),
    [filtered]
  );
  const domainTree = (0, import_react48.useMemo)(
    () => viewPrefs.grouping === "tree" ? buildDomainTree(others) : [],
    [others, viewPrefs.grouping]
  );
  const groups = (0, import_react48.useMemo)(() => {
    if (viewPrefs.grouping === "tree")
      return [];
    if (viewPrefs.grouping === "flat") {
      if (others.length === 0)
        return [];
      return [
        {
          key: "all",
          label: "\u0412\u0441\u0435 \u0434\u043E\u043C\u0435\u043D\u044B",
          nodes: others
        }
      ];
    }
    const map = /* @__PURE__ */ new Map();
    for (const d of others) {
      const key = viewPrefs.grouping === "namespace" ? getNamespace(d.domainId) : d.folderPath.join("/") || "(\u043A\u043E\u0440\u0435\u043D\u044C)";
      if (!map.has(key))
        map.set(key, []);
      map.get(key).push(d);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([key, nodes2]) => ({ key, label: key, nodes: nodes2 }));
  }, [others, viewPrefs.grouping]);
  const favCollapsed = useGraphStore(
    (s) => s.collapsedSections.has("domain-list-favorites")
  );
  const toggleFavCollapsed = useGraphStore((s) => s.toggleCollapsedSection);
  const flatRows = (0, import_react48.useMemo)(() => {
    const out = [];
    if (!favCollapsed)
      for (const d of favorites)
        out.push(d);
    if (viewPrefs.grouping === "tree") {
      for (const d of flattenDomainTree(domainTree))
        out.push(d);
    } else {
      for (const g of groups)
        for (const d of g.nodes)
          out.push(d);
    }
    return out;
  }, [favorites, favCollapsed, groups, domainTree, viewPrefs.grouping]);
  const onSelect = (0, import_react48.useCallback)((d) => {
    const st = useGraphStore.getState();
    st.setSelectedNodeId(d.node.id);
    st.setSelectedEdgeId(null);
    st.setPanelNodeId(d.node.id);
    st.setPanelTab("details");
    st.setPanelOpen(true);
    st.pushNav(d.domainId);
  }, []);
  const resetFilters = (0, import_react48.useCallback)(() => {
    setFilters({ ...EMPTY_DOMAIN_FILTERS, query: "" });
    setStoreQuery("");
  }, [setStoreQuery]);
  const clearBulk = (0, import_react48.useCallback)(() => setSelectedForBulk(/* @__PURE__ */ new Set()), []);
  const toggleBulk = (0, import_react48.useCallback)((nodeId) => {
    setSelectedForBulk((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId))
        next.delete(nodeId);
      else
        next.add(nodeId);
      return next;
    });
  }, []);
  const selectAll = (0, import_react48.useCallback)(() => {
    setSelectedForBulk(new Set(flatRows.map((d) => d.node.id)));
  }, [flatRows]);
  const bulkFav = (0, import_react48.useCallback)(() => {
    const st = useGraphStore.getState();
    for (const d of filtered) {
      if (!selectedForBulk.has(d.node.id))
        continue;
      if (!st.bookmarks.has(d.node.id))
        st.toggleBookmark(d.node.id);
    }
    clearBulk();
  }, [filtered, selectedForBulk, clearBulk]);
  const bulkCopyIds = (0, import_react48.useCallback)(async () => {
    const ids = filtered.filter((d) => selectedForBulk.has(d.node.id)).map((d) => d.domainId);
    try {
      await navigator.clipboard.writeText(ids.join("\n"));
      useGraphStore.getState().showSnackbar(`\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E: ${ids.length}`);
    } catch {
      useGraphStore.getState().showSnackbar("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C");
    }
  }, [filtered, selectedForBulk]);
  const bulkExportCsv = (0, import_react48.useCallback)(() => {
    const selected = filtered.filter((d) => selectedForBulk.has(d.node.id));
    const header = ["domainId", "name", "version", "author", "entities", "status"];
    const lines = [header.join(",")];
    for (const d of selected) {
      lines.push(
        [
          d.domainId,
          d.name,
          d.version,
          d.author,
          String(d.entitiesCount),
          d.statusNormalized
        ].map(escapeCsv).join(",")
      );
    }
    downloadFile(
      "\uFEFF" + lines.join("\n"),
      `domains-selected-${stamp()}.csv`,
      "text/csv;charset=utf-8"
    );
    clearBulk();
  }, [filtered, selectedForBulk, clearBulk]);
  const exportCsv = (0, import_react48.useCallback)(() => {
    const header = [
      "domainId",
      "name",
      "version",
      "author",
      "tags",
      "entities",
      "health",
      "status",
      "pii",
      "piiCritical",
      "lint",
      "lintErrors",
      "views",
      "attrs",
      "updatedAt",
      "favorite"
    ];
    const lines = [header.join(",")];
    for (const d of filtered) {
      lines.push(
        [
          d.domainId,
          d.name,
          d.version,
          d.author,
          d.tags.join("; "),
          String(d.entitiesCount),
          d.health != null ? String(d.health) : "",
          d.statusNormalized,
          String(d.pii),
          String(d.piiCritical),
          String(d.lint),
          String(d.lintErrors),
          String(d.views),
          String(d.attrs),
          d.updatedAt || "",
          d.isFavorite ? "true" : ""
        ].map(escapeCsv).join(",")
      );
    }
    downloadFile(
      "\uFEFF" + lines.join("\n"),
      `domains-${stamp()}.csv`,
      "text/csv;charset=utf-8"
    );
  }, [filtered]);
  const exportJson = (0, import_react48.useCallback)(() => {
    const data = {
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      filters: {
        query: filters.query,
        authors: Array.from(filters.authors),
        tags: Array.from(filters.tags),
        statuses: Array.from(filters.statuses),
        healthLevels: Array.from(filters.healthLevels),
        onlyPii: filters.onlyPii,
        onlyLintErrors: filters.onlyLintErrors,
        onlyDrafts: filters.onlyDrafts,
        onlyInvalid: filters.onlyInvalid,
        onlyFavorites: filters.onlyFavorites
      },
      total: filtered.length,
      domains: filtered.map((d) => ({
        domainId: d.domainId,
        name: d.name,
        version: d.version,
        author: d.author,
        description: d.description,
        tags: d.tags,
        status: d.statusNormalized,
        hasDraft: d.hasDraft,
        entitiesCount: d.entitiesCount,
        health: d.health,
        healthLevel: d.healthLevel,
        pii: d.pii,
        piiCritical: d.piiCritical,
        lint: d.lint,
        lintErrors: d.lintErrors,
        views: d.views,
        attrs: d.attrs,
        isInvalid: d.isInvalid,
        isFavorite: d.isFavorite,
        updatedAt: d.updatedAt,
        filePath: d.filePath
      }))
    };
    downloadFile(
      JSON.stringify(data, null, 2),
      `domains-${stamp()}.json`,
      "application/json"
    );
  }, [filtered, filters]);
  const onKeyDown = (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)
      return;
    if (e.key === "j" || e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIdx((i) => Math.min(i + 1, flatRows.length - 1));
    } else if (e.key === "k" || e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && focusedIdx >= 0) {
      const row = flatRows[focusedIdx];
      if (row)
        onSelect(row);
    } else if (e.key === " " && focusedIdx >= 0) {
      e.preventDefault();
      const row = flatRows[focusedIdx];
      if (row) {
        useGraphStore.getState().toggleBookmark(row.node.id);
      }
    }
  };
  (0, import_react48.useEffect)(() => {
    if (focusedIdx < 0 || !bodyRef.current)
      return;
    const row = flatRows[focusedIdx];
    if (!row)
      return;
    const el = bodyRef.current.querySelector(
      `[data-node-id="${CSS.escape(row.node.id)}"]`
    );
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusedIdx, flatRows]);
  (0, import_react48.useEffect)(() => {
    setFocusedIdx(-1);
  }, [deferredQuery, viewPrefs.grouping, viewPrefs.sortKey, viewPrefs.sortDir]);
  const stats = (0, import_react48.useMemo)(() => {
    const total = allEnriched.length;
    const pii = allEnriched.filter((d) => d.piiCritical > 0).length;
    const lint = allEnriched.filter((d) => d.lintErrors > 0).length;
    const drafts = allEnriched.filter((d) => d.hasDraft).length;
    const invalid = allEnriched.filter((d) => d.isInvalid).length;
    return { total, pii, lint, drafts, invalid };
  }, [allEnriched]);
  const activeFilterCount = countActiveFilters(filters);
  const hasFilters = hasActiveFilters(filters);
  return /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
    "div",
    {
      className: "domain-list" + (viewPrefs.density === "compact" ? " domain-list--compact" : ""),
      onKeyDown,
      tabIndex: 0,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__search", children: [
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "search", size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
              "input",
              {
                ref: searchInputRef,
                type: "text",
                placeholder: "\u041F\u043E\u0438\u0441\u043A \u043F\u043E id, \u0438\u043C\u0435\u043D\u0438, \u043E\u043F\u0438\u0441\u0430\u043D\u0438\u044E, \u0442\u0435\u0433\u0430\u043C, \u0430\u0432\u0442\u043E\u0440\u0443\u2026",
                value: filters.query,
                onChange: (e) => setFilters((f) => ({ ...f, query: e.target.value })),
                spellCheck: false
              }
            ),
            filters.query && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
              "button",
              {
                className: "domain-list__search-clear",
                onClick: () => setFilters((f) => ({ ...f, query: "" })),
                title: "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C",
                children: "\u2715"
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
            "button",
            {
              className: "domain-list__toolbar-btn domain-list__toolbar-btn--filters" + (filtersPanelOpen ? " active" : ""),
              onClick: () => setFiltersPanelOpen(!filtersPanelOpen),
              title: "\u0424\u0438\u043B\u044C\u0442\u0440\u044B",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "tune", size: "sm" }),
                activeFilterCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "domain-list__toolbar-badge", children: activeFilterCount })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            Popover,
            {
              width: 260,
              align: "right",
              trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
                "button",
                {
                  className: "domain-list__toolbar-btn" + (open ? " active" : ""),
                  title: "\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430 \u0438 \u0433\u0440\u0443\u043F\u043F\u0438\u0440\u043E\u0432\u043A\u0430",
                  children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "sort", size: "sm" })
                }
              ),
              children: /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "menu", style: { padding: 6 }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "menu__label", children: "\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430" }),
                Object.keys(SORT_LABELS).map((k) => /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
                  "button",
                  {
                    className: "menu__item" + (viewPrefs.sortKey === k ? " menu__item--active" : ""),
                    onClick: () => setViewPrefs((p) => ({ ...p, sortKey: k })),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__icon", children: viewPrefs.sortKey === k ? "\u25CF" : "\u25CB" }),
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__text", children: SORT_LABELS[k] })
                    ]
                  },
                  k
                )),
                /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
                  "button",
                  {
                    className: "menu__item",
                    onClick: () => setViewPrefs((p) => ({
                      ...p,
                      sortDir: p.sortDir === "asc" ? "desc" : "asc"
                    })),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
                        MIcon,
                        {
                          name: viewPrefs.sortDir === "asc" ? "arrow_upward" : "arrow_downward",
                          size: "sm"
                        }
                      ) }),
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__text", children: viewPrefs.sortDir === "asc" ? "\u041F\u043E \u0432\u043E\u0437\u0440\u0430\u0441\u0442\u0430\u043D\u0438\u044E" : "\u041F\u043E \u0443\u0431\u044B\u0432\u0430\u043D\u0438\u044E" })
                    ]
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "menu__divider" }),
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "menu__label", children: "\u0413\u0440\u0443\u043F\u043F\u0438\u0440\u043E\u0432\u043A\u0430" }),
                Object.keys(GROUPING_LABELS).map(
                  (g) => /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
                    "button",
                    {
                      className: "menu__item" + (viewPrefs.grouping === g ? " menu__item--active" : ""),
                      onClick: () => setViewPrefs((p) => ({ ...p, grouping: g })),
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__icon", children: viewPrefs.grouping === g ? "\u25CF" : "\u25CB" }),
                        /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__text", children: GROUPING_LABELS[g] })
                      ]
                    },
                    g
                  )
                ),
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "menu__divider" }),
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "menu__label", children: "\u041F\u043B\u043E\u0442\u043D\u043E\u0441\u0442\u044C" }),
                /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
                  "button",
                  {
                    className: "menu__item",
                    onClick: () => setViewPrefs((p) => ({
                      ...p,
                      density: p.density === "comfortable" ? "compact" : "comfortable"
                    })),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
                        MIcon,
                        {
                          name: viewPrefs.density === "compact" ? "view_agenda" : "view_stream",
                          size: "sm"
                        }
                      ) }),
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__text", children: viewPrefs.density === "compact" ? "\u041F\u043B\u043E\u0442\u043D\u044B\u0439 \u0432\u0438\u0434" : "\u041A\u043E\u043C\u0444\u043E\u0440\u0442\u043D\u044B\u0439 \u0432\u0438\u0434" })
                    ]
                  }
                )
              ] })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__view-toggle", children: [
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
              "button",
              {
                className: "domain-list__view-btn" + (viewPrefs.viewMode === "cards" ? " active" : ""),
                onClick: () => setViewPrefs((p) => ({ ...p, viewMode: "cards" })),
                title: "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0438",
                children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "view_agenda", size: "sm" })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
              "button",
              {
                className: "domain-list__view-btn" + (viewPrefs.viewMode === "table" ? " active" : ""),
                onClick: () => setViewPrefs((p) => ({ ...p, viewMode: "table" })),
                title: "\u0422\u0430\u0431\u043B\u0438\u0446\u0430",
                children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "table_rows", size: "sm" })
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            Popover,
            {
              width: 220,
              align: "right",
              trigger: (open) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
                "button",
                {
                  className: "domain-list__toolbar-btn" + (open ? " active" : ""),
                  title: "\u042D\u043A\u0441\u043F\u043E\u0440\u0442",
                  children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "download", size: "sm" })
                }
              ),
              children: (close) => /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "menu", style: { padding: 6 }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
                  "button",
                  {
                    className: "menu__item",
                    onClick: () => {
                      exportCsv();
                      close();
                    },
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "table_view", size: "sm" }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("span", { className: "menu__text", children: [
                        "CSV (",
                        filtered.length,
                        ")"
                      ] })
                    ]
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
                  "button",
                  {
                    className: "menu__item",
                    onClick: () => {
                      exportJson();
                      close();
                    },
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "menu__icon", children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "data_object", size: "sm" }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("span", { className: "menu__text", children: [
                        "JSON (",
                        filtered.length,
                        ")"
                      ] })
                    ]
                  }
                )
              ] })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "domain-list__stats", children: filtered.length === allEnriched.length ? `${filtered.length} ${plural(filtered.length, "\u0434\u043E\u043C\u0435\u043D", "\u0434\u043E\u043C\u0435\u043D\u043E\u0432")}` : `${filtered.length} / ${allEnriched.length}` })
        ] }),
        filtersPanelOpen && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
          DomainFiltersPanel,
          {
            domains: allEnriched,
            filters,
            onChange: setFilters,
            onReset: resetFilters
          }
        ),
        hasFilters && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__chips", children: [
          filters.query && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "search",
              label: filters.query,
              onRemove: () => setFilters((f) => ({ ...f, query: "" }))
            }
          ),
          Array.from(filters.authors).map((a) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "person",
              label: `\u0430\u0432\u0442\u043E\u0440: ${a}`,
              onRemove: () => setFilters((f) => ({
                ...f,
                authors: new Set(
                  Array.from(f.authors).filter((x) => x !== a)
                )
              }))
            },
            a
          )),
          Array.from(filters.tags).map((t) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "label",
              label: `#${t}`,
              onRemove: () => setFilters((f) => ({
                ...f,
                tags: new Set(
                  Array.from(f.tags).filter((x) => x !== t)
                )
              }))
            },
            t
          )),
          Array.from(filters.statuses).map((s) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: s === "enabled" ? "play_circle" : "pause_circle",
              label: s === "enabled" ? "\u0432\u043A\u043B\u044E\u0447\u0451\u043D" : "\u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D",
              onRemove: () => setFilters((f) => ({
                ...f,
                statuses: new Set(
                  Array.from(f.statuses).filter((x) => x !== s)
                )
              }))
            },
            s
          )),
          Array.from(filters.healthLevels).map((h) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "favorite",
              label: `health: ${h}`,
              onRemove: () => setFilters((f) => ({
                ...f,
                healthLevels: new Set(
                  Array.from(f.healthLevels).filter((x) => x !== h)
                )
              }))
            },
            h
          )),
          filters.onlyPii && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "shield_lock",
              label: "PII critical",
              onRemove: () => setFilters((f) => ({ ...f, onlyPii: false }))
            }
          ),
          filters.onlyLintErrors && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "error",
              label: "Lint errors",
              onRemove: () => setFilters((f) => ({ ...f, onlyLintErrors: false }))
            }
          ),
          filters.onlyDrafts && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "edit_note",
              label: "\u0427\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u0438",
              onRemove: () => setFilters((f) => ({ ...f, onlyDrafts: false }))
            }
          ),
          filters.onlyInvalid && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "cancel",
              label: "\u041D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0435",
              onRemove: () => setFilters((f) => ({ ...f, onlyInvalid: false }))
            }
          ),
          filters.onlyFavorites && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            FilterChipItem,
            {
              icon: "star",
              label: "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435",
              onRemove: () => setFilters((f) => ({ ...f, onlyFavorites: false }))
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
            "button",
            {
              className: "domain-list__chip-reset",
              onClick: resetFilters,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "filter_alt_off", size: "sm" }),
                "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0451"
              ]
            }
          )
        ] }),
        stats.total > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__stats-bar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
            "button",
            {
              className: "domain-list__stat domain-list__stat--neutral" + (filters.onlyFavorites ? "" : ""),
              onClick: () => setFilters((f) => ({ ...f, onlyFavorites: false })),
              disabled: true,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("strong", { children: stats.total }),
                " \u0434\u043E\u043C\u0435\u043D\u043E\u0432"
              ]
            }
          ),
          stats.invalid > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
            "button",
            {
              className: "domain-list__stat domain-list__stat--err" + (filters.onlyInvalid ? " active" : ""),
              onClick: () => setFilters((f) => ({ ...f, onlyInvalid: !f.onlyInvalid })),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "cancel", size: "sm" }),
                stats.invalid,
                " \u043D\u0435\u0432\u0430\u043B\u0438\u0434\u043D\u044B\u0445"
              ]
            }
          ),
          stats.lint > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
            "button",
            {
              className: "domain-list__stat domain-list__stat--err" + (filters.onlyLintErrors ? " active" : ""),
              onClick: () => setFilters((f) => ({
                ...f,
                onlyLintErrors: !f.onlyLintErrors
              })),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "error", size: "sm" }),
                stats.lint,
                " \u0441 lint"
              ]
            }
          ),
          stats.pii > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
            "button",
            {
              className: "domain-list__stat domain-list__stat--warn" + (filters.onlyPii ? " active" : ""),
              onClick: () => setFilters((f) => ({ ...f, onlyPii: !f.onlyPii })),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "shield_lock", size: "sm" }),
                stats.pii,
                " PII critical"
              ]
            }
          ),
          stats.drafts > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
            "button",
            {
              className: "domain-list__stat domain-list__stat--warn" + (filters.onlyDrafts ? " active" : ""),
              onClick: () => setFilters((f) => ({ ...f, onlyDrafts: !f.onlyDrafts })),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "edit_note", size: "sm" }),
                stats.drafts,
                " \u0441 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u043E\u043C"
              ]
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "domain-list__body", ref: bodyRef, children: filtered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__empty", children: [
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "search_off", size: "lg" }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { children: hasFilters ? "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E \u043F\u043E \u0442\u0435\u043A\u0443\u0449\u0438\u043C \u0444\u0438\u043B\u044C\u0442\u0440\u0430\u043C" : "\u041D\u0435\u0442 \u0434\u043E\u043C\u0435\u043D\u043E\u0432" }),
          hasFilters && /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("button", { className: "btn", onClick: resetFilters, children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u0438\u043B\u044C\u0442\u0440\u044B" })
        ] }) : viewPrefs.viewMode === "table" ? /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("div", { className: "domain-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("table", { className: "domain-table", children: [
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("tr", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { style: { width: 28 }, children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
              "input",
              {
                type: "checkbox",
                checked: selectedForBulk.size > 0 && selectedForBulk.size === filtered.length,
                onChange: (e) => {
                  if (e.target.checked)
                    selectAll();
                  else
                    clearBulk();
                },
                "aria-label": "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u0432\u0441\u0451"
              }
            ) }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { style: { width: 30 } }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { children: "\u0414\u043E\u043C\u0435\u043D" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { className: "domain-table__num-head", children: "v" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { className: "domain-table__num-head", children: "Ent" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { className: "domain-table__num-head", children: "Attr" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { className: "domain-table__num-head", children: "Views" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { className: "domain-table__num-head", children: "Health" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { children: "\u0424\u043B\u0430\u0433\u0438" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { children: "\u0422\u0435\u0433\u0438" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { children: "\u0410\u0432\u0442\u043E\u0440" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { children: "\u041E\u0431\u043D\u043E\u0432\u043B\u0451\u043D" }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { style: { width: 30 } }),
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("th", { style: { width: 60 } })
          ] }) }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("tbody", { children: flatRows.map((d, i) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            DomainTableRow,
            {
              domain: d,
              isActive: panelNodeId === d.node.id,
              isFocused: i === focusedIdx,
              isChecked: selectedForBulk.has(d.node.id),
              onSelect: () => onSelect(d),
              onToggleCheck: () => toggleBulk(d.node.id)
            },
            d.node.id
          )) })
        ] }) }) : /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(import_jsx_runtime40.Fragment, { children: [
          favorites.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__section domain-list__section--fav", children: [
            /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)(
              "button",
              {
                type: "button",
                className: "domain-list__section-title domain-list__section-title--clickable",
                onClick: () => toggleFavCollapsed("domain-list-favorites", favCollapsed),
                title: favCollapsed ? "\u0420\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C" : "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
                    MIcon,
                    {
                      name: favCollapsed ? "chevron_right" : "expand_more",
                      size: "sm"
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "star", size: "sm", fill: true }),
                  /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("span", { children: [
                    "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435 (",
                    favorites.length,
                    ")"
                  ] })
                ]
              }
            ),
            !favCollapsed && favorites.map((d) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
              DomainListRow,
              {
                domain: d,
                isActive: panelNodeId === d.node.id,
                isFocused: focusedIdx >= 0 && flatRows[focusedIdx]?.node.id === d.node.id,
                compact: viewPrefs.density === "compact",
                onSelect: () => onSelect(d)
              },
              d.node.id
            ))
          ] }),
          viewPrefs.grouping === "tree" ? /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            DomainTreeView,
            {
              nodes: domainTree,
              panelNodeId,
              focusedId: focusedIdx >= 0 ? flatRows[focusedIdx]?.node.id ?? null : null,
              compact: viewPrefs.density === "compact",
              onSelect
            }
          ) : groups.map((g) => /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__section", children: [
            viewPrefs.grouping !== "flat" && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__section-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("code", { className: "domain-list__section-key", children: g.label }),
              /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { className: "domain-list__section-count", children: g.nodes.length })
            ] }),
            g.nodes.map((d) => /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
              DomainListRow,
              {
                domain: d,
                isActive: panelNodeId === d.node.id,
                isFocused: focusedIdx >= 0 && flatRows[focusedIdx]?.node.id === d.node.id,
                compact: viewPrefs.density === "compact",
                onSelect: () => onSelect(d)
              },
              d.node.id
            ))
          ] }, g.key))
        ] }) }),
        selectedForBulk.size > 0 && /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-bulk-bar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("span", { className: "domain-bulk-bar__count", children: [
            "\u0412\u044B\u0431\u0440\u0430\u043D\u043E: ",
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("strong", { children: selectedForBulk.size })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("button", { className: "btn btn--small", onClick: bulkFav, children: [
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "star", size: "sm" }),
            "\u0412 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("button", { className: "btn btn--small", onClick: bulkExportCsv, children: [
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "download", size: "sm" }),
            "CSV"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("button", { className: "btn btn--small", onClick: bulkCopyIds, children: [
            /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "content_copy", size: "sm" }),
            "ID"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(
            "button",
            {
              className: "btn btn--small",
              onClick: clearBulk,
              title: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u044B\u0431\u043E\u0440",
              children: /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: "close", size: "sm" })
            }
          )
        ] })
      ]
    }
  );
}
function FilterChipItem({
  icon,
  label,
  onRemove
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime40.jsxs)("div", { className: "domain-list__chip", children: [
    /* @__PURE__ */ (0, import_jsx_runtime40.jsx)(MIcon, { name: icon, size: "sm" }),
    /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("span", { children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime40.jsx)("button", { onClick: onRemove, title: "\u0421\u043D\u044F\u0442\u044C", children: "\u2715" })
  ] });
}
var import_react48, import_jsx_runtime40;
var init_DomainList = __esm({
  "src/web/components/layout/domain-list/DomainList.tsx"() {
    "use strict";
    import_react48 = __toESM(require_react());
    init_useGraphStore();
    init_useModelIndex();
    init_useNavigation();
    init_MIcon();
    init_Popover();
    init_format();
    init_DomainListRow();
    init_DomainTableRow();
    init_DomainFiltersPanel();
    init_DomainTreeView();
    init_domain_tree();
    init_types3();
    import_jsx_runtime40 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/GraphArea.tsx
function GraphArea(props) {
  const viewMode = useGraphStore((s) => s.viewMode);
  const showEdgeLabels = useGraphStore((s) => s.showEdgeLabels);
  const showGroups = useGraphStore((s) => s.showGroups);
  const clusterBoxes = useGraphStore((s) => s.clusterBoxes);
  const namespaceFilter = useGraphStore((s) => s.namespaceFilter);
  const tagFilters = useGraphStore((s) => s.tagFilters);
  const heatmap = useGraphStore((s) => s.heatmap);
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  return /* @__PURE__ */ (0, import_jsx_runtime41.jsxs)(
    "div",
    {
      className: "graph-container" + (viewMode === "list" ? " graph-container--list" : "") + (showEdgeLabels ? " show-labels" : ""),
      children: [
        viewMode === "list" ? /* @__PURE__ */ (0, import_jsx_runtime41.jsx)(DomainList, { healthMap: props.healthMap }) : /* @__PURE__ */ (0, import_jsx_runtime41.jsx)(
          GraphView,
          {
            nodes: props.visibleNodes,
            edges: props.displayEdgesForRender,
            onNodesChange: (changes) => useGraphStore.getState().setNodes(
              (prev) => applyNodeChanges(changes, prev)
            ),
            onEdgesChange: (changes) => useGraphStore.getState().setEdges(
              (prev) => applyEdgeChanges(changes, prev)
            ),
            onNodeClick: props.interactions.handleNodeClick,
            onNodeDoubleClick: props.interactions.handleNodeDoubleClick,
            onNodeContextMenu: props.interactions.handleNodeContextMenu,
            onNodeMouseEnter: props.interactions.handleNodeMouseEnter,
            onNodeMouseLeave: props.interactions.handleNodeMouseLeave,
            onEdgeClick: props.interactions.handleEdgeClick,
            onEdgeMouseEnter: props.interactions.handleEdgeMouseEnter,
            onEdgeMouseLeave: props.interactions.handleEdgeMouseLeave,
            onPaneClick: props.interactions.handlePaneClick,
            onPaneContextMenu: props.interactions.handlePaneContextMenu,
            showGroups,
            clusterBoxes,
            perfMode: props.perfMode
          }
        ),
        viewMode === "graph" && props.visibleNodes.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime41.jsxs)("div", { className: "empty-state", children: [
          /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("div", { className: "empty-state__icon", children: /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("span", { className: "material-symbols-outlined mi-xl", children: "search_off" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("div", { className: "empty-state__title", children: "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" }),
          /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("div", { className: "empty-state__text", children: "\u041F\u043E\u0434 \u0442\u0435\u043A\u0443\u0449\u0438\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u044B \u043D\u0435 \u043F\u043E\u0434\u0445\u043E\u0434\u0438\u0442 \u043D\u0438 \u043E\u0434\u0438\u043D \u0434\u043E\u043C\u0435\u043D." }),
          /* @__PURE__ */ (0, import_jsx_runtime41.jsxs)("div", { className: "empty-state__actions", children: [
            namespaceFilter && /* @__PURE__ */ (0, import_jsx_runtime41.jsx)(
              "button",
              {
                className: "btn",
                onClick: () => useGraphStore.getState().setNamespaceFilter(""),
                children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C namespace"
              }
            ),
            tagFilters.size > 0 && /* @__PURE__ */ (0, import_jsx_runtime41.jsx)(
              "button",
              {
                className: "btn",
                onClick: () => useGraphStore.getState().setTagFilters(/* @__PURE__ */ new Set()),
                children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0442\u0435\u0433\u0438"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("button", { className: "btn btn--primary", onClick: props.onResetAll, children: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0451" })
          ] })
        ] }),
        heatmap !== "none" && props.heatmapValues && /* @__PURE__ */ (0, import_jsx_runtime41.jsxs)("div", { className: "heat-legend", children: [
          /* @__PURE__ */ (0, import_jsx_runtime41.jsxs)("div", { className: "heat-legend__title", children: [
            "Heatmap: ",
            props.heatmapValues.scheme.label
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("div", { className: "heat-legend__bar" }),
          /* @__PURE__ */ (0, import_jsx_runtime41.jsxs)("div", { className: "heat-legend__labels", children: [
            /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("span", { children: props.heatmapValues.min }),
            /* @__PURE__ */ (0, import_jsx_runtime41.jsx)("span", { children: props.heatmapValues.max })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime41.jsx)(
            "button",
            {
              className: "heat-legend__close",
              onClick: () => useGraphStore.getState().setHeatmap("none"),
              children: "\u2715"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime41.jsx)(
          SidePanel,
          {
            allNodes: nodes,
            allEdges: edges,
            visibleNodes: props.visibleNodes,
            visibleEdges: props.visibleEdges,
            entities: props.entities,
            entityIndex: props.entityIndex,
            ruleViolations: props.ruleViolations,
            onOpenEntityHierarchy: props.onOpenEntityHierarchy
          }
        )
      ]
    }
  );
}
var import_jsx_runtime41;
var init_GraphArea = __esm({
  "src/web/components/layout/GraphArea.tsx"() {
    "use strict";
    init_esm();
    init_useGraphStore();
    init_GraphView();
    init_SidePanel();
    init_DomainList();
    import_jsx_runtime41 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/modals/CommandPalette.tsx
function loadRecentCommands() {
  try {
    const raw = localStorage.getItem(RECENT_COMMANDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
function saveRecentCommands(ids) {
  try {
    localStorage.setItem(RECENT_COMMANDS_KEY, JSON.stringify(ids));
  } catch {
  }
}
function loadRecentSearches() {
  try {
    const raw = sessionStorage.getItem(RECENT_SEARCHES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
function saveRecentSearches(list) {
  try {
    sessionStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list));
  } catch {
  }
}
function commandId(c) {
  return `${c.section || ""}:${c.label}`;
}
function fuzzyMatch(str, q) {
  let i = 0;
  let j = 0;
  while (i < str.length && j < q.length) {
    if (str[i] === q[j])
      j++;
    i++;
  }
  return j === q.length;
}
function scoreCommand(cmd, q) {
  const label = (cmd.label || "").toLowerCase();
  const keywords = (cmd.keywords || "").toLowerCase();
  const section = (cmd.section || "").toLowerCase();
  if (label === q)
    return 1e3;
  if (label.startsWith(q))
    return 800;
  if (keywords.split(/\s+/).includes(q))
    return 700;
  if (keywords.startsWith(q))
    return 600;
  if (label.includes(q))
    return 500;
  if (keywords.includes(q))
    return 400;
  if (section.includes(q))
    return 300;
  if (fuzzyMatch(label, q))
    return 100;
  if (fuzzyMatch(keywords, q))
    return 80;
  return 0;
}
function SearchSyntaxPanel({ onPick }) {
  return /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "search-modal__syntax", children: [
    /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "search-modal__syntax-title", children: [
      "\u0421\u0438\u043D\u0442\u0430\u043A\u0441\u0438\u0441: ",
      /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("code", { children: "field:value" }),
      ", \u043E\u0442\u0440\u0438\u0446\u0430\u043D\u0438\u0435 \u2014 ",
      /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("code", { children: "-" }),
      " \u0438\u043B\u0438 ",
      /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("code", { children: "!" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("div", { className: "search-modal__syntax-grid", children: SYNTAX_HELP.map((r) => /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)(
      "button",
      {
        type: "button",
        className: "search-modal__syntax-example",
        onClick: () => onPick(r.code),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("code", { children: r.code }),
          /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { children: r.text })
        ]
      },
      r.code
    )) })
  ] });
}
function CommandPalette({ commands, onOpenFile }) {
  const open = useGraphStore((s) => s.searchOpen);
  const query = useGraphStore((s) => s.searchQuery);
  const index = useGraphStore((s) => s.searchIndex);
  const setSearchOpen = useGraphStore((s) => s.setSearchOpen);
  const setSearchQuery = useGraphStore((s) => s.setSearchQuery);
  const setSearchIndex = useGraphStore((s) => s.setSearchIndex);
  const { goto } = useNavigation();
  const inputRef = (0, import_react49.useRef)(null);
  const [syntaxOpen, setSyntaxOpen] = (0, import_react49.useState)(false);
  const [recentIds, setRecentIds] = (0, import_react49.useState)(loadRecentCommands);
  const [recentSearches, setRecentSearches] = (0, import_react49.useState)(loadRecentSearches);
  const searchOutcome = useSearch();
  const results = searchOutcome.results;
  const rememberCommand = (0, import_react49.useCallback)((cmd) => {
    const id = commandId(cmd);
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, MAX_RECENT_COMMANDS);
      saveRecentCommands(next);
      return next;
    });
  }, []);
  const rememberSearch = (0, import_react49.useCallback)((q) => {
    const t = q.trim();
    if (t.length < 2)
      return;
    setRecentSearches((prev) => {
      const next = [t, ...prev.filter((x) => x !== t)].slice(0, MAX_RECENT_SEARCHES);
      saveRecentSearches(next);
      return next;
    });
  }, []);
  const dispatchResult = (0, import_react49.useCallback)(
    (r) => {
      rememberSearch(query);
      const st = useGraphStore.getState();
      switch (r.kind) {
        case "domain":
          if (r.domainId)
            goto(r.domainId);
          break;
        case "entity":
        case "attribute":
          if (r.fqid) {
            st.setEntityCatalogInitialFqid(r.fqid);
            st.setEntityCatalogOpen(true);
          }
          break;
        case "pii":
          if (r.piiHit) {
            st.setPiiInitialDomain(r.piiHit.entityFqid.split("/")[0]);
            st.setPiiInitialSeverity(r.piiHit.severity);
            st.setPiiOpen(true);
          }
          break;
        case "lint":
          st.setLintOpen(true);
          break;
        case "view":
        case "action":
        case "linkage":
        case "dataType":
        case "dataRule":
        case "mixin":
        case "menu":
          if (r.domainId) {
            st.setDomainSchemaDomainId(r.domainId);
            st.setDomainSchemaOpen(true);
          }
          break;
      }
    },
    [goto, query, rememberSearch]
  );
  const recentCommands = (0, import_react49.useMemo)(
    () => recentIds.map((id) => commands.find((c) => commandId(c) === id)).filter((c) => !!c),
    [recentIds, commands]
  );
  const filteredCommands = (0, import_react49.useMemo)(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const recentSet = new Set(recentIds);
      const others = commands.filter(
        (c) => !recentSet.has(commandId(c))
      );
      return [...recentCommands, ...others];
    }
    return commands.map((cmd) => ({ cmd, score: scoreCommand(cmd, q) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.cmd);
  }, [query, commands, recentCommands, recentIds]);
  const commandsBySection = (0, import_react49.useMemo)(() => {
    const q = query.trim().toLowerCase();
    const recentSet = new Set(recentIds);
    const map = /* @__PURE__ */ new Map();
    const recentItems = [];
    filteredCommands.forEach((c) => {
      if (!q && recentSet.has(commandId(c))) {
        recentItems.push(c);
        return;
      }
      const s = c.section || "\u041F\u0440\u043E\u0447\u0435\u0435";
      if (!map.has(s))
        map.set(s, []);
      map.get(s).push(c);
    });
    const result = [];
    if (recentItems.length > 0) {
      result.push(["\u041D\u0435\u0434\u0430\u0432\u043D\u0438\u0435", recentItems]);
    }
    map.forEach((items, section) => result.push([section, items]));
    return result;
  }, [filteredCommands, query, recentIds]);
  const orderedResults = (0, import_react49.useMemo)(() => {
    const grouped = /* @__PURE__ */ new Map();
    for (const r of results) {
      if (!grouped.has(r.kind))
        grouped.set(r.kind, []);
      grouped.get(r.kind).push(r);
    }
    const out = [];
    for (const k of KIND_ORDER) {
      const items = grouped.get(k);
      if (items)
        out.push(...items);
    }
    return out;
  }, [results]);
  const resultsByKind = (0, import_react49.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    orderedResults.forEach((r, i) => {
      if (!m.has(r.kind))
        m.set(r.kind, []);
      m.get(r.kind).push({ result: r, flatIdx: i });
    });
    return KIND_ORDER.filter((k) => m.has(k)).map((k) => ({
      kind: k,
      items: m.get(k)
    }));
  }, [orderedResults]);
  (0, import_react49.useEffect)(() => {
    if (!open)
      return;
    setSyntaxOpen(false);
    setRecentIds(loadRecentCommands());
    setRecentSearches(loadRecentSearches());
    const t = setTimeout(() => {
      const input = inputRef.current;
      if (!input)
        return;
      input.focus();
      input.setSelectionRange(0, input.value.length);
    }, 50);
    return () => clearTimeout(t);
  }, [open]);
  const close = (0, import_react49.useCallback)(() => {
    setSearchOpen(false);
    setSearchQuery("");
    setSearchIndex(0);
  }, [setSearchOpen, setSearchQuery, setSearchIndex]);
  const runCommand = (0, import_react49.useCallback)(
    (cmd) => {
      rememberCommand(cmd);
      rememberSearch(query);
      close();
      setTimeout(() => cmd.run && cmd.run(), 50);
    },
    [close, query, rememberCommand, rememberSearch]
  );
  const totalItems = filteredCommands.length + orderedResults.length;
  const safeIndex = Math.min(index, Math.max(totalItems - 1, 0));
  const handleHover = (0, import_react49.useCallback)(
    (idx) => setSearchIndex(idx),
    [setSearchIndex]
  );
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSearchIndex(Math.min(safeIndex + 1, Math.max(totalItems - 1, 0)));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSearchIndex(Math.max(safeIndex - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (totalItems === 0)
        return;
      if (safeIndex < filteredCommands.length) {
        runCommand(filteredCommands[safeIndex]);
      } else {
        const item = orderedResults[safeIndex - filteredCommands.length];
        if (item) {
          dispatchResult(item);
          close();
        }
      }
      return;
    }
    if (e.key === "c" && (e.ctrlKey || e.metaKey)) {
      if (safeIndex < filteredCommands.length) {
        const cmd = filteredCommands[safeIndex];
        if (cmd) {
          e.preventDefault();
          navigator.clipboard.writeText(cmd.label).then(() => {
            useGraphStore.getState().showSnackbar(`\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E: ${cmd.label}`);
          });
        }
      } else {
        const item = orderedResults[safeIndex - filteredCommands.length];
        if (item) {
          e.preventDefault();
          const text = item.fqid || item.label;
          navigator.clipboard.writeText(text).then(() => {
            useGraphStore.getState().showSnackbar(`\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E: ${text}`);
          });
        }
      }
      return;
    }
  };
  if (!open)
    return null;
  let cmdIdx = 0;
  const domainStartIdx = filteredCommands.length;
  const showEmptyState = searchOutcome.ready && query.trim() !== "" && filteredCommands.length === 0 && orderedResults.length === 0;
  return /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("div", { className: "search-overlay", onMouseDown: close, children: /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)(
    "div",
    {
      className: "search-modal search-modal--palette",
      onMouseDown: (e) => e.stopPropagation(),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "search-modal__input-wrap", children: [
          /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { className: "search-modal__icon", children: /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(MIcon, { name: "search" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(
            "input",
            {
              ref: inputRef,
              className: "search-modal__input",
              type: "text",
              placeholder: "\u041A\u043E\u043C\u0430\u043D\u0434\u0430 \u0438\u043B\u0438 \u043F\u043E\u0438\u0441\u043A: entity:Server \xB7 type:Reference \xB7 has:mixin \xB7 !error",
              value: query,
              onChange: (e) => {
                setSearchQuery(e.target.value);
                setSearchIndex(0);
              },
              onKeyDown: onKey,
              autoComplete: "off",
              spellCheck: false
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { className: "search-modal__kbd", children: "Esc" }),
          query.trim() === "" && /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(
            "button",
            {
              className: "search-modal__kbd",
              onClick: () => setSyntaxOpen((v) => !v),
              title: "\u0421\u0438\u043D\u0442\u0430\u043A\u0441\u0438\u0441 \u043F\u043E\u0438\u0441\u043A\u0430",
              children: "?"
            }
          )
        ] }),
        query.trim() === "" && recentSearches.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-recent-searches", children: [
          /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { className: "palette-recent-searches__label", children: "\u041D\u0435\u0434\u0430\u0432\u043D\u0438\u0435 \u0437\u0430\u043F\u0440\u043E\u0441\u044B:" }),
          recentSearches.map((q) => /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)(
            "button",
            {
              type: "button",
              className: "palette-recent-searches__chip",
              onClick: () => {
                setSearchQuery(q);
                setSearchIndex(0);
              },
              title: `\u0418\u0441\u043A\u0430\u0442\u044C: ${q}`,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(MIcon, { name: "history", size: "sm" }),
                /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { children: q })
              ]
            },
            q
          ))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "search-modal__results", children: [
          !searchOutcome.ready && query.trim() !== "" && /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("div", { className: "search-modal__hint", children: "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u043C\u043E\u0434\u0435\u043B\u0438\u2026" }),
          searchOutcome.ready && query.trim() === "" && filteredCommands.length === 0 && orderedResults.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("div", { className: "search-modal__hint", children: "\u041D\u0430\u0447\u043D\u0438\u0442\u0435 \u0432\u0432\u043E\u0434\u0438\u0442\u044C \u0438\u043C\u044F \u043A\u043E\u043C\u0430\u043D\u0434\u044B, \u0434\u043E\u043C\u0435\u043D \u0438\u043B\u0438 FQID" }),
          showEmptyState && /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(MIcon, { name: "search_off", size: "lg" }),
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("div", { className: "palette-empty__title", children: searchOutcome.error ? "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u0438\u0441\u043A\u0430" : `\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E \u043F\u043E \xAB${query}\xBB` }),
            searchOutcome.error ? /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("div", { className: "palette-empty__hint", children: /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("code", { children: searchOutcome.error }) }) : /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-empty__hint", children: [
              "\u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435:",
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("button", { onClick: () => setSearchQuery("entity:"), children: "entity:" }),
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("button", { onClick: () => setSearchQuery("type:"), children: "type:" }),
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("button", { onClick: () => setSearchQuery("has:mixin"), children: "has:mixin" }),
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("button", { onClick: () => setSearchQuery("ref:"), children: "ref:" }),
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("button", { onClick: () => setSearchQuery("!error"), children: "!error" }),
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(
                "button",
                {
                  onClick: () => setSyntaxOpen(true),
                  className: "palette-empty__hint-link",
                  children: "\u0412\u0441\u0435 \u043A\u043E\u043C\u0430\u043D\u0434\u044B"
                }
              )
            ] })
          ] }),
          filteredCommands.length > 0 && commandsBySection.map(([section, cmds]) => /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)(
            "div",
            {
              className: "palette-section" + (section === "\u041D\u0435\u0434\u0430\u0432\u043D\u0438\u0435" ? " palette-section--recent" : ""),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-section__title", children: [
                  section === "\u041D\u0435\u0434\u0430\u0432\u043D\u0438\u0435" && /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(MIcon, { name: "history", size: "sm" }),
                  /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { children: section }),
                  /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { className: "palette-section__count", children: cmds.length })
                ] }),
                cmds.map((cmd) => {
                  const itemIdx = cmdIdx++;
                  return /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(
                    CommandItem,
                    {
                      cmd,
                      itemIdx,
                      isActive: itemIdx === safeIndex,
                      onHover: handleHover,
                      onSelect: () => runCommand(cmd)
                    },
                    "cmd-" + itemIdx
                  );
                })
              ]
            },
            "sec-" + section
          )),
          orderedResults.length > 0 && searchOutcome.truncated && /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-section-hint", children: [
            "\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u043E ",
            orderedResults.length,
            " \u0438\u0437 ",
            searchOutcome.total
          ] }),
          resultsByKind.map(({ kind, items }) => /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-section", children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-section__title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(MIcon, { name: KIND_ICONS[kind], size: "sm" }),
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { children: KIND_LABELS[kind] }),
              /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { className: "palette-section__count", children: items.length })
            ] }),
            items.map(({ result, flatIdx }) => {
              const itemIdx = domainStartIdx + flatIdx;
              return /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(
                ModelResultItem,
                {
                  result,
                  itemIdx,
                  isActive: itemIdx === safeIndex,
                  query,
                  onHover: handleHover,
                  onSelect: () => {
                    dispatchResult(result);
                    close();
                  }
                },
                result.key
              );
            })
          ] }, "res-" + kind))
        ] }),
        syntaxOpen && /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(
          SearchSyntaxPanel,
          {
            onPick: (code) => {
              setSearchQuery(code);
              setSyntaxOpen(false);
              setSearchIndex(0);
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "search-modal__footer", children: [
          /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { children: "\u2191" }),
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { children: "\u2193" }),
            " \u043D\u0430\u0432\u0438\u0433\u0430\u0446\u0438\u044F"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { children: "Enter" }),
            " \u0432\u044B\u0431\u0440\u0430\u0442\u044C"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { children: "Ctrl" }),
            "+",
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { children: "C" }),
            " \u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { children: "Esc" }),
            " \u0437\u0430\u043A\u0440\u044B\u0442\u044C"
          ] })
        ] })
      ]
    }
  ) });
}
var import_react49, import_jsx_runtime42, SYNTAX_HELP, KIND_ICONS, KIND_LABELS, KIND_ORDER, RECENT_COMMANDS_KEY, RECENT_SEARCHES_KEY, MAX_RECENT_COMMANDS, MAX_RECENT_SEARCHES, CommandItem, ModelResultItem;
var init_CommandPalette = __esm({
  "src/web/components/modals/CommandPalette.tsx"() {
    "use strict";
    import_react49 = __toESM(require_react());
    init_useGraphStore();
    init_useNavigation();
    init_useSearch();
    init_MIcon();
    init_HighlightedText();
    import_jsx_runtime42 = __toESM(require_jsx_runtime());
    SYNTAX_HELP = [
      { code: "entity:Server", text: "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0438; Enter \u2014 \u043A\u0430\u0442\u0430\u043B\u043E\u0433" },
      { code: "type:Reference", text: "\u0430\u0442\u0440\u0438\u0431\u0443\u0442\u044B \u043F\u043E dataType" },
      { code: "constraint:required", text: "\u0430\u0442\u0440\u0438\u0431\u0443\u0442\u044B \u0441 \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u0435\u043C" },
      { code: "has:mixin", text: "\u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0438 \u0441 \u043C\u0438\u043A\u0441\u0438\u043D\u0430\u043C\u0438" },
      { code: "has:table", text: "\u0441 Table-\u0430\u0442\u0440\u0438\u0431\u0443\u0442\u043E\u043C" },
      { code: "-has:mixin", text: "\u0431\u0435\u0437 \u043C\u0438\u043A\u0441\u0438\u043D\u043E\u0432 (\u043E\u0442\u0440\u0438\u0446\u0430\u043D\u0438\u0435)" },
      { code: "ref:it.assets.*", text: "\u0441 Reference \u043D\u0430 \u0434\u043E\u043C\u0435\u043D" },
      { code: "pii:critical", text: "PII-\u0445\u0438\u0442\u044B critical" },
      { code: "lint:error", text: "\u0441 \u043E\u0448\u0438\u0431\u043A\u0430\u043C\u0438 \u043B\u0438\u043D\u0442\u0435\u0440\u0430" },
      { code: "domain:it.*", text: "\u0442\u043E\u043B\u044C\u043A\u043E \u044D\u0442\u0438 \u0434\u043E\u043C\u0435\u043D\u044B" },
      { code: "namespace:it.assets", text: "\u0441\u0443\u0436\u0435\u043D\u0438\u0435 \u043F\u043E \u043D\u0435\u0439\u043C\u0441\u043F\u0435\u0439\u0441\u0443" },
      { code: "fqid:it.assets.rvision.ru/Server", text: "\u0442\u043E\u0447\u043D\u044B\u0439 \u043F\u0440\u044B\u0436\u043E\u043A" }
    ];
    KIND_ICONS = {
      domain: "hub",
      entity: "data_object",
      attribute: "edit_note",
      linkage: "link",
      view: "view_quilt",
      action: "bolt",
      menu: "menu",
      dataType: "category",
      dataRule: "rule",
      mixin: "merge",
      pii: "shield_lock",
      lint: "warning"
    };
    KIND_LABELS = {
      domain: "\u0414\u043E\u043C\u0435\u043D\u044B",
      entity: "\u0421\u0443\u0449\u043D\u043E\u0441\u0442\u0438",
      attribute: "\u0410\u0442\u0440\u0438\u0431\u0443\u0442\u044B",
      linkage: "\u0421\u0432\u044F\u0437\u0438",
      view: "Views",
      action: "Actions",
      menu: "\u041C\u0435\u043D\u044E",
      dataType: "\u0422\u0438\u043F\u044B \u0434\u0430\u043D\u043D\u044B\u0445",
      dataRule: "\u041F\u0440\u0430\u0432\u0438\u043B\u0430",
      mixin: "\u041C\u0438\u043A\u0441\u0438\u043D\u044B",
      pii: "PII",
      lint: "Lint"
    };
    KIND_ORDER = [
      "domain",
      "entity",
      "attribute",
      "view",
      "action",
      "linkage",
      "dataType",
      "mixin",
      "dataRule",
      "menu",
      "pii",
      "lint"
    ];
    RECENT_COMMANDS_KEY = "dg-palette-recent-commands";
    RECENT_SEARCHES_KEY = "dg-palette-recent-searches";
    MAX_RECENT_COMMANDS = 8;
    MAX_RECENT_SEARCHES = 5;
    CommandItem = import_react49.default.memo(function CommandItem2({
      cmd,
      itemIdx,
      isActive,
      onHover,
      onSelect
    }) {
      return /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)(
        "div",
        {
          className: "palette-item palette-item--command" + (isActive ? " active" : ""),
          onMouseEnter: () => onHover(itemIdx),
          onClick: onSelect,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { className: "palette-item__icon", children: cmd.iconName ? /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(MIcon, { name: cmd.iconName, size: "sm" }) : cmd.icon }),
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { className: "palette-item__label", children: cmd.label }),
            cmd.hotkey && /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("kbd", { className: "palette-item__hotkey", children: cmd.hotkey })
          ]
        }
      );
    });
    ModelResultItem = import_react49.default.memo(function ModelResultItem2({
      result,
      itemIdx,
      isActive,
      query,
      onHover,
      onSelect
    }) {
      return /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)(
        "div",
        {
          className: "palette-item" + (isActive ? " active" : ""),
          onMouseEnter: () => onHover(itemIdx),
          onClick: onSelect,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("span", { className: "palette-item__icon", children: /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(MIcon, { name: KIND_ICONS[result.kind], size: "sm" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "palette-item__content", children: [
              /* @__PURE__ */ (0, import_jsx_runtime42.jsxs)("div", { className: "search-result__id", children: [
                /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(HighlightedText, { text: result.label, query }),
                /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(
                  "span",
                  {
                    className: "search-result__badge",
                    style: {
                      background: result.kind === "pii" ? "rgba(239,68,68,0.2)" : result.kind === "lint" ? "rgba(245,158,11,0.2)" : void 0
                    },
                    children: result.kind
                  }
                )
              ] }),
              result.sublabel && /* @__PURE__ */ (0, import_jsx_runtime42.jsx)("div", { className: "search-result__label", children: /* @__PURE__ */ (0, import_jsx_runtime42.jsx)(HighlightedText, { text: result.sublabel, query }) })
            ] })
          ]
        }
      );
    });
  }
});

// src/web/components/modals/TourOverlay.tsx
function TourOverlay() {
  const tour = useGraphStore((s) => s.tour);
  const rfInstance = useGraphStore((s) => s.rfInstance);
  const nodes = useGraphStore((s) => s.nodes);
  const compact = useGraphStore((s) => s.compact);
  const allItems = (0, import_react50.useMemo)(() => {
    if (!tour)
      return [];
    const items = [];
    tour.stages.forEach((stage) => {
      stage.domains.forEach((d2) => {
        items.push({
          domainId: d2.domainId,
          nodeId: d2.id,
          stageNumber: stage.index + 1,
          domainData: d2
        });
      });
    });
    return items;
  }, [tour]);
  (0, import_react50.useEffect)(() => {
    if (!tour)
      return;
    const current2 = allItems[tour.index];
    if (!current2 || !rfInstance)
      return;
    const node = nodes.find((n) => n.id === current2.nodeId);
    if (!node)
      return;
    const NODE_WIDTH = 300;
    const NODE_HEIGHT = 88;
    const NODE_COMPACT = 42;
    const w = compact ? NODE_COMPACT : NODE_WIDTH;
    const h = compact ? NODE_COMPACT : NODE_HEIGHT;
    const cx = node.position.x + w / 2;
    const cy = node.position.y + h / 2;
    rfInstance.setCenter(cx, cy, { zoom: 1.5, duration: 700 });
    useGraphStore.getState().setSelectedNodeId(current2.nodeId);
  }, [tour, tour?.index, allItems, rfInstance, nodes, compact]);
  (0, import_react50.useEffect)(() => {
    if (!tour || !tour.playing)
      return;
    if (tour.index >= allItems.length - 1) {
      useGraphStore.getState().setTour((prev2) => prev2 ? { ...prev2, playing: false } : null);
      return;
    }
    const t = setTimeout(() => {
      useGraphStore.getState().setTour(
        (prev2) => prev2 ? { ...prev2, index: prev2.index + 1, playing: false } : null
      );
    }, 2500);
    return () => clearTimeout(t);
  }, [tour, tour?.playing, tour?.index, allItems.length]);
  if (!tour)
    return null;
  const current = allItems[tour.index];
  if (!current)
    return null;
  const d = current.domainData;
  const pct = Math.round((tour.index + 1) / allItems.length * 100);
  const next = () => useGraphStore.getState().setTour(
    (prev2) => prev2 && prev2.index < allItems.length - 1 ? { ...prev2, index: prev2.index + 1, playing: false } : prev2
  );
  const prev = () => useGraphStore.getState().setTour((p) => p && p.index > 0 ? { ...p, index: p.index - 1, playing: false } : p);
  const togglePlay = () => useGraphStore.getState().setTour((p) => p ? { ...p, playing: !p.playing } : null);
  const stop = () => useGraphStore.getState().setTour(null);
  return /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay", children: /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("div", { className: "tour-overlay__card", children: [
    /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("div", { className: "tour-overlay__header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("span", { className: "tour-overlay__stage-badge", children: [
        "\u042D\u0442\u0430\u043F ",
        current.stageNumber
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("span", { className: "tour-overlay__counter", children: [
        tour.index + 1,
        " / ",
        allItems.length
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("button", { className: "tour-overlay__close", onClick: stop, title: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C", children: "\u2715" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay__title", children: current.domainId }),
    d.label && d.label !== current.domainId && /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay__subtitle", children: d.label }),
    d.description && /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay__desc", children: d.description }),
    /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("div", { className: "tour-overlay__stats", children: [
      d.fanIn > 0 && /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("span", { className: "tour-stat", children: [
        "\u2191 ",
        d.fanIn,
        " \u0432\u0445\u043E\u0434\u044F\u0449\u0438\u0445"
      ] }),
      d.fanOut > 0 && /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("span", { className: "tour-stat", children: [
        "\u2193 ",
        d.fanOut,
        " \u0438\u0441\u0445\u043E\u0434\u044F\u0449\u0438\u0445"
      ] }),
      d.entitiesCount != null && /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("span", { className: "tour-stat", children: [
        d.entitiesCount,
        " entities"
      ] })
    ] }),
    d.tags && d.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay__tags", children: d.tags.slice(0, 6).map((t, i) => /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("span", { className: "tag", style: { fontSize: 10 }, children: t }, i)) }),
    /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay__progress", children: /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay__progress-bar", children: /* @__PURE__ */ (0, import_jsx_runtime43.jsx)("div", { className: "tour-overlay__progress-fill", style: { width: pct + "%" } }) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime43.jsxs)("div", { className: "tour-overlay__controls", children: [
      /* @__PURE__ */ (0, import_jsx_runtime43.jsx)(
        "button",
        {
          className: "tour-btn",
          onClick: prev,
          disabled: tour.index === 0,
          title: "\u041D\u0430\u0437\u0430\u0434",
          children: "\u25C0"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime43.jsx)(
        "button",
        {
          className: "tour-btn tour-btn--primary",
          onClick: togglePlay,
          title: tour.playing ? "\u041F\u0430\u0443\u0437\u0430" : "\u0418\u0433\u0440\u0430\u0442\u044C",
          children: tour.playing ? "\u275A\u275A" : "\u25B6"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime43.jsx)(
        "button",
        {
          className: "tour-btn",
          onClick: next,
          disabled: tour.index >= allItems.length - 1,
          title: "\u0414\u0430\u043B\u044C\u0448\u0435",
          children: "\u25B6"
        }
      )
    ] })
  ] }) });
}
var import_react50, import_jsx_runtime43;
var init_TourOverlay = __esm({
  "src/web/components/modals/TourOverlay.tsx"() {
    "use strict";
    import_react50 = __toESM(require_react());
    init_useGraphStore();
    import_jsx_runtime43 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/lazyModal.tsx
function gatedLazyModal(loader, selectOpen) {
  const Lazy = (0, import_react51.lazy)(loader);
  return function GatedLazyModal(props) {
    const open = useGraphStore(selectOpen);
    if (!open)
      return null;
    return /* @__PURE__ */ (0, import_jsx_runtime44.jsx)(import_react51.Suspense, { fallback: null, children: /* @__PURE__ */ (0, import_jsx_runtime44.jsx)(Lazy, { ...props }) });
  };
}
var import_react51, import_jsx_runtime44;
var init_lazyModal = __esm({
  "src/web/components/layout/lazyModal.tsx"() {
    "use strict";
    import_react51 = __toESM(require_react());
    init_useGraphStore();
    import_jsx_runtime44 = __toESM(require_jsx_runtime());
  }
});

// src/web/components/layout/AppModals.tsx
function AppModals(props) {
  const helpOpen = useGraphStore((s) => s.helpOpen);
  const hotkeysOpen = useGraphStore((s) => s.hotkeysOpen);
  const contextMenu = useGraphStore((s) => s.contextMenu);
  const snackbar = useGraphStore((s) => s.snackbar);
  return /* @__PURE__ */ (0, import_jsx_runtime45.jsxs)(import_jsx_runtime45.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(HoverTooltip, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      CommandPalette,
      {
        commands: props.commands,
        onOpenFile: (filePath, fqid) => openFileInEditor(filePath, fqid)
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      HelpModal,
      {
        open: helpOpen,
        onClose: () => useGraphStore.getState().setHelpOpen(false)
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      HotkeysModal,
      {
        open: hotkeysOpen,
        onClose: () => useGraphStore.getState().setHotkeysOpen(false)
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      ValidationModal,
      {
        allDomains: props.allDomains,
        visibleDomains: props.visibleDomains,
        bookmarkedDomains: props.bookmarkedDomains
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      TopoSortModal,
      {
        allDomains: props.allDomains,
        visibleDomains: props.visibleDomains,
        bookmarkedDomains: props.bookmarkedDomains
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      LearningPathModal,
      {
        visibleDomains: props.visibleDomains,
        bookmarkedDomains: props.bookmarkedDomains,
        onStartTour: props.onStartTour
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(TourOverlay, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(EntityHierarchyModal, { entities: props.entities }),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(RulesModal, { violations: props.ruleViolations }),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      ContextMenu,
      {
        menu: contextMenu,
        onClose: () => useGraphStore.getState().setContextMenu(null),
        onAction: props.onContextAction
      }
    ),
    props.toastVisible && props.remoteInfo?.fromCache && /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(
      Toast,
      {
        message: "\u{1F4E6} \u0413\u0440\u0430\u0444 \u043F\u043E\u0441\u0442\u0440\u043E\u0435\u043D \u0438\u0437 <b>\u043A\u044D\u0448\u0430</b>" + (props.remoteInfo.fetchedAt ? " (\u043E\u0442 " + new Date(props.remoteInfo.fetchedAt).toLocaleString("ru-RU") + ")" : "") + ". \u0414\u0430\u043D\u043D\u044B\u0435 \u043C\u043E\u0433\u0443\u0442 \u0431\u044B\u0442\u044C \u0443\u0441\u0442\u0430\u0440\u0435\u0432\u0448\u0438\u043C\u0438.",
        actions: props.refreshCommand ? [{ command: props.refreshCommand }] : [],
        duration: 15e3,
        onClose: props.onToastClose,
        dontShowAgain: props.showDontShowAgain ? {
          checked: props.dontShowCacheToast || false,
          onChange: props.onDontShowCacheToastChange || (() => {
          }),
          label: "\u0411\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C \u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0441\u0435\u0440\u0432\u0435\u0440\u0430"
        } : void 0
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(Snackbar, { snackbar }),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(EntityGraphModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(ModelValidationModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(GlossaryModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(ModelDiffModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(EntitiesCatalogModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(AttributeFinderModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(LinkageFinderModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(DataTypeCatalogModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(ModelCleanupModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(DataRulesMapModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(DomainMatrixModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(UiRulesAnalyzerModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(RqlMapModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(RqlSandboxModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(ActionCatalogModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(ScenarioCatalogModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(SecurityAuditModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(MixinMapModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(HierarchyAnalyzerModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(EntityMatrixModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(AttributeMatrixModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(DomainSchemaModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(LintModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(MartinMetricsModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(DomainCompareModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(PiiModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(YamlViewerModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(GenerateSchemaModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(GenerateBatchModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(GeneratedManifestModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(WorkflowGraphModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(CheatsheetModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(PublishPreviewModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(HealthDashboardModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(DeletionSimulationModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(CreateDomainModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(DeleteDomainModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(ViewGraphModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(YamlFulltextSearchModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(GeneratedPreviewModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(ChangelogModal, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(Dialog, {}),
    /* @__PURE__ */ (0, import_jsx_runtime45.jsx)(WhatsNewModal, { diff: props.cacheDiff, server: props.remoteInfo?.server || null })
  ] });
}
var import_jsx_runtime45, HelpModal, HotkeysModal, ValidationModal, TopoSortModal, LearningPathModal, EntityHierarchyModal, RulesModal, EntitiesCatalogModal, AttributeFinderModal, GenerateSchemaModal, GeneratedManifestModal, CheatsheetModal, HealthDashboardModal, DeletionSimulationModal, CreateDomainModal, DeleteDomainModal, EntityMatrixModal, LinkageFinderModal, DataTypeCatalogModal, ModelCleanupModal, DataRulesMapModal, DomainMatrixModal, UiRulesAnalyzerModal, RqlMapModal, RqlSandboxModal, ActionCatalogModal, ScenarioCatalogModal, SecurityAuditModal, MixinMapModal, HierarchyAnalyzerModal, ModelDiffModal, ModelValidationModal, GlossaryModal, EntityGraphModal, DomainSchemaModal, LintModal, AttributeMatrixModal, MartinMetricsModal, DomainCompareModal, PiiModal, YamlViewerModal, GenerateBatchModal, WorkflowGraphModal, PublishPreviewModal, ViewGraphModal, YamlFulltextSearchModal, GeneratedPreviewModal, ChangelogModal;
var init_AppModals = __esm({
  "src/web/components/layout/AppModals.tsx"() {
    "use strict";
    init_useGraphStore();
    init_open_file();
    init_HoverTooltip();
    init_ContextMenu();
    init_Toast();
    init_Snackbar();
    init_CommandPalette();
    init_TourOverlay();
    init_common();
    init_WhatsNewModal();
    init_lazyModal();
    import_jsx_runtime45 = __toESM(require_jsx_runtime());
    HelpModal = gatedLazyModal(() => import("./chunks/HelpModal-URQVGFDF.js").then((m) => ({ default: m.HelpModal })), (s) => s.helpOpen);
    HotkeysModal = gatedLazyModal(() => import("./chunks/HotkeysModal-ZG5ELBTU.js").then((m) => ({ default: m.HotkeysModal })), (s) => s.hotkeysOpen);
    ValidationModal = gatedLazyModal(() => import("./chunks/ValidationModal-ACCKJUJO.js").then((m) => ({ default: m.ValidationModal })), (s) => s.validationOpen);
    TopoSortModal = gatedLazyModal(() => import("./chunks/TopoSortModal-MAKULC6W.js").then((m) => ({ default: m.TopoSortModal })), (s) => s.topoOpen);
    LearningPathModal = gatedLazyModal(() => import("./chunks/LearningPathModal-XLDX4ODP.js").then((m) => ({ default: m.LearningPathModal })), (s) => s.learningPathOpen);
    EntityHierarchyModal = gatedLazyModal(() => import("./chunks/EntityHierarchyModal-DKHNXXH5.js").then((m) => ({ default: m.EntityHierarchyModal })), (s) => s.entityHierarchyOpen);
    RulesModal = gatedLazyModal(() => import("./chunks/RulesModal-ECQJBN45.js").then((m) => ({ default: m.RulesModal })), (s) => s.rulesOpen);
    EntitiesCatalogModal = gatedLazyModal(() => import("./chunks/EntitiesCatalogModal-D2BR2Z44.js").then((m) => ({ default: m.EntitiesCatalogModal })), (s) => s.entityCatalogOpen);
    AttributeFinderModal = gatedLazyModal(() => import("./chunks/AttributeFinderModal-QRS3O6RB.js").then((m) => ({ default: m.AttributeFinderModal })), (s) => s.attributeFinderOpen);
    GenerateSchemaModal = gatedLazyModal(() => import("./chunks/GenerateSchemaModal-JYEMAIOB.js").then((m) => ({ default: m.GenerateSchemaModal })), (s) => s.generateSchemaOpen);
    GeneratedManifestModal = gatedLazyModal(() => import("./chunks/GeneratedManifestModal-HEW72DSV.js").then((m) => ({ default: m.GeneratedManifestModal })), (s) => s.sidecarOpen);
    CheatsheetModal = gatedLazyModal(() => import("./chunks/CheatsheetModal-UTWVXG6C.js").then((m) => ({ default: m.CheatsheetModal })), (s) => s.cheatsheetOpen);
    HealthDashboardModal = gatedLazyModal(() => import("./chunks/HealthDashboardModal-V3U77EHS.js").then((m) => ({ default: m.HealthDashboardModal })), (s) => s.healthDashboardOpen);
    DeletionSimulationModal = gatedLazyModal(() => import("./chunks/DeletionSimulationModal-QKQZCP2N.js").then((m) => ({ default: m.DeletionSimulationModal })), (s) => s.deletionSimulationOpen);
    CreateDomainModal = gatedLazyModal(() => import("./chunks/CreateDomainModal-X2JX5GBP.js").then((m) => ({ default: m.CreateDomainModal })), (s) => s.createDomainOpen);
    DeleteDomainModal = gatedLazyModal(() => import("./chunks/DeleteDomainModal-3V2TDDNH.js").then((m) => ({ default: m.DeleteDomainModal })), (s) => s.deleteDomainTarget != null);
    EntityMatrixModal = gatedLazyModal(() => import("./chunks/EntityMatrixModal-PVH3FMVN.js").then((m) => ({ default: m.EntityMatrixModal })), (s) => s.entityMatrixOpen);
    LinkageFinderModal = gatedLazyModal(() => import("./chunks/LinkageFinderModal-U2FXCFQ5.js").then((m) => ({ default: m.LinkageFinderModal })), (s) => s.linkageFinderOpen);
    DataTypeCatalogModal = gatedLazyModal(() => import("./chunks/DataTypeCatalogModal-HYITX3NJ.js").then((m) => ({ default: m.DataTypeCatalogModal })), (s) => s.dataTypeCatalogOpen);
    ModelCleanupModal = gatedLazyModal(() => import("./chunks/ModelCleanupModal-R55E7LO7.js").then((m) => ({ default: m.ModelCleanupModal })), (s) => s.modelCleanupOpen);
    DataRulesMapModal = gatedLazyModal(() => import("./chunks/DataRulesMapModal-RILDQHLG.js").then((m) => ({ default: m.DataRulesMapModal })), (s) => s.dataRulesMapOpen);
    DomainMatrixModal = gatedLazyModal(() => import("./chunks/DomainMatrixModal-B645OGZC.js").then((m) => ({ default: m.DomainMatrixModal })), (s) => s.domainMatrixOpen);
    UiRulesAnalyzerModal = gatedLazyModal(() => import("./chunks/UiRulesAnalyzerModal-YFZMQRME.js").then((m) => ({ default: m.UiRulesAnalyzerModal })), (s) => s.uiRulesAnalyzerOpen);
    RqlMapModal = gatedLazyModal(() => import("./chunks/RqlMapModal-FQVRPO3W.js").then((m) => ({ default: m.RqlMapModal })), (s) => s.rqlMapOpen);
    RqlSandboxModal = gatedLazyModal(() => import("./chunks/RqlSandboxModal-HPDVV3GY.js").then((m) => ({ default: m.RqlSandboxModal })), (s) => s.rqlSandboxOpen);
    ActionCatalogModal = gatedLazyModal(() => import("./chunks/ActionCatalogModal-EYCYFDPK.js").then((m) => ({ default: m.ActionCatalogModal })), (s) => s.actionCatalogOpen);
    ScenarioCatalogModal = gatedLazyModal(() => import("./chunks/ScenarioCatalogModal-ZMVPDE7V.js").then((m) => ({ default: m.ScenarioCatalogModal })), (s) => s.scenarioCatalogOpen);
    SecurityAuditModal = gatedLazyModal(() => import("./chunks/SecurityAuditModal-YOUZMQ6G.js").then((m) => ({ default: m.SecurityAuditModal })), (s) => s.securityAuditOpen);
    MixinMapModal = gatedLazyModal(() => import("./chunks/MixinMapModal-JTEQYLCU.js").then((m) => ({ default: m.MixinMapModal })), (s) => s.mixinMapOpen);
    HierarchyAnalyzerModal = gatedLazyModal(() => import("./chunks/HierarchyAnalyzerModal-ASCF34PS.js").then((m) => ({ default: m.HierarchyAnalyzerModal })), (s) => s.hierarchyAnalyzerOpen);
    ModelDiffModal = gatedLazyModal(() => import("./chunks/ModelDiffModal-RWWL76OI.js").then((m) => ({ default: m.ModelDiffModal })), (s) => s.modelDiffOpen);
    ModelValidationModal = gatedLazyModal(() => import("./chunks/ModelValidationModal-D2L4KSUI.js").then((m) => ({ default: m.ModelValidationModal })), (s) => s.modelValidationOpen);
    GlossaryModal = gatedLazyModal(() => import("./chunks/GlossaryModal-GT4NXNKV.js").then((m) => ({ default: m.GlossaryModal })), (s) => s.glossaryOpen);
    EntityGraphModal = gatedLazyModal(() => import("./chunks/EntityGraphModal-VL7BQM74.js").then((m) => ({ default: m.EntityGraphModal })), (s) => s.entityGraphOpen);
    DomainSchemaModal = gatedLazyModal(() => import("./chunks/DomainSchemaModal-AP7F34JD.js").then((m) => ({ default: m.DomainSchemaModal })), (s) => s.domainSchemaOpen);
    LintModal = gatedLazyModal(() => import("./chunks/LintModal-MOKAN4O5.js").then((m) => ({ default: m.LintModal })), (s) => s.lintOpen);
    AttributeMatrixModal = gatedLazyModal(() => import("./chunks/AttributeMatrixModal-QQADJB7B.js").then((m) => ({ default: m.AttributeMatrixModal })), (s) => s.attributeMatrixOpen);
    MartinMetricsModal = gatedLazyModal(() => import("./chunks/MartinMetricsModal-6HHUQ6ZZ.js").then((m) => ({ default: m.MartinMetricsModal })), (s) => s.martinOpen);
    DomainCompareModal = gatedLazyModal(() => import("./chunks/DomainCompareModal-SYSZAYRH.js").then((m) => ({ default: m.DomainCompareModal })), (s) => s.domainCompareOpen);
    PiiModal = gatedLazyModal(() => import("./chunks/PiiModal-3OBAOVT2.js").then((m) => ({ default: m.PiiModal })), (s) => s.piiOpen);
    YamlViewerModal = gatedLazyModal(() => import("./chunks/YamlViewerModal-P7ZG4GRR.js").then((m) => ({ default: m.YamlViewerModal })), (s) => s.yamlViewerOpen);
    GenerateBatchModal = gatedLazyModal(() => import("./chunks/GenerateBatchModal-BPVW4QED.js").then((m) => ({ default: m.GenerateBatchModal })), (s) => s.generateBatchOpen);
    WorkflowGraphModal = gatedLazyModal(() => import("./chunks/WorkflowGraphModal-G3SYMRIK.js").then((m) => ({ default: m.WorkflowGraphModal })), (s) => s.workflowGraphTarget != null);
    PublishPreviewModal = gatedLazyModal(() => import("./chunks/PublishPreviewModal-PBI3EUPG.js").then((m) => ({ default: m.PublishPreviewModal })), (s) => s.publishPreviewOpen);
    ViewGraphModal = gatedLazyModal(() => import("./chunks/ViewGraphModal-UYKDCHZI.js").then((m) => ({ default: m.ViewGraphModal })), (s) => s.viewGraphOpen);
    YamlFulltextSearchModal = gatedLazyModal(() => import("./chunks/YamlFulltextSearchModal-HP2ITJXX.js").then((m) => ({ default: m.YamlFulltextSearchModal })), (s) => s.yamlFulltextSearchOpen);
    GeneratedPreviewModal = gatedLazyModal(() => import("./chunks/GeneratedPreviewModal-32GF2LQP.js").then((m) => ({ default: m.GeneratedPreviewModal })), (s) => s.generatedPreviewOpen);
    ChangelogModal = gatedLazyModal(() => import("./chunks/ChangelogModal-IQGP6JN2.js").then((m) => ({ default: m.ChangelogModal })), (s) => s.changelogOpen);
  }
});

// src/web/App.tsx
function App() {
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const rules = useGraphStore((s) => s.rules);
  const viewMode = useGraphStore((s) => s.viewMode);
  const { loading: modelLoading } = useModelIndex();
  const [showModelLoader, setShowModelLoader] = (0, import_react52.useState)(true);
  (0, import_react52.useEffect)(() => {
    if (modelLoading) {
      setShowModelLoader(true);
      return;
    }
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setShowModelLoader(false));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [modelLoading]);
  useDependencyFreshness();
  const didInit = (0, import_react52.useRef)(false);
  (0, import_react52.useEffect)(() => {
    if (didInit.current)
      return;
    didInit.current = true;
    const st = useGraphStore.getState();
    st.setNodes(buildInitialNodes(GRAPH_DATA));
    st.setEdges(buildInitialEdges(GRAPH_DATA));
    document.documentElement.setAttribute("data-theme", st.theme);
  }, []);
  const CACHE_TOAST_KEY = REMOTE_INFO?.server ? `dg-cache-toast-hidden:${REMOTE_INFO.server.replace(/\/+$/, "")}` : null;
  const [toastVisible, setToastVisible] = import_react52.default.useState(() => {
    if (!REMOTE_INFO?.fromCache)
      return false;
    if (!CACHE_TOAST_KEY)
      return true;
    try {
      return localStorage.getItem(CACHE_TOAST_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [dontShowCacheToast, setDontShowCacheToast] = import_react52.default.useState(false);
  const handleDontShowCacheToast = import_react52.default.useCallback(
    (checked) => {
      setDontShowCacheToast(checked);
      if (!CACHE_TOAST_KEY)
        return;
      try {
        if (checked)
          localStorage.setItem(CACHE_TOAST_KEY, "1");
        else
          localStorage.removeItem(CACHE_TOAST_KEY);
      } catch {
      }
    },
    [CACHE_TOAST_KEY]
  );
  const {
    displayNodes,
    displayEdges,
    filteredNodes,
    filteredEdges,
    counts,
    isolatedCount,
    filteredIdsHash
  } = useGraphFilters();
  const edgesForFocus = (0, import_react52.useMemo)(() => {
    const ids = new Set(filteredNodes.map((n) => n.id));
    return displayEdges.filter((e) => ids.has(e.source) && ids.has(e.target));
  }, [displayEdges, filteredNodes]);
  const highlight = useGraphHighlight(filteredEdges, edgesForFocus);
  const cyclesInfo = (0, import_react52.useMemo)(
    () => findCycles(displayNodes, displayEdges),
    [displayNodes, displayEdges]
  );
  const healthMap = (0, import_react52.useMemo)(
    () => computeHealthMap(displayNodes, displayEdges, cyclesInfo.cycleNodes),
    [displayNodes, displayEdges, cyclesInfo]
  );
  const ruleViolations = (0, import_react52.useMemo)(
    () => evaluateRules(displayEdges, displayNodes, rules),
    [displayEdges, displayNodes, rules]
  );
  const violationsByEdge = (0, import_react52.useMemo)(() => {
    const m = /* @__PURE__ */ new Map();
    ruleViolations.forEach((v) => {
      if (!m.has(v.edgeId))
        m.set(v.edgeId, []);
      m.get(v.edgeId).push(v);
    });
    return m;
  }, [ruleViolations]);
  const edgesForRender = (0, import_react52.useMemo)(() => {
    if (highlight && (highlight.type === "focus" || highlight.type === "cycle" || highlight.type === "path")) {
      return edgesForFocus;
    }
    return filteredEdges;
  }, [filteredEdges, edgesForFocus, highlight]);
  const heatmapValues = useHeatmapValues(displayNodes, displayEdges, healthMap);
  const visibleNodes = useVisibleNodes(filteredNodes, highlight, healthMap, heatmapValues);
  const visibleEdges = useVisibleEdges(edgesForRender, highlight, violationsByEdge);
  const perfMode = (0, import_react52.useMemo)(
    () => filteredEdges.length > PERF_THRESHOLD,
    [filteredEdges.length]
  );
  const showEdgeLabels = useGraphStore((s) => s.showEdgeLabels);
  const displayEdgesForRender = (0, import_react52.useMemo)(() => {
    if (!perfMode)
      return visibleEdges;
    return visibleEdges.map((e) => ({
      ...e,
      markerEnd: void 0,
      markerStart: void 0,
      interactionWidth: 6,
      label: showEdgeLabels ? e.label : void 0
    }));
  }, [visibleEdges, perfMode, showEdgeLabels]);
  useHotkeys();
  const tooltip = useTooltip();
  const { goto, back, forward } = useNavigation();
  const snapshots = useSnapshots(REMOTE_INFO?.server || null);
  const exportsApi = useExports({
    visibleNodes,
    visibleEdges,
    counts,
    isolatedCount,
    cyclesCount: cyclesInfo.sccs.length,
    healthMap,
    cyclesInfo
  });
  const commands = useCommands({
    filteredEdges,
    navBack: back,
    navForward: forward,
    onExportJSON: exportsApi.exportJSON,
    onExportMarkdown: exportsApi.exportMarkdown,
    onExportPNG: exportsApi.exportPNGFile
  });
  const { relayout, invalidate: invalidateLayout } = useGraphLayout({
    filteredNodes,
    filteredEdges,
    filteredIdsHash
  });
  useInitialFit(visibleNodes.length);
  const interactions = useNodeInteractions({ filteredEdges });
  useGraphEvents({ displayNodes, displayEdges });
  useGlobalClickDelegation(goto, tooltip.hide);
  const handleResetAll = (0, import_react52.useCallback)(() => {
    useGraphStore.getState().resetAll();
    invalidateLayout();
    setTimeout(() => {
      const rf = useGraphStore.getState().rfInstance;
      if (rf) {
        try {
          rf.fitView({ duration: 500, padding: 0.15 });
        } catch {
        }
      }
    }, 200);
  }, [invalidateLayout]);
  const startTour = (0, import_react52.useCallback)((path) => {
    const st = useGraphStore.getState();
    st.setTour({
      stages: path.stages,
      index: 0,
      playing: false,
      startedAt: Date.now()
    });
    st.setSelectedNodeId(null);
    st.setFocusNode(null);
    st.setCycleHighlight(null);
    st.setPathResult(null);
    st.setPathSel([]);
  }, []);
  const allDomainsList = (0, import_react52.useMemo)(
    () => nodes.filter((n) => n.data.nodeType === "domain").map((n) => ({ id: n.id, domainId: n.data.domainId })),
    [nodes]
  );
  const visibleDomainsList = (0, import_react52.useMemo)(
    () => visibleNodes.filter((n) => n.data.nodeType === "domain").map((n) => ({ id: n.id, domainId: n.data.domainId })),
    [visibleNodes]
  );
  const bookmarks = useGraphStore((s) => s.bookmarks);
  const bookmarkedDomainsList = (0, import_react52.useMemo)(
    () => nodes.filter((n) => bookmarks.has(n.id) && n.data.nodeType === "domain").map((n) => ({ id: n.id, domainId: n.data.domainId })),
    [nodes, bookmarks]
  );
  const entityIndex = (0, import_react52.useMemo)(() => buildEntityIndex(GRAPH_DATA.entities || []), []);
  const filters = useGraphStore((s) => s.filters);
  const namespaceFilter = useGraphStore((s) => s.namespaceFilter);
  const tagFilters = useGraphStore((s) => s.tagFilters);
  const isolatedOnly = useGraphStore((s) => s.isolatedOnly);
  const bookmarksOnly = useGraphStore((s) => s.bookmarksOnly);
  const onlyInvalid = useGraphStore((s) => s.onlyInvalid);
  const hiddenNodeIds = useGraphStore((s) => s.hiddenNodeIds);
  const cycleHighlight = useGraphStore((s) => s.cycleHighlight);
  const activeFiltersCount = (0, import_react52.useMemo)(() => {
    let c = 0;
    if (!filters.domain)
      c++;
    if (!filters.missing)
      c++;
    if (!filters.broken)
      c++;
    if (!filters.linkage)
      c++;
    if (!filters.fqid)
      c++;
    if (namespaceFilter.trim())
      c++;
    if (tagFilters.size > 0)
      c++;
    if (isolatedOnly)
      c++;
    if (bookmarksOnly)
      c++;
    if (onlyInvalid)
      c++;
    if (hiddenNodeIds.size > 0)
      c++;
    return c;
  }, [
    filters,
    namespaceFilter,
    tagFilters,
    isolatedOnly,
    bookmarksOnly,
    onlyInvalid,
    hiddenNodeIds
  ]);
  (0, import_react52.useEffect)(() => {
    const diff = GRAPH_DATA.cacheDiff;
    if (!diff)
      return;
    if (!diff.previousFetchedAt || !diff.currentFetchedAt)
      return;
    const total = diff.added.length + diff.removed.length + diff.changed.length;
    if (total === 0)
      return;
    const serverKey = REMOTE_INFO?.server || null;
    let ackedAt = null;
    try {
      ackedAt = localStorage.getItem(
        `dg-whatsnew-ack:${serverKey || "__local__"}`
      );
    } catch {
      ackedAt = null;
    }
    if (ackedAt === diff.currentFetchedAt)
      return;
    if (ackedAt && ackedAt >= diff.currentFetchedAt)
      return;
    useGraphStore.getState().setWhatsNewOpen(true);
  }, []);
  (0, import_react52.useEffect)(() => {
    let cancelled = false;
    fetch("/api/model/diff").then((r) => r.ok ? r.json() : null).then((data) => {
      if (cancelled || !data?.diff)
        return;
      if (semanticDiffTotal(data.diff) === 0)
        return;
      const serverKey = REMOTE_INFO?.server || null;
      const fp = semanticDiffFingerprint(data.diff);
      let acked = null;
      try {
        acked = localStorage.getItem(
          `dg-whatsnew-ack-model:${serverKey || "__local__"}`
        );
      } catch {
        acked = null;
      }
      if (acked === fp)
        return;
      useGraphStore.getState().setWhatsNewOpen(true);
    }).catch(() => {
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime46.jsxs)("div", { className: "app", children: [
    /* @__PURE__ */ (0, import_jsx_runtime46.jsx)(
      Sidebar,
      {
        healthMap,
        cyclesCount: cyclesInfo.sccs.length,
        cacheDiff: GRAPH_DATA.cacheDiff || null,
        onFitView: () => {
          const rf = useGraphStore.getState().rfInstance;
          if (rf) {
            try {
              rf.fitView({ duration: 500, padding: 0.15 });
            } catch {
            }
          }
        },
        onExportStats: exportsApi.exportStats
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime46.jsxs)("main", { className: "main", children: [
      /* @__PURE__ */ (0, import_jsx_runtime46.jsx)(
        Toolbar,
        {
          counts,
          visibleNodesCount: visibleNodes.length,
          visibleEdgesCount: visibleEdges.length,
          totalNodesCount: nodes.length,
          totalEdgesCount: edges.length,
          activeFiltersCount,
          remoteInfo: REMOTE_INFO,
          cycleHighlight,
          ruleViolationsCount: ruleViolations.length,
          onFindCycles: () => document.dispatchEvent(new CustomEvent(EVT_FIND_CYCLES)),
          onStartPathFinder: () => {
            const st = useGraphStore.getState();
            st.setPathMode({ anchorId: null });
            st.setPathSel([]);
            st.setPathResult(null);
          },
          onOpenTopo: () => useGraphStore.getState().setTopoOpen(true),
          onOpenLearningPath: () => useGraphStore.getState().setLearningPathOpen(true),
          onOpenRules: () => useGraphStore.getState().setRulesOpen(true),
          onOpenEntityHierarchy: () => {
            const st = useGraphStore.getState();
            st.setEntityHierarchyInitialKey(null);
            st.setEntityHierarchyOpen(true);
          },
          onOpenValidation: () => useGraphStore.getState().setValidationOpen(true),
          onExportJSON: exportsApi.exportJSON,
          onExportMarkdown: exportsApi.exportMarkdown,
          onExportPNG: exportsApi.exportPNGFile,
          onExportMermaid: exportsApi.exportMermaidFile,
          onSaveSnapshot: snapshots.save,
          onLoadSnapshot: snapshots.load,
          onClearSnapshot: snapshots.clear,
          onSnapshotUpload: snapshots.upload,
          onApplyLayout: relayout,
          onResetAll: handleResetAll,
          onRelayout: relayout,
          onShowToast: () => setToastVisible(true),
          cacheDiff: GRAPH_DATA.cacheDiff || null
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime46.jsx)(
        GraphArea,
        {
          visibleNodes,
          visibleEdges,
          displayEdgesForRender,
          perfMode,
          heatmapValues,
          interactions,
          entities: GRAPH_DATA.entities || [],
          entityIndex,
          ruleViolations,
          onOpenEntityHierarchy: (key) => {
            const st = useGraphStore.getState();
            st.setEntityHierarchyInitialKey(key);
            st.setEntityHierarchyOpen(true);
          },
          onResetAll: handleResetAll,
          healthMap
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime46.jsx)(
      AppModals,
      {
        commands,
        entities: GRAPH_DATA.entities || [],
        allDomains: allDomainsList,
        visibleDomains: visibleDomainsList,
        bookmarkedDomains: bookmarkedDomainsList,
        ruleViolations,
        onStartTour: startTour,
        onContextAction: interactions.handleContextAction,
        remoteInfo: REMOTE_INFO,
        refreshCommand: REFRESH_COMMAND,
        toastVisible,
        onToastClose: (0, import_react52.useCallback)(() => setToastVisible(false), []),
        showDontShowAgain: !!CACHE_TOAST_KEY,
        dontShowCacheToast,
        onDontShowCacheToastChange: handleDontShowCacheToast,
        cacheDiff: GRAPH_DATA.cacheDiff || null
      }
    ),
    showModelLoader && /* @__PURE__ */ (0, import_jsx_runtime46.jsxs)(
      "div",
      {
        style: {
          position: "fixed",
          inset: 0,
          zIndex: 99999,
          background: "rgba(10, 15, 26, 0.85)",
          backdropFilter: "blur(4px)",
          WebkitBackdropFilter: "blur(4px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          color: "var(--text-200, #e2e8f0)",
          fontFamily: "system-ui, -apple-system, sans-serif"
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime46.jsx)(
            "div",
            {
              style: {
                width: 48,
                height: 48,
                border: "3px solid rgba(99, 102, 241, 0.2)",
                borderTopColor: "var(--accent, #6366f1)",
                borderRadius: "50%",
                animation: "dg-spin 0.9s linear infinite"
              }
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime46.jsx)("div", { style: { fontSize: 14 }, children: "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u043C\u043E\u0434\u0435\u043B\u0438 \u0434\u043E\u043C\u0435\u043D\u043E\u0432\u2026" }),
          /* @__PURE__ */ (0, import_jsx_runtime46.jsx)(
            "div",
            {
              style: {
                fontSize: 11,
                color: "var(--text-500, #64748b)",
                textAlign: "center",
                maxWidth: 320
              },
              children: "\u0418\u043D\u0434\u0435\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u0435\u0439, \u0441\u0432\u044F\u0437\u0435\u0439 \u0438 \u043F\u0440\u0430\u0432\u0438\u043B. \u041E\u0431\u044B\u0447\u043D\u043E \u0437\u0430\u043D\u0438\u043C\u0430\u0435\u0442 1\u20132 \u0441\u0435\u043A\u0443\u043D\u0434\u044B."
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime46.jsx)("style", { children: `@keyframes dg-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }` })
        ]
      }
    )
  ] });
}
var import_react52, import_jsx_runtime46, GRAPH_DATA, REMOTE_INFO, REFRESH_COMMAND, PERF_THRESHOLD;
var init_App = __esm({
  "src/web/App.tsx"() {
    "use strict";
    import_react52 = __toESM(require_react());
    init_useModelIndex();
    init_useGraphStore();
    init_initial();
    init_hooks();
    init_WhatsNewModal();
    init_cycles();
    init_health();
    init_rules();
    init_entities();
    init_events();
    init_Toolbar();
    init_Sidebar();
    init_GraphArea();
    init_AppModals();
    import_jsx_runtime46 = __toESM(require_jsx_runtime());
    GRAPH_DATA = readGraphData();
    REMOTE_INFO = readRemoteInfo();
    REFRESH_COMMAND = readRefreshCommand();
    PERF_THRESHOLD = 250;
  }
});

// src/web/entry.tsx
var require_entry = __commonJS({
  "src/web/entry.tsx"() {
    var import_client = __toESM(require_client());
    init_App();
    init_yaml_backup();
    var import_jsx_runtime47 = __toESM(require_jsx_runtime());
    function markFontsReady() {
      document.documentElement.classList.add("fonts-ready");
    }
    async function waitForIcons() {
      try {
        if (document.fonts && typeof document.fonts.load === "function") {
          await document.fonts.load('24px "Material Symbols Outlined"');
          markFontsReady();
          return;
        }
      } catch {
      }
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(markFontsReady);
      } else {
        setTimeout(markFontsReady, 1e3);
      }
    }
    var fallbackTimer = setTimeout(markFontsReady, 3500);
    waitForIcons().then(() => {
      clearTimeout(fallbackTimer);
    });
    var container = document.getElementById("root");
    if (!container)
      throw new Error("#root not found");
    (0, import_client.createRoot)(container).render(/* @__PURE__ */ (0, import_jsx_runtime47.jsx)(App, {}));
    yamlBackups.cleanup(30).then((n) => {
      if (n > 0)
        console.log(`[idb] \u0443\u0434\u0430\u043B\u0435\u043D\u043E \u0441\u0442\u0430\u0440\u044B\u0445 \u0431\u044D\u043A\u0430\u043F\u043E\u0432: ${n}`);
    }).catch((e) => console.warn("[idb] cleanup failed", e));
  }
});
export default require_entry();
//# sourceMappingURL=web.bundle.js.map

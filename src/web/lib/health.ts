import type {
  RFNode,
  RFEdge,
  HealthResult,
  HealthBreakdownItem,
} from "./types";

interface Degree {
  in: number;
  out: number;
}

/** Оценка узла по готовым индексам — O(refs), без сканов рёбер/узлов. */
function scoreNode(
  node: RFNode,
  degree: Degree | undefined,
  domains: Set<string>,
  cycleNodes: Set<string> | null,
): HealthResult {
  if (node.data.nodeType === "broken" || node.data.nodeType === "missing") {
    return {
      score: 0,
      breakdown: [{ reason: "Узел битый или отсутствует", delta: -100 }],
    };
  }

  const breakdown: HealthBreakdownItem[] = [];
  let score = 100;

  if (!degree || degree.in + degree.out === 0) {
    score -= 40;
    breakdown.push({ reason: "Домен изолирован (нет связей)", delta: -40 });
  }

  if (cycleNodes && cycleNodes.has(node.id)) {
    score -= 30;
    breakdown.push({ reason: "Участвует в цикле", delta: -30 });
  }

  const refs = node.data.fqidRefs || [];
  let missingRefs = 0;
  for (const r of refs) {
    if (!domains.has((r.targetDomainId || "").toLowerCase())) missingRefs++;
  }

  if (missingRefs > 0) {
    const delta = -Math.min(missingRefs * 3, 20);
    score -= Math.abs(delta);
    breakdown.push({ reason: "Битых FQID-ссылок: " + missingRefs, delta });
  }

  return { score: Math.max(0, Math.round(score)), breakdown };
}

/**
 * Health всех узлов за O(E + N + Σrefs): индекс степеней одним проходом
 * рёбер + множество доменов одним проходом узлов. Прежний per-node вызов
 * computeHealth сканировал все рёбра и все узлы на каждую ссылку —
 * O(N·E + N·refs·N) на каждое изменение фильтров/поиска.
 */
export function computeHealthMap(
  nodes: RFNode[],
  edges: RFEdge[],
  cycleNodes: Set<string> | null,
): Map<string, HealthResult> {
  const degree = new Map<string, Degree>();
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

  const domains = new Set<string>();
  for (const n of nodes) domains.add((n.data.domainId || "").toLowerCase());

  const map = new Map<string, HealthResult>();
  for (const n of nodes) {
    map.set(n.id, scoreNode(n, degree.get(n.id), domains, cycleNodes));
  }
  return map;
}

/** Оценка одного узла (совместимость); для массового расчёта — computeHealthMap. */
export function computeHealth(
  node: RFNode,
  edges: RFEdge[],
  allNodes: RFNode[],
  cycleNodes: Set<string> | null,
  missingSet: Set<string> | null,
): HealthResult {
  let degree: Degree | undefined;
  for (const e of edges) {
    if (e.source !== node.id && e.target !== node.id) continue;
    if (!degree) degree = { in: 0, out: 0 };
    if (e.source === node.id) degree.out++;
    if (e.target === node.id) degree.in++;
  }
  const domains = new Set<string>();
  for (const n of allNodes) domains.add((n.data.domainId || "").toLowerCase());
  return scoreNode(node, degree, domains, cycleNodes);
}

export function healthClass(
  score: number,
): "health-good" | "health-mid" | "health-bad" {
  if (score >= 80) return "health-good";
  if (score >= 50) return "health-mid";
  return "health-bad";
}

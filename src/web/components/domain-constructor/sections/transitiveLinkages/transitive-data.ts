import type { DomainSchema, TransitiveLinkageSchema } from "../../types";
import type { ModelIndexLike } from "../../resolver/ref-resolver";
import {
  entityInfo,
  findResolved,
  hopAttributes,
  resolveTree,
  shortRef,
  type ResolvedNode,
} from "./transitive-model";

export interface QueryRequest {
  query: string;
  limit: number;
}
export interface QueryResult {
  columns: string[];
  rows: Array<Record<string, unknown>>;
  raw?: unknown;
}
export type QueryRunner = (
  req: QueryRequest,
  signal?: AbortSignal,
) => Promise<QueryResult>;

let configured: QueryRunner | null = null;

/** Точка интеграции: хост-приложение подставляет свой транспорт к API EVO. */
export function setTransitiveQueryRunner(runner: QueryRunner | null): void {
  configured = runner;
}

export function getTransitiveQueryRunner(): QueryRunner | null {
  if (configured) return configured;
  const w = window as any;
  const injected =
    w?.RVisionDC?.queryRunner ?? w?.rVisionQueryRunner ?? w?.RVisionAPI?.query;
  return typeof injected === "function" ? (injected as QueryRunner) : null;
}

export function queryRunnerAvailable(): boolean {
  return !!getTransitiveQueryRunner();
}

function normalizeResult(data: any): QueryResult {
  const rowsRaw =
    data?.rows ??
    data?.items ??
    data?.data ??
    data?.result ??
    (Array.isArray(data) ? data : []);
  const rows: Array<Record<string, unknown>> = Array.isArray(rowsRaw)
    ? rowsRaw
    : [];
  const colsRaw =
    data?.columns ?? data?.fields ?? (rows[0] ? Object.keys(rows[0]) : []);
  const columns = (Array.isArray(colsRaw) ? colsRaw : []).map((c: any) =>
    typeof c === "string" ? c : (c?.id ?? c?.name ?? String(c)),
  );
  return { columns, rows, raw: data };
}

/** Готовый транспорт к эндпоинту выполнения запросов; подключается одной строкой. */
export function createRestRunner(endpoint = "/api/v1/rql"): QueryRunner {
  return async (req, signal) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      credentials: "include",
      body: JSON.stringify({ query: req.query, limit: req.limit }),
      signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return normalizeResult(await res.json());
  };
}

// ============ Генерация запросов ============
export function buildHopPreviewQuery(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  node: ResolvedNode,
  limit = 5,
): string {
  const attrs = hopAttributes(schema, modelIndex, node);
  const target = node.targetFqid ? shortRef(node.targetFqid) : "entity";
  const fields = ["id", ...attrs.entity.slice(0, 5).map((a) => a.id)];
  return `SELECT ${[...new Set(fields)].join(", ")} FROM ${target} LIMIT ${limit}`;
}

/** Проба кардинальности: одна строка достаточно, чтобы понять, есть ли данные. */
export function buildHopProbeQuery(node: ResolvedNode): string {
  const ref = node.linkage?.writeRef ?? node.join.linkage ?? "linkage";
  return `SELECT id FROM ${ref} LIMIT 1`;
}

export function chainPath(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TransitiveLinkageSchema,
  node: ResolvedNode,
): string {
  const roots = resolveTree(schema, modelIndex, tree);
  const parts: string[] = [
    entityInfo(
      schema,
      modelIndex,
      tree.entity
        ? `${schema.metadata.id.toLowerCase()}/${tree.entity.toLowerCase()}`
        : "",
    ).name,
  ];
  const walk = (nodes: ResolvedNode[], acc: string[]): boolean => {
    for (const n of nodes) {
      const next = [
        ...acc,
        n.linkage?.name || n.join.linkage || "?",
        n.targetName,
      ];
      if (n.id === node.id) {
        parts.push(...next);
        return true;
      }
      if (walk(n.children, next)) return true;
    }
    return false;
  };
  walk(roots, []);
  return parts.join(" → ");
}

// ============ Проба всех переходов ============
export type ProbeState = "alive" | "dead" | "error";
export interface ProbeOutcome {
  state: ProbeState;
  message?: string;
}

export async function probeTree(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TransitiveLinkageSchema,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Map<string, ProbeOutcome>> {
  const runner = getTransitiveQueryRunner();
  const out = new Map<string, ProbeOutcome>();
  if (!runner) return out;

  const nodes: ResolvedNode[] = [];
  const walk = (list: ResolvedNode[]) => {
    for (const n of list) {
      nodes.push(n);
      walk(n.children);
    }
  };
  walk(resolveTree(schema, modelIndex, tree));

  const cache = new Map<string, ProbeOutcome>();
  let done = 0;
  for (const n of nodes) {
    if (signal?.aborted) break;
    const key = n.linkage?.fqid ?? n.join.linkage ?? n.id;
    const cached = cache.get(key);
    if (cached) {
      out.set(n.id, cached);
      done++;
      onProgress?.(done, nodes.length);
      continue;
    }
    let outcome: ProbeOutcome;
    try {
      const res = await runner(
        { query: buildHopProbeQuery(n), limit: 1 },
        signal,
      );
      outcome =
        res.rows.length > 0
          ? { state: "alive" }
          : { state: "dead", message: "Связь не содержит экземпляров" };
    } catch (e) {
      outcome = { state: "error", message: (e as Error).message };
    }
    cache.set(key, outcome);
    out.set(n.id, outcome);
    done++;
    onProgress?.(done, nodes.length);
  }
  return out;
}

export async function runPreview(
  query: string,
  limit: number,
  signal?: AbortSignal,
): Promise<QueryResult> {
  const runner = getTransitiveQueryRunner();
  if (!runner) throw new Error("Источник данных не подключён");
  return runner({ query, limit }, signal);
}

export function firstNode(
  schema: DomainSchema,
  modelIndex: ModelIndexLike,
  tree: TransitiveLinkageSchema,
  id: string,
): ResolvedNode | null {
  return findResolved(resolveTree(schema, modelIndex, tree), id);
}

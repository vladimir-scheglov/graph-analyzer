import type { IncomingMessage, ServerResponse } from "http";
import type { ModelIndex, SemanticDiff } from "../../shared/model-types";
import {
  buildModelIndex,
  computeHeavyLayers,
  RawDomainEntry,
} from "../../core/analyzer/model-builder";
import { loadYaml } from "../../core/analyzer/yaml-loader";
import {
  listModelSnapshots,
  readModelSnapshotById,
} from "../../core/analyzer/model-snapshot";
import { computeSemanticDiff } from "../../core/analyzer/semantic-diff";

/**
 * Кэш ModelIndex — строится один раз при старте.
 */
let cachedIndex: ModelIndex | null = null;
let cachedDiff: SemanticDiff | null | undefined = undefined;
let cachedHasSnapshot = false;
let cachedRawDomains: RawDomainEntry[] | null = null;
let lintComputed = false;

export function setModelIndexBase(
  index: ModelIndex,
  rawDomains: RawDomainEntry[],
): void {
  cachedIndex = index;
  cachedRawDomains = rawDomains;
  lintComputed = false;
}

export function setModelDiff(
  diff: SemanticDiff | null,
  hasSnapshot: boolean,
): void {
  cachedDiff = diff;
  cachedHasSnapshot = hasSnapshot;
}

export function handleModelDiff(res: ServerResponse): void {
  if (!cachedIndex) {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end('{"error":"Model index not built"}');
    return;
  }

  ensureFullIndex();

  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-cache",
  });
  res.end(
    JSON.stringify({
      diff: cachedDiff,
      hasSnapshot: cachedHasSnapshot,
    }),
  );
}

/** M20: список снапшотов (текущий + история). */
export function handleModelSnapshots(res: ServerResponse, cacheDir: string): void {
  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-cache",
  });
  res.end(JSON.stringify({ snapshots: listModelSnapshots(cacheDir) }));
}

/** M20: diff между произвольными снапшотами (from → to). */
export function handleModelDiffRange(
  res: ServerResponse,
  cacheDir: string,
  from: string,
  to: string,
): void {
  const snapFrom = readModelSnapshotById(cacheDir, from);
  const snapTo = readModelSnapshotById(cacheDir, to);
  if (!snapFrom || !snapTo) {
    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Снапшот не найден", diff: null, hasSnapshot: false }));
    return;
  }
  const diff = computeSemanticDiff(snapFrom, snapTo);
  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-cache",
  });
  res.end(JSON.stringify({ diff, hasSnapshot: true }));
}

export function setModelIndex(
  index: ModelIndex,
  rawDomains?: RawDomainEntry[],
): void {
  cachedIndex = index;
  // rawDomains нужен handleModelLive: без него живой индекс открытого домена
  // строится из пустой базы и теряет все внешние домены → ложные «домен не
  // загружен в кэш» для реально загруженных доменов.
  if (rawDomains) cachedRawDomains = rawDomains;
  lintComputed = true;
}

/**
 * Устанавливает index, но помечает lint как невалидный.
 * Первый /api/model вызовет ensureFullIndex() → buildModelIndex() → lint.
 * Нужно для defer-rebuild: buildModelIndex() уже построил partial,
 * а lint/sonar/martin/pii досчитаются по требованию.
 */
export function setModelIndexStale(
  index: ModelIndex,
  rawDomains?: RawDomainEntry[],
): void {
  cachedIndex = index;
  if (rawDomains) cachedRawDomains = rawDomains;
  lintComputed = false;
}

/** Геттер для skip-if-unchanged в http-server. */
export function getModelIndexCached(): ModelIndex | null {
  return cachedIndex;
}

/**
 * Гарантирует, что в cachedIndex есть lint/sonar/martin/pii.
 * P2: структура уже построена light-rebuild'ом — досчитываем только тяжёлые
 * слои (computeHeavyLayers), без повторного парсинга всех YAML. Вызывается
 * лениво на /api/model (аналитика), не на каждом сохранении/правке редактора.
 */
function ensureFullIndex(): void {
  if (!cachedIndex || lintComputed || !cachedRawDomains) return;
  try {
    cachedIndex = computeHeavyLayers(cachedIndex, cachedRawDomains);
    lintComputed = true;
    console.log(
      `🔬 Lint (lazy): ${cachedIndex.lint.lintReport.stats.total} проблем, ` +
        `Sonar: ${cachedIndex.lint.sonar.overall.score}/100`,
    );
  } catch (e) {
    console.warn("[model] lazy lint failed:", e);
  }
}

export function handleModelRequest(
  req: IncomingMessage,
  res: ServerResponse,
): void {
  if (!cachedIndex) {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end('{"error":"Model index not built"}');
    return;
  }

  ensureFullIndex();

  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-cache",
  });
  res.end(JSON.stringify(cachedIndex));
}

/**
 * Живой индекс открытого домена: пересобирает структуру (без lint/sonar)
 * с подменой открытого домена на текущий YAML из редактора. Для актуальных
 * маркеров Monaco при правках (debounce на клиенте + кнопка «Пересчитать»).
 */
export function handleModelLive(
  req: IncomingMessage,
  res: ServerResponse,
): void {
  // Буферы, а не конкатенация строк: toString() по чанкам рвёт многобайтовые
  // символы (кириллицу) на границах чанков.
  const chunks: Buffer[] = [];
  let size = 0;
  let aborted = false;
  req.on("data", (c: Buffer | string) => {
    if (aborted) return;
    const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
    size += buf.length;
    if (size > 8_000_000) {
      aborted = true;
      res.writeHead(413, { "Content-Type": "application/json" });
      res.end('{"error":"Слишком большой YAML (>8 МБ)"}');
      req.destroy();
      return;
    }
    chunks.push(buf);
  });
  req.on("error", () => {
    if (!aborted && !res.writableEnded) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end('{"error":"Обрыв запроса"}');
    }
  });
  req.on("end", () => {
    if (aborted) return;
    const body = Buffer.concat(chunks).toString("utf8");
    try {
      const { domainId, yaml: text } = JSON.parse(body || "{}");
      if (!domainId || typeof text !== "string") {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end('{"error":"domainId and yaml required"}');
        return;
      }
      const base = cachedRawDomains ?? [];
      // Если сырые домены недоступны, живой индекс содержал бы только открытый
      // домен и ложно помечал внешние ссылки как «домен не загружен в кэш».
      // В этом случае отдаём стабильный полный кэш-индекс.
      if (base.length === 0 && cachedIndex) {
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-cache",
        });
        res.end(JSON.stringify(cachedIndex));
        return;
      }
      let rawData: any;
      try {
        // loadYaml обрабатывает кастомные теги (!rql и т.п.) — plain yaml.load
        // падает на них и обнуляет сущности домена, ломая проверки существования.
        rawData = loadYaml(text).data ?? {};
      } catch (e: any) {
        // Битый YAML не должен подменять домен пустым: иначе из панели проблем
        // исчезают все серверные issues (осталась бы только синтаксическая).
        // 422 → клиент сохраняет прежний живой индекс до исправления синтаксиса.
        res.writeHead(422, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            error: "YAML содержит синтаксическую ошибку — живой индекс не пересобран",
            detail: String(e?.reason || e?.message || "").split("\n")[0],
          }),
        );
        return;
      }
      const meta = base.find((d) => d.id === domainId);
      const entry: RawDomainEntry = {
        id: domainId,
        name: String(rawData?.name ?? meta?.name ?? domainId),
        version: String(rawData?.version ?? meta?.version ?? ""),
        author: String(rawData?.author ?? meta?.author ?? ""),
        tags: Array.isArray(rawData?.tags) ? rawData.tags.map(String) : meta?.tags ?? [],
        rawData,
      };
      const domains = base.filter((d) => d.id !== domainId);
      domains.push(entry);
      // P2: lintOnly — структура + lint для dg-linter маркеров редактора,
      // без sonar/martin/pii/usage/orphans (они не читаются живым индексом).
      // Запрос debounce+abort на клиенте; полный buildModelIndex на каждый
      // чих редактора блокировал event loop на секунды.
      const index = buildModelIndex(domains, { lintOnly: true });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-cache",
      });
      res.end(JSON.stringify(index));
    } catch (e: any) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: String(e?.message ?? e) }));
    }
  });
}

/**
 * Компактная сводка без тяжёлых полей — для быстрого отображения в UI.
 */
export function handleModelSummary(res: ServerResponse): void {
  if (!cachedIndex) {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end('{"error":"Model index not built"}');
    return;
  }

  ensureFullIndex();

  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-cache",
  });
  res.end(
    JSON.stringify({
      generatedAt: cachedIndex.generatedAt,
      stats: cachedIndex.stats,
      domainCount: new Set(cachedIndex.entities.map((e) => e.domainId)).size,
    }),
  );
}
export function getModelIndex(): ModelIndex | null {
  return cachedIndex;
}

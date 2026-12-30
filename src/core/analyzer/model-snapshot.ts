import fs from "fs";
import path from "path";
import type {
  ModelSnapshot,
  SemanticDiff,
} from "../../shared/model-types";
import { computeSemanticDiff } from "./semantic-diff";

/**
 * Путь к файлу состояния модели.
 * Лежит ВНЕ cacheDir (в .cache/models/), чтобы refresh его не сносил.
 */
export function getModelSnapshotPath(cacheDir: string): string {
  const cleanDir = cacheDir.replace(/[\\/]+$/, "");
  const parts = cleanDir.split(path.sep);

  const domainsIdx = parts.indexOf("domains");
  if (domainsIdx > 0) {
    const parent = parts[domainsIdx - 1];
    const hash = parts[parts.length - 1];
    // Legacy-раскладка: <project>/.cache/domains/<hash>
    if (parent === ".cache") {
      const cacheRoot = parts.slice(0, domainsIdx - 1).join(path.sep);
      return path.join(cacheRoot, ".cache", "models", hash + ".json");
    }
    // Глобальная раскладка: ~/.domna/cache/domains/<hash>.
    // Снапшот ОБЯЗАН лежать вне cacheDir: prepareRemoteCache при refresh
    // делает rmSync(cacheDir) и иначе сносит снапшот → diff теряется.
    if (parent === "cache" && domainsIdx >= 2 && parts[domainsIdx - 2] === ".domna") {
      const cacheRoot = parts.slice(0, domainsIdx).join(path.sep);
      return path.join(cacheRoot, "models", hash + ".json");
    }
  }

  return path.join(cleanDir, ".model-snapshot.json");
}

// ============ Внутреннее хранилище ============

interface StoredModelState {
  snapshot: ModelSnapshot;
  lastDiff: SemanticDiff | null;
}

function readJson<T>(p: string): T | null {
  try {
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

function writeJson(p: string, data: unknown): void {
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data, null, 2), "utf8");
  } catch (err: any) {
    console.warn(`[model-snapshot] не удалось записать ${p}: ${err.message}`);
  }
}

function hasAnyChanges(d: SemanticDiff): boolean {
  const s = d.stats;
  const base =
    s.entitiesAdded +
    s.entitiesRemoved +
    s.entitiesChanged +
    s.attributesAdded +
    s.attributesRemoved +
    s.attributesChanged +
    s.inheritanceChanged +
    s.mixinsAdded +
    s.mixinsRemoved +
    s.dataTypesAdded +
    s.dataTypesRemoved +
    s.domainsAdded +
    s.domainsRemoved +
    s.domainsChanged;
  if (base > 0) return true;
  const g =
    (s.genericAdded ?? 0) + (s.genericRemoved ?? 0) + (s.genericChanged ?? 0);
  return g > 0;
}

// ============ Публичное API ============

export interface ModelSnapshotResult {
  /** Свежий diff между сохранённым snapshot и текущим состоянием. */
  freshDiff: SemanticDiff | null;
  /** Что показывать в UI: свежий diff, если он непустой, иначе — сохранённый lastDiff. */
  effectiveDiff: SemanticDiff | null;
  /** true — снапшот ещё не был создан. */
  isFirstRun: boolean;
  /** true — в этом запуске обнаружены изменения. */
  hasChanges: boolean;
}

/**
 * Основная логика работы с состоянием модели.
 *
 *  1. Читаем сохранённое состояние (snapshot + lastDiff).
 *  2. Считаем свежий diff между сохранённым snapshot и текущим состоянием.
 *  3. Если свежий diff непустой — обновляем snapshot и lastDiff в файле.
 *  4. Если пустой — файл НЕ трогаем, а показываем сохранённый lastDiff.
 *
 * Поведение на разных запусках:
 *
 *  • Первый запуск: snapshot сохраняется, lastDiff = null, показываем пустой экран.
 *  • Refresh с изменениями: snapshot и lastDiff обновляются, показывается новый diff.
 *  • Обычный запуск после refresh: свежий diff пустой, показывается старый lastDiff.
 *  • Обычный запуск после локальных правок: свежий diff непустой, обновляем.
 */
export function updateModelSnapshot(
  cacheDir: string,
  currentSnapshot: ModelSnapshot,
): ModelSnapshotResult {
  const snapPath = getModelSnapshotPath(cacheDir);

  // Миграция: снапшот мог лежать внутри cacheDir (старая раскладка) —
  // переносим наружу, чтобы refresh его не сносил.
  try {
    if (!fs.existsSync(snapPath)) {
      const legacy = path.join(
        cacheDir.replace(/[\\/]+$/, ""),
        ".model-snapshot.json",
      );
      if (legacy !== snapPath && fs.existsSync(legacy)) {
        fs.mkdirSync(path.dirname(snapPath), { recursive: true });
        fs.renameSync(legacy, snapPath);
      }
    }
  } catch {
    /* ignore */
  }

  const stored = readJson<StoredModelState>(snapPath);

  // Первый запуск
  if (!stored || !stored.snapshot) {
    writeJson(snapPath, { snapshot: currentSnapshot, lastDiff: null });
    return {
      freshDiff: null,
      effectiveDiff: null,
      isFirstRun: true,
      hasChanges: false,
    };
  }

  const freshDiff = computeSemanticDiff(stored.snapshot, currentSnapshot);
  const hasChanges = hasAnyChanges(freshDiff);

  if (hasChanges) {
    // M20: архивируем прежний снапшот в историю (до 20 записей),
    // чтобы можно было строить diff между произвольными точками.
    archiveSnapshot(snapPath, stored.snapshot);
    writeJson(snapPath, { snapshot: currentSnapshot, lastDiff: freshDiff });
    return {
      freshDiff,
      effectiveDiff: freshDiff,
      isFirstRun: false,
      hasChanges: true,
    };
  }

  // Ничего не изменилось — файл не трогаем, показываем прошлый diff
  return {
    freshDiff,
    effectiveDiff: stored.lastDiff,
    isFirstRun: false,
    hasChanges: false,
  };
}

// ============ История снапшотов (M20) ============

const HISTORY_LIMIT = 20;

function historyDir(snapPath: string): string {
  return path.join(
    path.dirname(snapPath),
    "history",
    path.basename(snapPath, ".json"),
  );
}

function archiveSnapshot(snapPath: string, snapshot: ModelSnapshot): void {
  try {
    const dir = historyDir(snapPath);
    fs.mkdirSync(dir, { recursive: true });
    const id = `${Date.now()}`;
    fs.writeFileSync(
      path.join(dir, `${id}.json`),
      JSON.stringify({ id, takenAt: snapshot.generatedAt, snapshot }),
      "utf8",
    );
    // Чистим старые записи сверх лимита.
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort();
    for (const f of files.slice(0, Math.max(0, files.length - HISTORY_LIMIT))) {
      try {
        fs.unlinkSync(path.join(dir, f));
      } catch {
        /* ignore */
      }
    }
  } catch (err: any) {
    console.warn(`[model-snapshot] история не записана: ${err.message}`);
  }
}

export interface SnapshotListItem {
  id: string;
  takenAt: string;
  current: boolean;
}

/** Список снапшотов: текущий + история (новые сверху). */
export function listModelSnapshots(cacheDir: string): SnapshotListItem[] {
  const snapPath = getModelSnapshotPath(cacheDir);
  const out: SnapshotListItem[] = [];
  const stored = readJson<StoredModelState>(snapPath);
  if (stored?.snapshot) {
    out.push({
      id: "current",
      takenAt: stored.snapshot.generatedAt || "",
      current: true,
    });
  }
  try {
    const dir = historyDir(snapPath);
    if (fs.existsSync(dir)) {
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
        const rec = readJson<{ id: string; takenAt: string }>(path.join(dir, f));
        if (rec?.id)
          out.push({ id: rec.id, takenAt: rec.takenAt || "", current: false });
      }
    }
  } catch {
    /* ignore */
  }
  return out.sort((a, b) => (a.takenAt < b.takenAt ? 1 : -1));
}

/** Снапшот по id («current» или id из истории). */
export function readModelSnapshotById(
  cacheDir: string,
  id: string,
): ModelSnapshot | null {
  const snapPath = getModelSnapshotPath(cacheDir);
  if (id === "current") {
    return readJson<StoredModelState>(snapPath)?.snapshot ?? null;
  }
  if (!/^\d+$/.test(id)) return null;
  const rec = readJson<{ snapshot: ModelSnapshot }>(
    path.join(historyDir(snapPath), `${id}.json`),
  );
  return rec?.snapshot ?? null;
}

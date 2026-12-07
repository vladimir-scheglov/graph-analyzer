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

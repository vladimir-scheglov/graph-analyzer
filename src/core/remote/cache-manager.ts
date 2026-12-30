import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import type { RemoteInfo } from "../../shared/types";
import { sanitizeFileName } from "../utils/file-utils";
import { writeProgress, endProgress, makeProgressBar } from "../utils/logger";
import { apiLogin, withTokenRefresh } from "./auth";
import {
  apiFetchFolders,
  apiFetchExpertises,
  apiFetchExpertiseSource,
} from "./schemas-loader";
import type { RemoteFolder } from "../../shared/types";

export interface RemoteCacheOptions {
  refresh?: boolean;
  resetCache?: boolean;
  secure?: boolean;
}

export function getCachePath(serverUrl: string): string {
  const u = new URL(serverUrl);
  const hash = crypto
    .createHash("sha1")
    .update(serverUrl)
    .digest("hex")
    .slice(0, 8);

  // Глобальная папка: ~/.domna/cache/domains/<hostname>__<hash>
  const rootDir = path.join(os.homedir(), ".domna", "cache", "domains");
  return path.join(rootDir, `${u.hostname}__${hash}`);
}

export function checkRemoteCacheExists(serverUrl: string): string | null {
  const cacheDir = getCachePath(serverUrl);
  // .partial — кэш скачан с ошибками (см. _errors.json), но данные usable.
  if (
    fs.existsSync(path.join(cacheDir, ".complete")) ||
    fs.existsSync(path.join(cacheDir, ".partial"))
  ) {
    return cacheDir;
  }
  return null;
}

/**
 * Межпроцессная блокировка refresh: серверный refreshing-флаг не мешает
 * параллельному `domna --refresh` из CLI. Лок с pid; протухший (процесс мёртв
 * или старше 15 минут) — перехватывается.
 */
export function acquireCacheLock(lockPath: string): void {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(
        lockPath,
        JSON.stringify({ pid: process.pid, startedAt: Date.now() }),
        { flag: "wx" },
      );
      return;
    } catch (e: any) {
      if (e.code !== "EEXIST") throw e;
    }
    let stale = true;
    try {
      const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
      const age = Date.now() - (lock.startedAt ?? 0);
      try {
        process.kill(lock.pid, 0);
        stale = age >= 15 * 60_000;
      } catch {
        stale = true; // процесс мёртв
      }
      if (!stale) {
        throw new Error(
          `Обновление кэша уже выполняется (pid ${lock.pid}). Дождитесь завершения.`,
        );
      }
    } catch (e: any) {
      if (e.code === "ENOENT") continue; // лок освободили — повторить wx
      if (String(e.message).startsWith("Обновление кэша")) throw e;
      // битый лок — перехватываем
    }
    try {
      fs.unlinkSync(lockPath);
    } catch {
      /* ignore */
    }
  }
  throw new Error("Не удалось захватить блокировку обновления кэша");
}

export function releaseCacheLock(lockPath: string): void {
  try {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (lock.pid === process.pid) fs.unlinkSync(lockPath);
  } catch {
    /* ignore */
  }
}

function buildFolderPaths(folders: RemoteFolder[]): Map<string, string[]> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const cache = new Map<string, string[]>();
  // №60: защита от циклов в parentFolderId (битые данные сервера).
  const visiting = new Set<string>();

  function getPath(id: string): string[] {
    if (cache.has(id)) return cache.get(id)!;
    const folder = byId.get(id);
    let result: string[] = [];
    if (folder && folder.parentFolderId != null && !visiting.has(id)) {
      visiting.add(id);
      result = getPath(folder.parentFolderId).concat([
        sanitizeFileName(folder.name),
      ]);
      visiting.delete(id);
    }
    cache.set(id, result);
    return result;
  }

  for (const f of folders) getPath(f.id);
  return cache;
}

export interface PrepareRemoteCacheParams {
  serverUrl: string;
  username: string;
  password: string;
  baseDir: string;
  opts?: RemoteCacheOptions;
}

export async function prepareRemoteCache(
  params: PrepareRemoteCacheParams,
): Promise<RemoteInfo> {
  const { serverUrl, username, password } = params;
  const opts = params.opts || {};
  const cacheDir = getCachePath(serverUrl);
  const completeFlag = path.join(cacheDir, ".complete");
  const partialFlag = path.join(cacheDir, ".partial");
  const currentIndexPath = path.join(cacheDir, "_index.json");
  // Снимок предыдущего индекса — ВНЕ cacheDir: refresh заменяет каталог,
  // и снимок внутри него погибал бы вместе с кэшем («Что нового» пустое).
  const snapshotPath = cacheDir + "__previous.json";

  const hadCache =
    fs.existsSync(completeFlag) || fs.existsSync(partialFlag);
  const willDownload = !!opts.refresh || !!opts.resetCache || !hadCache;
  if (willDownload && fs.existsSync(currentIndexPath)) {
    try {
      fs.copyFileSync(currentIndexPath, snapshotPath);
      console.log("📸 Сохранён предыдущий снимок перед refresh");
    } catch {
      /* ignore */
    }
  }

  if (opts.resetCache && fs.existsSync(cacheDir)) {
    console.log("🗑  Удаление кэша: " + cacheDir);
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }

  const cacheValid =
    fs.existsSync(completeFlag) || fs.existsSync(partialFlag);
  if (cacheValid && !opts.refresh) {
    console.log("📦 Используется кэш: " + cacheDir);
    console.log("   (обновить: --refresh, сбросить: --reset-cache)");
    let fetchedAt: string | null = null;
    try {
      const idx = JSON.parse(fs.readFileSync(currentIndexPath, "utf8"));
      fetchedAt = idx.fetchedAt || null;
    } catch {
      /* ignore */
    }
    return { cacheDir, fromCache: true, server: serverUrl, fetchedAt };
  }

  const base = serverUrl.replace(/\/+$/, "");
  const loginUrl = base + "/api/evo/core/bff/graphql";
  const apiUrl = base + "/api/graphql";
  const tenantId = "00000000-0000-0000-0000-000000000000";
  // --secure → проверять сертификат (rejectUnauthorized=true)
  // без --secure (default) → не проверять (rejectUnauthorized=false)
  const rejectUnauthorized = !!opts.secure;

  writeProgress(`🔐 Логин ${username}...`);
  let token: string;
  try {
    token = await apiLogin(loginUrl, username, password, rejectUnauthorized);
  } catch (err: any) {
    endProgress();
    throw new Error("Логин: " + err.message);
  }
  endProgress();
  console.log(`🔐 Логин: ✅ (${username})`);

  const refreshCreds = {
    token: token as string | null,
    loginUrl,
    username,
    password,
    secure: rejectUnauthorized,
  };

  writeProgress("📁 Загрузка структуры папок...");
  let folders: RemoteFolder[];
  try {
    folders = await withTokenRefresh(refreshCreds, (t) =>
      apiFetchFolders(apiUrl, t, tenantId, rejectUnauthorized),
    );
  } catch (err: any) {
    endProgress();
    throw new Error("Папки: " + err.message);
  }
  endProgress();
  console.log(`📁 Структура папок: ✅ (${folders.length})`);

  const rootFolder = folders.find((f) => f.parentFolderId == null);
  if (!rootFolder) throw new Error("Корневая папка не найдена");

  writeProgress("📄 Загрузка списка доменов...");
  let domains;
  try {
    domains = await withTokenRefresh(refreshCreds, (t) =>
      apiFetchExpertises(
        apiUrl,
        t,
        tenantId,
        rootFolder.id,
        rejectUnauthorized,
        (fetched, total) => writeProgress(`📄 Домены: ${fetched}/${total}`),
      ),
    );
  } catch (err: any) {
    endProgress();
    throw new Error("Домены: " + err.message);
  }
  endProgress();

  // Синхронизируем локальный token — он мог обновиться при перелогине
  token = refreshCreds.token as string;

  const targetDomains = domains.filter((d) => d.type === "DOMAIN");
  const enabledCount = targetDomains.filter((d) => d.status === "ENABLED").length;

  console.log(
    `📄 Домены: ✅ всего ${domains.length}, DOMAIN ${targetDomains.length} ` +
      `(ENABLED ${enabledCount}, DISABLED ${targetDomains.length - enabledCount})`,
  );

  // Атомарный refresh: скачиваем в staging-каталог рядом, старый кэш не
  // трогаем до успешного завершения; затем подменяем rename'ом. Крах посреди
  // загрузки оставляет старый кэш целым.
  const stagingDir = cacheDir + ".staging";
  const oldDir = cacheDir + ".old";
  const lockPath = cacheDir + ".lock";
  acquireCacheLock(lockPath);
  try {
  if (fs.existsSync(stagingDir))
    fs.rmSync(stagingDir, { recursive: true, force: true });
  fs.mkdirSync(stagingDir, { recursive: true });

  fs.writeFileSync(
    path.join(stagingDir, "_index.json"),
    JSON.stringify(
      {
        server: serverUrl,
        fetchedAt: new Date().toISOString(),
        rootFolderId: rootFolder.id,
        folders,
        domains: domains.map((d) => ({
          id: d.id,
          sourceId: d.sourceId,
          folderId: d.folderId,
          type: d.type,
          name: d.name,
          status: d.status,
          version: d.version,
          description: d.description,
          author: d.author,
          tags: d.tags || [],
          createdAt: d.createdAt || null,
          updatedAt: d.updatedAt || null,
          objectType: d.objectType || null,
          hasDraft:
            typeof d.draft === "string" && d.draft.trim().length > 0
              ? true
              : false,
          updater: d.updater
            ? { displayName: d.updater.displayName, id: d.updater.id }
            : null,
        })),
      },
      null,
      2,
    ),
    "utf8",
  );

  const folderPaths = buildFolderPaths(folders);
  const errors: Array<{ id: string; sourceId: string; error: string }> = [];
  let saved = 0;
  const total = targetDomains.length;

  for (let i = 0; i < total; i++) {
    const d = targetDomains[i];
    const shortName = (d.sourceId || d.id).slice(0, 40);
    writeProgress(
      `💾 Скачивание схем ${makeProgressBar(i + 1, total)} — ${shortName}`,
    );
    try {
      const fetched = await withTokenRefresh(refreshCreds, (t) =>
        apiFetchExpertiseSource(apiUrl, t, tenantId, d.id, rejectUnauthorized),
      );
      const sourceCode = fetched.source;
      if (!sourceCode || typeof sourceCode !== "string") {
        errors.push({
          id: d.id,
          sourceId: d.sourceId,
          error: "Пустой sourceCode",
        });
        continue;
      }
      const folderPath = folderPaths.get(d.folderId) || [];
      const fullDir = path.join(stagingDir, ...folderPath);
      fs.mkdirSync(fullDir, { recursive: true });
      const fileName = sanitizeFileName(d.sourceId) + ".ro";
      fs.writeFileSync(path.join(fullDir, fileName), sourceCode, "utf8");
      saved++;
    } catch (err: any) {
      errors.push({ id: d.id, sourceId: d.sourceId, error: err.message });
    }
  }
  endProgress();
  token = refreshCreds.token as string;

  if (saved === 0 && total > 0) {
    throw new Error(
      `Не удалось скачать ни одного домена (${errors.length} ошибок) — старый кэш сохранён`,
    );
  }

  if (errors.length > 0) {
    fs.writeFileSync(
      path.join(stagingDir, "_errors.json"),
      JSON.stringify(errors, null, 2),
      "utf8",
    );
  }

  // Предыдущий снимок переносим в новый кэш — его читает collectCacheDiff.
  if (fs.existsSync(snapshotPath)) {
    fs.copyFileSync(snapshotPath, path.join(stagingDir, "_index_previous.json"));
  }

  // .complete — только полностью успешная загрузка; частичная помечается
  // .partial (кэш usable, но не маскируется под полный).
  if (errors.length === 0) {
    fs.writeFileSync(path.join(stagingDir, ".complete"), new Date().toISOString(), "utf8");
  } else {
    fs.writeFileSync(path.join(stagingDir, ".partial"), new Date().toISOString(), "utf8");
  }

  // Атомарная подмена: old → .old, staging → cacheDir, .old удаляем.
  if (fs.existsSync(oldDir))
    fs.rmSync(oldDir, { recursive: true, force: true });
  if (fs.existsSync(cacheDir)) fs.renameSync(cacheDir, oldDir);
  fs.renameSync(stagingDir, cacheDir);
  if (fs.existsSync(oldDir))
    fs.rmSync(oldDir, { recursive: true, force: true });

  console.log(`💾 Сохранено: ${saved}/${total}`);
  if (errors.length > 0)
    console.log(
      `⚠️  Ошибок: ${errors.length} → ${path.join(cacheDir, "_errors.json")} (кэш помечен .partial)`,
    );
  console.log("📂 Кэш: " + cacheDir);

  return {
    cacheDir,
    fromCache: false,
    server: serverUrl,
    fetchedAt: new Date().toISOString(),
  };
  } finally {
    releaseCacheLock(lockPath);
    // При отказе staging не должен переживать попытку.
    if (fs.existsSync(stagingDir))
      fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

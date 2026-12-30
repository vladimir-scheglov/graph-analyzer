import fs from "fs";
import path from "path";

export function sanitizeFileName(name: string): string {
  let s = String(name)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim();
  // №60: "." / ".." / "..." — выход из директории при построении путей.
  if (/^\.+$/.test(s)) s = s.replace(/\./g, "_");
  return (s || "unnamed").slice(0, 200);
}

/** Атомарная запись JSON: tmp + rename — крах не оставляет битый файл. */
export function writeJsonAtomic(filePath: string, value: unknown): void {
  const tmp = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
  try {
    fs.renameSync(tmp, filePath);
  } catch (e) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
    throw e;
  }
}

/**
 * Резолв пути внутри rootDir с защитой от symlink наружу (№53).
 * null — путь вне корня (включая symlink-обход).
 */
export function resolveInsideRoot(
  rootDir: string,
  filePath: string,
): string | null {
  const rootResolved = path.resolve(rootDir);
  const resolved = path.resolve(filePath);
  if (
    resolved !== rootResolved &&
    !resolved.startsWith(rootResolved + path.sep)
  )
    return null;
  let realRoot: string;
  try {
    realRoot = fs.realpathSync(rootResolved);
  } catch {
    return null;
  }
  try {
    const real = fs.realpathSync(resolved);
    if (real !== realRoot && !real.startsWith(realRoot + path.sep)) return null;
    return real;
  } catch {
    // Новый файл — проверяем realpath ближайшего существующего родителя.
    let dir = path.dirname(resolved);
    for (;;) {
      try {
        const realDir = fs.realpathSync(dir);
        if (realDir !== realRoot && !realDir.startsWith(realRoot + path.sep))
          return null;
        return resolved;
      } catch {
        const parent = path.dirname(dir);
        if (parent === dir) return null;
        dir = parent;
      }
    }
  }
}

export function truncate(
  str: string | null | undefined,
  maxLength: number,
): string {
  if (!str) return "";
  return str.length > maxLength ? str.substring(0, maxLength - 3) + "..." : str;
}

import fs from "fs";
import os from "os";
import path from "path";
import readline from "readline";
import { printHelp } from "./help";
import { getCliInvocation } from "./constants";
import { apiLogin } from "../core/remote/auth";
import { httpPost } from "../core/remote/http-client";

/** План запуска, выбранный в интерактивном режиме. */
export type InteractivePlan =
  | { mode: "local"; dir: string; port: number }
  | {
      mode: "hybrid";
      dir: string;
      server: string;
      username: string;
      password: string;
      port: number;
      secure: boolean;
    }
  | {
      mode: "remote";
      server: string;
      username?: string;
      password?: string;
      port: number;
      refresh: boolean | string | undefined;
      resetCache: boolean;
      secure: boolean;
    };

// ============ Цвета (только для TTY) ============

const useColor = !!process.stdout.isTTY;
const c = (code: string, s: string): string => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = (s: string) => c("1", s);
const dim = (s: string) => c("2", s);
const cyan = (s: string) => c("36", s);
const green = (s: string) => c("32", s);
const yellow = (s: string) => c("33", s);
const red = (s: string) => c("31", s);

// ============ Память последних настроек ============

interface Prefs {
  lastDir?: string;
  lastServer?: string;
  lastLogin?: string;
  lastPort?: number;
  recentServers?: string[];
}

const PREFS_PATH = path.join(os.homedir(), ".domna", "interactive.json");

function loadPrefs(): Prefs {
  try {
    return JSON.parse(fs.readFileSync(PREFS_PATH, "utf8"));
  } catch {
    return {};
  }
}

function savePrefs(p: Prefs): void {
  try {
    fs.mkdirSync(path.dirname(PREFS_PATH), { recursive: true });
    fs.writeFileSync(PREFS_PATH, JSON.stringify(p, null, 2));
  } catch { /* ignore */ }
}

// ============ Helpers ввода ============

function makeRl(): readline.Interface {
  return readline.createInterface({ input: process.stdin, output: process.stdout });
}

function ask(rl: readline.Interface, prompt: string, def?: string): Promise<string> {
  const suffix = def ? dim(` [${def}]`) : "";
  return new Promise((resolve) => {
    rl.question(`${prompt}${suffix}: `, (ans) => {
      const v = ans.trim();
      resolve(v || def || "");
    });
  });
}

function askPassword(rl: readline.Interface, prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const anyRl = rl as any;
    const orig = anyRl._writeToOutput?.bind(rl);
    anyRl._writeToOutput = (s: string) => {
      if (!orig) return;
      // печатаем сам prompt, символы пароля маскируем
      if (s.includes(prompt)) orig(s);
      else if (s === "\r\n" || s === "\n") orig(s);
      else orig("*");
    };
    rl.question(`${prompt}: `, (ans) => {
      anyRl._writeToOutput = orig;
      (anyRl.output as NodeJS.WriteStream)?.write?.("\n");
      resolve(ans);
    });
  });
}

async function askYesNo(rl: readline.Interface, prompt: string, def = false): Promise<boolean> {
  const hint = def ? "Y/n" : "y/N";
  const ans = (await ask(rl, `${prompt} (${hint})`)).toLowerCase();
  if (!ans) return def;
  return ans === "y" || ans === "yes" || ans === "д" || ans === "да";
}

async function askPort(rl: readline.Interface, def: number): Promise<number> {
  for (;;) {
    const raw = await ask(rl, "HTTP-порт", String(def));
    if (/^\d+$/.test(raw)) {
      const n = parseInt(raw, 10);
      if (n >= 0 && n <= 65535) return n;
    }
    console.log(red("  Некорректный порт (0..65535)."));
  }
}

async function askDir(rl: readline.Interface, def: string | undefined, candidates: string[]): Promise<string> {
  if (candidates.length) {
    console.log(dim("  Найденные каталоги со схемами (.ro):"));
    candidates.forEach((d, i) => console.log(dim(`    ${i + 1}. ${d}`)));
  }
  for (;;) {
    const raw = await ask(rl, "Каталог со схемами", def);
    if (!raw) { console.log(red("  Укажите каталог.")); continue; }
    const resolved = path.resolve(raw);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      console.log(red(`  Каталог не найден: ${resolved}`));
      continue;
    }
    return resolved;
  }
}

async function askServer(rl: readline.Interface, def: string | undefined, recent: string[]): Promise<string> {
  if (recent.length) {
    console.log(dim("  Недавние серверы:"));
    recent.forEach((s, i) => console.log(dim(`    ${i + 1}. ${s}`)));
  }
  for (;;) {
    const raw = await ask(rl, "URL сервера (https://…)", def);
    if (!raw) { console.log(red("  Укажите URL.")); continue; }
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const u = new URL(withProto);
      return `${u.protocol}//${u.host}`;
    } catch {
      console.log(red("  Некорректный URL."));
    }
  }
}

// ============ Обнаружение окружения ============

function findCandidateDirs(): string[] {
  const out: string[] = [];
  try {
    const cwd = process.cwd();
    for (const name of fs.readdirSync(cwd)) {
      const full = path.join(cwd, name);
      try {
        if (!fs.statSync(full).isDirectory()) continue;
        if (name === "node_modules" || name.startsWith(".")) continue;
        const hasRo = fs.readdirSync(full).some((f) => f.endsWith(".ro"));
        if (hasRo) out.push(name);
      } catch { /* ignore */ }
    }
    // сам cwd тоже может содержать .ro
    if (fs.readdirSync(cwd).some((f) => f.endsWith(".ro"))) out.unshift(".");
  } catch { /* ignore */ }
  return out.slice(0, 8);
}

function listCachedServers(): string[] {
  const root = path.join(os.homedir(), ".domna", "cache", "domains");
  const out: string[] = [];
  try {
    for (const name of fs.readdirSync(root)) {
      if (fs.existsSync(path.join(root, name, ".complete"))) {
        out.push(name.split("__")[0]);
      }
    }
  } catch { /* ignore */ }
  return [...new Set(out)];
}

function showUserGuide(): void {
  const candidates = [
    path.join(process.cwd(), "USER_GUIDE.md"),
    path.join(__dirname, "..", "..", "USER_GUIDE.md"),
    path.join(__dirname, "..", "..", "..", "USER_GUIDE.md"),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  console.log("");
  if (found) {
    console.log(green(`Руководство пользователя: ${found}`));
    console.log(dim("Откройте его в редакторе или просмотрите командой:"));
    console.log(dim(`  less "${found}"`));
  } else {
    console.log(yellow("USER_GUIDE.md не найден рядом с приложением."));
    console.log(dim("См. репозиторий проекта / README.md."));
  }
  console.log("");
}

// ============ Проверка соединения ============

const NETWORK_ERR = /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|socket hang up|timeout|Invalid URL|self[- ]signed|certificate|unable to verify|DEPTH_ZERO/i;

/** Проверить доступность сервера и (при наличии кредов) логин. */
export async function verifyServer(
  server: string,
  username: string | undefined,
  password: string | undefined,
  secure: boolean,
): Promise<{ ok: boolean; message: string }> {
  const base = server.replace(/\/+$/, "");
  const loginUrl = base + "/api/evo/core/bff/graphql";
  if (username && password) {
    try {
      await apiLogin(loginUrl, username, password, secure);
      return { ok: true, message: `Сервер доступен, логин успешен (${username})` };
    } catch (err: any) {
      const msg = String(err?.message || err);
      return NETWORK_ERR.test(msg)
        ? { ok: false, message: `Сервер недоступен: ${msg}` }
        : { ok: false, message: `Логин не выполнен: ${msg}` };
    }
  }
  // Без кредов — только доступность
  try {
    const res = await httpPost(loginUrl, { query: "{ __typename }" }, {}, secure);
    return { ok: true, message: `Сервер доступен (HTTP ${res.status})` };
  } catch (err: any) {
    const msg = String(err?.message || err);
    if (/Bad JSON/i.test(msg)) {
      return { ok: true, message: "Сервер отвечает (ответ не JSON — проверьте URL)" };
    }
    return { ok: false, message: `Сервер недоступен: ${msg}` };
  }
}

/** Показать результат проверки; при ошибке спросить, продолжать ли. */
async function confirmConnection(
  rl: readline.Interface,
  server: string,
  username: string | undefined,
  password: string | undefined,
  secure: boolean,
): Promise<boolean> {
  console.log(dim("  Проверка соединения…"));
  const res = await verifyServer(server, username, password, secure);
  if (res.ok) {
    console.log(green(`  ✅ ${res.message}`));
    return true;
  }
  console.log(red(`  ❌ ${res.message}`));
  return askYesNo(rl, "Продолжить запуск несмотря на ошибку?", false);
}

// ============ Баннер ============

function printBanner(): void {
  let version = "";
  try {
    version = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8")).version;
  } catch { /* ignore */ }
  console.log("");
  console.log(cyan(bold("  Domains Analyzer")) + (version ? dim(`  v${version}`) : ""));
  console.log(dim("  Анализ схем доменов R-Vision EVO: граф зависимостей, линтер,"));
  console.log(dim("  метрики, семантический diff, валидация и конструктор доменов."));
  console.log("");
}

// ============ Главный цикл ============

export async function runInteractive(): Promise<InteractivePlan | null> {
  const rl = makeRl();
  const prefs = loadPrefs();
  const candidates = findCandidateDirs();
  const cached = listCachedServers();

  printBanner();
  if (cached.length) {
    console.log(dim(`  Доступен кэш серверов: ${cached.join(", ")}`));
  }
  console.log(dim(`  Подсказка: запустить без мастера можно так — ${getCliInvocation()} <аргументы>`));
  console.log("");

  try {
    for (;;) {
      console.log(bold("Выберите режим:"));
      console.log(`  ${green("1")} — Локальный      ${dim("файлы из каталога, без валидации")}`);
      console.log(`  ${green("2")} — Гибридный      ${dim("каталог + серверная валидация")}`);
      console.log(`  ${green("3")} — Удалённый      ${dim("кэш + публикация на сервер")}`);
      console.log(`  ${green("4")} — Справка         ${dim("режимы и аргументы CLI")}`);
      console.log(`  ${green("5")} — User Guide      ${dim("руководство пользователя")}`);
      console.log(`  ${green("0")} — Выход`);
      const choice = (await ask(rl, "Режим", "1")).trim();

      if (choice === "0") return null;
      if (choice === "4") { printHelp(); continue; }
      if (choice === "5") { showUserGuide(); continue; }

      if (choice === "1") {
        const dir = await askDir(rl, prefs.lastDir || candidates[0], candidates);
        const port = await askPort(rl, prefs.lastPort ?? 3000);
        savePrefs({ ...prefs, lastDir: dir, lastPort: port });
        console.log("");
        console.log(dim(`Эквивалент: ${getCliInvocation()} "${dir}" ${port}`));
        if (!(await askYesNo(rl, "Запустить?", true))) continue;
        return { mode: "local", dir, port };
      }

      if (choice === "2") {
        const dir = await askDir(rl, prefs.lastDir || candidates[0], candidates);
        const server = await askServer(rl, prefs.lastServer, prefs.recentServers || []);
        const username = await ask(rl, "Логин", prefs.lastLogin);
        const password = await askPassword(rl, "Пароль");
        const port = await askPort(rl, prefs.lastPort ?? 3000);
        const secure = await askYesNo(rl, "Проверять TLS-сертификат (--secure)?", false);
        if (!username || !password) {
          console.log(red("  Логин и пароль обязательны для гибридного режима."));
          continue;
        }
        const recent = [server, ...(prefs.recentServers || []).filter((s) => s !== server)].slice(0, 5);
        savePrefs({ ...prefs, lastDir: dir, lastServer: server, lastLogin: username, lastPort: port, recentServers: recent });
        if (!(await confirmConnection(rl, server, username, password, secure))) continue;
        console.log("");
        console.log(dim(`Эквивалент: ${getCliInvocation()} "${dir}" --server ${server} --login ${username} --password *** ${port}${secure ? " --secure" : ""}`));
        if (!(await askYesNo(rl, "Запустить?", true))) continue;
        return { mode: "hybrid", dir, server, username, password, port, secure };
      }

      if (choice === "3") {
        const server = await askServer(rl, prefs.lastServer || (cached[0] ? `https://${cached[0]}` : undefined), prefs.recentServers || []);
        const hasCache = cached.some((h) => server.includes(h));
        let username: string | undefined;
        let password: string | undefined;
        if (hasCache) {
          console.log(dim(`  Кэш для ${server} найден — можно работать без логина.`));
          if (await askYesNo(rl, "Использовать кэш без авторизации?", true)) {
            // без логина
          } else {
            username = await ask(rl, "Логин", prefs.lastLogin);
            password = await askPassword(rl, "Пароль");
          }
        } else {
          username = await ask(rl, "Логин", prefs.lastLogin);
          password = await askPassword(rl, "Пароль");
        }
        const port = await askPort(rl, prefs.lastPort ?? 3000);
        const refreshAns = await ask(rl, "Обновить кэш? (Enter — нет, always, или TTL 1d/10h/30m)", "");
        let refresh: boolean | string | undefined;
        if (!refreshAns) refresh = undefined;
        else if (refreshAns === "always" || refreshAns === "yes" || refreshAns === "y") refresh = true;
        else if (/^\d+[smhd]$/i.test(refreshAns)) refresh = refreshAns;
        else { console.log(yellow("  Не распознано — использую кэш без обновления.")); refresh = undefined; }
        const resetCache = await askYesNo(rl, "Сбросить кэш перед загрузкой (--reset-cache)?", false);
        const secure = await askYesNo(rl, "Проверять TLS-сертификат (--secure)?", false);
        const recent = [server, ...(prefs.recentServers || []).filter((s) => s !== server)].slice(0, 5);
        savePrefs({ ...prefs, lastServer: server, lastLogin: username || prefs.lastLogin, lastPort: port, recentServers: recent });
        if (!(await confirmConnection(rl, server, username, password, secure))) continue;
        console.log("");
        console.log(dim(`Эквивалент: ${getCliInvocation()} --server ${server}${username ? ` --login ${username} --password ***` : ""} --port ${port}${refresh === true ? " --refresh" : typeof refresh === "string" ? ` --refresh ${refresh}` : ""}${resetCache ? " --reset-cache" : ""}${secure ? " --secure" : ""}`));
        if (!(await askYesNo(rl, "Запустить?", true))) continue;
        return { mode: "remote", server, username, password, port, refresh, resetCache, secure };
      }

      console.log(yellow("  Неизвестный пункт, попробуйте ещё раз."));
    }
  } finally {
    rl.close();
  }
}
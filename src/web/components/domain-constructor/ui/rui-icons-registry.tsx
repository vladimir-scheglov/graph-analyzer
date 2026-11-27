import { Component, createElement, type ComponentType, type ReactNode } from "react";
import * as RuiModule from "../../../rui-icons";

/* ═══════════════════════════════════════════════════════════
   Реестр иконок дизайн-системы.
   Источник — сам пакет rui-icons: карта «имя → компонент».
   Форма экспорта может отличаться (Icons / iconMap / default /
   именованные *Icon), поэтому реестр собирается объединением
   всех пригодных экспортов — ни одна иконка не теряется.
   ═══════════════════════════════════════════════════════════ */

export type IconComponent = ComponentType<Record<string, unknown>>;

const MODULE = RuiModule as unknown as Record<string, unknown>;

function isComponent(v: unknown): v is IconComponent {
    if (typeof v === "function") return true;
    if (v && typeof v === "object") return typeof (v as { $$typeof?: unknown }).$$typeof === "symbol";
    return false;
}

const normalize = (raw: string): string => raw.replace(/Icon$/, "");
const VALID = /^[A-Z][A-Za-z0-9]*$/;

function harvestObject(obj: unknown, into: Map<string, IconComponent>): number {
    if (!obj || typeof obj !== "object") return 0;
    let n = 0;
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
        if (!isComponent(value)) continue;
        const name = normalize(key);
        if (!VALID.test(name) || into.has(name)) continue;
        into.set(name, value);
        n++;
    }
    return n;
}

function buildRegistry(): { map: Map<string, IconComponent>; sources: string[] } {
    const map = new Map<string, IconComponent>();
    const sources: string[] = [];

    for (const [key, value] of Object.entries(MODULE)) {
        if (key === "IconNames" || key === "__esModule") continue;
        if (isComponent(value)) {
            const name = normalize(key);
            if (VALID.test(name) && !map.has(name)) { map.set(name, value); sources.push(`export:${key}`); }
            continue;
        }
        const before = map.size;
        harvestObject(value, map);
        if (map.size > before) sources.push(key);
    }
    return { map, sources: [...new Set(sources)] };
}

const built = buildRegistry();

export const RUI_ICONS: Record<string, IconComponent> = Object.fromEntries(built.map);
export const RUI_ICON_NAMES: string[] = [...built.map.keys()].sort((a, b) => a.localeCompare(b, "en"));
export const REGISTRY_SIZE = RUI_ICON_NAMES.length;
export const REGISTRY_SOURCES = built.sources;
export const REGISTRY_READY = REGISTRY_SIZE > 0;

/* ═══════════ токенизация и категории ═══════════ */

export function tokensOf(name: string): string[] {
    return name
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
}

export interface IconCategory { id: string; label: string; hue: string; hint: string; }

export const ICON_CATEGORIES: IconCategory[] = [
    { id: "format", label: "Форматирование", hue: "--ent-pink", hint: "Текст, выравнивание, таблицы, формулы" },
    { id: "security", label: "Безопасность", hue: "--danger", hint: "Доступ, защита, аудит, угрозы" },
    { id: "people", label: "Люди", hue: "--ent-blue", hint: "Пользователи, команды, роли" },
    { id: "infra", label: "Инфраструктура", hue: "--ent-cyan", hint: "Серверы, сети, ОС, интеграции" },
    { id: "analytics", label: "Аналитика", hue: "--ent-teal", hint: "Графики, метрики, дашборды" },
    { id: "files", label: "Документы", hue: "--ent-amber", hint: "Файлы, вложения, архивы" },
    { id: "comms", label: "Коммуникации", hue: "--ent-violet", hint: "Почта, чаты, уведомления" },
    { id: "finance", label: "Финансы и логистика", hue: "--ent-green", hint: "Деньги, счета, склад, доставка" },
    { id: "media", label: "Медиа и графика", hue: "--ent-pink", hint: "Изображения, звук, рисование" },
    { id: "status", label: "Состояния", hue: "--ent-amber", hint: "Статусы, время, видимость, избранное" },
    { id: "actions", label: "Действия", hue: "--accent", hint: "Создание, правка, обмен, инструменты" },
    { id: "nav", label: "Навигация", hue: "--ent-cyan", hint: "Стрелки, меню, разделы, раскладка" },
    { id: "misc", label: "Прочее", hue: "--text-400", hint: "Предметные и абстрактные символы" },
];

const RULES: Array<{ id: string; tokens: string[] }> = [
    { id: "format", tokens: ["bold", "italic", "underline", "strikethrough", "strike", "align", "alignment", "indent", "outdent", "quote", "blockquote", "braces", "unbrace", "brackets", "parentheses", "text", "font", "typography", "heading", "paragraph", "bullet", "numbered", "table", "column", "columns", "row", "rows", "cell", "merge", "split", "wrap", "spacing", "uppercase", "lowercase", "subscript", "superscript", "formula", "function", "math", "calculate", "calculator", "ligature", "kerning"] },
    { id: "security", tokens: ["shield", "lock", "unlock", "locked", "unlocked", "key", "keys", "security", "secure", "guard", "protect", "protection", "firewall", "virus", "bug", "threat", "risk", "vulnerability", "permission", "permissions", "access", "role", "roles", "policy", "audit", "compliance", "certificate", "fingerprint", "password", "secret", "vault"] },
    { id: "people", tokens: ["user", "users", "person", "people", "team", "group", "groups", "profile", "avatar", "account", "contact", "contacts", "employee", "staff", "member", "members", "customer", "client", "crowd", "community", "identity"] },
    { id: "infra", tokens: ["server", "servers", "database", "db", "cloud", "network", "cpu", "chip", "processor", "memory", "ram", "disk", "drive", "storage", "hdd", "ssd", "vmware", "virtual", "vm", "container", "docker", "kubernetes", "linux", "ubuntu", "debian", "centos", "windows", "apple", "android", "terminal", "console", "code", "api", "webhook", "plug", "unplug", "socket", "wifi", "ethernet", "globe", "world", "internet", "link", "unlink", "chain", "node", "nodes", "cluster", "host", "hosting", "router", "gateway", "proxy", "dns", "ip", "port"] },
    { id: "analytics", tokens: ["chart", "charts", "graph", "graphs", "pie", "bar", "bars", "line", "lines", "plot", "analytics", "statistic", "statistics", "stats", "dashboard", "gauge", "meter", "value", "variable", "counter", "count", "sum", "sigma", "percent", "percentage", "trend", "growth", "kpi", "metric", "metrics", "histogram", "report", "reports"] },
    { id: "files", tokens: ["file", "files", "document", "documents", "doc", "docs", "paper", "page", "pages", "sheet", "note", "notes", "notebook", "book", "books", "clipboard", "attachment", "attach", "paperclip", "archive", "zip", "folder", "folders", "directory", "catalog"] },
    { id: "comms", tokens: ["mail", "email", "envelope", "message", "messages", "chat", "comment", "comments", "discussion", "bell", "notification", "notifications", "send", "share", "phone", "call", "telephone", "broadcast", "megaphone", "announce", "inbox", "outbox", "reply", "subscribe"] },
    { id: "finance", tokens: ["wallet", "money", "cash", "coin", "coins", "currency", "ruble", "dollar", "euro", "credit", "card", "payment", "pay", "bill", "invoice", "receipt", "cart", "basket", "shop", "store", "bag", "box", "package", "parcel", "warehouse", "truck", "delivery", "shipping", "logistics", "purchase", "sale", "discount", "price", "bank", "safe", "gift", "bonus"] },
    { id: "media", tokens: ["image", "images", "photo", "picture", "gallery", "video", "film", "movie", "camera", "mic", "microphone", "audio", "volume", "sound", "mute", "music", "palette", "color", "colour", "brush", "paint", "pen", "draw", "sketch", "crop", "resize", "rotate", "flip", "mirror", "contrast", "brightness", "saturation", "blur", "sharp", "layers", "canvas", "frame"] },
    { id: "status", tokens: ["check", "checkmark", "tick", "success", "done", "complete", "warning", "warn", "alert", "danger", "error", "fail", "failure", "info", "information", "help", "question", "clock", "time", "timer", "hourglass", "calendar", "date", "schedule", "flag", "star", "favorite", "heart", "like", "bookmark", "pin", "pinned", "eye", "view", "visible", "hidden", "hide", "show", "progress", "loader", "loading", "spinner", "wait", "pending", "blocked", "banned", "forbid", "prohibited", "history"] },
    { id: "actions", tokens: ["add", "plus", "minus", "remove", "delete", "trash", "bin", "edit", "pencil", "create", "new", "copy", "duplicate", "clone", "paste", "cut", "save", "download", "upload", "import", "export", "refresh", "reload", "sync", "update", "undo", "redo", "repeat", "reset", "search", "find", "filter", "funnel", "settings", "gear", "cog", "tool", "tools", "wrench", "hammer", "wand", "magic", "zoom", "zoomin", "zoomout", "play", "pause", "stop", "record", "eject", "skip", "close", "cross", "cancel", "select", "deselect", "pick", "choose", "grab", "hold", "print", "scan"] },
    { id: "nav", tokens: ["arrow", "arrows", "chevron", "caret", "angle", "up", "down", "left", "right", "top", "bottom", "menu", "hamburger", "home", "house", "sidebar", "panel", "layout", "grid", "list", "tree", "hierarchy", "breadcrumb", "back", "forward", "next", "prev", "previous", "expand", "collapse", "fullscreen", "minimize", "maximize", "external", "exit", "enter", "login", "logout", "sort", "order", "drag", "move", "swap", "transfer", "switch", "toggle", "tabs", "tab", "window", "compass", "map", "location", "route"] },
];

const RULE_INDEX = RULES.map((r) => ({ id: r.id, set: new Set(r.tokens) }));
const categoryCache = new Map<string, string>();

export function categoryOf(name: string): string {
    const hit = categoryCache.get(name);
    if (hit) return hit;
    const tokens = tokensOf(name);
    let best = "misc";
    let bestScore = 0;
    for (const rule of RULE_INDEX) {
        let score = 0;
        for (const t of tokens) if (rule.set.has(t)) score++;
        if (score > bestScore) { bestScore = score; best = rule.id; }
    }
    categoryCache.set(name, best);
    return best;
}

export const CATEGORY_COUNTS: Record<string, number> = (() => {
    const out: Record<string, number> = {};
    for (const c of ICON_CATEGORIES) out[c.id] = 0;
    for (const n of RUI_ICON_NAMES) out[categoryOf(n)] = (out[categoryOf(n)] ?? 0) + 1;
    return out;
})();

export const categoryMeta = (id: string): IconCategory =>
    ICON_CATEGORIES.find((c) => c.id === id) ?? ICON_CATEGORIES[ICON_CATEGORIES.length - 1];

/* ═══════════ поиск ═══════════ */

const SEARCH_INDEX = new Map<string, string>(
    RUI_ICON_NAMES.map((n) => [n, `${n.toLowerCase()} ${tokensOf(n).join(" ")}`]),
);

/** Подпоследовательность — «usrprt» находит UserPortrait. */
function subsequence(needle: string, haystack: string): boolean {
    let i = 0;
    for (let j = 0; j < haystack.length && i < needle.length; j++) {
        if (haystack[j] === needle[i]) i++;
    }
    return i === needle.length;
}

export function matchScore(name: string, query: string): number {
    if (!query) return 1;
    const q = query.toLowerCase().replace(/\s+/g, "");
    const lower = name.toLowerCase();
    if (lower === q) return 1000;
    if (lower.startsWith(q)) return 800 - lower.length;
    const tokens = tokensOf(name);
    if (tokens.some((t) => t === q)) return 700 - lower.length;
    if (tokens.some((t) => t.startsWith(q))) return 600 - lower.length;
    if (lower.includes(q)) return 400 - lower.length;
    if (subsequence(q, lower)) return 200 - lower.length;
    return 0;
}

export interface FilterOptions {
    query: string;
    category: string;
    onlyFavorites: boolean;
    onlyRecent: boolean;
    favorites: string[];
    recents: string[];
    sort: "relevance" | "alpha" | "category";
}

export function filterIcons(opts: FilterOptions): string[] {
    const { query, category, onlyFavorites, onlyRecent, favorites, recents, sort } = opts;
    const favSet = new Set(favorites);
    const recentSet = new Set(recents);
    let pool = RUI_ICON_NAMES;

    if (onlyRecent) pool = recents.filter((n) => RUI_ICONS[n]);
    else if (onlyFavorites) pool = favorites.filter((n) => RUI_ICONS[n]);
    else if (category !== "all") pool = pool.filter((n) => categoryOf(n) === category);

    const q = query.trim();
    if (q) {
        const scored = pool
            .map((n) => ({ n, s: matchScore(n, q) }))
            .filter((x) => x.s > 0);
        if (sort === "relevance") {
            scored.sort((a, b) => b.s - a.s || a.n.localeCompare(b.n, "en"));
            return scored.map((x) => x.n);
        }
        pool = scored.map((x) => x.n);
    }

    const list = [...pool];
    if (sort === "alpha") list.sort((a, b) => a.localeCompare(b, "en"));
    else if (sort === "category") {
        const order = new Map(ICON_CATEGORIES.map((c, i) => [c.id, i]));
        list.sort((a, b) =>
            (order.get(categoryOf(a)) ?? 99) - (order.get(categoryOf(b)) ?? 99)
            || a.localeCompare(b, "en"));
    }
    return list;
}

/* ═══════════ безопасный рендер ═══════════ */

class GlyphBoundary extends Component<{ children: ReactNode; name: string }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: Error) {
        // eslint-disable-next-line no-console
        console.warn(`[rui-icons] «${this.props.name}» не отрисовалась:`, error.message);
    }
    render() {
        if (this.state.failed) return <span className="rui-glyph rui-glyph--broken" aria-hidden="true">◇</span>;
        return this.props.children;
    }
}

export function renderGlyph(name: string, className?: string): ReactNode {
    const Cmp = RUI_ICONS[name];
    if (!Cmp) return <span className={`rui-glyph rui-glyph--missing ${className ?? ""}`} aria-hidden="true">◇</span>;
    return (
        <GlyphBoundary name={name}>
            <span className={`rui-glyph ${className ?? ""}`} aria-hidden="true">
                {createElement(Cmp)}
            </span>
        </GlyphBoundary>
    );
}

/* ═══════════ недавние и избранное ═══════════ */

const RECENT_KEY = "dc.rui.recent";
const FAVORITE_KEY = "dc.rui.favorites";
const RECENT_LIMIT = 32;

export function loadRecents(): string[] {
    try {
        const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
        return Array.isArray(raw) ? raw.filter((n) => typeof n === "string" && RUI_ICONS[n]).slice(0, RECENT_LIMIT) : [];
    } catch { return []; }
}

export function pushRecent(name: string): string[] {
    const next = [name, ...loadRecents().filter((n) => n !== name)].slice(0, RECENT_LIMIT);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* приватный режим */ }
    return next;
}

export function loadFavorites(): string[] {
    try {
        const raw = JSON.parse(localStorage.getItem(FAVORITE_KEY) || "[]");
        return Array.isArray(raw) ? raw.filter((n) => typeof n === "string" && RUI_ICONS[n]) : [];
    } catch { return []; }
}

export function saveFavorites(list: string[]): void {
    try { localStorage.setItem(FAVORITE_KEY, JSON.stringify(list)); } catch { /* приватный режим */ }
}
import { SNIPPETS, type SnippetDef } from "./snippets-defs";

/**
 * Пользовательские сниппеты поверх встроенных: создание, редактирование
 * (override встроенного), удаление (скрытие встроенного), восстановление.
 * Хранится в localStorage; подписка — для React-панели «Сниппеты».
 * Автокомплит и quick-insert тоже берут getEffectiveSnippets().
 */

const LS_KEY = "domna-user-snippets-v1";

export interface SnippetUserState {
  /** Созданные пользователем сниппеты. */
  custom: SnippetDef[];
  /** Правки встроенных: ключ — исходный префикс. */
  overrides: Record<string, SnippetDef>;
  /** Скрытые (удалённые) встроенные: исходные префиксы. */
  hidden: string[];
}

export interface EffectiveSnippet extends SnippetDef {
  source: "builtin" | "custom" | "modified";
  /** Исходный префикс встроенного сниппета (для edited/deleted). */
  originPrefix?: string;
}

function sanitize(raw: any): SnippetUserState {
  const def = (d: any): SnippetDef | null =>
    d && typeof d.prefix === "string" && typeof d.body === "string" && Array.isArray(d.contexts)
      ? {
          prefix: d.prefix,
          description: typeof d.description === "string" ? d.description : d.prefix,
          contexts: d.contexts.filter((c: any) => typeof c === "string"),
          body: d.body,
        }
      : null;
  const out: SnippetUserState = { custom: [], overrides: {}, hidden: [] };
  if (Array.isArray(raw?.custom)) {
    for (const d of raw.custom) {
      const s = def(d);
      if (s) out.custom.push(s);
    }
  }
  if (raw?.overrides && typeof raw.overrides === "object") {
    for (const [k, v] of Object.entries(raw.overrides)) {
      const s = def(v);
      if (s) out.overrides[k] = s;
    }
  }
  if (Array.isArray(raw?.hidden)) {
    out.hidden = raw.hidden.filter((h: any) => typeof h === "string");
  }
  return out;
}

function load(): SnippetUserState {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return sanitize(JSON.parse(raw));
    }
  } catch {
    /* повреждённые данные — начинаем с чистого листа */
  }
  return { custom: [], overrides: {}, hidden: [] };
}

let state: SnippetUserState = load();
let cached: EffectiveSnippet[] | null = null;
let cachedHidden: EffectiveSnippet[] | null = null;
const listeners = new Set<() => void>();

function persist() {
  cached = null;
  cachedHidden = null;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    }
  } catch {
    /* квота/приватный режим — живём в памяти */
  }
  listeners.forEach((l) => l());
}

export function subscribeSnippets(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getUserSnippetState(): SnippetUserState {
  return state;
}

export function hasUserSnippetChanges(): boolean {
  return (
    state.custom.length > 0 ||
    Object.keys(state.overrides).length > 0 ||
    state.hidden.length > 0
  );
}

/** Встроенные (с правками, без скрытых) + пользовательские. Кэш до изменения. */
export function getEffectiveSnippets(): EffectiveSnippet[] {
  if (cached) return cached;
  const hidden = new Set(state.hidden);
  const out: EffectiveSnippet[] = [];
  for (const s of SNIPPETS) {
    if (hidden.has(s.prefix)) continue;
    const ov = state.overrides[s.prefix];
    if (ov) out.push({ ...ov, source: "modified", originPrefix: s.prefix });
    else out.push({ ...s, source: "builtin", originPrefix: s.prefix });
  }
  for (const s of state.custom) out.push({ ...s, source: "custom" });
  cached = out;
  return out;
}

/** Скрытые встроенные — для режима «Скрытые» в панели. Кэш до изменения. */
export function getHiddenSnippets(): EffectiveSnippet[] {
  if (cachedHidden) return cachedHidden;
  const hidden = new Set(state.hidden);
  cachedHidden = SNIPPETS.filter((s) => hidden.has(s.prefix)).map((s) => ({
    ...s,
    source: "builtin" as const,
    originPrefix: s.prefix,
  }));
  return cachedHidden;
}

export interface SnippetEditTarget {
  source: "builtin" | "custom" | "modified";
  originPrefix: string;
}

const PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/** Валидация + проверка уникальности префикса среди effective. */
export function validateSnippet(
  def: SnippetDef,
  editing?: SnippetEditTarget,
): string | null {
  const prefix = def.prefix.trim();
  if (!prefix) return "Префикс не может быть пустым";
  if (!PREFIX_RE.test(prefix))
    return "Префикс: латиница, цифры, _ (начинается с буквы)";
  if (!def.body.trim()) return "Тело сниппета не может быть пустым";
  if (!def.contexts.length) return "Укажите хотя бы один контекст";
  const clash = getEffectiveSnippets().find(
    (s) =>
      s.prefix === prefix &&
      !(editing && s.originPrefix === editing.originPrefix && s.source !== "custom") &&
      !(editing && s.source === "custom" && s.prefix === editing.originPrefix),
  );
  if (clash) return `Префикс «${prefix}» уже занят`;
  return null;
}

/**
 * Создать/обновить сниппет. editing=null — новый пользовательский;
 * builtin/modified — override встроенного; custom — правка своего.
 */
export function saveSnippet(
  def: SnippetDef,
  editing?: SnippetEditTarget,
): string | null {
  const clean: SnippetDef = {
    prefix: def.prefix.trim(),
    description: def.description.trim() || def.prefix.trim(),
    contexts: [...new Set(def.contexts.map((c) => c.trim()).filter(Boolean))],
    body: def.body.replace(/\s+$/, ""),
  };
  const err = validateSnippet(clean, editing);
  if (err) return err;

  if (editing && editing.source !== "custom") {
    state.overrides[editing.originPrefix] = clean;
  } else if (editing) {
    const i = state.custom.findIndex((s) => s.prefix === editing.originPrefix);
    if (i >= 0) state.custom[i] = clean;
    else state.custom.push(clean);
  } else {
    state.custom.push(clean);
  }
  persist();
  return null;
}

/** Удалить: свой — навсегда, встроенный — скрыть (можно восстановить). */
export function deleteSnippet(target: SnippetEditTarget): void {
  if (target.source === "custom") {
    state.custom = state.custom.filter((s) => s.prefix !== target.originPrefix);
  } else {
    delete state.overrides[target.originPrefix];
    if (!state.hidden.includes(target.originPrefix)) {
      state.hidden.push(target.originPrefix);
    }
  }
  persist();
}

/** Восстановить встроенный: снять скрытие и правки. */
export function restoreSnippet(originPrefix: string): void {
  state.hidden = state.hidden.filter((h) => h !== originPrefix);
  delete state.overrides[originPrefix];
  persist();
}

/** Сбросить все пользовательские изменения (свои, правки, скрытия). */
export function resetAllSnippets(): void {
  state = { custom: [], overrides: {}, hidden: [] };
  persist();
}

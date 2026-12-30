/**
 * Персист состояния аналитических модалок (M2): фильтры/сортировка/табы
 * переживают закрытие. Значения — простой JSON; Set храните массивом.
 */
export function loadModalPrefs<T extends object>(key: string, defaults: T): T {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return defaults;
        return { ...defaults, ...parsed };
    } catch {
        return defaults;
    }
}

export function saveModalPrefs(key: string, value: object): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* ignore */
    }
}

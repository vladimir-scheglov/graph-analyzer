import React, { useCallback, useEffect, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { MIcon } from "../common/MIcon";
import { Popover } from "../common/Popover";
import { openFileInEditor, captureModalReturn } from "../../lib/open-file";
import type { ModelIndex } from "../../../shared/model-types";

// ============ Навигация ============

/** Открыть YAML-файл домена с переходом к элементу (fqid = domain/id). */
export function useOpenYaml(close: () => void) {
    return useCallback(
        (fqid: string, domainId?: string) => {
            const st = useGraphStore.getState();
            const dom = (domainId || fqid.split("/")[0] || "").toLowerCase();
            const node = st.nodes.find(
                (n) => (n.data.domainId || "").toLowerCase() === dom,
            );
            if (!node?.data.filePath) {
                st.showSnackbar("Файл схемы не найден");
                return;
            }
            captureModalReturn();
            close();
            openFileInEditor(node.data.filePath, fqid, dom);
        },
        [close],
    );
}

export async function copyToClipboard(text: string, label?: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(text);
        useGraphStore.getState().showSnackbar(label || `Скопировано: ${text}`);
    } catch { /* ignore */ }
}

// ============ Каркас модалки ============

export interface AnalysisTab {
    id: string;
    label: string;
    icon?: string;
}

export function AnalysisShell({
    open,
    onClose,
    icon,
    title,
    badge,
    tabs,
    activeTab,
    onTab,
    children,
}: {
    open: boolean;
    onClose: () => void;
    icon: string;
    title: string;
    badge?: React.ReactNode;
    tabs?: AnalysisTab[];
    activeTab?: string;
    onTab?: (id: string) => void;
    children: React.ReactNode;
}) {
    // Единый Esc (M1): сначала очищаем активное поле ввода, затем закрываем.
    // Вложенные оверлеи (confirm-диалог, модалки конструктора) закрывают себя сами.
    useEffect(() => {
        if (!open) return;
        const h = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            if (document.querySelector(".dialog-overlay, .ent-modal-backdrop")) return;
            const t = e.target as HTMLElement | null;
            if (
                t &&
                (t.tagName === "INPUT" || t.tagName === "TEXTAREA") &&
                (t as HTMLInputElement).value
            ) {
                const proto =
                    t.tagName === "INPUT"
                        ? window.HTMLInputElement.prototype
                        : window.HTMLTextAreaElement.prototype;
                const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
                setter?.call(t, "");
                t.dispatchEvent(new Event("input", { bubbles: true }));
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            onClose();
        };
        window.addEventListener("keydown", h);
        return () => window.removeEventListener("keydown", h);
    }, [open, onClose]);

    if (!open) return null;
    return (
        <div className="help-overlay help-overlay--fullscreen help-overlay--above-yaml" onMouseDown={onClose}>
            <div
                className="help-modal entity-hierarchy-modal attribute-finder-modal analysis-modal"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="help-modal__header">
                    <div className="help-modal__title">
                        <MIcon name={icon} size="sm" />
                        <span className="icon-label">{title}</span>
                        {badge != null && <span className="help-modal__badge">{badge}</span>}
                    </div>
                    {tabs && tabs.length > 1 && (
                        <div className="lf-tabs">
                            {tabs.map((t) => (
                                <button
                                    key={t.id}
                                    className={"lf-tab" + (activeTab === t.id ? " active" : "")}
                                    onClick={() => onTab?.(t.id)}
                                >
                                    {t.icon && <MIcon name={t.icon} size="sm" />} {t.label}
                                </button>
                            ))}
                        </div>
                    )}
                    <button className="help-modal__close" onClick={onClose}>✕</button>
                </div>
                {children}
            </div>
        </div>
    );
}

// ============ Фильтры ============

export function FilterGroup({
    id, icon, title, activeCount, collapsed, onToggle, children,
}: {
    id: string;
    icon: string;
    title: string;
    activeCount?: number;
    collapsed: boolean;
    onToggle: (id: string) => void;
    children: React.ReactNode;
}) {
    return (
        <div className="entity-catalog-group entity-catalog-group--collapsible">
            <button
                type="button"
                className="entity-catalog-group__header"
                onClick={() => onToggle(id)}
                aria-expanded={!collapsed}
            >
                <span className="material-symbols-outlined mi-sm entity-catalog-group__chevron">chevron_right</span>
                <span className="material-symbols-outlined mi-sm">{icon}</span>
                <span className="entity-catalog-group__title-text">{title}</span>
                {!!activeCount && <span className="entity-catalog-group__active-badge">{activeCount}</span>}
            </button>
            {!collapsed && <div className="entity-catalog-group__body">{children}</div>}
        </div>
    );
}

export function useCollapsedGroups() {
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const toggle = useCallback((id: string) => {
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);
    return { collapsed, toggle };
}

export function Chips({
    items, onToggle, scrollable = true, emptyText = "Нет совпадений",
}: {
    items: Array<{ value: string; count: number; active: boolean }>;
    onToggle: (value: string) => void;
    scrollable?: boolean;
    emptyText?: string;
}) {
    if (!items.length) return <div className="attribute-finder-empty-facet">{emptyText}</div>;
    return (
        <div className={"entity-catalog-chips" + (scrollable ? " entity-catalog-chips--scrollable" : "")}>
            {items.map((it) => (
                <button
                    key={it.value}
                    type="button"
                    className={"entity-catalog-chip" + (it.active ? " active" : "")}
                    onClick={() => onToggle(it.value)}
                >
                    <span className="entity-catalog-chip__label">{it.value}</span>
                    <span className="entity-catalog-chip__count">{it.count}</span>
                </button>
            ))}
        </div>
    );
}

export function Flag({
    checked, onChange, label, count,
}: {
    checked: boolean;
    onChange: () => void;
    label: string;
    count?: number;
}) {
    return (
        <label className="attribute-finder-toggle lf-flag">
            <input type="checkbox" checked={checked} onChange={onChange} />
            <span>{label}</span>
            {count !== undefined && <span className="attribute-finder-flag-count">{count}</span>}
        </label>
    );
}

export function SearchInput({
    value, onChange, placeholder, inputRef, onKeyDown,
}: {
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    inputRef?: React.Ref<HTMLInputElement>;
    onKeyDown?: (e: React.KeyboardEvent) => void;
}) {
    return (
        <div className="entity-search-input-wrap">
            <span className="entity-search-icon">🔍</span>
            <input
                ref={inputRef}
                className="entity-search-input"
                type="text"
                placeholder={placeholder}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={onKeyDown}
                autoFocus
            />
            {value && (
                <button className="entity-search-clear" onClick={() => onChange("")} title="Очистить">✕</button>
            )}
        </div>
    );
}

export function DomainInput({
    value, onChange,
}: {
    value: string;
    onChange: (v: string) => void;
}) {
    return (
        <div className="entity-search-input-wrap attribute-finder-ns-input">
            <input
                className="entity-search-input"
                type="text"
                placeholder="часть ID домена…"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
            {value && (
                <button className="entity-search-clear" onClick={() => onChange("")} title="Очистить">✕</button>
            )}
        </div>
    );
}

export function EmptyState({ text }: { text: string }) {
    return <div className="attribute-finder-empty">{text}</div>;
}

/** Ссылка на атрибут-потребитель: читабельное имя сущности (оригинальный регистр), без обрезания. */
export function AttrUsageRef({
    attrKey, index, onOpen,
}: {
    attrKey: string;
    index: ModelIndex;
    onOpen: (fqid: string, domainId?: string) => void;
}) {
    const hash = attrKey.indexOf("#");
    const entFqid = hash >= 0 ? attrKey.slice(0, hash) : attrKey;
    const attrId = hash >= 0 ? attrKey.slice(hash + 1) : "";
    const ent = index.entitiesByFqid?.[entFqid.toLowerCase()];
    const domain = entFqid.split("/")[0] || "";
    const label = ent ? `${ent.entityId}${attrId ? `.${attrId}` : ""}` : attrKey;
    return (
        <button
            className="analysis-usage-ref"
            title={`${attrKey} — открыть в YAML`}
            onClick={() => onOpen(entFqid, domain)}
        >
            <span className="analysis-usage-ref__name">{label}</span>
            <span className="analysis-usage-ref__domain">{domain}</span>
        </button>
    );
}

export function MoreButton({
    shown, total, onMore,
}: {
    shown: number;
    total: number;
    onMore: () => void;
}) {
    if (shown >= total) return null;
    return (
        <div className="attribute-finder-more">
            Показано {shown} из {total}.{" "}
            <button className="btn btn--small" onClick={onMore}>Показать ещё</button>
        </div>
    );
}

// ============ Единый экспорт (M3) ============

export interface ExportColumn {
    key: string;
    label: string;
}

function exportCell(v: any): string {
    if (v == null) return "";
    if (Array.isArray(v)) return v.join("; ");
    return String(v);
}

/** M5: общие CSV/скачивание — переиспользовать вместо локальных копий. */
export function escapeCsv(s: string): string {
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadText(content: string, mime: string, filename: string): void {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}

/**
 * Единое меню экспорта: CSV / JSON / MD-файл / MD в буфер.
 * Экспортирует ВСЕ переданные строки (не видимый limit списка).
 */
export function ExportMenu({
    rows, columns, filename, title, align = "right",
}: {
    rows: Array<Record<string, any>>;
    columns: ExportColumn[];
    filename: string;
    title: string;
    align?: "left" | "right";
}) {
    const stamp = new Date().toISOString().slice(0, 10);

    const buildCsv = () =>
        columns.map((c) => escapeCsv(c.label)).join(",") +
        "\n" +
        rows
            .map((r) => columns.map((c) => escapeCsv(exportCell(r[c.key]))).join(","))
            .join("\n");

    const buildMd = () => {
        const lines = [`# ${title}`, "", `Всего записей: ${rows.length}`, ""];
        lines.push("| " + columns.map((c) => c.label).join(" | ") + " |");
        lines.push("|" + columns.map(() => "---").join("|") + "|");
        for (const r of rows) {
            lines.push(
                "| " +
                columns
                    .map((c) => exportCell(r[c.key]).replace(/\|/g, "\\|").replace(/\n/g, " "))
                    .join(" | ") +
                " |",
            );
        }
        return lines.join("\n");
    };

    const item = (icon: string, label: string, fn: () => void, close: () => void) => (
        <button
            className="menu__item"
            onClick={() => {
                fn();
                close();
            }}
        >
            <span className="menu__icon"><MIcon name={icon} size="sm" /></span>
            <span className="menu__text">{label}</span>
        </button>
    );

    return (
        <Popover
            width={230}
            align={align}
            trigger={(open) => (
                <button
                    className={"btn btn--small" + (open ? " btn--active" : "")}
                    title={`Экспорт (${rows.length} записей)`}
                    disabled={rows.length === 0}
                >
                    <MIcon name="download" size="sm" /> Экспорт
                </button>
            )}
        >
            {(close) => (
                <div className="menu" style={{ padding: 6 }}>
                    <div className="menu__label">{rows.length} записей</div>
                    {item("table_view", "Скачать CSV", () => {
                        downloadText(buildCsv(), "text/csv", `${filename}-${stamp}.csv`);
                        useGraphStore.getState().showSnackbar("CSV скачан");
                    }, close)}
                    {item("data_object", "Скачать JSON", () => {
                        downloadText(JSON.stringify(rows, null, 2), "application/json", `${filename}-${stamp}.json`);
                        useGraphStore.getState().showSnackbar("JSON скачан");
                    }, close)}
                    {item("description", "Скачать Markdown", () => {
                        downloadText(buildMd(), "text/markdown", `${filename}-${stamp}.md`);
                        useGraphStore.getState().showSnackbar("Markdown скачан");
                    }, close)}
                    {item("content_copy", "Markdown в буфер", () => {
                        void copyToClipboard(buildMd(), "Markdown скопирован");
                    }, close)}
                </div>
            )}
        </Popover>
    );
}
import React, { useCallback, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { MIcon } from "../common/MIcon";
import { openFileInEditor } from "../../lib/open-file";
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
    items, onToggle,
}: {
    items: Array<{ value: string; count: number; active: boolean }>;
    onToggle: (value: string) => void;
}) {
    if (!items.length) return <div className="attribute-finder-empty-facet">Нет совпадений</div>;
    return (
        <div className="entity-catalog-chips entity-catalog-chips--scrollable">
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
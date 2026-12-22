// src/web/components/modals/GeneratedPreviewModal.tsx
// Предпросмотр результата генерации тем же предпросмотром, что и в конструкторе
// (FormPreview/ListPreview/TreePreview/…), на временной схеме из выбранных блоков.
import React, { useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { buildGeneratedPreviewDoc } from "../../lib/model/generated-preview-doc";
import { FormPreview } from "../domain-constructor/sections/views/structure/FormPreview";
import { ListPreview } from "../domain-constructor/sections/views/ListPreview";
import { TreePreview } from "../domain-constructor/sections/views/TreePreview";
import { TabsListPreview } from "../domain-constructor/sections/views/TabsListPreview";
import { DashboardPreview } from "../domain-constructor/sections/views/DashboardPreview";

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

const VIEW_ICON: Record<string, string> = {
    entity: "view_quilt", list: "table_rows", tree: "account_tree",
    tabs_list: "tab", dashboard: "dashboard", dashboard_tree: "dashboard",
};

/** Реконструкция сырой схемы домена из снапшота модели (для резолва ссылок). */
function rawFromIndex(index: any, domainId: string): any {
    const sec = index?.schemasByDomain?.[domainId]?.sections ?? {};
    const items = (k: string) => arr(sec?.[k]?.items);
    return {
        id: domainId, type: "domain",
        entities: items("entities"), linkages: items("linkages"),
        views: items("views"), actions: items("actions"),
        trees: items("trees"), menus: items("menus"),
        dataRules: items("dataRules"), dataTypes: items("dataTypes"),
        transitiveLinkages: items("transitiveLinkages"), medias: items("medias"),
        sequences: items("sequences"),
    };
}

export function GeneratedPreviewModal() {
    const open = useGraphStore((s) => s.generatedPreviewOpen);
    const setOpen = useGraphStore((s) => s.setGeneratedPreviewOpen);
    const data = useGraphStore((s) => s.generatedPreviewData);
    const { index } = useModelIndex();
    const [activeId, setActiveId] = useState<string | null>(null);

    const built = useMemo(() => {
        if (!data) return null;
        return buildGeneratedPreviewDoc(data.blocks, rawFromIndex(index, data.domainId ?? ""), data.domainId ?? "");
    }, [data, index]);

    const views = useMemo(() => {
        const all = arr(built?.schema?.views);
        const gen = new Set((built?.viewIds ?? []).map((id) => id.toLowerCase()));
        return all.filter((v) => gen.has(str(v.id).toLowerCase()));
    }, [built]);
    const active = views.find((v) => str(v.id) === activeId) ?? views[0] ?? null;

    if (!open || !data) return null;

    const renderView = (v: any) => {
        const t = str(v.type);
        const common = { viewId: str(v.id), raw: v, modelIndex: index, schemaOverride: built?.schema };
        if (t === "list") return <ListPreview {...common} />;
        if (t === "tree") return <TreePreview {...common} />;
        if (t === "tabs_list") return <TabsListPreview {...common} />;
        if (t === "dashboard" || t === "dashboard_tree") return <DashboardPreview {...common} />;
        return <FormPreview viewId={str(v.id)} docOverride={built?.doc} schemaOverride={built?.schema} modelIndex={index} />;
    };

    return (
        <div className="help-overlay help-overlay--fullscreen" style={{ zIndex: 500 }} onMouseDown={() => setOpen(false)}>
            <div className="help-modal generated-preview-modal" onMouseDown={(e) => e.stopPropagation()}>
                <div className="help-modal__header">
                    <div className="help-modal__title">
                        <MIcon name="visibility" size="sm" />
                        <span className="icon-label">Предпросмотр генерации</span>
                        {data.entityId && <span className="help-modal__badge">{data.entityId}</span>}
                        <span className="help-modal__badge">{views.length} представлений</span>
                    </div>
                    <button className="help-modal__close" onClick={() => setOpen(false)}>✕</button>
                </div>

                {!built ? (
                    <div className="generated-preview-empty">Не удалось собрать предпросмотр из выбранных блоков.</div>
                ) : (
                    <div className="generated-preview-body">
                        <div className="generated-preview-sidebar">
                            <div className="generated-preview-sidebar__title">Представления ({views.length})</div>
                            {views.length === 0 && <div className="generated-preview-sidebar__empty">В выбранных блоках нет представлений</div>}
                            {views.map((v) => (
                                <button
                                    key={str(v.id)}
                                    className={"generated-preview-nav" + (active && str(v.id) === str(active.id) ? " active" : "")}
                                    onClick={() => setActiveId(str(v.id))}
                                    title={str(v.label) || str(v.id)}
                                >
                                    <MIcon name={VIEW_ICON[str(v.type)] || "view_quilt"} size="sm" />
                                    <span className="generated-preview-nav__id">{str(v.label) || str(v.id)}</span>
                                    <span className="generated-preview-nav__type">{str(v.type)}</span>
                                </button>
                            ))}
                        </div>
                        <div className="generated-preview-canvas ent" style={{ padding: 16, overflow: "auto" }}>
                            {active ? renderView(active) : <div className="generated-preview-empty">Выберите представление</div>}
                        </div>
                    </div>
                )}

                <div className="generated-preview-footer">
                    <span className="generated-preview-footer__hint">
                        <MIcon name="info" size="sm" />
                        Предпросмотр как в конструкторе · демо-данные. Результат ещё не записан в схему.
                    </span>
                    <button className="btn" onClick={() => setOpen(false)}>Закрыть</button>
                </div>
            </div>
        </div>
    );
}
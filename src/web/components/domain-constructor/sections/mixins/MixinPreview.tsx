import { useEffect, useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { useGraphStore } from "../../../../state/useGraphStore";
import { cx, EmptyState } from "../entities/ui";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { FormPreview } from "../views/structure/FormPreview";
import { ListPreview } from "../views/ListPreview";
import { buildMixinPreview, type MixinPreviewPart } from "./mixin-preview-model";
import { mixinTargetEntity } from "./mixin-model";
import type { DomainSchema, MixinSchema } from "../../types";

const PART_LABEL: Record<MixinPreviewPart["kind"], string> = {
    tab: "Вкладка", menu: "Меню", actionPanel: "Панель действий",
    component: "Компонент", form: "Форма", block: "Блок", list: "Список",
};
const low = (v: unknown) => String(v ?? "").trim().toLowerCase();

interface Props { mixin: MixinSchema; modelIndex?: any; embedded?: boolean }

/**
 * Предпросмотр встраивания примеси: целевая форма сущности с добавленными
 * примесью элементами, выделенными рамкой и бейджем «примесь». Если целевая
 * сущность в другом домене — загружается схема того домена.
 */
export const MixinPreview: FC<Props> = ({ mixin, modelIndex, embedded }) => {
    const doc = useEditorStore((s) => s.doc);
    const schema = useEditorStore((s) => s.schema);
    const [showMixin, setShowMixin] = useState(true);

    const currentDomain = low(schema?.metadata?.id);
    const targetEntity = mixinTargetEntity(mixin);
    const targetDomain = targetEntity.includes("/") ? low(targetEntity.split("/")[0]) : currentDomain;
    const isCross = !!targetDomain && targetDomain !== currentDomain;

    const [cross, setCross] = useState<{ doc: YamlDocument; schema: DomainSchema } | null>(null);
    const [crossErr, setCrossErr] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isCross) { setCross(null); setCrossErr(null); return; }
        const nodes = useGraphStore.getState().nodes as any[];
        const node = nodes.find((n) => low(n?.data?.domainId ?? n?.id) === targetDomain);
        const filePath = node?.data?.filePath;
        if (!filePath) {
            setCrossErr(`Не найден файл домена «${targetDomain}» — откройте его в редакторе или обновите кэш.`);
            setCross(null);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setCrossErr(null);
        fetch(`/file?path=${encodeURIComponent(filePath)}`)
            .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
            .then((text) => {
                if (cancelled) return;
                const d = new YamlDocument(text);
                const s = parseDomainSchema(d).schema;
                setCross({ doc: d, schema: s });
            })
            .catch((e) => { if (!cancelled) setCrossErr(`Не удалось загрузить схему домена «${targetDomain}»: ${e?.message ?? e}`); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [isCross, targetDomain]);

    const preview = useMemo(() => {
        if (!doc || !schema) return null;
        if (isCross) {
            if (!cross) return null;
            return buildMixinPreview(cross.doc, cross.schema, mixin, schema);
        }
        return buildMixinPreview(doc, schema, mixin);
    }, [doc, schema, mixin, isCross, cross]);

    if (!doc || !schema) return <EmptyState icon="⧉" title="Предпросмотр недоступен" hint="Нет документа." />;
    if (isCross && loading) return <EmptyState icon="⧉" title="Загрузка схемы домена…" hint={`Целевая сущность в домене «${targetDomain}».`} />;
    if (isCross && crossErr) return <EmptyState icon="⧉" title="Кросс-доменная примесь" hint={crossErr} />;
    if (!preview) return <EmptyState icon="⧉" title="Предпросмотр недоступен" hint="Нет документа." />;
    if (!preview.ok) {
        return <EmptyState icon="⧉" title="Встраивание не настроено" hint={preview.error ?? "Укажите цель и добавления примеси."} />;
    }

    const ids = showMixin ? preview.mixinIds : new Set<string>();
    const grouped = preview.parts.reduce<Record<string, MixinPreviewPart[]>>((acc, p) => {
        (acc[p.kind] ??= []).push(p);
        return acc;
    }, {});
    const listRaw = preview.listId && preview.doc
        ? (Array.isArray(preview.doc.get(["views"])) ? (preview.doc.get(["views"]) as any[]) : []).find((v) => v?.id === preview.listId)
        : null;

    return (
        <div className="mx-preview">
            <div className="mx-preview__bar">
                <button className={cx("fp-toggle", showMixin && "on")} onClick={() => setShowMixin((v) => !v)}>
                    Подсветка примеси
                </button>
                <span className="ent-hint">
                    Добавлено примесью: {preview.parts.length}
                    {isCross && <> · цель в домене <code>{targetDomain}</code></>}
                </span>
            </div>
            <div className="mx-preview__stage">
                {listRaw && preview.schema ? (
                    <ListPreview
                        viewId={preview.listId!}
                        raw={listRaw}
                        modelIndex={modelIndex}
                        schemaOverride={preview.schema}
                        mixinIds={ids}
                    />
                ) : preview.viewId && preview.doc && preview.schema ? (
                    <FormPreview
                        viewId={preview.viewId}
                        modelIndex={modelIndex}
                        embedded={embedded}
                        docOverride={preview.doc}
                        schemaOverride={preview.schema}
                        mixinIds={ids}
                    />
                ) : (
                    <EmptyState icon="☰" title="Нет предпросмотра" hint="Укажите цель примеси (to) и встраиваемые элементы." />
                )}
            </div>
            <div className="mx-preview__legend">
                <div className="ent-label">Состав примеси</div>
                {Object.entries(grouped).map(([kind, parts]) => (
                    <div key={kind} className="mx-preview__legendrow">
                        <span className="ent-pill">{PART_LABEL[kind as MixinPreviewPart["kind"]]}</span>
                        <span className="mx-preview__refs">{parts.map((p) => p.ref).join(", ")}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

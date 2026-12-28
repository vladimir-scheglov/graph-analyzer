import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import type { DomainSchema, MixinSchema, MixinViewSchema } from "../../types";
import { entityViewOf, mixinTargetEntity, mixinSourceEntity } from "./mixin-model";

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
const low = (v: unknown): string => str(v).trim().toLowerCase();
const localId = (ref: string): string => (ref.includes("/") ? ref.split("/").slice(1).join("/") : ref);

export interface MixinPreviewPart {
    kind: "tab" | "menu" | "actionPanel" | "component" | "form" | "block" | "list";
    ref: string;
    mixinViewId: string;
    label?: string;
}

export interface MixinPreviewResult {
    ok: boolean;
    error?: string;
    doc?: YamlDocument;
    schema?: DomainSchema;
    /** Форма сущности-цели для FormPreview. */
    viewId?: string;
    /** Целевой список для ListPreview (если примесь встраивает список). */
    listId?: string;
    mixinIds: Set<string>;
    parts: MixinPreviewPart[];
}

const EMPTY: MixinPreviewResult = { ok: false, mixinIds: new Set(), parts: [] };

/** Индекс представления в doc.views по id. */
function viewIndex(doc: YamlDocument, id: string): number {
    return arr(doc.get(["views"])).findIndex((v: any) => low(v?.id) === low(id));
}
/** Индекс внутренней карточки в views[vi].views по id. */
function cardIndex(doc: YamlDocument, vi: number, id: string): number {
    return arr(doc.get(["views", vi, "views"])).findIndex((c: any) => low(c?.id) === low(id));
}
/** Индекс группы в views[vi].groups по id. */
function groupIndex(doc: YamlDocument, vi: number, id: string): number {
    return arr(doc.get(["views", vi, "groups"])).findIndex((g: any) => low(g?.id) === low(id));
}

/**
 * Строит предпросмотр встраивания миксина: клонирует документ, применяет
 * change.add представлений миксина к целевой форме сущности и собирает id
 * добавленных элементов для подсветки. Ничего не пишет в исходный документ.
 */
export function buildMixinPreview(
    sourceDoc: YamlDocument,
    schema: DomainSchema,
    mixin: MixinSchema,
    sourceSchema?: DomainSchema,
): MixinPreviewResult {
    const targetEntity = mixinTargetEntity(mixin);
    if (!targetEntity) return { ...EMPTY, error: "Не указана целевая сущность примеси (entity)." };
    const targetView = entityViewOf(schema, targetEntity);
    const views = arr(mixin.views) as MixinViewSchema[];
    const hasNonList = views.some((v) => v.type !== "list");
    if (!targetView && hasNonList) return { ...EMPTY, error: `У сущности «${localId(targetEntity)}» нет формы (entity view) — встраивать некуда.` };

    let doc: YamlDocument;
    try {
        doc = new YamlDocument(sourceDoc.toString());
    } catch {
        return { ...EMPTY, error: "Не удалось разобрать текущий документ для предпросмотра." };
    }
    const vi = targetView ? viewIndex(doc, targetView.id) : -1;
    if (targetView && vi < 0) return { ...EMPTY, error: "Форма сущности не найдена в документе." };
    const srcSchema = sourceSchema ?? schema;
    let resultListId: string | undefined;

    const mixinIds = new Set<string>();
    const parts: MixinPreviewPart[] = [];
    const mark = (kind: MixinPreviewPart["kind"], ref: string, mvId: string, label?: string) => {
        if (!ref) return;
        mixinIds.add(low(localId(ref)));
        parts.push({ kind, ref: localId(ref), mixinViewId: mvId, label });
    };

    for (const mv of views) {
        const add: any = (mv as any).change?.add ?? {};
        const to: any = (mv as any).to ?? {};
        const mvId = str(mv.id);

        // Вложенные группы add.tabs / add.menu / add.actionPanel → в карточку.
        const applyNested = (cardIdx: number, group: "tabs" | "menu" | "actionPanel") => {
            const nested = add[group];
            const items = arr(nested?.[group]);
            if (cardIdx < 0 || !items.length) return;
            const key = group === "tabs" ? "tab" : group === "menu" ? "action" : "widget";
            const base = ["views", vi, "views", cardIdx, group];
            const existing = arr(doc.get(base));
            const posType = str(nested?.position?.type);
            const prepared = items.map((it: any) => ({ [key]: str(it?.[key]) }));
            const merged = posType === "top" ? [...prepared, ...existing] : [...existing, ...prepared];
            doc.set(base, merged);
            for (const it of items) mark(group === "tabs" ? "tab" : group === "menu" ? "menu" : "actionPanel", str(it?.[key]), mvId);
        };

        if (mv.type === "panel" || mv.type === "page") {
            const cardId = str(to.panel ?? to.page);
            const ci = cardId ? cardIndex(doc, vi, cardId) : -1;
            applyNested(ci, "tabs");
            applyNested(ci, "menu");
            applyNested(ci, "actionPanel");
            if (mv.type === "page" && add.block) {
                if (ci >= 0) doc.set(["views", vi, "views", ci, "block"], str(add.block));
                mark("block", str(add.block), mvId);
            }
        } else if (mv.type === "tab" || mv.type === "form") {
            // Компоненты {widget}/{block} → в группу (tab/form).
            const gid = str(to.tab ?? to.form);
            const gi = gid ? groupIndex(doc, vi, gid) : -1;
            const comps = arr(add.components);
            if (gi >= 0 && comps.length) {
                const base = ["views", vi, "groups", gi, "components"];
                const existing = arr(doc.get(base));
                doc.set(base, [...existing, ...comps]);
                for (const c of comps) mark("component", str(c?.widget ?? c?.block), mvId);
            }
            if (mv.type === "form" && add.form) {
                const cardId = str(to.modal ?? to.form);
                const ci = cardId ? cardIndex(doc, vi, cardId) : -1;
                if (ci >= 0) doc.set(["views", vi, "views", ci, "form"], str(add.form));
                mark("form", str(add.form), mvId);
            }
        } else if (mv.type === "list") {
            // List-миксин подмешивает исходный список (add.list) в целевой
            // (to.list): добавляем его колонки и панель действий в целевой.
            const targetListId = str(to.list);
            const sourceListId = str(add.list);
            if (!targetListId) continue;
            resultListId = targetListId;
            parts.push({ kind: "list", ref: localId(targetListId), mixinViewId: mvId });
            const tli = viewIndex(doc, targetListId);
            const sourceList = sourceListId
                ? srcSchema.views.find((v) => v.type === "list" && low(v.id) === low(localId(sourceListId)))
                : undefined;
            if (tli < 0 || !sourceList) continue;
            // Колонки источника, отсутствующие в цели.
            const srcCols = arr((sourceList as any).table?.columns);
            const tgtCols = arr(doc.get(["views", tli, "table", "columns"]));
            const haveCol = new Set(tgtCols.map((c: any) => low(c?.id)));
            const addCols = srcCols.filter((c: any) => c?.id && !haveCol.has(low(c.id)));
            if (addCols.length) {
                doc.set(["views", tli, "table", "columns"], [...tgtCols, ...addCols]);
                for (const c of addCols) mark("component", str(c.id), mvId, str(c.attribute));
            }
            // Панель действий источника.
            const srcAp = arr((sourceList as any).actionPanel);
            const tgtAp = arr(doc.get(["views", tli, "actionPanel"]));
            const haveAp = new Set(tgtAp.map((p: any) => low(str(p?.widget ?? p))));
            const addAp = srcAp.filter((p: any) => { const w = str(p?.widget ?? p); return w && !haveAp.has(low(w)); });
            if (addAp.length) {
                doc.set(["views", tli, "actionPanel"], [...tgtAp, ...addAp]);
                for (const p of addAp) mark("actionPanel", str(p?.widget ?? p), mvId);
            }
        }
    }

    // Копируем недостающую структуру (группы/виджеты) из исходных представлений
    // в целевую форму, чтобы предпросмотр реально отрендерил добавленные элементы.
    // Только для form-примесей (vi >= 0); списочные колонки этого не требуют.
    if (vi >= 0) {
        const sourceViews: any[] = [];
        for (const mv of views) {
            const fv = str((mv as any).fromView);
            const sv = fv
                ? srcSchema.views.find((v) => low(v.id) === low(localId(fv)))
                : mixin.type === "linkage"
                    ? entityViewOf(srcSchema, mixinSourceEntity(mixin))
                    : undefined;
            if (sv) sourceViews.push(sv);
        }
        const hasGroup = (id: string) => arr(doc.get(["views", vi, "groups"])).some((g: any) => low(g?.id) === low(id));
        const hasWidget = (id: string) => arr(doc.get(["views", vi, "widgets"])).some((w: any) => low(w?.id) === low(id));
        const findSource = (kind: "groups" | "widgets", id: string) => {
            for (const sv of sourceViews) {
                const node = arr(sv[kind]).find((x: any) => low(x?.id) === low(id));
                if (node) return node;
            }
            return null;
        };
        const ensureWidget = (id: string) => {
            if (!id || hasWidget(id)) return;
            const w = findSource("widgets", id);
            if (w) doc.set(["views", vi, "widgets", arr(doc.get(["views", vi, "widgets"])).length], JSON.parse(JSON.stringify(w)));
        };
        const ensureGroup = (id: string, depth = 0) => {
            if (!id || depth > 8 || hasGroup(id)) return;
            const g = findSource("groups", id);
            if (!g) return;
            const copy = JSON.parse(JSON.stringify(g));
            doc.set(["views", vi, "groups", arr(doc.get(["views", vi, "groups"])).length], copy);
            for (const c of arr(copy.components)) {
                if (c?.widget) ensureWidget(str(c.widget));
                else if (c?.block) ensureGroup(str(c.block), depth + 1);
            }
        };
        for (const p of parts) {
            if (p.kind === "tab" || p.kind === "form" || p.kind === "block") ensureGroup(p.ref);
            else if (p.kind === "actionPanel") ensureWidget(p.ref);
        }
    }

    if (!parts.length) {
        return { ...EMPTY, error: "У примеси нет добавлений (change.add) — укажите цель (to) и встраиваемые элементы." };
    }

    let mergedSchema: DomainSchema;
    try {
        mergedSchema = parseDomainSchema(doc).schema;
    } catch {
        return { ...EMPTY, error: "Не удалось разобрать изменённую схему." };
    }
    return { ok: true, doc, schema: mergedSchema, viewId: targetView?.id, listId: resultListId, mixinIds, parts };
}

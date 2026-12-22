/**
 * Сборка временного YamlDocument + схемы из выбранных блоков генерации —
 * чтобы показать результат предпросмотром конструктора (FormPreview/ListPreview)
 * без записи в реальный файл.
 */
import yaml from "js-yaml";
import { YamlDocument } from "../../components/domain-constructor/yaml/document";
import { parseDomainSchema } from "../../components/domain-constructor/yaml/parser";
import { mergeViewTree } from "../../../core/analyzer/schema-generator/util-merge-views";
import type { GeneratedBlock } from "../../../core/analyzer/schema-generator/types";

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const low = (v: unknown): string => String(v ?? "").trim().toLowerCase();

function pushUnique(target: any[], item: any): void {
    if (!item || typeof item !== "object") return;
    if (!item.id) { target.push(item); return; }
    if (target.some((x) => low(x?.id) === low(item.id))) return;
    target.push(item);
}

function attachChild(view: any, block: GeneratedBlock): void {
    const kind = block.blockId.split(":")[0];
    const p = block.payload;
    if (kind === "widget") { view.widgets = arr(view.widgets); pushUnique(view.widgets, p); }
    else if (kind === "group") { view.groups = arr(view.groups); pushUnique(view.groups, p); }
    else if (kind === "view") { view.views = arr(view.views); pushUnique(view.views, p); }
}

export interface GeneratedPreviewDoc { doc: YamlDocument; schema: any; viewIds: string[] }

export function buildGeneratedPreviewDoc(
    blocks: GeneratedBlock[],
    currentRaw: any,
    domainId: string,
): GeneratedPreviewDoc | null {
    if (!blocks || blocks.length === 0) return null;
    const base: any = currentRaw && typeof currentRaw === "object"
        ? JSON.parse(JSON.stringify(currentRaw))
        : { id: domainId, type: "domain", version: "1.0.0" };
    for (const k of ["entities", "linkages", "views", "actions", "trees", "menus", "dataRules", "medias", "transitiveLinkages", "dataTypes", "sequences"]) {
        if (!Array.isArray(base[k])) base[k] = [];
    }
    const byId = (list: any[], id: unknown) => list.find((x) => low(x?.id) === low(id));

    const viewRoots = blocks.filter((b) => b.section === "views" && !b.parentViewId);
    const viewChildren = blocks.filter((b) => b.section === "views" && b.parentViewId);
    const childrenByParent = new Map<string, GeneratedBlock[]>();
    for (const c of viewChildren) {
        const pid = String(c.parentViewId);
        if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
        childrenByParent.get(pid)!.push(c);
    }
    const rootIds = new Set(viewRoots.map((r) => String(r.payload?.id)));
    const viewIds: string[] = [];

    // Новые root-view: собираем полное дерево и добавляем (или мержим в существующий).
    for (const root of viewRoots) {
        const children = childrenByParent.get(String(root.payload?.id)) ?? [];
        const merged = mergeViewTree(root, children).payload;
        if (!merged?.id) continue;
        viewIds.push(String(merged.id));
        const existing = byId(base.views, merged.id);
        if (existing) {
            for (const w of arr(merged.widgets)) { existing.widgets = arr(existing.widgets); pushUnique(existing.widgets, w); }
            for (const g of arr(merged.groups)) { existing.groups = arr(existing.groups); pushUnique(existing.groups, g); }
            for (const v of arr(merged.views)) { existing.views = arr(existing.views); pushUnique(existing.views, v); }
        } else {
            base.views.push(merged);
        }
    }
    // Дети существующих view (не новых root).
    for (const [pid, children] of childrenByParent) {
        if (rootIds.has(pid)) continue;
        const existing = byId(base.views, pid);
        if (!existing) continue;
        if (!viewIds.includes(pid)) viewIds.push(pid);
        for (const c of children) attachChild(existing, c);
    }

    // Прочие секции.
    for (const b of blocks) {
        const p = b.payload;
        if (!p) continue;
        switch (b.section) {
            case "views": break;
            case "actions": pushUnique(base.actions, p); break;
            case "trees": pushUnique(base.trees, p); break;
            case "dataRules": pushUnique(base.dataRules, p); break;
            case "medias": pushUnique(base.medias, p); break;
            case "transitiveLinkages": pushUnique(base.transitiveLinkages, p); break;
            case "dataTypes": pushUnique(base.dataTypes, p); break;
            case "sequences": pushUnique(base.sequences, p); break;
            case "linkages": pushUnique(base.linkages, p); break;
            case "menus": pushUnique(base.menus, p); break;
            case "columns": {
                const v = byId(base.views, b.parentViewId);
                if (v) { v.table = v.table ?? {}; v.table.columns = arr(v.table.columns); pushUnique(v.table.columns, p); }
                break;
            }
            case "entities": {
                const e = byId(base.entities, p.id);
                if (e) {
                    if (p.sorting && !e.sorting) e.sorting = p.sorting;
                    if (p.searching && !e.searching) e.searching = p.searching;
                } else {
                    base.entities.push(p);
                }
                break;
            }
            default: break;
        }
    }

    try {
        const text = yaml.dump(base, { indent: 2, lineWidth: 120, noRefs: true, sortKeys: false });
        const doc = new YamlDocument(text);
        const schema = parseDomainSchema(doc).schema;
        return { doc, schema, viewIds };
    } catch {
        return null;
    }
}
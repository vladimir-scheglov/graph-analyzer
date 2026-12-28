import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from "react";
import { cx } from "../entities/ui";
import { Icon } from "../../ui/icons";
import { toast } from "../../ui/toast";
import { copyText } from "../../ui/text-io";
import {
    ALIASES, FUNCTIONS, KEYWORDS, OPERATORS, SNIPPETS, CAST_TYPES, USER_FIELDS,
    DATE_UNITS, DATE_PARTS, RANGE_BOUNDS, FN_CATEGORY_LABEL, QUERY_SKELETONS,
    findFn, type FnCategory,
} from "./rql-knowledge";
import {
    analyze, caretContext, formatRql, minifyRql, explainRql, SHAPE_LABEL,
    type RqlContextInfo, type RqlAttrInfo,
} from "./rql-analyzer";
import { buildRqlScope, localPart, declaredAttrCount, type RqlBinding } from "./rql-scope";
import { useGraphStore } from "../../../../state/useGraphStore";

const LANG = "rqlStudio";
const CTX_BY_URI = new Map<string, RqlContextInfo>();
let registered = false;
const low = (v: string) => String(v ?? "").toLowerCase();

interface Range { start: number; end: number; }
interface StopGroup { order: number; ranges: Range[]; }
interface StopState { groups: StopGroup[]; active: number; }

function parseTemplate(body: string): { text: string; groups: StopGroup[] } {
    let text = ""; let last = 0;
    const byOrder = new Map<number, Range[]>();
    const re = /\$\{(\d+):([^}]*)\}|\$(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(body))) {
        text += body.slice(last, m.index);
        const order = Number(m[1] ?? m[3] ?? 0);
        const value = m[2] ?? "";
        const start = text.length;
        text += value;
        byOrder.set(order, [...(byOrder.get(order) ?? []), { start, end: text.length }]);
        last = re.lastIndex;
    }
    text += body.slice(last);
    const groups = [...byOrder.entries()].filter(([o]) => o > 0).sort((a, b) => a[0] - b[0])
        .map(([order, ranges]) => ({ order, ranges: ranges.sort((a, b) => a.start - b.start) }));
    return { text, groups };
}

const cloneGroups = (g: StopGroup[]) => g.map((x) => ({ ...x, ranges: x.ranges.map((r) => ({ ...r })) }));
function shiftFrom(groups: StopGroup[], from: number, delta: number, skip?: [number, number]): StopGroup[] {
    if (!delta) return groups;
    return groups.map((g, gi) => ({
        ...g,
        ranges: g.ranges.map((r, ri) => (skip && skip[0] === gi && skip[1] === ri) ? r
            : r.start >= from ? { start: r.start + delta, end: r.end + delta } : r),
    }));
}
function reconcile(state: StopState, offset: number, length: number, text: string) {
    const oldEnd = offset + length;
    for (let gi = 0; gi < state.groups.length; gi++) {
        for (let ri = 0; ri < state.groups[gi].ranges.length; ri++) {
            const r = state.groups[gi].ranges[ri];
            if (offset < r.start || oldEnd > r.end) continue;
            let groups = cloneGroups(state.groups);
            groups[gi].ranges[ri] = { start: r.start, end: r.start + text.length };
            groups = shiftFrom(groups, r.end, text.length - length, [gi, ri]);
            const mirrors = state.groups[gi].ranges.map((rr, i) => ({ rr, i })).filter((x) => x.i !== ri).sort((a, b) => b.rr.start - a.rr.start);
            const edits: Array<{ range: Range; text: string }> = [];
            for (const mir of mirrors) {
                const cur = groups[gi].ranges[mir.i];
                edits.push({ range: { ...cur }, text });
                const d = text.length - (cur.end - cur.start);
                groups[gi].ranges[mir.i] = { start: cur.start, end: cur.start + text.length };
                groups = shiftFrom(groups, cur.end, d, [gi, mir.i]);
            }
            return { state: { groups, active: gi }, edits };
        }
    }
    const delta = text.length - length;
    if (!delta) return { state, edits: [] as Array<{ range: Range; text: string }> };
    return { state: { ...state, groups: shiftFrom(state.groups, oldEnd, delta) }, edits: [] as Array<{ range: Range; text: string }> };
}
function functionStops(inserted: string, base: number): StopGroup[] {
    const m = inserted.match(/^([A-Za-z_]\w*)\(([\s\S]*)\)$/);
    if (!m) return [];
    const doc = findFn(m[1]);
    if (!doc) return [];
    const names = doc.args.map((a) => a.name);
    const parts = m[2].split(",").map((s) => s.trim());
    if (parts.length !== names.length || !parts.every((p, i) => p === names[i])) return [];
    const groups: StopGroup[] = [];
    let cursor = 0;
    parts.forEach((part, i) => {
        const at = m[2].indexOf(part, cursor);
        if (at < 0) return;
        const abs = base + m[1].length + 1 + at;
        groups.push({ order: i + 1, ranges: [{ start: abs, end: abs + part.length }] });
        cursor = at + part.length;
    });
    return groups;
}

interface Sug { label: string; insert: string; detail: string; group: string; kind: string; skeleton?: boolean; }
interface SugSet { items: Sug[]; from: number; note?: string; }

const SYS_ATTRS = [
    { id: "id", dataType: "Uuid" }, { id: "label", dataType: "String" },
    { id: "createdAt", dataType: "Timestamp" }, { id: "updatedAt", dataType: "Timestamp" },
    { id: "createdBy", dataType: "Reference" }, { id: "organizationId", dataType: "Uuid" },
];
const aliasInitials = (id: string) => {
    const parts = String(id).split(/[_\-.]+/).filter(Boolean);
    return parts.length > 1 ? parts.map((p) => p[0]).join("").toLowerCase() : id.slice(0, 3).toLowerCase();
};

export function completionAt(text: string, offset: number, ctx: RqlContextInfo): SugSet {
    const c = caretContext(text, offset);
    const scope = buildRqlScope(text, ctx);
    const q = low(c.prefix);
    const hit = (s: string) => !q || low(s).includes(q);
    const current = ctx.currentDomain ?? "";
    const items: Sug[] = [];
    const pushAttrs = (list: Array<{ id: string; dataType: string; name?: string }>, prefix: string, group: string) => {
        for (const a of list) if (hit(a.id)) items.push({ label: `${prefix}.${a.id}`, insert: `${prefix}.${a.id}`, detail: a.name && low(a.name) !== low(a.id) ? `${a.dataType} · ${a.name}` : a.dataType, group, kind: "attr" });
    };

    if (c.kind === "member") {
        const root = c.root ?? "";
        const at = Math.max(0, offset - (c.prefix.length + root.length + 2));
        const prefix = `@${root}`;
        const b = scope.bindings.get(low(root));
        if (b) {
            pushAttrs(b.attrs, prefix, `${b.sourceId}${low(b.domain) !== low(current) ? ` · ${b.domain}` : ""}`);
            if (!items.length && !b.resolved) pushAttrs(SYS_ATTRS, prefix, "Системные");
            return { items, from: at, note: b.resolved ? undefined : `домен ${b.domain} не в кэше` };
        }
        if (low(root) === "currentuser") {
            for (const f of USER_FIELDS) if (hit(f.id)) items.push({ label: `${prefix}.${f.id}`, insert: `${prefix}.${f.id}`, detail: f.detail, group: "Пользователь", kind: "attr" });
            return { items, from: at };
        }
        if (low(root) === "row") { pushAttrs(ctx.rowAttrs, prefix, "Колонки таблицы"); return { items, from: at }; }
        if (low(root) === "link") { pushAttrs(ctx.linkAttrs, prefix, "Атрибуты связи"); return { items, from: at }; }
        if (low(root) === "item" && ctx.candidateAttrs?.length) { pushAttrs(ctx.candidateAttrs, prefix, `Справочник ${ctx.candidateEntity ?? ""}`); return { items, from: at }; }
        const dt = ctx.dataTypes.find((d) => low(d.id) === low(root));
        if (dt) {
            for (const v of dt.values) if (hit(v)) items.push({ label: `${prefix}.${v}`, insert: `${prefix}.${v}`, detail: dt.id, group: "Значения типа", kind: "value" });
            return { items, from: at };
        }
        pushAttrs(ctx.entityAttrs, prefix, ctx.ruleEntity ?? "Сущность правила");
        pushAttrs(SYS_ATTRS.filter((a) => !ctx.entityAttrs.some((x) => low(x.id) === low(a.id))), prefix, "Системные");
        return { items, from: at };
    }

    if (c.kind === "alias") {
        const at = Math.max(0, offset - c.prefix.length - 1);
        const fnLow = low(c.fn ?? "");
        const traversal = ["from", "join", "innerjoin", "leftjoin", "rightjoin", "fulljoin"].includes(fnLow);
        const domainId = c.domainArg || current;
        const entry = ctx.catalog?.domains.get(low(domainId));
        if (traversal && c.argIndex === 1) {
            const pool = [...(entry?.entities.values() ?? []), ...(entry?.linkages.values() ?? [])];
            for (const s of pool) if (hit(s.id)) items.push({ label: `@${s.id}`, insert: `@${s.id}`, detail: s.kind === "linkage" ? `Связь · ${s.side1} ↔ ${s.side2}` : "Сущность", group: `Домен ${domainId || "current"}`, kind: "alias" });
            if (!items.length && !entry) for (const id of [...ctx.entities, ...ctx.linkages]) if (hit(id)) items.push({ label: `@${id}`, insert: `@${id}`, detail: "Текущий домен", group: "Текущий домен", kind: "alias" });
            return { items, from: at, note: entry ? undefined : `домен ${domainId} не в кэше` };
        }
        if (traversal && c.argIndex >= 2) {
            const src = [...scope.bindings.values()].find((b) => !b.implicit)?.sourceId ?? "";
            const seed = aliasInitials(src || "src");
            for (const cand of [seed, `${seed}1`, "s", "t", "l"]) if (hit(cand)) items.push({ label: `@${cand}`, insert: `@${cand}`, detail: "Псевдоним", group: "Псевдоним", kind: "alias" });
            return { items, from: at };
        }
        for (const b of scope.bindings.values()) if (!b.implicit && hit(b.alias)) items.push({ label: `@${b.alias}`, insert: `@${b.alias}`, detail: b.sourceId, group: "Алиасы запроса", kind: "alias" });
        for (const a of ALIASES) if (hit(a.name)) items.push({ label: a.name, insert: a.name, detail: a.detail, group: a.group, kind: "alias" });
        for (const e of ctx.entities) if (hit(e)) items.push({ label: `@${e}`, insert: `@${e}`, detail: "Сущность домена", group: "Текущий домен", kind: "alias" });
        for (const l of ctx.linkages) if (hit(l)) items.push({ label: `@${l}`, insert: `@${l}`, detail: "Связь домена", group: "Текущий домен", kind: "alias" });
        for (const d of ctx.dataTypes) if (hit(d.id)) items.push({ label: `@${d.id}`, insert: `@${d.id}.`, detail: d.kind, group: "Типы данных", kind: "alias" });
        return { items, from: at };
    }

    if (c.kind === "domain" || c.kind === "type" || c.kind === "value") {
        const at = c.start;
        if (c.kind === "domain") {
            items.push({ label: "current", insert: "current", detail: "Текущий домен", group: "Домены", kind: "value" });
            for (const d of (ctx.catalog?.list ?? ctx.domains.map((id) => ({ id, loaded: true })))) if (hit(d.id)) items.push({ label: d.id, insert: d.id, detail: d.loaded ? "Домен инсталляции" : "Не загружен", group: "Домены", kind: "value" });
            return { items, from: at };
        }
        if (c.kind === "type") { for (const t of CAST_TYPES) if (hit(t)) items.push({ label: t, insert: t, detail: "Тип", group: "CAST", kind: "value" }); return { items, from: at }; }
        const fnLow = low(c.fn ?? "");
        const pool = fnLow === "hasrole" || fnLow === "hasusergroup" ? ["admin", "observer", "analyst", "auditor"]
            : fnLow === "date_add" || fnLow === "date_diff" ? DATE_UNITS
                : fnLow === "extract" ? DATE_PARTS : fnLow === "tsrange" ? RANGE_BOUNDS : [];
        for (const v of pool) if (hit(v)) items.push({ label: v, insert: v, detail: fnLow, group: "Значения", kind: "value" });
        return { items, from: at };
    }

    if (c.kind === "source" || c.kind === "linkage") {
        const entry = ctx.catalog?.domains.get(low(c.domainArg || current));
        const pool = c.kind === "linkage" ? [...(entry?.linkages.values() ?? [])] : [...(entry?.entities.values() ?? []), ...(entry?.linkages.values() ?? [])];
        for (const s of pool) if (hit(s.id)) items.push({ label: `@${s.id}`, insert: `@${s.id}`, detail: s.kind === "linkage" ? "Связь" : "Сущность", group: "Источник", kind: "alias" });
        return { items, from: c.start };
    }

    if (c.prefix.length >= 1) {
        for (const a of ctx.entityAttrs) if (hit(a.id)) items.push({ label: a.id, insert: a.id, detail: `${a.dataType}${a.name && low(a.name) !== low(a.id) ? ` · ${a.name}` : ""} · неявный @doc`, group: ctx.ruleEntity ? `Атрибуты ${ctx.ruleEntity}` : "Атрибуты сущности", kind: "attr" });
        for (const a of SYS_ATTRS) if (hit(a.id) && !ctx.entityAttrs.some((x) => low(x.id) === low(a.id))) items.push({ label: a.id, insert: a.id, detail: a.dataType, group: "Системные", kind: "attr" });
        for (const f of FUNCTIONS) {
            if (!hit(f.name)) continue;
            const sk = QUERY_SKELETONS[low(f.name)];
            const req = f.args.filter((a) => !a.optional);
            items.push({
                label: f.name,
                insert: sk ? sk.body : req.length ? `${f.name}(${req.map((a, i) => `\${${i + 1}:${a.name}}`).join(", ")})` : `${f.name}()`,
                detail: sk ? sk.hint : f.signature,
                group: sk ? "Каркас запроса" : FN_CATEGORY_LABEL[f.category], kind: "fn", skeleton: true,
            });
        }
        for (const k of KEYWORDS) if (hit(k)) items.push({ label: k, insert: k + " ", detail: "Ключевое слово", group: "Синтаксис", kind: "kw" });
        for (const s of SNIPPETS) if (hit(s.label)) items.push({ label: s.label, insert: s.body, detail: s.hint, group: s.group, kind: "snippet", skeleton: true });
    }
    return { items, from: c.start };
}

function ensureLanguage(m: any) {
    if (registered) return;
    registered = true;
    m.languages.register({ id: LANG });
    m.languages.setLanguageConfiguration(LANG, {
        brackets: [["(", ")"], ["[", "]"]],
        autoClosingPairs: [{ open: "(", close: ")" }, { open: "[", close: "]" }, { open: "'", close: "'", notIn: ["string"] }],
        comments: { lineComment: "--", blockComment: ["/*", "*/"] },
    });
    m.languages.setMonarchTokensProvider(LANG, {
        ignoreCase: true, keywords: KEYWORDS.map((k) => k.toLowerCase()),
        tokenizer: {
            root: [
                [/--.*$/, "comment"], [/\/\*/, "comment", "@block"],
                [/'(?:[^']|'')*'?/, "string"],
                [/@[A-Za-z_]\w*(?:\.[\w.]+)?/, "alias"],
                [/\b\d+(?:\.\d+)?\b/, "number"],
                [/[A-Za-z_]\w*(?=\s*\()/, "fn"],
                [/[A-Za-z_]\w*/, { cases: { "@keywords": "keyword", "@default": "ident" } }],
                [/!=|<>|>=|<=|\|\||[=<>+\-*/%]/, "op"],
                [/[(),.[\]]/, "punct"], [/\s+/, "white"],
            ],
            block: [[/[^*/]+/, "comment"], [/\*\//, "comment", "@pop"], [/[*/]/, "comment"]],
        },
    });
    m.editor.defineTheme("rqlStudioDark", {
        base: "vs-dark", inherit: true,
        rules: [
            { token: "keyword", foreground: "c084fc", fontStyle: "bold" },
            { token: "fn", foreground: "22d3ee" },
            { token: "alias", foreground: "fbbf24", fontStyle: "bold" },
            { token: "string", foreground: "fda4af" }, { token: "number", foreground: "f0abfc" },
            { token: "op", foreground: "93c5fd" }, { token: "punct", foreground: "8593ad" },
            { token: "ident", foreground: "dbe3f0" }, { token: "comment", foreground: "5b6880", fontStyle: "italic" },
            // Стандартные типы — чтобы основной YAML-редактор и RQL-семантика
            // не теряли раскраску, пока студия переключила глобальную тему.
            { token: "function", foreground: "22d3ee" },
            { token: "variable", foreground: "fbbf24" },
            { token: "operator", foreground: "93c5fd" },
            { token: "type", foreground: "2ac3de" },
            { token: "tag", foreground: "f7768e" },
            { token: "delimiter", foreground: "8593ad" },
        ],
        colors: {
            "editor.background": "#070b16", "editor.foreground": "#dbe3f0",
            "editorLineNumber.foreground": "#46527a", "editorLineNumber.activeForeground": "#22d3ee",
            "editor.lineHighlightBackground": "#0f1729",
            "editor.selectionBackground": "#6366f155", "editorCursor.foreground": "#f472b6",
            "editorIndentGuide.background1": "#1a2338",
            "editorWidget.background": "#0f1729", "editorWidget.border": "#6366f1",
            "editorSuggestWidget.background": "#0f1729", "editorSuggestWidget.border": "#6366f1",
            "editorSuggestWidget.selectedBackground": "#26314a", "editorSuggestWidget.highlightForeground": "#22d3ee",
            "editorHoverWidget.background": "#0f1729", "editorHoverWidget.border": "#3a4a75",
            "editorGutter.background": "#0a1020",
            "scrollbarSlider.background": "#4c3f7066", "scrollbarSlider.hoverBackground": "#f472b688",
        },
    });
    m.editor.defineTheme("rqlStudioLight", {
        base: "vs", inherit: true,
        rules: [
            { token: "keyword", foreground: "7c3aed", fontStyle: "bold" },
            { token: "fn", foreground: "0891b2" }, { token: "alias", foreground: "b45309", fontStyle: "bold" },
            { token: "string", foreground: "be123c" }, { token: "op", foreground: "1d4ed8" },
            { token: "ident", foreground: "16203a" }, { token: "comment", foreground: "94a3b8", fontStyle: "italic" },
            { token: "function", foreground: "0891b2" },
            { token: "variable", foreground: "b45309" },
            { token: "operator", foreground: "1d4ed8" },
            { token: "number", foreground: "7c3aed" },
            { token: "type", foreground: "0891b2" },
            { token: "tag", foreground: "be123c" },
            { token: "delimiter", foreground: "16203a" },
        ],
        colors: {
            "editor.background": "#f6f8fc", "editor.foreground": "#16203a",
            "editor.lineHighlightBackground": "#eaf0f8", "editorCursor.foreground": "#db2777",
            "editorWidget.background": "#ffffff", "editorSuggestWidget.background": "#ffffff",
            "editorSuggestWidget.selectedBackground": "#e0e7ff",
        },
    });

    m.languages.registerCompletionItemProvider(LANG, {
        triggerCharacters: ["@", ".", "(", "'", ",", " "],
        provideCompletionItems(model: any, position: any) {
            const ctx = CTX_BY_URI.get(model.uri.toString());
            if (!ctx) return { suggestions: [] };
            const offset = model.getOffsetAt(position);
            let set: SugSet;
            try { set = completionAt(model.getValue(), offset, ctx); } catch { return { suggestions: [] }; }
            if (!set.items.length) return { suggestions: [] };
            const startPos = model.getPositionAt(Math.max(0, Math.min(set.from, offset)));
            const K = m.languages.CompletionItemKind;
            return {
                suggestions: set.items.map((s, i) => {
                    const preview = s.skeleton ? s.insert : parseTemplate(s.insert).text;
                    return {
                        label: s.label,
                        kind: s.kind === "fn" ? K.Function : s.kind === "alias" ? K.Variable : s.kind === "attr" ? K.Field : K.Value,
                        insertText: parseTemplate(s.insert).text, filterText: s.label, insertTextRules: 0,
                        detail: s.detail,
                        documentation: { value: `**${s.group}** · ${s.detail}\n\nВставится:\n\`\`\`\n${preview}\n\`\`\`` },
                        range: { startLineNumber: startPos.lineNumber, startColumn: startPos.column, endLineNumber: position.lineNumber, endColumn: position.column },
                        sortText: String(i).padStart(4, "0"), preselect: i === 0,
                    };
                }),
            };
        },
    });
    m.languages.registerSignatureHelpProvider(LANG, {
        signatureHelpTriggerCharacters: ["(", ","], signatureHelpRetriggerCharacters: [","],
        provideSignatureHelp(model: any, position: any) {
            const c = caretContext(model.getValue(), model.getOffsetAt(position));
            const doc = c.fn ? findFn(c.fn) : undefined;
            if (!doc) return null;
            return {
                value: {
                    activeSignature: 0, activeParameter: Math.min(c.argIndex ?? 0, Math.max(0, doc.args.length - 1)),
                    signatures: [{ label: doc.signature, documentation: `${doc.detail} → ${doc.returns}`, parameters: doc.args.map((a) => ({ label: a.name })) }],
                }, dispose() { /* noop */ },
            };
        },
    });
    m.languages.registerHoverProvider(LANG, {
        provideHover(model: any, position: any) {
            const ctx = CTX_BY_URI.get(model.uri.toString());
            if (!ctx) return null;
            const line = model.getLineContent(position.lineNumber);
            const col = position.column - 1;
            let s = col; while (s > 0 && /[@A-Za-z0-9_.]/.test(line[s - 1])) s--;
            let e = col; while (e < line.length && /[A-Za-z0-9_.]/.test(line[e])) e++;
            const token = line.slice(s, e);
            if (!token) return null;
            const range = { startLineNumber: position.lineNumber, startColumn: s + 1, endLineNumber: position.lineNumber, endColumn: e + 1 };
            const scope = buildRqlScope(model.getValue(), ctx);
            const md: any[] = [];
            const mm = token.match(/^@([A-Za-z_]\w*)\.([\w.]+)$/);
            const am = token.match(/^@([A-Za-z_]\w*)$/);
            const describe = (b: RqlBinding) => {
                md.push({ value: `**@${b.alias}** · ${b.kind === "linkage" ? "связь" : b.kind === "cte" ? "CTE" : "сущность"} \`${b.sourceId}\`` });
                md.push({ value: `Домен \`${b.domain}\`${b.side1 ? ` · стороны 1 → \`${b.side1}\`, 2 → \`${b.side2}\`` : ""}` });
                const declared = declaredAttrCount(b.attrs, b.kind);
                const sys = b.attrs.length - declared;
                md.push({ value: b.resolved ? `Атрибутов: **${declared}**${sys ? ` (+ ${sys} системных)` : ""}` : "Источник не разрешён" });
            };
            const fmtType = (a: RqlAttrInfo) => {
                let t = `Тип \`${a.dataType}\``;
                if (a.dataType === "Reference" && a.referenceEntity) {
                    t += ` (→ \`${a.referenceEntity}\`)`;
                }
                if (a.dataType === "Array" && a.itemDataType) {
                    t += ` · элементы \`${a.itemDataType}\``;
                    if (a.itemReferenceEntity) t += ` (→ \`${a.itemReferenceEntity}\`)`;
                }
                if (a.name && low(a.name) !== low(a.id)) t += ` · ${a.name}`;
                return t;
            };
            if (mm) {
                const rootLow = low(mm[1]);
                const head = mm[2].split(".")[0];
                const b = scope.bindings.get(rootLow);
                if (b) {
                    describe(b);
                    const attr = b.attrs.find((a) => low(a.id) === low(head));
                    if (attr) {
                        md.push({ value: `---\n**${head}** · ${fmtType(attr)}` });
                    } else if (b.kind === "linkage" && (head === "side1" || head === "side2")) {
                        md.push({ value: `Сторона ${head.slice(-1)} — сущность \`${head === "side1" ? b.side1 : b.side2}\` · \`Uuid\`` });
                    } else if (b.resolved) {
                        md.push({ value: `⚠ Атрибут \`${head}\` не найден у источника \`${b.sourceId}\`` });
                    }
                    return { range, contents: md };
                }
                if (rootLow === "doc") {
                    const attr = ctx.entityAttrs.find((a) => low(a.id) === low(head))
                        ?? SYS_ATTRS.find((a) => low(a.id) === low(head));
                    md.push({ value: `**@doc.${mm[2]}** · сущность правила \`${ctx.ruleEntity ?? "—"}\`` });
                    md.push({ value: attr ? fmtType(attr) : "⚠ Атрибут не найден" });
                    return { range, contents: md };
                }
                if (rootLow === "row") {
                    const attr = ctx.rowAttrs.find((a) => low(a.id) === low(head));
                    md.push({ value: `**@row.${mm[2]}** · колонка таблицы` });
                    md.push({ value: attr ? fmtType(attr) : "⚠ Колонка не найдена" });
                    return { range, contents: md };
                }
                if (rootLow === "currentuser") {
                    const known = ["id", "username"];
                    md.push({ value: `**@CurrentUser.${head}** · текущий пользователь` });
                    md.push({ value: known.includes(low(head)) ? `\`${head === "id" ? "Uuid" : "String"}\`` : "⚠ Доступны только id и username" });
                    return { range, contents: md };
                }
                const dt = ctx.dataTypes.find((d) => low(d.id) === rootLow);
                if (dt) {
                    const has = dt.values.some((v) => low(v) === low(head));
                    md.push({ value: `**@${mm[1]}.${head}** · ${dt.kind === "Workflow" ? "статус Workflow" : "значение Enum"} \`${mm[1]}\`` });
                    md.push({ value: has ? "Объявлено в схеме" : "⚠ Не найдено среди значений типа" });
                    return { range, contents: md };
                }
            }
            if (am) {
                const b = scope.bindings.get(low(am[1]));
                if (b) { describe(b); return { range, contents: md }; }
                const sys = ALIASES.find((a) => low(a.name) === `@${low(am[1])}`);
                if (sys) return { range, contents: [{ value: `**${sys.name}**` }, { value: sys.detail }] };
            }
            // Голый идентификатор — неявное обращение к атрибуту сущности
            // правила (без @doc): система ищет поле в основной сущности.
            if (!token.startsWith("@") && /^[A-Za-z_]\w*$/.test(token)) {
                const up = token.toUpperCase();
                const isKw = KEYWORDS.some((k) => k.toUpperCase() === up);
                const attr = !isKw
                    ? ctx.entityAttrs.find((a) => low(a.id) === low(token))
                    : undefined;
                if (attr) {
                    md.push({ value: `**${attr.id}** · атрибут сущности правила \`${ctx.ruleEntity ?? "—"}\` (неявный @doc)` });
                    md.push({ value: fmtType(attr) });
                    return { range, contents: md };
                }
            }
            const fn = findFn(token);
            if (fn) {
                md.push({ value: `**${fn.signature}**` }, { value: `${fn.detail} → \`${fn.returns}\`` });
                md.push({ value: "```rql\n" + fn.example + "\n```" });
                return { range, contents: md };
            }
            return null;
        },
    });
}

interface Prefs { font: number; wrap: boolean; theme: "dark" | "light"; }
const PK = "dc.rql.studio5";
const DEF: Prefs = { font: 14, wrap: true, theme: "dark" };
const readPrefs = (): Prefs => {
    try {
        const p = JSON.parse(localStorage.getItem(PK) || "{}");
        return { font: Math.min(20, Math.max(12, Number(p.font) || 14)), wrap: p.wrap !== false, theme: p.theme === "light" ? "light" : "dark" };
    } catch { return DEF; }
};

type RailTab = "fields" | "build" | "library" | "scope" | "syntax" | "history";
type BuildMode = "condition" | "chain" | "function";
interface Hop { id: number; linkage: string; target: string; side: 1 | 2; }

// ---- История выражений (localStorage) ----
interface HistItem { expr: string; ts: number; fav: boolean }
const HIST_KEY = "dg-rql-history";
function loadHistory(): HistItem[] {
    try { const v = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); return Array.isArray(v) ? v : []; }
    catch { return []; }
}
function saveHistory(items: HistItem[]): void {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(items.slice(0, 60))); } catch { /* ignore */ }
}

/** Searchable-комбобокс для пикеров построителя цепочек. */
function Combobox({ options, value, onChange, placeholder }: {
    options: Array<{ value: string; label: string; hint?: string }>;
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
}) {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const ref = useRef<HTMLDivElement>(null);
    const filtered = useMemo(() => {
        const ql = q.trim().toLowerCase();
        const score = (o: { value: string; label: string; hint?: string }): number => {
            if (!ql) return 0;
            const v = o.value.toLowerCase(), l = o.label.toLowerCase(), h = (o.hint ?? "").toLowerCase();
            if (v === ql || l === ql) return 0;
            if (v.startsWith(ql) || l.startsWith(ql)) return 1;
            if (h.startsWith(ql)) return 2;
            if (v.includes(ql) || l.includes(ql)) return 3;
            if (h.includes(ql)) return 4;
            return 9;
        };
        return options
            .map((o) => ({ o, s: score(o) }))
            .filter((x) => x.s < 9)
            .sort((a, b) => a.s - b.s || a.o.label.localeCompare(b.o.label, "en"))
            .slice(0, 60)
            .map((x) => x.o);
    }, [options, q]);
    useEffect(() => setActive(0), [q]);
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener("mousedown", onDown, true);
        return () => document.removeEventListener("mousedown", onDown, true);
    }, [open]);
    const sel = options.find((o) => o.value === value);
    return (
        <div className="rs-combo" ref={ref}>
            <input
                className="rs-inp rs-combo__inp"
                value={open ? q : (sel?.label ?? value)}
                placeholder={placeholder}
                onFocus={() => { setOpen(true); setQ(""); }}
                onChange={(e) => { setQ(e.target.value); setOpen(true); }}
                onKeyDown={(e) => {
                    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, filtered.length - 1)); }
                    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
                    else if (e.key === "Enter") { const o = filtered[active]; if (o) { e.preventDefault(); onChange(o.value); setOpen(false); } }
                    else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
                }}
            />
            {open && (
                <div className="rs-combo__list">
                    {filtered.length === 0 && <div className="rs-combo__empty">Ничего не найдено</div>}
                    {filtered.map((o, i) => (
                        <button key={o.value} type="button"
                            className={cx("rs-combo__opt", i === active && "active", o.value === value && "sel")}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { onChange(o.value); setOpen(false); }}
                            onMouseEnter={() => setActive(i)}>
                            <span>{o.label}</span>{o.hint && <em>{o.hint}</em>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export interface RqlStudioProps {
    value: string;
    onChange: (v: string) => void;
    ctx: RqlContextInfo;
    title?: string;
    expect?: "condition" | "set" | "value";
    onClose?: () => void;
    onExpand?: () => void;
    expanded?: boolean;
    compact?: boolean;
    /** Сразу забрать фокус в редактор студии (для модалки песочницы). */
    autoFocus?: boolean;
    /** Скрыть собственные кнопки «Копировать»/«Закрыть» — их даёт внешний тулбар модалки. */
    hideWindowButtons?: boolean;
}

export const RqlStudio: FC<RqlStudioProps> = ({ value, onChange, ctx, title = "RQL-выражение", expect, onClose, onExpand, expanded, compact, autoFocus, hideWindowButtons }) => {
    const effCtx = useMemo<RqlContextInfo>(() => ({ ...ctx, expect }), [ctx, expect]);
    const [prefs, setPrefs] = useState<Prefs>(readPrefs);
    const [monaco, setMonaco] = useState<any>(() => (window as any).monaco ?? null);
    const [rail, setRail] = useState<RailTab>("fields");
    const [buildMode, setBuildMode] = useState<BuildMode>("condition");
    const [railQuery, setRailQuery] = useState("");
    const [showDiags, setShowDiags] = useState(false);
    const [fnCat, setFnCat] = useState<FnCategory | "all">("query");
    const [wizFn, setWizFn] = useState("select");
    const [wizArgs, setWizArgs] = useState<string[]>([]);
    const [rows, setRows] = useState([{ id: 1, field: "", op: "=", val: "", join: "AND" as "AND" | "OR" }]);
    const [chainDomain, setChainDomain] = useState("");
    const [chainSource, setChainSource] = useState("");
    const [chainProjection, setChainProjection] = useState("array_agg");
    const [chainWhere, setChainWhere] = useState(true);
    const [hops, setHops] = useState<Hop[]>([]);
    const [chainMode, setChainMode] = useState<"manual" | "path">("manual");
    const [pathTarget, setPathTarget] = useState("");
    const [pathDepth, setPathDepth] = useState(4);
    const [history, setHistory] = useState<HistItem[]>(() => loadHistory());

    const pushHistory = useCallback((expr: string) => {
        const e = expr.trim();
        if (e.length < 3) return;
        setHistory((prev) => {
            const fav = prev.find((h) => h.expr === e)?.fav ?? false;
            const next = [{ expr: e, ts: Date.now(), fav }, ...prev.filter((h) => h.expr !== e)].slice(0, 60);
            saveHistory(next);
            return next;
        });
    }, []);
    const toggleFav = useCallback((expr: string) => {
        setHistory((prev) => { const next = prev.map((h) => h.expr === expr ? { ...h, fav: !h.fav } : h); saveHistory(next); return next; });
    }, []);
    const removeHist = useCallback((expr: string) => {
        setHistory((prev) => { const next = prev.filter((h) => h.expr !== expr); saveHistory(next); return next; });
    }, []);
    const clearHist = useCallback(() => { setHistory(() => { saveHistory([]); return []; }); }, []);
    const [caretTick, setCaretTick] = useState(0);
    const [stopInfo, setStopInfo] = useState<{ active: number; total: number; mirrors: number } | null>(null);
    const [snippetGroup, setSnippetGroup] = useState("all");

    const hostRef = useRef<HTMLDivElement>(null);
    const edRef = useRef<any>(null);
    const taRef = useRef<HTMLTextAreaElement>(null);
    const applying = useRef(false);
    const mirroring = useRef(false);
    const onChangeRef = useRef(onChange); onChangeRef.current = onChange;
    const ctxRef = useRef(effCtx); ctxRef.current = effCtx;
    const stopsRef = useRef<StopState | null>(null);
    const rowId = useRef(2);
    const hopId = useRef(1);

    const patch = useCallback((p: Partial<Prefs>) => setPrefs((prev) => {
        const next = { ...prev, ...p };
        try { localStorage.setItem(PK, JSON.stringify(next)); } catch { /* noop */ }
        return next;
    }), []);

    useEffect(() => {
        if (monaco) return;
        let tries = 0;
        const t = window.setInterval(() => {
            const m = (window as any).monaco;
            if (m?.editor) { setMonaco(m); window.clearInterval(t); }
            else if (++tries > 80) window.clearInterval(t);
        }, 100);
        return () => window.clearInterval(t);
    }, [monaco]);

    const syncStopInfo = useCallback(() => {
        const s = stopsRef.current;
        setStopInfo(s ? { active: s.active + 1, total: s.groups.length, mirrors: s.groups[s.active]?.ranges.length ?? 1 } : null);
    }, []);
    const clearStops = useCallback(() => { stopsRef.current = null; syncStopInfo(); }, [syncStopInfo]);
    const selectStop = useCallback((index: number) => {
        const ed = edRef.current; const model = ed?.getModel(); const st = stopsRef.current;
        if (!ed || !model || !st?.groups[index]) return;
        st.active = index;
        const r = st.groups[index].ranges[0];
        const a = model.getPositionAt(Math.max(0, r.start));
        const b = model.getPositionAt(Math.max(r.start, r.end));
        const range = { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column };
        ed.setSelection(range); ed.revealRangeInCenterIfOutsideViewport(range); ed.focus();
        syncStopInfo();
    }, [syncStopInfo]);
    const armStops = useCallback((groups: StopGroup[]) => {
        if (!groups.length) { clearStops(); return; }
        stopsRef.current = { groups, active: 0 };
        selectStop(0);
    }, [clearStops, selectStop]);
    const stepStop = useCallback((dir: 1 | -1) => {
        const st = stopsRef.current;
        if (!st) return false;
        const next = st.active + dir;
        if (next < 0 || next >= st.groups.length) {
            // Выход из сниппета: курсор за границу последнего/первого параметра.
            // Возвращаем true, чтобы Tab не вставлял символ табуляции в параметр.
            const r = st.groups[st.active]?.ranges[0];
            const ed = edRef.current; const model = ed?.getModel();
            clearStops();
            if (ed && model && r) {
                const pos = model.getPositionAt(Math.max(0, dir === 1 ? r.end : r.start));
                ed.setPosition(pos); ed.focus();
            }
            return true;
        }
        selectStop(next);
        return true;
    }, [clearStops, selectStop]);

    useEffect(() => {
        if (!monaco || !hostRef.current) return;
        ensureLanguage(monaco);
        const ed = monaco.editor.create(hostRef.current, {
            value, language: LANG, theme: prefs.theme === "dark" ? "rqlStudioDark" : "rqlStudioLight",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: prefs.font, lineHeight: Math.round(prefs.font * 1.65), fontLigatures: false,
            wordWrap: prefs.wrap ? "on" : "off", minimap: { enabled: false },
            lineNumbers: "on", glyphMargin: true, folding: false, renderLineHighlight: "line",
            scrollBeyondLastLine: false, automaticLayout: true, tabSize: 2, insertSpaces: true,
            quickSuggestions: { other: true, comments: false, strings: true }, quickSuggestionsDelay: 0,
            wordBasedSuggestions: "off", suggestOnTriggerCharacters: true,
            acceptSuggestionOnEnter: "off", acceptSuggestionOnCommitCharacter: false, snippetSuggestions: "none",
            parameterHints: { enabled: true, cycle: true }, hover: { enabled: true, delay: 200, sticky: true },
            guides: { indentation: true, bracketPairs: false }, padding: { top: 12, bottom: 12 },
            scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false, alwaysConsumeMouseWheel: false },
            fixedOverflowWidgets: true, contextmenu: false, links: false,
            occurrencesHighlight: "off", selectionHighlight: false,
        });
        edRef.current = ed;
        const model = ed.getModel();
        if (model) CTX_BY_URI.set(model.uri.toString(), ctxRef.current);
        if (autoFocus) ed.focus();

        // Monaco 0.52: панель описания подсказок скрыта по умолчанию — раскрываем
        // её (как в YAML-редакторе) и удерживаем раскрытой при появлении подсказок.
        const applyDetailsVisible = () => {
            const ctrl: any = ed.getContribution?.("editor.contrib.suggestController");
            const w = ctrl?.widget?.value;
            if (w && typeof w._setDetailsVisible === "function") w._setDetailsVisible(true);
        };
        let detailsTries = 0;
        const detailsTimer = window.setInterval(() => {
            applyDetailsVisible();
            const ctrl: any = ed.getContribution?.("editor.contrib.suggestController");
            if (ctrl?.widget?.value || ++detailsTries > 40) window.clearInterval(detailsTimer);
        }, 100);
        const detailsContentSub = ed.onDidChangeModelContent(applyDetailsVisible);

        const contentSub = ed.onDidChangeModelContent((e: any) => {
            if (applying.current || mirroring.current) return;
            const ch = e?.changes?.[0];
            const st = stopsRef.current;
            if (st && ch && typeof ch.rangeOffset === "number") {
                const res = reconcile(st, ch.rangeOffset, ch.rangeLength ?? 0, String(ch.text ?? ""));
                stopsRef.current = res.state;
                if (res.edits.length && model) {
                    mirroring.current = true;
                    ed.executeEdits("mirror", res.edits.map((x) => {
                        const a = model.getPositionAt(Math.max(0, x.range.start));
                        const b = model.getPositionAt(Math.max(x.range.start, x.range.end));
                        return { range: { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column }, text: x.text, forceMoveMarkers: true };
                    }));
                    mirroring.current = false;
                }
                syncStopInfo();
            } else if (ch && typeof ch.text === "string" && ch.text.includes("(")) {
                const groups = functionStops(ch.text, ch.rangeOffset);
                if (groups.length) window.setTimeout(() => armStops(groups), 0);
            }
            onChangeRef.current(ed.getValue());
        });
        const caretSub = ed.onDidChangeCursorPosition(() => setCaretTick((v) => v + 1));
        ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
            const next = formatRql(ed.getValue());
            applying.current = true;
            ed.executeEdits("format", [{ range: ed.getModel().getFullModelRange(), text: next }]);
            ed.pushUndoStop();
            applying.current = false;
            clearStops();
            onChangeRef.current(next);
            toast.success("Отформатировано");
        });
        requestAnimationFrame(() => ed.layout());
        return () => {
            window.clearInterval(detailsTimer); detailsContentSub.dispose();
            contentSub.dispose(); caretSub.dispose();
            if (model) { CTX_BY_URI.delete(model.uri.toString()); monaco.editor.setModelMarkers(model, "rql-studio", []); }
            ed.dispose(); edRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [monaco]);

    useLayoutEffect(() => {
        const ed = edRef.current;
        if (!ed || ed.getValue() === value) return;
        const model = ed.getModel();
        if (!model) return;
        const pos = ed.getPosition();
        applying.current = true;
        ed.executeEdits("external", [{ range: model.getFullModelRange(), text: value }]);
        ed.pushUndoStop();
        if (pos) { try { ed.setPosition(pos); } catch { /* noop */ } }
        applying.current = false;
        clearStops();
    }, [value, clearStops]);

    useEffect(() => {
        const model = edRef.current?.getModel();
        if (model) CTX_BY_URI.set(model.uri.toString(), effCtx);
    }, [effCtx]);

    useEffect(() => {
        const ed = edRef.current;
        if (!ed || !monaco) return;
        monaco.editor.setTheme(prefs.theme === "dark" ? "rqlStudioDark" : "rqlStudioLight");
        ed.updateOptions({ fontSize: prefs.font, lineHeight: Math.round(prefs.font * 1.65), wordWrap: prefs.wrap ? "on" : "off" });
        requestAnimationFrame(() => ed.layout());
        // setTheme глобальный: при закрытии студии возвращаем тему YAML-редактора,
        // иначе основной редактор остаётся в теме студии.
        return () => {
            const st = useGraphStore.getState();
            monaco.editor.setTheme(st.yamlEditorThemeId || (st.theme === "light" ? "dg-light" : "dg-dark"));
        };
    }, [prefs, monaco]);

    const analysis = useMemo(() => analyze(value, effCtx), [value, effCtx]);
    const errors = analysis.diags.filter((d) => d.severity === "error");
    const warns = analysis.diags.filter((d) => d.severity === "warning");
    const shapeMismatch = (expect === "set" && analysis.shape !== "set" && analysis.shape !== "unknown")
        || (expect === "value" && analysis.shape === "set")
        || (expect === "condition" && analysis.shape === "set");

    useEffect(() => {
        const ed = edRef.current; const model = ed?.getModel();
        if (!model || !monaco) return;
        monaco.editor.setModelMarkers(model, "rql-studio", analysis.diags.map((d) => {
            const len = model.getValueLength();
            const s = model.getPositionAt(Math.max(0, Math.min(d.start, len)));
            const e = model.getPositionAt(Math.max(d.start, Math.min(Math.max(d.end, d.start + 1), len)));
            return {
                severity: d.severity === "error" ? monaco.MarkerSeverity.Error : d.severity === "warning" ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Info,
                message: d.message, startLineNumber: s.lineNumber, startColumn: s.column, endLineNumber: e.lineNumber, endColumn: e.column,
            };
        }));
    }, [analysis, monaco]);

    const insertText = useCallback((text: string, asTemplate = false) => {
        const parsed = asTemplate ? parseTemplate(text) : { text, groups: [] as StopGroup[] };
        const ed = edRef.current;
        if (ed) {
            const model = ed.getModel(); const sel = ed.getSelection();
            if (!model || !sel) return;
            const base = model.getOffsetAt({ lineNumber: sel.startLineNumber, column: sel.startColumn });
            ed.focus();
            applying.current = true;
            ed.executeEdits("studio", [{ range: sel, text: parsed.text, forceMoveMarkers: true }]);
            ed.pushUndoStop();
            applying.current = false;
            onChangeRef.current(ed.getValue());
            if (parsed.groups.length) {
                window.setTimeout(() => armStops(parsed.groups.map((g) => ({ ...g, ranges: g.ranges.map((r) => ({ start: base + r.start, end: base + r.end })) }))), 0);
            } else { clearStops(); ed.setPosition(model.getPositionAt(base + parsed.text.length)); }
            return;
        }
        const ta = taRef.current;
        if (!ta) { onChangeRef.current(value + parsed.text); return; }
        const at = ta.selectionStart;
        onChangeRef.current(value.slice(0, at) + parsed.text + value.slice(ta.selectionEnd));
        requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(at + parsed.text.length, at + parsed.text.length); });
    }, [value, armStops, clearStops]);

    const replaceAll = useCallback((text: string, asTemplate = false) => {
        const parsed = asTemplate ? parseTemplate(text) : { text, groups: [] as StopGroup[] };
        const ed = edRef.current;
        if (ed) {
            applying.current = true;
            ed.executeEdits("studio", [{ range: ed.getModel().getFullModelRange(), text: parsed.text }]);
            ed.pushUndoStop();
            applying.current = false;
            ed.focus();
        }
        onChangeRef.current(parsed.text);
        pushHistory(parsed.text);
        if (parsed.groups.length) window.setTimeout(() => armStops(parsed.groups), 0);
        else clearStops();
    }, [armStops, clearStops, pushHistory]);

    const acceptVisibleSuggestion = useCallback(() => {
        const host = hostRef.current; const ed = edRef.current;
        const model = ed?.getModel(); const pos = ed?.getPosition();
        if (!host || !ed || !model || !pos) return false;
        const widget = host.querySelector(".suggest-widget.visible");
        if (!widget) return false;
        const row = widget.querySelector(".monaco-list-row.focused") ?? widget.querySelector(".monaco-list-row");
        if (!row) return false;
        const label = (row.querySelector(".label-name")?.textContent ?? row.textContent ?? "").trim();
        const offset = model.getOffsetAt(pos);
        let set: SugSet;
        try { set = completionAt(model.getValue(), offset, ctxRef.current); } catch { return false; }
        const item = set.items.find((s) => s.label === label) ?? set.items[0];
        if (!item) return false;
        const parsed = parseTemplate(item.insert);
        const from = model.getPositionAt(Math.max(0, Math.min(set.from, offset)));
        const base = model.getOffsetAt(from);
        applying.current = true;
        ed.executeEdits("suggest", [{ range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: pos.lineNumber, endColumn: pos.column }, text: parsed.text, forceMoveMarkers: true }]);
        ed.pushUndoStop();
        applying.current = false;
        onChangeRef.current(ed.getValue());
        if (parsed.groups.length) {
            window.setTimeout(() => armStops(parsed.groups.map((g) => ({ ...g, ranges: g.ranges.map((r) => ({ start: base + r.start, end: base + r.end })) }))), 0);
        } else { clearStops(); ed.setPosition(model.getPositionAt(base + parsed.text.length)); }
        ed.focus();
        return true;
    }, [armStops, clearStops]);

    useEffect(() => {
        const host = hostRef.current;
        if (!host || !monaco) return;
        const onKey = (e: KeyboardEvent) => {
            const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
            if (plain && e.key === "Tab") {
                if (stopsRef.current && stepStop(e.shiftKey ? -1 : 1)) { e.preventDefault(); e.stopPropagation(); return; }
                if (!e.shiftKey && acceptVisibleSuggestion()) { e.preventDefault(); e.stopPropagation(); }
                return;
            }
            // Enter: при открытом автокомплите — принять подсказку,
            // иначе — новая строка (поведение Monaco по умолчанию).
            if (plain && !e.shiftKey && e.key === "Enter") {
                const ed = edRef.current;
                // Глобальный поиск: fixedOverflowWidgets рендерит виджет вне host.
                const widgetVisible = !!document.querySelector(".suggest-widget.visible");
                if (ed && widgetVisible) {
                    e.preventDefault();
                    e.stopPropagation();
                    ed.trigger("studio", "acceptSelectedSuggestion", null);
                }
                return;
            }
            if (e.key === "Escape" && !e.shiftKey && stopsRef.current) { clearStops(); return; }
            if (!(e.key === "Escape" && e.shiftKey)) return;
            e.preventDefault(); e.stopPropagation();
            const ed = edRef.current;
            if (ed) { ed.focus(); ed.trigger("studio", "editor.action.triggerSuggest", { auto: true }); }
        };
        host.addEventListener("keydown", onKey, true);
        return () => host.removeEventListener("keydown", onKey, true);
    }, [monaco, stepStop, clearStops, acceptVisibleSuggestion]);

    const caret = useMemo(() => {
        const ed = edRef.current; const model = ed?.getModel(); const pos = ed?.getPosition();
        const offset = model && pos ? model.getOffsetAt(pos) : value.length;
        return { offset, ctx: caretContext(value, offset) };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, caretTick]);

    const hints = useMemo(() => {
        try { return completionAt(value, caret.offset, effCtx); } catch { return { items: [], from: caret.offset } as SugSet; }
    }, [value, caret.offset, effCtx]);

    const bindings = useMemo(() => [...analysis.scope.bindings.values()].filter((b) => !b.implicit), [analysis.scope]);
    const explanation = useMemo(() => explainRql(value, ctx), [value, ctx]);
    const scopeAttrs = ctx.placement === "row" ? ctx.rowAttrs : ctx.placement === "link" ? ctx.linkAttrs : ctx.entityAttrs;
    const aliasPrefix = ctx.placement === "row" ? "@row" : ctx.placement === "link" ? "@link" : "@doc";
    const rq = low(railQuery);
    const match = (s: string) => !rq || low(s).includes(rq);

    const fireSuggest = useCallback(() => {
        const ed = edRef.current;
        if (ed) { ed.focus(); ed.trigger("studio", "editor.action.triggerSuggest", { auto: true }); }
    }, []);

    const jumpTo = (start: number, end: number) => {
        const ed = edRef.current; const model = ed?.getModel();
        if (!model || !ed) return;
        const s = model.getPositionAt(Math.max(0, start));
        const e = model.getPositionAt(Math.max(start + 1, end));
        const range = { startLineNumber: s.lineNumber, startColumn: s.column, endLineNumber: e.lineNumber, endColumn: e.column };
        ed.focus(); ed.setSelection(range); ed.revealRangeInCenterIfOutsideViewport(range);
    };
    const applyFix = (d: typeof analysis.diags[number]) => {
        if (!d.fix) return;
        const ed = edRef.current; const model = ed?.getModel();
        if (model && ed) {
            const s = model.getPositionAt(d.fix.start); const e = model.getPositionAt(d.fix.end);
            applying.current = true;
            ed.executeEdits("fix", [{ range: { startLineNumber: s.lineNumber, startColumn: s.column, endLineNumber: e.lineNumber, endColumn: e.column }, text: d.fix.replace, forceMoveMarkers: true }]);
            ed.pushUndoStop();
            applying.current = false;
            onChangeRef.current(ed.getValue());
        } else onChangeRef.current(value.slice(0, d.fix.start) + d.fix.replace + value.slice(d.fix.end));
        clearStops();
        toast.success(d.fix.label);
    };

    const placementSnippets = useMemo(() => SNIPPETS.filter((s) => {
        if (s.needs === "row" && ctx.placement !== "row") return false;
        if (s.needs === "link" && ctx.placement !== "link") return false;
        return true;
    }), [ctx.placement]);

    const snippetGroups = useMemo(() => {
        const counts = new Map<string, number>();
        for (const s of placementSnippets) {
            if (!(match(s.label) || match(s.hint) || match(s.group))) continue;
            counts.set(s.group, (counts.get(s.group) ?? 0) + 1);
        }
        return [...counts.entries()]
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"))
            .map(([key, count]) => ({ key, count }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [placementSnippets, rq]);

    const groupTotal = useMemo(() => snippetGroups.reduce((n, g) => n + g.count, 0), [snippetGroups]);

    const snippets = useMemo(() => placementSnippets.filter((s) => {
        if (snippetGroup !== "all" && s.group !== snippetGroup) return false;
        return match(s.label) || match(s.hint) || match(s.group);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [placementSnippets, snippetGroup, rq]);

    useEffect(() => {
        if (snippetGroup === "all") return;
        if (!snippetGroups.some((g) => g.key === snippetGroup)) setSnippetGroup("all");
    }, [snippetGroups, snippetGroup]);

    const funcs = useMemo(() => FUNCTIONS.filter((f) =>
        (fnCat === "all" || f.category === fnCat) && (match(f.name) || match(f.detail))), [fnCat, rq]);
    const wizDoc = findFn(wizFn);
    const wizSkeleton = QUERY_SKELETONS[low(wizFn)];
    const wizText = useMemo(() => {
        if (wizSkeleton) return parseTemplate(wizSkeleton.body).text;
        if (!wizDoc) return "";
        const args = wizDoc.args.map((a, i) => {
            const v = wizArgs[i] ?? "";
            if (!v) return a.optional ? "" : `<${a.name}>`;
            if (a.kind === "string" || a.kind === "domain") return `'${v}'`;
            if (a.kind === "entity" || a.kind === "linkage" || a.kind === "alias") return v.startsWith("@") ? v : `@${v}`;
            return v;
        }).filter(Boolean);
        return `${wizDoc.name}(${args.join(", ")})`;
    }, [wizDoc, wizArgs, wizSkeleton]);

    const buildText = useMemo(() => rows
        .filter((r) => r.field && (r.val || r.op.startsWith("IS")))
        .map((r, i) => {
            const left = r.field.startsWith("@") ? r.field : `${aliasPrefix}.${r.field}`;
            const numeric = /^-?\d+(\.\d+)?$/.test(r.val);
            const right = r.op === "IN" ? `(${r.val.split(",").map((v) => numeric ? v.trim() : `'${v.trim()}'`).join(", ")})` : numeric ? r.val : `'${r.val}'`;
            const body = r.op.startsWith("IS") ? `${left} ${r.op}` : r.op === "IN" ? `${left} IN ${right}` : r.op === "CONTAINS" ? `CONTAINS(${left}, ${right})` : `${left} ${r.op} ${right}`;
            return i === 0 ? body : `${r.join} ${body}`;
        }).join("\n"), [rows, aliasPrefix]);

    const chainDom = ctx.catalog?.domains.get(low(chainDomain || (ctx.currentDomain ?? "")));
    const chainEntities = useMemo(() => [...(chainDom?.entities.values() ?? [])], [chainDom]);
    const chainLinkages = useMemo(() => [...(chainDom?.linkages.values() ?? [])], [chainDom]);
    // Связи всех доменов каталога — для ручных звеньев (кросс-доменные цепочки).
    const allLinkages = useMemo(() => {
        const out: Array<{ id: string; name: string; side1?: string; side2?: string; domain: string }> = [];
        for (const d of ctx.catalog?.domains.values() ?? [])
            for (const l of d.linkages.values()) out.push({ id: l.id, name: l.name, side1: l.side1, side2: l.side2, domain: d.id });
        return out;
    }, [ctx.catalog]);
    const allEntities = useMemo(() => {
        const out: Array<{ id: string; name: string; domain: string }> = [];
        for (const d of ctx.catalog?.domains.values() ?? [])
            for (const e of d.entities.values()) out.push({ id: e.id, name: e.name, domain: d.id });
        return out;
    }, [ctx.catalog]);
    const findLinkage = (id: string) =>
        allLinkages.find((l) => l.id === id && l.domain === (chainDomain || ctx.currentDomain)) ??
        allLinkages.find((l) => l.id === id);
    // Сохраняем регистр идентификатора сущности (localPart приводит к lower-case).
    const rawLocal = (ref: unknown): string => {
        const s = String(ref ?? "");
        return s.includes("/") ? s.slice(s.indexOf("/") + 1) : s;
    };
    const domainPart = (ref: unknown): string => {
        const s = String(ref ?? "");
        return s.includes("/") ? s.slice(0, s.indexOf("/")) : "";
    };
    const hopLinkages = (from: string) => allLinkages.filter((l) => !from || localPart(l.side1) === localPart(from) || localPart(l.side2) === localPart(from));
    const autoSide = (id: string, from: string): 1 | 2 => {
        const l = findLinkage(id);
        return l && localPart(l.side1) === localPart(from) ? 1 : 2;
    };
    const otherSide = (id: string, side: 1 | 2) => {
        const l = findLinkage(id);
        return side === 1 ? (l?.side2 ?? "") : (l?.side1 ?? "");
    };
    const chainText = useMemo(() => {
        if (!chainSource || !hops.length) return "";
        const dom = chainDomain || ctx.currentDomain || "current";
        const domRef = (dm: string) => `'${dm === ctx.currentDomain ? "current" : dm}'`;
        const d = domRef(dom);
        const last = `t${hops.length}`;
        // Элементы списка SELECT (проекция, FROM, JOIN…) разделяются запятыми;
        // WHERE — отдельная клауза без запятой (SQL-подобный синтаксис RQL).
        const selectItems = [chainProjection === "array_agg" ? `array_agg(@${last}.id)` : `@${last}.id`, `FROM(${d}, @${chainSource}, @s)`];
        let prev = "s";
        hops.forEach((h, i) => {
            if (!h.linkage) return;
            const la = `l${i + 1}`; const ta = `t${i + 1}`;
            const otherFqid = otherSide(h.linkage, h.side);
            const target = h.target || rawLocal(otherFqid);
            // Домен связи и целевой сущности — из самой связи/стороны (кросс-доменные).
            const linkDom = findLinkage(h.linkage)?.domain ?? dom;
            const targetDom = domainPart(otherFqid) || linkDom;
            selectItems.push(`JOIN(${domRef(linkDom)}, @${h.linkage}, @${la}, on(eq(@${la}.side${h.side}, @${prev}.id)))`);
            if (target) selectItems.push(`JOIN(${domRef(targetDom)}, @${target}, @${ta}, on(eq(@${ta}.id, @${la}.side${h.side === 1 ? 2 : 1})))`);
            prev = target ? ta : la;
        });
        const where = chainWhere ? `\nWHERE @s.id = @doc.id` : "";
        return `SELECT ${selectItems.join(",\n")}${where}`;
    }, [chainSource, hops, chainDomain, chainProjection, chainWhere, ctx.currentDomain, allLinkages]);

    const addHop = () => {
        const from = hops.length ? (hops[hops.length - 1].target || rawLocal(otherSide(hops[hops.length - 1].linkage, hops[hops.length - 1].side))) : chainSource;
        const first = hopLinkages(from)[0];
        const side = first ? autoSide(first.id, from) : 1;
        setHops((p) => [...p, { id: hopId.current++, linkage: first?.id ?? "", target: first ? rawLocal(otherSide(first.id, side)) : "", side }]);
    };

    // ---- Подбор пути A→B по связям домена ----
    interface PathHop { linkage: string; side: 1 | 2; from: string; to: string }
    const foundPaths = useMemo<PathHop[][]>(() => {
        if (chainMode !== "path" || !chainSource || !pathTarget || low(chainSource) === low(pathTarget)) return [];
        // Ключи — lower-case для сопоставления, значения — оригинальный регистр.
        const rawByLower = new Map<string, string>();
        for (const e of chainEntities) rawByLower.set(low(e.id), e.id);
        const adj = new Map<string, Array<{ linkage: string; side: 1 | 2; toKey: string; toRaw: string }>>();
        for (const l of chainLinkages) {
            const a = localPart(l.side1), b = localPart(l.side2);
            const aRaw = rawLocal(l.side1), bRaw = rawLocal(l.side2);
            if (!a || !b || a === b) continue;
            if (!rawByLower.has(a)) rawByLower.set(a, aRaw);
            if (!rawByLower.has(b)) rawByLower.set(b, bRaw);
            if (!adj.has(a)) adj.set(a, []);
            if (!adj.has(b)) adj.set(b, []);
            adj.get(a)!.push({ linkage: l.id, side: 1, toKey: b, toRaw: bRaw });
            adj.get(b)!.push({ linkage: l.id, side: 2, toKey: a, toRaw: aRaw });
        }
        const startKey = low(chainSource), targetKey = low(pathTarget);
        const out: PathHop[][] = [];
        const visited = new Set<string>([startKey]);
        const path: PathHop[] = [];
        const dfs = (nodeKey: string, depth: number) => {
            if (out.length >= 6) return;
            if (nodeKey === targetKey) { out.push(path.slice()); return; }
            if (depth >= pathDepth) return;
            for (const e of adj.get(nodeKey) ?? []) {
                if (visited.has(e.toKey)) continue;
                visited.add(e.toKey);
                path.push({ linkage: e.linkage, side: e.side, from: rawByLower.get(nodeKey) ?? nodeKey, to: e.toRaw });
                dfs(e.toKey, depth + 1);
                path.pop(); visited.delete(e.toKey);
                if (out.length >= 6) return;
            }
        };
        dfs(startKey, 0);
        out.sort((a, b) => a.length - b.length);
        return out;
    }, [chainMode, chainSource, pathTarget, pathDepth, chainLinkages, chainEntities]);

    const applyPath = (p: PathHop[]) => {
        setHops(p.map((h) => ({ id: hopId.current++, linkage: h.linkage, side: h.side, target: h.to })));
        setChainMode("manual");
    };

    const RAIL: Array<{ key: RailTab; label: string; glyph: string; hint: string }> = [
        { key: "fields", label: "Поля", glyph: "▦", hint: "Атрибуты и алиасы — вставить в позицию курсора" },
        { key: "build", label: "Сборка", glyph: "⚙", hint: "Собрать условие, цепочку связей или вызов функции" },
        { key: "library", label: "Шаблоны", glyph: "❖", hint: "Готовые выражения с параметрами" },
        { key: "scope", label: "Область", glyph: "◈", hint: "Источники запроса и их атрибуты" },
        { key: "syntax", label: "Синтаксис", glyph: "≡", hint: "Шпаргалка: операторы, функции, алиасы, ключевые слова" },
        { key: "history", label: "История", glyph: "↺", hint: "Недавние и избранные выражения" },
    ];

    return (
        <div className={cx("rs", expanded && "rs--expanded")}
            data-theme={prefs.theme} data-stops={stopInfo ? "1" : undefined}>
            <div className="rs-top">
                <span className="rs-top__mark"><Icon name="sigma" /></span>
                <b className="rs-top__title">{title}</b>
                <span className={cx("rs-shape", shapeMismatch && "rs-shape--bad")}>
                    {SHAPE_LABEL[analysis.shape]}{shapeMismatch ? " ⚠" : ""}
                </span>
                <span className={cx("rs-state", errors.length ? "rs-state--err" : warns.length ? "rs-state--warn" : "rs-state--ok")}>
                    {errors.length ? `${errors.length} ошибок` : warns.length ? `${warns.length} замечаний` : "корректно"}
                </span>
                <div className="rs-top__spacer" />
                <div className="rs-top__group">
                    <button className="rs-tool" onClick={() => patch({ font: Math.max(12, prefs.font - 1) })} title="Мельче">A−</button>
                    <button className="rs-tool" onClick={() => patch({ font: Math.min(20, prefs.font + 1) })} title="Крупнее">A+</button>
                    <button className={cx("rs-tool", prefs.wrap && "on")} onClick={() => patch({ wrap: !prefs.wrap })} title="Перенос строк">↵</button>
                    <button className={cx("rs-tool", prefs.theme === "light" && "on")} onClick={() => patch({ theme: prefs.theme === "dark" ? "light" : "dark" })} title="Тема">{prefs.theme === "dark" ? "☾" : "☀"}</button>
                </div>
                <span className="rs-top__sep" />
                <div className="rs-top__group">
                    <button className="rs-tool" onClick={() => replaceAll(formatRql(value))} title="Форматировать (Ctrl+Enter)">⌁</button>
                    {!hideWindowButtons && <button className="rs-tool" onClick={async () => { const ok = await copyText(value); toast[ok ? "success" : "error"](ok ? "Скопировано" : "Не удалось"); }} title="Копировать">⧉</button>}
                    <button className="rs-tool rs-tool--danger" onClick={() => replaceAll("")} title="Очистить">∅</button>
                </div>
                {(onExpand || (onClose && !hideWindowButtons)) && <span className="rs-top__sep" />}
                <div className="rs-top__group">
                    {onExpand && (
                        <button className={cx("rs-tool", "rs-tool--wide", expanded && "on")} onClick={onExpand}
                            title={expanded ? "Вернуть редактор во вкладку" : "Открыть в отдельном окне — больше места"}>
                            {expanded ? "⤡" : "⤢"}
                        </button>
                    )}
                    {onClose && !hideWindowButtons && <button className="rs-tool" onClick={onClose} title="Закрыть">×</button>}
                </div>
            </div>

            {stopInfo && (
                <div className="rs-stops">
                    <span className="rs-stops__badge">Параметр {stopInfo.active} / {stopInfo.total}</span>
                    {stopInfo.mirrors > 1 && <span className="rs-stops__mirror">зеркал: {stopInfo.mirrors}</span>}
                    <div className="rs-top__spacer" />
                    <button className="rs-mini" onClick={() => stepStop(-1)} disabled={stopInfo.active <= 1}>← Назад</button>
                    <button className="rs-mini rs-mini--go" onClick={() => stepStop(1)}>Далее →</button>
                    <button className="rs-mini" onClick={clearStops}>Готово</button>
                </div>
            )}

            <div className="rs-main">
                <div className="rs-editorcol">
                    <div className="rs-editor">
                        {monaco ? <div ref={hostRef} className="rs-host" />
                            : <textarea ref={taRef} className="rs-fallback" value={value} spellCheck={false}
                                style={{ fontSize: prefs.font, lineHeight: 1.65, whiteSpace: prefs.wrap ? "pre-wrap" : "pre" }}
                                placeholder={`${aliasPrefix}.status = 'NEW'`} onChange={(e) => onChange(e.target.value)} />}
                        {!monaco && <div className="rs-loading">Загрузка редактора…</div>}
                    </div>

                    <div className="rs-foot">
                        <button className={cx("rs-foot__btn", showDiags && "on")} onClick={() => setShowDiags((v) => !v)} disabled={!analysis.diags.length}>
                            {analysis.diags.length ? `${analysis.diags.length} замечаний` : "Замечаний нет"}
                        </button>
                        <button className="rs-foot__btn rs-foot__btn--hint" onClick={fireSuggest}>
                            {hints.items.length ? `${hints.items.length} подсказок` : "Подсказки"}<span>Shift+Esc</span>
                        </button>
                        <div className="rs-top__spacer" />
                        <span className="rs-foot__meta">{value.length} симв · глубина {analysis.depth}</span>
                    </div>

                    {showDiags && analysis.diags.length > 0 && (
                        <div className="rs-pop rs-scroll">
                            <div className="rs-pop__head"><b>Замечания</b><button className="rs-mini" onClick={() => setShowDiags(false)}>Закрыть</button></div>
                            {analysis.diags.map((d, i) => (
                                <div key={i} className={cx("rs-diag", `rs-diag--${d.severity}`)}>
                                    <span>{d.severity === "error" ? "✕" : d.severity === "warning" ? "⚠" : "i"}</span>
                                    <button className="rs-diag__msg" onClick={() => jumpTo(d.start, d.end)}>{d.message}</button>
                                    {d.fix && <button className="rs-mini rs-mini--go" onClick={() => applyFix(d)}>{d.fix.label}</button>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <aside className="rs-rail">
                    <div className="rs-rail__nav">
                        <select
                            className="rs-rail__select"
                            value={rail}
                            onChange={(e) => setRail(e.target.value as RailTab)}
                            title="Раздел правой панели"
                        >
                            {RAIL.map((t) => (
                                <option key={t.key} value={t.key}>
                                    {t.glyph} {t.label}{t.key === "scope" && bindings.length > 0 ? ` (${bindings.length})` : ""}
                                </option>
                            ))}
                        </select>
                        <span className="rs-rail__hint">{RAIL.find((t) => t.key === rail)?.hint}</span>
                    </div>

                    <div className="rs-rail__search">
                        <input value={railQuery} onChange={(e) => setRailQuery(e.target.value)} placeholder="Фильтр по названию…" />
                        {railQuery && <button onClick={() => setRailQuery("")} aria-label="Сбросить">×</button>}
                    </div>

                    <div className="rs-rail__body rs-scroll">
                        {rail === "fields" && (
                            <div className="rs-sec">
                                <div className="rs-sec__head">
                                    <b>{ctx.ruleEntity ?? "Сущность правила"}</b>
                                    <span>{scopeAttrs.length} атрибутов · вставка по клику</span>
                                </div>
                                {scopeAttrs.filter((a) => match(a.id) || (!!a.name && match(a.name))).map((a) => (
                                    <button key={a.id} className="rs-card" onClick={() => insertText(`${aliasPrefix}.${a.id}`)}>
                                        <code className="rs-card__token">{aliasPrefix}.{a.id}</code>
                                        <span className="rs-card__type">{a.dataType}{a.name && low(a.name) !== low(a.id) ? ` · ${a.name}` : ""}</span>
                                        <span className="rs-card__go">Вставить</span>
                                    </button>
                                ))}
                                {SYS_ATTRS.filter((a) => match(a.id)).length > 0 && (
                                    <>
                                        <div className="rs-sec__head"><b>Системные атрибуты</b><span>всегда доступны у @doc</span></div>
                                        {SYS_ATTRS.filter((a) => match(a.id)).map((a) => (
                                            <button key={a.id} className="rs-card" onClick={() => insertText(`${aliasPrefix}.${a.id}`)}>
                                                <code className="rs-card__token">{aliasPrefix}.{a.id}</code>
                                                <span className="rs-card__type">{a.dataType}</span>
                                                <span className="rs-card__go">Вставить</span>
                                            </button>
                                        ))}
                                    </>
                                )}
                                {ctx.candidateAttrs && ctx.candidateAttrs.length > 0 && (
                                    <>
                                        <div className="rs-sec__head"><b>Справочник · {ctx.candidateEntity}</b><span>атрибуты выбираемых объектов</span></div>
                                        {ctx.candidateAttrs.filter((a) => match(a.id) || (!!a.name && match(a.name))).map((a) => (
                                            <button key={a.id} className="rs-card rs-card--cand" onClick={() => insertText(`@item.${a.id}`)}>
                                                <code className="rs-card__token">@item.{a.id}</code>
                                                <span className="rs-card__type">{a.dataType}{a.name && low(a.name) !== low(a.id) ? ` · ${a.name}` : ""}</span>
                                                <span className="rs-card__go">Вставить</span>
                                            </button>
                                        ))}
                                    </>
                                )}
                                <div className="rs-sec__head"><b>Системные алиасы</b><span>контекст выполнения</span></div>
                                {ALIASES.filter((a) => match(a.name) || match(a.detail)).map((a) => (
                                    <button key={a.name} className="rs-card rs-card--alias" onClick={() => insertText(a.name)}>
                                        <code className="rs-card__token">{a.name}</code>
                                        <span className="rs-card__desc">{a.detail}</span>
                                        <span className="rs-card__go">Вставить</span>
                                    </button>
                                ))}
                            </div>
                        )}

                        {rail === "build" && (
                            <div className="rs-sec">
                                <div className="rs-modes">
                                    {([["condition", "Условие"], ["chain", "Цепочка"], ["function", "Функция"]] as Array<[BuildMode, string]>).map(([k, l]) => (
                                        <button key={k} className={cx("rs-mode", buildMode === k && "on")} onClick={() => setBuildMode(k)}>{l}</button>
                                    ))}
                                </div>

                                {buildMode === "condition" && (
                                    <>
                                        <div className="rs-sec__head"><b>Условие по полям</b><span>сравнения через И / ИЛИ</span></div>
                                        {rows.map((r, i) => (
                                            <div key={r.id} className="rs-step">
                                                <div className="rs-step__num">{i === 0 ? "где" : (
                                                    <span className="rs-join">
                                                        {(["AND", "OR"] as const).map((j) => (
                                                            <button key={j} className={cx("rs-join__btn", r.join === j && "on")}
                                                                onClick={() => setRows((p) => p.map((x) => x.id === r.id ? { ...x, join: j } : x))}>
                                                                {j === "AND" ? "И" : "ИЛИ"}
                                                            </button>
                                                        ))}
                                                    </span>
                                                )}</div>
                                                <Combobox placeholder="Поле…" value={r.field}
                                                    options={[...scopeAttrs.map((a) => ({ value: a.id, label: a.id, hint: a.dataType })), { value: "@CurrentUser.id", label: "@CurrentUser.id" }]}
                                                    onChange={(field) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, field } : x))} />
                                                <div className="rs-step__pair">
                                                    <Combobox placeholder="Оператор" value={r.op}
                                                        options={["=", "!=", ">", ">=", "<", "<=", "IN", "CONTAINS", "IS NULL", "IS NOT NULL"].map((o) => ({ value: o, label: o }))}
                                                        onChange={(op) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, op } : x))} />
                                                    {!r.op.startsWith("IS") && (
                                                        <input className="rs-inp" value={r.val} placeholder={r.op === "IN" ? "a, b" : "Значение"}
                                                            onChange={(e) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, val: e.target.value } : x))} />
                                                    )}
                                                    <button className="rs-x" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))} aria-label="Убрать">×</button>
                                                </div>
                                            </div>
                                        ))}
                                        <button className="rs-add" onClick={() => setRows((p) => [...p, { id: rowId.current++, field: "", op: "=", val: "", join: "AND" }])}>＋ Добавить условие</button>
                                        <pre className="rs-out">{buildText || "Выберите поле и значение"}</pre>
                                        <div className="rs-acts">
                                            <button className="rs-primary" disabled={!buildText} onClick={() => insertText(buildText)}>Вставить</button>
                                            <button className="rs-mini" disabled={!buildText} onClick={() => replaceAll(buildText)}>Заменить всё</button>
                                        </div>
                                        <div className="rs-sec__head"><b>Операторы</b></div>
                                        <div className="rs-ops">
                                            {OPERATORS.map((o) => <button key={o.op} className="rs-op" title={o.detail} onClick={() => insertText(` ${o.op} `)}>{o.op}</button>)}
                                        </div>
                                    </>
                                )}

                                {buildMode === "chain" && (
                                    <>
                                        <div className="rs-sec__head"><b>Цепочка связей</b><span>FROM → JOIN → WHERE со сторонами</span></div>
                                        <div className="rs-modes">
                                            <button className={cx("rs-mode", chainMode === "manual" && "on")} onClick={() => setChainMode("manual")}>Вручную</button>
                                            <button className={cx("rs-mode", chainMode === "path" && "on")} onClick={() => setChainMode("path")}>Подобрать путь A→B</button>
                                        </div>
                                        <label className="rs-lab"><span>Домен</span>
                                            <Combobox placeholder="Домен…" value={chainDomain || ctx.currentDomain || ""}
                                                options={(ctx.catalog?.list ?? []).map((d) => ({ value: d.id, label: d.id, hint: d.loaded ? undefined : "нет кэша" }))}
                                                onChange={(v) => { setChainDomain(v); setChainSource(""); setHops([]); }} />
                                        </label>
                                        <label className="rs-lab"><span>Исходная сущность</span>
                                            <Combobox placeholder="Выберите…" value={chainSource}
                                                options={chainEntities.map((e) => ({ value: e.id, label: e.id }))}
                                                onChange={(v) => { setChainSource(v); setHops([]); }} />
                                        </label>
                                        <label className="rs-lab"><span>Что вернуть</span>
                                            <Combobox placeholder="Проекция" value={chainProjection}
                                                options={[{ value: "array_agg", label: "Набор значений — array_agg" }, { value: "plain", label: "Одно поле" }]}
                                                onChange={(v) => setChainProjection(v)} />
                                        </label>
                                        {chainMode === "manual" && (<>
                                        {hops.length > 0 && (
                                            <div className="rs-flow">
                                                <span className="rs-flow__node rs-flow__node--src">{chainSource || "…"}</span>
                                                {hops.map((h, i) => (
                                                    <Fragment key={h.id}>
                                                        <span className="rs-flow__edge" title={`связь ${h.linkage || "…"}, сторона ${h.side}`}>→{h.linkage || "?"}→</span>
                                                        <span className="rs-flow__node">{h.target || rawLocal(otherSide(h.linkage, h.side)) || "…"}</span>
                                                    </Fragment>
                                                ))}
                                            </div>
                                        )}
                                        {hops.map((h, i) => {
                                            const from = i === 0 ? chainSource : (hops[i - 1].target || rawLocal(otherSide(hops[i - 1].linkage, hops[i - 1].side)));
                                            const lk = findLinkage(h.linkage);
                                            return (
                                                <div key={h.id} className="rs-hop">
                                                    <div className="rs-hop__head">
                                                        <b>Звено {i + 1}</b>
                                                        <em>{from || "…"} → {h.target || rawLocal(otherSide(h.linkage, h.side)) || "…"}</em>
                                                        <button className="rs-x" title="Убрать звено" onClick={() => setHops((p) => p.filter((x) => x.id !== h.id))}>×</button>
                                                    </div>
                                                    <Combobox
                                                        placeholder="Связь…"
                                                        value={h.linkage}
                                                        options={hopLinkages(from).map((l) => ({ value: l.id, label: l.id, hint: `${l.domain} · ${rawLocal(l.side1)} ↔ ${rawLocal(l.side2)}` }))}
                                                        onChange={(linkage) => {
                                                            const side = autoSide(linkage, from);
                                                            setHops((p) => p.map((x) => x.id === h.id ? { ...x, linkage, side, target: rawLocal(otherSide(linkage, side)) } : x));
                                                        }}
                                                    />
                                                    <div className="rs-hop__dir">
                                                        <button className="rs-mode on" title="Направление перехода по связи"
                                                            onClick={() => setHops((p) => p.map((x) => x.id === h.id ? { ...x, side: x.side === 1 ? 2 : 1, target: rawLocal(otherSide(x.linkage, x.side === 1 ? 2 : 1)) } : x))}>
                                                            {lk ? `${rawLocal(h.side === 1 ? lk.side1 : lk.side2)} → ${rawLocal(h.side === 1 ? lk.side2 : lk.side1)}` : `сторона ${h.side}`} ⇄
                                                        </button>
                                                    </div>
                                                    <Combobox
                                                        placeholder="Целевая сущность…"
                                                        value={h.target}
                                                        options={allEntities.map((en) => ({ value: en.id, label: en.id, hint: en.domain }))}
                                                        onChange={(target) => setHops((p) => p.map((x) => x.id === h.id ? { ...x, target } : x))}
                                                    />
                                                </div>
                                            );
                                        })}
                                        <button className="rs-add" disabled={!chainSource} onClick={addHop}>＋ Добавить звено</button>
                                        </>)}

                                        {chainMode === "path" && (
                                            <div className="rs-path">
                                                <label className="rs-lab"><span>Конечная сущность (B)</span>
                                                    <Combobox placeholder="Выберите…" value={pathTarget}
                                                        options={chainEntities.map((e) => ({ value: e.id, label: e.id }))}
                                                        onChange={(v) => setPathTarget(v)} />
                                                </label>
                                                <label className="rs-lab"><span>Макс. звеньев</span>
                                                    <Combobox placeholder="Глубина" value={String(pathDepth)}
                                                        options={[2, 3, 4, 5, 6].map((d) => ({ value: String(d), label: String(d) }))}
                                                        onChange={(v) => setPathDepth(Number(v))} />
                                                </label>
                                                {!chainSource && <p className="rs-empty">Выберите исходную сущность (A) выше.</p>}
                                                {chainSource && pathTarget && foundPaths.length === 0 && (
                                                    <p className="rs-empty">Путь не найден (до {pathDepth} звеньев). Увеличьте глубину или проверьте связи.</p>
                                                )}
                                                {foundPaths.map((p, i) => (
                                                    <div key={i} className="rs-path__item">
                                                        <div className="rs-path__flow">
                                                            <span className="rs-path__node">{chainSource}</span>
                                                            {p.map((h, j) => (
                                                                <Fragment key={j}>
                                                                    <span className="rs-path__edge" title={`связь ${h.linkage}, сторона ${h.side}`}>→{h.linkage}→</span>
                                                                    <span className="rs-path__node">{h.to}</span>
                                                                </Fragment>
                                                            ))}
                                                        </div>
                                                        <div className="rs-path__meta">{p.length} звеньев · кратчайший {i === 0 ? "✓" : ""}</div>
                                                        <button className="rs-primary rs-primary--sm" onClick={() => applyPath(p)}>Собрать этот путь</button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                        <label className="rs-check"><input type="checkbox" checked={chainWhere} onChange={(e) => setChainWhere(e.target.checked)} /><span>WHERE @s.id = @doc.id</span></label>
                                        <pre className="rs-out rs-out--tall">{chainText || "Выберите сущность и добавьте звено"}</pre>
                                        <div className="rs-acts">
                                            <button className="rs-primary" disabled={!chainText} onClick={() => insertText(chainText)}>Вставить</button>
                                            <button className="rs-mini" disabled={!chainText} onClick={() => replaceAll(chainText)}>Заменить всё</button>
                                        </div>
                                    </>
                                )}

                                {buildMode === "function" && (
                                    <>
                                        <div className="rs-modes rs-modes--wrap">
                                            <button className={cx("rs-mode", fnCat === "all" && "on")} onClick={() => setFnCat("all")}>Все</button>
                                            {(Object.keys(FN_CATEGORY_LABEL) as FnCategory[]).map((c) => (
                                                <button key={c} className={cx("rs-mode", fnCat === c && "on")} onClick={() => setFnCat(c)}>{FN_CATEGORY_LABEL[c]}</button>
                                            ))}
                                        </div>
                                        <div className="rs-fnlist rs-scroll">
                                            {funcs.map((f) => (
                                                <button key={f.name} className={cx("rs-card", wizFn === f.name && "on")} onClick={() => { setWizFn(f.name); setWizArgs([]); }}>
                                                    <code className="rs-card__token">{f.name}</code>
                                                    {QUERY_SKELETONS[low(f.name)] && <span className="rs-card__badge">каркас</span>}
                                                    <span className="rs-card__desc">{f.detail}</span>
                                                </button>
                                            ))}
                                        </div>
                                        {wizDoc && (
                                            <div className="rs-wiz">
                                                <div className="rs-sec__head"><b>{wizDoc.name}</b><span>{wizSkeleton ? wizSkeleton.hint : wizDoc.signature}</span></div>
                                                {!wizSkeleton && wizDoc.args.map((a, i) => {
                                                    const set = (v: string) => setWizArgs((p) => { const n = [...p]; n[i] = v; return n; });
                                                    const opts = a.kind === "domain" ? ["current", ...ctx.domains]
                                                        : a.kind === "entity" ? ctx.entities : a.kind === "linkage" ? ctx.linkages
                                                            : a.kind === "type" ? CAST_TYPES : a.name === "unit" ? DATE_UNITS
                                                                : a.name === "part" ? DATE_PARTS : a.name === "bounds" ? RANGE_BOUNDS : null;
                                                    return (
                                                        <label key={a.name} className="rs-lab">
                                                            <span>{a.name}{a.optional ? " · необязательно" : ""}</span>
                                                            {opts ? (
                                                                <Combobox placeholder="Выберите…" value={wizArgs[i] ?? ""}
                                                                    options={opts.map((o) => ({ value: o, label: o }))}
                                                                    onChange={(v) => set(v)} />
                                                            ) : (
                                                                <input className="rs-inp" value={wizArgs[i] ?? ""} placeholder={a.kind === "string" ? "текст" : a.kind === "number" ? "0" : `${aliasPrefix}.поле`} onChange={(e) => set(e.target.value)} />
                                                            )}
                                                        </label>
                                                    );
                                                })}
                                                <pre className="rs-out">{wizText}</pre>
                                                <div className="rs-acts">
                                                    <button className="rs-primary" onClick={() => insertText(wizSkeleton ? wizSkeleton.body : wizText, !!wizSkeleton)}>Вставить</button>
                                                    <button className="rs-mini" onClick={() => replaceAll(wizSkeleton ? wizSkeleton.body : wizText, !!wizSkeleton)}>Заменить всё</button>
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        )}

                        {rail === "library" && (
                            <div className="rs-sec">
                                <div className="rs-groups rs-scroll" role="group" aria-label="Группа шаблонов">
                                    <button className={cx("rs-group", snippetGroup === "all" && "on")}
                                        onClick={() => setSnippetGroup("all")} title="Все группы">
                                        Все<i>{groupTotal}</i>
                                    </button>
                                    {snippetGroups.map((g) => (
                                        <button key={g.key}
                                            className={cx("rs-group", snippetGroup === g.key && "on")}
                                            onClick={() => setSnippetGroup(snippetGroup === g.key ? "all" : g.key)}
                                            title={`${g.key} · ${g.count} шаблонов`}>
                                            {g.key}<i>{g.count}</i>
                                        </button>
                                    ))}
                                </div>

                                <div className="rs-sec__head">
                                    <b>{snippetGroup === "all" ? "Готовые выражения" : snippetGroup}</b>
                                    <span>
                                        {snippets.length} шаблонов
                                        {snippetGroup !== "all" && groupTotal > 0 ? ` из ${groupTotal}` : ""} · Tab по параметрам
                                    </span>
                                </div>

                                {snippets.length === 0 && (
                                    <div className="rs-empty">
                                        Под фильтр ничего не подходит.
                                        <button className="rs-mini rs-mini--go" style={{ marginTop: 8 }}
                                            onClick={() => { setSnippetGroup("all"); setRailQuery(""); }}>
                                            Сбросить фильтры
                                        </button>
                                    </div>
                                )}

                                {snippets.map((s) => {
                                    const p = parseTemplate(s.body);
                                    return (
                                        <button key={s.id} className="rs-tpl" onClick={() => insertText(s.body, true)}>
                                            <span className="rs-tpl__top"><b>{s.label}</b><em>{s.group}</em></span>
                                            <span className="rs-tpl__hint">{s.hint}</span>
                                            <code className="rs-tpl__code">{p.text.split("\n")[0]}</code>
                                            {p.groups.length > 0 && <span className="rs-tpl__params">{p.groups.length} параметров</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {rail === "scope" && (
                            <div className="rs-sec">
                                <div className="rs-sec__head"><b>Источники запроса</b><span>{bindings.length} алиасов из from() / join()</span></div>
                                {bindings.length === 0 && (
                                    <p className="rs-empty">Источники не объявлены. Выражение работает с {aliasPrefix} и системными алиасами. Соберите цепочку на вкладке «Сборка».</p>
                                )}
                                {bindings.map((b) => (
                                    <div key={b.alias} className={cx("rs-src", !b.resolved && "rs-src--bad")}>
                                        <div className="rs-src__top">
                                            <code>@{b.alias}</code>
                                            <span className="rs-src__kind">{b.kind === "linkage" ? "связь" : b.kind === "cte" ? "CTE" : "сущность"}</span>
                                            <span className="rs-src__count">{b.resolved ? `${declaredAttrCount(b.attrs, b.kind)} атр.` : "?"}</span>
                                        </div>
                                        <div className="rs-src__name">{b.sourceId}</div>
                                        <div className="rs-src__dom">{low(b.domain) === low(ctx.currentDomain ?? "") ? "текущий домен" : b.domain}</div>
                                        {b.side1 && <div className="rs-src__sides">1 → {localPart(b.side1)} · 2 → {localPart(b.side2 ?? "")}</div>}
                                        <div className="rs-src__acts">
                                            <button className="rs-primary rs-primary--sm" onClick={() => insertText(`@${b.alias}.`)}>Вставить @{b.alias}.</button>
                                            <button className="rs-mini" onClick={() => jumpTo(b.declStart, b.declEnd)}>К объявлению</button>
                                        </div>
                                    </div>
                                ))}
                                {explanation.length > 0 && (
                                    <>
                                        <div className="rs-sec__head"><b>Разбор выражения</b></div>
                                        <ol className="rs-steps">{explanation.map((n, i) => <li key={i}>{n.text}</li>)}</ol>
                                    </>
                                )}
                            </div>
                        )}

                        {rail === "syntax" && (
                            <div className="rs-sec rs-syntax">
                                <div className="rs-sec__head"><b>Операторы</b><span>сравнение и логика</span></div>
                                <div className="rs-syntax__ops">
                                    {OPERATORS.filter((o) => match(o.op) || match(o.detail)).map((o) => (
                                        <button key={o.op} className="rs-syntax__op" title={o.detail} onClick={() => insertText(` ${o.op} `)}>
                                            <code>{o.op}</code><span>{o.detail}</span>
                                        </button>
                                    ))}
                                </div>

                                <div className="rs-sec__head"><b>Функции</b><span>{FUNCTIONS.length} · клик — вставить вызов</span></div>
                                {(Object.keys(FN_CATEGORY_LABEL) as FnCategory[]).map((cat) => {
                                    const fns = FUNCTIONS.filter((f) => f.category === cat && (match(f.name) || match(f.detail)));
                                    if (!fns.length) return null;
                                    return (
                                        <div key={cat} className="rs-syntax__cat">
                                            <div className="rs-syntax__catname">{FN_CATEGORY_LABEL[cat]}</div>
                                            {fns.map((f) => (
                                                <button key={f.name} className="rs-syntax__fn" title={`${f.signature}\n${f.detail}`}
                                                    onClick={() => insertText(QUERY_SKELETONS[low(f.name)] ? QUERY_SKELETONS[low(f.name)].body : `${f.name}(`, !!QUERY_SKELETONS[low(f.name)])}>
                                                    <code>{f.name}</code><span>{f.detail}</span>
                                                </button>
                                            ))}
                                        </div>
                                    );
                                })}

                                <div className="rs-sec__head"><b>Системные алиасы</b><span>контекст выполнения</span></div>
                                {ALIASES.filter((a) => match(a.name) || match(a.detail)).map((a) => (
                                    <button key={a.name} className="rs-syntax__fn" title={a.detail} onClick={() => insertText(a.name)}>
                                        <code>{a.name}</code><span>{a.detail}</span>
                                    </button>
                                ))}

                                <div className="rs-sec__head"><b>Ключевые слова</b></div>
                                <div className="rs-syntax__kws">
                                    {KEYWORDS.filter((k) => match(k)).map((k) => (
                                        <button key={k} className="rs-syntax__kw" onClick={() => insertText(`${k} `)}>{k}</button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {rail === "history" && (
                            <div className="rs-sec rs-hist">
                                <div className="rs-sec__head">
                                    <b>История</b>
                                    <span>{history.length} выражений</span>
                                </div>
                                <div className="rs-hist__acts">
                                    <button className="rs-mini rs-mini--go" disabled={value.trim().length < 3} onClick={() => pushHistory(value)}>＋ Сохранить текущее</button>
                                    <button className="rs-mini" disabled={!history.length} onClick={clearHist}>Очистить</button>
                                </div>
                                {history.length === 0 && (
                                    <p className="rs-empty">История пуста. Выражения сохраняются при «Заменить всё» и кнопкой выше. Отмечайте ★ избранные.</p>
                                )}
                                {[...history].sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || b.ts - a.ts)
                                    .filter((h) => match(h.expr))
                                    .map((h) => (
                                        <div key={h.expr} className={cx("rs-hist__item", h.fav && "rs-hist__item--fav")}>
                                            <pre className="rs-hist__expr">{h.expr}</pre>
                                            <div className="rs-hist__row">
                                                <button className={cx("rs-hist__fav", h.fav && "on")} title={h.fav ? "Убрать из избранного" : "В избранное"} onClick={() => toggleFav(h.expr)}>{h.fav ? "★" : "☆"}</button>
                                                <span className="rs-hist__date">{new Date(h.ts).toLocaleDateString()}</span>
                                                <div className="rs-top__spacer" />
                                                <button className="rs-mini rs-mini--go" onClick={() => replaceAll(h.expr)}>Загрузить</button>
                                                <button className="rs-mini" onClick={() => insertText(h.expr)}>Вставить</button>
                                                <button className="rs-x" title="Удалить" onClick={() => removeHist(h.expr)}>×</button>
                                            </div>
                                        </div>
                                    ))}
                            </div>
                        )}
                    </div>
                </aside>
            </div>
        </div>
    );
};
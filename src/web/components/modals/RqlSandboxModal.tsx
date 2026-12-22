import React, { useEffect, useMemo, useRef, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { RqlStudio } from "../domain-constructor/sections/dataRules/RqlStudio";
import { buildDomainCatalog } from "../domain-constructor/sections/dataRules/rql-scope";
import type { RqlContextInfo } from "../domain-constructor/sections/dataRules/rql-analyzer";
import type { EntityRecord } from "../../../shared/model-types";
import { copyToClipboard } from "./analysis-ui";

type SandboxContext = "condition" | "constraint" | "expression" | "free";

const CONTEXT_LABEL: Record<SandboxContext, string> = {
    condition: "Условие (condition)",
    constraint: "Ограничение (constraint)",
    expression: "Выражение (expression)",
    free: "Свободный",
};

const CONTEXT_EXPECT: Record<SandboxContext, "condition" | "set" | "value" | undefined> = {
    condition: "condition",
    constraint: "condition",
    expression: "set",
    free: undefined,
};

const CONTEXT_HINT =
    "Контекст задаёт ожидаемую форму выражения:\n" +
    "• Условие (condition) — должно возвращать true/false (правила hidden/readonly/required).\n" +
    "• Ограничение (constraint) — условие фильтрации допустимых значений (true/false).\n" +
    "• Выражение (expression) — набор значений (effect allowed) или значение (default).\n" +
    "• Свободный — без проверки формы, произвольный RQL.";

const CONTEXT_DESC: Record<SandboxContext, string> = {
    condition: "возвращает true / false",
    constraint: "фильтр допустимых значений",
    expression: "набор значений или значение",
    free: "без проверки формы",
};

/** Пикер контекста в том же двухстрочном дизайне. */
function ContextPicker({ value, onChange }: { value: SandboxContext; onChange: (c: SandboxContext) => void }) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const wrapRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const keys = Object.keys(CONTEXT_LABEL) as SandboxContext[];
    const idx = keys.indexOf(value);

    useEffect(() => {
        if (!open) return;
        const onDown = (ev: MouseEvent) => { if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false); };
        document.addEventListener("mousedown", onDown, true);
        return () => document.removeEventListener("mousedown", onDown, true);
    }, [open]);

    const pick = (c: SandboxContext) => { onChange(c); setOpen(false); };

    return (
        <div className="rqlsb-picker" ref={wrapRef}>
            {!open ? (
                <button type="button" className="rqlsb-picker__value rqlsb-picker__value--two" onClick={() => { setOpen(true); setActive(idx); setTimeout(() => inputRef.current?.focus(), 0); }}>
                    <b>{CONTEXT_LABEL[value]}</b>
                    <span>{CONTEXT_DESC[value]}</span>
                </button>
            ) : (
                <input
                    ref={inputRef}
                    className="rqlsb-picker__input"
                    placeholder="Контекст…"
                    value=""
                    autoFocus
                    readOnly
                    onFocus={() => setOpen(true)}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, keys.length - 1)); }
                        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
                        else if (e.key === "Enter") { e.preventDefault(); pick(keys[active]); }
                        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); }
                    }}
                />
            )}
            {open && (
                <div className="rqlsb-picker__list">
                    {keys.map((c, i) => (
                        <button key={c} type="button"
                            className={"rqlsb-picker__opt rqlsb-picker__opt--two" + (i === active ? " active" : "")}
                            onMouseDown={(ev) => ev.preventDefault()} onClick={() => pick(c)} onMouseEnter={() => setActive(i)}>
                            <b>{CONTEXT_LABEL[c]}</b>
                            <span className="rqlsb-picker__name">{CONTEXT_DESC[c]}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Searchable-пикер домена: двухстрочный (идентификатор / название), сортировка по id. */
function DomainPicker({
    domains, value, onChange,
}: {
    domains: Array<{ id: string; name?: string }>;
    value: string;
    onChange: (id: string) => void;
}) {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const wrapRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const selected = domains.find((d) => d.id === value) ?? null;

    const options = useMemo(() => {
        const ql = q.trim().toLowerCase();
        return domains
            .filter((d) => !ql || d.id.toLowerCase().includes(ql) || (d.name || "").toLowerCase().includes(ql))
            .sort((a, b) => a.id.localeCompare(b.id));
    }, [domains, q]);

    useEffect(() => setActive(0), [q]);
    useEffect(() => {
        if (!open) return;
        const onDown = (ev: MouseEvent) => { if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false); };
        document.addEventListener("mousedown", onDown, true);
        return () => document.removeEventListener("mousedown", onDown, true);
    }, [open]);

    const pick = (id: string) => { onChange(id); setQ(""); setOpen(false); };
    const items = useMemo(() => [{ id: "", name: "Все домены" }, ...options], [options]);

    return (
        <div className="rqlsb-picker" ref={wrapRef}>
            {selected && !open ? (
                <button type="button" className="rqlsb-picker__value rqlsb-picker__value--two" onClick={() => { setOpen(true); setTimeout(() => inputRef.current?.focus(), 0); }} title={selected.id}>
                    <b>{selected.id}</b>
                    {selected.name && <span>{selected.name}</span>}
                </button>
            ) : (
                <input
                    ref={inputRef}
                    className="rqlsb-picker__input"
                    placeholder="Домен…"
                    value={q}
                    autoFocus={open}
                    onFocus={() => setOpen(true)}
                    onChange={(e) => { setQ(e.target.value); setOpen(true); }}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, items.length - 1)); }
                        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
                        else if (e.key === "Enter") { const o = items[active]; if (o) { e.preventDefault(); pick(o.id); } }
                        else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
                    }}
                />
            )}
            {selected && (
                <button type="button" className="rqlsb-picker__clear" title="Все домены" onClick={() => { onChange(""); setQ(""); setOpen(false); }}>×</button>
            )}
            {open && (
                <div className="rqlsb-picker__list">
                    {items.map((d, i) => (
                        <button key={d.id || "__all"} type="button"
                            className={"rqlsb-picker__opt rqlsb-picker__opt--two" + (i === active ? " active" : "")}
                            onMouseDown={(ev) => ev.preventDefault()} onClick={() => pick(d.id)} onMouseEnter={() => setActive(i)}>
                            <b>{d.id || "Все домены"}</b>
                            {d.id && d.name && <span className="rqlsb-picker__name">{d.name}</span>}
                        </button>
                    ))}
                    {options.length === 0 && <div className="rqlsb-picker__empty">Ничего не найдено</div>}
                </div>
            )}
        </div>
    );
}

/** Searchable-пикер сущности по всей модели. */
function EntityPicker({
    entities, value, onChange,
}: {
    entities: EntityRecord[];
    value: string | null;
    onChange: (fqid: string | null) => void;
}) {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const wrapRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const selected = value ? entities.find((e) => e.fqid === value) ?? null : null;

    const options = useMemo(() => {
        const ql = q.trim().toLowerCase();
        const scored: Array<{ e: EntityRecord; s: number }> = [];
        for (const e of entities) {
            const id = e.entityId.toLowerCase();
            const name = (e.name || "").toLowerCase();
            const dom = e.domainId.toLowerCase();
            let s = -1;
            if (!ql) s = 0;
            else if (id === ql) s = 1000;
            else if (id.startsWith(ql)) s = 800;
            else if (name === ql) s = 700;
            else if (id.includes(ql)) s = 500;
            else if (name.includes(ql)) s = 400;
            else if (dom.includes(ql)) s = 300;
            if (s >= 0) scored.push({ e, s });
        }
        scored.sort((a, b) => b.s - a.s || a.e.entityId.length - b.e.entityId.length);
        return scored.slice(0, 60).map((x) => x.e);
    }, [entities, q]);

    useEffect(() => setActive(0), [q]);
    useEffect(() => {
        if (!open) return;
        const onDown = (ev: MouseEvent) => {
            const t = ev.target as Node;
            if (!wrapRef.current?.contains(t)) setOpen(false);
        };
        document.addEventListener("mousedown", onDown, true);
        return () => document.removeEventListener("mousedown", onDown, true);
    }, [open]);

    const pick = (fqid: string) => { onChange(fqid); setQ(""); setOpen(false); };

    return (
        <div className="rqlsb-picker" ref={wrapRef}>
            {selected && !open ? (
                <button type="button" className="rqlsb-picker__value rqlsb-picker__value--two" onClick={() => { setOpen(true); setTimeout(() => inputRef.current?.focus(), 0); }} title={selected.fqid}>
                    <b>{selected.entityId}</b>
                    <span>{selected.name ? `${selected.name} · ${selected.domainId}` : selected.domainId}</span>
                </button>
            ) : (
                <input
                    ref={inputRef}
                    className="rqlsb-picker__input"
                    placeholder="Сущность (@doc)…"
                    value={q}
                    autoFocus={open}
                    onFocus={() => setOpen(true)}
                    onChange={(e) => { setQ(e.target.value); setOpen(true); }}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)); }
                        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
                        else if (e.key === "Enter") { const o = options[active]; if (o) { e.preventDefault(); pick(o.fqid); } }
                        else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
                    }}
                />
            )}
            {selected && (
                <button type="button" className="rqlsb-picker__clear" title="Сбросить" onClick={() => { onChange(null); setQ(""); setOpen(false); }}>×</button>
            )}
            {open && (
                <div className="rqlsb-picker__list">
                    {options.length === 0 && <div className="rqlsb-picker__empty">Ничего не найдено</div>}
                    {options.map((e, i) => (
                        <button
                            key={e.fqid}
                            type="button"
                            className={"rqlsb-picker__opt rqlsb-picker__opt--two" + (i === active ? " active" : "")}
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => pick(e.fqid)}
                            onMouseEnter={() => setActive(i)}
                        >
                            <b>{e.entityId}</b>
                            <span className="rqlsb-picker__name">{e.name ? `${e.name} · ${e.domainId}` : e.domainId}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export function RqlSandboxModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.rqlSandboxOpen);
    const setOpen = useGraphStore((s) => s.setRqlSandboxOpen);
    const close = () => setOpen(false);

    const [domain, setDomain] = useState<string>("");
    const [entityFqid, setEntityFqid] = useState<string | null>(null);
    const [context, setContext] = useState<SandboxContext>("condition");
    const [draft, setDraft] = useState("");
    const [fullscreen, setFullscreen] = useState(false);

    useEffect(() => {
        if (!open) return;
        setDraft("");
        setContext("condition");
        setFullscreen(false);
    }, [open]);

    const domains = useMemo(() => (index?.domains ?? []).map((d) => d.id), [index]);
    const domainList = useMemo(
        () => (index?.domains ?? []).map((d) => ({ id: d.id, name: (d as any).name as string | undefined })),
        [index],
    );
    const entities = useMemo(() => {
        const all = index?.entities ?? [];
        return domain ? all.filter((e) => e.domainId === domain) : all;
    }, [index, domain]);

    // При смене домена сбрасываем сущность, если она не из этого домена
    useEffect(() => {
        if (entityFqid && domain && !entityFqid.toLowerCase().startsWith(domain.toLowerCase() + "/")) {
            setEntityFqid(null);
        }
    }, [domain]); // eslint-disable-line react-hooks/exhaustive-deps

    const ctx = useMemo<RqlContextInfo>(() => {
        const dom = entityFqid ? entityFqid.split("/")[0] : domain;
        const attrs: RqlContextInfo["entityAttrs"] = [];
        if (index && entityFqid) {
            let e: any = index.entitiesByFqid?.[entityFqid.toLowerCase()];
            const seen = new Set<string>();
            while (e && !seen.has(e.fqid)) {
                seen.add(e.fqid);
                for (const a of e.attributes ?? []) attrs.push({ id: a.id, dataType: a.dataType, name: a.name, referenceEntity: a.referenceEntity, itemDataType: a.itemDataType, itemReferenceEntity: a.itemReferenceEntity });
                e = e.inherits ? index.entitiesByFqid?.[e.inherits] : undefined;
            }
        }
        return {
            entityAttrs: attrs,
            rowAttrs: [],
            linkAttrs: [],
            entities: (index?.entities ?? []).filter((e: any) => !dom || e.domainId === dom).map((e: any) => e.entityId),
            linkages: (index?.entityLinkages ?? []).map((l: any) => l.id).filter(Boolean),
            domains,
            dataTypes: (index?.dataTypes ?? []).map((d: any) => ({
                id: d.id, kind: d.kind,
                values: [...(d.values ?? []), ...(d.statuses ?? [])].map((v: any) => String(v?.id ?? v)).filter(Boolean),
            })),
            placement: "entity",
            currentDomain: dom || undefined,
            ruleEntity: entityFqid ? entityFqid.split("/")[1] : undefined,
            catalog: index ? buildDomainCatalog(null, index) : undefined,
            expect: CONTEXT_EXPECT[context],
        };
    }, [index, entityFqid, domain, domains, context]);

    if (!open) return null;

    return (
        <div className="help-overlay help-overlay--fullscreen help-overlay--above-yaml">
            <div className={"rqlsb-modal" + (fullscreen ? " rqlsb-modal--fullscreen" : "")}>
                <div className="rqlsb-ctx">
                    <span className="rqlsb-ctx__mark">Σ</span>
                    <b className="rqlsb-ctx__title">RQL-песочница</b>
                    <label className="rqlsb-ctx__field rqlsb-ctx__field--grow">
                        <span>Домен</span>
                        <DomainPicker domains={domainList} value={domain} onChange={setDomain} />
                    </label>
                    <label className="rqlsb-ctx__field rqlsb-ctx__field--grow">
                        <span>Сущность (@doc)</span>
                        <EntityPicker entities={entities} value={entityFqid} onChange={setEntityFqid} />
                    </label>
                    <label className="rqlsb-ctx__field rqlsb-ctx__field--ctx">
                        <span>Контекст <MIcon name="info" size="sm" className="rqlsb-ctx__info" title={CONTEXT_HINT} /></span>
                        <ContextPicker value={context} onChange={setContext} />
                    </label>
                    <div className="rqlsb-ctx__spacer" />
                    <button className="btn btn--small" onClick={() => copyToClipboard(draft, "RQL скопирован")} disabled={!draft.trim()} title="Копировать выражение">
                        <MIcon name="content_copy" size="sm" /> Копировать
                    </button>
                    <button className="help-modal__close" onClick={close} title="Закрыть">✕</button>
                </div>

                <div className="rqlsb-studio">
                    {loading && <div className="help-modal__loading">Загрузка индекса…</div>}
                    {error && <div style={{ color: "var(--danger)", padding: 16 }}>Ошибка: {error}</div>}
                    {index && (
                        <RqlStudio
                            value={draft}
                            onChange={setDraft}
                            ctx={ctx}
                            expect={CONTEXT_EXPECT[context]}
                            title={entityFqid ? `@doc = ${entityFqid.split("/")[1]}` : "RQL-выражение"}
                            onClose={close}
                            hideWindowButtons
                            onExpand={() => setFullscreen((f) => !f)}
                            expanded={fullscreen}
                            autoFocus
                        />
                    )}
                </div>
            </div>
        </div>
    );
}
import React, { useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { buildDomainMatrix, type DepKind } from "../../lib/model/domain-matrix";
import { loadModalPrefs, saveModalPrefs } from "../../lib/modal-prefs";
import { AnalysisShell, useOpenYaml, EmptyState, copyToClipboard, ExportMenu } from "./analysis-ui";

const PREFS_KEY = "dg-domain-matrix-prefs";

const KIND_LABEL: Record<DepKind, string> = {
    reference: "Reference",
    linkage: "Связи",
    mixin: "Примеси",
    transitive: "Транзитивные",
    sequence: "Последовательности",
};
const KIND_ICON: Record<DepKind, string> = {
    reference: "arrow_forward",
    linkage: "hub",
    mixin: "extension",
    transitive: "account_tree",
    sequence: "linear_scale",
};

export function DomainMatrixModal() {
    const { index, loading, error } = useModelIndex();
    const open = useGraphStore((s) => s.domainMatrixOpen);
    const setOpen = useGraphStore((s) => s.setDomainMatrixOpen);
    const close = () => setOpen(false);
    const openYaml = useOpenYaml(close);

    const matrix = useMemo(() => (index ? buildDomainMatrix(index) : null), [index]);
    const [selected, setSelected] = useState<{ src: string; tgt: string } | null>(null);
    const prefs = useMemo(
        () => loadModalPrefs(PREFS_KEY, { kindFilter: "all" as DepKind | "all" }),
        [],
    );
    const [kindFilter, setKindFilter] = useState<DepKind | "all">(prefs.kindFilter);
    useEffect(() => {
        saveModalPrefs(PREFS_KEY, { kindFilter });
    }, [kindFilter]);

    // M3: экспорт всей матрицы (все пары с зависимостями).
    const exportRows = useMemo(() => {
        if (!matrix) return [];
        const rows: Array<Record<string, any>> = [];
        for (const [src, row] of matrix.cells) {
            for (const [tgt, cell] of row) {
                if (cell.total === 0) continue;
                rows.push({
                    source: src,
                    target: tgt,
                    total: cell.total,
                    reference: cell.reference,
                    linkage: cell.linkage,
                    mixin: cell.mixin,
                    transitive: cell.transitive,
                    sequence: cell.sequence,
                });
            }
        }
        return rows.sort((a, b) => b.total - a.total);
    }, [matrix]);

    const maxTotal = useMemo(() => {
        if (!matrix) return 1;
        let m = 1;
        for (const row of matrix.cells.values()) for (const c of row.values()) m = Math.max(m, c.total);
        return m;
    }, [matrix]);

    const cellOf = (src: string, tgt: string) => matrix?.cells.get(src)?.get(tgt) || null;
    const selectedCell = selected ? cellOf(selected.src, selected.tgt) : null;

    // M10: поиск/сортировка/лимит — при 100+ доменах не рендерим всё полотно.
    const [search, setSearch] = useState("");
    const [sortMode, setSortMode] = useState<"total" | "out" | "in" | "id">("total");
    const MATRIX_CAP = 80;
    const visibleDomains = useMemo(() => {
        if (!matrix) return [] as string[];
        const q = search.trim().toLowerCase();
        let ds = q ? matrix.domains.filter((d) => d.toLowerCase().includes(q)) : [...matrix.domains];
        const out = (d: string) => matrix.outTotal.get(d) || 0;
        const inn = (d: string) => matrix.inTotal.get(d) || 0;
        ds.sort((a, b) =>
            sortMode === "id" ? a.localeCompare(b)
                : sortMode === "out" ? out(b) - out(a) || a.localeCompare(b)
                    : sortMode === "in" ? inn(b) - inn(a) || a.localeCompare(b)
                        : (out(b) + inn(b)) - (out(a) + inn(a)) || a.localeCompare(b),
        );
        return !q && ds.length > MATRIX_CAP ? ds.slice(0, MATRIX_CAP) : ds;
    }, [matrix, search, sortMode]);
    const truncated = !!matrix && !search.trim() && matrix.domains.length > MATRIX_CAP;

    // Короткие заголовки: первые 2 сегмента, но при коллизии
    // (ru.rvision.a и ru.rvision.b) — полное имя, чтобы не путать домены.
    const labels = useMemo(() => {
        const m = new Map<string, string>();
        if (!matrix) return m;
        const counts = new Map<string, number>();
        for (const d of matrix.domains) {
            const s = d.split(".").slice(0, 2).join(".");
            counts.set(s, (counts.get(s) || 0) + 1);
        }
        for (const d of matrix.domains) {
            const s = d.split(".").slice(0, 2).join(".");
            m.set(d, (counts.get(s) || 0) > 1 ? d : s);
        }
        return m;
    }, [matrix]);
    const short = (d: string) => labels.get(d) || d;

    return (
        <AnalysisShell
            open={open} onClose={close} icon="grid_on" title="Матрица зависимостей доменов"
            badge={matrix ? `${visibleDomains.length} из ${matrix.domains.length} доменов` : undefined}
        >
            {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка индекса…</div></div>}
            {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>Ошибка: {error}</div></div>}

            {index && matrix && (
                <div className="domain-matrix-body">
                    <div className="domain-matrix-main">
                        <div className="domain-matrix-legend">
                            <span>Строка зависит от столбца:</span>
                            {(Object.keys(KIND_LABEL) as DepKind[]).map((k) => (
                                <button
                                    key={k}
                                    className={"domain-matrix-kind" + (kindFilter === k ? " active" : "")}
                                    onClick={() => setKindFilter((f) => (f === k ? "all" : k))}
                                >
                                    <MIcon name={KIND_ICON[k]} size="sm" /> {KIND_LABEL[k]}
                                </button>
                            ))}
                            <span style={{ flex: 1 }} />
                            <ExportMenu
                                rows={exportRows}
                                columns={[
                                    { key: "source", label: "Зависит от (строка)" },
                                    { key: "target", label: "Цель (столбец)" },
                                    { key: "total", label: "Всего" },
                                    { key: "reference", label: "Reference" },
                                    { key: "linkage", label: "Связи" },
                                    { key: "mixin", label: "Примеси" },
                                    { key: "transitive", label: "Транзитивные" },
                                    { key: "sequence", label: "Последовательности" },
                                ]}
                                filename="domain-matrix"
                                title="Матрица зависимостей доменов"
                            />
                        </div>
                        <div className="domain-matrix-controls">
                            <div className="entity-search-input-wrap">
                                <input
                                    className="entity-search-input"
                                    type="text"
                                    placeholder="Поиск домена…"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    spellCheck={false}
                                />
                                {search && (
                                    <button className="entity-search-clear" onClick={() => setSearch("")} title="Очистить">✕</button>
                                )}
                            </div>
                            <label className="attribute-finder-select">
                                <span>Сортировка:</span>
                                <select value={sortMode} onChange={(e) => setSortMode(e.target.value as any)}>
                                    <option value="total">По сумме связей</option>
                                    <option value="out">По исходящим</option>
                                    <option value="in">По входящим</option>
                                    <option value="id">По id</option>
                                </select>
                            </label>
                            {truncated && (
                                <span className="domain-matrix-cap-note">
                                    Топ-{MATRIX_CAP} из {matrix.domains.length} — используйте поиск
                                </span>
                            )}
                        </div>
                        <div className="domain-matrix-scroll">
                            <table className="domain-matrix-table">
                                <thead>
                                    <tr>
                                        <th className="domain-matrix-corner">↓ зависит от →</th>
                                        {visibleDomains.map((d) => (
                                            <th key={d} title={d}><span>{short(d)}</span></th>
                                        ))}
                                        <th>Исходящие</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibleDomains.map((src) => (
                                        <tr key={src}>
                                            <th className="domain-matrix-rowhead" title={src}>{short(src)}</th>
                                            {visibleDomains.map((tgt) => {
                                                const cell = cellOf(src, tgt);
                                                const val = cell ? (kindFilter === "all" ? cell.total : cell[kindFilter]) : 0;
                                                const intensity = val > 0 ? 0.15 + 0.6 * (val / maxTotal) : 0;
                                                const isSel = selected?.src === src && selected?.tgt === tgt;
                                                return (
                                                    <td
                                                        key={tgt}
                                                        className={"domain-matrix-cell" + (isSel ? " selected" : "") + (src === tgt ? " diagonal" : "")}
                                                        style={val > 0 ? { background: `rgba(99,102,241,${intensity})` } : undefined}
                                                        onClick={() => cell && setSelected({ src, tgt })}
                                                        title={cell ? `${src} → ${tgt}: ${cell.total}` : undefined}
                                                    >
                                                        {val > 0 ? val : ""}
                                                    </td>
                                                );
                                            })}
                                            <td className="domain-matrix-total">{matrix.outTotal.get(src) || 0}</td>
                                        </tr>
                                    ))}
                                    <tr className="domain-matrix-footer-row">
                                        <th className="domain-matrix-rowhead domain-matrix-footer">Входящие</th>
                                        {visibleDomains.map((d) => (
                                            <td key={d} className="domain-matrix-total domain-matrix-footer">{matrix.inTotal.get(d) || 0}</td>
                                        ))}
                                        <td className="domain-matrix-footer" />
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="domain-matrix-detail">
                        {!selectedCell || !selected ? (
                            <EmptyState text="Выберите ячейку матрицы, чтобы увидеть зависимости." />
                        ) : (
                            <>
                                <div className="domain-matrix-detail__head">
                                    <b>{short(selected.src)}</b>
                                    <MIcon name="arrow_forward" size="sm" />
                                    <b>{short(selected.tgt)}</b>
                                    <span className="help-modal__badge">{selectedCell.total}</span>
                                    <button
                                        className="btn btn--icon btn--small"
                                        title="Копировать панель в Markdown-отчёт"
                                        onClick={() => {
                                            const deps = selectedCell.details.filter((d) => kindFilter === "all" || d.kind === kindFilter);
                                            const lines = [`# Зависимости: ${selected.src} → ${selected.tgt}`, "", `Всего: ${deps.length}`, ""];
                                            for (const k of Object.keys(KIND_LABEL) as DepKind[]) {
                                                const group = deps.filter((d) => d.kind === k);
                                                if (!group.length) continue;
                                                lines.push(`## ${KIND_LABEL[k]} (${group.length})`);
                                                for (const d of group) lines.push(`- ${d.label}`);
                                                lines.push("");
                                            }
                                            copyToClipboard(lines.join("\n"), "Markdown-отчёт скопирован");
                                        }}
                                    >
                                        <MIcon name="description" size="sm" />
                                    </button>
                                </div>
                                <div className="domain-matrix-detail__counts">
                                    {(Object.keys(KIND_LABEL) as DepKind[]).map((k) => (
                                        selectedCell[k] > 0 && (
                                            <span key={k} className="lf-card__badge">
                                                <MIcon name={KIND_ICON[k]} size="sm" /> {KIND_LABEL[k]}: {selectedCell[k]}
                                            </span>
                                        )
                                    ))}
                                </div>
                                <div className="domain-matrix-detail__list">
                                    {selectedCell.details
                                        .filter((d) => kindFilter === "all" || d.kind === kindFilter)
                                        .map((d, i) => (
                                            <div key={i} className="dm-dep">
                                                <button
                                                    className="dm-dep__subject"
                                                    onClick={() => openYaml(d.fqid, d.fqid.split("/")[0])}
                                                    title={`${d.label} — открыть в YAML`}
                                                >
                                                    <MIcon name={KIND_ICON[d.kind]} size="sm" />
                                                    <span className="dm-dep__subject-text">{d.subject}</span>
                                                </button>
                                                {d.sides ? (
                                                    <div className="dm-dep__sides">
                                                        <span className="dm-dep__side" title={d.sides[0]}>{d.sides[0]}</span>
                                                        <span className="dm-dep__sep">↔</span>
                                                        <span className="dm-dep__side" title={d.sides[1]}>{d.sides[1]}</span>
                                                    </div>
                                                ) : d.object ? (
                                                    <div className="dm-dep__sides">
                                                        <span className="dm-dep__sep">→</span>
                                                        <span className="dm-dep__side" title={d.object}>{d.object}</span>
                                                    </div>
                                                ) : null}
                                            </div>
                                        ))}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </AnalysisShell>
    );
}
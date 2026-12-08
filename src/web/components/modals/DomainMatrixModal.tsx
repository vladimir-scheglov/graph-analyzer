import React, { useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import { buildDomainMatrix, type DepKind } from "../../lib/model/domain-matrix";
import { AnalysisShell, useOpenYaml, EmptyState, copyToClipboard } from "./analysis-ui";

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
    const [kindFilter, setKindFilter] = useState<DepKind | "all">("all");

    const maxTotal = useMemo(() => {
        if (!matrix) return 1;
        let m = 1;
        for (const row of matrix.cells.values()) for (const c of row.values()) m = Math.max(m, c.total);
        return m;
    }, [matrix]);

    const cellOf = (src: string, tgt: string) => matrix?.cells.get(src)?.get(tgt) || null;
    const selectedCell = selected ? cellOf(selected.src, selected.tgt) : null;

    const short = (d: string) => d.split(".").slice(0, 2).join(".");

    return (
        <AnalysisShell
            open={open} onClose={close} icon="grid_on" title="Матрица зависимостей доменов"
            badge={matrix ? `${matrix.domains.length} доменов` : undefined}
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
                        </div>
                        <div className="domain-matrix-scroll">
                            <table className="domain-matrix-table">
                                <thead>
                                    <tr>
                                        <th className="domain-matrix-corner">↓ зависит от →</th>
                                        {matrix.domains.map((d) => (
                                            <th key={d} title={d}><span>{short(d)}</span></th>
                                        ))}
                                        <th>Исходящие</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {matrix.domains.map((src) => (
                                        <tr key={src}>
                                            <th className="domain-matrix-rowhead" title={src}>{short(src)}</th>
                                            {matrix.domains.map((tgt) => {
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
                                        {matrix.domains.map((d) => (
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
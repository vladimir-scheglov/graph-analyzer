import React, { useEffect, useMemo, useState } from "react";
import { useGraphStore } from "../../state/useGraphStore";
import { useModelDiff } from "../../hooks/useModelDiff";
import { useModelIndex } from "../../hooks/useModelIndex";
import { MIcon } from "../common/MIcon";
import {
    buildChangelogBlocks,
    buildChangelogMarkdown,
    suggestBump,
    applyBump,
    isValidSemVer,
    compareSemVer,
    type ChangelogEntry,
} from "../../lib/model/changelog";
import { readRemoteInfo } from "../../state/initial";
import { captureModalReturn } from "../../lib/open-file";

interface SnapshotItem {
    id: string;
    takenAt: string;
    current: boolean;
}

export function ChangelogModal() {
    const open = useGraphStore((s) => s.changelogOpen);
    const setOpen = useGraphStore((s) => s.setChangelogOpen);
    // M20: диапазон снапшотов (from → to); без from — последнее изменение.
    const [fromId, setFromId] = useState("");
    const [toId, setToId] = useState("current");
    const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);
    const { diff, loading, error } = useModelDiff(fromId || undefined, fromId ? toId : undefined);
    const remoteInfo = useMemo(() => readRemoteInfo(), []);

    useEffect(() => {
        if (!open) return;
        fetch("/api/model/snapshots")
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (d?.snapshots) setSnapshots(d.snapshots);
            })
            .catch(() => {});
    }, [open]);

    const snapLabel = (s: SnapshotItem) => {
        const d = s.takenAt ? new Date(s.takenAt) : null;
        const when = d && !isNaN(d.getTime())
            ? d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })
            : s.id;
        return s.current ? `${when} · текущий` : when;
    };

    const { index } = useModelIndex();

    const blocks = useMemo(() => (diff ? buildChangelogBlocks(diff) : []), [diff]);
    const bump = useMemo(() => (diff ? suggestBump(diff) : "patch"), [diff]);

    // M20: фильтры по домену и типу изменения.
    const [domainFilter, setDomainFilter] = useState("");
    const [kindFilter, setKindFilter] = useState<"" | "breaking" | "feature" | "fix">("");
    const entryDomains = useMemo(() => {
        const s = new Set<string>();
        for (const b of blocks) for (const e of b.entries) if (e.domainId) s.add(e.domainId);
        return Array.from(s).sort();
    }, [blocks]);
    const filteredBlocks = useMemo(() => {
        if (!domainFilter && !kindFilter) return blocks;
        return blocks
            .map((b) => ({
                ...b,
                entries: b.entries.filter(
                    (e) =>
                        (!domainFilter || e.domainId === domainFilter) &&
                        (!kindFilter || e.kind === kindFilter),
                ),
            }))
            .filter((b) => b.entries.length > 0);
    }, [blocks, domainFilter, kindFilter]);

    // M20: клик по записи — переход к сущности (каталог) или домену (схема).
    const openEntry = (e: ChangelogEntry) => {
        if (!e.domainId) return;
        const st = useGraphStore.getState();
        captureModalReturn();
        setOpen(false);
        if (e.entityId) {
            st.setEntityCatalogInitialFqid(`${e.domainId}/${e.entityId}`);
            st.setEntityCatalogOpen(true);
        } else {
            st.setDomainSchemaDomainId(e.domainId);
            st.setDomainSchemaOpen(true);
        }
    };

    // Реальная версия: максимальная semver среди доменов модели; если diff
    // содержит смену версии домена — её «from» считаем предыдущей.
    const versionInfo = useMemo(() => {
        const versions: string[] = [];
        if (index) {
            for (const s of Object.values(index.schemasByDomain)) {
                const v = s.metadata?.version;
                if (v && isValidSemVer(v)) versions.push(v);
            }
        }
        versions.sort(compareSemVer);
        let base = versions[versions.length - 1] || "0.0.0";
        let prev = "";
        if (diff) {
            for (const d of diff.domains.changed) {
                for (const ch of d.changes) {
                    if (
                        ch.field === "version" &&
                        typeof ch.from === "string" &&
                        isValidSemVer(ch.from)
                    ) {
                        prev = ch.from;
                    }
                }
            }
        }
        if (prev && compareSemVer(prev, base) > 0) base = prev;
        return { next: applyBump(base, bump) || base, prev: prev || base };
    }, [index, diff, bump]);

    const downloadMarkdown = async () => {
        if (!diff) return;
        const md = buildChangelogMarkdown(filteredBlocks, {
            version: versionInfo.next,
            previousVersion: versionInfo.prev,
            takenAt: new Date().toISOString().slice(0, 10),
            server: remoteInfo?.server,
        });
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `CHANGELOG-${Date.now()}.md`;
        a.click();
        URL.revokeObjectURL(a.href);
        useGraphStore.getState().showSnackbar("CHANGELOG.md скачан");
    };

    const copyMarkdown = async () => {
        if (!diff) return;
        const md = buildChangelogMarkdown(filteredBlocks, {
            version: versionInfo.next,
            previousVersion: versionInfo.prev,
            takenAt: new Date().toISOString().slice(0, 10),
            server: remoteInfo?.server,
        });
        try {
            await navigator.clipboard.writeText(md);
            useGraphStore.getState().showSnackbar("CHANGELOG в буфере обмена");
        } catch { /* ignore */ }
    };

    if (!open) return null;

    return (
        <div className="help-overlay help-overlay--fullscreen" onMouseDown={() => setOpen(false)}>
            <div className="help-modal changelog-modal" onMouseDown={(e) => e.stopPropagation()}>
                <div className="help-modal__header">
                    <div className="help-modal__title">
                        <MIcon name="history_edu" size="sm" />
                        <span className="icon-label">CHANGELOG и версионирование</span>
                        {diff && (
                            <span className="help-modal__badge">
                                рекомендовано: {bump.toUpperCase()}
                            </span>
                        )}
                    </div>
                    <button className="help-modal__close" onClick={() => setOpen(false)}>✕</button>
                </div>

                {loading && <div className="help-modal__body"><div className="help-modal__loading">Загрузка diff…</div></div>}
                {error && <div className="help-modal__body"><div style={{ color: "var(--danger)" }}>{error}</div></div>}

                {!loading && !error && !diff && (
                    <div className="help-modal__body">
                        <div className="changelog-empty">
                            Нет данных diff. Снапшот модели ещё не создан или не было изменений.
                        </div>
                    </div>
                )}

                {diff && (
                    <div className="help-modal__body help-modal__body--flush">
                        {snapshots.length > 1 && (
                            <div className="changelog-range">
                                <MIcon name="date_range" size="sm" />
                                <span>Диапазон снапшотов:</span>
                                <select
                                    className="mv-select"
                                    value={fromId}
                                    onChange={(e) => setFromId(e.target.value)}
                                    title="Начальный снапшот"
                                >
                                    <option value="">последнее изменение</option>
                                    {snapshots.map((s) => (
                                        <option key={s.id} value={s.id}>{snapLabel(s)}</option>
                                    ))}
                                </select>
                                <span>→</span>
                                <select
                                    className="mv-select"
                                    value={toId}
                                    onChange={(e) => setToId(e.target.value)}
                                    disabled={!fromId}
                                    title="Конечный снапшот"
                                >
                                    {snapshots.map((s) => (
                                        <option key={s.id} value={s.id}>{snapLabel(s)}</option>
                                    ))}
                                </select>
                                {fromId && (
                                    <button
                                        className="btn btn--small"
                                        onClick={() => { setFromId(""); setToId("current"); }}
                                    >
                                        Сбросить
                                    </button>
                                )}
                            </div>
                        )}
                        <div className="changelog-version-badge">
                            <MIcon name="upgrade" size="sm" />
                            <span>Рекомендованный bump: </span>
                            <strong className={"changelog-bump changelog-bump--" + bump}>
                                {bump.toUpperCase()}
                            </strong>
                            <span className="changelog-version-badge__hint">
                                {bump === "major" ? "Удалены сущности/атрибуты/типы — несовместимо" :
                                    bump === "minor" ? "Добавлены сущности/атрибуты — обратная совместимость" :
                                        "Только внутренние изменения"}
                            </span>
                            <span className="changelog-version-badge__versions">
                                {versionInfo.prev} → <strong>{versionInfo.next}</strong>
                            </span>
                        </div>

                        {blocks.length > 0 && (
                            <div className="changelog-filters">
                                <select
                                    className="mv-select"
                                    value={domainFilter}
                                    onChange={(e) => setDomainFilter(e.target.value)}
                                    title="Фильтр по домену"
                                >
                                    <option value="">Все домены</option>
                                    {entryDomains.map((d) => (
                                        <option key={d} value={d}>{d}</option>
                                    ))}
                                </select>
                                {([["", "Все"], ["breaking", "Breaking"], ["feature", "Новое"], ["fix", "Прочее"]] as Array<[typeof kindFilter, string]>).map(([k, label]) => (
                                    <button
                                        key={k || "all"}
                                        className={"changelog-kind-btn" + (kindFilter === k ? " active" : "")}
                                        onClick={() => setKindFilter(k)}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}

                        {filteredBlocks.length === 0 ? (
                            <div className="changelog-empty">
                                {blocks.length === 0 ? "Изменений нет" : "Ничего не найдено по фильтрам"}
                            </div>
                        ) : (
                            <div className="changelog-blocks">
                                {filteredBlocks.map((b) => (
                                    <div key={b.title} className="changelog-block">
                                        <div className="changelog-block__title">{b.title}</div>
                                        <ul className="changelog-block__list">
                                            {b.entries.map((e, i) => (
                                                <li key={i} className={"changelog-entry changelog-entry--" + e.kind}>
                                                    {e.domainId ? (
                                                        <button
                                                            type="button"
                                                            className="changelog-entry__link"
                                                            onClick={() => openEntry(e)}
                                                            title={e.entityId ? `Открыть ${e.domainId}/${e.entityId} в каталоге` : `Открыть схему ${e.domainId}`}
                                                        >
                                                            <code className="changelog-entry__domain">{e.domainId}</code>
                                                            <span>{e.text}</span>
                                                        </button>
                                                    ) : (
                                                        <span>{e.text}</span>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                <div className="validation-footer">
                    <div className="validation-stats">
                        {diff && <span className="validation-stat">{diff.stats.entitiesAdded + diff.stats.entitiesRemoved + diff.stats.entitiesChanged} изменённых сущностей</span>}
                    </div>
                    <div className="validation-footer__actions">
                        <button className="btn" onClick={copyMarkdown} disabled={!diff}>📋 Копировать</button>
                        <button className="btn btn--primary" onClick={downloadMarkdown} disabled={!diff}>💾 Скачать .md</button>
                        <button className="btn" onClick={() => setOpen(false)}>Закрыть</button>
                    </div>
                </div>
            </div>
        </div>
    );
}
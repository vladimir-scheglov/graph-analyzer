import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { EntitySelect } from '../../ui/EntitySelect';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, downloadText, safeFileName } from '../../ui/text-io';
import { cx, EmptyState, Field, InlineText, IssueList } from '../entities/ui';
import { useClickOutside } from '../../ui/use-click-outside';
import { TransitiveTreeTab } from './TransitiveTreeTab';
import { TransitiveUsagesTab } from './TransitiveUsagesTab';
import {
    exportTransitiveAsJson, exportTransitiveAsYaml, findPublishedTransitive,
    findTreeUsages, fqidOf, shortRef, transitiveFqid, transitiveIndexAvailable,
    treeDepth, allJoinIds, validateTransitive,
} from './transitive-model';
import {
    renameTransitive, updateTransitiveField, validateTransitiveId,
} from './transitiveLinkages-handlers';
import { TRN_DELETE_EVENT } from './TransitiveLinkagesSection';
import { TreeDiagnosticsPanel } from './TransitiveDataPanels';
import { diagnoseTree } from './transitive-model';
import type { ProbeOutcome } from './transitive-data';
import { useCollapsed, CollapseButton } from '../../ui/collapse';

type Tab = 'tree' | 'diagnostics' | 'usages' | 'yaml';

export const TransitiveDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [tab, setTab] = useState<Tab>('tree');
    const [exportOpen, setExportOpen] = useState(false);
    const [pendingRoot, setPendingRoot] = useState<string | null>(null);
    const exportRef = useClickOutside<HTMLDivElement>(exportOpen, () => setExportOpen(false));

    const treeId = selectionKey?.startsWith('transitive:')
        ? selectionKey.slice('transitive:'.length).split('/')[0]
        : null;
    const joinId = selectionKey?.includes('/join:')
        ? selectionKey.slice(selectionKey.indexOf('/join:') + '/join:'.length)
        : null;
    const tree = treeId ? schema.transitiveLinkages.find((t) => t.id === treeId) ?? null : null;

    useEffect(() => { setTab('tree'); }, [treeId]);

    const [probes, setProbes] = useState<Map<string, ProbeOutcome>>(new Map());
    useEffect(() => { setProbes(new Map()); }, [treeId]);

    const diagnostics = useMemo(
        () => (tree ? diagnoseTree(schema, modelIndex, tree) : []), [schema, modelIndex, tree],
    );
    const diagErrors = diagnostics.filter((d) => d.severity === 'error').length;
    const deadCount = [...probes.values()].filter((p) => p.state === 'dead').length;

    const validation = useMemo(
        () => (tree ? validateTransitive(schema, modelIndex, tree) : null), [schema, modelIndex, tree],
    );
    const usages = useMemo(() => (tree ? findTreeUsages(schema, tree) : []), [schema, tree]);
    const yaml = useMemo(
        () => (tree && tab === 'yaml' ? exportTransitiveAsYaml(doc, tree.id) : ''), [doc, schema, tree, tab],
    );
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.transitiveLinkage`);

    if (!tree) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="⇄"
                    title={treeId ? `Дерево «${treeId}» не найдено` : 'Выберите дерево слева'}
                    hint="Транзитивные связи открывают данные объектов, связанных с текущим не напрямую, а через цепочку отношений: офис города, в котором находится оборудование."
                />
            </div>
        );
    }

    const snapshot = findPublishedTransitive(schema, modelIndex, tree.id);
    const indexReady = transitiveIndexAvailable(modelIndex);
    const published = !!snapshot;
    const depth = treeDepth(tree);
    const joinCount = allJoinIds(tree).length;
    const takenIds = new Set(schema.transitiveLinkages.filter((t) => t.id !== tree.id).map((t) => t.id));
    const rootFqid = fqidOf(schema, tree.entity);
    const rootName = schema.entities.find((e) => fqidOf(schema, e.id) === rootFqid)?.name || shortRef(tree.entity);

    const applyRoot = (value: string) => {
        commit((d) => updateTransitiveField(d, tree.id, 'entity', value));
        toast.success('Корневая сущность изменена', 'Проверьте достижимость звеньев.');
    };

    const doExport = async (kind: 'yaml-copy' | 'yaml-file' | 'json-copy' | 'json-file') => {
        setExportOpen(false);
        const isJson = kind.startsWith('json');
        const text = isJson ? exportTransitiveAsJson(doc, tree.id) : exportTransitiveAsYaml(doc, tree.id);
        if (kind.endsWith('copy')) {
            const ok = await copyText(text);
            toast[ok ? 'success' : 'error'](ok ? `${isJson ? 'JSON' : 'YAML'} скопирован` : 'Не удалось скопировать');
        } else {
            downloadText(`${safeFileName(tree.id)}.${isJson ? 'json' : 'yaml'}`, text, isJson ? 'application/json' : 'application/yaml');
        }
    };

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'tree', label: 'Цепочка', count: joinCount, issues: (validation?.errors ?? 0) + diagErrors },
        { key: 'diagnostics', label: 'Диагностика', count: diagnostics.length, issues: diagErrors + deadCount },
        { key: 'usages', label: 'Использования', count: usages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar trn-avatar">⇄</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {tree.id}
                            <span className="ent-pill ent-pill--accent">{rootName}</span>
                            <span className="ent-pill">глубина {depth}</span>
                            {indexReady && (published
                                ? <span className="ent-pill ent-pill--warn" title="Дерево есть в опубликованной модели">🔒 опубликовано</span>
                                : <span className="ent-pill ent-pill--draft" title="Дерева нет в модели инсталляции">новое</span>)}
                            {!!validation?.errors && <span className="ent-pill ent-pill--danger">✕ {validation.errors}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <button
                                type="button"
                                className="ent-header__fqid"
                                title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(transitiveFqid(schema, tree.id));
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}
                            >{transitiveFqid(schema, tree.id)} ⧉</button>
                            <span> · {joinCount} звеньев · использований: {usages.length}</span>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <div className="dtx dt-pop-wrap" ref={exportRef}>
                            <button className="ent-btn ent-btn--sm" onClick={() => setExportOpen((v) => !v)}>⇩ Экспорт ▾</button>
                            {exportOpen && (
                                <div className="dt-pop">
                                    <button onClick={() => doExport('yaml-copy')}>Скопировать YAML</button>
                                    <button onClick={() => doExport('yaml-file')}>Скачать .yaml</button>
                                    <button onClick={() => doExport('json-copy')}>Скопировать JSON</button>
                                    <button onClick={() => doExport('json-file')}>Скачать .json</button>
                                </div>
                            )}
                        </div>
                        <button
                            className="ent-btn ent-btn--danger ent-btn--sm"
                            onClick={() => window.dispatchEvent(new CustomEvent(TRN_DELETE_EVENT, { detail: tree.id }))}
                        >× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку — больше места контенту'}
                        />
                    </div>
                </div>

                <div className="lnk-meta">
                    <Field label="ID дерева" help="Data ID, до 30 символов. Уникален в рамках домена. Ссылки на дерево идут по ID звеньев, поэтому переименование дерева безопасно.">
                        <InlineText
                            mono
                            value={tree.id}
                            validate={(v) => {
                                const err = validateTransitiveId(v);
                                if (err) return err;
                                if (takenIds.has(v)) return 'Дерево с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === tree.id) return;
                                commit((d) => { renameTransitive(d, tree.id, v); });
                                select(`transitive:${v}`);
                                toast.success(`ID изменён на «${v}»`);
                            }}
                        />
                    </Field>
                    <Field
                        label="Корневая сущность"
                        help="Сущность, от которой начинается обход. Смена корня делает существующие звенья недостижимыми — их придётся пересобрать."
                    >
                        <EntitySelect
                            value={tree.entity || null}
                            allowOtherDomains={false}
                            onChange={(v) => {
                                if (!v || v === tree.entity) return;
                                if (joinCount > 0) { setPendingRoot(v); return; }
                                applyRoot(v);
                            }}
                            placeholder="— выберите сущность —"
                        />
                    </Field>
                </div>

                <nav className="ent-tabs">
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            className={cx('ent-tab', tab === t.key && 'ent-tab--active')}
                            onClick={() => setTab(t.key)}
                        >
                            {t.label}
                            {t.count !== null && <span className="ent-tab__count">{t.count}</span>}
                            {!!t.issues && <span className="ent-tab__dot" title={`${t.issues} проблем`} />}
                        </button>
                    ))}
                </nav>
            </header>

            {tab === 'tree' && (
                <div className="ent-main__fill">
                    <TransitiveTreeTab
                        tree={tree}
                        selectedJoinId={joinId}
                        probes={probes}
                        onSelect={(id) => select(id ? `transitive:${tree.id}/join:${id}` : `transitive:${tree.id}`)}
                    />
                </div>
            )}

            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`Дерево ${tree.id}`}
                        filename={`${safeFileName(tree.id)}.yaml`}
                        emptyHint="Дерево ещё не записано в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            {tab === 'usages' && (
                <div className="ent-main__scroll ent-scroll">
                    {!!validation?.treeErrors.length && <IssueList issues={validation.treeErrors.map((m) => ({ severity: 'error' as const, message: m }))} />}
                    <TransitiveUsagesTab tree={tree} />
                </div>
            )}

            {tab === 'diagnostics' && (
                <div className="ent-main__scroll ent-scroll">
                    <TreeDiagnosticsPanel
                        tree={tree}
                        probes={probes}
                        onProbes={setProbes}
                        onSelect={(id) => { select(`transitive:${tree.id}/join:${id}`); setTab('tree'); }}
                    />
                </div>
            )}

            <ConfirmDialog
                open={!!pendingRoot}
                title="Сменить корневую сущность?"
                confirmLabel="Сменить"
                description={
                    <div className="ent">
                        <p>
                            В дереве {joinCount} звеньев, построенных от сущности <b>{rootName}</b>.
                            После смены корня переходы могут стать недостижимыми.
                        </p>
                        <p className="ent-hint">Проверьте цепочку и пересоберите проблемные звенья. Отмена — ↶.</p>
                    </div>
                }
                onCancel={() => setPendingRoot(null)}
                onConfirm={() => { if (pendingRoot) applyRoot(pendingRoot); setPendingRoot(null); }}
            />
        </>
    );
};
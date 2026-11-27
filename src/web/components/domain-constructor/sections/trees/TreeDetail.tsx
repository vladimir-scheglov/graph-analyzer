import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, downloadText, safeFileName } from '../../ui/text-io';
import { cx, EmptyState, Field, InlineText, IssueList } from '../entities/ui';
import { useClickOutside } from '../../ui/use-click-outside';
import { TreeHierarchyTab } from './TreeHierarchyTab';
import { TreeSortingTab } from './TreeSortingTab';
import { TreeUsagesTab } from './TreeUsagesTab';
import {
    exportTreeAsJson, exportTreeAsYaml, findPublishedTree, findTreeUsages,
    resolveTree, shortRef, treeDepth, treeFqid, treeIndexAvailable,
    typeMeta, validateTree, validateTreeId, type TreeTab,
} from './tree-model';
import { duplicateTree, renameTree, updateTreeField } from './trees-handlers';
import { TREE_DELETE_EVENT } from './TreesSection';
import { TreeViewGeneratorModal } from './TreeViewGeneratorModal';
import { useCollapsed, CollapseButton } from '../../ui/collapse';

export const TreeDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [tab, setTab] = useState<TreeTab>('hierarchy');
    const [exportOpen, setExportOpen] = useState(false);
    const exportRef = useClickOutside<HTMLDivElement>(exportOpen, () => setExportOpen(false));
    const [viewGenOpen, setViewGenOpen] = useState(false);

    const treeId = selectionKey?.startsWith('tree:')
        ? selectionKey.slice('tree:'.length).split('/')[0]
        : null;
    const nodeKey = selectionKey?.includes('/node:')
        ? selectionKey.slice(selectionKey.indexOf('/node:') + '/node:'.length)
        : null;
    const tree = treeId ? schema.trees.find((t) => t.id === treeId) ?? null : null;

    useEffect(() => { setTab('hierarchy'); }, [treeId]);

    const validation = useMemo(
        () => (tree ? validateTree(schema, modelIndex, tree) : null), [schema, modelIndex, tree],
    );
    const usages = useMemo(
        () => (tree ? findTreeUsages(schema, tree.id, doc) : []), [schema, doc, tree],
    );
    const root = useMemo(
        () => (tree ? resolveTree(schema, modelIndex, tree) : null), [schema, modelIndex, tree],
    );
    const yaml = useMemo(
        () => (tree && tab === 'yaml' ? exportTreeAsYaml(doc, tree.id) : ''), [doc, schema, tree, tab],
    );

    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.tree`);

    if (!tree || !root) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="⌸"
                    title={treeId ? `Дерево «${treeId}» не найдено` : 'Выберите дерево слева'}
                    hint="Дерево описывает иерархию сущностей: корневой узел и дочерние уровни, соединённые направленными связями. На его основе строятся древовидные представления и каталоги."
                />
            </div>
        );
    }

    const meta = typeMeta(tree.type ?? 'ordinary');
    const published = !!findPublishedTree(schema, modelIndex, tree.id);
    const indexReady = treeIndexAvailable(modelIndex);
    const nodeCount = 1 + (root.children.length ? root.leafCount : 0);
    const depth = treeDepth(root);
    const takenIds = new Set(schema.trees.filter((t) => t.id !== tree.id).map((t) => t.id));

    const doExport = async (kind: 'yaml-copy' | 'yaml-file' | 'json-copy' | 'json-file') => {
        setExportOpen(false);
        const isJson = kind.startsWith('json');
        const text = isJson ? exportTreeAsJson(doc, tree.id) : exportTreeAsYaml(doc, tree.id);
        if (kind.endsWith('copy')) {
            const ok = await copyText(text);
            toast[ok ? 'success' : 'error'](ok ? `${isJson ? 'JSON' : 'YAML'} скопирован` : 'Не удалось скопировать');
        } else {
            downloadText(`${safeFileName(tree.id)}.${isJson ? 'json' : 'yaml'}`, text, isJson ? 'application/json' : 'application/yaml');
        }
    };

    const tabs: Array<{ key: TreeTab; label: string; count: number | null; issues?: number }> = [
        { key: 'hierarchy', label: 'Иерархия', count: root.leafCount ? undefined as never : 0, issues: validation?.byTab.hierarchy },
        { key: 'sorting', label: 'Сортировка', count: tree.sorting?.length ?? 0, issues: validation?.byTab.sorting },
        { key: 'usages', label: 'Использования', count: usages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];
    tabs[0].count = null;
    const hierarchyIssues = validation?.issues.filter((i) => i.tab === 'hierarchy') ?? [];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar trn-avatar" style={{ background: `linear-gradient(135deg, var(${meta.hue}), var(--ent-primary), var(--ent-violet))` }}>
                        {meta.glyph}
                    </div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {tree.name || tree.id}
                            <span className="ent-pill" style={{ color: `var(${meta.hue})`, borderColor: `color-mix(in srgb, var(${meta.hue}) 45%, transparent)` }}>
                                {meta.glyph} {meta.label}
                            </span>
                            <span className="ent-pill ent-pill--accent">{root.entityName}</span>
                            <span className="ent-pill">глубина {depth + 1}</span>
                            {tree.maxDepth !== undefined && <span className="ent-pill">maxDepth {tree.maxDepth}</span>}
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
                                    const ok = await copyText(treeFqid(schema, tree.id));
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}
                            >{treeFqid(schema, tree.id)} ⧉</button>
                            <span> · {root.leafCount} листьев · использований: {usages.length}</span>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию дерева со всей иерархией и сортировкой"
                            onClick={() => {
                                let newId: string | null = null;
                                commit((d) => { newId = duplicateTree(d, tree.id); });
                                if (newId) { select(`tree:${newId}`); toast.success(`Создана копия «${newId}»`); }
                            }}
                        >⧉ Дублировать</button>
                        <button
                            className="ent-btn ent-btn--sm ent-btn--link"
                            title="Собрать готовое представление type: tree из этого дерева"
                            onClick={() => setViewGenOpen(true)}
                        >▤ Создать представление</button>
                        <div className="dt-pop-wrap" ref={exportRef}>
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
                            onClick={() => window.dispatchEvent(new CustomEvent(TREE_DELETE_EVENT, { detail: tree.id }))}
                        >× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку — больше места контенту'}
                        />
                    </div>
                </div>

                <div className="lnk-meta">
                    <Field
                        label="ID дерева"
                        help={<>Data ID, до 30 символов. При переименовании обновятся ссылки в древовидных
                            представлениях, виджетах группировки, столбцах «путь в дереве» и примесях
                            {usages.length ? ` (${usages.length})` : ''}.</>}
                    >
                        <InlineText
                            mono
                            value={tree.id}
                            validate={(v) => {
                                const err = validateTreeId(v);
                                if (err) return err;
                                if (takenIds.has(v)) return 'Дерево с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === tree.id) return;
                                let refs = 0;
                                commit((d) => { refs = renameTree(d, tree.id, v); });
                                select(`tree:${v}`);
                                toast.success(`ID изменён на «${v}»`, refs ? `Обновлено ссылок: ${refs}` : undefined);
                            }}
                        />
                    </Field>
                    <Field label="Название">
                        <InlineText
                            value={tree.name ?? ''}
                            placeholder="Отображаемое имя дерева"
                            onCommit={(v) => commit((d) => updateTreeField(d, tree.id, 'name', v || undefined))}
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

            {tab === 'hierarchy' && (
                <>
                    {hierarchyIssues.length > 0 && (
                        <div className="trn-issues">
                            <IssueList
                                issues={hierarchyIssues}
                                onJump={(index) => {
                                    const key = hierarchyIssues[index]?.nodeKey;
                                    if (key) select(`tree:${tree.id}/node:${key}`);
                                }}
                            />
                        </div>
                    )}
                    <div className="ent-main__fill">
                        <TreeHierarchyTab
                            tree={tree}
                            selectedKey={nodeKey}
                            onSelect={(key) => select(key ? `tree:${tree.id}/node:${key}` : `tree:${tree.id}`)}
                        />
                    </div>
                </>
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

            {(tab === 'sorting' || tab === 'usages') && (
                <div className="ent-main__scroll ent-scroll" key={`${tree.id}:${tab}`}>
                    {tab === 'sorting' && <TreeSortingTab tree={tree} />}
                    {tab === 'usages' && (
                        <TreeUsagesTab tree={tree} onCreateView={() => setViewGenOpen(true)} />
                    )}
                </div>
            )}

            <TreeViewGeneratorModal
                open={viewGenOpen}
                tree={tree}
                onClose={() => setViewGenOpen(false)}
            />
        </>
    );
};
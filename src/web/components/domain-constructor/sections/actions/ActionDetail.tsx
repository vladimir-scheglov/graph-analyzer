import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, downloadText, safeFileName } from '../../ui/text-io';
import { cx, EmptyState, Field, InlineText } from '../entities/ui';
import { ActionParamsTab } from './ActionParamsTab';
import { ActionReachTab } from './ActionReachTab';
import { buildPlacementIndex, diagnosePlacement } from './action-reachability';
import {
    actionFqid, actionIndexAvailable, entityInfo, exportActionAsJson, exportActionAsYaml,
    findPublishedAction, fqidOf, typeMeta, validateAction, validateActionId,
} from './action-model';
import { duplicateAction, readAction, renameAction, updateActionField } from './actions-handlers';
import { ACT_DELETE_EVENT } from './ActionsSection';
import {
    useClickOutside
} from '../../ui/use-click-outside';
import { useCollapsed, CollapseButton } from '../../ui/collapse';


type Tab = 'params' | 'reach' | 'yaml';

export const ActionDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [tab, setTab] = useState<Tab>('params');
    const [exportOpen, setExportOpen] = useState(false);
    const exportRef = useClickOutside<HTMLDivElement>(exportOpen, () => setExportOpen(false));

    const actionId = selectionKey?.startsWith('action:')
        ? selectionKey.slice('action:'.length).split('/')[0]
        : null;

    useEffect(() => { setTab('params'); }, [actionId]);

    const raw = useMemo(
        () => (actionId ? readAction(doc, actionId) : null), [doc, schema, actionId],
    );
    const issues = useMemo(
        () => (raw ? validateAction(schema, modelIndex, raw) : []), [schema, modelIndex, raw],
    );
    const placementIndex = useMemo(() => buildPlacementIndex(schema, doc), [schema, doc]);
    const placementIssues = useMemo(
        () => (actionId ? diagnosePlacement(placementIndex, actionId) : []),
        [placementIndex, actionId],
    );
    const placementCount = useMemo(
        () => (actionId ? (placementIndex.placements.get(actionId.toLowerCase()) ?? []).length : 0),
        [placementIndex, actionId],
    );
    const unplaced = placementIssues.some((i) => i.severity === 'warning');
    const yaml = useMemo(
        () => (actionId && tab === 'yaml' ? exportActionAsYaml(doc, actionId) : ''),
        [doc, schema, actionId, tab],
    );

    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.action`);

    if (!actionId || !raw) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="▶"
                    title={actionId ? `Действие «${actionId}» не найдено` : 'Выберите действие слева'}
                    hint="Действия определяют, что пользователь может сделать с объектами: открыть карточку, отредактировать, удалить, запустить сценарий или перевести статус."
                />
            </div>
        );
    }

    const meta = typeMeta(String(raw.type ?? ''));
    const entity = typeof raw.entity === 'string' ? raw.entity : '';
    const entityName = entity ? entityInfo(schema, modelIndex, fqidOf(schema, entity)).name : '';
    const indexed = actionIndexAvailable(modelIndex);
    const published = !!findPublishedAction(schema, modelIndex, actionId);
    const errors = issues.filter((i) => i.severity === 'error').length;
    const takenIds = new Set(schema.actions.filter((a) => a.id !== actionId).map((a) => a.id));

    const doExport = async (kind: 'yaml-copy' | 'yaml-file' | 'json-copy' | 'json-file') => {
        setExportOpen(false);
        const isJson = kind.startsWith('json');
        const text = isJson ? exportActionAsJson(doc, actionId) : exportActionAsYaml(doc, actionId);
        if (kind.endsWith('copy')) {
            const ok = await copyText(text);
            toast[ok ? 'success' : 'error'](ok ? `${isJson ? 'JSON' : 'YAML'} скопирован` : 'Не удалось скопировать');
        } else {
            downloadText(`${safeFileName(actionId)}.${isJson ? 'json' : 'yaml'}`, text, isJson ? 'application/json' : 'application/yaml');
        }
    };

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'params', label: 'Параметры', count: null, issues: errors },
        { key: 'reach', label: 'Где вызывается', count: placementCount, issues: unplaced ? 1 : 0 },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: `linear-gradient(135deg, var(${meta.hue}), var(--ent-primary), var(--ent-violet))` }}
                    >{meta.glyph}</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {String(raw.name ?? '') || actionId}
                            <span
                                className="ent-pill"
                                style={{ color: `var(${meta.hue})`, borderColor: `color-mix(in srgb, var(${meta.hue}) 45%, transparent)` }}
                                title={meta.hint}
                            >{meta.glyph} {meta.label}</span>
                            {entity && <span className="ent-pill ent-pill--accent">{entityName}</span>}
                            {indexed && (published
                                ? <span className="ent-pill ent-pill--warn" title="Действие есть в опубликованной модели инсталляции">🔒 опубликовано</span>
                                : <span className="ent-pill ent-pill--draft" title="Действия нет в опубликованной модели инсталляции">новое</span>)}
                            {errors > 0 && <span className="ent-pill ent-pill--danger">✕ {errors}</span>}
                            {unplaced && (
                                <span className="ent-pill ent-pill--warn" title="Действие не размещено ни в одном представлении">
                                    ⚠ не размещено
                                </span>
                            )}
                        </h2>
                        <div className="ent-header__sub">
                            <button
                                type="button"
                                className="ent-header__fqid"
                                title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(actionFqid(schema, actionId));
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}
                            >{actionFqid(schema, actionId)} ⧉</button>
                            <span> · мест вызова: {placementCount}</span>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию действия со всеми параметрами"
                            onClick={() => {
                                let newId: string | null = null;
                                commit((d) => { newId = duplicateAction(d, actionId); });
                                if (newId) { select(`action:${newId}`); toast.success(`Создана копия «${newId}»`); }
                            }}
                        >⧉ Дублировать</button>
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
                            onClick={() => window.dispatchEvent(new CustomEvent(ACT_DELETE_EVENT, { detail: actionId }))}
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
                        label="ID действия"
                        help={<>View ID, до 63 символов. При переименовании обновятся ссылки в меню панелей,
                            виджетах действий, действиях строк, примесях и правилах доступа.</>}
                    >
                        <InlineText
                            mono
                            value={actionId}
                            validate={(v) => {
                                const e = validateActionId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Действие с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === actionId) return;
                                let refs = 0;
                                commit((d) => { refs = renameAction(d, actionId, v); });
                                select(`action:${v}`);
                                toast.success(`ID изменён на «${v}»`, refs ? `Обновлено ссылок: ${refs}` : undefined);
                            }}
                        />
                    </Field>
                    <Field label="Название" help="Используется, если у элемента управления не задан собственный label.">
                        <InlineText
                            value={String(raw.name ?? '')}
                            placeholder="Отображаемое имя действия"
                            onCommit={(v) => commit((d) => updateActionField(d, actionId, 'name', v || undefined))}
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

            {tab === 'params' && (
                <div className="ent-main__scroll ent-scroll" key={actionId}>
                    <ActionParamsTab actionId={actionId} raw={raw} />
                </div>
            )}

            {tab === 'reach' && (
                <div className="ent-main__scroll ent-scroll">
                    <ActionReachTab actionId={actionId} index={placementIndex} />
                </div>
            )}

            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`Действие ${actionId}`}
                        filename={`${safeFileName(actionId)}.yaml`}
                        emptyHint="Действие ещё не записано в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}
        </>
    );
};
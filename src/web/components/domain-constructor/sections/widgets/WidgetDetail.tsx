import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { cx, EmptyState, Field, FormSection, InlineText, IssueList, Kbd } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import {
    deleteWidget, duplicateWidget, exportWidgetYaml,
    findWidgetUsages, renameWidget, updateWidgetField, validateWidget, validateWidgetId,
} from './widgets-handlers';

type Tab = 'main' | 'usages' | 'yaml';

export const WidgetDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>('main');
    const [pendingDelete, setPendingDelete] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.widget');

    const widgetId = selectionKey?.startsWith('widget:')
        ? selectionKey.slice('widget:'.length).split('/')[0]
        : null;

    useEffect(() => { setTab('main'); }, [widgetId]);

    const widget = useMemo(
        () => (widgetId ? schema.widgets.find((w) => w.id === widgetId) ?? null : null),
        [schema.widgets, widgetId],
    );
    const allIds = useMemo(() => schema.widgets.map((w) => w.id), [schema.widgets]);
    const issues = useMemo(
        () => (widget ? validateWidget(schema, widget, allIds) : []),
        [schema, widget, allIds],
    );
    const usages = useMemo(
        () => (widgetId ? findWidgetUsages(schema, widgetId) : []),
        [schema, widgetId],
    );
    const yaml = useMemo(
        () => (widgetId && tab === 'yaml' ? exportWidgetYaml(doc, widgetId) : ''),
        [doc, widgetId, tab],
    );

    if (!widgetId || !widget) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="▦"
                    title={widgetId ? `Виджет «${widgetId}» не найден` : 'Выберите виджет слева'}
                    hint="Доменные виджеты — переиспользуемые элементы уровня домена (тип card), ссылаются на действие и открываются из представлений."
                />
            </div>
        );
    }

    const errors = issues.filter((i) => i.severity === 'error').length;
    const warnings = issues.filter((i) => i.severity === 'warning').length;
    const takenIds = new Set(allIds.filter((x) => x !== widget.id));
    const fqid = `${schema.metadata.id}/${widget.id}`;

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'main', label: 'Основное', count: null, issues: issues.length },
        { key: 'usages', label: 'Использование', count: usages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: 'linear-gradient(135deg, var(--ent-orange), var(--ent-primary), var(--ent-cyan))' }}
                    >▦</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {widget.label || widget.id}
                            <span className="ent-pill ent-pill--accent">▦ виджет</span>
                            <span className="ent-pill">{widget.type}</span>
                            {usages.length > 0
                                ? <span className="ent-pill ent-pill--kind" title="Используется представлениями">⚡ {usages.length}</span>
                                : <span className="ent-pill">не используется</span>}
                            {errors > 0 && <span className="ent-pill ent-pill--danger">✕ {errors}</span>}
                            {warnings > 0 && errors === 0 && <span className="ent-pill ent-pill--warn">⚠ {warnings}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <button
                                type="button"
                                className="ent-header__fqid"
                                title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(fqid);
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}
                            >{fqid} ⧉</button>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию виджета"
                            onClick={() => {
                                let nid: string | null = null;
                                commit((d) => { nid = duplicateWidget(d, widget.id); });
                                if (nid) { select(`widget:${nid}`); toast.success(`Создана копия «${nid}»`); }
                            }}
                        >⧉ Дублировать</button>
                        <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => setPendingDelete(true)}>× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку'}
                        />
                    </div>
                </div>

                <div className="lnk-meta">
                    <Field label="ID виджета" help="Data ID, до 30 символов. При переименовании обновятся ссылки в представлениях.">
                        <InlineText
                            mono
                            value={widget.id}
                            validate={(v) => {
                                const e = validateWidgetId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Виджет с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === widget.id) return;
                                let n = 0;
                                commit((d) => { n = renameWidget(d, widget.id, v); });
                                select(`widget:${v}`);
                                toast.success(`ID изменён на «${v}»`, n ? `Обновлено ссылок: ${n}` : undefined);
                            }}
                        />
                    </Field>
                    <Field label="Заголовок (label)">
                        <InlineText
                            value={widget.label ?? ''}
                            placeholder="Карточка устройства"
                            onCommit={(v) => commit((d) => updateWidgetField(d, widget.id, 'label', v || undefined))}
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

            {tab === 'main' && (
                <div className="ent-main__scroll ent-scroll" key={widget.id}>
                    <div className="act-params">
                        {issues.length > 0 && <IssueList issues={issues} />}

                        <FormSection title="Параметры" icon="▦" hint="Доменный виджет типа card.">
                            <div className="ent-grid ent-grid--1">
                                <Field label="Тип" help="Платформа пока поддерживает только card.">
                                    <InlineText
                                        value={widget.type}
                                        onCommit={(v) => commit((d) => updateWidgetField(d, widget.id, 'type', v || 'card'))}
                                    />
                                </Field>
                                <Field label="Действие (action)" help="Действие, которое открывает виджет.">
                                    <select
                                        className="ent-input"
                                        value={widget.action ?? ''}
                                        onChange={(e) => commit((d) => updateWidgetField(d, widget.id, 'action', e.target.value || undefined))}
                                    >
                                        <option value="">— не выбрано —</option>
                                        {schema.actions.map((a) => (
                                            <option key={a.id} value={a.id}>{a.name || a.id} ({a.id})</option>
                                        ))}
                                    </select>
                                </Field>
                                <Field label="Иконка (icon)" help="Ссылка на медиа-ресурс с изображением.">
                                    <InlineText
                                        value={widget.icon ?? ''}
                                        placeholder="mediaIcon"
                                        onCommit={(v) => commit((d) => updateWidgetField(d, widget.id, 'icon', v || undefined))}
                                    />
                                </Field>
                                <Field label="Описание">
                                    <InlineText
                                        multiline
                                        value={widget.description ?? ''}
                                        placeholder="Назначение виджета"
                                        onCommit={(v) => commit((d) => updateWidgetField(d, widget.id, 'description', v || undefined))}
                                    />
                                </Field>
                            </div>
                        </FormSection>
                    </div>
                </div>
            )}

            {tab === 'usages' && (
                <div className="ent-main__scroll ent-scroll">
                    <div className="act-params">
                        {usages.length === 0 ? (
                            <EmptyState
                                icon="⚡"
                                title="Виджет не используется"
                                hint="Доменный виджет открывается из представлений через ссылку widget/card."
                                action={
                                    <button className="ent-btn ent-btn--primary" onClick={() => setActiveTab('views')}>
                                        К представлениям →
                                    </button>
                                }
                            />
                        ) : (
                            <div className="ent-constraints">
                                {usages.map((u, i) => (
                                    <div key={`${u.section ?? 'views'}-${u.viewId}-${i}`} className="ent-constraint">
                                        <div className="ent-constraint__head">
                                            <span className="ent-constraint__kind">▦</span>
                                            <b>{u.viewName || u.viewId}</b>
                                            <span className="ent-pill">{u.kind}</span>
                                            <div className="ent-toolbar__spacer" />
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => {
                                                    if (u.section === 'uiRules') { select(`uiRule:${u.viewId}`); setActiveTab('uiRules'); }
                                                    else if (u.section === 'mixins') { select(`mixin:${u.viewId}`); setActiveTab('mixins'); }
                                                    else if (u.section === 'actions') { select(`action:${u.viewId}`); setActiveTab('actions'); }
                                                    else { select(`view:${u.viewId}`); setActiveTab('views'); }
                                                }}
                                            >{u.section === 'uiRules' ? 'Открыть правило →'
                                                : u.section === 'mixins' ? 'Открыть примесь →'
                                                : u.section === 'actions' ? 'Открыть действие →'
                                                : 'Открыть представление →'}</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`Виджет ${widget.id}`}
                        filename={`${safeFileName(widget.id)}.yaml`}
                        emptyHint="Виджет ещё не записан в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить виджет «${widget.id}»?`}
                description={
                    <div className="ent">
                        {usages.length > 0 ? (
                            <p>Используется в <b>{usages.length}</b> представлениях — ссылки станут битыми.</p>
                        ) : (
                            <p>Виджет будет удалён из схемы домена.</p>
                        )}
                        <p className="ent-hint">Отмена — <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd>.</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => deleteWidget(d, widget.id));
                    select(null);
                    toast.success(`Виджет «${widget.id}» удалён`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(false);
                }}
            />
        </>
    );
};
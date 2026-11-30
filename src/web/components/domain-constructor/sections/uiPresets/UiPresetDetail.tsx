import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { cx, EmptyState, Field, InlineText, Kbd } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import { UiPresetPropsTab } from './UiPresetPropsTab';
import {
    deleteUiPreset, duplicateUiPreset, exportUiPresetYaml,
    findPresetUsages, findUiPresetIndex, renameUiPreset, validateUiPresetId,
} from './uiPresets-handlers';
import { validateUiPreset } from './uiPreset-model';

type Tab = 'props' | 'usages' | 'yaml';

const KIND_GLYPH: Record<string, string> = { widgets: '▦', groups: '⊞', columns: '☰' };

export const UiPresetDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>('props');
    const [pendingDelete, setPendingDelete] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.uipreset');

    const presetId = selectionKey?.startsWith('uiPreset:')
        ? selectionKey.slice('uiPreset:'.length).split('/')[0]
        : null;

    useEffect(() => { setTab('props'); }, [presetId]);

    const preset = useMemo(
        () => (presetId ? schema.uiPresets.find((p) => p.id === presetId) ?? null : null),
        [schema.uiPresets, presetId],
    );
    const allIds = useMemo(() => schema.uiPresets.map((p) => p.id), [schema.uiPresets]);
    const issues = useMemo(
        () => (preset ? validateUiPreset(schema, preset, allIds) : []),
        [schema, preset, allIds],
    );
    const usages = useMemo(
        () => (presetId ? findPresetUsages(schema, presetId) : []),
        [schema, presetId],
    );
    const yaml = useMemo(
        () => (presetId && tab === 'yaml' ? exportUiPresetYaml(doc, presetId) : ''),
        [doc, presetId, tab],
    );

    if (!presetId || !preset) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="◆"
                    title={presetId ? `Пресет «${presetId}» не найден` : 'Выберите пресет слева'}
                    hint="Пресеты — именованные наборы свойств внешнего вида (цвет, начертание, заливка, свёрнутость группы). Применяются к виджетам, группам и колонкам через UI-правила."
                />
            </div>
        );
    }

    const errors = issues.filter((i) => i.severity === 'error').length;
    const warnings = issues.filter((i) => i.severity === 'warning').length;
    const propCount = preset.propsArray ? preset.propsArray.length : Object.keys(preset.props ?? {}).length;
    const domainId = schema.metadata.id.toLowerCase();
    const indexed = ((modelIndex as any).uiPresets ?? []).length > 0;
    const published = ((modelIndex as any).uiPresets ?? []).some(
        (p: any) => p.id === preset.id && String(p.domainId ?? '').toLowerCase() === domainId,
    );
    const takenIds = new Set(allIds.filter((x) => x !== preset.id));
    const fqid = `${schema.metadata.id}/${preset.id}`;

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'props', label: 'Свойства', count: propCount, issues: issues.length },
        { key: 'usages', label: 'Использование', count: usages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: 'linear-gradient(135deg, var(--ent-violet), var(--ent-primary), var(--ent-cyan))' }}
                    >◆</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {preset.name || preset.id}
                            <span className="ent-pill ent-pill--accent">◆ пресет</span>
                            <span className="ent-pill">{propCount} свойств</span>
                            {usages.length > 0
                                ? <span className="ent-pill ent-pill--kind" title="Используется в UI-правилах">⚡ {usages.length}</span>
                                : <span className="ent-pill" title="Не используется ни одним правилом">не используется</span>}
                            {indexed && (published
                                ? <span className="ent-pill ent-pill--warn" title="Есть в опубликованной модели">🔒 опубликовано</span>
                                : <span className="ent-pill ent-pill--draft" title="Нет в опубликованной модели">новое</span>)}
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
                            title="Создать копию пресета"
                            onClick={() => {
                                let nid: string | null = null;
                                commit((d) => { nid = duplicateUiPreset(d, preset.id); });
                                if (nid) { select(`uiPreset:${nid}`); toast.success(`Создана копия «${nid}»`); }
                            }}
                        >⧉ Дублировать</button>
                        <button
                            className="ent-btn ent-btn--danger ent-btn--sm"
                            onClick={() => setPendingDelete(true)}
                        >× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку'}
                        />
                    </div>
                </div>

                <div className="lnk-meta">
                    <Field
                        label="ID пресета"
                        help="Data ID, до 30 символов. При переименовании обновятся ссылки в UI-правилах."
                    >
                        <InlineText
                            mono
                            value={preset.id}
                            validate={(v) => {
                                const e = validateUiPresetId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Пресет с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === preset.id) return;
                                let n = 0;
                                commit((d) => { n = renameUiPreset(d, preset.id, v); });
                                select(`uiPreset:${v}`);
                                toast.success(`ID изменён на «${v}»`, n ? `Обновлено ссылок в правилах: ${n}` : undefined);
                            }}
                        />
                    </Field>
                    <Field label="Название" help="Платформа игнорирует name — только для удобства в конструкторе.">
                        <InlineText
                            value={preset.name ?? ''}
                            placeholder="Название пресета"
                            onCommit={(v) => commit((d) => {
                                const i = findUiPresetIndex(d, preset.id);
                                if (i < 0) return;
                                if (v) d.set(['uiPresets', i, 'name'], v);
                                else d.doc.deleteIn(['uiPresets', i, 'name']);
                            })}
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

            {tab === 'props' && (
                <div className="ent-main__scroll ent-scroll" key={preset.id}>
                    <UiPresetPropsTab preset={preset} issues={issues} />
                </div>
            )}

            {tab === 'usages' && (
                <div className="ent-main__scroll ent-scroll">
                    <div className="act-params">
                        {usages.length === 0 ? (
                            <EmptyState
                                icon="⚡"
                                title="Пресет не используется"
                                hint="Откройте UI-правило и добавьте пресет к виджету, группе или колонке на вкладке «Объекты»."
                                action={
                                    <button className="ent-btn ent-btn--primary" onClick={() => setActiveTab('uiRules')}>
                                        К UI-правилам →
                                    </button>
                                }
                            />
                        ) : (
                            <div className="ent-constraints">
                                {usages.map((u, i) => (
                                    <div key={`${u.ruleId}-${u.kind}-${u.objectId}-${i}`} className="ent-constraint">
                                        <div className="ent-constraint__head">
                                            <span className="ent-constraint__kind">{KIND_GLYPH[u.kind] ?? '▦'}</span>
                                            <code className="ent-inline ent-inline--mono ent-inline--static">{u.objectId}</code>
                                            <span className="ent-hint">в правиле</span>
                                            <b>{u.ruleName || u.ruleId}</b>
                                            <div className="ent-toolbar__spacer" />
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => { select(`uiRule:${u.ruleId}`); setActiveTab('uiRules'); }}
                                            >Открыть правило →</button>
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
                        title={`Пресет ${preset.id}`}
                        filename={`${safeFileName(preset.id)}.yaml`}
                        emptyHint="Пресет ещё не записан в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить пресет «${preset.id}»?`}
                description={
                    <div className="ent">
                        {usages.length > 0 ? (
                            <p>
                                Пресет используется в <b>{usages.length}</b> местах UI-правил —
                                ссылки станут битыми, публикация схемы будет отклонена.
                            </p>
                        ) : (
                            <p>Пресет будет удалён из схемы домена.</p>
                        )}
                        <p className="ent-hint">Отмена — <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd>.</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => deleteUiPreset(d, preset.id));
                    select(null);
                    toast.success(`Пресет «${preset.id}» удалён`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(false);
                }}
            />
        </>
    );
};

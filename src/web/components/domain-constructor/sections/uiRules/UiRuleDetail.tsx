import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { cx, EmptyState, Field, InlineText, Kbd } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import { UiRuleMainTab } from './UiRuleMainTab';
import { UiRuleObjectsTab } from './UiRuleObjectsTab';
import { UiRuleConditionTab } from './UiRuleConditionTab';
import {
    deleteUiRule, duplicateUiRule, exportUiRuleYaml, moveUiRule, renameUiRule,
    updateUiRuleTop, EFFECT_META, TARGET_META, validateUiRuleId,
} from './uiRules-handlers';
import { validateUiRule } from './uiRule-validation';
import { RetargetUiRuleModal } from './RetargetUiRuleModal';
import { ConfirmDialog } from '../../ui/ConfirmDialog';

type Tab = 'main' | 'objects' | 'condition' | 'yaml';

export const UiRuleDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [tab, setTab] = useState<Tab>('main');
    const [pendingDelete, setPendingDelete] = useState(false);
    const [retargetOpen, setRetargetOpen] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.uirule');

    const ruleId = selectionKey?.startsWith('uiRule:')
        ? selectionKey.slice('uiRule:'.length).split('/')[0]
        : null;

    useEffect(() => { setTab('main'); }, [ruleId]);

    const rule = useMemo(
        () => (ruleId ? schema.uiRules.find((r) => r.id === ruleId) ?? null : null),
        [schema.uiRules, ruleId],
    );
    const allIds = useMemo(() => schema.uiRules.map((r) => r.id), [schema.uiRules]);
    const issues = useMemo(
        () => (rule ? validateUiRule(schema, rule, allIds) : []),
        [schema, rule, allIds],
    );
    const yaml = useMemo(
        () => (ruleId && tab === 'yaml' ? exportUiRuleYaml(doc, ruleId) : ''),
        [doc, ruleId, tab],
    );

    if (!ruleId || !rule) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="⚡"
                    title={ruleId ? `Правило «${ruleId}» не найдено` : 'Выберите правило слева'}
                    hint="UI-правила меняют интерфейс по условию: скрывают и показывают виджеты, группы и колонки, переводят их в режим чтения. В отличие от правил данных, на API они не влияют."
                />
            </div>
        );
    }

    const em = EFFECT_META[rule.effect];
    const tm = TARGET_META[rule.target];
    const errors = issues.filter((i) => i.severity === 'error').length;
    const warnings = issues.filter((i) => i.severity === 'warning').length;
    const objectCount = (rule.widgets?.length ?? 0) + (rule.groups?.length ?? 0) + (rule.columns?.length ?? 0);
    const priority = schema.uiRules.findIndex((r) => r.id === rule.id);
    const domainId = schema.metadata.id.toLowerCase();
    const indexed = (modelIndex.uiRules ?? []).length > 0;
    const published = (modelIndex.uiRules ?? []).some(
        (r) => r.id === rule.id && String(r.domainId ?? '').toLowerCase() === domainId,
    );
    const takenIds = new Set(allIds.filter((x) => x !== rule.id));
    const fqid = `${schema.metadata.id}/${rule.id}`;

    const issuesFor = (t: Tab) => issues.filter((i) => (i.tab ?? 'main') === t).length;

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'main', label: 'Основное', count: null, issues: issuesFor('main') },
        { key: 'objects', label: 'Объекты', count: objectCount, issues: issuesFor('objects') },
        { key: 'condition', label: 'Условие', count: null, issues: issuesFor('condition') },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: `linear-gradient(135deg, var(${em?.hue ?? '--ent-primary'}), var(--ent-primary), var(--ent-violet))` }}
                    >{em?.glyph ?? '⚡'}</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {rule.name || rule.id}
                            <span
                                className="ent-pill"
                                style={{ color: `var(${em?.hue ?? '--ent-faint'})`, borderColor: `color-mix(in srgb, var(${em?.hue ?? '--ent-faint'}) 45%, transparent)` }}
                                title={em?.hint}
                            >{em?.glyph} {em?.label ?? rule.effect}</span>
                            <span className="ent-pill" title={tm?.hint}>{tm?.glyph} {tm?.label ?? rule.target}</span>
                            {rule.view && <span className="ent-pill ent-pill--accent">{rule.view}</span>}
                            {indexed && (published
                                ? <span className="ent-pill ent-pill--warn" title="Правило есть в опубликованной модели инсталляции">🔒 опубликовано</span>
                                : <span className="ent-pill ent-pill--draft" title="Правила нет в опубликованной модели инсталляции">новое</span>)}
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
                            <span> · приоритет: {priority + 1} из {schema.uiRules.length}</span>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-iconbtn"
                            title="Выше в схеме — ниже приоритет"
                            disabled={priority <= 0}
                            onClick={() => commit((d) => moveUiRule(d, priority, priority - 1))}
                        >↑</button>
                        <button
                            className="ent-iconbtn"
                            title="Ниже в схеме — выше приоритет"
                            disabled={priority >= schema.uiRules.length - 1}
                            onClick={() => commit((d) => moveUiRule(d, priority, priority + 1))}
                        >↓</button>
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию правила"
                            onClick={() => {
                                let newId: string | null = null;
                                commit((d) => { newId = duplicateUiRule(d, rule.id); });
                                if (newId) { select(`uiRule:${newId}`); toast.success(`Создана копия «${newId}»`); }
                            }}
                        >⧉ Дублировать</button>
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию правила для другого представления"
                            onClick={() => setRetargetOpen(true)}
                        >→ В другой view</button>
                        <button
                            className="ent-btn ent-btn--danger ent-btn--sm"
                            onClick={() => setPendingDelete(true)}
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
                        label="ID правила"
                        help="Data ID, до 30 символов. Правила применяются в порядке объявления: ниже в схеме — выше приоритет."
                    >
                        <InlineText
                            mono
                            value={rule.id}
                            validate={(v) => {
                                const e = validateUiRuleId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Правило с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === rule.id) return;
                                commit((d) => renameUiRule(d, rule.id, v));
                                select(`uiRule:${v}`);
                                toast.success(`ID изменён на «${v}»`);
                            }}
                        />
                    </Field>
                    <Field label="Название" help="Отображается в конструкторе; в интерфейс не выводится.">
                        <InlineText
                            value={rule.name ?? ''}
                            placeholder="Название правила"
                            onCommit={(v) => commit((d) => updateUiRuleTop(d, rule.id, 'name', v || undefined))}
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
                <div className="ent-main__scroll ent-scroll" key={rule.id}>
                    <UiRuleMainTab rule={rule} issues={issues} />
                </div>
            )}
            {tab === 'objects' && (
                <div className="ent-main__scroll ent-scroll">
                    <UiRuleObjectsTab rule={rule} issues={issues} />
                </div>
            )}
            {tab === 'condition' && (
                <div className="ent-main__scroll ent-scroll">
                    <UiRuleConditionTab rule={rule} />
                </div>
            )}
            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`Правило ${rule.id}`}
                        filename={`${safeFileName(rule.id)}.yaml`}
                        emptyHint="Правило ещё не записано в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            <RetargetUiRuleModal
                open={retargetOpen}
                onClose={() => setRetargetOpen(false)}
                rule={rule}
            />

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить UI-правило «${rule.id}»?`}
                description={
                    <div className="ent">
                        <p>Правило будет удалено из схемы домена. Скрытые им элементы интерфейса снова станут видимыми.</p>
                        <p className="ent-hint">Отмена — <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd>.</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => deleteUiRule(d, rule.id));
                    select(null);
                    toast.success(`Правило «${rule.id}» удалено`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(false);
                }}
            />
        </>
    );
};

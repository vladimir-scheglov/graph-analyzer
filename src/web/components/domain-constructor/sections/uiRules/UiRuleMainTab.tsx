import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EntitySelect } from '../../ui/EntitySelect';
import { LinkageSelect } from '../../ui/LinkageSelect';
import { SchemaSelect, type SchemaSelectOption } from '../../ui/SchemaSelect';
import { ViewSelect } from '../../ui/ViewSelect';
import type { UiRuleSchema } from '../../types';
import { cx, Field, FormSection, InlineText, IssueList, Segmented } from '../entities/ui';
import {
    EFFECT_META, PLATFORM_EFFECTS, TARGET_META,
    removeUiRuleLegacyField, setUiRuleContextData, setUiRuleContextViews,
    setUiRuleEffect, setUiRuleTarget, updateUiRuleTop,
    type UiRuleLegacyField,
} from './uiRules-handlers';
import type { UiRuleIssue } from './uiRule-validation';

interface Props {
    rule: UiRuleSchema;
    issues: UiRuleIssue[];
}

/** Вложенные карточки (panel/modal/page) представлений сущности текущего домена. */
export const InnerViewSelect: FC<{
    value: string | null;
    onChange: (v: string | null) => void;
    placeholder?: string;
    /** Ограничить карточками конкретного представления сущности. */
    entityViewId?: string;
}> = ({ value, onChange, placeholder, entityViewId }) => {
    const schema = useEditorStore((s) => s.schema);
    const domain = schema.metadata.id.toLowerCase();

    const options = useMemo((): SchemaSelectOption[] => {
        const out: SchemaSelectOption[] = [];
        for (const v of schema.views) {
            if (v.type !== 'entity') continue;
            if (entityViewId && v.id !== entityViewId) continue;
            for (const c of (v.views ?? []) as any[]) {
                if (!c?.id) continue;
                out.push({
                    value: c.id,
                    name: c.label || c.id,
                    id: c.id,
                    domain,
                    hint: `${c.type ?? 'card'} · ${v.entity ?? ''}`,
                });
            }
        }
        return out;
    }, [schema.views, domain, entityViewId]);

    return (
        <SchemaSelect
            value={value}
            onChange={onChange}
            options={options}
            currentDomainId={domain}
            placeholder={placeholder ?? '— выберите карточку —'}
            title="Карточка сущности"
            ariaLabel="Карточка сущности"
        />
    );
};

export const UiRuleMainTab: FC<Props> = ({ rule, issues }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const mainIssues = issues.filter((i) => (i.tab ?? 'main') === 'main');

    const ownerViewId = useMemo(() => {
        if (!rule.view) return null;
        if (rule.target === 'list_view') {
            return schema.views.find((v) => v.id === rule.view)?.id ?? null;
        }
        for (const v of schema.views) {
            if (v.type === 'entity' && ((v.views ?? []) as any[]).some((c) => c?.id === rule.view)) {
                return v.id;
            }
        }
        return null;
    }, [schema.views, rule.view, rule.target]);

    const targetSupported = TARGET_META[rule.target]?.supported !== false;
    const effectSupported = EFFECT_META[rule.effect]?.supported !== false;
    const em = EFFECT_META[rule.effect];

    const legacy: Array<{ field: UiRuleLegacyField; label: string }> = [];
    if ((rule.operations ?? []).length > 0) legacy.push({ field: 'operations', label: 'rule.operations' });
    if ((rule.presets ?? []).length > 0) legacy.push({ field: 'presets', label: 'rule.presets' });
    if (rule.message) legacy.push({ field: 'message', label: 'rule.message' });
    if (rule.help) legacy.push({ field: 'help', label: 'rule.help' });

    const ctxViews = rule.contextViews ?? [];
    const ctxData = rule.contextData;

    // Черновая строка context.views: пустые ссылки в YAML не пишутся,
    // поэтому заготовка живёт в состоянии и коммитится после выбора карточки.
    const [draftCtxView, setDraftCtxView] = useState<string | null>(null);
    useEffect(() => { setDraftCtxView(null); }, [rule.id]);

    return (
        <div className="act-params">
            {mainIssues.length > 0 && (
                <IssueList issues={mainIssues.map((i) => ({ severity: i.severity, message: i.message }))} />
            )}

            <FormSection title="Цель правила" icon="◈" hint="Какие элементы интерфейса меняет правило.">
                <Field label="Объект правила (target)">
                    <Segmented
                        className="ent-seg--wide"
                        active={rule.target === 'entity_view' || rule.target === 'list_view' ? rule.target : 'unsupported'}
                        onChange={(k) => {
                            if (k === 'unsupported') return;
                            commit((d) => setUiRuleTarget(d, rule.id, k as 'entity_view' | 'list_view'));
                        }}
                        tabs={[
                            { key: 'entity_view', label: '◈ Карточка сущности', title: TARGET_META.entity_view.hint },
                            { key: 'list_view', label: '☰ Список', title: TARGET_META.list_view.hint },
                            ...(!targetSupported ? [{ key: 'unsupported', label: `⚠ ${rule.target}` }] : []),
                        ]}
                    />
                </Field>
                {!targetSupported && (
                    <div className="ent-banner ent-banner--error">
                        Цель «{rule.target}» не поддерживается платформой — публикация схемы будет отклонена.
                        Выберите «Карточка сущности» или «Список».
                    </div>
                )}

                <Field
                    label="Представление (view)"
                    help={rule.target === 'list_view'
                        ? 'Списочное представление, колонки и панель действий которого меняет правило.'
                        : 'Карточка (panel / modal / page) внутри представления сущности.'}
                    actions={ownerViewId ? (
                        <button
                            className="ent-btn ent-btn--ghost ent-btn--sm"
                            title="Открыть представление в секции Views"
                            onClick={() => { select(`view:${ownerViewId}`); setActiveTab('views'); }}
                        >Открыть view →</button>
                    ) : undefined}
                >
                    {rule.target === 'list_view' ? (
                        <ViewSelect
                            value={rule.view || null}
                            onChange={(v) => commit((d) => updateUiRuleTop(d, rule.id, 'view', v ?? ''))}
                            filterType={['list']}
                            allowOtherDomains={false}
                        />
                    ) : (
                        <InnerViewSelect
                            value={rule.view || null}
                            onChange={(v) => commit((d) => updateUiRuleTop(d, rule.id, 'view', v ?? ''))}
                        />
                    )}
                </Field>

                <Field label="Эффект" help={em?.hint}>
                    <Segmented
                        className="ent-seg--wide"
                        active={effectSupported ? rule.effect : 'unsupported'}
                        onChange={(k) => {
                            if (k === 'unsupported') return;
                            commit((d) => setUiRuleEffect(d, rule.id, k as typeof PLATFORM_EFFECTS[number]));
                        }}
                        tabs={[
                            ...PLATFORM_EFFECTS.map((e) => ({
                                key: e,
                                label: `${EFFECT_META[e].glyph} ${EFFECT_META[e].label}`,
                                title: EFFECT_META[e].hint,
                            })),
                            ...(!effectSupported ? [{ key: 'unsupported', label: `⚠ ${rule.effect}` }] : []),
                        ]}
                    />
                </Field>
                {!effectSupported && (
                    <div className="ent-banner ent-banner--error">
                        Эффект «{rule.effect}» есть только в требованиях — платформа его не поддерживает.
                        Выберите один из четырёх эффектов выше.
                    </div>
                )}
                <div className="ent-hint">
                    Пары эффектов образуют белый/чёрный список: <b>hidden</b> скрывает, <b>show</b> возвращает;
                    <b> readonly</b> запрещает редактирование, <b>editable</b> разрешает.
                    Правила ниже в схеме имеют более высокий приоритет.
                </div>
            </FormSection>

            <FormSection
                title="Контекст"
                icon="⌖"
                hint="Где и над какими данными применяется правило. Пусто — во всех представлениях карточки."
            >
                <Field
                    label="Данные контекста (context.data)"
                    help="Объект, над которым вычисляется условие: сущность или связь. Для карточек обычно совпадает с сущностью представления."
                >
                    <Segmented
                        active={ctxData?.type ?? 'none'}
                        onChange={(k) => commit((d) => setUiRuleContextData(
                            d, rule.id,
                            k === 'none' ? null : { type: k as 'entity' | 'linkage' },
                        ))}
                        tabs={[
                            { key: 'none', label: 'Не задан' },
                            { key: 'entity', label: '◈ Сущность' },
                            { key: 'linkage', label: '⇄ Связь' },
                        ]}
                    />
                </Field>
                {ctxData?.type === 'entity' && (
                    <Field label="Сущность контекста">
                        <EntitySelect
                            value={ctxData.entity ?? null}
                            onChange={(v) => commit((d) => setUiRuleContextData(d, rule.id, { type: 'entity', entity: v ?? undefined }))}
                        />
                    </Field>
                )}
                {ctxData?.type === 'linkage' && (
                    <Field label="Связь контекста">
                        <LinkageSelect
                            value={ctxData.linkage ?? null}
                            onChange={(v) => commit((d) => setUiRuleContextData(d, rule.id, { type: 'linkage', linkage: v ?? undefined }))}
                        />
                    </Field>
                )}

                <Field
                    label="Представления (context.views)"
                    help="Карточки (панель, модальное окно, страница), в которых применяется правило. Пусто — во всех."
                >
                    {ctxViews.length === 0 && (
                        <div className="ent-hint">Не задано — правило применяется во всех карточках.</div>
                    )}
                    {ctxViews.map((v, i) => (
                        <div key={i} className="ent-constraint" style={{ marginTop: 6 }}>
                            <div className="ent-constraint__head">
                                <span className="ent-constraint__kind">#{i + 1}</span>
                                <div className="ent-toolbar__spacer" />
                                <button
                                    className="ent-iconbtn ent-iconbtn--danger"
                                    title="Убрать из контекста"
                                    onClick={() => commit((d) => setUiRuleContextViews(d, rule.id, ctxViews.filter((_, j) => j !== i)))}
                                >×</button>
                            </div>
                            <InnerViewSelect
                                value={v || null}
                                onChange={(nv) => {
                                    const next = [...ctxViews];
                                    if (nv) next[i] = nv;
                                    else next.splice(i, 1);
                                    commit((d) => setUiRuleContextViews(d, rule.id, next));
                                }}
                            />
                        </div>
                    ))}
                    {draftCtxView !== null && (
                        <div className="ent-constraint" style={{ marginTop: 6 }}>
                            <div className="ent-constraint__head">
                                <span className="ent-constraint__kind">#{ctxViews.length + 1}</span>
                                <span className="ent-hint">выберите карточку…</span>
                                <div className="ent-toolbar__spacer" />
                                <button
                                    className="ent-iconbtn ent-iconbtn--danger"
                                    title="Отменить добавление"
                                    onClick={() => setDraftCtxView(null)}
                                >×</button>
                            </div>
                            <InnerViewSelect
                                value={draftCtxView || null}
                                onChange={(nv) => {
                                    if (nv) {
                                        commit((d) => setUiRuleContextViews(d, rule.id, [...ctxViews, nv]));
                                        setDraftCtxView(null);
                                    } else {
                                        setDraftCtxView('');
                                    }
                                }}
                            />
                        </div>
                    )}
                    <button
                        className="ent-btn ent-btn--sm"
                        style={{ marginTop: 8 }}
                        disabled={draftCtxView !== null}
                        onClick={() => setDraftCtxView('')}
                    >+ представление</button>
                </Field>
            </FormSection>

            <FormSection title="Описание" icon="✎">
                <Field label="Описание" help="Видно только в схеме домена, в интерфейс не выводится.">
                    <InlineText
                        multiline
                        value={rule.description ?? ''}
                        placeholder="Назначение правила"
                        onCommit={(v) => commit((d) => updateUiRuleTop(d, rule.id, 'description', v || undefined))}
                    />
                </Field>
            </FormSection>

            {legacy.length > 0 && (
                <FormSection title="Неподдерживаемые поля" icon="⚠" hint="Эти поля есть в требованиях, но платформа их отклоняет.">
                    <div className="ent-banner ent-banner--error">
                        В правиле найдены поля, которые платформа не поддерживает: {legacy.map((l) => l.label).join(', ')}.
                    </div>
                    <div className="ent-chips" style={{ marginTop: 8 }}>
                        {legacy.map((l) => (
                            <button
                                key={l.field}
                                className="ent-btn ent-btn--danger ent-btn--sm"
                                onClick={() => commit((d) => removeUiRuleLegacyField(d, rule.id, l.field))}
                            >× Удалить {l.label}</button>
                        ))}
                    </div>
                </FormSection>
            )}
        </div>
    );
};

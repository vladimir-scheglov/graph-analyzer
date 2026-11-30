import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { SchemaSelect, type SchemaSelectOption } from '../../ui/SchemaSelect';
import type { UiRuleSchema } from '../../types';
import { cx, EmptyState, FormSection, IssueList } from '../entities/ui';
import {
    addUiRuleObject, OBJECT_KIND_META, removeUiRuleObject, removeWidgetNested,
    setObjectPresets, type UiRuleObjectKind,
} from './uiRules-handlers';
import { resolveUiRuleContext, type UiRuleIssue, type UiRuleObjectOption } from './uiRule-validation';

interface Props {
    rule: UiRuleSchema;
    issues: UiRuleIssue[];
}

const KIND_HINT: Record<UiRuleObjectKind, string> = {
    widgets: 'Виджеты представления: атрибуты, действия, связи, история и другие.',
    groups: 'Группы (блоки, вкладки, формы): эффект применяется ко всем виджетам группы.',
    columns: 'Колонки таблицы списка. Скрытие колонки не ломает фильтры и сортировки.',
};

export const UiRuleObjectsTab: FC<Props> = ({ rule, issues }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const objectIssues = issues.filter((i) => i.tab === 'objects');
    const ctx = useMemo(() => resolveUiRuleContext(schema, rule), [schema, rule]);
    const presets = schema.uiPresets ?? [];

    const kinds: UiRuleObjectKind[] = rule.target === 'list_view'
        ? ['widgets', 'columns']
        : ['widgets', 'groups'];

    const itemsOf = (kind: UiRuleObjectKind): any[] => {
        const v = (rule as any)[kind];
        return Array.isArray(v) ? v : [];
    };

    return (
        <div className="act-params">
            {objectIssues.length > 0 && (
                <IssueList issues={objectIssues.map((i) => ({ severity: i.severity, message: i.message }))} />
            )}

            {ctx.viewMissing && rule.view && (
                <div className="ent-banner ent-banner--error">
                    Представление «{rule.view}» не найдено — список доступных объектов пуст.
                    Проверьте поле view на вкладке «Основное».
                </div>
            )}

            {kinds.map((kind) => {
                const meta = OBJECT_KIND_META[kind];
                const items = itemsOf(kind);
                const key = meta.key;
                const available = ctx[kind];
                const used = new Set(items.map((x) => x?.[key]).filter(Boolean));
                const options: SchemaSelectOption[] = available
                    .filter((o) => !used.has(o.id))
                    .map((o) => ({
                        value: o.id,
                        name: o.label && o.label !== o.id ? o.label : o.id,
                        id: o.id,
                        domain: schema.metadata.id.toLowerCase(),
                        hint: o.type,
                    }));

                return (
                    <FormSection
                        key={kind}
                        title={`${meta.label} (${items.length})`}
                        icon={meta.glyph}
                        hint={KIND_HINT[kind]}
                    >
                        <div className="uir-addrow">
                            <SchemaSelect
                                value={null}
                                onChange={(v) => { if (v) commit((d) => addUiRuleObject(d, rule.id, kind, v)); }}
                                options={options}
                                currentDomainId={schema.metadata.id.toLowerCase()}
                                placeholder={meta.addLabel}
                                title={meta.label}
                                ariaLabel={`Добавить: ${meta.label}`}
                                allowClear={false}
                            />
                        </div>
                        {items.length === 0 && (
                            <div className="ent-hint">
                                Не добавлено. Выберите объект из списка выше — он попадёт под действие эффекта «{rule.effect}».
                            </div>
                        )}
                        {items.map((it: any, i: number) => {
                            const id = String(it?.[key] ?? '');
                            const def = available.find((o) => o.id === id);
                            const missing = !ctx.viewMissing && !!ctx.view && !def;
                            const itemPresets: string[] = Array.isArray(it?.presets) ? it.presets : [];
                            return (
                                <div key={`${id}-${i}`} className={cx('ent-constraint', missing && 'ent-constraint--invalid')}>
                                    <div className="ent-constraint__head">
                                        <span className="ent-constraint__kind">{meta.glyph}</span>
                                        <code className="ent-inline ent-inline--mono ent-inline--static">{id || '—'}</code>
                                        {def?.type && <span className="ent-pill">{def.type}</span>}
                                        {def?.label && def.label !== id && (
                                            <span className="ent-hint">{def.label}</span>
                                        )}
                                        {missing && (
                                            <span className="ent-pill ent-pill--danger" title="Объект не найден в представлении">⚠ не найден</span>
                                        )}
                                        <div className="ent-toolbar__spacer" />
                                        <button
                                            className="ent-iconbtn ent-iconbtn--danger"
                                            title="Убрать из правила"
                                            onClick={() => commit((d) => removeUiRuleObject(d, rule.id, kind, i))}
                                        >×</button>
                                    </div>

                                    {kind === 'widgets' && it?.nested && (
                                        <div className="ent-banner ent-banner--error" style={{ marginTop: 6 }}>
                                            <span>nested не поддерживается платформой.</span>
                                            <button
                                                className="ent-btn ent-btn--danger ent-btn--sm"
                                                onClick={() => commit((d) => removeWidgetNested(d, rule.id, i))}
                                            >× Удалить nested</button>
                                        </div>
                                    )}

                                    {presets.length > 0 ? (
                                        <div className="ent-chips" style={{ marginTop: 6 }}>
                                            <span className="ent-hint">Пресеты:</span>
                                            <button
                                                className="ent-btn ent-btn--ghost ent-btn--sm"
                                                title="Открыть секцию пресетов"
                                                onClick={() => setActiveTab('uiPresets')}
                                            >К пресетам →</button>
                                            {presets.map((p) => {
                                                const on = itemPresets.includes(p.id);
                                                return (
                                                    <button
                                                        key={p.id}
                                                        type="button"
                                                        className={cx('ent-chip', 'ent-chip--click', on && 'ent-chip--accent')}
                                                        title={on ? 'Убрать пресет' : 'Применить пресет к объекту'}
                                                        onClick={() => commit((d) => setObjectPresets(
                                                            d, rule.id, kind, i,
                                                            on ? itemPresets.filter((x) => x !== p.id) : [...itemPresets, p.id],
                                                        ))}
                                                    >
                                                        {on ? '✓ ' : ''}{p.name || p.id}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="ent-hint" style={{ marginTop: 6 }}>
                                            Пресеты не заданы — создайте их во вкладке
                                            {' '}
                                            <button
                                                className="ent-btn ent-btn--ghost ent-btn--sm"
                                                onClick={() => setActiveTab('uiPresets')}
                                            >Пресеты UI →</button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </FormSection>
                );
            })}

            {rule.target !== 'list_view' && rule.target !== 'entity_view' && (
                <EmptyState
                    icon="⚠"
                    title="Цель не поддерживается"
                    hint="Для этой цели платформа не принимает объекты правила. Измените target на вкладке «Основное»."
                />
            )}
        </div>
    );
};

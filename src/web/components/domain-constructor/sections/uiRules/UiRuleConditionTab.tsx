import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { RqlEditor } from '../../rql/RqlEditor';
import type { RqlContext } from '../../rql/context';
import { cleanRql } from '../dataRules/dataRules-model';
import type { UiRuleSchema } from '../../types';
import { Field, FormSection, Switch } from '../entities/ui';
import { setUiRuleCondition } from './uiRules-handlers';

interface Props { rule: UiRuleSchema }

const EXAMPLES = [
    { label: 'По роли', rql: "hasRole('observer')" },
    { label: 'По статусу', rql: "@doc.status = 'CLOSED'" },
    { label: 'По автору', rql: '@doc.createdBy != @CurrentUser.id' },
    { label: 'Суперадмин', rql: 'isSuperAdmin()' },
];

export const UiRuleConditionTab: FC<Props> = ({ rule }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);

    const always = rule.condition === true || rule.condition === 'true';
    const text = typeof rule.condition === 'string' ? cleanRql(rule.condition) : '';

    const ctx: RqlContext = useMemo(() => ({
        placement: {
            kind: 'uiRule.condition',
            viewId: rule.view,
            target: rule.target as any,
        },
        currentDomainId: schema.metadata.id,
        modelIndex,
    }), [rule.view, rule.target, schema.metadata.id, modelIndex]);

    return (
        <div className="act-params">
            <FormSection
                title="Условие применения"
                icon="⌖"
                hint="Domain RQL. Правило срабатывает, когда условие истинно для текущего объекта и пользователя."
            >
                <Field label="Без условия">
                    <Switch
                        checked={always}
                        onChange={(v) => commit((d) => setUiRuleCondition(d, rule.id, v ? true : ''))}
                        label="Всегда (condition: true)"
                    />
                </Field>

                {!always && (
                    <RqlEditor
                        value={text}
                        onChange={(v) => commit((d) => setUiRuleCondition(d, rule.id, v))}
                        context={ctx}
                        height={180}
                        placeholder="hasRole('observer') AND @doc.status != 'CLOSED'"
                    />
                )}

                <div className="ent-chips" style={{ marginTop: 8 }}>
                    <span className="ent-hint">Примеры:</span>
                    {EXAMPLES.map((e) => (
                        <button
                            key={e.label}
                            type="button"
                            className="ent-chip ent-chip--click"
                            title={e.rql}
                            onClick={() => commit((d) => setUiRuleCondition(d, rule.id, e.rql))}
                        >{e.label}</button>
                    ))}
                </div>

                <div className="ent-hint" style={{ marginTop: 8 }}>
                    <code>@doc</code> — объект представления, <code>@CurrentUser</code> — текущий пользователь,
                    {' '}<code>hasRole()</code> / <code>isSuperAdmin()</code> — проверки доступа.
                    Доступны атрибуты связанных сущностей через <code>from/select</code>.
                </div>
            </FormSection>

            <FormSection title="Как применяется" icon="ℹ" hint="UI-правила влияют только на интерфейс.">
                <ul className="uir-notes">
                    <li>Правило пересчитывается при изменении данных и пользователя — в том числе сразу после действия.</li>
                    <li>На API, автоматизации и правила данных UI-правила не влияют.</li>
                    <li>Ограничения атрибутов и правила данных сильнее UI-правил.</li>
                    <li>Виджет важнее группы; скрытая группа скрывает всё своё содержимое.</li>
                    <li>Правила ниже в схеме имеют более высокий приоритет; пары hidden/show и readonly/editable образуют белый/чёрный список.</li>
                </ul>
            </FormSection>
        </div>
    );
};

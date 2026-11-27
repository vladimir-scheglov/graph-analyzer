import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import type { LinkageSchema } from '../../types';
import { Chip, EmptyState, Field, FormSection, IssueList, Switch } from '../entities/ui';
import { setLinkageAttributeSearchable, addLinkageSearching, autoFillLinkageSearching, removeLinkageSearching, updateLinkageField } from './linkages-handlers';
import { validateLinkage } from './linkage-model';

export const LinkageSearchTab: FC<{ linkage: LinkageSchema }> = ({ linkage }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);

    const attrs = linkage.attributes ?? [];
    const searching = linkage.searching ?? [];
    const used = new Set(searching.map((s) => s.attribute));
    const addable = attrs.filter((a) => !used.has(a.id));
    const issues = useMemo(
        () => validateLinkage(schema, linkage).issues.filter((i) => i.tab === 'searching'),
        [schema, linkage],
    );
    const autoCount = attrs.filter(
        (a) => a.searchable !== false && !used.has(a.id)
            && !['RQL', 'Table', 'Array', 'Attachment', 'Reference'].includes(a.dataType),
    ).length;

    return (
        <div className="ent-rules">
            {issues.length > 0 && <IssueList issues={issues} />}

            <FormSection
                title="Участие связи в поиске"
                icon="⌕"
                hint="Чтобы данные связи использовались в поисковых запросах, включите useForSearch. Доступность конкретного атрибута задаётся флагом searchable."
            >
                <Field label="useForSearch" full>
                    <Switch
                        checked={!!linkage.useForSearch}
                        onChange={(v) => commit((d) => updateLinkageField(d, linkage.id, 'useForSearch', v ? true : undefined))}
                        label="Связь и связанные объекты участвуют в поиске"
                    />
                </Field>
            </FormSection>

            <FormSection
                title={`Атрибуты поиска · ${searching.length}`}
                icon="≡"
                hint="Поиск по связи выполняется не только по лейблу связанных объектов, но и по значениям этих атрибутов."
                extra={autoCount > 0 && (
                    <button
                        className="ent-btn ent-btn--sm"
                        title="Добавить все подходящие атрибуты"
                        onClick={() => {
                            let n = 0;
                            commit((d) => { n = autoFillLinkageSearching(d, linkage.id); });
                            toast.success(`Добавлено атрибутов: ${n}`);
                        }}
                    >✦ Заполнить автоматически ({autoCount})</button>
                )}
            >
                {attrs.length === 0 ? (
                    <EmptyState
                        icon="▦"
                        title="У связи нет атрибутов"
                        hint="Добавьте атрибуты на вкладке «Атрибуты» — после этого их можно будет включить в поиск."
                    />
                ) : (
                    <>
                        <div className="ent-chips">
                            {searching.map((s, i) => {
                                const attr = attrs.find((a) => a.id === s.attribute);
                                const blocked = attr?.searchable === false;
                                return (
                                    <Chip
                                        key={`${s.attribute}-${i}`}
                                        tone={blocked ? 'warn' : 'accent'}
                                        title={blocked ? 'Атрибут отмечен как недоступный для поиска' : attr?.name || s.attribute}
                                        onRemove={() => commit((d) => removeLinkageSearching(d, linkage.id, i))}
                                    >
                                        {s.attribute}{blocked && ' ⚠'}
                                    </Chip>
                                );
                            })}
                            {searching.length === 0 && <span className="ent-hint">Не заданы</span>}
                        </div>

                        {addable.length > 0 && (
                            <Field label="Добавить атрибут">
                                <select
                                    className="ent-select ent-select--inline"
                                    value=""
                                    onChange={(e) => {
                                        if (e.target.value) commit((d) => addLinkageSearching(d, linkage.id, e.target.value));
                                    }}
                                >
                                    <option value="">+ выбрать атрибут…</option>
                                    {addable.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name || a.id} · {a.dataType}{a.searchable === false ? ' · поиск выключен' : ''}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        )}
                    </>
                )}
            </FormSection>

            {attrs.length > 0 && (
                <FormSection
                    title="Доступность атрибутов"
                    icon="⚙"
                    hint="Флаг searchable управляет тем, можно ли использовать атрибут в поиске по связям. По умолчанию включён."
                >
                    <div className="lnk-searchgrid">
                        {attrs.map((a) => {
                            const on = a.searchable !== false;
                            return (
                                <div key={a.id} className="lnk-searchrow">
                                    <span className="lnk-searchrow__name">
                                        {a.name || a.id}
                                        <code className="lnk-searchrow__id">{a.id}</code>
                                    </span>
                                    <span className="ent-pill">{a.dataType}</span>
                                    {used.has(a.id) && <span className="ent-pill ent-pill--accent">в поиске</span>}
                                    <div className="ent-toolbar__spacer" />
                                    <Switch
                                        small
                                        checked={on}
                                        onChange={(v) => commit((d) => setLinkageAttributeSearchable(d, linkage.id, a.id, v))}
                                    />
                                </div>
                            );
                        })}
                    </div>
                </FormSection>
            )}
        </div>
    );
};
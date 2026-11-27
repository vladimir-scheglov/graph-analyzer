import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { getAvailableConstraints } from '../../model/compat-tables';
import type { AttributeDataType, Constraint } from '../../types';
import {
    addConstraint, removeConstraint, updateConstraintField,
} from './entity-handlers';
import { cx, Field, InlineText, NumberInput } from './ui';

interface Props {
    ownerType: 'entity' | 'linkage';
    ownerId: string;
    attributeId: string;
    dataType: AttributeDataType;
    constraints: Constraint[];
    target?: 'attribute' | 'item';
    disabled?: boolean;
    title?: string;
    /** Тип — пользовательский Workflow: ограничение required запрещено схемой. */
    workflow?: boolean;
}

const KIND_LABELS: Record<string, string> = {
    required: 'Обязательное',
    range: 'Диапазон',
    length: 'Длина',
    regexp: 'Regexp',
    size: 'Размер файла',
    mime_types: 'MIME-типы',
    unique: 'Уникальное значение',
};

const KIND_HINTS: Record<string, string> = {
    required: 'Значение не может быть пустым',
    range: 'Границы числового значения',
    length: 'Количество символов или элементов',
    regexp: 'Шаблон регулярного выражения',
    size: 'Например: 1kB, 4MB',
    mime_types: 'Через запятую: application/pdf, image/png',
    unique: 'Значения уникальны среди объектов',
};

export const ConstraintsEditor: FC<Props> = ({
    ownerType, ownerId, attributeId, dataType, constraints,
    target = 'attribute', disabled = false, title = 'Ограничения', workflow = false,
}) => {
    const commit = useEditorStore((s) => s.commit);

    const available = useMemo(() => {
        const kinds = getAvailableConstraints(dataType);
        return workflow ? kinds.filter((k) => k !== 'required') : kinds;
    }, [dataType, workflow]);

    const used = new Set(constraints.map((c) => c.kind));
    const addable = available.filter((k) => !used.has(k));

    const update = (index: number, field: string, value: unknown) =>
        commit((d) => updateConstraintField(d, ownerType, ownerId, attributeId, index, field, value, target));

    const isFloat = dataType === 'Decimal' || dataType === 'Float';

    return (
        <section className="ent-formsec">
            <header className="ent-formsec__head">
                <h4 className="ent-formsec__title">
                    {title}
                    {constraints.length > 0 && <span className="ent-pill ent-pill--accent">{constraints.length}</span>}
                </h4>
            </header>

            {workflow && (
                <div className="ent-hint" style={{ marginBottom: 8 }}>
                    Для статусов рабочего процесса ограничение «Обязательное» запрещено схемой —
                    статус задаётся переходом.
                </div>
            )}

            {!disabled && addable.length > 0 && (
                <div className="ent-chips" style={{ marginBottom: 8 }}>
                    {addable.map((k) => (
                        <button
                            key={k}
                            type="button"
                            className="ent-chip ent-chip--click ent-chip--dashed"
                            title={KIND_HINTS[k]}
                            onClick={() => commit((d) => addConstraint(d, ownerType, ownerId, attributeId, k, target))}
                        >+ {KIND_LABELS[k] ?? k}</button>
                    ))}
                </div>
            )}

            {constraints.length === 0 && (
                <div className="ent-hint">
                    {available.length === 0
                        ? 'Для этого типа ограничения не поддерживаются.'
                        : 'Нет ограничений. Добавьте нужные чипами выше.'}
                </div>
            )}

            {constraints.map((c, idx) => {
                const isAvailable = available.includes(c.kind as any);
                const isSize = c.kind === 'size';
                const hasMinMax = c.kind === 'range' || c.kind === 'length' || isSize;
                let regexpError: string | null = null;
                if (c.kind === 'regexp') {
                    if (!c.regexp) regexpError = 'Пустое регулярное выражение';
                    else { try { new RegExp(c.regexp); } catch { regexpError = 'Невалидное регулярное выражение'; } }
                }
                const minNum = typeof c.min === 'number' ? c.min : undefined;
                const maxNum = typeof c.max === 'number' ? c.max : undefined;
                const rangeError = !isSize && minNum !== undefined && maxNum !== undefined && minNum > maxNum
                    ? 'min больше max'
                    : null;

                return (
                    <div key={idx} className={cx('ent-constraint', !isAvailable && 'ent-constraint--invalid')}>
                        <div className="ent-constraint__head">
                            <span className="ent-constraint__kind">{KIND_LABELS[c.kind] ?? c.kind}</span>
                            {!isAvailable && <span className="ent-pill ent-pill--warn">несовместимо с {dataType}</span>}
                            <span className="ent-hint">{KIND_HINTS[c.kind]}</span>
                            <div className="ent-toolbar__spacer" />
                            {!disabled && (
                                <button
                                    className="ent-iconbtn ent-iconbtn--danger"
                                    title="Удалить ограничение"
                                    onClick={() => commit((d) => removeConstraint(d, ownerType, ownerId, attributeId, idx, target))}
                                >×</button>
                            )}
                        </div>

                        {hasMinMax && (
                            <div className="ent-constraint__grid">
                                <Field label="min">
                                    {isSize ? (
                                        <InlineText
                                            mono
                                            value={c.min === undefined ? '' : String(c.min)}
                                            disabled={disabled}
                                            placeholder="1kB"
                                            onCommit={(v) => update(idx, 'min', v.trim() || undefined)}
                                        />
                                    ) : (
                                        <NumberInput
                                            value={minNum}
                                            integer={!isFloat}
                                            min={c.kind === 'length' ? 1 : undefined}
                                            disabled={disabled}
                                            placeholder="0"
                                            onCommit={(v) => update(idx, 'min', v)}
                                        />
                                    )}
                                </Field>
                                <Field label="max" error={rangeError}>
                                    {isSize ? (
                                        <InlineText
                                            mono
                                            value={c.max === undefined ? '' : String(c.max)}
                                            disabled={disabled}
                                            placeholder="4MB"
                                            onCommit={(v) => update(idx, 'max', v.trim() || undefined)}
                                        />
                                    ) : (
                                        <NumberInput
                                            value={maxNum}
                                            integer={!isFloat}
                                            min={c.kind === 'length' ? 1 : undefined}
                                            disabled={disabled}
                                            placeholder="∞"
                                            onCommit={(v) => update(idx, 'max', v)}
                                        />
                                    )}
                                </Field>
                            </div>
                        )}

                        {c.kind === 'regexp' && (
                            <Field label="Регулярное выражение" error={regexpError}>
                                <InlineText
                                    mono
                                    value={c.regexp ?? ''}
                                    disabled={disabled}
                                    placeholder="^[A-Za-z0-9]+$"
                                    onCommit={(v) => update(idx, 'regexp', v)}
                                />
                            </Field>
                        )}

                        {c.kind === 'mime_types' && (
                            <Field
                                label="MIME-типы (через запятую)"
                                error={(c.mimeTypes ?? []).length === 0 ? 'Список не может быть пустым' : null}
                            >
                                <InlineText
                                    value={(c.mimeTypes ?? []).join(', ')}
                                    disabled={disabled}
                                    placeholder="application/pdf, image/png"
                                    onCommit={(v) => update(idx, 'mimeTypes', v.split(',').map((s) => s.trim()).filter(Boolean))}
                                />
                            </Field>
                        )}

                        <Field label="Сообщение об ошибке">
                            <InlineText
                                value={c.message ?? ''}
                                disabled={disabled}
                                placeholder="Текст ошибки для пользователя"
                                onCommit={(v) => update(idx, 'message', v)}
                            />
                        </Field>
                    </div>
                );
            })}
        </section>
    );
};
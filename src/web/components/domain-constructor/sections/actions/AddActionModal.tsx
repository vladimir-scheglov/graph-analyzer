import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field, InlineText } from '../entities/ui';
import {
    ACTION_GROUPS, ACTION_TYPES, cardOptions, entityOptions, typeMeta, validateActionId,
    viewOptions, type ActionGroup, type ActionType,
} from './action-model';
import { addAction } from './actions-handlers';
import { RefPicker } from './ActionEditors';

interface Props {
    open: boolean;
    onClose: () => void;
    presetType?: ActionType;
    presetEntity?: string;
}

const DEFAULT_OPERATION: Partial<Record<ActionType, Record<string, unknown>>> = {
    open_modal: { operation: 'create' },
    open_page: { operation: 'view' },
    bulk: { operation: 'remove' },
    tree_bulk: { operation: 'remove', bulkSettings: [] },
    set_attribute_value: { values: [] },
    open_external_widget_modal: { params: { widget: '' } },
};

export const AddActionModal: FC<Props> = ({ open, onClose, presetType, presetEntity }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [type, setType] = useState<ActionType>('open_panel');
    const [group, setGroup] = useState<ActionGroup | 'all'>('all');
    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [entity, setEntity] = useState('');
    const [target, setTarget] = useState('');

    useEffect(() => {
        if (!open) return;
        setType(presetType ?? 'open_panel');
        setGroup('all');
        setName(''); setId(''); setIdTouched(false);
        setEntity(presetEntity ?? ''); setTarget('');
    }, [open, presetType, presetEntity]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const meta = typeMeta(type);
    const existingIds = useMemo(() => new Set(schema.actions.map((a) => a.id)), [schema.actions]);
    const autoId = useMemo(() => {
        if (name.trim()) return suggestId(name, 'camel', existingIds, 'action');
        const base = `${meta.short}${entity ? `_${entity.split('/').pop()}` : ''}`;
        return suggestId(base, 'camel', existingIds, 'action');
    }, [name, meta.short, entity, existingIds]);
    const effectiveId = idTouched ? id : autoId;

    const entities = useMemo(() => entityOptions(schema, modelIndex), [schema, modelIndex]);

    const targetKind: 'card' | 'view' | null =
        type === 'open_panel' || type === 'open_modal' || type === 'open_page' ? 'card'
            : type === 'open_list' || type === 'open_tree' || type === 'open_view' ? 'view'
                : null;

    const targetOptions = useMemo(() => {
        if (targetKind === 'card') {
            return cardOptions(schema, modelIndex, entity, type === 'open_panel' ? 'panel' : type === 'open_modal' ? 'modal' : 'page');
        }
        if (targetKind === 'view') {
            return viewOptions(
                schema, modelIndex,
                type === 'open_list' ? ['list'] : type === 'open_tree' ? ['tree'] : ['list', 'tree'],
                type === 'open_tree',
            );
        }
        return [];
    }, [targetKind, schema, modelIndex, entity, type]);

    const errors: string[] = [];
    const idErr = validateActionId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Действие с таким ID уже есть');
    if (meta.needsEntity && !entity) errors.push('Выберите сущность');
    const canSubmit = errors.length === 0;

    const visibleTypes = useMemo(
        () => ACTION_TYPES.filter((t) => group === 'all' || t.group === group), [group],
    );

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        const extra: Record<string, unknown> = { ...(DEFAULT_OPERATION[type] ?? {}) };
        if (targetKind === 'card' && target) {
            extra[type === 'open_panel' ? 'panel' : type === 'open_modal' ? 'modal' : 'pageView'] = target;
        }
        if (targetKind === 'view' && target) extra.view = target;
        commit((d) => addAction(d, {
            id: effectiveId,
            type,
            name: name.trim() || undefined,
            entity: meta.needsEntity ? entity : undefined,
            extra,
        }));
        select(`action:${effectiveId}`);
        toast.success(`Действие «${effectiveId}» создано`, 'Настройте параметры и подключите его к представлению.');
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll act-add" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">Новое действие</h3>
                <div className="ent-hint" style={{ marginBottom: 14 }}>
                    Выберите тип — конструктор подставит обязательные поля и разумные значения по умолчанию.
                    Остальные параметры настраиваются в карточке действия.
                </div>

                <div className="act-add__groups">
                    {ACTION_GROUPS.map((g) => (
                        <button
                            key={g.value}
                            type="button"
                            className={cx('ent-minichip', group === g.value && 'ent-minichip--on')}
                            onClick={() => setGroup(g.value)}
                        >
                            {g.glyph} {g.label}
                            <span className="ent-minichip__n">
                                {g.value === 'all' ? ACTION_TYPES.length : ACTION_TYPES.filter((t) => t.group === g.value).length}
                            </span>
                        </button>
                    ))}
                </div>

                <div className="act-add__types ent-scroll">
                    {visibleTypes.map((t) => (
                        <button
                            key={t.value}
                            type="button"
                            className={cx('act-addcard', t.value === type && 'act-addcard--on')}
                            style={{ ['--t-hue' as never]: `var(${t.hue})` }}
                            onClick={() => { setType(t.value); setTarget(''); }}
                        >
                            <span className="act-addcard__glyph">{t.glyph}</span>
                            <span className="act-addcard__body">
                                <span className="act-addcard__name">{t.label}</span>
                                <span className="act-addcard__hint">{t.hint}</span>
                            </span>
                            {t.needsEntity && <span className="act-addcard__req" title="Требуется сущность">◈</span>}
                        </button>
                    ))}
                </div>

                <div className="ent-banner act-add__details">{meta.details}</div>

                <div className="ent-ov__grid">
                    {meta.needsEntity && (
                        <Field label="Сущность" help="Действие выполняется над объектом этой сущности.">
                            <RefPicker
                                value={entity}
                                options={entities}
                                glyph="◈"
                                placeholder="Сущность действия"
                                onChange={(v) => { setEntity(v); setTarget(''); }}
                            />
                        </Field>
                    )}
                    {targetKind && (
                        <Field
                            label={targetKind === 'card' ? 'Карточка' : 'Представление'}
                            help={targetKind === 'card'
                                ? 'Можно выбрать сейчас или позже в параметрах действия.'
                                : 'Представление, которое открывается при вызове.'}
                        >
                            <RefPicker
                                value={target}
                                options={targetOptions}
                                glyph={meta.glyph}
                                placeholder={targetKind === 'card' ? 'Карточка сущности' : 'Представление'}
                                emptyHint={targetKind === 'card' && !entity ? 'Сначала выберите сущность' : 'Нет подходящих элементов'}
                                onChange={setTarget}
                            />
                        </Field>
                    )}
                    <Field label="Название">
                        <InlineText value={name} onCommit={setName} placeholder="Например: Добавить индикатор" />
                    </Field>
                    <Field label="ID (View ID, ≤ 63)" help="Латиница, цифры и _ : # @ $ . — предлагается автоматически.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            placeholder="actions_createIoc"
                            onChange={(e) => { setIdTouched(true); setId(e.target.value); }}
                            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && canSubmit) submit(); }}
                        />
                    </Field>
                </div>

                {errors.length > 0 && (
                    <div className="ent-banner ent-banner--error">
                        <ul className="lnk-errors">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                    </div>
                )}

                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canSubmit} onClick={submit}>
                        Создать действие
                    </button>
                </div>
            </div>
        </div>
    );
};
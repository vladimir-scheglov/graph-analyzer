import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field, InlineText } from '../entities/ui';
import { RefPicker } from './view-ui';
import { entityOptionsFor, validateViewId, VIEW_TYPES, type ViewType } from './view-model';
import { addView } from './view-handlers';

interface Props { open: boolean; onClose: () => void; presetType?: ViewType; presetEntity?: string }

export const AddViewModal: FC<Props> = ({ open, onClose, presetType, presetEntity }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [type, setType] = useState<ViewType>('entity');
    const [label, setLabel] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [entity, setEntity] = useState('');

    useEffect(() => {
        if (!open) return;
        setType(presetType ?? 'entity');
        setLabel(''); setId(''); setIdTouched(false);
        setEntity(presetEntity ?? schema.entities[0]?.id ?? '');
    }, [open, presetType, presetEntity]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const meta = VIEW_TYPES.find((t) => t.value === type)!;
    const existing = useMemo(() => new Set(schema.views.map((v) => v.id)), [schema.views]);
    const entities = useMemo(() => entityOptionsFor(schema, modelIndex), [schema, modelIndex]);

    const autoId = useMemo(() => {
        if (label.trim()) return suggestId(label, 'camel', existing, 'view');
        const prefix = type === 'entity' ? 'form' : type === 'list' ? 'list' : type;
        const base = entity ? `${prefix}_${entity}` : `${prefix}${existing.size + 1}`;
        return suggestId(base, 'camel', existing, 'view');
    }, [label, type, entity, existing]);
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validateViewId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existing.has(effectiveId)) errors.push('Представление с таким ID уже есть');
    if (meta.needsEntity && !entity) errors.push('Выберите сущность');
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addView(d, {
            id: effectiveId, type, label: label.trim() || undefined,
            entity: meta.needsEntity ? entity : undefined,
        }));
        select(`view:${effectiveId}`);
        toast.success(`Представление «${effectiveId}» создано`, meta.hint);
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">Новое представление</h3>
                <div className="ent-hint" style={{ marginBottom: 14 }}>
                    Выберите тип — конструктор создаст корректный каркас: форму с виджетами и карточками,
                    список с таблицей и пагинацией, дерево, вкладки, дашборд или навигацию.
                </div>

                <div className="vw-addtypes">
                    {VIEW_TYPES.map((t) => (
                        <button
                            key={t.value} type="button"
                            className={cx('vw-addtype', t.value === type && 'vw-addtype--on')}
                            style={{ ['--t-hue' as never]: `var(${t.hue})` }}
                            onClick={() => setType(t.value)}
                        >
                            <span className="vw-addtype__glyph">{t.glyph}</span>
                            <span className="vw-addtype__body">
                                <b>{t.label}</b>
                                <span>{t.hint}</span>
                            </span>
                        </button>
                    ))}
                </div>

                <div className="ent-banner vw-adddetails">{meta.details}</div>

                <div className="ent-ov__grid">
                    {meta.needsEntity && (
                        <Field label="Сущность">
                            <RefPicker value={entity} options={entities} glyph="◈" placeholder="Сущность"
                                onChange={setEntity} />
                        </Field>
                    )}
                    <Field label="Лейбл">
                        <InlineText value={label} onCommit={setLabel} placeholder="Название в интерфейсе" />
                    </Field>
                    <Field label="ID (View ID, ≤ 63)" help="Латиница, цифры и _ : # @ $ . — предлагается автоматически.">
                        <input
                            className="ent-input" style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId} placeholder="lists_iocs"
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
                        Создать представление
                    </button>
                </div>
            </div>
        </div>
    );
};
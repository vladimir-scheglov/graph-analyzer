import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { Field } from '../entities/ui';
import { addWidget, validateWidgetId } from './widgets-handlers';

interface Props { open: boolean; onClose: () => void }

export const AddWidgetModal: FC<Props> = ({ open, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [label, setLabel] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [action, setAction] = useState('');

    useEffect(() => {
        if (!open) return;
        setLabel(''); setId(''); setIdTouched(false); setAction('');
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.widgets.map((w) => w.id)), [schema.widgets]);
    const autoId = useMemo(
        () => suggestId(label.trim() || 'widget', 'pascal', existingIds, 'Widget'),
        [label, existingIds],
    );
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validateWidgetId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Виджет с таким ID уже есть');
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addWidget(d, {
            id: effectiveId,
            type: 'card',
            action: action || undefined,
            label: label.trim() || undefined,
        }));
        select(`widget:${effectiveId}`);
        toast.success(`Виджет «${effectiveId}» создан`);
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">▦ Новый доменный виджет</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Переиспользуемый виджет уровня домена (тип card). Ссылается на действие и открывается из представлений.
                </div>

                <div className="ent-grid ent-grid--1">
                    <Field label="Заголовок (label)">
                        <input
                            className="ent-input"
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="Карточка устройства"
                            autoFocus
                        />
                    </Field>
                    <Field label="ID виджета" help="Data ID, до 30 символов. Предлагается автоматически.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
                            placeholder="DeviceCard"
                        />
                    </Field>
                    <Field label="Действие (action)" help="Действие, которое открывает виджет.">
                        <select className="ent-input" value={action} onChange={(e) => setAction(e.target.value)}>
                            <option value="">— не выбрано —</option>
                            {schema.actions.map((a) => (
                                <option key={a.id} value={a.id}>{a.name || a.id} ({a.id})</option>
                            ))}
                        </select>
                    </Field>
                </div>

                {errors.length > 0 && (
                    <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                        {errors.join(' · ')}
                    </div>
                )}

                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canSubmit} onClick={submit}>
                        Создать виджет
                    </button>
                </div>
            </div>
        </div>
    );
};
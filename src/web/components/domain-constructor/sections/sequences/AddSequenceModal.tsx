import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { Field } from '../entities/ui';
import { addSequence, validateSequenceId } from './sequences-handlers';

interface Props { open: boolean; onClose: () => void }

export const AddSequenceModal: FC<Props> = ({ open, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [startFrom, setStartFrom] = useState(1);

    useEffect(() => {
        if (!open) return;
        setName(''); setId(''); setIdTouched(false); setStartFrom(1);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.sequences.map((s) => s.id)), [schema.sequences]);
    const autoId = useMemo(
        () => suggestId(name.trim() || 'sequence', 'pascal', existingIds, 'Sequence'),
        [name, existingIds],
    );
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validateSequenceId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Последовательность с таким ID уже есть');
    if (!Number.isFinite(startFrom) || startFrom < 1) errors.push('startFrom должен быть ≥ 1');
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addSequence(d, {
            id: effectiveId,
            startFrom,
            name: name.trim() || undefined,
        }));
        select(`sequence:${effectiveId}`);
        toast.success(`Последовательность «${effectiveId}» создана`, 'Выберите её в атрибуте Identifier (поле sequence).');
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">№ Новая последовательность</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Числовой счётчик для атрибутов Identifier с сегментом {'{@inc}'}.
                </div>

                <div className="ent-grid ent-grid--1">
                    <Field label="Название">
                        <input
                            className="ent-input"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Нумерация инцидентов"
                            autoFocus
                        />
                    </Field>
                    <Field label="ID последовательности" help="Data ID, до 30 символов. Предлагается автоматически.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
                            placeholder="IncidentNumber"
                        />
                    </Field>
                    <Field label="Начальное значение (startFrom)" help="Первое значение счётчика, ≥ 1.">
                        <input
                            className="ent-input"
                            type="number"
                            min={1}
                            value={startFrom}
                            onChange={(e) => setStartFrom(Number(e.target.value))}
                        />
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
                        Создать последовательность
                    </button>
                </div>
            </div>
        </div>
    );
};

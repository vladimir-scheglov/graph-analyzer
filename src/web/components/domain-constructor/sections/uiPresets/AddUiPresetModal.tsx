import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field } from '../entities/ui';
import { addUiPreset, validateUiPresetId } from './uiPresets-handlers';
import { PRESET_TEMPLATES, presetPreviewStyle, type PresetTemplate } from './uiPreset-model';

interface Props { open: boolean; onClose: () => void }

export const AddUiPresetModal: FC<Props> = ({ open, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [tpl, setTpl] = useState<PresetTemplate | null>(null);
    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);

    useEffect(() => {
        if (!open) return;
        setTpl(null); setName(''); setId(''); setIdTouched(false);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.uiPresets.map((p) => p.id)), [schema.uiPresets]);
    const autoId = useMemo(() => {
        const base = tpl?.id ?? (name.trim() || 'preset');
        return suggestId(base, 'camel', existingIds, 'preset');
    }, [tpl, name, existingIds]);
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validateUiPresetId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Пресет с таким ID уже есть');
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addUiPreset(d, {
            id: effectiveId,
            name: name.trim() || tpl?.label || undefined,
            props: tpl ? { ...tpl.props } : {},
        }));
        select(`uiPreset:${effectiveId}`);
        toast.success(`Пресет «${effectiveId}» создан`, 'Добавьте его к объектам UI-правила.');
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">◆ Новый пресет UI</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Выберите шаблон или создайте пустой пресет и настройте свойства вручную.
                </div>

                <div className="uir-tpls">
                    {PRESET_TEMPLATES.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            className={cx('uir-tpl', tpl?.id === t.id && 'uir-tpl--on')}
                            onClick={() => setTpl(tpl?.id === t.id ? null : t)}
                        >
                            <span className="uir-tpl__glyph">{t.glyph}</span>
                            <span className="uir-tpl__body">
                                <span className="uir-tpl__name">
                                    {t.label}
                                    <span className="uip-tplpreview" style={presetPreviewStyle(t.props)}>Aa</span>
                                </span>
                                <span className="uir-tpl__hint">{t.hint}</span>
                                <span className="uir-tpl__meta">
                                    {Object.entries(t.props).map(([k, v]) => (
                                        <code key={k}>{k}: {String(v)}</code>
                                    ))}
                                </span>
                            </span>
                            <span className="act-kit__rolecheck">{tpl?.id === t.id ? '✓' : ''}</span>
                        </button>
                    ))}
                </div>

                <div className="ent-grid ent-grid--1" style={{ marginTop: 12 }}>
                    <Field label="Название" help="Платформа игнорирует name — только для удобства в конструкторе.">
                        <input
                            className="ent-input"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={tpl?.label ?? 'Приглушённый текст'}
                            autoFocus
                        />
                    </Field>
                    <Field label="ID пресета" help="Data ID, до 30 символов. Предлагается автоматически.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
                            placeholder="dimmed"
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
                        Создать пресет
                    </button>
                </div>
            </div>
        </div>
    );
};

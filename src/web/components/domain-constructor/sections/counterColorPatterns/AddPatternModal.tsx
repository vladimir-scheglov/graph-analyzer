import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field } from '../entities/ui';
import { addPattern, validatePatternId } from './counterColorPatterns-handlers';
import { PATTERN_TEMPLATES, type PatternTemplate } from './counterColorPatterns-model';

interface Props { open: boolean; onClose: () => void }

export const AddPatternModal: FC<Props> = ({ open, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [tpl, setTpl] = useState<PatternTemplate | null>(null);
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);

    useEffect(() => {
        if (!open) return;
        setTpl(PATTERN_TEMPLATES[0]); setId(''); setIdTouched(false);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.counterColorPatterns.map((p) => p.id)), [schema.counterColorPatterns]);
    const autoId = useMemo(
        () => suggestId(tpl?.id ?? 'counterColor', 'camel', existingIds, 'counterColor'),
        [tpl, existingIds],
    );
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validatePatternId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Схема с таким ID уже есть');
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addPattern(d, {
            id: effectiveId,
            yellow: tpl?.yellow ?? '50%',
            red: tpl?.red ?? '80%',
        }));
        select(`counterColorPattern:${effectiveId}`);
        toast.success(`Схема «${effectiveId}» создана`, 'Подключите её в виджете-счётчике или колонке.');
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">◐ Новая цветовая схема</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Пороги окраски счётчиков: зелёный → жёлтый → красный. Выберите шаблон,
                    значения можно настроить после создания.
                </div>

                <div className="uir-tpls">
                    {PATTERN_TEMPLATES.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            className={cx('uir-tpl', tpl?.id === t.id && 'uir-tpl--on')}
                            onClick={() => setTpl(t)}
                        >
                            <span className="uir-tpl__glyph">◐</span>
                            <span className="uir-tpl__body">
                                <span className="uir-tpl__name">{t.label}</span>
                                <span className="uir-tpl__hint">{t.hint}</span>
                                <span className="uir-tpl__meta">
                                    <span className="ccp-swatch ccp-swatch--yellow">yellow {t.yellow}</span>
                                    <span className="ccp-swatch ccp-swatch--red">red {t.red}</span>
                                </span>
                            </span>
                            <span className="act-kit__rolecheck">{tpl?.id === t.id ? '✓' : ''}</span>
                        </button>
                    ))}
                </div>

                <div className="ent-grid ent-grid--1" style={{ marginTop: 12 }}>
                    <Field label="ID схемы" help="Data ID, до 30 символов. Предлагается автоматически.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
                            placeholder="slaPercent"
                            autoFocus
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
                        Создать схему
                    </button>
                </div>
            </div>
        </div>
    );
};

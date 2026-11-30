import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field } from '../entities/ui';
import { addMixin, updateMixinField, validateMixinId } from './mixins-handlers';
import { MIXIN_TEMPLATES, MIXIN_TYPE_META, type MixinTemplate } from './mixin-model';

interface Props { open: boolean; onClose: () => void }

export const AddMixinModal: FC<Props> = ({ open, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [tpl, setTpl] = useState<MixinTemplate | null>(null);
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

    const existingIds = useMemo(() => new Set(schema.mixins.map((m) => m.id)), [schema.mixins]);
    const autoId = useMemo(() => {
        const base = tpl?.id ?? (name.trim() || 'mixin');
        return suggestId(base, 'camel', existingIds, 'mixin');
    }, [tpl, name, existingIds]);
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validateMixinId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Примесь с таким ID уже есть');
    if (!tpl) errors.push('Выберите шаблон');
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit || !tpl) return;
        commit((d) => {
            addMixin(d, { id: effectiveId, type: tpl.type, name: name.trim() || tpl.label });
            if (tpl.views.length > 0) {
                updateMixinField(d, effectiveId, 'views', JSON.parse(JSON.stringify(tpl.views)));
            }
        });
        select(`mixin:${effectiveId}`);
        toast.success(`Примесь «${effectiveId}» создана`, 'Заполните связь/сущность и настройте встраиваемые представления.');
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">⧉ Новая примесь</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Выберите сценарий. Примесь через связь создаёт объект-примесь вместе с целевым объектом;
                    примесь представления встраивает UI без связи.
                </div>

                <div className="uir-tpls">
                    {MIXIN_TEMPLATES.map((t) => {
                        const tm = MIXIN_TYPE_META[t.type];
                        return (
                            <button
                                key={t.id}
                                type="button"
                                className={cx('uir-tpl', tpl?.id === t.id && 'uir-tpl--on')}
                                style={{ ['--t-hue' as never]: `var(${tm.hue})` }}
                                onClick={() => setTpl(t)}
                            >
                                <span className="uir-tpl__glyph">{t.glyph}</span>
                                <span className="uir-tpl__body">
                                    <span className="uir-tpl__name">{t.label}</span>
                                    <span className="uir-tpl__hint">{t.hint}</span>
                                    <span className="uir-tpl__meta">
                                        <span className="ent-pill" style={{ color: `var(${tm.hue})` }}>{tm.glyph} {t.type}</span>
                                        {t.views.length > 0 && <span className="ent-pill">▦ {t.views.length} представл.</span>}
                                    </span>
                                </span>
                                <span className="act-kit__rolecheck">{tpl?.id === t.id ? '✓' : ''}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="ent-grid ent-grid--1" style={{ marginTop: 12 }}>
                    <Field label="Название" help="Платформа игнорирует name — только для удобства в конструкторе.">
                        <input
                            className="ent-input"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={tpl?.label ?? 'Комментарии к объекту'}
                            autoFocus
                        />
                    </Field>
                    <Field label="ID примеси" help="Data ID, до 30 символов. Предлагается автоматически.">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
                            placeholder="commentsMixin"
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
                        Создать примесь
                    </button>
                </div>
            </div>
        </div>
    );
};

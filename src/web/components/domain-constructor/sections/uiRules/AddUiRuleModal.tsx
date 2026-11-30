import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { ViewSelect } from '../../ui/ViewSelect';
import { suggestId } from '../entities/entity-utils';
import { cx, Field } from '../entities/ui';
import { InnerViewSelect } from './UiRuleMainTab';
import {
    addUiRule, EFFECT_META, PLATFORM_EFFECTS, TARGET_META, validateUiRuleId,
} from './uiRules-handlers';
import type { UiRuleEffect, UiRuleTarget } from '../../types';

export interface AddUiRulePreset {
    target?: 'entity_view' | 'list_view';
    effect?: UiRuleEffect;
    condition?: string | boolean;
    name?: string;
    view?: string | null;
}

interface Props { open: boolean; onClose: () => void; preset?: AddUiRulePreset | null }

const TARGETS: Array<UiRuleTarget & ('entity_view' | 'list_view')> = ['entity_view', 'list_view'];

export const AddUiRuleModal: FC<Props> = ({ open, onClose, preset }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [target, setTarget] = useState<'entity_view' | 'list_view'>('entity_view');
    const [view, setView] = useState<string | null>(null);
    const [effect, setEffect] = useState<UiRuleEffect>('hidden');
    const [condition, setCondition] = useState<string | boolean>(true);
    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);

    useEffect(() => {
        if (!open) return;
        setTarget(preset?.target ?? 'entity_view');
        setView(preset?.view ?? null);
        setEffect(preset?.effect ?? 'hidden');
        setCondition(preset?.condition ?? true);
        setName(preset?.name ?? '');
        setId(''); setIdTouched(false);
    }, [open, preset]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.uiRules.map((r) => r.id)), [schema.uiRules]);
    const autoId = useMemo(() => {
        const base = name.trim()
            ? name
            : `${effect}${view ? `_${view.split('.').pop()}` : ''}`;
        return suggestId(base, 'camel', existingIds, 'rule');
    }, [name, effect, view, existingIds]);
    const effectiveId = idTouched ? id : autoId;

    const errors: string[] = [];
    const idErr = validateUiRuleId(effectiveId);
    if (idErr) errors.push(idErr);
    if (existingIds.has(effectiveId)) errors.push('Правило с таким ID уже есть');
    if (!view) errors.push('Выберите представление');
    const canSubmit = errors.length === 0;

    if (!open) return null;

    const submit = () => {
        if (!canSubmit) return;
        commit((d) => addUiRule(d, {
            id: effectiveId,
            target,
            view: view!,
            name: name.trim() || undefined,
            effect,
            condition,
        }));
        select(`uiRule:${effectiveId}`);
        toast.success(`Правило «${effectiveId}» создано`, 'Добавьте объекты правила на вкладке «Объекты».');
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">⚡ Новое UI-правило</h3>
                <div>
                    <div className="ent-label" style={{ marginBottom: 6 }}>Объект правила</div>
                    <div className="act-kit__roles">
                        {TARGETS.map((t) => {
                            const m = TARGET_META[t];
                            const on = target === t;
                            return (
                                <button
                                    key={t}
                                    type="button"
                                    className={cx('act-kit__role', on && 'act-kit__role--on')}
                                    title={m.hint}
                                    onClick={() => { setTarget(t); setView(null); }}
                                >
                                    <span className="act-kit__roleglyph">{m.glyph}</span>
                                    <span className="act-kit__rolebody">
                                        <b>{m.label}</b>
                                        <code>{t}</code>
                                    </span>
                                    <span className="act-kit__rolecheck">{on ? '✓' : ''}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="ent-grid ent-grid--1" style={{ marginTop: 12 }}>
                        <Field label="Представление" help={target === 'list_view'
                            ? 'Список, колонки и панель действий которого меняет правило.'
                            : 'Карточка (panel / modal / page) внутри представления сущности.'}
                        >
                            {target === 'list_view' ? (
                                <ViewSelect
                                    value={view}
                                    onChange={setView}
                                    filterType={['list']}
                                    allowOtherDomains={false}
                                />
                            ) : (
                                <InnerViewSelect value={view} onChange={setView} />
                            )}
                        </Field>

                        <Field label="Эффект" help={EFFECT_META[effect]?.hint}>
                            <select
                                className="ent-select"
                                value={effect}
                                onChange={(e) => setEffect(e.target.value as UiRuleEffect)}
                            >
                                {PLATFORM_EFFECTS.map((e) => (
                                    <option key={e} value={e}>
                                        {EFFECT_META[e].glyph} {EFFECT_META[e].label} ({e})
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Название">
                            <input
                                className="ent-input"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Скрыть блок при закрытом инциденте"
                                autoFocus
                            />
                        </Field>

                        <Field label="ID правила" help="Data ID, до 30 символов. Предлагается автоматически.">
                            <input
                                className="ent-input"
                                style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                                value={effectiveId}
                                onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
                                placeholder="hideBlockOnClosed"
                            />
                        </Field>
                    </div>

                    {errors.length > 0 && (
                        <div className="ent-banner ent-banner--error" style={{ marginTop: 10 }}>
                            {errors.join(' · ')}
                        </div>
                    )}
                    <Field label="Условие" help="Можно изменить после создания на вкладке «Условие».">
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={condition === true ? 'true' : String(condition)}
                            onChange={(e) => {
                                const v = e.target.value;
                                setCondition(v.trim() === '' || v.trim() === 'true' ? true : v);
                            }}
                            placeholder="hasRole('observer')"
                        />
                    </Field>
                </div>
                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canSubmit} onClick={submit}>
                        Создать правило
                    </button>
                </div>
            </div>
        </div>
    );
};

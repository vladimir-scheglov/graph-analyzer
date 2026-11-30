import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { Field, Segmented } from '../entities/ui';
import { InnerViewSelect } from './UiRuleMainTab';
import {
    addUiRule, addUiRuleObject, EFFECT_META, PLATFORM_EFFECTS,
} from './uiRules-handlers';
import type { UiRuleEffect } from '../../types';

interface Props {
    open: boolean;
    onClose: () => void;
    /** Представление сущности, виджеты которого выбраны. */
    viewId: string;
    widgetIds: string[];
}

const CONDITION_PRESETS = [
    { label: 'Всегда', value: 'true' },
    { label: 'По роли', value: "hasRole('observer')" },
    { label: 'Не админ', value: 'NOT isSuperAdmin()' },
];

export const CreateRuleFromWidgetsModal: FC<Props> = ({ open, onClose, viewId, widgetIds }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [card, setCard] = useState<string | null>(null);
    const [effect, setEffect] = useState<UiRuleEffect>('hidden');
    const [condition, setCondition] = useState('true');

    const cards = useMemo(() => {
        const v = schema.views.find((x) => x.id === viewId);
        return ((v?.views ?? []) as any[]).filter((c) => c?.id);
    }, [schema.views, viewId]);

    useEffect(() => {
        if (!open) return;
        setCard(cards[0]?.id ?? null);
        setEffect('hidden');
        setCondition('true');
    }, [open, cards]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const id = useMemo(() => {
        const existing = new Set(schema.uiRules.map((r) => r.id));
        return suggestId(`${effect}Widgets`, 'camel', existing, 'rule');
    }, [schema.uiRules, effect]);

    if (!open) return null;

    const canSubmit = !!card && widgetIds.length > 0;

    const submit = () => {
        if (!canSubmit || !card) return;
        commit((d) => {
            addUiRule(d, {
                id,
                target: 'entity_view',
                view: card,
                effect,
                condition: condition.trim() === '' || condition.trim() === 'true' ? true : condition.trim(),
                name: `${EFFECT_META[effect].label}: ${widgetIds.length} видж.`,
            });
            for (const w of widgetIds) addUiRuleObject(d, id, 'widgets', w);
        });
        select(`uiRule:${id}`);
        setActiveTab('uiRules');
        toast.success(`Правило «${id}» создано`, `Виджетов в правиле: ${widgetIds.length}.`);
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">⚡ UI-правило для выбранных виджетов</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Виджетов: <b>{widgetIds.length}</b>. Правило будет создано в секции UI-правила
                    и сразу откроется для настройки.
                </div>

                <Field label="Карточка (view)" help="В какой карточке сущности применяется правило.">
                    <InnerViewSelect value={card} onChange={setCard} entityViewId={viewId} />
                </Field>

                <Field label="Эффект" help={EFFECT_META[effect]?.hint}>
                    <Segmented
                        className="ent-seg--wide"
                        active={effect}
                        onChange={(k) => setEffect(k as UiRuleEffect)}
                        tabs={PLATFORM_EFFECTS.map((e) => ({
                            key: e,
                            label: `${EFFECT_META[e].glyph} ${EFFECT_META[e].label}`,
                            title: EFFECT_META[e].hint,
                        }))}
                    />
                </Field>

                <Field label="Условие">
                    <input
                        className="ent-input"
                        style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                        value={condition}
                        onChange={(e) => setCondition(e.target.value)}
                        placeholder="hasRole('observer')"
                    />
                    <div className="ent-chips" style={{ marginTop: 6 }}>
                        {CONDITION_PRESETS.map((p) => (
                            <button
                                key={p.label}
                                type="button"
                                className="ent-chip ent-chip--click"
                                onClick={() => setCondition(p.value)}
                            >{p.label}</button>
                        ))}
                    </div>
                </Field>

                <div className="uir-widgetlist">
                    {widgetIds.map((w) => <code key={w} className="ent-pill">{w}</code>)}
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

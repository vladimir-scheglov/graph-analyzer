import { useEffect, type FC } from 'react';
import type { UiRuleEffect } from '../../types';
import { EFFECT_META } from './uiRules-handlers';

export interface UiRuleTemplate {
    id: string;
    label: string;
    hint: string;
    target: 'entity_view' | 'list_view';
    effect: UiRuleEffect;
    condition: string | true;
    name: string;
}

export const UI_RULE_TEMPLATES: UiRuleTemplate[] = [
    {
        id: 'hideByRole', label: 'Скрыть по роли',
        hint: 'Виджеты и группы не видны пользователям с указанной ролью.',
        target: 'entity_view', effect: 'hidden',
        condition: "hasRole('observer')", name: 'Скрыть для наблюдателя',
    },
    {
        id: 'hideColumnsByRole', label: 'Скрыть колонки по роли',
        hint: 'Колонки списка скрываются для указанной роли. Фильтры и сортировки продолжают работать.',
        target: 'list_view', effect: 'hidden',
        condition: "hasRole('observer')", name: 'Скрыть колонки для наблюдателя',
    },
    {
        id: 'readonlyClosed', label: 'Только чтение при закрытом статусе',
        hint: 'Поля нельзя редактировать, когда объект перешёл в конечный статус. Замените статус на свой.',
        target: 'entity_view', effect: 'readonly',
        condition: "@doc.status = 'CLOSED'", name: 'Чтение при закрытом статусе',
    },
    {
        id: 'editableAuthor', label: 'Редактирует только автор',
        hint: 'Право редактирования сохраняется за создателем объекта (парное правило к readonly).',
        target: 'entity_view', effect: 'editable',
        condition: '@doc.createdBy = @CurrentUser.id', name: 'Редактирование только автором',
    },
    {
        id: 'hideNonAdmin', label: 'Скрыть не-администраторам',
        hint: 'Блок виден только суперадминистраторам.',
        target: 'entity_view', effect: 'hidden',
        condition: 'NOT isSuperAdmin()', name: 'Скрыть не-администраторам',
    },
    {
        id: 'showAdmin', label: 'Показать администраторам',
        hint: 'Возвращает видимость скрытых виджетов для суперадминов (белый список).',
        target: 'entity_view', effect: 'show',
        condition: 'isSuperAdmin()', name: 'Показать суперадминам',
    },
    {
        id: 'alwaysHidden', label: 'Всегда скрыто (под show-правило)',
        hint: 'Базовое скрытие для всех; точечный возврат — отдельным show-правилом ниже в схеме.',
        target: 'entity_view', effect: 'hidden',
        condition: true, name: 'Всегда скрыто',
    },
];

interface Props {
    open: boolean;
    onClose: () => void;
    onPick: (t: UiRuleTemplate) => void;
}

export const UiRuleTemplatesModal: FC<Props> = ({ open, onClose, onPick }) => {
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">⚡ Шаблоны UI-правил</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Типовые сценарии с готовым условием и эффектом. После создания выберите
                    представление и объекты правила.
                </div>
                <div className="uir-tpls">
                    {UI_RULE_TEMPLATES.map((t) => {
                        const em = EFFECT_META[t.effect];
                        return (
                            <button
                                key={t.id}
                                type="button"
                                className="uir-tpl"
                                style={{ ['--t-hue' as never]: `var(${em.hue})` }}
                                onClick={() => onPick(t)}
                            >
                                <span className="uir-tpl__glyph">{em.glyph}</span>
                                <span className="uir-tpl__body">
                                    <span className="uir-tpl__name">{t.label}</span>
                                    <span className="uir-tpl__hint">{t.hint}</span>
                                    <span className="uir-tpl__meta">
                                        <code>{t.condition === true ? 'true' : t.condition}</code>
                                        <span className="ent-pill">{t.target === 'list_view' ? '☰ список' : '◈ карточка'}</span>
                                        <span className="ent-pill" style={{ color: `var(${em.hue})` }}>{em.short}</span>
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </div>
                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                </div>
            </div>
        </div>
    );
};

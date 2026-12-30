import React from 'react';
import { useGraphStore } from '../../state/useGraphStore';
import { MIcon } from '../common/MIcon';

export interface SidebarSection {
    id: string;
    title: string;
    icon: string;
}

export interface SidebarMenuProps {
    sections: SidebarSection[];
    onCollapseAll: () => void;
    onExpandAll: () => void;
    onExportStats: () => void;
    onClose: () => void;
}

/** Пресеты порядка секций (S7). «Минимум» дополнительно скрывает остальные. */
const PRESETS: Array<{
    id: string;
    label: string;
    icon: string;
    order: string[];
    hideRest: boolean;
}> = [
    {
        id: 'analyst',
        label: 'Аналитик',
        icon: 'monitor_heart',
        order: [
            'project-health',
            'problems',
            'ratings',
            'activity',
            'clouds',
            'domains',
            'favorites',
            'my-todos',
            'news',
            'legend',
        ],
        hideRest: false,
    },
    {
        id: 'navigator',
        label: 'Навигатор',
        icon: 'explore',
        order: [
            'domains',
            'favorites',
            'problems',
            'project-health',
            'my-todos',
            'news',
            'ratings',
            'activity',
            'clouds',
            'legend',
        ],
        hideRest: false,
    },
    {
        id: 'minimal',
        label: 'Минимум',
        icon: 'crop_free',
        order: ['domains', 'problems', 'favorites'],
        hideRest: true,
    },
];

export function SidebarMenu({
    sections,
    onCollapseAll,
    onExpandAll,
    onExportStats,
    onClose,
}: SidebarMenuProps) {
    const hidden = useGraphStore((s) => s.hiddenSidebarSections);
    const toggleHidden = useGraphStore((s) => s.toggleHiddenSidebarSection);
    const focusMode = useGraphStore((s) => s.sidebarFocusMode);

    const applyPreset = (preset: (typeof PRESETS)[number]) => {
        const st = useGraphStore.getState();
        const known = sections.map((s) => s.id);
        // Порядок всегда полный: «Минимум» лишь прячет остальные секции,
        // иначе «Показать все» не вернёт их (рендер идёт по порядку).
        const order = preset.hideRest
            ? [...preset.order, ...known.filter((id) => !preset.order.includes(id))]
            : preset.order;
        st.setSidebarSectionOrder(order);
        for (const id of known) {
            const shouldHide = preset.hideRest && !preset.order.includes(id);
            if (shouldHide !== st.hiddenSidebarSections.has(id))
                st.toggleHiddenSidebarSection(id);
        }
        if (preset.hideRest) st.setSidebarFocusMode(false);
        onClose();
    };

    return (
        <div className="menu" style={{ padding: 6 }}>
            <div className="menu__label">Пресет</div>
            {PRESETS.map((p) => (
                <button
                    key={p.id}
                    className="menu__item"
                    onClick={() => applyPreset(p)}
                    title={
                        p.hideRest
                            ? 'Только домены, проблемы и избранное'
                            : 'Порядок секций: ' + p.label.toLowerCase()
                    }
                >
                    <span className="menu__icon">
                        <MIcon name={p.icon} size="sm" />
                    </span>
                    <span className="menu__text">{p.label}</span>
                </button>
            ))}

            <div className="menu__divider" />
            <label className="menu__checkbox">
                <input
                    type="checkbox"
                    checked={focusMode}
                    onChange={() =>
                        useGraphStore.getState().setSidebarFocusMode(!focusMode)
                    }
                />
                <span className="menu__check" />
                <MIcon name="center_focus_strong" size="sm" className="menu__icon" />
                <span className="menu__text">Фокус-режим</span>
            </label>

            <div className="menu__divider" />
            <div className="menu__label">Секции</div>
            <button
                className="menu__item"
                onClick={() => {
                    onCollapseAll();
                    onClose();
                }}
            >
                <span className="menu__icon">
                    <MIcon name="unfold_less" size="sm" />
                </span>
                <span className="menu__text">Свернуть все</span>
            </button>
            <button
                className="menu__item"
                onClick={() => {
                    onExpandAll();
                    onClose();
                }}
            >
                <span className="menu__icon">
                    <MIcon name="unfold_more" size="sm" />
                </span>
                <span className="menu__text">Развернуть все</span>
            </button>

            <div className="menu__divider" />
            <div className="menu__label">Показывать секции</div>
            {sections.map((s) => {
                const isHidden = hidden.has(s.id);
                return (
                    <label key={s.id} className="menu__checkbox">
                        <input
                            type="checkbox"
                            checked={!isHidden}
                            onChange={() => toggleHidden(s.id)}
                        />
                        <span className="menu__check" />
                        <MIcon name={s.icon} size="sm" className="menu__icon" />
                        <span className="menu__text">{s.title}</span>
                    </label>
                );
            })}

            <div className="menu__divider" />
            <button
                className="menu__item"
                onClick={() => {
                    onExportStats();
                    onClose();
                }}
            >
                <span className="menu__icon">
                    <MIcon name="download" size="sm" />
                </span>
                <span className="menu__text">Экспорт статистики (MD)</span>
            </button>
        </div>
    );
}
import type { CSSProperties } from 'react';
import type { DomainSchema, UiPresetSchema } from '../../types';
import { validateUiPresetId } from './uiPresets-handlers';

export interface PropDef {
    key: string;
    label: string;
    hint: string;
    kind: 'color' | 'text' | 'bool' | 'number';
    example: string;
}

/** Свойства внешнего вида из требований к пресетам (CSS-обозначения). */
export const KNOWN_PROPS: PropDef[] = [
    { key: 'color', label: 'Цвет шрифта', hint: 'Название или код цвета CSS', kind: 'color', example: '#ef4444' },
    { key: 'background-color', label: 'Цвет заливки', hint: 'Фон элемента', kind: 'color', example: '#fee2e2' },
    { key: 'font-weight', label: 'Начертание', hint: 'bold / normal / 100–900', kind: 'text', example: 'bold' },
    { key: 'font-style', label: 'Курсив', hint: 'italic / normal', kind: 'text', example: 'italic' },
    { key: 'text-decoration', label: 'Подчёркивание', hint: 'underline / line-through / none', kind: 'text', example: 'underline' },
    { key: 'opacity', label: 'Прозрачность', hint: '0–1', kind: 'number', example: '0.6' },
    { key: 'collapsed', label: 'Группа свёрнута', hint: 'Состояние группы виджетов по умолчанию', kind: 'bool', example: 'true' },
];

export interface PresetTemplate {
    id: string;
    label: string;
    hint: string;
    glyph: string;
    props: Record<string, unknown>;
}

export const PRESET_TEMPLATES: PresetTemplate[] = [
    { id: 'dimmed', label: 'Приглушённый', hint: 'Серый цвет и прозрачность — второстепенные данные.', glyph: '◌', props: { color: '#9ca3af', opacity: 0.7 } },
    { id: 'accent', label: 'Акцент', hint: 'Фирменный цвет и жирное начертание.', glyph: '◆', props: { color: '#6366f1', 'font-weight': 'bold' } },
    { id: 'warning', label: 'Предупреждение', hint: 'Оранжевый текст на светлой заливке.', glyph: '⚠', props: { color: '#d97706', 'background-color': '#fef3c7' } },
    { id: 'danger', label: 'Ошибка', hint: 'Красный текст на светлой заливке.', glyph: '✕', props: { color: '#dc2626', 'background-color': '#fee2e2' } },
    { id: 'success', label: 'Успех', hint: 'Зелёный текст.', glyph: '✓', props: { color: '#16a34a' } },
    { id: 'collapsedGroup', label: 'Свёрнутая группа', hint: 'Группа виджетов свёрнута по умолчанию.', glyph: '▸', props: { collapsed: true } },
    { id: 'mutedItalic', label: 'Курсив-комментарий', hint: 'Серый курсив для пояснений.', glyph: '✎', props: { color: '#9ca3af', 'font-style': 'italic' } },
];

/** Строка ввода → типизированное значение (boolean / number / string). */
export function parsePropValue(input: string): unknown {
    const t = input.trim();
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (t !== '' && !isNaN(Number(t))) return Number(t);
    return input;
}

export function propValueToString(v: unknown): string {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
}

/** Превью пресета на образце текста (только визуализируемые CSS-свойства). */
export function presetPreviewStyle(props: Record<string, unknown>): CSSProperties {
    const s: CSSProperties = {};
    const str = (k: string): string | undefined => {
        const v = props[k];
        return typeof v === 'string' || typeof v === 'number' ? String(v) : undefined;
    };
    if (str('color')) s.color = str('color');
    if (str('background-color')) s.backgroundColor = str('background-color');
    if (str('font-weight')) s.fontWeight = str('font-weight') as CSSProperties['fontWeight'];
    if (str('font-style')) s.fontStyle = str('font-style') as CSSProperties['fontStyle'];
    if (str('text-decoration')) s.textDecoration = str('text-decoration');
    const op = props['opacity'];
    if (typeof op === 'number' || (typeof op === 'string' && op !== '' && !isNaN(Number(op)))) {
        s.opacity = Number(op);
    }
    return s;
}

export interface UiPresetIssue {
    severity: 'error' | 'warning';
    message: string;
}

export function validateUiPreset(
    schema: DomainSchema,
    preset: UiPresetSchema,
    allIds: string[],
): UiPresetIssue[] {
    const out: UiPresetIssue[] = [];
    const idErr = validateUiPresetId(preset.id);
    if (idErr) out.push({ severity: 'error', message: `ID: ${idErr}` });
    if (allIds.filter((x) => x === preset.id).length > 1) {
        out.push({ severity: 'error', message: `Дубликат ID «${preset.id}»` });
    }
    if (preset.propsArray) {
        out.push({
            severity: 'warning',
            message: 'props задан массивом объектов — платформа это допускает, но конструктор работает с объектом. Конвертируйте.',
        });
    } else if (Object.keys(preset.props ?? {}).length === 0) {
        out.push({ severity: 'warning', message: 'Нет свойств — пресет ничего не меняет.' });
    }
    if (preset.name) {
        out.push({ severity: 'warning', message: 'Поле name платформа игнорирует (в zod только id и props).' });
    }
    if (preset.description) {
        out.push({ severity: 'warning', message: 'Поле description платформа игнорирует (в zod только id и props).' });
    }
    for (const [k, v] of Object.entries(preset.props ?? {})) {
        if (!k.trim()) out.push({ severity: 'error', message: 'Пустое имя свойства.' });
        if (v === null || v === undefined || v === '') {
            out.push({ severity: 'warning', message: `Свойство «${k}» без значения.` });
        }
    }
    return out;
}

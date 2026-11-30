import type { CounterColorPatternSchema, DomainSchema } from '../../types';
import { validatePatternId } from './counterColorPatterns-handlers';

/** Форматы порогов из zod: проценты 1–100% или время вида 1w2d3h4m. */
export const PERCENT_RE = /^(?!0%)([1-9][0-9]?|100)%$/;
export const TIME_RE = /^([1-9]+[0-9]*[wdhm])+$/;

export type ThresholdFormat = 'percent' | 'time' | 'invalid' | 'empty';

export function thresholdFormat(v: string): ThresholdFormat {
    if (!v) return 'empty';
    if (PERCENT_RE.test(v)) return 'percent';
    if (TIME_RE.test(v)) return 'time';
    return 'invalid';
}

/** Время в минутах (w=недели, d=дни, h=часы, m=минуты). */
export function timeToMinutes(v: string): number {
    let total = 0;
    for (const m of v.matchAll(/([1-9]+[0-9]*)([wdhm])/g)) {
        const n = Number(m[1]);
        switch (m[2]) {
            case 'w': total += n * 60 * 24 * 7; break;
            case 'd': total += n * 60 * 24; break;
            case 'h': total += n * 60; break;
            case 'm': total += n; break;
        }
    }
    return total;
}

export function minutesToLabel(min: number): string {
    if (min <= 0) return '0м';
    const w = Math.floor(min / (60 * 24 * 7));
    const d = Math.floor((min % (60 * 24 * 7)) / (60 * 24));
    const h = Math.floor((min % (60 * 24)) / 60);
    const m = min % 60;
    return [w && `${w}нед`, d && `${d}д`, h && `${h}ч`, m && `${m}м`].filter(Boolean).join(' ');
}

/** Числовое значение порога для сравнения (проценты или минуты). */
export function thresholdValue(v: string): number | null {
    const f = thresholdFormat(v);
    if (f === 'percent') return Number(v.replace('%', ''));
    if (f === 'time') return timeToMinutes(v);
    return null;
}

export interface PatternTemplate {
    id: string;
    label: string;
    hint: string;
    yellow: string;
    red: string;
}

export const PATTERN_TEMPLATES: PatternTemplate[] = [
    { id: 'slaPercent', label: 'SLA в процентах', hint: 'Жёлтый при 50% прогресса, красный при 80%.', yellow: '50%', red: '80%' },
    { id: 'sla8h', label: 'SLA 8 часов', hint: 'Жёлтый после 4 часов, красный после 8 часов.', yellow: '4h', red: '8h' },
    { id: 'slaDay', label: 'SLA сутки', hint: 'Жёлтый после 12 часов, красный после суток.', yellow: '12h', red: '1d' },
    { id: 'slaWeek', label: 'SLA неделя', hint: 'Жёлтый после 2 дней, красный после недели.', yellow: '2d', red: '1w' },
    { id: 'quarter', label: 'Четверти', hint: 'Жёлтый при 25%, красный при 50% прогресса.', yellow: '25%', red: '50%' },
];

export const QUICK_PERCENT = ['25%', '50%', '75%', '90%', '100%'];
export const QUICK_TIME = ['30m', '1h', '4h', '8h', '1d', '2d', '1w'];

export interface PatternIssue {
    severity: 'error' | 'warning';
    message: string;
}

export function validatePattern(
    _schema: DomainSchema,
    p: CounterColorPatternSchema,
    allIds: string[],
): PatternIssue[] {
    const out: PatternIssue[] = [];
    const err = (message: string) => out.push({ severity: 'error', message });
    const warn = (message: string) => out.push({ severity: 'warning', message });

    const idErr = validatePatternId(p.id);
    if (idErr) err(`ID: ${idErr}`);
    if (allIds.filter((x) => x === p.id).length > 1) err(`Дубликат ID «${p.id}»`);

    const fy = thresholdFormat(p.yellow);
    const fr = thresholdFormat(p.red);
    if (fy === 'empty') warn('Не задан жёлтый порог (yellow).');
    else if (fy === 'invalid') err(`yellow «${p.yellow}»: формат — N% (1–100) или время (1w2d3h4m).`);
    if (fr === 'empty') warn('Не задан красный порог (red).');
    else if (fr === 'invalid') err(`red «${p.red}»: формат — N% (1–100) или время (1w2d3h4m).`);

    if (fy !== 'empty' && fr !== 'empty' && fy !== 'invalid' && fr !== 'invalid') {
        if (fy !== fr) {
            err('yellow и red должны быть в одном формате (оба % или оба время).');
        } else {
            const y = thresholdValue(p.yellow)!;
            const r = thresholdValue(p.red)!;
            // Пороги — по прогрессу/истекшему времени: yellow срабатывает раньше red.
            if (y >= r) err('yellow должен быть меньше red (срабатывает раньше).');
        }
    }
    return out;
}

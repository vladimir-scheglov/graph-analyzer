import type { DomainSchema } from '../../types';
import { SYSTEM_ATTRIBUTES } from '../entities/entity-utils';

export const FORMAT_TYPES = ['Date', 'Time', 'Timestamp', 'TimestampRange'] as const;
export type FormatType = typeof FORMAT_TYPES[number];

export const FORMAT_DEFAULTS: Record<FormatType, string> = {
    Date: 'DD-MM-YYYY',
    Time: 'HH:mm:ss',
    Timestamp: 'DD-MM-YYYYTHH:mm:ss',
    TimestampRange: 'DD-MM-YYYYTHH:mm:ss',
};

export const FORMAT_HINTS: Record<FormatType, string> = {
    Date: 'Дата (Moment): DD.MM.YYYY, YYYY-MM-DD…',
    Time: 'Время (Moment): HH:mm:ss, HH:mm…',
    Timestamp: 'Дата и время (Moment): DD.MM.YYYY HH:mm…',
    TimestampRange: 'Интервал дат (Moment), формат для обеих границ.',
};

/** Упрощённый Moment-форматтер для превью (DD MM YYYY YY HH mm ss + литералы). */
export function formatPreview(format: string, d: Date = new Date()): string {
    if (!format) return '—';
    const pad = (n: number) => String(n).padStart(2, '0');
    const tokens: Record<string, string> = {
        YYYY: String(d.getFullYear()),
        YY: String(d.getFullYear()).slice(-2),
        MM: pad(d.getMonth() + 1),
        DD: pad(d.getDate()),
        HH: pad(d.getHours()),
        mm: pad(d.getMinutes()),
        ss: pad(d.getSeconds()),
    };
    return format.replace(/YYYY|YY|MM|DD|HH|mm|ss/g, (t) => tokens[t] ?? t);
}

export function parseIdList(v: string | undefined): string[] {
    if (!v || v === 'all') return [];
    return v.split(',').map((s) => s.trim()).filter(Boolean);
}

export function joinIdList(ids: string[]): string {
    return [...new Set(ids.filter(Boolean))].join(',');
}

export interface ExchangeIssue {
    severity: 'error' | 'warning';
    message: string;
    /** 'domain' или entityId. */
    scope: string;
}

export function validateExchange(schema: DomainSchema): ExchangeIssue[] {
    const out: ExchangeIssue[] = [];
    const s = schema.exchangeSettings;
    if (!s) return out;
    const warn = (message: string, scope: string) => out.push({ severity: 'warning', message, scope });

    for (const key of Object.keys(s.attributeFormats ?? {})) {
        if (!(FORMAT_TYPES as readonly string[]).includes(key)) {
            warn(`attributeFormats: неизвестный тип «${key}» (допустимы Date, Time, Timestamp, TimestampRange).`, 'domain');
        }
    }

    const systemIds = new Set(SYSTEM_ATTRIBUTES.map((a) => a.id));
    const entityIds = new Set(schema.entities.map((e) => e.id));

    for (const [entityId, es] of Object.entries(s.entities ?? {})) {
        const entity = schema.entities.find((e) => e.id === entityId);
        if (!entity) {
            warn(`Сущность «${entityId}» из entities не найдена в схеме.`, entityId);
            continue;
        }
        const attrIds = new Set(entity.attributes.map((a) => a.id));
        const linkageIds = new Set(schema.linkages.map((l) => l.id));

        if (es.forExport && !attrIds.has(es.forExport)) {
            warn(`forExport: атрибут «${es.forExport}» не найден у сущности.`, entityId);
        }
        for (const id of parseIdList(es.upsertWith)) {
            if (!attrIds.has(id) && !linkageIds.has(id)) {
                warn(`upsertWith: «${id}» не найден среди атрибутов и связей.`, entityId);
            }
        }
        for (const id of parseIdList(es.ignoreAttributes)) {
            if (!attrIds.has(id) && !linkageIds.has(id)) {
                warn(`ignoreAttributes: «${id}» не найден среди атрибутов и связей.`, entityId);
            }
        }
        if (es.exportSystemAttributes && es.exportSystemAttributes !== 'all') {
            for (const id of parseIdList(es.exportSystemAttributes)) {
                if (!systemIds.has(id)) {
                    warn(`exportSystemAttributes: «${id}» не является системным атрибутом.`, entityId);
                }
            }
        }
    }

    // сущности домена, не включённые в обмен — информационно (не предупреждение)
    void entityIds;
    return out;
}

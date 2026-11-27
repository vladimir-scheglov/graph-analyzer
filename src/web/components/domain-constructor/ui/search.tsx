import { useMemo, type FC } from 'react';

export interface SearchQuery {
    raw: string;
    /** Нормализованный текст запроса без префикса '#', в нижнем регистре. */
    text: string;
    /** Запрос начинается с '#' — искать только по идентификаторам. */
    idOnly: boolean;
    /** Есть непустой текст для фильтрации. */
    active: boolean;
}

export function parseSearchQuery(raw: string): SearchQuery {
    const trimmed = (raw ?? '').trim();
    const idOnly = trimmed.startsWith('#');
    const text = (idOnly ? trimmed.slice(1) : trimmed).trim().toLowerCase();
    return { raw: raw ?? '', text, idOnly, active: text.length > 0 };
}

export function toggleIdOnly(raw: string): string {
    const trimmed = (raw ?? '').trimStart();
    return trimmed.startsWith('#') ? trimmed.slice(1).trimStart() : `#${trimmed}`;
}

/**
 * Единое правило поиска для всех разделов конструктора.
 * Обычный режим: ID + переданные имена/поля. Режим '#': только ID.
 */
export function matchesQuery(
    q: SearchQuery,
    fields: { id: string; names?: Array<string | null | undefined> },
): boolean {
    if (!q.active) return true;
    if ((fields.id ?? '').toLowerCase().includes(q.text)) return true;
    if (q.idOnly) return false;
    return (fields.names ?? []).some((n) => (n ?? '').toLowerCase().includes(q.text));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Подсветка совпавшего фрагмента — видно, почему элемент остался в списке. */
export const Highlight: FC<{ text: string; query: string; className?: string }> = ({
    text, query, className,
}) => {
    const value = text ?? '';
    const parts = useMemo(() => {
        const q = (query ?? '').trim();
        if (!q || !value) return null;
        const re = new RegExp(escapeRe(q), 'ig');
        const out: Array<{ t: string; hit: boolean }> = [];
        let last = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(value))) {
            if (m.index > last) out.push({ t: value.slice(last, m.index), hit: false });
            out.push({ t: m[0], hit: true });
            last = m.index + m[0].length;
            if (m[0].length === 0) re.lastIndex++;
        }
        if (last < value.length) out.push({ t: value.slice(last), hit: false });
        return out.length ? out : null;
    }, [value, query]);

    if (!parts) return <span className={className}>{value}</span>;
    return (
        <span className={className}>
            {parts.map((p, i) => (p.hit
                ? <mark key={i} className="dc-mark">{p.t}</mark>
                : <span key={i}>{p.t}</span>))}
        </span>
    );
};

const cx = (...p: Array<string | false | null | undefined>) => p.filter(Boolean).join(' ');

interface SearchBoxProps {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    ariaLabel?: string;
    className?: string;
    /** Показывать переключатель «только по ID» (префикс '#'). */
    allowIdOnly?: boolean;
    idOnlyPlaceholder?: string;
    /** Палитра раздела; сохраняет и легаси-класс для существующей раскладки. */
    variant?: 'ent' | 'dt';
}

export const SearchBox: FC<SearchBoxProps> = ({
    value, onChange, placeholder = 'Поиск…', ariaLabel, className,
    allowIdOnly = false, idOnlyPlaceholder = 'Поиск по идентификатору…', variant = 'ent',
}) => {
    const q = parseSearchQuery(value);
    return (
        <div
            className={cx(
                'dc-searchbox',
                variant === 'ent' ? 'ent-search' : 'dt-search',
                allowIdOnly && q.idOnly && 'dc-searchbox--id',
                allowIdOnly && 'dc-searchbox--hashable',
                className,
            )}
        >
            <svg className="dc-searchbox__icon" viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="8.6" cy="8.6" r="5.6" />
                <path d="M12.9 12.9 L17.4 17.4" />
            </svg>
            <input
                className="dc-searchbox__input"
                value={value}
                placeholder={allowIdOnly && q.idOnly ? idOnlyPlaceholder : placeholder}
                aria-label={ariaLabel ?? placeholder}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') { e.preventDefault(); onChange(''); }
                }}
            />
            {allowIdOnly && (
                <button
                    type="button"
                    className={cx('dc-searchbox__hash', q.idOnly && 'dc-searchbox__hash--on')}
                    aria-pressed={q.idOnly}
                    title={q.idOnly
                        ? 'Режим «только по ID» включён — нажмите, чтобы искать и по названиям'
                        : 'Искать только по идентификаторам (или начните запрос с #)'}
                    onClick={() => onChange(toggleIdOnly(value))}
                >#</button>
            )}
            {value && (
                <button
                    type="button"
                    className="dc-searchbox__clear"
                    aria-label="Очистить поиск"
                    onClick={() => onChange('')}
                >×</button>
            )}
        </div>
    );
};
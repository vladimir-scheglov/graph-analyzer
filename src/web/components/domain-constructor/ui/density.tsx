import type { FC } from 'react';

export type Density = 'comfortable' | 'compact';

export function readDensity(key: string): Density {
    try {
        return localStorage.getItem(key) === 'compact' ? 'compact' : 'comfortable';
    } catch {
        return 'comfortable';
    }
}

export function writeDensity(key: string, value: Density): void {
    try { localStorage.setItem(key, value); } catch { /* noop */ }
}

const cx = (...p: Array<string | false | null | undefined>) => p.filter(Boolean).join(' ');

export const DensityToggle: FC<{
    value: Density;
    onChange: (v: Density) => void;
    className?: string;
}> = ({ value, onChange, className }) => (
    <div className={cx('dc-viewgroup', className)} role="group" aria-label="Плотность списка">
        <button
            type="button"
            className={cx('dc-viewbtn', value === 'comfortable' && 'dc-viewbtn--on')}
            aria-pressed={value === 'comfortable'}
            aria-label="Свободная плотность"
            title="Свободно — название и идентификатор в две строки, все бейджи"
            onClick={() => onChange('comfortable')}
        >
            <svg viewBox="0 0 16 16" aria-hidden="true">
                <rect x="1.6" y="2.4" width="12.8" height="4.6" rx="1.5" />
                <rect x="1.6" y="9" width="12.8" height="4.6" rx="1.5" />
            </svg>
        </button>
        <button
            type="button"
            className={cx('dc-viewbtn', value === 'compact' && 'dc-viewbtn--on')}
            aria-pressed={value === 'compact'}
            aria-label="Компактная плотность"
            title="Компактно — одна строка на элемент, больше видно на экране"
            onClick={() => onChange('compact')}
        >
            <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2 3.2h12M2 6.4h12M2 9.6h12M2 12.8h12" />
            </svg>
        </button>
    </div>
);
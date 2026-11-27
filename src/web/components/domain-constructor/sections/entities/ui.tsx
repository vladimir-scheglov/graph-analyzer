import {
    useCallback, useEffect, useRef, useState, type FC, type ReactNode,
} from 'react';
import { AnchoredLayer } from '../../ui/anchored-layer';
import { typeGroup } from './entity-utils';
import { SearchBox } from '../../ui/search';
import { usePendingCommit } from '../../ui/pending-commit';

export const cx = (...parts: Array<string | false | null | undefined>) =>
    parts.filter(Boolean).join(' ');

// ============ Поиск ============
export const SearchField: FC<{
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    className?: string;
    ariaLabel?: string;
    allowIdOnly?: boolean;
    idOnlyPlaceholder?: string;
}> = ({ value, onChange, placeholder, className, ariaLabel, allowIdOnly, idOnlyPlaceholder }) => (
    <SearchBox
        variant="ent"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={className}
        ariaLabel={ariaLabel}
        allowIdOnly={allowIdOnly}
        idOnlyPlaceholder={idOnlyPlaceholder}
    />
);

// ============ Подсказка в тултипе ============
export const HintDot: FC<{ children: ReactNode; label?: string }> = ({ children, label = 'Подсказка' }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLButtonElement | null>(null);
    return (
        <>
            <button
                ref={ref}
                type="button"
                className={cx('ent-help', open && 'ent-help--on')}
                aria-label={label}
                onMouseEnter={() => setOpen(true)}
                onMouseLeave={() => setOpen(false)}
                onFocus={() => setOpen(true)}
                onBlur={() => setOpen(false)}
                onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
            >?</button>
            <AnchoredLayer
                open={open}
                anchorRef={ref}
                onClose={() => setOpen(false)}
                minWidth={210}
                maxWidth={330}
                preferredHeight={220}
                matchWidth={false}
                autoFocusSelector={null}
                role="tooltip"
                className="dcs-layer--hint"
            >
                <div className="ent-help__body">{children}</div>
            </AnchoredLayer>
        </>
    );
};

// ============ InlineText ============
export const InlineText: FC<{
    value: string;
    onCommit: (v: string) => void;
    placeholder?: string;
    disabled?: boolean;
    mono?: boolean;
    className?: string;
    validate?: (v: string) => string | null;
    title?: string;
    multiline?: boolean;
    autoFocus?: boolean;
}> = ({
    value, onCommit, placeholder, disabled, mono, className, validate, title, multiline, autoFocus,
}) => {
        const [local, setLocal] = useState(value);
        const [error, setError] = useState<string | null>(null);
        useEffect(() => { setLocal(value); setError(null); }, [value]);

        const commit = () => {
            if (local === value) return;
            const err = validate ? validate(local) : null;
            if (err) { setError(err); setLocal(value); return; }
            setError(null);
            onCommit(local);
        };
        usePendingCommit(local !== value, commit);

        const common = {
            className: cx('ent-inline', mono && 'ent-inline--mono', error && 'ent-inline--error', className),
            value: local,
            placeholder,
            disabled,
            title: error ?? title,
            autoFocus,
            onChange: (e: any) => setLocal(e.target.value),
            onBlur: commit,
            onClick: (e: any) => e.stopPropagation(),
            onKeyDown: (e: any) => {
                e.stopPropagation();
                if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {
                    e.preventDefault(); commit(); (e.target as HTMLElement).blur();
                }
                if (e.key === 'Escape') { setLocal(value); setError(null); (e.target as HTMLElement).blur(); }
            },
        };

        return multiline
            ? <textarea {...common} className={cx(common.className, 'ent-inline--area')} rows={3} />
            : <input {...common} />;
    };

// ============ NumberInput ============
export const NumberInput: FC<{
    value: number | undefined;
    onCommit: (v: number | undefined) => void;
    integer?: boolean;
    min?: number;
    max?: number;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}> = ({ value, onCommit, integer, min, max, placeholder, disabled, className }) => {
    const [local, setLocal] = useState(value === undefined ? '' : String(value));
    useEffect(() => setLocal(value === undefined ? '' : String(value)), [value]);

    const commit = () => {
        const t = local.trim().replace(',', '.');
        if (t === '') { if (value !== undefined) onCommit(undefined); return; }
        const n = Number(t);
        if (!Number.isFinite(n)) { setLocal(value === undefined ? '' : String(value)); return; }
        let v = integer ? Math.trunc(n) : n;
        if (min !== undefined) v = Math.max(min, v);
        if (max !== undefined) v = Math.min(max, v);
        if (v !== value) onCommit(v);
        setLocal(String(v));
    };

    usePendingCommit(local !== (value === undefined ? '' : String(value)), commit);

    return (
        <input
            className={cx('ent-inline', 'ent-inline--num', className)}
            type="number"
            inputMode={integer ? 'numeric' : 'decimal'}
            value={local}
            min={min}
            max={max}
            placeholder={placeholder}
            disabled={disabled}
            onChange={(e) => setLocal(e.target.value)}
            onBlur={commit}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') { e.preventDefault(); commit(); (e.target as HTMLElement).blur(); }
                if (e.key === 'Escape') { setLocal(value === undefined ? '' : String(value)); (e.target as HTMLElement).blur(); }
            }}
        />
    );
};

// ============ Switch ============
export const Switch: FC<{
    checked: boolean;
    onChange: (v: boolean) => void;
    disabled?: boolean;
    label?: ReactNode;
    small?: boolean;
    title?: string;
}> = ({ checked, onChange, disabled, label, small, title }) => (
    <label
        className={cx('ent-switch', small && 'ent-switch--small', disabled && 'ent-switch--disabled')}
        title={title}
    >
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            className={cx('ent-switch__track', checked && 'ent-switch__track--on')}
            disabled={disabled}
            onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
        >
            <span className="ent-switch__thumb" />
        </button>
        {label && <span className="ent-switch__label">{label}</span>}
    </label>
);

// ============ TypeBadge ============
export const TypeBadge: FC<{ type: string; compact?: boolean }> = ({ type, compact }) => {
    const g = typeGroup(type);
    return (
        <span
            className={cx('ent-type', compact && 'ent-type--compact')}
            style={{
                color: `var(${g.hue})`,
                background: `color-mix(in srgb, var(${g.hue}) 13%, transparent)`,
                borderColor: `color-mix(in srgb, var(${g.hue}) 38%, transparent)`,
            }}
            title={g.label}
        >
            <span className="ent-type__glyph">{g.glyph}</span>
            {!compact && <span className="ent-type__name">{type}</span>}
        </span>
    );
};

// ============ Chip ============
export const Chip: FC<{
    children: ReactNode;
    onRemove?: () => void;
    onClick?: () => void;
    tone?: 'default' | 'accent' | 'warn';
    title?: string;
}> = ({ children, onRemove, onClick, tone = 'default', title }) => (
    <span
        className={cx('ent-chip', `ent-chip--${tone}`, onClick && 'ent-chip--click')}
        onClick={onClick}
        title={title}
        role={onClick ? 'button' : undefined}
    >
        {children}
        {onRemove && (
            <button type="button" className="ent-chip__x" onClick={(e) => { e.stopPropagation(); onRemove(); }}>×</button>
        )}
    </span>
);

// ============ Segmented ============
export const Segmented: FC<{
    tabs: Array<{ key: string; label: ReactNode; count?: number | null; issues?: number; title?: string }>;
    active: string;
    onChange: (key: string) => void;
    className?: string;
}> = ({ tabs, active, onChange, className }) => (
    <div className={cx('ent-seg', className)} role="tablist">
        {tabs.map((t) => (
            <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active === t.key}
                title={t.title}
                className={cx('ent-seg__btn', active === t.key && 'ent-seg__btn--on')}
                onClick={(e) => { e.stopPropagation(); onChange(t.key); }}
            >
                {t.label}
                {t.count !== null && t.count !== undefined && <span className="ent-seg__n">{t.count}</span>}
                {!!t.issues && <span className="ent-seg__dot" title={`${t.issues} проблем`} />}
            </button>
        ))}
    </div>
);

// ============ Field ============
export const Field: FC<{
    label: ReactNode;
    hint?: ReactNode;
    help?: ReactNode;
    error?: string | null;
    children: ReactNode;
    full?: boolean;
    actions?: ReactNode;
}> = ({ label, hint, help, error, children, full, actions }) => (
    <div className={cx('ent-field', full && 'ent-field--full')}>
        <div className="ent-field__head">
            <label className="ent-label">{label}</label>
            {help && <HintDot>{help}</HintDot>}
            {actions && <span className="ent-field__actions">{actions}</span>}
        </div>
        {children}
        {error ? <div className="ent-error">{error}</div> : hint ? <div className="ent-hint">{hint}</div> : null}
    </div>
);

// ============ Проблемы ============
export const IssueList: FC<{
    issues: Array<{ severity: 'error' | 'warning'; message: string }>;
    onJump?: (index: number) => void;
}> = ({ issues, onJump }) => {
    if (issues.length === 0) return null;
    return (
        <div className="ent-issues">
            {issues.map((i, idx) => (
                <div
                    key={idx}
                    className={cx('ent-issue', `ent-issue--${i.severity}`)}
                    role={onJump ? 'button' : undefined}
                    onClick={() => onJump?.(idx)}
                >
                    <span className="ent-issue__icon">{i.severity === 'error' ? '✕' : '⚠'}</span>
                    <span>{i.message}</span>
                </div>
            ))}
        </div>
    );
};

export const IssueBadge: FC<{ errors: number; warnings: number }> = ({ errors, warnings }) => {
    if (!errors && !warnings) return null;
    return (
        <span className="ent-issuebadge">
            {errors > 0 && <span className="ent-issuebadge__e" title={`${errors} ошибок`}>✕{errors}</span>}
            {warnings > 0 && <span className="ent-issuebadge__w" title={`${warnings} предупреждений`}>⚠{warnings}</span>}
        </span>
    );
};

export const Kbd: FC<{ children: ReactNode }> = ({ children }) => <kbd className="ent-kbd">{children}</kbd>;

// ============ Секция ============
export const FormSection: FC<{
    title: ReactNode;
    icon?: ReactNode;
    hint?: ReactNode;
    extra?: ReactNode;
    children: ReactNode;
}> = ({ title, icon, hint, extra, children }) => (
    <section className="ent-formsec">
        <header className="ent-formsec__head">
            {icon && <span className="ent-formsec__icon" aria-hidden="true">{icon}</span>}
            <div className="ent-formsec__titles">
                <h4 className="ent-formsec__title">{title}</h4>
                {hint && <div className="ent-formsec__hint">{hint}</div>}
            </div>
            {extra}
        </header>
        {children}
    </section>
);

// ============ Пустое состояние ============
export const EmptyState: FC<{ icon?: string; title: string; hint?: string; action?: ReactNode }> = ({
    icon = '◇', title, hint, action,
}) => (
    <div className="ent-empty">
        <div className="ent-empty__icon">{icon}</div>
        <div className="ent-empty__title">{title}</div>
        {hint && <div className="ent-empty__hint">{hint}</div>}
        {action}
    </div>
);

// ============ Drag & drop ============
export function useRowDrag(onMove: (from: number, to: number) => void, enabled = true) {
    const [dragging, setDragging] = useState<number | null>(null);
    const [over, setOver] = useState<number | null>(null);
    const reset = useCallback(() => { setDragging(null); setOver(null); }, []);

    const handle = (index: number) => ({
        className: cx('ent-drag', !enabled && 'ent-drag--disabled'),
        draggable: enabled,
        title: enabled ? 'Перетащить для изменения порядка' : 'Порядок недоступен при фильтрации',
        onDragStart: (e: React.DragEvent) => {
            if (!enabled) return;
            setDragging(index);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(index));
        },
        onDragEnd: reset,
    });

    const row = (index: number) => ({
        onDragOver: (e: React.DragEvent) => {
            if (dragging === null) return;
            e.preventDefault();
            if (over !== index) setOver(index);
        },
        onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            if (dragging !== null && dragging !== index) onMove(dragging, index);
            reset();
        },
    });

    const rowClass = (index: number) => cx(
        dragging === index && 'ent-row--dragging',
        over === index && dragging !== index && 'ent-row--dragover',
    );

    return { dragging, over, handle, row, rowClass, reset };
}
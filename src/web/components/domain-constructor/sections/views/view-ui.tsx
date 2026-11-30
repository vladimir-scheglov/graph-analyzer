import { useMemo, useRef, useState, type FC, type ReactNode } from 'react';
import { AnchoredLayer } from '../../ui/anchored-layer';
import { Highlight, matchesQuery, parseSearchQuery } from '../../ui/search';
import { cx, Segmented, Switch } from '../entities/ui';
import { INHERIT_MODES, type InheritMode } from './view-model';
export { RefPicker } from "../../ui/picker";

export interface RefOption {
    value: string; label: string; hint?: string; group?: string; badge?: string; warn?: string;
}

export const Row: FC<{ label: string; children: ReactNode; hint?: string; wide?: boolean }> = ({ label, children, hint, wide }) => (
    <div className={cx('vw-row', wide && 'vw-row--wide')}>
        <span className="vw-row__label" title={hint}>{label}</span>
        <div className="vw-row__control">{children}</div>
    </div>
);

export const Stepper: FC<{
    value: number; min: number; max: number; step?: number; onChange: (v: number) => void; suffix?: string;
}> = ({ value, min, max, step = 1, onChange, suffix }) => (
    <div className="tvg-stepper">
        <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min}>−</button>
        <input
            type="number" value={value} min={min} max={max}
            onChange={(e) => { const n = Number(e.target.value); onChange(Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min); }}
            onKeyDown={(e) => e.stopPropagation()}
        />
        {suffix && <span className="tvg-stepper__suffix">{suffix}</span>}
        <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max}>+</button>
    </div>
);

export const InheritBar: FC<{
    mode: InheritMode | null; hasParent: boolean;
    onChange: (m: InheritMode | null) => void; extra?: ReactNode;
}> = ({ mode, hasParent, onChange, extra }) => {
    if (!hasParent) return null;
    return (
        <div className="vw-inherit">
            <span className="vw-inherit__label">Наследование</span>
            <Segmented
                active={mode ?? 'append'}
                onChange={(k) => onChange(k as InheritMode)}
                tabs={INHERIT_MODES.map((m) => ({ key: m.value, label: m.label, title: m.hint }))}
            />
            {extra}
        </div>
    );
};

export const ControlFields: FC<{
    control: Record<string, any> | undefined;
    onSet: (field: string, value: unknown) => void;
}> = ({ control, onSet }) => {
    const t = String(control?.type ?? '');
    if (!t) return null;
    return (
        <div className="vw-ctlfields">
            {(t === 'bool_text' || t === 'checkbox' || t === 'switch') && (
                <>
                    <Row label="Текст для true">
                        <input key={`tt:${control?.trueText ?? ''}`} className="ent-inline" defaultValue={String(control?.trueText ?? '')}
                            onKeyDown={(e) => e.stopPropagation()}
                            onBlur={(e) => onSet('trueText', e.target.value || undefined)} placeholder="Да" />
                    </Row>
                    <Row label="Текст для false">
                        <input key={`ft:${control?.falseText ?? ''}`} className="ent-inline" defaultValue={String(control?.falseText ?? '')}
                            onKeyDown={(e) => e.stopPropagation()}
                            onBlur={(e) => onSet('falseText', e.target.value || undefined)} placeholder="Нет" />
                    </Row>
                </>
            )}
            {t.endsWith('_slider') && (
                <Row label="Шаг">
                    <input key={`st:${control?.step ?? ''}`} className="ent-inline" type="number" defaultValue={control?.step ?? ''}
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => onSet('step', e.target.value === '' ? undefined : Number(e.target.value))} />
                </Row>
            )}
            {t === 'drag_drop_area' && (
                <Row label="Текст области">
                    <input key={`tx:${control?.text ?? ''}`} className="ent-inline" defaultValue={String(control?.text ?? '')}
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => onSet('text', e.target.value || undefined)} placeholder="Перетащите файлы" />
                </Row>
            )}
            {(t === 'regular_button' || t === 'dropdown') && (
                <Row label="Иконка">
                    <input key={`ic:${control?.icon ?? ''}`} className="ent-inline ent-inline--mono" defaultValue={String(control?.icon ?? '')}
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => onSet('icon', e.target.value || undefined)} placeholder="icons@Add" />
                </Row>
            )}
            {t === 'tree_path' && (
                <Row label="Дерево">
                    <input key={`tr:${control?.tree ?? ''}`} className="ent-inline ent-inline--mono" defaultValue={String(control?.tree ?? '')}
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => onSet('tree', e.target.value || undefined)} placeholder="DevicesTree" />
                </Row>
            )}
            {t === 'text' && (
                <Row label="Шрифт">
                    <input key={`fo:${control?.font ?? ''}`} className="ent-inline ent-inline--mono" defaultValue={String(control?.font ?? '')}
                        onKeyDown={(e) => e.stopPropagation()}
                        onBlur={(e) => onSet('font', e.target.value || undefined)} placeholder="fonts@mono" />
                </Row>
            )}
        </div>
    );
};

export const BoolChip: FC<{ on: boolean; onClick: () => void; label: string; title?: string }> = ({ on, onClick, label, title }) => (
    <button type="button" className={cx('ent-flagchip', on && 'ent-flagchip--on-req')} onClick={onClick} title={title}>{label}</button>
);

export const SectionCard: FC<{
    title: ReactNode; hint?: ReactNode; extra?: ReactNode; children: ReactNode; tone?: string;
}> = ({ title, hint, extra, children, tone }) => (
    <section className="vw-card" style={tone ? { ['--card-hue' as never]: `var(${tone})` } : undefined}>
        <header className="vw-card__head">
            <div className="vw-card__titles">
                <h4 className="vw-card__title">{title}</h4>
                {hint && <div className="ent-hint">{hint}</div>}
            </div>
            {extra}
        </header>
        <div className="vw-card__body">{children}</div>
    </section>
);

export const ToggleRow: FC<{ label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }> = ({
    label, checked, onChange, hint,
}) => (
    <div className="vw-toggle">
        <Switch small checked={checked} onChange={onChange} label={label} />
        {hint && <span className="ent-hint">{hint}</span>}
    </div>
);
import { useEffect, useMemo, useState, type FC } from 'react';
import { Switch } from '../domain-constructor/sections/entities/ui';
import { LINT_CHECKS, getDisabledChecks, toggleCheck, subscribeDisabledChecks } from '../../lib/monaco/lint-settings';

interface Props { open: boolean; onClose: () => void }

/** Настройки проверок редактора: отключение отдельных проверок для всех доменов. */
export const LintSettingsModal: FC<Props> = ({ open, onClose }) => {
    const [disabled, setDisabled] = useState<Set<string>>(() => getDisabledChecks());
    useEffect(() => subscribeDisabledChecks(() => setDisabled(new Set(getDisabledChecks()))), []);
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const groups = useMemo(() => {
        const m = new Map<string, typeof LINT_CHECKS>();
        for (const c of LINT_CHECKS) {
            if (!m.has(c.group)) m.set(c.group, []);
            m.get(c.group)!.push(c);
        }
        return [...m.entries()];
    }, []);

    if (!open) return null;
    const offCount = disabled.size;

    return (
        <div
            className="ent-modal-backdrop ent"
            style={{ zIndex: 1300, backdropFilter: 'none', animation: 'none' }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onClose(); }}
        >
            <div
                className="ent-modal ent-modal--wide"
                style={{ animation: 'none', display: 'flex', flexDirection: 'column', maxHeight: '88vh', overflow: 'hidden' }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
            >
                <h3 className="ent-modal__title">Настройки проверок редактора</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Отключённые проверки не показываются в редакторе для всех доменов.
                    Настройки сохраняются в браузере. Отключено: {offCount}.
                </div>
                <div className="ent-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
                    {groups.map(([group, checks]) => (
                        <div key={group} className="vw-inspsec" style={{ marginBottom: 10 }}>
                            <div className="ent-label" style={{ marginBottom: 6 }}>{group}</div>
                            {checks.map((c) => (
                                <div key={c.code} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                                    <Switch
                                        small
                                        checked={!disabled.has(c.code)}
                                        onChange={(on) => toggleCheck(c.code, !on)}
                                        label={c.label}
                                    />
                                    <code style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--ent-faint)' }}>{c.code}</code>
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
                <div className="ent-modal__actions" style={{ flex: 'none', borderTop: '1px solid var(--ent-border)', paddingTop: 12, marginTop: 12 }}>
                    <button className="ent-btn" onClick={() => { LINT_CHECKS.forEach((c) => toggleCheck(c.code, false)); }}>Включить все</button>
                    <button className="ent-btn ent-btn--primary" onClick={onClose}>Готово</button>
                </div>
            </div>
        </div>
    );
};
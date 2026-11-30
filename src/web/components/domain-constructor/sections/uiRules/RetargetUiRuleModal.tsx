import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { ViewSelect } from '../../ui/ViewSelect';
import type { UiRuleSchema } from '../../types';
import { cx, Field } from '../entities/ui';
import { InnerViewSelect } from './UiRuleMainTab';
import { duplicateUiRuleToView, OBJECT_KIND_META, type UiRuleObjectKind } from './uiRules-handlers';
import { resolveUiRuleContext } from './uiRule-validation';

interface Props {
    open: boolean;
    onClose: () => void;
    rule: UiRuleSchema;
}

export const RetargetUiRuleModal: FC<Props> = ({ open, onClose, rule }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const [newView, setNewView] = useState<string | null>(null);

    useEffect(() => { if (open) setNewView(null); }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const mapping = useMemo(() => {
        if (!newView) return null;
        const ctx = resolveUiRuleContext(schema, { ...rule, view: newView });
        const kinds: UiRuleObjectKind[] = rule.target === 'list_view'
            ? ['widgets', 'columns'] : ['widgets', 'groups'];
        const rows: Array<{ kind: UiRuleObjectKind; id: string; found: boolean }> = [];
        for (const kind of kinds) {
            const key = OBJECT_KIND_META[kind].key;
            const available = new Set(ctx[kind].map((o) => o.id));
            for (const it of (rule as any)[kind] ?? []) {
                const id = String(it?.[key] ?? '');
                if (id) rows.push({ kind, id, found: available.has(id) });
            }
        }
        return { rows, viewMissing: ctx.viewMissing };
    }, [newView, schema, rule]);

    if (!open) return null;

    const kept = mapping?.rows.filter((r) => r.found) ?? [];
    const dropped = mapping?.rows.filter((r) => !r.found) ?? [];
    const canSubmit = !!newView && newView !== rule.view && !mapping?.viewMissing;

    const submit = () => {
        if (!canSubmit || !newView) return;
        const keep: { widgets?: string[]; groups?: string[]; columns?: string[] } = {};
        for (const kind of ['widgets', 'groups', 'columns'] as const) {
            keep[kind] = kept.filter((r) => r.kind === kind).map((r) => r.id);
        }
        let nid: string | null = null;
        commit((d) => { nid = duplicateUiRuleToView(d, rule.id, newView, keep); });
        if (nid) {
            select(`uiRule:${nid}`);
            toast.success(
                `Правило скопировано в «${newView}»`,
                dropped.length ? `Объектов не найдено и пропущено: ${dropped.length}` : 'Все объекты перенесены.',
            );
        }
        onClose();
    };

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">→ Перенос правила «{rule.id}»</h3>
                <div className="ent-hint" style={{ marginBottom: 12 }}>
                    Будет создана копия правила для другого представления. Объекты, которых нет
                    в целевом представлении, пропущены. Исходное правило не изменяется.
                </div>

                <Field label="Целевое представление">
                    {rule.target === 'list_view' ? (
                        <ViewSelect
                            value={newView}
                            onChange={setNewView}
                            filterType={['list']}
                            allowOtherDomains={false}
                        />
                    ) : (
                        <InnerViewSelect value={newView} onChange={setNewView} />
                    )}
                </Field>

                {mapping && (
                    <div className="uir-retarget">
                        {mapping.viewMissing && (
                            <div className="ent-banner ent-banner--error">
                                Представление не найдено в схеме.
                            </div>
                        )}
                        {mapping.rows.length === 0 && (
                            <div className="ent-hint">В правиле нет объектов — будет скопировано только условие и эффект.</div>
                        )}
                        {mapping.rows.map((r, i) => (
                            <div key={`${r.kind}-${r.id}-${i}`} className={cx('uir-retarget__row', !r.found && 'uir-retarget__row--miss')}>
                                <span className="uir-retarget__glyph">{OBJECT_KIND_META[r.kind].glyph}</span>
                                <code>{r.id}</code>
                                <span className="ent-toolbar__spacer" />
                                {r.found
                                    ? <span className="ent-pill ent-pill--draft">✓ переносится</span>
                                    : <span className="ent-pill ent-pill--danger">⚠ нет в целевом view</span>}
                            </div>
                        ))}
                        {mapping.rows.length > 0 && (
                            <div className="ent-hint" style={{ marginTop: 6 }}>
                                Переносится: {kept.length} · пропускается: {dropped.length}
                            </div>
                        )}
                    </div>
                )}

                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canSubmit} onClick={submit}>
                        Создать копию
                    </button>
                </div>
            </div>
        </div>
    );
};

import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EmptyState } from '../entities/ui';
import { findViewUsages, groupUsages } from './view-model';

export const ViewUsagesTab: FC<{ viewId: string }> = ({ viewId }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const usages = useMemo(() => findViewUsages(schema, viewId, doc), [schema, doc, viewId]);
    const grouped = useMemo(() => groupUsages(usages), [usages]);

    if (!usages.length) {
        return (
            <EmptyState
                icon="∘"
                title="Представление нигде не используется"
                hint="Подключите его: добавьте пункт меню, вкладку, действие открытия, ссылку из виджета связи или UI-правило. Без ссылки представление недоступно пользователю."
            />
        );
    }

    return (
        <div className="ent-rules">
            <div className="ent-toolbar">
                <span className="ent-toolbar__meta">
                    Места схемы, где встречается ссылка на это представление. При переименовании ID ссылки
                    обновляются автоматически, при удалении — становятся битыми.
                </span>
                <div className="ent-toolbar__spacer" />
                <span className="ent-pill ent-pill--accent">{usages.length} ссылок</span>
            </div>
            {grouped.map(([group, list]) => (
                <section key={group} className="ent-compat__group">
                    <div className="ent-compat__title">{group} · {list.length}</div>
                    {list.map((u, i) => (
                        <div key={i} className="ent-usage">
                            <span className="ent-usage__title">{u.title}</span>
                            {u.hint && <span className="ent-usage__hint">{u.hint}</span>}
                            <div className="ent-toolbar__spacer" />
                            {u.selectKey && (
                                <button className="ent-btn ent-btn--sm"
                                    onClick={() => { select(u.selectKey!); if (u.tab) setActiveTab(u.tab); }}>Открыть</button>
                            )}
                        </div>
                    ))}
                </section>
            ))}
        </div>
    );
};
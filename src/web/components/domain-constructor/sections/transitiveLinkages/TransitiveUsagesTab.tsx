import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import type { TransitiveLinkageSchema } from '../../types';
import { EmptyState } from '../entities/ui';
import { findTreeUsages, groupUsages } from './transitive-model';

export const TransitiveUsagesTab: FC<{ tree: TransitiveLinkageSchema }> = ({ tree }) => {
    const schema = useEditorStore((s) => s.schema);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const usages = useMemo(() => findTreeUsages(schema, tree), [schema, tree]);
    const grouped = useMemo(() => groupUsages(usages), [usages]);

    if (!usages.length) {
        return (
            <EmptyState
                icon="∘"
                title="Звенья дерева нигде не используются"
                hint="Подключите цепочку: добавьте колонку с полем join в списочное представление, виджет типа join в карточку сущности, фильтрацию по связи или действие open_list с контекстом join."
            />
        );
    }

    return (
        <div className="ent-rules">
            <div className="ent-toolbar">
                <span className="ent-toolbar__meta">
                    Места схемы, где встречается ссылка на звено дерева. При переименовании ID
                    ссылки обновляются автоматически, при удалении — становятся битыми.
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
                                <button
                                    className="ent-btn ent-btn--sm"
                                    onClick={() => { select(u.selectKey!); if (u.tab) setActiveTab(u.tab); }}
                                >Открыть</button>
                            )}
                        </div>
                    ))}
                </section>
            ))}
        </div>
    );
};
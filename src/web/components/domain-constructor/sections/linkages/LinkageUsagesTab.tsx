import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import type { LinkageSchema } from '../../types';
import { EmptyState } from '../entities/ui';
import { groupUsages, type LinkageUsage } from './linkage-model';

export const LinkageUsagesTab: FC<{
    linkage: LinkageSchema;
    usages: LinkageUsage[];
}> = ({ linkage, usages }) => {
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const grouped = useMemo(() => groupUsages(usages), [usages]);

    if (usages.length === 0) {
        return (
            <EmptyState
                icon="∘"
                title="Связь нигде не используется"
                hint={`Чтобы подключить: добавьте виджет типа linkage со ссылкой ${linkage.id} в представление сущности, используйте связь в дереве, транзитивной связи или правиле данных.`}
            />
        );
    }

    return (
        <div className="ent-rules">
            <div className="ent-toolbar">
                <span className="ent-toolbar__meta">
                    Все места схемы, где встречается ссылка на эту связь. При переименовании ID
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
                            {u.selectKey ? (
                                <button
                                    className="ent-btn ent-btn--sm"
                                    onClick={() => {
                                        select(u.selectKey!);
                                        if (u.tab) setActiveTab(u.tab);
                                    }}
                                >Открыть</button>
                            ) : (
                                <button
                                    className="ent-btn ent-btn--sm"
                                    onClick={() => u.tab && setActiveTab(u.tab)}
                                >Перейти в раздел</button>
                            )}
                        </div>
                    ))}
                </section>
            ))}
        </div>
    );
};
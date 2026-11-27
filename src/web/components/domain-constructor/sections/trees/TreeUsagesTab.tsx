import { useMemo, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import type { TreeSchema } from '../../types';
import { EmptyState } from '../entities/ui';
import { findTreeUsages, groupUsages } from './tree-model';

export const TreeUsagesTab: FC<{
    tree: TreeSchema;
    onCreateView?: () => void;
}> = ({ tree, onCreateView }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const usages = useMemo(
        () => findTreeUsages(schema, tree.id, doc), [schema, doc, tree.id],
    );
    const grouped = useMemo(() => groupUsages(usages), [usages]);

    if (!usages.length) {
        return (
            <EmptyState
                icon="∘"
                title="Дерево нигде не используется"
                hint="Соберите готовое представление type: tree с колонками, сортировкой и фильтрами — или подключите дерево вручную: view типа tree, виджет группировки связанных объектов, столбец с control.type = tree_path."
                action={onCreateView && (
                    <button className="ent-btn ent-btn--primary" onClick={onCreateView}>
                        ▤ Создать представление
                    </button>
                )}
            />
        );
    }

    return (
        <div className="ent-rules">
            <div className="ent-toolbar">
                <span className="ent-toolbar__meta">
                    Места схемы, где встречается ссылка на это дерево. При переименовании ID ссылки
                    обновляются автоматически, при удалении — становятся битыми.
                </span>
                <div className="ent-toolbar__spacer" />
                {onCreateView && (
                    <button className="ent-btn ent-btn--sm ent-btn--link" onClick={onCreateView}>
                        ▤ Ещё представление
                    </button>
                )}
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
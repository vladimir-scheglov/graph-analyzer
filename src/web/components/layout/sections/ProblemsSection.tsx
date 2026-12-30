import React, { useMemo } from 'react';
import { useGraphStore } from '../../../state/useGraphStore';
import { useModelIndex } from '../../../hooks/useModelIndex';
import { useNavigation } from '../../../hooks/useNavigation';
import { MIcon } from '../../common/MIcon';
import { Section } from '../Section';

export interface ProblemsSectionProps {
    isolatedCount: number;
    cyclesCount: number;
    problemDomains: Array<{ node: any; count: number }>;
    brokenRefsDomains: Array<{ node: any; count: number }>;
    totalProblems: number;
}

export function ProblemsSection(props: ProblemsSectionProps) {
    const { goto } = useNavigation();
    const viewMode = useGraphStore((s) => s.viewMode);
    const { index } = useModelIndex();

    // Битые ссылки уровня схемы (inherits/Reference/mixin) — grouped by домен.
    const brokenSchemaRefs = useMemo(() => {
        const refs = index?.stats.unknownReferences || [];
        const byDomain = new Map<string, number>();
        for (const r of refs) {
            const domain = (r.from || '').split('/')[0];
            if (!domain) continue;
            byDomain.set(domain, (byDomain.get(domain) || 0) + 1);
        }
        return {
            total: refs.length,
            top: Array.from(byDomain.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5),
        };
    }, [index]);

    const openValidation = () => useGraphStore.getState().setModelValidationOpen(true);

    return (
        <Section
            id="problems"
            title="Проблемы"
            icon="warning"
            badge={props.totalProblems}
            badgeVariant="danger"
        >
            {props.problemDomains.length > 0 && (
                <div className="problems-group">
                    <div className="problems-group__title">
                        <MIcon name="cancel" size="sm" /> Невалидные ({props.problemDomains.length})
                    </div>
                    {props.problemDomains.map((item) => (
                        <button
                            key={item.node.id}
                            className="rank-item"
                            onClick={() => {
                                if (viewMode === "list") {
                                    const st = useGraphStore.getState();
                                    st.setDomainSchemaDomainId(item.node.data.domainId);
                                    st.setDomainSchemaPrefillOnlyProblematic(true);
                                    st.setDomainSchemaOpen(true);
                                } else {
                                    goto(item.node.data.domainId);
                                }
                            }}
                        >
                            <span className="rank-item__label">{item.node.data.domainId}</span>
                            <span className="rank-item__value" style={{ color: 'var(--danger)' }}>
                                {item.count}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {props.brokenRefsDomains.length > 0 && (
                <div className="problems-group">
                    <div className="problems-group__title">
                        <MIcon name="link_off" size="sm" /> Битые FQID ({props.brokenRefsDomains.length})
                    </div>
                    {props.brokenRefsDomains.map((item) => (
                        <button
                            key={item.node.id}
                            className="rank-item"
                            onClick={() => goto(item.node.data.domainId)}
                        >
                            <span className="rank-item__label">{item.node.data.domainId}</span>
                            <span className="rank-item__value" style={{ color: 'var(--warning)' }}>
                                {item.count}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {brokenSchemaRefs.total > 0 && (
                <div className="problems-group">
                    <div className="problems-group__title">
                        <MIcon name="link_off" size="sm" /> Битые ссылки схем ({brokenSchemaRefs.total})
                    </div>
                    {brokenSchemaRefs.top.map(([domainId, count]) => (
                        <button
                            key={domainId}
                            className="rank-item"
                            onClick={() => goto(domainId)}
                            title="inherits / Reference / mixin на несуществующие сущности"
                        >
                            <span className="rank-item__label">{domainId}</span>
                            <span className="rank-item__value" style={{ color: 'var(--danger)' }}>
                                {count}
                            </span>
                        </button>
                    ))}
                    <button className="problems-group__action" onClick={openValidation}>
                        Все проверки
                    </button>
                </div>
            )}

            {viewMode === "graph" && props.isolatedCount > 0 && (
                <div className="problems-group">
                    <div className="problems-group__title">
                        <MIcon name="radio_button_unchecked" size="sm" /> Изолированные ({props.isolatedCount})
                    </div>
                    <button
                        className="problems-group__action"
                        onClick={() => useGraphStore.getState().setIsolatedOnly(true)}
                    >
                        Показать
                    </button>
                </div>
            )}

            {props.cyclesCount > 0 && (
                <div className="problems-group">
                    <div className="problems-group__title">
                        <MIcon name="cycle" size="sm" /> Циклы наследования ({props.cyclesCount})
                    </div>
                    <button
                        className="problems-group__action"
                        onClick={() => {
                            if (viewMode === 'graph')
                                document.dispatchEvent(new CustomEvent('dg:find-cycles'));
                            else openValidation();
                        }}
                    >
                        {viewMode === 'graph' ? 'Подсветить' : 'Подробнее'}
                    </button>
                </div>
            )}
        </Section>
    );
}
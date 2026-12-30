import React, { useMemo, useState } from 'react';
import { useModelIndex } from '../../../hooks/useModelIndex';
import { useNavigation } from '../../../hooks/useNavigation';
import { MIcon } from '../../common/MIcon';
import { Section, SectionTabs } from '../Section';
import type {
    ConnectedItem,
    WorstHealthItem,
} from '../../../hooks/useSidebarStats';

type Tab = 'attention' | 'connected';

interface AttentionItem {
    domainId: string;
    reasons: Array<{ label: string; severity: 'bad' | 'warn' }>;
}

export interface RatingsSectionProps {
    topConnected: ConnectedItem[];
    worstHealth: WorstHealthItem[];
    brokenRefsDomains: Array<{ node: any; count: number }>;
    compact: boolean;
}

/**
 * «Требуют внимания»: домены в зоне боли, с низким здоровьем или битыми
 * FQID — с причинами. Справочный топ по связям — вторая вкладка.
 */
export function RatingsSection({
    topConnected,
    worstHealth,
    brokenRefsDomains,
    compact,
}: RatingsSectionProps) {
    const { goto } = useNavigation();
    const { index } = useModelIndex();
    const [tab, setTab] = useState<Tab>('attention');

    const attention = useMemo<AttentionItem[]>(() => {
        const map = new Map<string, AttentionItem>();
        const add = (domainId: string, label: string, severity: 'bad' | 'warn') => {
            if (!domainId) return;
            const key = domainId.toLowerCase();
            let item = map.get(key);
            if (!item) {
                item = { domainId, reasons: [] };
                map.set(key, item);
            }
            item.reasons.push({ label, severity });
        };

        for (const m of index?.martin.stats.painZone || [])
            add(m.domainId, 'Зона боли', 'bad');
        for (const w of worstHealth)
            if (w.health < 60)
                add(w.node.data.domainId, `Health ${w.health}`, w.health < 50 ? 'bad' : 'warn');
        for (const b of brokenRefsDomains)
            add(b.node.data.domainId, `Битые FQID: ${b.count}`, 'warn');

        return Array.from(map.values()).sort((a, b) => {
            const aw = a.reasons.some((r) => r.severity === 'bad') ? 0 : 1;
            const bw = b.reasons.some((r) => r.severity === 'bad') ? 0 : 1;
            return aw - bw || b.reasons.length - a.reasons.length;
        });
    }, [index, worstHealth, brokenRefsDomains]);

    if (attention.length === 0 && topConnected.length === 0) return null;

    const limit = compact ? 5 : 10;

    return (
        <Section
            id="ratings"
            title="Требуют внимания"
            icon="priority_high"
            badge={attention.length}
            badgeVariant={attention.length > 0 ? 'warning' : 'default'}
        >
            <div className="section-tabs-row">
                <SectionTabs<Tab>
                    value={tab}
                    onChange={setTab}
                    options={[
                        { value: 'attention', label: `Внимание (${attention.length})`, icon: 'priority_high' },
                        { value: 'connected', label: 'Связи', icon: 'link' },
                    ]}
                />
            </div>
            {tab === 'attention' && (
                <div className="rank-list">
                    {attention.length === 0 && (
                        <div className="rank-empty">
                            <MIcon name="check_circle" size="sm" /> Всё в порядке
                        </div>
                    )}
                    {attention.slice(0, limit).map((item) => (
                        <button
                            key={item.domainId}
                            className="rank-item rank-item--attention"
                            onClick={() => goto(item.domainId)}
                            title={item.reasons.map((r) => r.label).join(' · ')}
                        >
                            <span className="rank-item__label">{item.domainId}</span>
                            <span className="attention-reasons">
                                {item.reasons.slice(0, 2).map((r, i) => (
                                    <span
                                        key={i}
                                        className={
                                            'attention-reason attention-reason--' + r.severity
                                        }
                                    >
                                        {r.label}
                                    </span>
                                ))}
                            </span>
                        </button>
                    ))}
                </div>
            )}
            {tab === 'connected' && (
                <div className="rank-list">
                    {topConnected.length === 0 && (
                        <div className="rank-empty">Нет связей</div>
                    )}
                    {topConnected.slice(0, limit).map((item, i) => (
                        <button
                            key={item.node.id}
                            className="rank-item"
                            onClick={() => goto(item.node.data.domainId)}
                        >
                            <span className="rank-item__num">{i + 1}</span>
                            <span className="rank-item__label">
                                {item.node.data.domainId}
                            </span>
                            <span className="rank-item__value">
                                {item.degree}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </Section>
    );
}

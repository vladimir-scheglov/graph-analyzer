import React, { useMemo, useState } from 'react';
import { useGraphStore } from '../../../state/useGraphStore';
import { useNavigation } from '../../../hooks/useNavigation';
import { MIcon } from '../../common/MIcon';
import { Section } from '../Section';
import { ActivityChart } from '../ActivityChart';

export function ActivitySection() {
    const nodes = useGraphStore((s) => s.nodes);
    const period = useGraphStore((s) => s.activityPeriod);
    const setPeriod = useGraphStore((s) => s.setActivityPeriod);
    const { goto } = useNavigation();

    const [selectedDay, setSelectedDay] = useState<Date | null>(null);

    const dayDomains = useMemo(() => {
        if (!selectedDay) return [];
        const start = new Date(selectedDay.getFullYear(), selectedDay.getMonth(), selectedDay.getDate()).getTime();
        const end = start + 24 * 60 * 60 * 1000;
        return nodes
            .filter((n) => {
                if (n.data.nodeType !== 'domain' || !n.data.updatedAt) return false;
                const t = new Date(n.data.updatedAt).getTime();
                return !isNaN(t) && t >= start && t < end;
            })
            .sort((a, b) =>
                String(b.data.updatedAt).localeCompare(String(a.data.updatedAt)),
            );
    }, [nodes, selectedDay]);

    return (
        <Section id="activity" title="Активность" icon="trending_up">
            <div className="activity-periods">
                {[7, 30, 90].map((d) => (
                    <button
                        key={d}
                        className={'period-btn' + (period === d ? ' period-btn--active' : '')}
                        onClick={() => {
                            setPeriod(d);
                            setSelectedDay(null);
                        }}
                    >
                        {d}д
                    </button>
                ))}
            </div>
            <ActivityChart
                nodes={nodes}
                days={period}
                selectedDay={selectedDay}
                onSelectDay={(d) =>
                    setSelectedDay((prev) =>
                        prev && prev.toDateString() === d.toDateString() ? null : d,
                    )
                }
            />
            {selectedDay && (
                <div className="activity-day">
                    <div className="activity-day__head">
                        <MIcon name="event" size="sm" />
                        <span>
                            {selectedDay.toLocaleDateString('ru-RU', { day: '2-digit', month: 'long' })}
                            {' · '}
                            {dayDomains.length}{' '}
                            {dayDomains.length === 1 ? 'домен' : 'доменов'}
                        </span>
                        <button
                            className="activity-day__close"
                            onClick={() => setSelectedDay(null)}
                            title="Закрыть"
                        >
                            ✕
                        </button>
                    </div>
                    {dayDomains.length === 0 && (
                        <div className="rank-empty">В этот день обновлений не было</div>
                    )}
                    {dayDomains.slice(0, 12).map((n) => (
                        <button
                            key={n.id}
                            className="rank-item"
                            onClick={() => goto(n.data.domainId)}
                            title={n.data.name || n.data.domainId}
                        >
                            <span className="rank-item__label">{n.data.domainId}</span>
                            <span className="rank-item__value" style={{ fontSize: 10 }}>
                                {new Date(n.data.updatedAt!).toLocaleTimeString('ru-RU', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                })}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </Section>
    );
}

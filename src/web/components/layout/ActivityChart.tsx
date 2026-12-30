import React, { useMemo } from 'react';
import { buildActivityBuckets } from '../../lib/activity';

export interface ActivityChartProps {
    nodes: any[];
    days: number;
    /** Клик по дню (S8) — список доменов, обновлённых в этот день. */
    onSelectDay?: (date: Date) => void;
    selectedDay?: Date | null;
}

export function ActivityChart({ nodes, days, onSelectDay, selectedDay }: ActivityChartProps) {
    const buckets = useMemo(() => buildActivityBuckets(nodes, days), [nodes, days]);
    const max = useMemo(() => {
        const m = Math.max(...buckets.map((b) => b.count));
        return m === 0 ? 1 : m;
    }, [buckets]);

    const selectedMs = selectedDay
        ? new Date(selectedDay.getFullYear(), selectedDay.getMonth(), selectedDay.getDate()).getTime()
        : null;

    return (
        <div className="activity-chart">
            <div className="activity-chart__bars">
                {buckets.map((b, i) => {
                    const height = (b.count / max) * 100;
                    const isToday = i === buckets.length - 1;
                    const dayMs = new Date(b.date.getFullYear(), b.date.getMonth(), b.date.getDate()).getTime();
                    const isSelected = selectedMs === dayMs;
                    const cls =
                        'activity-chart__bar' +
                        (isToday ? ' activity-chart__bar--today' : '') +
                        (isSelected ? ' activity-chart__bar--selected' : '') +
                        (onSelectDay ? ' activity-chart__bar--clickable' : '');
                    const title = b.date.toLocaleDateString('ru-RU') + ': ' + b.count + ' обновлений';
                    return onSelectDay ? (
                        <button
                            key={i}
                            type="button"
                            className={cls}
                            style={{ height: Math.max(height, b.count > 0 ? 8 : 2) + '%' }}
                            title={title + (b.count > 0 ? ' — нажмите, чтобы увидеть домены' : '')}
                            onClick={() => onSelectDay(b.date)}
                        />
                    ) : (
                        <div
                            key={i}
                            className={cls}
                            style={{ height: Math.max(height, b.count > 0 ? 8 : 0) + '%' }}
                            title={title}
                        />
                    );
                })}
            </div>
            <div className="activity-chart__legend">
                <span>{days} дней назад</span>
                <span style={{ color: 'var(--text-200)' }}>сегодня</span>
                <span>макс: {max}</span>
            </div>
        </div>
    );
}

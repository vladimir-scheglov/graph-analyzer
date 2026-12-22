import { useMemo, type FC } from 'react';
import { cx, EmptyState } from '../entities/ui';
import { entityAttributes, fqidOf } from './action-model';
import { sampleValue } from '../trees/tree-view-generator';
import type { EntityKitDraft, UiKitPlan } from './entity-ui-kit';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const low = (v: unknown): string => str(v).trim().toLowerCase();

interface Props { plan: UiKitPlan; draft: EntityKitDraft; schema: any; modelIndex?: any }

/** Визуальный макет комплекта ДО применения: карточки (panel/modal/page) и список
 *  строятся из плана, без записи в схему. */
export const KitPreview: FC<Props> = ({ plan, draft, schema, modelIndex }) => {
    const fqid = draft.entity ? fqidOf(schema, draft.entity) : '';
    const attrs = useMemo(() => (fqid ? entityAttributes(schema, modelIndex, fqid) : []), [schema, modelIndex, fqid]);
    const attrById = useMemo(() => new Map(attrs.map((a: any) => [low(a.id), a])), [attrs]);
    const groupById = useMemo(() => new Map(plan.groups.map((g) => [g.id, g])), [plan.groups]);
    const widgetAttr = (id: string) => plan.attrWidgets.find((w) => w.id === id)?.attribute ?? id.replace(/^editors_/, '');

    const newCards = plan.cards.filter((c) => !c.exists);
    const listCols = plan.list?.columns ?? [];

    if (!newCards.length && !plan.list?.create) {
        return <EmptyState icon="✦" title="Новых элементов нет" hint="Комплект уже собран — предпросмотр новых карточек/списка не требуется." />;
    }

    const renderField = (attrId: string, key: string) => {
        const a = attrById.get(low(attrId));
        return (
            <div key={key} className="kp__field">
                <span className="kp__flabel">{a?.name || attrId}{a?.required && <span className="kp__req">＊</span>}</span>
                <span className="kp__finput">{String(sampleValue(schema, a?.dataType ?? 'String', attrId, key))}</span>
            </div>
        );
    };

    const renderGroupBody = (gid: string) => {
        const g = groupById.get(gid);
        if (!g) return <div className="kp__empty">Группа «{gid}» не найдена</div>;
        return (
            <div className="kp__group">
                {g.label && <div className="kp__glabel">{g.label}</div>}
                {g.components.map((c, i) => c.widget
                    ? renderField(widgetAttr(c.widget), `${gid}:${i}`)
                    : <div key={i} className="kp__sub">{groupById.get(c.block ?? '')?.label ?? c.block}</div>)}
            </div>
        );
    };

    return (
        <div className="kp">
            <div className="ent-hint" style={{ marginBottom: 10 }}>Макет комплекта до применения · {newCards.length} карточек{plan.list?.create ? ' + список' : ''}</div>
            <div className="kp__cards">
                {newCards.map((c) => (
                    <div key={c.id} className={cx('kp__card', `kp__card--${c.type}`)}>
                        <div className="kp__cardhead"><b>{c.label || c.id}</b><span className="ent-pill">{c.type}</span></div>
                        {c.type === 'modal' && c.form && renderGroupBody(c.form)}
                        {(c.type === 'panel' || c.type === 'page') && (
                            <>
                                {c.menu.length > 0 && <div className="kp__menu">{c.menu.map((m) => <span key={m} className="kp__menubtn">⋮</span>)}</div>}
                                <div className="kp__tabs">{c.tabs.map((t) => <span key={t} className="kp__tab">{groupById.get(t)?.label ?? t}</span>)}</div>
                                {c.tabs.slice(0, 1).map((t) => <div key={t}>{renderGroupBody(t)}</div>)}
                            </>
                        )}
                    </div>
                ))}
            </div>
            {plan.list?.create && (
                <div className="kp__list">
                    <div className="kp__cardhead"><b>Список · {plan.list.id}</b><span className="ent-pill">list</span></div>
                    <table className="kp__table">
                        <thead><tr>{listCols.map((c) => <th key={c}>{attrById.get(low(c))?.name || c}</th>)}</tr></thead>
                        <tbody>
                            {[0, 1, 2].map((r) => <tr key={r}>{listCols.map((c) => <td key={c}>{String(sampleValue(schema, attrById.get(low(c))?.dataType ?? 'String', c, `kp:${r}`))}</td>)}</tr>)}
                        </tbody>
                    </table>
                    <div className="kp__listfoot">{plan.list.filters.length} фильтров · {plan.list.sortingBy ? 'сортировка' : 'без сортировки'} · paging {plan.list.pagingSizes.join('/')}</div>
                </div>
            )}
        </div>
    );
};
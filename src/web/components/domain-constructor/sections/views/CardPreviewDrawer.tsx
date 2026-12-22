import { useMemo, useState, type FC } from 'react';
import { cx, EmptyState } from '../entities/ui';
import { fqidOf, shortRef } from '../actions/action-model';
import { FormPreview } from './structure/FormPreview';

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

export interface CardTarget { viewId: string; cardId: string; label: string; kind: string; actionId: string }

/** Резолвит карточки (panel/modal/page), на которые ссылаются экшены таблицы. */
export function resolveCardTargets(schema: any, entityRef: string, actionIds: string[]): CardTarget[] {
    const target = entityRef ? fqidOf(schema, entityRef) : '';
    const out: CardTarget[] = [];
    const seen = new Set<string>();
    for (const aid of actionIds) {
        const action = arr(schema?.actions).find((a: any) => str(a?.id) === aid);
        if (!action) continue;
        const kind = action.panel ? 'panel' : action.modal ? 'modal' : action.page ? 'page' : '';
        const cardRef = str(action.panel || action.modal || action.page);
        if (!kind || !cardRef) continue;
        const ev = arr(schema?.views).find((v: any) => {
            if (v?.type !== 'entity') return false;
            if (target && fqidOf(schema, str(v?.entity)) !== target) return false;
            return arr(v?.views).some((c: any) => str(c?.id) === cardRef && str(c?.type) === kind);
        });
        if (!ev) continue;
        const key = `${ev.id}:${cardRef}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const card = arr(ev.views).find((c: any) => str(c?.id) === cardRef);
        out.push({ viewId: str(ev.id), cardId: cardRef, label: str(card?.label) || str(action?.name) || cardRef, kind, actionId: aid });
    }
    return out;
}

/** Правая панель предпросмотра карточки, открываемой по клику на строку.
 *  Если экшенов несколько — меню выбора. */
export const CardPreviewDrawer: FC<{ targets: CardTarget[]; onClose: () => void; modelIndex?: any }> = ({ targets, onClose, modelIndex }) => {
    const [active, setActive] = useState(0);
    const target = targets[Math.min(active, targets.length - 1)];
    const kindLabel = useMemo(() => ({ panel: 'Панель', modal: 'Модальное окно', page: 'Полноэкранная карточка' } as Record<string, string>), []);

    if (!targets.length) {
        return (
            <div className="cdrawer">
                <div className="cdrawer__head"><b>Карточка</b><button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button></div>
                <EmptyState icon="▤" title="Карточка не настроена" hint="В экшенах таблицы нет действия, открывающего панель/окно/карточку." />
            </div>
        );
    }

    return (
        <div className="cdrawer">
            <div className="cdrawer__head">
                <b>{kindLabel[target.kind] || 'Карточка'}</b>
                <span className="ent-hint">{shortRef(target.cardId)}</span>
                <div className="ent-toolbar__spacer" />
                <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
            </div>
            {targets.length > 1 && (
                <div className="cdrawer__menu">
                    {targets.map((t, i) => (
                        <button key={`${t.viewId}:${t.cardId}`} type="button" className={cx('ent-minichip', i === active && 'ent-minichip--on')} onClick={() => setActive(i)}>
                            {kindLabel[t.kind] || t.kind}: {t.label}
                        </button>
                    ))}
                </div>
            )}
            <div className="cdrawer__body ent-scroll">
                <FormPreview key={`${target.viewId}:${target.cardId}`} viewId={target.viewId} initialCardId={target.cardId} modelIndex={modelIndex} embedded />
            </div>
        </div>
    );
};
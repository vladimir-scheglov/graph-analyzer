import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { cx, EmptyState, Kbd } from '../entities/ui';
import {
    actionPlacements, diagnosePlacement, groupPlacements, PLACEMENT_META,
    type ActionPlacement, type PlacementIndex, type ViewEntry,
} from './action-reachability';
import { applyWire, wireTargets } from './action-kit';
import { findAuxiliaryActionRefs } from './action-model';

interface Props {
    actionId: string;
    index: PlacementIndex;
}

const ENTRY_GLYPH: Record<ViewEntry['kind'], string> = {
    menu: '☰', action: '▶', 'row-click': '☰', tabs: '▥',
    'tree-node': '⌸', dashboard: '▩', 'link-widget': '⇄',
};

export const ActionReachTab: FC<Props> = ({ actionId, index }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [wireOpen, setWireOpen] = useState(false);
    const [picked, setPicked] = useState<Set<string>>(new Set());

    const placements = useMemo(() => actionPlacements(index, actionId), [index, actionId]);
    const groups = useMemo(() => groupPlacements(placements), [placements]);
    const issues = useMemo(() => diagnosePlacement(index, actionId), [index, actionId]);
    const targets = useMemo(() => wireTargets(doc, schema, actionId), [doc, schema, actionId]);

    const placed = placements.length > 0;
    const actionable = issues.filter((i) => i.severity === 'warning');

    const open = (selectKey?: string, tab?: string) => {
        if (!selectKey) return;
        select(selectKey);
        if (tab) setActiveTab(tab);
    };

    const openWire = () => {
        const free = targets.filter((t) => !t.already);
        setPicked(new Set(free.slice(0, 2).map((t) => t.key)));
        setWireOpen(true);
    };

    const doWire = () => {
        if (!picked.size) return;
        let res = { widgets: 0, wires: 0, widgetId: null as string | null };
        commit((d) => { res = applyWire(d, schema, actionId, [...picked]); });
        toast.success(
            res.wires ? `Добавлено в ${res.wires} мест` : 'Выбранные места уже содержат виджет',
            res.widgets ? `Создан виджет действия ${res.widgetId}` : undefined,
        );
        setWireOpen(false);
    };

    const aux = useMemo(
        () => findAuxiliaryActionRefs(schema, actionId, doc), [schema, doc, actionId],
    );
    const auxGroups = useMemo(() => {
        const map = new Map<string, typeof aux>();
        for (const r of aux) {
            const list = map.get(r.group) ?? [];
            list.push(r);
            map.set(r.group, list);
        }
        return [...map.entries()];
    }, [aux]);

    return (
        <div className="ent-rules act-place">
            <div className={cx('act-place__banner', placed ? 'act-place__banner--ok' : 'act-place__banner--warn')}>
                <span className="act-place__bannericon" aria-hidden="true">{placed ? '✓' : '⚠'}</span>
                <div className="act-place__bannertext">
                    <b>{placed ? 'Действие размещено в интерфейсе' : 'Действие пока нигде не вызывается'}</b>
                    <span className="ent-hint">
                        {placed
                            ? 'Ниже — все места вызова: панели действий, строки и ячейки списков, меню и кнопки карточек, виджеты в группах.'
                            : 'Схема валидна, но пользователь не увидит кнопку. Добавьте виджет действия в панель, группу или меню карточки.'}
                    </span>
                </div>
                <div className="ent-toolbar__spacer" />
                <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={openWire}>
                    ⚡ Добавить размещение
                </button>
            </div>

            {actionable.length > 0 && (
                <section className="ent-compat__group">
                    <div className="ent-compat__title">Требует внимания · {actionable.length}</div>
                    {actionable.map((i, k) => (
                        <div key={k} className="act-place__issue">
                            <span className="act-place__issueicon">⚠</span>
                            <div className="act-place__issuebody">
                                <span className="act-place__issuemsg">{i.message}</span>
                                {i.hint && <span className="ent-hint">{i.hint}</span>}
                            </div>
                            {i.selectKey && (
                                <button className="ent-btn ent-btn--sm" onClick={() => open(i.selectKey, i.tab)}>Открыть</button>
                            )}
                            {i.fix === 'place-widget' && (
                                <button className="ent-btn ent-btn--sm ent-btn--primary" onClick={openWire}>⚡ Разместить</button>
                            )}
                        </div>
                    ))}
                </section>
            )}

            {placed && (
                <section className="ent-compat__group">
                    <div className="ent-compat__title">Места вызова · {placements.length}</div>
                    {groups.map((g) => (
                        <div key={g.viewId} className="act-place__view">
                            <div className="act-place__viewhead">
                                <span className="act-place__viewglyph" aria-hidden="true">
                                    {g.viewType === 'entity' ? '◈' : g.viewType === 'tree' ? '⌸' : g.viewType === 'dashboard' ? '▩' : '☰'}
                                </span>
                                <b>{g.viewLabel}</b>
                                <code>{g.viewId}</code>
                                <div className="ent-toolbar__spacer" />
                                <button className="ent-btn ent-btn--sm" onClick={() => open(`view:${g.viewId}`, 'views')}>
                                    Открыть
                                </button>
                            </div>

                            <ViewEntries entries={g.items.flatMap((i) => i.entries)} onOpen={open} />

                            {g.items.map((p) => (
                                <PlacementRow key={p.key} placement={p} onOpen={open} />
                            ))}
                        </div>
                    ))}
                </section>
            )}

            {!placed && (
                <EmptyState
                    icon="∘"
                    title="Размещений нет"
                    hint="Действие описано в схеме, но ни один виджет, меню карточки или действие строки на него не ссылается. Кнопка «Добавить размещение» создаст виджет и подключит его."
                    action={<button className="ent-btn ent-btn--primary" onClick={openWire}>⚡ Добавить размещение</button>}
                />
            )}

            {auxGroups.length > 0 && (
                <section className="ent-compat__group">
                    <div className="ent-compat__title">
                        Прочие ссылки · {aux.length}
                        <span className="ent-hint">не места вызова, а правила и наследование</span>
                    </div>
                    {auxGroups.map(([group, list]) => (
                        <div key={group} className="act-aux">
                            <div className="act-aux__group">{group} · {list.length}</div>
                            {list.map((r, i) => (
                                <div key={`${r.title}:${i}`} className="ent-usage">
                                    <span className="ent-usage__title">{r.title}</span>
                                    <span className="ent-usage__hint">{r.hint}</span>
                                    <div className="ent-toolbar__spacer" />
                                    {r.selectKey && (
                                        <button
                                            className="ent-btn ent-btn--sm"
                                            onClick={() => open(r.selectKey, r.tab)}
                                        >Открыть</button>
                                    )}
                                </div>
                            ))}
                        </div>
                    ))}
                </section>
            )}

            <div className="ent-hint act-place__legend">
                {(['list-toolbar', 'list-row', 'list-cell', 'card-menu', 'card-toolbar', 'group'] as const).map((k) => (
                    <span key={k} title={PLACEMENT_META[k].hint}>
                        <b>{PLACEMENT_META[k].glyph}</b> {PLACEMENT_META[k].label.toLowerCase()}
                    </span>
                ))}
            </div>

            <ConfirmDialog
                open={wireOpen}
                title="Добавить размещение действия"
                confirmLabel="Добавить"
                danger={false}
                description={
                    <div className="ent act-wire">
                        <p className="ent-hint">
                            Будет создан виджет типа <code>action</code> (если его ещё нет) и добавлен
                            в выбранные панели действий, блоки, вкладки или формы.
                            Отмена — <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd>.
                        </p>
                        {targets.length === 0 ? (
                            <div className="ent-banner">
                                У сущности действия нет формы (type: entity) — виджет некуда добавить.
                                Создайте форму или используйте «Комплект действий».
                            </div>
                        ) : (
                            <div className="act-wire__list">
                                {targets.map((t) => (
                                    <label key={t.key} className={cx('act-wire__item', t.already && 'act-wire__item--done')}>
                                        <input
                                            type="checkbox"
                                            className="ent-check"
                                            checked={t.already || picked.has(t.key)}
                                            disabled={t.already}
                                            onChange={() => setPicked((prev) => {
                                                const n = new Set(prev);
                                                if (n.has(t.key)) n.delete(t.key); else n.add(t.key);
                                                return n;
                                            })}
                                        />
                                        <span className="act-wire__label">{t.label}</span>
                                        {t.already && <span className="ent-pill ent-pill--accent">уже размещено</span>}
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>
                }
                onCancel={() => setWireOpen(false)}
                onConfirm={doWire}
            />
        </div>
    );
};

const ViewEntries: FC<{
    entries: ViewEntry[];
    onOpen: (selectKey?: string, tab?: string) => void;
}> = ({ entries, onOpen }) => {
    const unique = useMemo(() => {
        const seen = new Set<string>();
        return entries.filter((e) => {
            const k = `${e.kind}|${e.label}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });
    }, [entries]);

    if (!unique.length) {
        return (
            <div className="act-place__entries act-place__entries--none">
                Представление открывается из других представлений — прямого пункта меню нет
            </div>
        );
    }
    return (
        <div className="act-place__entries">
            <span className="act-place__entrieslabel">Как открыть:</span>
            {unique.map((e, i) => (
                <button
                    key={`${e.kind}:${e.label}:${i}`}
                    type="button"
                    className={cx('act-place__entry', !e.selectKey && 'act-place__entry--static')}
                    disabled={!e.selectKey}
                    onClick={() => onOpen(e.selectKey, e.tab)}
                    title={e.selectKey ? 'Открыть источник перехода' : undefined}
                >
                    <span aria-hidden="true">{ENTRY_GLYPH[e.kind]}</span> {e.label}
                </button>
            ))}
        </div>
    );
};

const PlacementRow: FC<{
    placement: ActionPlacement;
    onOpen: (selectKey?: string, tab?: string) => void;
}> = ({ placement: p, onOpen }) => {
    const meta = PLACEMENT_META[p.kind];
    return (
        <div className="act-place__row">
            <span className="act-place__rowglyph" aria-hidden="true">{meta.glyph}</span>
            <span className="act-place__rowlabel" title={meta.hint}>{meta.label}</span>
            {p.cardLabel && <span className="ent-pill">{p.cardLabel}</span>}
            {p.detail && <span className="act-place__rowdetail">{p.detail}</span>}
            {p.widgetId && <code className="act-place__rowwidget">{p.widgetId}</code>}
            <div className="ent-toolbar__spacer" />
            {p.widgetId && (
                <button
                    className="ent-btn ent-btn--sm"
                    onClick={() => onOpen(`view:${p.viewId}/widget:${p.widgetId}`, 'views')}
                >Виджет</button>
            )}
        </div>
    );
};
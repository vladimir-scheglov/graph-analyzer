import { useEffect, useMemo, useState, type FC, type ReactNode } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { copyText, downloadText, safeFileName } from '../../ui/text-io';
import { matchesQuery, parseSearchQuery } from '../../ui/search';
import type { TreeSchema } from '../../types';
import {
    cx, Chip, EmptyState, Field, FormSection, InlineText, Kbd,
    SearchField, Segmented, Switch, TypeBadge,
} from '../entities/ui';
import {
    actionWidgetCandidates, applyTreeView, attributeOptions, defaultDraft,
    leafNodes, listViewCandidates, navigationViewCandidates, pickDefaultAttributes,
    planToYaml, planTreeView, sampleValue, SYSTEM_COLUMN_DEFS, treeNodeEntities,
    type OrderingMode, type RefreshMode, type RefreshUnit, type TreeViewDraft,
    type TreeViewVariant,
} from './tree-view-generator';
import { entityInfo, fqidOf, ResolvedTreeNode, resolveTree, shortRef } from './tree-model';

interface Props {
    open: boolean;
    tree: TreeSchema;
    onClose: () => void;
}

type PreviewTab = 'visual' | 'yaml' | 'checks';

const Stepper: FC<{
    value: number; min: number; max: number; step?: number;
    onChange: (v: number) => void; suffix?: string;
}> = ({ value, min, max, step = 1, onChange, suffix }) => (
    <div className="tvg-stepper">
        <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min}>−</button>
        <input
            type="number"
            value={value}
            min={min}
            max={max}
            onChange={(e) => {
                const n = Number(e.target.value);
                onChange(Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min);
            }}
            onKeyDown={(e) => e.stopPropagation()}
        />
        {suffix && <span className="tvg-stepper__suffix">{suffix}</span>}
        <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max}>+</button>
    </div>
);

const Row: FC<{ label: string; children: ReactNode; hint?: string }> = ({ label, children, hint }) => (
    <div className="tvg-row">
        <span className="tvg-row__label" title={hint}>{label}</span>
        <div className="tvg-row__control">{children}</div>
    </div>
);

export const TreeViewGeneratorModal: FC<Props> = ({ open, tree, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [draft, setDraft] = useState<TreeViewDraft | null>(null);
    const [attrQuery, setAttrQuery] = useState('');
    const [tab, setTab] = useState<PreviewTab>('visual');

    useEffect(() => {
        if (!open) return;
        setDraft(defaultDraft(schema, modelIndex, tree));
        setAttrQuery('');
        setTab('visual');
    }, [open, tree.id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const root = useMemo(() => resolveTree(schema, modelIndex, tree), [schema, modelIndex, tree]);
    const entityFqids = useMemo(() => treeNodeEntities(root), [root]);
    const leaves = useMemo(() => leafNodes(root), [root]);

    const plan = useMemo(
        () => (draft ? planTreeView(schema, modelIndex, tree, draft) : null),
        [schema, modelIndex, tree, draft],
    );
    const yaml = useMemo(() => (plan ? planToYaml(plan) : ''), [plan]);

    const options = useMemo(
        () => (draft ? attributeOptions(schema, modelIndex, draft.sourceFqid) : []),
        [schema, modelIndex, draft?.sourceFqid],
    );
    const sq = parseSearchQuery(attrQuery);
    const filteredOptions = useMemo(
        () => options.filter((o) => o.columnable && o.kind !== 'system'
            && matchesQuery(sq, { id: o.id, names: [o.name, o.dataType] })),
        [options, sq],
    );

    const widgets = useMemo(() => actionWidgetCandidates(schema, entityFqids), [schema, entityFqids]);
    const listCandidates = useMemo(
        () => (plan?.leafFqid ? listViewCandidates(schema, plan.leafFqid) : []),
        [schema, plan?.leafFqid],
    );

    if (!open || !draft || !plan) return null;

    const set = <K extends keyof TreeViewDraft>(key: K, value: TreeViewDraft[K]) =>
        setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));

    const errors = plan.issues.filter((i) => i.severity === 'error');
    const warnings = plan.issues.filter((i) => i.severity === 'warning');
    const canCreate = errors.length === 0;

    const toggleAttr = (id: string) => {
        const next = draft.selected.includes(id)
            ? draft.selected.filter((x) => x !== id)
            : [...draft.selected, id];
        setDraft((prev) => prev && ({
            ...prev,
            selected: next,
            expandedAttr: next.includes(prev.expandedAttr ?? '') ? prev.expandedAttr : (next[0] ?? null),
        }));
    };

    const toggleSystem = (id: string) => set(
        'systemColumns',
        draft.systemColumns.includes(id)
            ? draft.systemColumns.filter((x) => x !== id)
            : [...draft.systemColumns, id],
    );

    const changeSource = (fqid: string) => {
        const opts = attributeOptions(schema, modelIndex, fqid);
        const sel = pickDefaultAttributes(opts);
        setDraft((prev) => prev && ({
            ...prev, sourceFqid: fqid, selected: sel, expandedAttr: sel[0] ?? null, ruleOverrides: {},
        }));
    };

    const changeVariant = (v: TreeViewVariant) => {
        setDraft((prev) => prev && ({
            ...prev, variant: v, showLeaf: v === 'merged' ? false : prev.showLeaf,
        }));
    };

    const reset = () => {
        setDraft(defaultDraft(schema, modelIndex, tree));
        toast.info('Настройки сброшены к рекомендованным');
    };

    const create = () => {
        if (!canCreate) return;
        let res = { viewId: '', listId: null as string | null, rulesAdded: 0, leafKitActions: 0 };
        commit((d) => {
            res = applyTreeView(d, tree.id, plan, draft.generateLeafKit
                ? { schema, modelIndex, leafFqid: plan.leafFqid }
                : undefined);
        });
        toast.success(
            `Представление «${res.viewId}» создано`,
            [
                res.listId ? `список каталога: ${res.listId}` : null,
                res.rulesAdded ? `правил сортировки: ${res.rulesAdded}` : null,
                res.leafKitActions ? `комплект UI листа: ${res.leafKitActions} действий` : null,
                `${plan.columns.length} колонок`,
            ].filter(Boolean).join(' · '),
        );
        if (draft.openAfter) {
            select(`view:${res.viewId}`);
            setActiveTab('views');
        }
        onClose();
    };

    const sourceName = entityInfo(schema, modelIndex, draft.sourceFqid).name;
    const expandableColumns = plan.columns.filter((c) => c.kind !== 'path');

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--xl tvg" onClick={(e) => e.stopPropagation()}>
                <header className="tvg__head">
                    <div className="tvg__headmain">
                        <span className="tvg__glyph" aria-hidden="true">▤</span>
                        <div>
                            <h3 className="ent-modal__title" style={{ margin: 0 }}>
                                Представление из дерева «{tree.name || tree.id}»
                            </h3>
                            <div className="ent-hint">
                                Колонки, привязка сортировки, фильтры и параметры поведения собираются автоматически.
                                Всё, что вы меняете слева, тут же отражается в превью и YAML.
                            </div>
                        </div>
                    </div>
                    <div className="tvg__headstats">
                        <span className="ent-pill ent-pill--accent">{plan.columns.length} колонок</span>
                        <span className="ent-pill">{plan.bindings.length} сортировок</span>
                        {plan.rules.length > 0 && <span className="ent-pill ent-pill--kind">+{plan.rules.length} правил</span>}
                        {!!errors.length && <span className="ent-pill ent-pill--danger">✕ {errors.length}</span>}
                    </div>
                    <button className="ent-iconbtn" onClick={onClose} aria-label="Закрыть">×</button>
                </header>

                <div className="tvg__body">
                    {/* ============ Controls ============ */}
                    <div className="tvg__controls ent-scroll">
                        <FormSection title="Представление" icon="▤">
                            <div className="ent-grid">
                                <Field label="ID (View ID)" help="Латиница, цифры и _ : # @ $ . — до 63 символов. Уникален в домене.">
                                    <input
                                        className="ent-input"
                                        style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                                        value={draft.viewId}
                                        onChange={(e) => set('viewId', e.target.value)}
                                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && canCreate) create(); }}
                                    />
                                </Field>
                                <Field label="Лейбл">
                                    <InlineText value={draft.label} onCommit={(v) => set('label', v)} placeholder="Название в интерфейсе" />
                                </Field>
                            </div>
                            <Row label="Вариант" hint="Каталог требует ровно один листовой узел и списочное представление">
                                <Segmented
                                    active={draft.variant}
                                    onChange={(k) => changeVariant(k as TreeViewVariant)}
                                    tabs={[
                                        { key: 'merged', label: '≡ Дерево в списке', title: 'Одно окно: дерево узлов и таблица объектов' },
                                        { key: 'splitted', label: '▥ Каталог', title: 'Два окна: дерево групп и список объектов листа' },
                                    ]}
                                />
                            </Row>
                            {tree.type === 'multiparent' && (
                                <div className="ent-banner">Дерево типа multiparent поддерживается только вариантом «Каталог».</div>
                            )}
                            <Row label="Узлов за раз" hint="nodeChunkSize — сколько узлов подгружается по команде «Показать ещё»">
                                <Stepper value={draft.nodeChunkSize} min={1} max={100} step={5} onChange={(v) => set('nodeChunkSize', v)} />
                            </Row>
                        </FormSection>

                        <FormSection
                            title="Колонки"
                            icon="▦"
                            hint="Атрибуты выбранного уровня дерева превращаются в колонки таблицы."
                            extra={(
                                <button
                                    className="ent-btn ent-btn--sm"
                                    onClick={() => {
                                        const sel = pickDefaultAttributes(options);
                                        setDraft((p) => p && ({ ...p, selected: sel, expandedAttr: sel[0] ?? null }));
                                    }}
                                >✦ Подобрать</button>
                            )}
                        >
                            <Row label="Уровень-источник">
                                <select
                                    className="ent-select"
                                    value={draft.sourceFqid}
                                    onChange={(e) => changeSource(e.target.value)}
                                >
                                    {entityFqids.map((fqid) => {
                                        const info = entityInfo(schema, modelIndex, fqid);
                                        const depth = Math.min(...root.children.length
                                            ? [0] : [0]);
                                        void depth;
                                        return (
                                            <option key={fqid} value={fqid}>
                                                {info.name} · {shortRef(fqid)}{fqid === fqidOf(schema, tree.hierarchy?.entity ?? '') ? ' (корень)' : ''}
                                            </option>
                                        );
                                    })}
                                </select>
                            </Row>

                            <Row label="Путь в дереве" hint="Колонка с control.type = tree_path">
                                <Switch small checked={draft.includePath} onChange={(v) => set('includePath', v)} label="tree_path" />
                            </Row>

                            <div className="tvg-syscols">
                                {SYSTEM_COLUMN_DEFS.map((s) => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        className={cx('ent-chip', 'ent-chip--click', draft.systemColumns.includes(s.id) && 'ent-chip--accent')}
                                        onClick={() => toggleSystem(s.id)}
                                        title={`Системный атрибут ${s.id}`}
                                    >
                                        {draft.systemColumns.includes(s.id) ? '✓ ' : '+ '}{s.name}
                                    </button>
                                ))}
                            </div>

                            <SearchField
                                value={attrQuery}
                                onChange={setAttrQuery}
                                placeholder="Поиск атрибута… (# — только по ID)"
                                allowIdOnly
                            />

                            <div className="tvg-attrs ent-scroll">
                                {filteredOptions.length === 0 && (
                                    <div className="ent-hint" style={{ padding: '10px 4px' }}>
                                        Нет подходящих атрибутов. Таблицы, RQL, автоматизации, конфигурации и переменные
                                        не выводятся простыми колонками.
                                    </div>
                                )}
                                {filteredOptions.map((o) => {
                                    const on = draft.selected.includes(o.id);
                                    const col = plan.columns.find((c) => c.key === o.id);
                                    return (
                                        <div key={o.id} className={cx('tvg-attr', on && 'tvg-attr--on')}>
                                            <label className="tvg-attr__pick">
                                                <input type="checkbox" className="ent-check" checked={on} onChange={() => toggleAttr(o.id)} />
                                                <TypeBadge type={o.dataType} compact />
                                                <span className="tvg-attr__name">
                                                    <span>{o.name || o.id}</span>
                                                    <code>{o.id}{o.kind === 'inherited' ? ' · унасл.' : ''}</code>
                                                </span>
                                            </label>
                                            {on && (
                                                <button
                                                    type="button"
                                                    className={cx('tvg-attr__expand', col?.expanded && 'tvg-attr__expand--on')}
                                                    title="Раскрывающая колонка — ровно одна на представление"
                                                    onClick={() => set('expandedAttr', o.id)}
                                                >{col?.expanded ? '▾ раскрытие' : '▸ сделать'}</button>
                                            )}
                                            {on && col?.ruleId && (
                                                <span className="tvg-attr__rule" title={col.ruleToCreate ? 'Правило будет создано' : 'Существующее правило'}>
                                                    ⇅ {col.ruleId}{col.ruleToCreate ? ' ✦' : ''}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            <Row label="Раскрывающая колонка" hint="zod требует ровно одну колонку с expanded: true">
                                <select
                                    className="ent-select"
                                    value={expandableColumns.find((c) => c.expanded)?.key ?? ''}
                                    onChange={(e) => set('expandedAttr', e.target.value)}
                                >
                                    {expandableColumns.map((c) => (
                                        <option key={c.key} value={c.key}>{c.label} · {c.id}</option>
                                    ))}
                                </select>
                            </Row>
                        </FormSection>

                        <FormSection
                            title="Сортировка"
                            icon="⇅"
                            hint="Колонки привязываются к правилам trees[].sorting. Недостающие правила создаются вместе с представлением."
                        >
                            <Row label="Создавать правила">
                                <Switch small checked={draft.autoSorting} onChange={(v) => set('autoSorting', v)} label="для колонок без правила" />
                            </Row>
                            {plan.bindings.length === 0 ? (
                                <div className="ent-hint">Ни одна колонка не сортируется. Включите автосоздание правил.</div>
                            ) : (
                                <div className="tvg-binds">
                                    {plan.columns.filter((c) => c.kind !== 'path').map((c) => (
                                        <div key={c.key} className="tvg-bind">
                                            <span className="tvg-bind__col">{c.label}</span>
                                            <select
                                                className="ent-select"
                                                value={c.ruleId ?? ''}
                                                onChange={(e) => set('ruleOverrides', { ...draft.ruleOverrides, [c.key]: e.target.value })}
                                            >
                                                <option value="">— без сортировки —</option>
                                                {(tree.sorting ?? []).map((r) => (
                                                    <option key={r.id} value={r.id}>{r.name || r.id}</option>
                                                ))}
                                                {plan.rules.map((r) => (
                                                    <option key={r.id} value={r.id}>✦ {r.name || r.id} (новое)</option>
                                                ))}
                                            </select>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <Row label="По умолчанию">
                                <div className="tvg-inline">
                                    <select
                                        className="ent-select"
                                        value={plan.defaultSorting?.column ?? ''}
                                        onChange={(e) => set('defaultColumn', e.target.value)}
                                        disabled={!plan.bindings.length}
                                    >
                                        {plan.columns.filter((c) => c.ruleId).map((c) => (
                                            <option key={c.id} value={c.id}>{c.label}</option>
                                        ))}
                                    </select>
                                    <button
                                        className="ent-dirbtn"
                                        disabled={!plan.bindings.length}
                                        onClick={() => set('defaultDirection', draft.defaultDirection === 'asc' ? 'desc' : 'asc')}
                                    >{draft.defaultDirection === 'asc' ? '↑ возр.' : '↓ убыв.'}</button>
                                </div>
                            </Row>
                        </FormSection>

                        <FormSection title="Поведение" icon="⚙">
                            <Row label="Упорядочивание" hint="Доступно только для дерева типа orderable">
                                <Segmented
                                    active={draft.ordering}
                                    onChange={(k) => set('ordering', k as OrderingMode)}
                                    tabs={[
                                        { key: 'off', label: 'Выкл' },
                                        { key: 'simple', label: 'Одиночное' },
                                        { key: 'multi', label: 'Множественное' },
                                    ]}
                                />
                            </Row>
                            {tree.type !== 'orderable' && draft.ordering !== 'off' && (
                                <div className="ent-banner ent-banner--error">Дерево не orderable — упорядочивание будет отклонено валидацией.</div>
                            )}
                            {draft.variant === 'splitted' && (
                                <Row label="Листовые объекты">
                                    <Switch small checked={draft.showLeaf} onChange={(v) => set('showLeaf', v)} label="showLeaf — показывать листья в дереве" />
                                </Row>
                            )}
                            <Row label="Перезагрузка">
                                <Switch small checked={draft.reloadOnExpand} onChange={(v) => set('reloadOnExpand', v)} label="при раскрытии узла" />
                            </Row>
                            <Row label="Стратегия">
                                <Segmented
                                    active={draft.reloadStrategy}
                                    onChange={(k) => set('reloadStrategy', k as 'all' | 'smart')}
                                    tabs={[
                                        { key: 'smart', label: 'Умная', title: 'Обновляется только затронутая часть дерева' },
                                        { key: 'all', label: 'Полная', title: 'Перезагружается всё дерево' },
                                    ]}
                                />
                            </Row>
                            <Row label="Выбор строк">
                                <Switch small checked={draft.selection} onChange={(v) => set('selection', v)} label="множественный выбор" />
                            </Row>
                            <Row label="Фильтры по сущностям">
                                <Switch small checked={draft.generateFilters} onChange={(v) => set('generateFilters', v)} label={`${entityFqids.length} сущностей дерева`} />
                            </Row>
                        </FormSection>

                        <FormSection title="Пагинация и обновление" icon="◷">
                            <Row label="Размеры страниц">
                                <div className="tvg-sizes">
                                    {draft.pagingSizes.map((s) => (
                                        <Chip
                                            key={s}
                                            tone={s === draft.pagingDefault ? 'accent' : 'default'}
                                            onClick={() => set('pagingDefault', s)}
                                            onRemove={() => {
                                                const next = draft.pagingSizes.filter((x) => x !== s);
                                                setDraft((p) => p && ({
                                                    ...p, pagingSizes: next,
                                                    pagingDefault: next.includes(p.pagingDefault) ? p.pagingDefault : (next[0] ?? 20),
                                                }));
                                            }}
                                            title="Клик — сделать размером по умолчанию"
                                        >{s}{s === draft.pagingDefault ? ' ★' : ''}</Chip>
                                    ))}
                                    <button
                                        className="ent-btn ent-btn--sm"
                                        onClick={() => {
                                            const candidate = [10, 20, 50, 100, 200, 500].find((n) => !draft.pagingSizes.includes(n));
                                            if (!candidate) return;
                                            set('pagingSizes', [...draft.pagingSizes, candidate].sort((a, b) => a - b));
                                        }}
                                    >+</button>
                                </div>
                            </Row>
                            <Row label="Режим обновления">
                                <Segmented
                                    active={draft.refreshMode}
                                    onChange={(k) => set('refreshMode', k as RefreshMode)}
                                    tabs={[
                                        { key: 'manual', label: 'Вручную' },
                                        { key: 'auto', label: 'Авто' },
                                        { key: 'all', label: 'Оба' },
                                    ]}
                                />
                            </Row>
                            {draft.refreshMode !== 'manual' && (
                                <>
                                    <Row label="Авто по умолчанию">
                                        <Switch small checked={draft.refreshEnabled} onChange={(v) => set('refreshEnabled', v)} />
                                    </Row>
                                    <Row label="Интервал">
                                        <div className="tvg-inline">
                                            <Stepper value={draft.refreshInterval} min={1} max={3600} step={5} onChange={(v) => set('refreshInterval', v)} />
                                            <select
                                                className="ent-select"
                                                value={draft.refreshUnit}
                                                onChange={(e) => set('refreshUnit', e.target.value as RefreshUnit)}
                                            >
                                                <option value="second">секунд</option>
                                                <option value="minute">минут</option>
                                                <option value="hour">часов</option>
                                            </select>
                                        </div>
                                    </Row>
                                </>
                            )}
                        </FormSection>

                        {draft.variant === 'splitted' && (
                            <FormSection
                                title="Каталог"
                                icon="▥"
                                hint={`Листовой узел: ${entityInfo(schema, modelIndex, plan.leafFqid).name}. Найдено листовых узлов: ${plan.leafCount}.`}
                            >
                                <Row label="Список объектов">
                                    <Segmented
                                        active={draft.listMode}
                                        onChange={(k) => set('listMode', k as 'existing' | 'create')}
                                        tabs={[
                                            { key: 'create', label: '✦ Создать' },
                                            { key: 'existing', label: 'Выбрать' },
                                        ]}
                                    />
                                </Row>
                                {draft.listMode === 'create' ? (
                                    <div className="ent-grid">
                                        <Field label="ID списка">
                                            <input
                                                className="ent-input"
                                                style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                                                value={draft.listNewId}
                                                onChange={(e) => set('listNewId', e.target.value)}
                                                onKeyDown={(e) => e.stopPropagation()}
                                            />
                                        </Field>
                                        <Field label="Лейбл списка">
                                            <InlineText value={draft.listNewLabel} onCommit={(v) => set('listNewLabel', v)} />
                                        </Field>
                                    </div>
                                ) : (
                                    <Row label="Представление">
                                        <select
                                            className="ent-select"
                                            value={draft.listExistingId}
                                            onChange={(e) => set('listExistingId', e.target.value)}
                                        >
                                            <option value="">— выберите список —</option>
                                            {listCandidates.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                                            {(schema.views as any[])
                                                .filter((v) => v.type === 'list' && !listCandidates.some((c) => c.id === v.id))
                                                .map((v) => <option key={v.id} value={v.id}>{v.label || v.id} · другая сущность</option>)}
                                        </select>
                                    </Row>
                                )}
                                <div className="ent-grid">
                                    <Field label="Заголовок каталога">
                                        <InlineText value={draft.catalogTitle} onCommit={(v) => set('catalogTitle', v)} />
                                    </Field>
                                    <Field label="Название корня">
                                        <InlineText value={draft.rootText} onCommit={(v) => set('rootText', v)} />
                                    </Field>
                                </div>
                                <div className="tvg-navs">
                                    <div className="ent-label">Переход по клику на объект</div>
                                    {entityFqids.map((fqid) => {
                                        const cands = navigationViewCandidates(schema, fqid);
                                        return (
                                            <div key={fqid} className="tvg-bind">
                                                <span className="tvg-bind__col">{entityInfo(schema, modelIndex, fqid).name}</span>
                                                <select
                                                    className="ent-select"
                                                    value={draft.entityViews[fqid] ?? ''}
                                                    onChange={(e) => set('entityViews', { ...draft.entityViews, [fqid]: e.target.value })}
                                                >
                                                    <option value="">— общий список —</option>
                                                    {cands.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.hint}</option>)}
                                                </select>
                                            </div>
                                        );
                                    })}
                                </div>
                            </FormSection>
                        )}

                        <FormSection
                            title="Комплект UI листовой сущности"
                            icon="✦"
                            hint={`Действия, формы создания/редактирования/просмотра, карточки (панель/окно/полноэкранная), связи-вкладки и экшен-панель для «${entityInfo(schema, modelIndex, plan.leafFqid).name}». Переиспользует генератор комплекта UI.`}
                        >
                            <Switch
                                checked={draft.generateLeafKit}
                                onChange={(v) => set('generateLeafKit', v)}
                                label="Сгенерировать комплект UI для листового узла"
                            />
                        </FormSection>

                        {widgets.length > 0 && (
                            <FormSection title="Панель действий" icon="▶" hint="Виджеты действий сущностей дерева.">
                                <div className="tvg-widgets">
                                    {widgets.map((w) => (
                                        <label key={w.ref} className={cx('tvg-widget', draft.actionWidgets.includes(w.ref) && 'tvg-widget--on')}>
                                            <input
                                                type="checkbox"
                                                className="ent-check"
                                                checked={draft.actionWidgets.includes(w.ref)}
                                                onChange={() => set(
                                                    'actionWidgets',
                                                    draft.actionWidgets.includes(w.ref)
                                                        ? draft.actionWidgets.filter((x) => x !== w.ref)
                                                        : [...draft.actionWidgets, w.ref],
                                                )}
                                            />
                                            <span className="tvg-widget__name">{w.label}</span>
                                            <code>{w.ref}</code>
                                        </label>
                                    ))}
                                </div>
                            </FormSection>
                        )}
                    </div>

                    {/* ============ Preview ============ */}
                    <div className="tvg__preview">
                        <nav className="tvg__tabs">
                            {([
                                { key: 'visual', label: 'Превью' },
                                { key: 'yaml', label: 'YAML' },
                                { key: 'checks', label: `Проверки${errors.length ? ` · ${errors.length}` : ''}` },
                            ] as Array<{ key: PreviewTab; label: string }>).map((t) => (
                                <button
                                    key={t.key}
                                    className={cx('tvg__tab', tab === t.key && 'tvg__tab--on')}
                                    onClick={() => setTab(t.key)}
                                >{t.label}</button>
                            ))}
                            <div className="ent-toolbar__spacer" />
                            <button className="ent-btn ent-btn--sm" onClick={reset} title="Вернуть рекомендованные настройки">↺ Сброс</button>
                            <button
                                className="ent-btn ent-btn--sm"
                                onClick={async () => {
                                    const ok = await copyText(yaml);
                                    toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать');
                                }}
                            >⧉ YAML</button>
                            <button
                                className="ent-btn ent-btn--sm"
                                onClick={() => downloadText(`${safeFileName(draft.viewId)}.yaml`, yaml, 'application/yaml')}
                            >⇩</button>
                        </nav>

                        <div className="tvg__previewbody ent-scroll">
                            {tab === 'visual' && (
                                <ViewPreview
                                    plan={plan}
                                    draft={draft}
                                    tree={tree}
                                    sourceName={sourceName}
                                    leaves={leaves}
                                />
                            )}
                            {tab === 'yaml' && <pre className="tvg__yaml">{yaml}</pre>}
                            {tab === 'checks' && (
                                <div className="tvg-checks">
                                    {plan.issues.length === 0 && (
                                        <div className="tvg-checks__ok">✓ Схема пройдёт валидацию: колонки, сортировка и вариант согласованы.</div>
                                    )}
                                    {plan.issues.map((i, k) => (
                                        <div key={k} className={cx('tvg-check', `tvg-check--${i.severity}`)}>
                                            <span>{i.severity === 'error' ? '✕' : '⚠'}</span>
                                            <span>{i.message}</span>
                                        </div>
                                    ))}
                                    <div className="tvg-checks__facts">
                                        <div><span>Колонок</span><b>{plan.columns.length}</b></div>
                                        <div><span>Раскрывающая</span><b>{plan.columns.find((c) => c.expanded)?.id ?? '—'}</b></div>
                                        <div><span>Привязок сортировки</span><b>{plan.bindings.length}</b></div>
                                        <div><span>Новых правил</span><b>{plan.rules.length}</b></div>
                                        <div><span>Сущностей в фильтрах</span><b>{draft.generateFilters ? plan.entityFqids.length : 0}</b></div>
                                        <div><span>Листовых узлов</span><b>{plan.leafCount}</b></div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <footer className="tvg__foot">
                    <Switch small checked={draft.openAfter} onChange={(v) => set('openAfter', v)} label="Открыть представление после создания" />
                    <div className="ent-toolbar__spacer" />
                    {!canCreate && <span className="tvg__gate">Исправьте {errors.length} ошибок на вкладке «Проверки»</span>}
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button className="ent-btn ent-btn--primary" disabled={!canCreate} onClick={create}>
                        Создать представление
                    </button>
                </footer>
            </div>
        </div>
    );
};

// ============ Живое превью ============
const ViewPreview: FC<{
    plan: ReturnType<typeof planTreeView>;
    draft: TreeViewDraft;
    tree: TreeSchema;
    sourceName: string;
    leaves: ResolvedTreeNode[];
}> = ({ plan, draft, tree, sourceName, leaves }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const root = useMemo(() => resolveTree(schema, modelIndex, tree), [schema, modelIndex, tree]);

    const rows = useMemo(() => {
        const out: Array<{ key: string; label: string; depth: number; hasKids: boolean; entity: string }> = [];
        const walk = (node: ResolvedTreeNode, path: string) => {
            if (out.length >= 5) return;
            out.push({
                key: node.key,
                label: `${node.entityName} ${path}`,
                depth: node.depth,
                hasKids: node.children.length > 0,
                entity: node.entityName,
            });
            node.children.slice(0, 2).forEach((c, i) => walk(c, `${path}.${i + 1}`));
        };
        walk(root, '1');
        return out.slice(0, 5);
    }, [root]);

    const leafName = entityInfo(schema, modelIndex, plan.leafFqid).name;
    const listCols = (plan.listView?.table as any)?.columns ?? [];

    return (
        <div className="tvg-mock">
            <div className="tvg-mock__chrome">
                <span className="tvg-mock__dot" /><span className="tvg-mock__dot" /><span className="tvg-mock__dot" />
                <span className="tvg-mock__title">{draft.label || draft.viewId}</span>
                <span className="tvg-mock__badge">{draft.variant === 'merged' ? 'дерево в списке' : 'каталог'}</span>
            </div>

            {draft.actionWidgets.length > 0 && (
                <div className="tvg-mock__toolbar">
                    {draft.actionWidgets.map((w) => (
                        <span key={w} className="tvg-mock__btn">{w.split('.').pop()}</span>
                    ))}
                </div>
            )}

            <div className={cx('tvg-mock__layout', draft.variant === 'splitted' && 'tvg-mock__layout--split')}>
                {draft.variant === 'splitted' && (
                    <aside className="tvg-mock__tree">
                        <div className="tvg-mock__treehead">{draft.rootText || sourceName}</div>
                        {rows.filter((r) => r.hasKids || r.depth === 0).map((r) => (
                            <div key={r.key} className="tvg-mock__treenode" style={{ paddingLeft: 8 + r.depth * 14 }}>
                                <span className="tvg-mock__chev">{r.hasKids ? '▾' : '·'}</span>
                                {r.entity}
                            </div>
                        ))}
                        {leaves.length === 0 && <div className="tvg-mock__treenode">· {leafName}</div>}
                    </aside>
                )}

                <div className="tvg-mock__tablewrap">
                    {draft.variant === 'splitted' && (
                        <div className="tvg-mock__treehead tvg-mock__treehead--right">
                            {draft.catalogTitle || leafName}
                        </div>
                    )}
                    <table className="tvg-mock__table">
                        <thead>
                            <tr>
                                {draft.selection && <th style={{ width: 26 }} />}
                                {(draft.variant === 'merged' ? plan.columns : listCols).map((c: any) => {
                                    const bound = plan.bindings.find((b) => b.column === c.id);
                                    const isDefault = plan.defaultSorting?.column === c.id;
                                    return (
                                        <th key={c.id}>
                                            <span className="tvg-mock__th">
                                                {c.label || c.id}
                                                {bound && (
                                                    <span className={cx('tvg-mock__sort', isDefault && 'tvg-mock__sort--on')} title={`Правило ${bound.sorting}`}>
                                                        {isDefault ? (draft.defaultDirection === 'asc' ? '↑' : '↓') : '⇅'}
                                                    </span>
                                                )}
                                            </span>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody>
                            {(draft.variant === 'merged' ? rows : rows.slice(0, 3)).map((r) => (
                                <tr key={r.key}>
                                    {draft.selection && <td><span className="tvg-mock__check" /></td>}
                                    {(draft.variant === 'merged' ? plan.columns : listCols).map((c: any) => {
                                        const isPath = c.control?.type === 'tree_path';
                                        const expanded = c.expanded;
                                        return (
                                            <td key={c.id}>
                                                <span className="tvg-mock__cell" style={expanded ? { paddingLeft: r.depth * 14 } : undefined}>
                                                    {expanded && (
                                                        <span className="tvg-mock__chev">{r.hasKids ? '▾' : '▸'}</span>
                                                    )}
                                                    {isPath
                                                        ? <span className="tvg-mock__path">{rows.slice(0, r.depth + 1).map((x) => x.entity).join(' / ')}</span>
                                                        : c.attribute === 'entityName'
                                                            ? r.entity
                                                            : sampleValue(schema, c.dataType ?? 'String', c.attribute, r.label)}
                                                </span>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div className="tvg-mock__foot">
                        <span>Показать ещё {draft.nodeChunkSize}</span>
                        <div className="ent-toolbar__spacer" />
                        {draft.pagingSizes.length > 0 && (
                            <span className="tvg-mock__pages">
                                {draft.pagingSizes.map((s) => (
                                    <span key={s} className={cx(s === draft.pagingDefault && 'tvg-mock__pages--on')}>{s}</span>
                                ))}
                            </span>
                        )}
                        {draft.ordering !== 'off' && <span className="tvg-mock__order">⇅ упорядочивание</span>}
                    </div>
                </div>
            </div>

            <div className="tvg-mock__legend">
                <span><b>▾</b> раскрывающая колонка</span>
                <span><b>⇅</b> привязанное правило сортировки</span>
                <span><b>↑</b> сортировка по умолчанию</span>
                <span>значения подобраны по типам атрибутов и перечислениям схемы</span>
            </div>
        </div>
    );
};
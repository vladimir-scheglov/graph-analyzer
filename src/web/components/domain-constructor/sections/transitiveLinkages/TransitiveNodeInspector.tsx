import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { AnchoredLayer } from '../../ui/anchored-layer';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { Highlight, parseSearchQuery } from '../../ui/search';
import type { TransitiveLinkageSchema } from '../../types';
import {
    cx, Field, FormSection, InlineText, IssueList, Kbd, Segmented, Switch, TypeBadge,
} from '../entities/ui';
import {
    availableHops, findJoinUsages, hopAttributes, resolveLinkage, SEARCH_MODES, shortRef,
    type ResolvedNode, type SearchMode, validateJoinId,
} from './transitive-model';
import {
    duplicateSubtree, removeJoin, renameJoin, setJoinSearch, setJoinSearchMode,
    updateJoinField,
} from './transitiveLinkages-handlers';
import { ColumnGeneratorModal } from './ColumnGeneratorModal';
import { HopPreviewPanel } from './TransitiveDataPanels';

interface Props {
    tree: TransitiveLinkageSchema;
    node: ResolvedNode;
    allIds: Set<string>;
    onClose: () => void;
    onSelect: (id: string) => void;
    onAddChild: (parentId: string) => void;
    onDeleted: () => void;
}

export const TransitiveNodeInspector: FC<Props> = ({
    tree, node, allIds, onClose, onSelect, onAddChild, onDeleted,
}) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const [pendingDelete, setPendingDelete] = useState(false);
    const [pendingLinkage, setPendingLinkage] = useState<{ ref: string; side: 1 | 2 } | null>(null);
    const [colsOpen, setColsOpen] = useState(false);

    const usages = useMemo(() => findJoinUsages(schema, node.id), [schema, node.id]);
    const attrs = useMemo(() => hopAttributes(schema, modelIndex, node), [schema, modelIndex, node]);
    const searchOn = !!node.join.search && node.join.search.enabled !== false;
    const searchMode: SearchMode = node.join.search?.mode ?? 'both';

    const applyLinkage = (ref: string, side: 1 | 2) => {
        commit((d) => {
            updateJoinField(d, tree.id, node.id, 'linkage', ref);
            updateJoinField(d, tree.id, node.id, 'side', side);
        });
        toast.success('Связь звена обновлена');
    };

    const requestLinkage = (ref: string, side: 1 | 2) => {
        if (ref === node.join.linkage && side === node.join.side) return;
        if (node.children.length) { setPendingLinkage({ ref, side }); return; }
        applyLinkage(ref, side);
    };

    const rename = (newId: string) => {
        if (newId === node.id) return;
        let refs = 0;
        commit((d) => { refs = renameJoin(d, tree.id, node.id, newId); });
        onSelect(newId);
        toast.success(`ID звена изменён на «${newId}»`, refs ? `Обновлено ссылок: ${refs}` : undefined);
    };

    return (
        <div className="ent-inspector__inner">
            <header className="ent-inspector__head ent-inspector__head--row">
                <div className="ent-inspector__title">
                    <span className="ent-inspector__id">{node.id}</span>
                </div>
                <button className="ent-iconbtn" style={{ marginLeft: 'auto' }} title="Закрыть панель" onClick={onClose}>×</button>
            </header>

            <div className="ent-inspector__body ent-scroll">
                <IssueList issues={[
                    ...(node.linkage ? [] : [{ severity: 'error' as const, message: `Связь «${node.join.linkage}» не найдена ни в схеме, ни в модели` }]),
                    ...(node.linkage && !node.reachable ? [{ severity: 'error' as const, message: `Связь не достижима из «${node.fromName}»` }] : []),
                    ...(node.ambiguous && !node.join.side ? [{ severity: 'error' as const, message: 'Укажите сторону симметричной связи' }] : []),
                ]} />

                <div className="trn-hop">
                    <span className="trn-hop__node">{node.fromName}</span>
                    <span className="trn-hop__arrow">{node.sideUsed ? `→ ${node.sideUsed}` : '→'}</span>
                    <span className="trn-hop__node trn-hop__node--target">{node.targetName}</span>
                    {node.linkage?.external && (
                        <span className="ent-pill ent-pill--accent" title={`Связь домена ${node.linkage.domainId}`}>
                            ↗ {node.linkage.domainId}
                        </span>
                    )}
                </div>

                <FormSection title="Звено цепи" icon="⇄">
                    <div className="ent-grid ent-grid--1">
                        <Field
                            label="ID звена"
                            help={<>Уникален в пределах дерева. При переименовании обновляются ссылки в колонках, фильтрах, виджетах и действиях{usages.length ? ` (${usages.length})` : ''}.</>}
                        >
                            <InlineText
                                mono
                                value={node.id}
                                validate={(v) => {
                                    const err = validateJoinId(v);
                                    if (err) return err;
                                    if (v !== node.id && allIds.has(v)) return 'ID уже используется в дереве';
                                    return null;
                                }}
                                onCommit={rename}
                            />
                        </Field>

                        <Field
                            label="Связь"
                            help="Доступны связи текущего домена и связи из модели инсталляции, достижимые из текущей сущности с учётом наследования. Для чужого домена в схему пишется полный FQID."
                        >
                            <HopPicker
                                fromFqid={node.fromFqid}
                                value={node.join.linkage}
                                side={node.join.side}
                                onChange={requestLinkage}
                            />
                            {node.linkage && (
                                <div className="ent-hint">
                                    <code>{node.linkage.fqid}</code>
                                    {!node.linkage.inDraft && !node.linkage.external && ' · есть только в модели'}
                                </div>
                            )}
                        </Field>

                        {node.linkage && (
                            <Field
                                label="Сторона связи"
                                help="Сторона, на которой находится текущая сущность. Для симметричных и ненаправленных связей задаётся явно."
                            >
                                <Segmented
                                    className="ent-seg--wide"
                                    active={node.join.side ? String(node.join.side) : 'auto'}
                                    onChange={(k) => commit((d) => updateJoinField(
                                        d, tree.id, node.id, 'side', k === 'auto' ? undefined : Number(k),
                                    ))}
                                    tabs={[
                                        { key: 'auto', label: 'Авто', title: node.sideUsed ? `Определена: ${node.sideUsed}` : 'Не определена' },
                                        { key: '1', label: 'Сторона 1', title: shortRef(node.linkage.side1Fqid) },
                                        { key: '2', label: 'Сторона 2', title: shortRef(node.linkage.side2Fqid) },
                                    ]}
                                />
                                {node.ambiguous && !node.join.side && (
                                    <div className="ent-error">Симметричная направленная связь требует явной стороны</div>
                                )}
                            </Field>
                        )}

                        <Field label="Описание">
                            <InlineText
                                multiline
                                value={node.join.description ?? ''}
                                placeholder="Что означает этот переход — видно только в схеме"
                                onCommit={(v) => commit((d) => updateJoinField(d, tree.id, node.id, 'description', v || undefined))}
                            />
                        </Field>
                    </div>
                </FormSection>

                <FormSection title="Поиск по звену" icon="⌕" hint="Управляет участием звена в поиске по filter.query в представлениях.">
                    <Field label="Участие в поиске" full>
                        <Switch
                            checked={searchOn}
                            onChange={(v) => commit((d) => setJoinSearch(d, tree.id, node.id, v, searchMode))}
                            label="Звено доступно для поиска"
                        />
                    </Field>
                    {searchOn && (
                        <Field label="Режим" full>
                            <Segmented
                                className="ent-seg--wide"
                                active={searchMode}
                                onChange={(k) => commit((d) => setJoinSearchMode(d, tree.id, node.id, k as SearchMode))}
                                tabs={SEARCH_MODES.map((m) => ({ key: m.value, label: m.label, title: m.hint }))}
                            />
                            {searchMode !== 'entity' && node.linkage && !node.linkage.useForSearch && (
                                <div className="ent-hint">
                                    У связи <code>{node.linkage.id}</code> выключен <code>useForSearch</code> — поиск по её атрибутам работать не будет.
                                </div>
                            )}
                        </Field>
                    )}
                </FormSection>

                <FormSection
                    title="Доступные данные"
                    icon="▦"
                    hint="Эти атрибуты можно вывести в колонках списка, виджете join и в фильтрации."
                    extra={(
                        <button
                            className="ent-btn ent-btn--sm ent-btn--link"
                            disabled={!node.targetFqid}
                            onClick={() => setColsOpen(true)}
                            title="Создать колонки списка из атрибутов звена"
                        >⇥ Создать колонки</button>
                    )}
                >
                    <div className="trn-attrs">
                        <div className="trn-attrs__group">
                            <div className="ent-label">Сущность · {node.targetName}</div>
                            <div className="ent-chips">
                                {attrs.entity.length === 0 && <span className="ent-hint">Атрибуты не найдены</span>}
                                {attrs.entity.slice(0, 40).map((a) => (
                                    <span key={a.id} className="ent-chip" title={`${a.name || a.id} · ${a.dataType}`}>
                                        <TypeBadge type={a.dataType} compact />{a.id}
                                    </span>
                                ))}
                                {attrs.entity.length > 40 && <span className="ent-hint">…и ещё {attrs.entity.length - 40}</span>}
                            </div>
                        </div>
                        <div className="trn-attrs__group">
                            <div className="ent-label">Атрибуты связи</div>
                            <div className="ent-chips">
                                {attrs.linkage.length === 0 && <span className="ent-hint">У связи нет атрибутов</span>}
                                {attrs.linkage.map((a) => (
                                    <span key={a.id} className="ent-chip ent-chip--accent" title={`${a.name || a.id} · ${a.dataType}`}>
                                        <TypeBadge type={a.dataType} compact />{a.id}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                </FormSection>

                <FormSection title="Действия" icon="⚙">
                    <div className="trn-inspector__actions">
                        <button className="ent-btn ent-btn--sm" onClick={() => onAddChild(node.id)}>+ Дочернее звено</button>
                        <button
                            className="ent-btn ent-btn--sm"
                            onClick={() => {
                                let id: string | null = null;
                                commit((d) => { id = duplicateSubtree(d, tree.id, node.id); });
                                if (id) { onSelect(id); toast.success('Ветка продублирована', 'ID звеньев перегенерированы.'); }
                            }}
                        >⧉ Дублировать ветку</button>
                        <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => setPendingDelete(true)}>
                            × Удалить ветку
                        </button>
                    </div>
                    <div className="ent-hint">
                        Ссылок на звено в схеме: <b>{usages.length}</b>. Дочерних звеньев: <b>{node.children.length}</b>.
                    </div>
                </FormSection>
            </div>

            <footer className="ent-inspector__foot">
                <span className="ent-inspector__foot-hint"><Kbd>Esc</Kbd> снять выбор · <Kbd>Enter</Kbd> применить поле</span>
            </footer>

            <ColumnGeneratorModal
                open={colsOpen}
                tree={tree}
                node={node}
                onClose={() => setColsOpen(false)}
            />

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить звено «${node.id}»?`}
                description={
                    <div className="ent">
                        <p>
                            Будет удалено звено и все дочерние ({node.children.length} непосредственных).
                            {usages.length > 0 && <> Ссылок в схеме: <b>{usages.length}</b> — они станут битыми.</>}
                        </p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => removeJoin(d, tree.id, node.id));
                    setPendingDelete(false);
                    onDeleted();
                    toast.success('Ветка удалена', 'Отмена — Ctrl+Z.');
                }}
            />

            <ConfirmDialog
                open={!!pendingLinkage}
                title="Сменить связь звена?"
                confirmLabel="Сменить"
                description={
                    <div className="ent">
                        <p>
                            У звена есть дочерние переходы ({node.children.length}). Они построены от текущей
                            целевой сущности и после смены связи могут стать недостижимыми.
                        </p>
                        <p className="ent-hint">Проверьте цепочку после изменения. Отмена — ↶.</p>
                    </div>
                }
                onCancel={() => setPendingLinkage(null)}
                onConfirm={() => {
                    if (pendingLinkage) applyLinkage(pendingLinkage.ref, pendingLinkage.side);
                    setPendingLinkage(null);
                }}
            />
        </div>
    );
};

// ============ Пикер перехода ============
const HopPicker: FC<{
    fromFqid: string;
    value: string;
    side?: 1 | 2;
    onChange: (writeRef: string, side: 1 | 2) => void;
}> = ({ fromFqid, value, side, onChange }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [onlyLocal, setOnlyLocal] = useState(false);
    const anchorRef = useRef<HTMLButtonElement | null>(null);
    const sq = parseSearchQuery(query);

    const hops = useMemo(() => availableHops(schema, modelIndex, fromFqid), [schema, modelIndex, fromFqid]);
    const current = resolveLinkage(schema, modelIndex, value);

    const filtered = useMemo(() => hops.filter((h) => {
        if (onlyLocal && h.linkage.external) return false;
        if (!sq.active) return true;
        if (sq.idOnly) return h.linkage.id.toLowerCase().includes(sq.text);
        return h.linkage.id.toLowerCase().includes(sq.text)
            || h.linkage.name.toLowerCase().includes(sq.text)
            || h.linkage.domainId.toLowerCase().includes(sq.text)
            || h.targetName.toLowerCase().includes(sq.text);
    }), [hops, sq, onlyLocal]);

    const externalCount = hops.filter((h) => h.linkage.external).length;

    return (
        <div className="dtp">
            <button
                ref={anchorRef}
                type="button"
                className={cx('dtp__trigger', open && 'dtp__trigger--open', !current && !!value && 'dtp__trigger--invalid')}
                onClick={() => setOpen((v) => !v)}
            >
                <span className="dtp__glyph">{current ? current.type.replace('_', '–') : '⚠'}</span>
                <span className="dtp__value">{current ? current.name : (value || '— выберите связь —')}</span>
                {current?.external && <span className="dtp__kind">↗ {current.domainId}</span>}
                <span className="dtp__arrow">{open ? '▴' : '▾'}</span>
            </button>

            <AnchoredLayer
                open={open}
                anchorRef={anchorRef}
                onClose={() => setOpen(false)}
                minWidth={360}
                maxWidth={480}
                preferredHeight={420}
                role="dialog"
                ariaLabel="Связь звена"
            >
                <div className="dcs-head">
                    <span className="dcs-head__title">Достижимые связи</span>
                    <span className="dcs-head__count">{filtered.length}</span>
                    {externalCount > 0 && (
                        <button
                            type="button"
                            className={cx('trn-hopfilter', onlyLocal && 'trn-hopfilter--on')}
                            onClick={() => setOnlyLocal((v) => !v)}
                            title="Показать только связи текущего домена"
                        >только свои</button>
                    )}
                    <button type="button" className="dcs-head__close" onClick={() => setOpen(false)}>×</button>
                </div>
                <div className="dcs-search">
                    <svg className="dcs-search__svg" viewBox="0 0 20 20" aria-hidden="true">
                        <circle cx="8.6" cy="8.6" r="5.6" /><path d="M12.9 12.9 L17.4 17.4" />
                    </svg>
                    <input
                        data-layer-autofocus
                        className="dcs-search__input"
                        placeholder="Поиск связи, домена или сущности… (# — только ID)"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setOpen(false); }}
                    />
                </div>
                <div className="dcs-list" role="listbox">
                    {filtered.length === 0 && <div className="dcs-empty">Нет достижимых связей</div>}
                    {filtered.map((h) => {
                        const selected = h.linkage.fqid === current?.fqid && h.side === (side ?? h.side);
                        return (
                            <div
                                key={`${h.linkage.fqid}:${h.side}`}
                                role="option"
                                aria-selected={selected}
                                className={cx('dcs-opt', selected && 'dcs-opt--selected')}
                                onPointerDown={(e) => {
                                    e.preventDefault(); e.stopPropagation();
                                    onChange(h.writeRef, h.side); setOpen(false);
                                }}
                            >
                                <span className="dcs-opt__check">{selected ? '✓' : ''}</span>
                                <span className="dtp__optglyph">{h.linkage.type.replace('_', '–')}</span>
                                <span className="dcs-opt__body">
                                    <span className="dcs-opt__name">
                                        <Highlight text={h.linkage.name} query={sq.text} />
                                    </span>
                                    <span className="dcs-opt__id">
                                        {h.linkage.external ? `${h.linkage.domainId}/` : ''}
                                        <Highlight text={h.linkage.id} query={sq.text} />
                                        {' → '}<Highlight text={h.targetName} query={sq.text} />
                                    </span>
                                </span>
                                {h.linkage.external && <span className="dcs-opt__flag dcs-opt__flag--ext">↗</span>}
                                {h.symmetric && <span className="dcs-opt__flag">сторона {h.side}</span>}
                            </div>
                        );
                    })}
                </div>
                <div className="dcs-foot">
                    <span>Связи текущего домена и модели инсталляции · ↗ — внешний домен</span>
                </div>
            </AnchoredLayer>
        </div>
    );
};
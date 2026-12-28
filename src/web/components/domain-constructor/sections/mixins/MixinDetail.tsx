import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { useGraphStore } from '../../../../state/useGraphStore';
import { YamlDocument } from '../../yaml/document';
import { parseDomainSchema } from '../../yaml/parser';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { EntitySelect } from '../../ui/EntitySelect';
import { LinkageSelect } from '../../ui/LinkageSelect';
import { cx, EmptyState, Field, FormSection, InlineText, IssueList, Kbd, Segmented, Switch } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import { MixinViewEditor } from './MixinViewEditor';
import { MixinPreview } from './MixinPreview';
import { useMixinTargetSchema } from './useMixinTargetSchema';
import {
    addMixinView, deleteMixin, duplicateMixin, exportMixinYaml, findMixinIndex,
    findMixinUsages, removeMixinName, renameMixin, setMixinType,
    updateMixinEntity, updateMixinField, validateMixinId,
} from './mixins-handlers';
import { validateMixin } from './mixin-validation';
import { MIXIN_TYPE_META, MIXIN_VIEW_TYPES, mixinTargetEntity } from './mixin-model';
import type { MixinUsage } from './mixins-handlers';
import { openFileInEditor } from '../../../../lib/open-file';

type Tab = 'main' | 'views' | 'preview' | 'usages' | 'yaml';

export const MixinDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>('main');
    const [pendingDelete, setPendingDelete] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.mixin');

    const mixinId = selectionKey?.startsWith('mixin:')
        ? selectionKey.slice('mixin:'.length).split('/')[0]
        : null;

    useEffect(() => { setTab('main'); }, [mixinId]);

    const mixin = useMemo(
        () => (mixinId ? schema.mixins.find((m) => m.id === mixinId) ?? null : null),
        [schema.mixins, mixinId],
    );
    const allIds = useMemo(() => schema.mixins.map((m) => m.id), [schema.mixins]);
    const issues = useMemo(
        () => (mixin ? validateMixin(schema, mixin, allIds) : []),
        [schema, mixin, allIds],
    );
    const usages = useMemo(
        () => (mixinId ? findMixinUsages(schema, mixinId) : []),
        [schema, mixinId],
    );

    // Кросс-доменные использования: примесь объявлена здесь, а подключена в
    // представлении домена целевой сущности — ищем подключения в том домене.
    const currentDomain = schema.metadata.id.toLowerCase();
    const targetEntity = mixin ? mixinTargetEntity(mixin) : '';
    const targetDomain = targetEntity.includes('/') ? targetEntity.split('/')[0].toLowerCase() : currentDomain;
    const isCrossDomain = !!targetDomain && targetDomain !== currentDomain;
    const [crossUsages, setCrossUsages] = useState<Array<MixinUsage & { domainId: string }>>([]);
    useEffect(() => {
        if (!isCrossDomain || !mixinId) { setCrossUsages([]); return; }
        const nodes = useGraphStore.getState().nodes as any[];
        const node = nodes.find((n) => String(n?.data?.domainId ?? n?.id).toLowerCase() === targetDomain);
        const filePath = node?.data?.filePath;
        if (!filePath) { setCrossUsages([]); return; }
        let cancelled = false;
        fetch(`/file?path=${encodeURIComponent(filePath)}`)
            .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
            .then((text) => {
                if (cancelled) return;
                const s = parseDomainSchema(new YamlDocument(text)).schema;
                setCrossUsages(findMixinUsages(s, mixinId, currentDomain).map((u) => ({ ...u, domainId: targetDomain })));
            })
            .catch(() => { if (!cancelled) setCrossUsages([]); });
        return () => { cancelled = true; };
    }, [isCrossDomain, targetDomain, mixinId, currentDomain]);

    const { targetSchema } = useMixinTargetSchema(mixin);

    const yaml = useMemo(
        () => (mixinId && tab === 'yaml' ? exportMixinYaml(doc, mixinId) : ''),
        [doc, mixinId, tab],
    );

    if (!mixinId || !mixin) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="⧉"
                    title={mixinId ? `Примесь «${mixinId}» не найдена` : 'Выберите примесь слева'}
                    hint="Примеси встраивают данные и UI других сущностей и доменов: через связь (объект-примесь) или напрямую в представления (без связи)."
                />
            </div>
        );
    }

    const tm = MIXIN_TYPE_META[mixin.type];
    const errors = issues.filter((i) => i.severity === 'error').length;
    const warnings = issues.filter((i) => i.severity === 'warning').length;
    const views = mixin.views ?? [];
    const domainId = schema.metadata.id.toLowerCase();
    const indexed = ((modelIndex as any).mixins ?? []).length > 0;
    const published = ((modelIndex as any).mixins ?? []).some(
        (m: any) => m.id === mixin.id && String(m.domainId ?? '').toLowerCase() === domainId,
    );
    const takenIds = new Set(allIds.filter((x) => x !== mixin.id));
    const fqid = `${schema.metadata.id}/${mixin.id}`;
    const entity = mixin.entity as { from?: string; to?: string } | string | undefined;
    const mainIssues = issues.filter((i) => (i.tab ?? 'main') === 'main');
    const viewIssues = issues.filter((i) => i.tab === 'views');
    const allUsages: Array<MixinUsage & { domainId: string }> = [
        ...usages.map((u) => ({ ...u, domainId: currentDomain })),
        ...crossUsages,
    ];

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'main', label: 'Основное', count: null, issues: mainIssues.length },
        { key: 'views', label: 'Представления', count: views.length, issues: viewIssues.length },
        { key: 'preview', label: 'Предпросмотр', count: null },
        { key: 'usages', label: 'Использование', count: allUsages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: `linear-gradient(135deg, var(${tm.hue}), var(--ent-primary), var(--ent-violet))` }}
                    >{tm.glyph}</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {mixin.name || mixin.id}
                            <span className="ent-pill" style={{ color: `var(${tm.hue})`, borderColor: `color-mix(in srgb, var(${tm.hue}) 45%, transparent)` }} title={tm.hint}>
                                {tm.glyph} {tm.label}
                            </span>
                            {mixin.weight !== undefined && <span className="ent-pill" title="Вес: меньше — выше приоритет">вес {mixin.weight}</span>}
                            {mixin.useForChild === false && <span className="ent-pill" title="Не наследуется дочерними доменами">без детей</span>}
                            {allUsages.length > 0
                                ? <span className="ent-pill ent-pill--kind" title="Подключена к представлениям">⚡ {allUsages.length}</span>
                                : <span className="ent-pill" title="Не подключена ни к одному представлению">не подключена</span>}
                            {indexed && (published
                                ? <span className="ent-pill ent-pill--warn" title="Есть в опубликованной модели">🔒 опубликовано</span>
                                : <span className="ent-pill ent-pill--draft" title="Нет в опубликованной модели">новое</span>)}
                            {errors > 0 && <span className="ent-pill ent-pill--danger">✕ {errors}</span>}
                            {warnings > 0 && errors === 0 && <span className="ent-pill ent-pill--warn">⚠ {warnings}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <button
                                type="button"
                                className="ent-header__fqid"
                                title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(fqid);
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}
                            >{fqid} ⧉</button>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию примеси"
                            onClick={() => {
                                let nid: string | null = null;
                                commit((d) => { nid = duplicateMixin(d, mixin.id); });
                                if (nid) { select(`mixin:${nid}`); toast.success(`Создана копия «${nid}»`); }
                            }}
                        >⧉ Дублировать</button>
                        <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => setPendingDelete(true)}>× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку'}
                        />
                    </div>
                </div>

                <div className="lnk-meta">
                    <Field label="ID примеси" help="Data ID, до 30 символов. При переименовании обновятся подключения в представлениях.">
                        <InlineText
                            mono
                            value={mixin.id}
                            validate={(v) => {
                                const e = validateMixinId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Примесь с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === mixin.id) return;
                                let n = 0;
                                commit((d) => { n = renameMixin(d, mixin.id, v, schema.metadata.id); });
                                select(`mixin:${v}`);
                                toast.success(`ID изменён на «${v}»`, n ? `Обновлено подключений: ${n}` : undefined);
                            }}
                        />
                    </Field>
                    <Field label="Название" help="Платформа игнорирует name — только для удобства в конструкторе.">
                        <InlineText
                            value={mixin.name ?? ''}
                            placeholder="Название примеси"
                            onCommit={(v) => commit((d) => updateMixinField(d, mixin.id, 'name', v || undefined))}
                        />
                    </Field>
                </div>

                <nav className="ent-tabs">
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            className={cx('ent-tab', tab === t.key && 'ent-tab--active')}
                            onClick={() => setTab(t.key)}
                        >
                            {t.label}
                            {t.count !== null && <span className="ent-tab__count">{t.count}</span>}
                            {!!t.issues && <span className="ent-tab__dot" title={`${t.issues} проблем`} />}
                        </button>
                    ))}
                </nav>
            </header>

            {tab === 'main' && (
                <div className="ent-main__scroll ent-scroll" key={mixin.id}>
                    <div className="act-params">
                        {mainIssues.length > 0 && <IssueList issues={mainIssues} />}

                        <FormSection title="Тип и приоритет" icon={tm.glyph} hint={tm.hint}>
                            <Field label="Тип примеси">
                                <Segmented
                                    className="ent-seg--wide"
                                    active={mixin.type}
                                    onChange={(k) => commit((d) => setMixinType(d, mixin.id, k as 'linkage' | 'view'))}
                                    tabs={[
                                        { key: 'linkage', label: '⇄ Через связь', title: MIXIN_TYPE_META.linkage.hint },
                                        { key: 'view', label: '▦ Представление', title: MIXIN_TYPE_META.view.hint },
                                    ]}
                                />
                            </Field>
                            <div className="ent-grid">
                                <Field label="Вес (weight)" help="Чем меньше — тем выше приоритет. При равенстве — сортировка по id.">
                                    <input
                                        className="ent-input"
                                        type="number"
                                        value={mixin.weight ?? ''}
                                        placeholder="авто"
                                        onChange={(e) => commit((d) => updateMixinField(d, mixin.id, 'weight', e.target.value === '' ? undefined : Number(e.target.value)))}
                                    />
                                </Field>
                                <Field label="Наследование">
                                    <Switch
                                        checked={mixin.useForChild !== false}
                                        onChange={(v) => commit((d) => updateMixinField(d, mixin.id, 'useForChild', v))}
                                        label="useForChild — участвует в дочерних доменах"
                                    />
                                </Field>
                            </div>
                            {mixin.type === 'linkage' && (
                                <Field label="История">
                                    <Switch
                                        checked={mixin.showMixinInHistory === true}
                                        onChange={(v) => commit((d) => updateMixinField(d, mixin.id, 'showMixinInHistory', v ? true : undefined))}
                                        label="showMixinInHistory — история примешанного объекта в целевом"
                                    />
                                </Field>
                            )}
                        </FormSection>

                        {mixin.type === 'linkage' ? (
                            <FormSection title="Связь и сущности" icon="⇄" hint="Связь 1–1 (любая сторона) или 1–N (сторона 1). При создании целевого объекта создаётся объект-примесь и связь.">
                                <Field label="Связь (linkage)">
                                    <LinkageSelect
                                        value={mixin.linkage ?? null}
                                        onChange={(v) => commit((d) => updateMixinField(d, mixin.id, 'linkage', v ?? undefined))}
                                    />
                                </Field>
                                <div className="ent-grid">
                                    <Field label="Сущность-примесь (entity.from)" help="Объект этой сущности создаётся автоматически вместе с целевым.">
                                        <EntitySelect
                                            value={(entity as any)?.from ?? null}
                                            onChange={(v) => commit((d) => updateMixinEntity(d, mixin.id, 'from', v ?? ''))}
                                        />
                                    </Field>
                                    <Field label="Целевая сущность (entity.to)" help="Сущность, в которую встраивается примесь.">
                                        <EntitySelect
                                            value={(entity as any)?.to ?? null}
                                            onChange={(v) => commit((d) => updateMixinEntity(d, mixin.id, 'to', v ?? ''))}
                                        />
                                    </Field>
                                </div>
                            </FormSection>
                        ) : (
                            <FormSection title="Целевая сущность" icon="◈" hint="Сущность, в представления которой встраиваются компоненты.">
                                <Field label="Сущность (entity)">
                                    <EntitySelect
                                        value={typeof entity === 'string' ? entity : null}
                                        onChange={(v) => commit((d) => updateMixinField(d, mixin.id, 'entity', v ?? undefined))}
                                    />
                                </Field>
                            </FormSection>
                        )}

                        <FormSection title="Описание" icon="✎">
                            <Field label="Описание" help="Поле description поддерживается платформой.">
                                <InlineText
                                    multiline
                                    value={mixin.description ?? ''}
                                    placeholder="Назначение примеси"
                                    onCommit={(v) => commit((d) => updateMixinField(d, mixin.id, 'description', v || undefined))}
                                />
                            </Field>
                        </FormSection>

                        {mixin.name && (
                            <div className="ent-banner">
                                <span>Поле name платформа игнорирует (в zod только id, description, weight).</span>
                                <button className="ent-btn ent-btn--danger ent-btn--sm" onClick={() => commit((d) => removeMixinName(d, mixin.id))}>× Удалить name</button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {tab === 'views' && (
                <div className="ent-main__scroll ent-scroll">
                    <div className="act-params">
                        {viewIssues.length > 0 && <IssueList issues={viewIssues} />}
                        <FormSection
                            title={`Встраиваемые представления (${views.length})`}
                            icon="▦"
                            hint={mixin.type === 'linkage'
                                ? 'Только change.add: что из представления сущности-примеси добавить в целевое.'
                                : 'change (добавление/удаление) или replace (замена) — взаимоисключающие режимы.'}
                            extra={
                                <div className="mx-addview">
                                    <select
                                        className="ent-select"
                                        value=""
                                        onChange={(e) => {
                                            if (!e.target.value) return;
                                            commit((d) => addMixinView(d, mixin.id, e.target.value as any));
                                        }}
                                        title="Добавить встраиваемое представление"
                                    >
                                        <option value="">+ представление…</option>
                                        {MIXIN_VIEW_TYPES.map((t) => (
                                            <option key={t.value} value={t.value}>{t.glyph} {t.label} ({t.value})</option>
                                        ))}
                                    </select>
                                </div>
                            }
                        >
                            {views.length === 0 && (
                                <div className="ent-hint">
                                    Добавьте представление: куда (to), откуда (fromView / entity.from) и какие элементы встраивать.
                                </div>
                            )}
                            {views.map((v, i) => (
                                <MixinViewEditor
                                    key={`${v.id ?? i}-${i}`}
                                    mixin={mixin}
                                    viewIdx={i}
                                    view={v}
                                    targetSchema={targetSchema}
                                    onRemove={() => commit((d) => {
                                        const idx = findMixinIndex(d, mixin.id);
                                        if (idx >= 0) d.doc.deleteIn(['mixins', idx, 'views', i]);
                                    })}
                                />
                            ))}
                        </FormSection>
                    </div>
                </div>
            )}

            {tab === 'preview' && (
                <div className="ent-main__scroll ent-scroll">
                    <MixinPreview mixin={mixin} modelIndex={modelIndex} />
                </div>
            )}

            {tab === 'usages' && (
                <div className="ent-main__scroll ent-scroll">
                    <div className="act-params">
                        {isCrossDomain && (
                            <div className="ent-banner ent-banner--info" style={{ marginBottom: 10 }}>
                                Примесь нацелена на сущность <code>{targetEntity}</code> в домене <code>{targetDomain}</code>.
                                Подключения ищутся в представлениях того домена.
                            </div>
                        )}
                        {allUsages.length === 0 ? (
                            <EmptyState
                                icon="⚡"
                                title="Примесь не подключена"
                                hint={isCrossDomain
                                    ? `Подключите примесь к представлению сущности в домене «${targetDomain}» (поле mixins представления) — тогда она начнёт работать.`
                                    : 'Подключите примесь к представлению сущности или списка (поле mixins представления) — тогда она начнёт работать.'}
                                action={
                                    <button className="ent-btn ent-btn--primary" onClick={() => setActiveTab('views')}>
                                        К представлениям →
                                    </button>
                                }
                            />
                        ) : (
                            <div className="ent-constraints">
                                {allUsages.map((u, i) => {
                                    const cross = u.domainId !== currentDomain;
                                    return (
                                        <div key={`${u.domainId}-${u.viewId}-${i}`} className="ent-constraint">
                                            <div className="ent-constraint__head">
                                                <span className="ent-constraint__kind">▤</span>
                                                <b>{u.viewLabel || u.viewId}</b>
                                                <span className="ent-pill">{u.viewType}</span>
                                                {cross && <span className="ent-pill" title="Домен подключения">{u.domainId}</span>}
                                                {u.attachmentId && <code className="ent-inline ent-inline--mono ent-inline--static">{u.attachmentId}</code>}
                                                <div className="ent-toolbar__spacer" />
                                                <button
                                                    className="ent-btn ent-btn--sm"
                                                    onClick={() => {
                                                        if (cross) {
                                                            const nodes = useGraphStore.getState().nodes as any[];
                                                            const node = nodes.find((n) => String(n?.data?.domainId ?? n?.id).toLowerCase() === u.domainId);
                                                            if (node?.data?.filePath) openFileInEditor(node.data.filePath, null, u.domainId);
                                                        } else {
                                                            select(`view:${u.viewId}`); setActiveTab('views');
                                                        }
                                                    }}
                                                >{cross ? 'Открыть домен →' : 'Открыть представление →'}</button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`Примесь ${mixin.id}`}
                        filename={`${safeFileName(mixin.id)}.yaml`}
                        emptyHint="Примесь ещё не записана в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить примесь «${mixin.id}»?`}
                description={
                    <div className="ent">
                        {allUsages.length > 0 ? (
                            <p>Примесь подключена к <b>{allUsages.length}</b> представлениям — подключения станут битыми.</p>
                        ) : (
                            <p>Все встраиваемые представления этой примеси будут удалены.</p>
                        )}
                        <p className="ent-hint">Отмена — <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd>.</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => deleteMixin(d, mixin.id));
                    select(null);
                    toast.success(`Примесь «${mixin.id}» удалена`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(false);
                }}
            />
        </>
    );
};

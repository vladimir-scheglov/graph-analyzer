import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { useGraphStore } from '../../../../state/useGraphStore';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { GRAPH_COLOR_HEX } from '../entities/entity-utils';
import { cx, EmptyState, Field, InlineText, IssueList } from '../entities/ui';
import { LinkageMainTab } from './LinkageMainTab';
import { LinkageAttributesTab } from './LinkageAttributesTab';
import { LinkageSortingTab } from './LinkageSortingTab';
import { LinkageSearchTab } from './LinkageSearchTab';
import { LinkageUsagesTab } from './LinkageUsagesTab';
import {
    duplicateLinkage, renameLinkage, updateLinkageField, validateLinkageId,
} from './linkages-handlers';
import {
    exportLinkageAsYaml, findLinkageUsages, isLinkagePublished, linkageFqid,
    typeMeta, validateLinkage, type LinkageTab,
} from './linkage-model';
import { LNK_DELETE_EVENT } from './LinkagesSection';
import { useCollapsed, CollapseButton } from '../../ui/collapse';

export const LinkageDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);

    const [tab, setTab] = useState<LinkageTab>('main');
    const [renameTo, setRenameTo] = useState<string | null>(null);

    const id = selectionKey?.startsWith('linkage:')
        ? selectionKey.slice('linkage:'.length).split('/')[0]
        : null;
    const linkage = id ? schema.linkages.find((l) => l.id === id) ?? null : null;

    useEffect(() => { setTab('main'); }, [id]);

    const validation = useMemo(
        () => (linkage ? validateLinkage(schema, linkage) : null), [schema, linkage],
    );
    const usages = useMemo(
        () => (linkage ? findLinkageUsages(schema, linkage.id) : []), [schema, linkage],
    );
    const yaml = useMemo(
        () => (linkage && tab === 'yaml' ? exportLinkageAsYaml(doc, linkage.id) : ''),
        [doc, schema, linkage, tab],
    );

    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.linkage`);

    if (!linkage) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="⇄"
                    title={id ? `Связь «${id}» не найдена` : 'Выберите связь слева'}
                    hint="Связь соединяет объекты двух сущностей: задайте стороны, силу связи (1–1, 1–N, N–N), глагольные названия сторон и при необходимости собственные атрибуты."
                />
            </div>
        );
    }

    const published = isLinkagePublished(schema, modelIndex, linkage.id);
    const meta = typeMeta(linkage.type);
    const takenIds = new Set([
        ...schema.entities.map((e) => e.id.toLowerCase()),
        ...schema.linkages.filter((l) => l.id !== linkage.id).map((l) => l.id.toLowerCase()),
    ]);
    const accent = linkage.view?.iconColor
        ? GRAPH_COLOR_HEX[linkage.view.iconColor]
        : `var(${meta.hue})`;

    const applyRename = (newId: string) => {
        let updated = 0;
        commit((d) => { updated = renameLinkage(d, linkage.id, newId); });
        select(`linkage:${newId}`);
        toast.success(`ID изменён на «${newId}»`, updated > 0 ? `Обновлено ссылок: ${updated}` : undefined);
    };
    const requestRename = (newId: string) => {
        if (newId === linkage.id) return;
        if (validateLinkageId(newId) || takenIds.has(newId.toLowerCase())) return;
        if (usages.length > 0 || published) { setRenameTo(newId); return; }
        applyRename(newId);
    };

    const tabs: Array<{ key: LinkageTab; label: string; count: number | null; issues?: number }> = [
        { key: 'main', label: 'Основное', count: null, issues: validation?.byTab.main },
        { key: 'attributes', label: 'Атрибуты', count: linkage.attributes?.length ?? 0, issues: validation?.byTab.attributes },
        { key: 'sorting', label: 'Сортировка', count: linkage.sorting?.length ?? 0, issues: validation?.byTab.sorting },
        { key: 'searching', label: 'Поиск', count: linkage.searching?.length ?? 0, issues: validation?.byTab.searching },
        { key: 'usages', label: 'Использования', count: usages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar" style={{ background: accent }}>{meta.glyph}</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {linkage.name || linkage.id}
                            <span className="ent-pill" style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 45%, transparent)` }}>
                                {meta.label}
                            </span>
                            {linkage.type === 'n_n' && linkage.undirected && <span className="ent-pill ent-pill--kind">⇄ ненаправленная</span>}
                            {published
                                ? <span className="ent-pill ent-pill--warn" title="Связь есть в опубликованной модели: ID и стороны ограничены">🔒 опубликована</span>
                                : <span className="ent-pill ent-pill--draft" title="Связи нет в модели инсталляции">новая</span>}
                            {!!validation?.errors && <span className="ent-pill ent-pill--danger">✕ {validation.errors}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <button
                                type="button"
                                className="ent-header__fqid"
                                title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(linkageFqid(schema, linkage.id));
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}
                            >{linkageFqid(schema, linkage.id)} ⧉</button>
                            <span> · {linkage.attributes?.length ?? 0} атрибутов · использований: {usages.length}</span>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Найти цепочки связей от стороны 1 этой связи (Поиск связей)"
                            onClick={() => {
                                const domain = schema.metadata.id.toLowerCase();
                                const s1 = (linkage.side1 || '').toLowerCase();
                                const fqid = s1.includes('/') ? s1 : `${domain}/${s1}`;
                                const st = useGraphStore.getState();
                                st.setLinkageFinderInitial({ tab: 'chains', chainFrom: fqid });
                                st.setLinkageFinderOpen(true);
                            }}
                        >⇄ Цепочки</button>
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию связи со всеми атрибутами и правилами"
                            onClick={() => {
                                let newId: string | null = null;
                                commit((d) => { newId = duplicateLinkage(d, linkage.id); });
                                if (newId) { select(`linkage:${newId}`); toast.success(`Создана копия «${newId}»`); }
                            }}
                        >⧉ Дублировать</button>
                        <button
                            className="ent-btn ent-btn--danger ent-btn--sm"
                            title={published
                                ? 'Удаление опубликованной связи несовместимо с предыдущей версией'
                                : 'Удалить связь'}
                            onClick={() => window.dispatchEvent(new CustomEvent(LNK_DELETE_EVENT, { detail: linkage.id }))}
                        >× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку — больше места контенту'}
                        />
                    </div>
                </div>

                <div className="lnk-meta">
                    <Field
                        label="ID связи"
                        help={<>
                            Data ID: латиница, цифры и «_», до 30 символов. Должен быть уникален
                            среди сущностей и связей домена.
                            <br /><br />
                            {published
                                ? 'Связь опубликована — ID заблокирован: на него ссылаются представления, деревья и правила.'
                                : <>При переименовании обновятся ссылки в представлениях, виджетах, деревьях,
                                    транзитивных связях, правилах, действиях и примесях
                                    {usages.length ? ` (${usages.length} ссылок)` : ''}.</>}
                        </>}
                    >
                        <InlineText
                            mono
                            value={linkage.id}
                            disabled={published}
                            validate={(v) => {
                                if (v === linkage.id) return null;
                                const err = validateLinkageId(v);
                                if (err) return err;
                                if (takenIds.has(v.toLowerCase())) return 'ID занят сущностью или связью';
                                return null;
                            }}
                            onCommit={requestRename}
                        />
                    </Field>
                    <Field label="Название">
                        <InlineText
                            value={linkage.name ?? ''}
                            placeholder="Отображаемое имя связи"
                            onCommit={(v) => commit((d) => updateLinkageField(d, linkage.id, 'name', v || undefined))}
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

            {tab === 'attributes' && (
                <div className="ent-main__fill">
                    <LinkageAttributesTab linkage={linkage} />
                </div>
            )}

            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`Связь ${linkage.id}`}
                        filename={`${safeFileName(linkage.id)}.yaml`}
                        emptyHint="Связь ещё не записана в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            {(tab === 'main' || tab === 'sorting' || tab === 'searching' || tab === 'usages') && (
                <div className="ent-main__scroll ent-scroll" key={`${linkage.id}:${tab}`}>
                    {tab === 'main' && (
                        <>
                            {validation && validation.issues.filter((i) => i.tab === 'main').length > 0 && (
                                <IssueList issues={validation.issues.filter((i) => i.tab === 'main')} />
                            )}
                            <LinkageMainTab linkage={linkage} published={published} onOpenTab={setTab} />
                        </>
                    )}
                    {tab === 'sorting' && <LinkageSortingTab linkage={linkage} />}
                    {tab === 'searching' && <LinkageSearchTab linkage={linkage} />}
                    {tab === 'usages' && <LinkageUsagesTab linkage={linkage} usages={usages} />}
                </div>
            )}

            <ConfirmDialog
                open={!!renameTo}
                title={`Переименовать связь в «${renameTo}»?`}
                confirmLabel="Переименовать"
                danger={false}
                description={
                    <div className="ent">
                        {published && (
                            <div className="ent-banner ent-banner--error">
                                Связь опубликована: смена ID несовместима с предыдущей версией домена.
                            </div>
                        )}
                        <p>Будет обновлено <b>{usages.length}</b> ссылок в схеме.</p>
                        <p className="ent-hint">Ссылки из других доменов (FQID) правятся вручную. Отмена — ↶.</p>
                    </div>
                }
                onCancel={() => setRenameTo(null)}
                onConfirm={() => { if (renameTo) applyRename(renameTo); setRenameTo(null); }}
            />
        </>
    );
};
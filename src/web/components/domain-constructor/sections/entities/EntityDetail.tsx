import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore, selectSelectedEntity } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { AddLinkageModal } from '../linkages/AddLinkageModal';
import { duplicateEntity } from './entity-handlers';
import { EntityOverviewTab } from './EntityOverviewTab';
import { AttributesTab } from './AttributesTab';
import { SortingTab } from './SortingTab';
import { IdentificationTab } from './IdentificationTab';
import { ReconciliationTab } from './ReconciliationTab';
import { validateEntityAttributes } from './attribute-validation';
import { validateIdentification, validateReconciliation } from './entity-rules-handlers';
import { buildAttributeOptions } from './attribute-options';
import { isEntityPublished, resolveEntityRef } from './entity-publication';
import { exportEntityAsYaml } from './entity-io';
import { EmptyState, cx } from './ui';
import { ENT_DELETE_EVENT } from './EntitiesSection';
import { ActionKitModal } from '../actions/ActionKitModal';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import { attrsOf } from './entity-utils';

type Tab = 'attributes' | 'identification' | 'reconciliation' | 'sorting' | 'overview' | 'yaml';

export const EntityDetail: FC = () => {
    const entity = useEditorStore(selectSelectedEntity);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const isPublished = useEditorStore((s) => s.isPublished);

    const [tab, setTab] = useState<Tab>('attributes');
    const [linkOpen, setLinkOpen] = useState(false);
    const [kitOpen, setKitOpen] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed(`header.entity`);

    useEffect(() => { setTab('attributes'); setLinkOpen(false); }, [entity?.id]);

    const attrErrors = useMemo(() => {
        if (!entity) return 0;
        let n = 0;
        for (const v of validateEntityAttributes(attrsOf(entity), schema).values()) n += v.errors.length;
        return n;
    }, [entity, schema]);

    const options = useMemo(
        () => (entity ? buildAttributeOptions(entity, schema, modelIndex) : []),
        [entity, schema, modelIndex],
    );
    const identErrors = useMemo(
        () => (entity ? validateIdentification(entity.identification ?? [], options).filter((i) => i.severity === 'error').length : 0),
        [entity, options],
    );
    const reconErrors = useMemo(
        () => (entity
            ? validateReconciliation(entity.reconciliation ?? [], options, (entity.identification?.length ?? 0) > 0)
                .filter((i) => i.severity === 'error').length : 0),
        [entity, options],
    );
    const yaml = useMemo(
        () => (entity && tab === 'yaml' ? exportEntityAsYaml(doc, entity.id) : ''),
        [doc, schema, entity, tab],
    );

    if (!entity) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="◈"
                    title="Выберите сущность слева"
                    hint="Или создайте новую: название на русском автоматически превратится в корректный Data ID, а атрибуты можно вставить прямо из таблицы ТЗ."
                />
            </div>
        );
    }

    const published = isEntityPublished(schema, modelIndex, entity.id, isPublished);
    const parentRef = entity.inherits ? resolveEntityRef(schema, entity.inherits) : null;
    const linkagesCount = schema.linkages.filter((l) => {
        const s1 = l.side1.split('/').pop()?.toLowerCase();
        const s2 = l.side2.split('/').pop()?.toLowerCase();
        const id = entity.id.toLowerCase();
        return s1 === id || s2 === id;
    }).length;
    const requiredCount = attrsOf(entity).filter((a) =>
        (a.constraints ?? []).some((c) => c.kind === 'required')).length;
    const totalErrors = attrErrors + identErrors + reconErrors;

    const openParent = () => {
        if (!parentRef) return;
        if (!parentRef.local) {
            toast.info('Родитель в другом домене', `${parentRef.fqid} — откройте домен «${parentRef.domain}».`);
            return;
        }
        const target = schema.entities.find((e) => e.id.toLowerCase() === parentRef.id.toLowerCase());
        if (!target) { toast.warning('Родитель не найден в схеме', parentRef.fqid); return; }
        select(`entity:${target.id}`);
    };

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'attributes', label: 'Атрибуты', count: attrsOf(entity).length, issues: attrErrors },
        { key: 'identification', label: 'Идентификация', count: entity.identification?.length ?? 0, issues: identErrors },
        { key: 'reconciliation', label: 'Реконсиляция', count: entity.reconciliation?.length ?? 0, issues: reconErrors },
        { key: 'sorting', label: 'Сортировка', count: entity.sorting?.length ?? 0 },
        { key: 'overview', label: 'Обзор и настройки', count: null },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div className="ent-header__avatar">{(entity.name || entity.id).charAt(0).toUpperCase()}</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {entity.name || entity.id}
                            {entity.kind && entity.kind !== 'regular' && <span className="ent-pill ent-pill--kind">{entity.kind}</span>}
                            {parentRef && (
                                <button
                                    type="button"
                                    className="ent-pill ent-pill--link"
                                    title={parentRef.local ? `Перейти к сущности ${parentRef.id}` : `Родитель в домене ${parentRef.domain}`}
                                    onClick={openParent}
                                >↳ {parentRef.id}{!parentRef.local && ' ↗'}</button>
                            )}
                            {published
                                ? <span className="ent-pill ent-pill--warn" title="Сущность есть в опубликованной модели">🔒 опубликована</span>
                                : <span className="ent-pill ent-pill--draft" title="Сущности нет в модели инсталляции">новая</span>}
                            {totalErrors > 0 && <span className="ent-pill ent-pill--danger">✕ {totalErrors}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <button
                                type="button"
                                className="ent-header__fqid"
                                title="Скопировать полный идентификатор"
                                onClick={async () => {
                                    const ok = await copyText(`${schema.metadata.id}/${entity.id}`);
                                    toast[ok ? 'success' : 'error'](ok ? 'FQID скопирован' : 'Не удалось скопировать');
                                }}
                            >{schema.metadata.id}/{entity.id} ⧉</button>
                            <span> · {attrsOf(entity).length} атрибутов · {requiredCount} обязательных · {linkagesCount} связей</span>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-btn ent-btn--sm ent-btn--link"
                            title="Создать комплект действий: создание, просмотр, удаление + виджеты и подключение в панели"
                            onClick={() => setKitOpen(true)}
                        >✦ Комплект действий</button>
                        <button
                            className="ent-btn ent-btn--sm ent-btn--link"
                            title={`Создать связь от «${entity.name || entity.id}» к другой сущности`}
                            onClick={() => setLinkOpen(true)}
                        >⇄ Создать связь</button>
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Создать копию сущности со всеми атрибутами"
                            onClick={() => {
                                let newId: string | null = null;
                                commit((d) => { newId = duplicateEntity(d, entity.id); });
                                if (newId) select(`entity:${newId}`);
                            }}
                        >⧉ Дублировать</button>
                        <button
                            className="ent-btn ent-btn--danger ent-btn--sm"
                            title={published
                                ? 'Удаление опубликованной сущности несовместимо с предыдущей версией'
                                : 'Удалить сущность'}
                            onClick={() => window.dispatchEvent(new CustomEvent(ENT_DELETE_EVENT, { detail: entity.id }))}
                        >× Удалить</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку — больше места контенту'}
                        />
                    </div>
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
                            {!!t.issues && <span className="ent-tab__dot" title={`${t.issues} ошибок`} />}
                        </button>
                    ))}
                </nav>
            </header>

            {tab === 'attributes' && (
                <div className="ent-main__fill">
                    <AttributesTab entity={entity} />
                </div>
            )}

            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`Сущность ${entity.id}`}
                        filename={`${safeFileName(entity.id)}.yaml`}
                        emptyHint="Сущность ещё не записана в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            {(tab === 'identification' || tab === 'reconciliation' || tab === 'sorting' || tab === 'overview') && (
                <div className="ent-main__scroll ent-scroll" key={`${entity.id}:${tab}`}>
                    {tab === 'identification' && (
                        <IdentificationTab
                            entity={entity}
                            onOpenReconciliation={() => setTab('reconciliation')}
                            onOpenAttributes={() => setTab('attributes')}
                        />
                    )}
                    {tab === 'reconciliation' && (
                        <ReconciliationTab entity={entity} onOpenIdentification={() => setTab('identification')} />
                    )}
                    {tab === 'sorting' && <SortingTab entity={entity} />}
                    {tab === 'overview' && <EntityOverviewTab entity={entity} onOpenTab={(t) => setTab(t as Tab)} />}
                </div>
            )}

            <AddLinkageModal
                open={linkOpen}
                presetSide1={entity.id}
                title={`Новая связь от «${entity.name || entity.id}»`}
                onClose={() => setLinkOpen(false)}
                onCreated={(linkageId) => {
                    select(`linkage:${linkageId}`);
                    setActiveTab('linkages');
                }}
                onOpenLinkage={(linkageId) => {
                    select(`linkage:${linkageId}`);
                    setActiveTab('linkages');
                }}
            />

            <ActionKitModal
                open={kitOpen}
                presetEntity={entity.id}
                onClose={() => setKitOpen(false)}
            />
        </>
    );
};
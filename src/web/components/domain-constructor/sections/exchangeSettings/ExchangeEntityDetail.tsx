import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { SchemaSelect, type SchemaSelectOption } from '../../ui/SchemaSelect';
import { cx, Field, FormSection, InlineText, IssueList, Switch } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import { SYSTEM_ATTRIBUTES } from '../entities/entity-utils';
import {
    exportEntityExchangeYaml, removeEntityExchange, setEntityExchangeEnable,
    updateEntityExchangeField,
} from './exchangeSettings-handlers';
import { joinIdList, parseIdList, type ExchangeIssue } from './exchangeSettings-model';

type Tab = 'main' | 'yaml';

/** Редактор строки ID через запятую: чипы + пикер добавления. */
const IdListEditor: FC<{
    value: string | undefined;
    options: SchemaSelectOption[];
    placeholder: string;
    onChange: (v: string | undefined) => void;
}> = ({ value, options, placeholder, onChange }) => {
    const ids = parseIdList(value);
    const used = new Set(ids);
    const available = options.filter((o) => !used.has(o.value));
    return (
        <div className="exc-idlist">
            <div className="ent-chips">
                {ids.length === 0 && <span className="ent-hint">Не задано</span>}
                {ids.map((id) => (
                    <span key={id} className="ent-chip">
                        {id}
                        <button
                            className="exc-idlist__x"
                            title="Убрать"
                            onClick={() => onChange(joinIdList(ids.filter((x) => x !== id)) || undefined)}
                        >×</button>
                    </span>
                ))}
            </div>
            <SchemaSelect
                value={null}
                onChange={(v) => { if (v) onChange(joinIdList([...ids, v])); }}
                options={available}
                currentDomainId=""
                placeholder={placeholder}
                title={placeholder}
                ariaLabel={placeholder}
                allowClear={false}
            />
        </div>
    );
};

export const ExchangeEntityDetail: FC<{ entityId: string; issues: ExchangeIssue[] }> = ({ entityId, issues }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>('main');
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.exchangeEntity');

    const entity = schema.entities.find((e) => e.id === entityId);
    const es = schema.exchangeSettings?.entities?.[entityId];
    const entityIssues = issues.filter((i) => i.scope === entityId);
    const yaml = useMemo(
        () => (tab === 'yaml' ? exportEntityExchangeYaml(doc, entityId) : ''),
        [doc, entityId, tab],
    );

    const attrOptions = useMemo((): SchemaSelectOption[] =>
        (entity?.attributes ?? []).map((a) => ({
            value: a.id, name: a.name || a.id, id: a.id, domain: '', hint: a.dataType,
        })), [entity]);
    const linkageOptions = useMemo((): SchemaSelectOption[] =>
        schema.linkages.map((l) => ({
            value: l.id, name: l.name || l.id, id: l.id, domain: '', hint: `связь ${l.side1}→${l.side2}`,
        })), [schema.linkages]);

    if (!entity || !es) return null;

    const set = (field: string, value: unknown) =>
        commit((d) => updateEntityExchangeField(d, entityId, field, value));

    const exportAll = es.exportSystemAttributes === 'all';
    const systemIds = parseIdList(es.exportSystemAttributes);

    const tabs: Array<{ key: Tab; label: string; issues?: number }> = [
        { key: 'main', label: 'Настройки', issues: entityIssues.length },
        { key: 'yaml', label: 'YAML' },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: 'linear-gradient(135deg, var(--ent-primary), var(--ent-cyan), var(--ent-teal))' }}
                    >◈</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {es.label || entity.name || entity.id}
                            <span className="ent-pill ent-pill--accent">⇄ обмен</span>
                            {es.enable === false
                                ? <span className="ent-pill ent-pill--danger" title="Обмен для сущности выключен">выключена</span>
                                : <span className="ent-pill ent-pill--draft">включена</span>}
                            {es.forExport && <span className="ent-pill" title="Атрибут-идентификатор для Reference">forExport: {es.forExport}</span>}
                            {es.upsertWith && <span className="ent-pill" title="Идентификация при импорте (вместо sdk.cms.sync)">upsert</span>}
                            {es.noCmsSync && <span className="ent-pill">noCmsSync</span>}
                            {entityIssues.length > 0 && <span className="ent-pill ent-pill--warn">⚠ {entityIssues.length}</span>}
                        </h2>
                        <div className="ent-header__sub">
                            <code>{entity.id}</code>
                        </div>
                    </div>
                    <div className="ent-header__actions">
                        <button
                            className="ent-btn ent-btn--sm"
                            title="Открыть сущность в секции Сущности"
                            onClick={() => { select(`entity:${entity.id}`); setActiveTab('entities'); }}
                        >К сущности →</button>
                        <button
                            className="ent-btn ent-btn--danger ent-btn--sm"
                            title="Убрать сущность из обмена (настройки удалятся)"
                            onClick={() => {
                                commit((d) => removeEntityExchange(d, entityId));
                                select('exchange:domain');
                                toast.success(`«${entityId}» убрана из обмена`, 'Отмена — Ctrl+Z.');
                            }}
                        >× Убрать из обмена</button>
                        <CollapseButton
                            collapsed={headCollapsed} onToggle={toggleHead} axis="vertical"
                            className="ent-header__collapse"
                            title={headCollapsed ? 'Развернуть шапку' : 'Свернуть шапку'}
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
                            {!!t.issues && <span className="ent-tab__dot" title={`${t.issues} проблем`} />}
                        </button>
                    ))}
                </nav>
            </header>

            {tab === 'main' && (
                <div className="ent-main__scroll ent-scroll" key={entityId}>
                    <div className="act-params">
                        {entityIssues.length > 0 && <IssueList issues={entityIssues} />}

                        <FormSection title="Отображение и доступность" icon="◈">
                            <div className="ent-grid ent-grid--1">
                                <Field label="Обмен для сущности">
                                    <Switch
                                        checked={es.enable !== false}
                                        onChange={(v) => commit((d) => setEntityExchangeEnable(d, entityId, v))}
                                        label="enable — сущность участвует в обмене"
                                    />
                                </Field>
                                <Field label="Название сущности (label)" help="В выпадающем списке импорта/экспорта. По умолчанию — имя сущности из схемы.">
                                    <InlineText
                                        value={es.label ?? ''}
                                        placeholder={entity.name || entity.id}
                                        onCommit={(v) => set('label', v || undefined)}
                                    />
                                </Field>
                                <Field label="Название домена для сущности (domainLabel)" help="Переопределяет доменный label только для этой сущности.">
                                    <InlineText
                                        value={es.domainLabel ?? ''}
                                        placeholder={schema.exchangeSettings?.label || schema.metadata.name || ''}
                                        onCommit={(v) => set('domainLabel', v || undefined)}
                                    />
                                </Field>
                            </div>
                        </FormSection>

                        <FormSection title="Идентификация при импорте" icon="⌖" hint="Как объекты распознаются и обновляются вместо создания дублей.">
                            <div className="ent-grid ent-grid--1">
                                <Field label="forExport (атрибут для Reference)" help="Атрибут, по которому сущность идентифицируется как ссылка. Без него ищутся identifier и name.">
                                    <SchemaSelect
                                        value={es.forExport ?? null}
                                        onChange={(v) => set('forExport', v ?? undefined)}
                                        options={attrOptions}
                                        currentDomainId=""
                                        placeholder="— авто (identifier / name) —"
                                        title="Атрибут forExport"
                                        ariaLabel="Атрибут forExport"
                                    />
                                </Field>
                                <Field label="upsertWith" help="Атрибуты и связи, по значениям которых объект идентифицируется в БД. Задаёт upsert вместо sdk.cms.sync.">
                                    <IdListEditor
                                        value={es.upsertWith}
                                        options={[...attrOptions, ...linkageOptions]}
                                        placeholder="+ атрибут или связь…"
                                        onChange={(v) => set('upsertWith', v)}
                                    />
                                </Field>
                                <Field label="Синхронизация">
                                    <Switch
                                        checked={!!es.noCmsSync}
                                        onChange={(v) => set('noCmsSync', v ? true : undefined)}
                                        label="noCmsSync — не использовать sdk.cms.sync для сущности"
                                    />
                                </Field>
                            </div>
                        </FormSection>

                        <FormSection title="Состав экспорта" icon="▤" hint="Какие атрибуты попадают в выгрузку.">
                            <div className="ent-grid ent-grid--1">
                                <Field label="ignoreAttributes" help="Атрибуты и связи, исключаемые из обмена (помимо системных).">
                                    <IdListEditor
                                        value={es.ignoreAttributes}
                                        options={[...attrOptions, ...linkageOptions]}
                                        placeholder="+ атрибут или связь…"
                                        onChange={(v) => set('ignoreAttributes', v)}
                                    />
                                </Field>
                                <Field label="exportSystemAttributes" help="Системные атрибуты, включаемые в экспорт. «all» — все системные.">
                                    <Switch
                                        checked={exportAll}
                                        onChange={(v) => set('exportSystemAttributes', v ? 'all' : undefined)}
                                        label="all — экспортировать все системные атрибуты"
                                    />
                                    {!exportAll && (
                                        <div className="ent-chips" style={{ marginTop: 8 }}>
                                            {SYSTEM_ATTRIBUTES.map((a) => {
                                                const on = systemIds.includes(a.id);
                                                return (
                                                    <button
                                                        key={a.id}
                                                        type="button"
                                                        className={cx('ent-chip', 'ent-chip--click', on && 'ent-chip--accent')}
                                                        title={`${a.name} (${a.dataType})`}
                                                        onClick={() => set(
                                                            'exportSystemAttributes',
                                                            joinIdList(on ? systemIds.filter((x) => x !== a.id) : [...systemIds, a.id]) || undefined,
                                                        )}
                                                    >{on ? '✓ ' : ''}{a.id}</button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </Field>
                            </div>
                        </FormSection>
                    </div>
                </div>
            )}

            {tab === 'yaml' && (
                <div className="ent-main__fill ent-main__fill--pad">
                    <YamlView
                        fill
                        code={yaml}
                        title={`exchangeSettings.entities.${entityId}`}
                        filename={`${entityId}.exchange.yaml`}
                        emptyHint="Настройки сущности ещё не записаны."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}
        </>
    );
};

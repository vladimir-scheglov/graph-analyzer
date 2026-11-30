import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { cx, Field, FormSection, InlineText, IssueList, Switch } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import {
    disableExchange, enableExchange, exportExchangeYaml, updateAttributeFormat, updateExchangeTop,
} from './exchangeSettings-handlers';
import {
    FORMAT_DEFAULTS, FORMAT_HINTS, FORMAT_TYPES, formatPreview, type ExchangeIssue,
} from './exchangeSettings-model';

type Tab = 'main' | 'formats' | 'yaml';

export const ExchangeDomainDetail: FC<{ issues: ExchangeIssue[] }> = ({ issues }) => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);

    const [tab, setTab] = useState<Tab>('main');
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.exchange');

    const settings = schema.exchangeSettings;
    const domainIssues = issues.filter((i) => i.scope === 'domain');
    const entityCount = Object.keys(settings?.entities ?? {}).length;
    const yaml = useMemo(
        () => (tab === 'yaml' ? exportExchangeYaml(doc) : ''),
        [doc, tab],
    );

    if (!settings) return null;

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'main', label: 'Основное', count: null, issues: domainIssues.length },
        { key: 'formats', label: 'Форматы даты/времени', count: Object.keys(settings.attributeFormats ?? {}).length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: 'linear-gradient(135deg, var(--ent-cyan), var(--ent-primary), var(--ent-teal))' }}
                    >⇄</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            Обмен данными
                            <span className="ent-pill ent-pill--accent">⇄ домен</span>
                            {settings.enable === false
                                ? <span className="ent-pill ent-pill--danger" title="Обмен выключен для домена">выключен</span>
                                : <span className="ent-pill ent-pill--draft" title="Обмен включён (по умолчанию)">включён</span>}
                            {settings.noCmsSync && <span className="ent-pill" title="sdk.cms.sync не используется">noCmsSync</span>}
                            <span className="ent-pill" title="Сущностей в обмене">◈ {entityCount}</span>
                            {domainIssues.length > 0 && <span className="ent-pill ent-pill--warn">⚠ {domainIssues.length}</span>}
                        </h2>
                        <div className="ent-header__sub">{schema.metadata.id}</div>
                    </div>
                    <div className="ent-header__actions">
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
                            {t.count !== null && <span className="ent-tab__count">{t.count}</span>}
                            {!!t.issues && <span className="ent-tab__dot" title={`${t.issues} проблем`} />}
                        </button>
                    ))}
                </nav>
            </header>

            {tab === 'main' && (
                <div className="ent-main__scroll ent-scroll">
                    <div className="act-params">
                        {domainIssues.length > 0 && <IssueList issues={domainIssues} />}

                        <FormSection title="Параметры домена" icon="⇄" hint="Настройки импорта/экспорта объектов пользователями. Настройки сущностей переопределяют доменные.">
                            <div className="ent-grid ent-grid--1">
                                <Field label="Обмен данными">
                                    <Switch
                                        checked={settings.enable !== false}
                                        onChange={(v) => commit((d) => (v ? enableExchange(d) : disableExchange(d)))}
                                        label="enable — обмен разрешён для домена"
                                    />
                                </Field>
                                <Field label="Название домена в обмене (label)" help="Отображается в выпадающем списке сущностей для импорта/экспорта. По умолчанию — имя домена из схемы.">
                                    <InlineText
                                        value={settings.label ?? ''}
                                        placeholder={schema.metadata.name || schema.metadata.id}
                                        onCommit={(v) => commit((d) => updateExchangeTop(d, 'label', v || undefined))}
                                    />
                                </Field>
                                <Field label="Описание">
                                    <InlineText
                                        multiline
                                        value={settings.description ?? ''}
                                        placeholder="Требования к настройкам обмена"
                                        onCommit={(v) => commit((d) => updateExchangeTop(d, 'description', v || undefined))}
                                    />
                                </Field>
                                <Field label="Синхронизация">
                                    <Switch
                                        checked={!!settings.noCmsSync}
                                        onChange={(v) => commit((d) => updateExchangeTop(d, 'noCmsSync', v ? true : undefined))}
                                        label="noCmsSync — не использовать sdk.cms.sync для создания/обновления"
                                    />
                                </Field>
                            </div>
                        </FormSection>

                        <FormSection title="Как это работает" icon="ℹ">
                            <ul className="uir-notes">
                                <li>В обмен попадают только сущности из блока <code>entities</code> — добавьте их в списке слева.</li>
                                <li><code>upsertWith</code> на сущности заменяет <code>sdk.cms.sync</code>: при совпадении значений объект обновляется, а не создаётся.</li>
                                <li><code>forExport</code> — атрибут-идентификатор для ссылок (Reference); по умолчанию ищутся identifier и name.</li>
                                <li>Форматы даты/времени — в нотации Moment, настраиваются на вкладке «Форматы».</li>
                            </ul>
                        </FormSection>
                    </div>
                </div>
            )}

            {tab === 'formats' && (
                <div className="ent-main__scroll ent-scroll">
                    <div className="act-params">
                        <FormSection title="Форматы даты/времени" icon="◷" hint="Синтаксис Moment. Применяются при импорте/экспорте атрибутов соответствующих типов.">
                            <div className="ent-grid ent-grid--1">
                                {FORMAT_TYPES.map((t) => {
                                    const value = settings.attributeFormats?.[t] ?? '';
                                    return (
                                        <Field key={t} label={t} help={FORMAT_HINTS[t]}>
                                            <div className="exc-format">
                                                <input
                                                    className="ent-input"
                                                    style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                                                    value={value}
                                                    placeholder={FORMAT_DEFAULTS[t]}
                                                    onChange={(e) => commit((d) => updateAttributeFormat(d, t, e.target.value))}
                                                />
                                                <span className="exc-format__preview" title="Превью на текущей дате/времени">
                                                    {formatPreview(value || FORMAT_DEFAULTS[t])}
                                                </span>
                                            </div>
                                        </Field>
                                    );
                                })}
                            </div>
                            <div className="ent-hint" style={{ marginTop: 8 }}>
                                Токены: <code>YYYY</code> год, <code>MM</code> месяц, <code>DD</code> день,
                                <code> HH</code> часы, <code>mm</code> минуты, <code>ss</code> секунды.
                                Прочие символы — литералы (например <code>T</code>, <code>.</code>, пробел).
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
                        title="exchangeSettings"
                        filename="exchangeSettings.yaml"
                        emptyHint="Настройки обмена ещё не записаны."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}
        </>
    );
};

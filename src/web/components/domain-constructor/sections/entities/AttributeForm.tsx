import {
    useEffect, useMemo, useRef, useState, type FC,
} from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EntitySelect } from '../../ui/EntitySelect';
import { SequenceSelect } from '../../ui/SequenceSelect';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { AttributeSchema } from '../../types';
import {
    addPrefixRule, changeAttributeType, deleteAttribute, duplicateAttribute,
    movePrefixRule, removePrefixRule, setSegment, updateAttributePath,
    updatePrefixRuleField,
} from './entity-handlers';
import { ALL_DATA_TYPES, ARRAY_ITEM_TYPES, suggestId } from './entity-utils';
import { addSequence } from '../sequences/sequences-handlers';
import { ConstraintsEditor } from './ConstraintsEditor';
import { customKindOf, validateAttribute } from './attribute-validation';
import { useAttributeUsages } from './use-attribute-usages';
import {
    cx, EmptyState, Field, FormSection, InlineText, IssueList, Kbd,
    Switch, TypeBadge, useRowDrag,
} from './ui';
import { renameAttribute, validateDataId } from './entity-handlers';
import { SYSTEM_ATTRIBUTES } from './entity-utils';
import { copyText, downloadText, exportAttributeAsYaml, safeFileName } from './entity-io';
import { YamlView } from '../../ui/YamlView';
import { DataTypePicker } from './DataTypePicker';
import {
    overrideAttributeFromParent, pullAttributeAll, pullAttributeFields, revertAttributeToParent,
} from './entity-handlers';
import { constraintsFmt, diffAttributes, diffStateLabel } from './attribute-diff';
import type { ParentAttrInfo } from './use-inherited-attributes';

export type InspectorTab = 'main' | 'type' | 'constraints' | 'usages' | 'inherit' | 'yaml';

interface Props {
    ownerType: 'entity' | 'linkage';
    ownerId: string;
    attribute: AttributeSchema;
    mode: 'edit' | 'inherited';
    inheritedFrom?: string;
    hideReadonly?: boolean;
    /** Управляемые вкладки (инспектор в разделе «Сущности»). */
    tab?: InspectorTab;
    onTabChange?: (t: InspectorTab) => void;
    index?: number;
    total?: number;
    onNavigate?: (dir: -1 | 1) => void;
    onClose?: () => void;
    /** Вызывается после успешного переименования атрибута (обновить выделение). */
    onRenamed?: (oldId: string, newId: string) => void;
    parent?: ParentAttrInfo;
    onOpenParent?: () => void;
    onReverted?: () => void;
}

const TYPE_SPECIFIC = new Set(['Array', 'Text', 'Calculation', 'Identifier']);
const LITERALS = ['{@prefix}', '{@YYYY}', '{@MM}', '{@DD}', '{@inc}'];

const TAB_META: Record<InspectorTab, { glyph: string; title: string }> = {
    main: { glyph: '✎', title: 'ID, название, тип данных, поведение' },
    type: { glyph: '◇', title: 'Настройки типа данных' },
    constraints: { glyph: '⚖', title: 'Ограничения значения' },
    usages: { glyph: '⌕', title: 'Где используется атрибут' },
    inherit: { glyph: '↳', title: 'Наследование и расхождения с родителем' },
    yaml: { glyph: '≡', title: 'Фрагмент YAML' },
};

export const AttributeForm: FC<Props> = ({
    ownerType, ownerId, attribute, mode, inheritedFrom, hideReadonly,
    tab: tabProp, onTabChange, index, total, onNavigate, onClose,
    onRenamed, parent, onOpenParent, onReverted
}) => {
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);

    const [localTab, setLocalTab] = useState<InspectorTab>('main');
    const [pendingType, setPendingType] = useState<string | null>(null);
    const bodyRef = useRef<HTMLDivElement>(null);

    const tab = tabProp ?? localTab;
    const setTab = onTabChange ?? setLocalTab;

    const isInherited = mode === 'inherited';
    const disabled = isInherited;
    const isEntity = ownerType === 'entity';
    const hasTypeSection = TYPE_SPECIFIC.has(attribute.dataType);

    useEffect(() => {
        if (tab === 'type' && !hasTypeSection) setTab('main');
    }, [tab, hasTypeSection, setTab]);

    useEffect(() => { bodyRef.current?.scrollTo({ top: 0 }); }, [attribute.id, tab]);

    const validation = useMemo(
        () => validateAttribute(attribute, {
            allIds: (isEntity
                ? schema.entities?.find((e) => e.id === ownerId)?.attributes ?? []
                : schema.linkages?.find((l) => l.id === ownerId)?.attributes ?? []).map((a) => a.id),
            schema,
        }),
        [attribute, schema, ownerId, isEntity],
    );
    const issues = [...validation.errors, ...validation.warnings];
    const usages = useAttributeUsages(schema, ownerId, isEntity ? attribute.id : null);
    const resolvedKind = customKindOf(schema, attribute.dataType, modelIndex);

    const setField = (path: readonly (string | number)[], value: unknown) => {
        if (disabled) return;
        commit((d) => updateAttributePath(d, ownerType, ownerId, attribute.id, path, value));
    };

    const onOverride = () => {
        if (!isInherited || !isEntity || !parent) return;
        let id: string | null = null;
        commit((d) => { id = overrideAttributeFromParent(d, ownerId, attribute, parent.from); });
        if (!id) return;
        select(`entity:${ownerId}/attribute:${id}`);
        toast.success(`Атрибут «${id}» переопределён`, 'Появилась собственная копия — можно менять локально.');
    };

    const requestTypeChange = (next: string) => {
        if (next === attribute.dataType) return;
        const hasConfig = !!(attribute.entity || attribute.item || attribute.template || attribute.sequence
            || attribute.calculation || attribute.comments || attribute.constraints?.length);
        if (hasConfig) { setPendingType(next); return; }
        commit((d) => changeAttributeType(d, ownerType, ownerId, attribute.id, next));
    };

    const noReadonly = hideReadonly || attribute.dataType === 'Counter' || attribute.dataType === 'Identifier';
    const consCount = attribute.constraints?.length ?? 0;

    const groupedUsages = useMemo(() => {
        const map = new Map<string, typeof usages>();
        for (const u of usages) {
            const arr = map.get(u.group) ?? [];
            arr.push(u);
            map.set(u.group, arr);
        }
        return [...map.entries()];
    }, [usages]);

    const doc = useEditorStore((s) => s.doc);

    // ---- ID атрибута ----
    const siblings = useMemo(() => {
        const owner = isEntity
            ? schema.entities.find((e) => e.id === ownerId)
            : schema.linkages.find((l) => l.id === ownerId);
        return new Set((owner?.attributes ?? []).map((a) => a.id));
    }, [schema, ownerType, ownerId, isEntity]);

    const validateId = (v: string): string | null => {
        if (v === attribute.id) return null;
        const err = validateDataId(v);
        if (err) return err;
        if (SYSTEM_ATTRIBUTES.some((s) => s.id === v)) return 'Зарезервированный системный ID';
        if (siblings.has(v)) return 'Такой ID уже используется';
        return null;
    };

    const commitRename = (newId: string) => {
        const oldId = attribute.id;
        if (newId === oldId || validateId(newId)) return;
        commit((d) => renameAttribute(d, ownerType, ownerId, oldId, newId));
        onRenamed?.(oldId, newId);
        toast.success(`ID изменён на «${newId}»`, 'Ссылки в сортировке, проекциях, поиске, лейбле и префиксах обновлены');
    };

    // ---- YAML ----
    const yamlSnippet = useMemo(
        () => exportAttributeAsYaml(doc, ownerType, ownerId, attribute.id),
        [doc, schema, ownerType, ownerId, attribute.id],
    );

    const driftFields = useMemo(
        () => (parent && !isInherited ? diffAttributes(attribute, parent.attr) : []),
        [attribute, parent, isInherited],
    );

    const inspectorTabs: Array<{ key: InspectorTab; label: string; count?: number | null; issues?: number }> = [
        { key: 'main', label: 'Основное', issues: issues.filter((i) => i.tab === 'main').length },
        ...(hasTypeSection ? [{
            key: 'type' as const,
            label: attribute.dataType === 'Identifier' ? 'Идентификатор' : 'Тип',
            issues: issues.filter((i) => i.tab === 'type').length,
        }] : []),
        { key: 'constraints', label: 'Ограничения', count: consCount, issues: issues.filter((i) => i.tab === 'constraints').length },
        ...(isEntity ? [{ key: 'usages' as const, label: 'Использование', count: usages.length }] : []),
        ...(parent ? [{
            key: 'inherit' as const,
            label: isInherited ? 'Источник' : 'Наследование',
            count: isInherited ? null : driftFields.length,
        }] : []),
        { key: 'yaml', label: 'YAML' },
    ];

    return (
        <div className={cx('ent-inspector__inner', !onClose && 'ent-inspector--embedded')}>
            <header className={cx('ent-inspector__head', isInherited && 'ent-inspector__head--inherit')}>
                <div className="ent-inspector__row">
                    <TypeBadge type={attribute.dataType} compact />
                    <code className="ent-inspector__id" title={attribute.name || undefined}>{attribute.id}</code>
                    {isInherited && (
                        <span className="ent-pill ent-inspector__src" title={inheritedFrom}>
                            🔒 от {inheritedFrom?.split('/').pop()}
                        </span>
                    )}
                    <span className="ent-toolbar__spacer" />
                    {isInherited && isEntity && (
                        <button className="ent-btn ent-btn--primary ent-btn--sm" onClick={onOverride}>
                            ↙ Переопределить
                        </button>
                    )}
                    {onNavigate && (
                        <div className="ent-inspector__nav">
                            <button
                                className="ent-iconbtn"
                                title="Предыдущий атрибут (↑)"
                                disabled={index === undefined || index <= 0}
                                onClick={() => onNavigate(-1)}
                            >↑</button>
                            <span className="ent-inspector__counter">
                                {index !== undefined && total ? `${index + 1}/${total}` : ''}
                            </span>
                            <button
                                className="ent-iconbtn"
                                title="Следующий атрибут (↓)"
                                disabled={index === undefined || total === undefined || index >= total - 1}
                                onClick={() => onNavigate(1)}
                            >↓</button>
                        </div>
                    )}
                    {onClose && (
                        <button className="ent-iconbtn" title="Закрыть свойства (Esc)" onClick={onClose}>×</button>
                    )}
                </div>

                {!isInherited && (
                    <div className="ent-itabs" role="tablist" aria-label="Свойства атрибута">
                        {inspectorTabs.map((t) => (
                            <button
                                key={t.key}
                                type="button"
                                role="tab"
                                aria-selected={tab === t.key}
                                title={TAB_META[t.key].title}
                                className={cx('ent-itab', tab === t.key && 'ent-itab--on')}
                                onClick={(e) => { e.stopPropagation(); setTab(t.key); }}
                            >
                                <span className="ent-itab__glyph" aria-hidden="true">{TAB_META[t.key].glyph}</span>
                                <span className="ent-itab__label">{t.label}</span>
                                {t.count != null && t.count > 0 && <span className="ent-itab__n">{t.count}</span>}
                                {!!t.issues && <span className="ent-itab__dot" title={`${t.issues} проблем`}>{t.issues}</span>}
                            </button>
                        ))}
                    </div>
                )}
            </header>

            <div
                className={cx(
                    'ent-inspector__body',
                    'ent-scroll',
                    tab === 'yaml' && 'ent-inspector__body--fill',
                )}
                ref={bodyRef}
            >
                {isInherited && (
                    <div className="ent-banner ent-banner--inherit ent-banner--compact">
                        <span>
                            Унаследован{parent ? <> от <b>{parent.fromName}</b></> : ''} — только чтение.
                        </span>
                        {onOpenParent && (
                            <button className="ent-btn ent-btn--sm" onClick={onOpenParent}>Набор родителя →</button>
                        )}
                    </div>
                )}

                {(isInherited || tab === 'main') && (
                    <FormSection title="Основное">
                        <IssueList issues={issues} onJump={(i) => setTab(issues[i].tab)} />
                        <div className="ent-grid ent-grid--1">
                            <Field
                                label="Идентификатор (ID)"
                                help={<>
                                    Data ID атрибута: латиница, цифры и «_», до 30 символов.
                                    <br /><br />
                                    Переименование обновляет ссылки в сортировке, проекциях, поиске,
                                    шаблоне лейбла и правилах префиксов идентификатора.
                                </>}
                            >
                                <InlineText
                                    mono
                                    value={attribute.id}
                                    disabled={disabled}
                                    validate={validateId}
                                    onCommit={commitRename}
                                />
                            </Field>

                            <Field label="Название">
                                <InlineText
                                    value={attribute.name ?? ''}
                                    disabled={disabled}
                                    placeholder="Отображаемое имя"
                                    onCommit={(v) => setField(['name'], v)}
                                />
                            </Field>

                            <Field
                                label="Тип данных"
                                help={<>
                                    Системные типы перечислены по категориям. Вместо абстрактных
                                    Enum / Workflow / Table выбирайте конкретный пользовательский тип
                                    из раздела «Расширенные атрибуты».
                                </>}
                                hint={resolvedKind ? `Пользовательский тип: ${resolvedKind}` : undefined}
                            >
                                <DataTypePicker
                                    mode={isEntity ? 'attribute' : 'linkage'}
                                    value={attribute.dataType}
                                    disabled={disabled}
                                    onChange={requestTypeChange}
                                />
                            </Field>

                            {attribute.dataType === 'Reference' && (
                                <Field
                                    label="Связанная сущность"
                                    help={<>
                                        Атрибут хранит ссылку на объект выбранной сущности.
                                        Отображаемое имя объекта берётся из его поля <code>label</code>.
                                    </>}
                                >
                                    <EntitySelect
                                        value={attribute.entity ?? null}
                                        disabled={disabled}
                                        onChange={(fqid) => setField(['entity'], fqid ?? undefined)}
                                        placeholder="— выберите сущность —"
                                    />
                                </Field>
                            )}

                            <Field label="Описание">
                                <InlineText
                                    multiline
                                    value={attribute.description ?? ''}
                                    disabled={disabled}
                                    placeholder="Видно только в схеме домена"
                                    onCommit={(v) => setField(['description'], v)}
                                />
                            </Field>

                            {(!noReadonly || !isEntity) && (
                                <Field label="Поведение">
                                    <div className="ent-ov__switches">
                                        {!noReadonly && (
                                            <Switch
                                                checked={!!attribute.readonly}
                                                disabled={disabled}
                                                onChange={(v) => setField(['readonly'], v ? true : undefined)}
                                                label="Только для чтения"
                                            />
                                        )}
                                        {!isEntity && (
                                            <Switch
                                                checked={attribute.searchable !== false}
                                                disabled={disabled}
                                                onChange={(v) => setField(['searchable'], v ? undefined : false)}
                                                label="Доступен для поиска по связям"
                                            />
                                        )}
                                    </div>
                                </Field>
                            )}
                        </div>
                    </FormSection>
                )}

                {!isInherited && tab === 'type' && (
                    <>
                        {attribute.dataType === 'Array' && (
                            <FormSection title="Элемент массива">
                                <div className="ent-grid ent-grid--1">
                                    <Field label="Тип элемента">
                                        <DataTypePicker
                                            mode="arrayItem"
                                            value={attribute.item?.dataType ?? 'String'}
                                            onChange={(v) => setField(['item', 'dataType'], v)}
                                        />
                                    </Field>
                                    {attribute.item?.dataType === 'Reference' && (
                                        <Field label="Сущность элемента">
                                            <EntitySelect
                                                value={attribute.item?.entity ?? null}
                                                onChange={(fqid) => setField(['item', 'entity'], fqid ?? undefined)}
                                            />
                                        </Field>
                                    )}
                                </div>
                                <ConstraintsEditor
                                    ownerType={ownerType}
                                    ownerId={ownerId}
                                    attributeId={attribute.id}
                                    dataType={(attribute.item?.dataType ?? 'String') as any}
                                    constraints={attribute.item?.constraints ?? []}
                                    target="item"
                                    title="Ограничения элемента"
                                    workflow={customKindOf(schema, attribute.item?.dataType ?? '', modelIndex) === 'Workflow'}
                                />
                                <div className="ent-hint" style={{ marginTop: 8 }}>
                                    Количество элементов ограничивается правилом «Длина» на вкладке «Ограничения».
                                </div>
                            </FormSection>
                        )}

                        {attribute.dataType === 'Text' && (
                            <FormSection title="Разметка">
                                <Switch
                                    checked={!!attribute.comments}
                                    onChange={(v) => setField(['comments'], v ? true : undefined)}
                                    label="Разрешить комментарии к тексту"
                                />
                            </FormSection>
                        )}

                        {attribute.dataType === 'Calculation' && (
                            <FormSection title="Расчёт">
                                <div className="ent-grid ent-grid--1">
                                    <Field label="ID схемы расчёта">
                                        <InlineText
                                            mono
                                            value={attribute.calculation?.schemaId ?? ''}
                                            placeholder="evo.compliance.audit.calculations"
                                            onCommit={(v) => setField(['calculation', 'schemaId'], v)}
                                        />
                                    </Field>
                                    <Field label="ID расчёта">
                                        <InlineText
                                            mono
                                            value={attribute.calculation?.id ?? ''}
                                            onCommit={(v) => setField(['calculation', 'id'], v)}
                                        />
                                    </Field>
                                </div>
                            </FormSection>
                        )}

                        {attribute.dataType === 'Identifier' && (
                            <IdentifierSection
                                ownerType={ownerType}
                                ownerId={ownerId}
                                attribute={attribute}
                                setField={setField}
                            />
                        )}
                    </>
                )}

                {(isInherited || tab === 'constraints') && (
                    <ConstraintsEditor
                        ownerType={ownerType}
                        ownerId={ownerId}
                        attributeId={attribute.id}
                        dataType={attribute.dataType}
                        constraints={attribute.constraints ?? []}
                        target="attribute"
                        disabled={disabled}
                        workflow={resolvedKind === 'Workflow'}
                        title={attribute.dataType === 'Array' ? 'Ограничения массива' : 'Ограничения значения'}
                    />
                )}

                {!isInherited && tab === 'usages' && (
                    usages.length === 0 ? (
                        <EmptyState
                            icon="∘"
                            title="Атрибут нигде не используется"
                            hint="Добавьте его в виджет карточки, столбец списка, правило данных или сортировку — иначе поле будет доступно только через API."
                        />
                    ) : (
                        groupedUsages.map(([group, list]) => (
                            <div key={group} className="ent-usage-group">
                                <div className="ent-usage-group__title">{group} · {list.length}</div>
                                {list.map((u, i) => (
                                    <div key={i} className="ent-usage">
                                        <span className="ent-usage__title">{u.title}</span>
                                        {u.hint && <span className="ent-usage__hint">{u.hint}</span>}
                                        <div className="ent-toolbar__spacer" />
                                        {u.selectKey && (
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => {
                                                    select(u.selectKey!);
                                                    if (u.tab) setActiveTab(u.tab);
                                                }}
                                            >Открыть</button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ))
                    )
                )}
                {tab === 'inherit' && parent && (
                    <FormSection
                        title={isInherited ? 'Источник атрибута' : 'Расхождения с родителем'}
                        icon="↳"
                        hint={<>Родитель: <b>{parent.fromName}</b> · <code>{parent.from}</code></>}
                        extra={!isInherited && (
                            <div className="ent-chips">
                                <button
                                    className="ent-btn ent-btn--sm"
                                    disabled={driftFields.length === 0}
                                    title="Заменить все локальные значения значениями родителя"
                                    onClick={() => {
                                        commit((d) => { pullAttributeAll(d, ownerId, attribute.id, parent.attr, parent.from); });
                                        toast.success('Подтянуты все изменения родителя', 'Отмена — Ctrl+Z.');
                                    }}
                                >↓ Подтянуть всё</button>
                                <button
                                    className="ent-btn ent-btn--sm ent-btn--danger"
                                    title="Удалить собственную копию — атрибут снова станет унаследованным"
                                    onClick={() => {
                                        commit((d) => { revertAttributeToParent(d, ownerId, attribute.id); });
                                        onReverted?.();
                                        toast.success('Локальное переопределение снято');
                                    }}
                                >↺ Вернуть наследование</button>
                            </div>
                        )}
                    >
                        {isInherited ? (
                            <div className="ent-diff">
                                <div className="ent-diff__note">
                                    Значения ниже приходят из родителя и применяются к объектам этой сущности автоматически.
                                </div>
                                <div className="ent-diff__row ent-diff__row--head">
                                    <span className="ent-diff__field">Поле</span>
                                    <span className="ent-diff__val">Значение родителя</span>
                                </div>
                                {([
                                    ['Тип данных', attribute.dataType],
                                    ['Название', attribute.name ?? '—'],
                                    ['Описание', attribute.description ?? '—'],
                                    ['Ограничения', constraintsFmt(attribute.constraints)],
                                    ['Только чтение', attribute.readonly ? 'да' : '—'],
                                    ...(attribute.item ? [['Элемент массива', attribute.item.dataType]] : []),
                                    ...(attribute.entity ? [['Связанная сущность', attribute.entity]] : []),
                                    ...(attribute.template ? [['Шаблон ID', attribute.template]] : []),
                                ] as Array<[string, string]>).map(([label, value]) => (
                                    <div key={label} className="ent-diff__row">
                                        <span className="ent-diff__field">{label}</span>
                                        <span className="ent-diff__val ent-diff__val--parent">{value}</span>
                                    </div>
                                ))}
                            </div>
                        ) : driftFields.length === 0 ? (
                            <div className="ent-diff__note ent-diff__note--ok">
                                ✓ Локальная копия полностью совпадает с текущей версией родителя.
                                Расхождений нет — можно вернуть наследование без потери настроек.
                            </div>
                        ) : (
                            <div className="ent-diff">
                                <div className="ent-diff__note">
                                    Родитель отличается от локальной копии по {driftFields.length} полям.
                                    Подтяните нужные поля по отдельности или все сразу.
                                </div>
                                <div className="ent-diff__row ent-diff__row--head">
                                    <span className="ent-diff__field">Поле</span>
                                    <span className="ent-diff__val">Своё значение</span>
                                    <span className="ent-diff__val">У родителя</span>
                                    <span className="ent-diff__act" />
                                </div>
                                {driftFields.map((f) => (
                                    <div key={f.key} className={cx('ent-diff__row', `ent-diff__row--${f.state}`)}>
                                        <span className="ent-diff__field">
                                            {f.label}
                                            <span className="ent-diff__state">{diffStateLabel(f.state)}</span>
                                        </span>
                                        <span className="ent-diff__val ent-diff__val--own" title={f.ownText}>{f.ownText}</span>
                                        <span className="ent-diff__val ent-diff__val--parent" title={f.parentText}>{f.parentText}</span>
                                        <span className="ent-diff__act">
                                            <button
                                                className="ent-iconbtn"
                                                title={`Подтянуть «${f.label}» из родителя`}
                                                onClick={() => {
                                                    commit((d) => { pullAttributeFields(d, ownerId, attribute.id, parent.attr, [f.key]); });
                                                    toast.success(`Поле «${f.label}» подтянуто`);
                                                }}
                                            >↓</button>
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </FormSection>
                )}
                {tab === 'yaml' && (
                    <YamlView
                        fill
                        code={yamlSnippet}
                        title={`Атрибут ${attribute.id}`}
                        filename={`${ownerId}.${attribute.id}.yaml`}
                        emptyHint={isInherited
                            ? `Атрибут унаследован${inheritedFrom ? ` от ${inheritedFrom}` : ''} — его описание находится в схеме источника.`
                            : 'Атрибут ещё не записан в документ схемы.'}
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                )}
            </div>

            {!isInherited && (
                <footer className="ent-inspector__foot">
                    <button
                        className="ent-iconbtn"
                        title="Дублировать атрибут (Ctrl+D)"
                        onClick={() => {
                            let nid: string | null = null;
                            commit((d) => { nid = duplicateAttribute(d, ownerType, ownerId, attribute.id); });
                            if (nid) select(`${ownerType}:${ownerId}/attribute:${nid}`);
                        }}
                    >⧉</button>
                    <button
                        className="ent-iconbtn ent-iconbtn--danger"
                        title="Удалить атрибут"
                        onClick={() => {
                            commit((d) => deleteAttribute(d, ownerType, ownerId, attribute.id));
                            select(`${ownerType}:${ownerId}`);
                            toast.success(`Атрибут «${attribute.id}» удалён`, 'Отмена — Ctrl+Z.');
                        }}
                    >×</button>
                    <span className="ent-inspector__foot-spacer" />
                    <span className="ent-inspector__foot-hint"><Kbd>Enter</Kbd> применить · <Kbd>Esc</Kbd> откат</span>
                </footer>
            )}

            <ConfirmDialog
                open={!!pendingType}
                title={`Сменить тип на «${pendingType}»?`}
                description={
                    <div className="ent">
                        <p>
                            Настройки текущего типа (ссылка на сущность, элементы массива, шаблон идентификатора,
                            расчёт) и несовместимые ограничения будут удалены.
                        </p>
                        <p className="ent-hint">Отменить можно через ↶ (Ctrl+Z).</p>
                    </div>
                }
                confirmLabel="Сменить тип"
                onCancel={() => setPendingType(null)}
                onConfirm={() => {
                    if (pendingType) commit((d) => changeAttributeType(d, ownerType, ownerId, attribute.id, pendingType));
                    setPendingType(null);
                    setTab('main');
                }}
            />
        </div>
    );
};

// ============ Identifier ============
const IdentifierSection: FC<{
    ownerType: 'entity' | 'linkage';
    ownerId: string;
    attribute: AttributeSchema;
    setField: (path: readonly (string | number)[], value: unknown) => void;
}> = ({ ownerType, ownerId, attribute, setField }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const isSequenced = !!attribute.sequence;
    const template = attribute.template ?? '';
    const segments = attribute.segment ?? [];
    const rules = attribute.prefixRules ?? [];
    const presentLiterals = LITERALS.filter((l) => template.includes(l) && l !== '{@inc}');

    const ruleDrag = useRowDrag(
        (from, to) => commit((d) => movePrefixRule(d, ownerType, ownerId, attribute.id, from, to)),
        true,
    );

    const ownerAttrs = useMemo(() => (ownerType === 'entity'
        ? schema.entities.find((e) => e.id === ownerId)?.attributes ?? []
        : schema.linkages.find((l) => l.id === ownerId)?.attributes ?? []), [schema, ownerType, ownerId]);

    const sourceAttrs = (entityRef: string): Array<{ id: string; name?: string }> => {
        if (!entityRef) return [];
        const localId = entityRef.split('/').pop() ?? entityRef;
        const local = schema.entities.find((e) => e.id.toLowerCase() === localId.toLowerCase());
        if (local) return local.attributes;
        const fromModel = modelIndex.entitiesByFqid[entityRef.toLowerCase()] as any;
        return fromModel?.attributes ?? [];
    };

    const appendLiteral = (lit: string) => {
        if (template.includes(lit)) return;
        setField(['template'], template ? `${template}-${lit}` : lit);
    };

    const toggleSegment = (lit: string, on: boolean) => {
        const normalized = lit.replace(/[{}@]/g, '');
        const order = ['prefix', 'YYYY', 'YY', 'MM', 'DD'];
        const next = on
            ? [...segments, normalized].sort((a, b) => order.indexOf(a) - order.indexOf(b))
            : segments.filter((s) => s !== normalized);
        commit((d) => setSegment(d, ownerType, ownerId, attribute.id, next));
    };

    const preview = (() => {
        if (isSequenced) return attribute.incrementTemplate ? '0001' : '1';
        if (!template) return '—';
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        return template
            .replace('{@YYYY}', String(now.getFullYear()))
            .replace('{@YY}', String(now.getFullYear()).slice(-2))
            .replace('{@MM}', pad(now.getMonth() + 1))
            .replace('{@DD}', pad(now.getDate()))
            .replace('{@prefix}', attribute.defaultPrefix || 'PREFIX')
            .replace('{@inc}', attribute.incrementTemplate
                ? '1'.padStart(attribute.incrementTemplate.length, '0')
                : '1');
    })();

    return (
        <>
            <FormSection title="Способ нумерации">
                <div className="ent-seg ent-seg--wide">
                    <button
                        type="button"
                        className={cx('ent-seg__btn', isSequenced && 'ent-seg__btn--on')}
                        title="Единый счётчик из последовательности (sequence)"
                        onClick={() => {
                            if (isSequenced) return;
                            const existing = schema.sequences[0]?.id;
                            if (existing) {
                                setField(['sequence'], existing);
                                return;
                            }
                            // Последовательностей нет — создаём первую, иначе переключение невозможно.
                            const newId = suggestId(`${ownerId}Sequence`, 'pascal', new Set(), 'Sequence');
                            commit((d) => {
                                addSequence(d, { id: newId, startFrom: 1 });
                                updateAttributePath(d, ownerType, ownerId, attribute.id, ['sequence'], newId);
                            });
                            toast.success(`Создана последовательность «${newId}»`, 'Настройте её в секции «Последовательности».');
                        }}
                    >Несегментированный</button>
                    <button
                        type="button"
                        className={cx('ent-seg__btn', !isSequenced && 'ent-seg__btn--on')}
                        title="Шаблон с сегментами ({@prefix}, {@YYYY}, {@MM}, {@DD})"
                        onClick={() => {
                            if (!isSequenced) return;
                            setField(['sequence'], undefined);
                        }}
                    >Сегментированный</button>
                </div>

                {isSequenced ? (
                    <Field
                        label="Последовательность"
                        hint="Единый счётчик чисел для всех объектов сущности."
                        actions={attribute.sequence && (!attribute.sequence.includes('/')
                            || attribute.sequence.split('/')[0].toLowerCase() === schema.metadata.id.toLowerCase()) ? (
                            <button
                                className="ent-btn ent-btn--ghost ent-btn--sm"
                                title="Открыть последовательность в её секции"
                                onClick={() => {
                                    const ref = attribute.sequence!;
                                    const local = ref.includes('/') ? ref.split('/').slice(1).join('/') : ref;
                                    select(`sequence:${local}`);
                                    setActiveTab('sequences');
                                }}
                            >Открыть →</button>
                        ) : undefined}
                    >
                        <SequenceSelect
                            value={attribute.sequence ?? null}
                            onChange={(id) => setField(['sequence'], id ?? undefined)}
                        />
                    </Field>
                ) : (
                    <>
                        <Field label="Шаблон" hint="Обязателен {@inc}. Разделители: - _ / \">
                            <InlineText
                                mono
                                value={template}
                                onCommit={(v) => setField(['template'], v)}
                                placeholder="{@prefix}-{@YY}-{@MM}-{@inc}"
                            />
                        </Field>
                        <div className="ent-chips" style={{ marginTop: 8 }}>
                            {LITERALS.map((lit) => (
                                <button
                                    key={lit}
                                    type="button"
                                    className={cx('ent-chip', 'ent-chip--click', template.includes(lit) && 'ent-chip--accent')}
                                    onClick={() => appendLiteral(lit)}
                                >{lit}</button>
                            ))}
                        </div>
                    </>
                )}

                <div className="ent-grid" style={{ marginTop: 12 }}>
                    {!isSequenced && template.includes('{@prefix}') && (
                        <Field label="Префикс по умолчанию">
                            <InlineText value={attribute.defaultPrefix ?? ''} onCommit={(v) => setField(['defaultPrefix'], v)} placeholder="INC" />
                        </Field>
                    )}
                    <Field
                        label="Цифр в инкременте"
                        hint="От 2 до 10 нулей. Пусто — без ведущих нулей."
                    >
                        <InlineText
                            mono
                            value={attribute.incrementTemplate ?? ''}
                            validate={(v) => (v && !/^0{2,10}$/.test(v) ? 'От 2 до 10 нулей' : null)}
                            onCommit={(v) => setField(['incrementTemplate'], v)}
                            placeholder="0000"
                        />
                    </Field>
                </div>

                <div className="ent-labelpreview" style={{ marginTop: 10 }}>
                    Пример идентификатора: <b>{preview}</b>
                </div>
            </FormSection>

            {!isSequenced && presentLiterals.length > 0 && (
                <FormSection title="Сегменты без сброса инкремента">
                    <div className="ent-hint" style={{ marginBottom: 8 }}>
                        Отмеченные сегменты не сбрасывают нумерацию при изменении значения.
                    </div>
                    <div className="ent-chips">
                        {presentLiterals.map((lit) => {
                            const normalized = lit.replace(/[{}@]/g, '');
                            const on = segments.includes(normalized);
                            return (
                                <button
                                    key={lit}
                                    type="button"
                                    className={cx('ent-chip', 'ent-chip--click', on && 'ent-chip--accent')}
                                    onClick={() => toggleSegment(lit, !on)}
                                >{on ? '✓ ' : ''}{lit}</button>
                            );
                        })}
                    </div>
                </FormSection>
            )}

            {!isSequenced && template.includes('{@prefix}') && (
                <FormSection
                    title="Правила подстановки префикса"
                    extra={(
                        <button
                            className="ent-btn ent-btn--sm"
                            onClick={() => commit((d) => addPrefixRule(d, ownerType, ownerId, attribute.id))}
                        >+ Правило</button>
                    )}
                >
                    {rules.length === 0 && (
                        <div className="ent-hint">
                            Правила проверяются сверху вниз. Если ни одно не сработает — используется префикс по умолчанию.
                        </div>
                    )}
                    {rules.map((r, i) => {
                        const srcAttrs = sourceAttrs(r.source.entity);
                        return (
                            <div
                                key={`${r.id}-${i}`}
                                className={cx('ent-constraint', ruleDrag.rowClass(i))}
                                {...ruleDrag.row(i)}
                            >
                                <div className="ent-constraint__head">
                                    <span {...ruleDrag.handle(i)}>⋮⋮</span>
                                    <span className="ent-constraint__kind">{r.id}</span>
                                    <div className="ent-toolbar__spacer" />
                                    <button
                                        className="ent-iconbtn ent-iconbtn--danger"
                                        onClick={() => commit((d) => removePrefixRule(d, ownerType, ownerId, attribute.id, i))}
                                    >×</button>
                                </div>
                                <div className="ent-grid ent-grid--1">
                                    <Field label="Атрибут текущей сущности">
                                        <select
                                            className="ent-select"
                                            value={r.attribute}
                                            onChange={(e) => commit((d) => updatePrefixRuleField(d, ownerType, ownerId, attribute.id, i, ['attribute'], e.target.value))}
                                        >
                                            <option value="">— выберите —</option>
                                            {ownerAttrs.map((a) => <option key={a.id} value={a.id}>{a.name || a.id}</option>)}
                                        </select>
                                    </Field>
                                    <Field label="Сущность-справочник">
                                        <EntitySelect
                                            value={r.source.entity || null}
                                            onChange={(fqid) => commit((d) => updatePrefixRuleField(d, ownerType, ownerId, attribute.id, i, ['source', 'entity'], fqid ?? ''))}
                                        />
                                    </Field>
                                    <Field label="Атрибут сравнения (key)">
                                        <select
                                            className="ent-select"
                                            value={r.source.key}
                                            onChange={(e) => commit((d) => updatePrefixRuleField(d, ownerType, ownerId, attribute.id, i, ['source', 'key'], e.target.value))}
                                        >
                                            <option value="">— выберите —</option>
                                            {srcAttrs.map((a) => <option key={a.id} value={a.id}>{a.name || a.id}</option>)}
                                        </select>
                                    </Field>
                                    <Field label="Атрибут-префикс (value)">
                                        <select
                                            className="ent-select"
                                            value={r.source.value}
                                            onChange={(e) => commit((d) => updatePrefixRuleField(d, ownerType, ownerId, attribute.id, i, ['source', 'value'], e.target.value))}
                                        >
                                            <option value="">— выберите —</option>
                                            {srcAttrs.map((a) => <option key={a.id} value={a.id}>{a.name || a.id}</option>)}
                                        </select>
                                    </Field>
                                </div>
                            </div>
                        );
                    })}
                </FormSection>
            )}
        </>
    );
};
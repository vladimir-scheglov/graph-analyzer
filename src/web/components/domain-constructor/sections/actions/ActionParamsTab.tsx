import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import {
    cx, EmptyState, Field, FormSection, InlineText, IssueList, Segmented, Switch,
} from '../entities/ui';
import {
    ACTION_GROUPS, ACTION_TYPES, attributeOptions, BULK_OPERATIONS, cardOptions,
    CONTEXT_MODES, entityOptions, GRAPH_GROUP_MODES, GRAPH_VIEW_MODES, joinOptions, linkageOptions,
    MODAL_OPERATIONS, OPEN_TARGETS, PAGE_OPERATIONS, sideRequirement, TREE_BULK_OPERATIONS,
    typeMeta, validateAction, viewOptions, widgetOptions, workflowStatusOptions,
    type ActionIssue, type ActionType,
} from './action-model';
import {
    changeActionType, setBoardsFromGraph, setContextMode, updateActionField,
    updateActionPath, updateBoardsName, updateGraphParam,
} from './actions-handlers';
import {
    BulkSettingsEditor, ContextPicker, HooksEditor, ParamsEditor, RefPicker, Row,
    UseEditor, ValuesEditor,
} from './ActionEditors';

interface Props {
    actionId: string;
    raw: Record<string, unknown>;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export const ActionParamsTab: FC<Props> = ({ actionId, raw }) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const commit = useEditorStore((s) => s.commit);
    const [pendingType, setPendingType] = useState<ActionType | null>(null);

    const type = (raw.type ?? '') as ActionType;
    const meta = typeMeta(type);
    const entity = str(raw.entity);
    const issues = useMemo(() => validateAction(schema, modelIndex, raw), [schema, modelIndex, raw]);
    const byField = useMemo(() => {
        const m = new Map<string, ActionIssue[]>();
        for (const i of issues) {
            if (!i.field) continue;
            const a = m.get(i.field);
            if (a) a.push(i); else m.set(i.field, [i]);
        }
        return m;
    }, [issues]);

    const set = (field: string, value: unknown) => commit((d) => updateActionField(d, actionId, field, value));
    const setPath = (path: readonly (string | number)[], value: unknown) =>
        commit((d) => updateActionPath(d, actionId, path, value));

    const err = (field: string) => byField.get(field)?.find((i) => i.severity === 'error')?.message;
    const FieldErr: FC<{ field: string }> = ({ field }) => {
        const m = err(field);
        return m ? <div className="ent-error">{m}</div> : null;
    };

    const entities = useMemo(
        () => (meta.needsEntity ? [] : []), [meta.needsEntity],
    );
    void entities;

    const entityOpts = useMemo(() => entityOptions(schema, modelIndex), [schema, modelIndex]);

    const listView = (schema.views as any[]).find((v) => v.id === str(raw.view));
    const listEntity = str(listView?.source?.entity) || entity;

    const contextMode: 'none' | 'attribute' | 'linkage' | 'join' =
        raw.attribute ? 'attribute' : raw.linkage ? 'linkage' : raw.join ? 'join' : 'none';
    const sideReq = sideRequirement(schema, modelIndex, str(raw.linkage));

    const typeGroups = useMemo(() => ACTION_GROUPS.filter((g) => g.value !== 'all'), []);

    return (
        <div className="act-params">
            {issues.length > 0 && <IssueList issues={issues.map((i) => ({ severity: i.severity, message: i.message }))} />}

            <FormSection title="Тип действия" icon={meta.glyph} hint={meta.details}>
                <div className="act-typegrid">
                    {typeGroups.map((g) => (
                        <div key={g.value} className="act-typegrid__group">
                            <div className="ent-label">{g.glyph} {g.label}</div>
                            <div className="act-typegrid__items">
                                {ACTION_TYPES.filter((t) => t.group === g.value).map((t) => (
                                    <button
                                        key={t.value}
                                        type="button"
                                        className={cx('act-typebtn', t.value === type && 'act-typebtn--on')}
                                        style={{ ['--t-hue' as never]: `var(${t.hue})` }}
                                        title={`${t.label} — ${t.hint}`}
                                        onClick={() => { if (t.value !== type) setPendingType(t.value); }}
                                    >
                                        <span className="act-typebtn__glyph">{t.glyph}</span>
                                        <span className="act-typebtn__label">{t.short}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
                <FieldErr field="type" />
            </FormSection>

            <FormSection title="Основное" icon="◈">
                <div className="ent-grid ent-grid--1">
                    <Field label="Описание" help="Видно только в схеме домена, в интерфейс не выводится.">
                        <InlineText
                            multiline
                            value={str(raw.description)}
                            placeholder="Назначение действия"
                            onCommit={(v) => set('description', v || undefined)}
                        />
                    </Field>
                </div>
                {meta.needsEntity && (
                    <Field
                        label="Сущность"
                        help="Действие выполняется над объектом этой сущности. Доступны сущности текущего домена и опубликованные сущности других доменов."
                    >
                        <RefPicker
                            value={entity}
                            options={entityOpts}
                            glyph="◈"
                            placeholder="Сущность действия"
                            invalid={!!err('entity')}
                            onChange={(v) => set('entity', v || undefined)}
                        />
                        <FieldErr field="entity" />
                    </Field>
                )}
                {!meta.needsEntity && entity && (
                    <div className="ent-banner">
                        Тип «{meta.label}» не использует поле entity — оно будет удалено при смене типа.
                    </div>
                )}
            </FormSection>

            {/* ---------- Открытие карточек ---------- */}
            {(type === 'open_panel' || type === 'open_modal' || type === 'open_page') && (
                <FormSection
                    title={type === 'open_panel' ? 'Панель объекта' : type === 'open_modal' ? 'Модальное окно' : 'Полноэкранная карточка'}
                    icon={meta.glyph}
                    hint="Доступны карточки текущей сущности и её родителей по цепочке наследования."
                >
                    <Field
                        label={type === 'open_panel' ? 'Панель (panel)' : type === 'open_modal' ? 'Окно (modal)' : 'Карточка (page)'}
                    >
                        <RefPicker
                            value={str(type === 'open_page' ? raw.pageView : type === 'open_modal' ? raw.modal : raw.panel)}
                            options={cardOptions(schema, modelIndex, entity, type === 'open_panel' ? 'panel' : type === 'open_modal' ? 'modal' : 'page')}
                            glyph={meta.glyph}
                            placeholder="Карточка сущности"
                            emptyHint={entity ? 'У сущности и её родителей нет таких карточек' : 'Сначала выберите сущность'}
                            invalid={!!err(type === 'open_page' ? 'pageView' : type === 'open_modal' ? 'modal' : 'panel')}
                            onChange={(v) => set(type === 'open_page' ? 'pageView' : type === 'open_modal' ? 'modal' : 'panel', v || undefined)}
                        />
                        <FieldErr field={type === 'open_page' ? 'pageView' : type === 'open_modal' ? 'modal' : 'panel'} />
                    </Field>
                    {type === 'open_modal' && (
                        <Row label="Операция">
                            <Segmented
                                active={str(raw.operation) || 'create'}
                                onChange={(k) => set('operation', k)}
                                tabs={MODAL_OPERATIONS.map((o) => ({ key: o.value, label: o.label }))}
                            />
                        </Row>
                    )}
                    {type === 'open_page' && (
                        <Row label="Операция">
                            <Segmented
                                active={str(raw.operation) || 'view'}
                                onChange={(k) => set('operation', k)}
                                tabs={PAGE_OPERATIONS.map((o) => ({ key: o.value, label: o.label }))}
                            />
                        </Row>
                    )}
                    {type === 'open_modal' && str(raw.operation) === 'create' && (
                        <div className="ent-hint">
                            В форме создания должны быть виджеты всех обязательных атрибутов сущности — иначе публикация будет отклонена.
                        </div>
                    )}
                </FormSection>
            )}

            {/* ---------- Открытие представлений ---------- */}
            {(type === 'open_list' || type === 'open_tree' || type === 'open_view') && (
                <FormSection
                    title="Представление"
                    icon={meta.glyph}
                    hint={type === 'open_tree'
                        ? 'Допустимы только древовидные представления варианта merged.'
                        : type === 'open_view'
                            ? 'Список или дерево открывается без фильтра по текущему объекту.'
                            : 'Список открывается с фильтром по контексту текущего объекта.'}
                >
                    <Field label="Представление">
                        <RefPicker
                            value={str(raw.view)}
                            options={viewOptions(
                                schema, modelIndex,
                                type === 'open_list' ? ['list'] : type === 'open_tree' ? ['tree'] : ['list', 'tree'],
                                type === 'open_tree',
                            )}
                            glyph={meta.glyph}
                            placeholder="Представление"
                            invalid={!!err('view')}
                            onChange={(v) => set('view', v || undefined)}
                        />
                        <FieldErr field="view" />
                    </Field>
                    <Row label="Где открыть">
                        <Segmented
                            active={str(raw.page) || 'current'}
                            onChange={(k) => set('page', k === 'current' ? undefined : k)}
                            tabs={OPEN_TARGETS.map((o) => ({ key: o.value, label: o.label }))}
                        />
                    </Row>
                    {(type === 'open_list' || type === 'open_tree') && (
                        <Row label="Контекст" hint="contextPin запрещает пользователю снимать фильтр по текущему объекту">
                            <Switch
                                small
                                checked={raw.contextPin === true}
                                onChange={(v) => set('contextPin', v ? true : undefined)}
                                label="Запретить удалять контекст"
                            />
                        </Row>
                    )}
                </FormSection>
            )}

            {type === 'open_list' && (
                <FormSection
                    title="Контекст фильтрации"
                    icon="⌖"
                    hint="Ровно один способ: атрибут-ссылка, связь или звено транзитивной цепочки."
                >
                    <ContextPicker mode={contextMode} onChange={(m) => commit((d) => setContextMode(d, actionId, m))} />

                    {contextMode === 'attribute' && (
                        <Field label="Атрибут-ссылка" help="Атрибут типа Reference сущности списка. Список фильтруется по его значению.">
                            <RefPicker
                                value={str(raw.attribute)}
                                options={attributeOptions(schema, modelIndex, listEntity, (a) => a.dataType === 'Reference')}
                                glyph="→"
                                placeholder="Атрибут типа Reference"
                                emptyHint="У сущности списка нет атрибутов-ссылок"
                                invalid={!!err('attribute')}
                                onChange={(v) => set('attribute', v || undefined)}
                            />
                            <FieldErr field="attribute" />
                        </Field>
                    )}

                    {contextMode === 'linkage' && (
                        <>
                            <Field label="Связь">
                                <RefPicker
                                    value={str(raw.linkage)}
                                    options={linkageOptions(schema, modelIndex, listEntity || undefined)}
                                    glyph="⇄"
                                    placeholder="Связь сущности списка"
                                    invalid={!!err('linkage')}
                                    onChange={(v) => {
                                        set('linkage', v || undefined);
                                        const req = sideRequirement(schema, modelIndex, v);
                                        if (req === 'forbidden') set('side', undefined);
                                        if (req === 'required' && raw.side !== 1 && raw.side !== 2) set('side', 2);
                                    }}
                                />
                                <FieldErr field="linkage" />
                            </Field>
                            {sideReq !== 'forbidden' && (
                                <Row label="Сторона связи" hint="Обязательна для симметричных направленных и внешних связей">
                                    <Segmented
                                        active={raw.side === 1 || raw.side === 2 ? String(raw.side) : 'none'}
                                        onChange={(k) => set('side', k === 'none' ? undefined : Number(k))}
                                        tabs={[
                                            { key: 'none', label: 'Не задана' },
                                            { key: '1', label: 'Сторона 1' },
                                            { key: '2', label: 'Сторона 2' },
                                        ]}
                                    />
                                </Row>
                            )}
                            <FieldErr field="side" />
                        </>
                    )}

                    {contextMode === 'join' && (
                        <>
                            <Field label="Звено транзитивной связи" help="Звенья дерева транзитивных связей сущности списка.">
                                <RefPicker
                                    value={str(raw.join)}
                                    options={joinOptions(schema, listEntity)}
                                    glyph="↳"
                                    placeholder="Звено цепочки"
                                    emptyHint="У сущности списка нет дерева транзитивных связей"
                                    invalid={!!err('join')}
                                    onChange={(v) => set('join', v || undefined)}
                                />
                                <FieldErr field="join" />
                            </Field>
                            <Field label="Виджет группировки" help="widgetId нужен, чтобы из таблицы виджета группировки открывался список с контекстом.">
                                <RefPicker
                                    value={str(raw.widgetId)}
                                    options={widgetOptions(schema, modelIndex, entity || listEntity, ['linked_objects_groups'])}
                                    glyph="▦"
                                    placeholder="Виджет linked_objects_groups"
                                    emptyHint="Нет виджетов группировки связанных объектов"
                                    invalid={!!err('widgetId')}
                                    onChange={(v) => set('widgetId', v || undefined)}
                                />
                                <FieldErr field="widgetId" />
                            </Field>
                        </>
                    )}
                </FormSection>
            )}

            {/* ---------- Граф и доски ---------- */}
            {type === 'open_graph_view' && (
                <FormSection title="Настройки графа" icon="◉" hint="Вид визуализации и группировки при открытии диаграммы связей.">
                    <Row label="Визуализация">
                        <Segmented
                            active={str((raw.graphParams as any)?.defaultViewMode) || 'cola'}
                            onChange={(k) => commit((d) => updateGraphParam(d, actionId, 'defaultViewMode', k === 'cola' ? undefined : k))}
                            tabs={GRAPH_VIEW_MODES.map((m) => ({ key: m.value, label: m.label }))}
                        />
                    </Row>
                    <Row label="Группировка">
                        <Segmented
                            active={str((raw.graphParams as any)?.defaultGroupMode) || 'none'}
                            onChange={(k) => commit((d) => updateGraphParam(d, actionId, 'defaultGroupMode', k === 'none' ? undefined : k))}
                            tabs={[{ key: 'none', label: 'Не задана' }, ...GRAPH_GROUP_MODES.map((m) => ({ key: m.value, label: m.label }))]}
                        />
                    </Row>
                    <Row label="Панель группировки">
                        <Switch
                            small
                            checked={(raw.graphParams as any)?.showGroupParams !== false}
                            onChange={(v) => commit((d) => updateGraphParam(d, actionId, 'showGroupParams', v ? undefined : false))}
                            label="Показывать настройки группировки"
                        />
                    </Row>
                    <FieldErr field="graphParams" />
                    <Row label="Переход в Доски">
                        <Switch
                            small
                            checked={(raw.openBoardsFromGraph as any)?.openBoards === true}
                            onChange={(v) => commit((d) => setBoardsFromGraph(d, actionId, v, 'Открыть доски'))}
                            label="Кнопка открытия режима Досок"
                        />
                    </Row>
                    {(raw.openBoardsFromGraph as any)?.openBoards === true && (
                        <Field label="Название кнопки">
                            <InlineText
                                value={str((raw.openBoardsFromGraph as any)?.name)}
                                placeholder="Открыть доски"
                                onCommit={(v) => commit((d) => updateBoardsName(d, actionId, v))}
                            />
                            <FieldErr field="openBoardsFromGraph" />
                        </Field>
                    )}
                </FormSection>
            )}

            {/* ---------- Внешний виджет ---------- */}
            {type === 'open_external_widget_modal' && (
                <FormSection title="Внешний виджет" icon="⬚" hint="Виджет регистрируется через API. Параметры передаются ему без изменений.">
                    <Field label="Идентификатор виджета (params.widget)">
                        <InlineText
                            mono
                            value={str((raw.params as any)?.widget)}
                            placeholder="external:mitre"
                            onCommit={(v) => setPath(['params', 'widget'], v || undefined)}
                        />
                        <FieldErr field="params" />
                    </Field>
                    <div className="ent-label" style={{ marginTop: 12, marginBottom: 6 }}>Дополнительные параметры</div>
                    <ParamsEditor actionId={actionId} params={(raw.params as Record<string, unknown>) ?? {}} />
                </FormSection>
            )}

            {/* ---------- Workflow ---------- */}
            {type === 'workflow' && (
                <FormSection title="Переключение статуса" icon="⇉" hint="Атрибут типа Рабочий процесс и целевой статус перехода.">
                    <Field label="Атрибут рабочего процесса">
                        <RefPicker
                            value={str(raw.attribute)}
                            options={attributeOptions(schema, modelIndex, entity, (a) => {
                                const dt = schema.dataTypes.find((d) => d.id.toLowerCase() === a.dataType.toLowerCase());
                                return dt?.kind === 'Workflow';
                            })}
                            glyph="⇉"
                            placeholder="Атрибут типа Workflow"
                            emptyHint="У сущности нет атрибутов типа Рабочий процесс"
                            invalid={!!err('attribute')}
                            onChange={(v) => {
                                set('attribute', v || undefined);
                                setPath(['transition', 'to'], undefined);
                            }}
                        />
                        <FieldErr field="attribute" />
                    </Field>
                    <Field label="Целевой статус">
                        <RefPicker
                            value={str((raw.transition as any)?.to)}
                            options={workflowStatusOptions(schema, modelIndex, entity, str(raw.attribute))}
                            glyph="◉"
                            placeholder="Статус рабочего процесса"
                            emptyHint="Сначала выберите атрибут"
                            invalid={!!err('transition')}
                            onChange={(v) => setPath(['transition', 'to'], v || undefined)}
                        />
                        <FieldErr field="transition" />
                    </Field>
                </FormSection>
            )}

            {/* ---------- set_attribute_value ---------- */}
            {type === 'set_attribute_value' && (
                <FormSection
                    title="Устанавливаемые значения"
                    icon="◐"
                    hint="Только атрибуты типа Булево. Действие можно вызывать при открытии карточки и при сохранении формы."
                    extra={<span className="ent-pill ent-pill--accent">{arr(raw.values).length}</span>}
                >
                    <ValuesEditor actionId={actionId} entity={entity} values={arr(raw.values)} />
                    <FieldErr field="values" />
                </FormSection>
            )}

            {/* ---------- bulk ---------- */}
            {type === 'bulk' && (
                <FormSection title="Массовая операция" icon="⋮≡" hint="Операция над выбранными объектами списочного представления.">
                    <Row label="Операция">
                        <Segmented
                            className="ent-seg--wide"
                            active={str(raw.operation) || 'remove'}
                            onChange={(k) => set('operation', k)}
                            tabs={BULK_OPERATIONS.map((o) => ({ key: o.value, label: o.label, title: o.hint }))}
                        />
                    </Row>
                    <FieldErr field="operation" />

                    {str(raw.operation) === 'edit_attribute' && (
                        <>
                            <Field label="Атрибут" help="Булево или Рабочий процесс — эти типы можно менять массово одним действием.">
                                <RefPicker
                                    value={str(raw.attribute)}
                                    options={attributeOptions(schema, modelIndex, entity, (a) => {
                                        if (a.system) return false;
                                        if (a.dataType === 'Bool') return true;
                                        return !!schema.dataTypes.find((d) => d.id.toLowerCase() === a.dataType.toLowerCase() && d.kind === 'Workflow');
                                    })}
                                    glyph="◐"
                                    placeholder="Атрибут для массового изменения"
                                    invalid={!!err('attribute')}
                                    onChange={(v) => set('attribute', v || undefined)}
                                />
                                <FieldErr field="attribute" />
                            </Field>
                            <div className="ent-grid">
                                <Field label="Текст для true">
                                    <InlineText
                                        value={str((raw.control as any)?.trueText)}
                                        placeholder="Да"
                                        onCommit={(v) => setPath(['control', 'trueText'], v || undefined)}
                                    />
                                </Field>
                                <Field label="Текст для false">
                                    <InlineText
                                        value={str((raw.control as any)?.falseText)}
                                        placeholder="Нет"
                                        onCommit={(v) => setPath(['control', 'falseText'], v || undefined)}
                                    />
                                </Field>
                            </div>
                        </>
                    )}

                    {str(raw.operation) === 'edit' && (
                        <>
                            <UseEditor
                                actionId={actionId}
                                path={[]}
                                kind="attributes"
                                raw={raw.attributes}
                                options={attributeOptions(schema, modelIndex, entity, (a) => !a.system && a.dataType !== 'RQL')}
                                title="Атрибуты для редактирования"
                                glyph="▦"
                                emptyHint="Нет атрибутов, доступных для массового редактирования"
                            />
                            <UseEditor
                                actionId={actionId}
                                path={[]}
                                kind="linkages"
                                raw={raw.linkages}
                                options={widgetOptions(schema, modelIndex, entity, ['linkage'])}
                                title="Виджеты связей"
                                glyph="⇄"
                                emptyHint="У сущности нет виджетов связей"
                            />
                            <FieldErr field="attributes" />
                            <FieldErr field="linkages" />
                            <div className="ent-hint">
                                В массовом редактировании связей не поддерживаются связи 1–1 и сторона 1 связей 1–N.
                            </div>
                        </>
                    )}

                    {(str(raw.operation) === 'import' || str(raw.operation) === 'export') && (
                        <div className="ent-hint">
                            Дополнительные параметры не требуются — операция использует настройки обмена данными домена (exchangeSettings).
                        </div>
                    )}
                </FormSection>
            )}

            {/* ---------- tree_bulk ---------- */}
            {type === 'tree_bulk' && (
                <FormSection
                    title="Массовая операция в дереве"
                    icon="⌸≡"
                    hint="Настройки задаются отдельно для каждой сущности дерева. Редактируются также объекты дочерних сущностей."
                >
                    <Row label="Операция">
                        <Segmented
                            active={str(raw.operation) || 'remove'}
                            onChange={(k) => set('operation', k)}
                            tabs={TREE_BULK_OPERATIONS.map((o) => ({ key: o.value, label: o.label, title: o.hint }))}
                        />
                    </Row>
                    <FieldErr field="operation" />
                    <BulkSettingsEditor
                        actionId={actionId}
                        entity={entity}
                        operation={str(raw.operation) || 'remove'}
                        settings={arr(raw.bulkSettings)}
                    />
                    <FieldErr field="bulkSettings" />
                </FormSection>
            )}

            {/* ---------- automation ---------- */}
            {type === 'automation' && (
                <FormSection title="Автоматизация" icon="⚙" hint="Контекст объекта, введённые значения и аргументы передаются в автоматизацию.">
                    <Field label="ID автоматизации (UUID)" help="Если не задан, при вызове пользователь выберет автоматизацию из списка.">
                        <InlineText
                            mono
                            value={str((raw.automation as any)?.id)}
                            placeholder="3c521909-cc55-4b0c-b645-f79eb0263296"
                            validate={(v) => (!v || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
                                ? null : 'Формат UUID')}
                            onCommit={(v) => setPath(['automation', 'id'], v || undefined)}
                        />
                        <FieldErr field="automation" />
                    </Field>
                </FormSection>
            )}

            {/* ---------- scenario ---------- */}
            {type === 'scenario' && (
                <>
                    <FormSection title="Сценарий" icon="▶" hint="Уникальное имя сценария или скрипта в рамках текущей экспертизы.">
                        <Field label="Сценарий / скрипт">
                            <InlineText
                                mono
                                value={str(raw.scenario)}
                                placeholder="enrichIoc"
                                onCommit={(v) => set('scenario', v || undefined)}
                            />
                            <FieldErr field="scenario" />
                        </Field>
                        <Field label="Группа воркеров" help="Тег воркеров, на которых выполняется запуск. Пусто — выбор системой.">
                            <InlineText
                                value={str(raw.workerTag)}
                                placeholder="default"
                                onCommit={(v) => set('workerTag', v || undefined)}
                            />
                        </Field>
                    </FormSection>
                    <FormSection
                        title="Хуки выполнения"
                        icon="◷"
                        hint="Уведомления и загрузка артефактов на старте, завершении и ошибке сценария."
                    >
                        <HooksEditor actionId={actionId} hooks={(raw.hooks as Record<string, any>) ?? {}} />
                    </FormSection>
                </>
            )}

            {(type === 'remove' || type === 'open_board_view' || type === 'generate_qr_code' || type === 'copy_entity_link') && (
                <FormSection title="Дополнительных параметров нет" icon={meta.glyph}>
                    <EmptyState
                        icon={meta.glyph}
                        title={meta.label}
                        hint={meta.details}
                    />
                </FormSection>
            )}

            <ConfirmDialog
                open={!!pendingType}
                title={`Сменить тип на «${pendingType ? typeMeta(pendingType).label : ''}»?`}
                confirmLabel="Сменить тип"
                danger={false}
                description={
                    <div className="ent">
                        <p>
                            Поля, специфичные для текущего типа, будут удалены.
                            Сохранятся ID, название, описание и сущность (если она нужна новому типу).
                        </p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingType(null)}
                onConfirm={() => {
                    if (pendingType) {
                        commit((d) => changeActionType(d, actionId, pendingType));
                        toast.success(`Тип изменён на «${typeMeta(pendingType).label}»`);
                    }
                    setPendingType(null);
                }}
            />
        </div>
    );
};
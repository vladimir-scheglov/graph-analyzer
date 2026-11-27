import { useMemo, useRef, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EntitySelect } from '../../ui/EntitySelect';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { toast } from '../../ui/toast';
import type { EntitySchema } from '../../types';
import {
    renameEntity, setEntityGraphColor, updateEntityField, validateEntityId,
} from './entity-handlers';
import { useInheritedAttributes } from './use-inherited-attributes';
import { GRAPH_COLORS, GRAPH_COLOR_HEX, SYSTEM_ATTRIBUTES } from './entity-utils';
import { buildAttributeOptions } from './attribute-options';
import { findEntityUsages } from './entity-usages';
import { isEntityPublished, resolveEntityRef } from './entity-publication';
import { Chip, Field, FormSection, InlineText, Segmented, Switch } from './ui';

export const EntityOverviewTab: FC<{
    entity: EntitySchema;
    onOpenTab?: (tab: string) => void;
}> = ({ entity, onOpenTab }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const isPublished = useEditorStore((s) => s.isPublished);
    const inherited = useInheritedAttributes(entity, modelIndex);
    const labelRef = useRef<HTMLInputElement>(null);

    const [pendingParent, setPendingParent] = useState<{ value: string | null } | null>(null);
    const [pendingRename, setPendingRename] = useState<{ id: string; usages: number } | null>(null);

    const published = isEntityPublished(schema, modelIndex, entity.id, isPublished);
    const set = (field: string, value: unknown) =>
        commit((doc) => updateEntityField(doc, entity.id, field, value));

    const allAttrs = useMemo(() => [
        ...entity.attributes.map((a) => ({ id: a.id, name: a.name, dataType: a.dataType })),
        ...inherited.map((x) => ({ id: x.attr.id, name: x.attr.name, dataType: x.attr.dataType })),
    ], [entity.attributes, inherited]);

    const labelAttrs = useMemo(
        () => [...allAttrs.filter((a) => a.dataType !== 'Reference'),
        ...SYSTEM_ATTRIBUTES.filter((s) => s.dataType !== 'Reference')],
        [allAttrs],
    );
    const options = useMemo(() => buildAttributeOptions(entity, schema, modelIndex), [entity, schema, modelIndex]);
    const requiredCount = entity.attributes.filter((a) =>
        (a.constraints ?? []).some((c) => c.kind === 'required')).length;
    const linkages = schema.linkages.filter((l) => {
        const id = entity.id.toLowerCase();
        return l.side1.split('/').pop()?.toLowerCase() === id || l.side2.split('/').pop()?.toLowerCase() === id;
    });

    const excludeIds = useMemo(() => {
        const out = new Set<string>([entity.id.toLowerCase()]);
        let changed = true;
        while (changed) {
            changed = false;
            for (const e of schema.entities) {
                const parent = e.inherits?.split('/').pop()?.toLowerCase();
                if (parent && out.has(parent) && !out.has(e.id.toLowerCase())) { out.add(e.id.toLowerCase()); changed = true; }
            }
        }
        return [...out];
    }, [entity.id, schema.entities]);

    const parentRef = entity.inherits ? resolveEntityRef(schema, entity.inherits) : null;
    const parentKnown = !!parentRef
        && (schema.entities.some((e) => e.id.toLowerCase() === parentRef.id.toLowerCase())
            || !!modelIndex.entitiesByFqid?.[parentRef.fqid]);

    const validateIdField = (v: string): string | null => {
        if (v === entity.id) return null;
        const err = validateEntityId(v);
        if (err) return err;
        if (schema.entities.some((e) => e.id.toLowerCase() === v.toLowerCase())) return 'Сущность с таким ID уже есть';
        return null;
    };
    const applyRename = (newId: string) => {
        let updated = 0;
        commit((d) => { updated = renameEntity(d, entity.id, newId); });
        select(`entity:${newId}`);
        toast.success(`ID изменён на «${newId}»`, updated > 0 ? `Обновлено ссылок: ${updated}` : undefined);
    };
    const requestRename = (newId: string) => {
        if (newId === entity.id || validateIdField(newId)) return;
        const usages = findEntityUsages(schema, entity.id).length;
        if (usages > 0 || published) setPendingRename({ id: newId, usages });
        else applyRename(newId);
    };

    const applyParent = (v: string | null) => {
        set('inherits', v ?? undefined);
        toast.success(v ? `Родитель: ${v}` : 'Наследование отключено');
    };
    const onParentChange = (v: string | null) => {
        if (published && entity.inherits && v !== entity.inherits) { setPendingParent({ value: v }); return; }
        applyParent(v);
    };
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

    const projection = entity.projection ?? [];
    const searching = entity.searching ?? [];

    const insertLabelToken = (attrId: string) => {
        const token = `{${attrId}}`;
        const input = labelRef.current;
        const currentValue = entity.label ?? '';
        let next: string;
        if (input && document.activeElement === input) {
            const pos = input.selectionStart ?? currentValue.length;
            next = currentValue.slice(0, pos) + token + currentValue.slice(pos);
        } else next = currentValue ? `${currentValue} ${token}` : token;
        set('label', next);
    };
    const labelPreview = (entity.label ?? '').replace(/\{([^}]+)\}/g, (_, id) => {
        const attr = [...allAttrs, ...SYSTEM_ATTRIBUTES].find((a) => a.id === id);
        return attr ? `‹${attr.name || attr.id}›` : `‹?${id}›`;
    });

    const renderPicker = (
        title: string, icon: string, hint: string,
        items: Array<{ attribute: string }>, field: 'projection' | 'searching',
    ) => {
        const used = new Set(items.map((i) => i.attribute));
        const available = options.filter((a) => !used.has(a.value));
        return (
            <FormSection title={title} icon={icon} hint={hint}>
                <div className="ent-chips">
                    {items.map((p) => (
                        <Chip
                            key={p.attribute}
                            tone="accent"
                            onRemove={() => {
                                const next = items.filter((x) => x.attribute !== p.attribute);
                                set(field, next.length ? next : undefined);
                            }}
                        >{p.attribute}</Chip>
                    ))}
                    {items.length === 0 && <span className="ent-hint">Не задано</span>}
                </div>
                {available.length > 0 && (
                    <select
                        className="ent-select ent-select--inline"
                        style={{ marginTop: 10 }}
                        value=""
                        onChange={(e) => { if (e.target.value) set(field, [...items, { attribute: e.target.value }]); }}
                    >
                        <option value="">+ добавить атрибут…</option>
                        {available.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                )}
            </FormSection>
        );
    };

    const identCount = entity.identification?.length ?? 0;
    const reconCount = entity.reconciliation?.length ?? 0;

    return (
        <div className="ent-ov">
            <div className="ent-stats">
                {[
                    { v: entity.attributes.length, l: 'Атрибутов', h: '--ent-blue' },
                    { v: requiredCount, l: 'Обязательных', h: '--ent-danger' },
                    { v: identCount, l: 'Идентификация', h: '--ent-teal' },
                    { v: reconCount, l: 'Реконсиляция', h: '--ent-cyan' },
                    { v: entity.sorting?.length ?? 0, l: 'Сортировка', h: '--ent-violet' },
                    { v: linkages.length, l: 'Связей', h: '--ent-magenta' },
                    { v: inherited.length, l: 'Унаследовано', h: '--ent-green' },
                ].map((s) => (
                    <div key={s.l} className="ent-stat" style={{ ['--stat-hue' as never]: `var(${s.h})` }}>
                        <div className="ent-stat__value">{s.v}</div>
                        <div className="ent-stat__label">{s.l}</div>
                    </div>
                ))}
            </div>

            <FormSection
                title="Паспорт сущности"
                icon="◈"
                hint="Идентификация сущности в схеме домена и её положение в иерархии наследования."
            >
                <div className="ent-ov__grid">
                    <Field
                        label="ID сущности"
                        help={<>
                            Data ID: латиница, цифры и «_», до 30 символов, PascalCase по соглашению.
                            <br /><br />
                            При переименовании автоматически обновляются: наследование, стороны связей,
                            Reference-атрибуты, представления, правила данных, действия и колонки таблиц.
                            Ссылки из других доменов и внутри RQL правятся вручную.
                        </>}
                    >
                        <InlineText mono value={entity.id} validate={validateIdField} onCommit={requestRename} />
                    </Field>

                    <Field label="Название">
                        <InlineText value={entity.name ?? ''} onCommit={(v) => set('name', v)} placeholder="Отображаемое имя" />
                    </Field>

                    <Field label="Вид сущности" help="regular — обычная; abstract — только для наследования; static — справочник с фиксированным набором объектов.">
                        <Segmented
                            className="ent-seg--wide"
                            active={entity.kind ?? 'regular'}
                            onChange={(k) => set('kind', k === 'regular' ? undefined : k)}
                            tabs={[
                                { key: 'regular', label: 'Обычная', title: 'regular' },
                                { key: 'abstract', label: 'Абстрактная', title: 'abstract' },
                                { key: 'static', label: 'Статическая', title: 'static' },
                            ]}
                        />
                    </Field>

                    <Field
                        label="Родитель"
                        help="Атрибуты, правила и интерфейсы родителя становятся доступны как унаследованные. Смена родителя у опубликованной сущности отключает данные прежнего родителя."
                        actions={parentRef && (
                            <button type="button" className="ent-linkbtn" onClick={openParent}>
                                {parentRef.local ? 'Открыть →' : 'Другой домен ↗'}
                            </button>
                        )}
                    >
                        <EntitySelect
                            value={entity.inherits ?? null}
                            onChange={onParentChange}
                            placeholder="— нет —"
                            excludeIds={excludeIds}
                        />
                        {parentRef && (
                            <div className="ent-ov__parent">
                                <code>{parentRef.fqid}</code>
                                {!parentKnown && <span className="ent-pill ent-pill--warn">нет в модели</span>}
                            </div>
                        )}
                    </Field>

                    <Field label="Описание" full>
                        <InlineText
                            multiline
                            value={entity.description ?? ''}
                            onCommit={(v) => set('description', v)}
                            placeholder="Назначение сущности — видно только в схеме домена"
                        />
                    </Field>
                </div>
            </FormSection>

            <FormSection
                title="Лейбл — шаблон названия объекта"
                icon="✎"
                hint={<>Без лейбла объект показывается как <code>{'{id} ({domainId}/{entityId})'}</code>.</>}
            >
                <input
                    ref={labelRef}
                    className="ent-input"
                    defaultValue={entity.label ?? ''}
                    key={entity.id + ':' + (entity.label ?? '')}
                    placeholder="{type}: {value}"
                    onBlur={(e) => set('label', e.target.value)}
                    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                />
                <div className="ent-ov__tokens">
                    <span className="ent-label">Вставить атрибут</span>
                    <div className="ent-chips">
                        {labelAttrs.map((a) => (
                            <Chip key={a.id} onClick={() => insertLabelToken(a.id)} title={a.name || a.id}>{a.id}</Chip>
                        ))}
                    </div>
                </div>
                {entity.label && <div className="ent-labelpreview">Предпросмотр: <b>{labelPreview || '—'}</b></div>}
            </FormSection>

            <FormSection title="Дедупликация данных" icon="⚯">
                <div className="ent-ov__grid">
                    <Field
                        label="Идентификация"
                        actions={onOpenTab && <button className="ent-linkbtn" onClick={() => onOpenTab('identification')}>Настроить →</button>}
                    >
                        <div className="ent-ov__fact">
                            <b>{identCount}</b>
                            <span>{identCount > 0 ? 'правил поиска дубликатов' : 'правил нет — каждый объект уникален'}</span>
                        </div>
                    </Field>
                    <Field
                        label="Реконсиляция"
                        actions={onOpenTab && <button className="ent-linkbtn" onClick={() => onOpenTab('reconciliation')}>Настроить →</button>}
                    >
                        <div className="ent-ov__fact">
                            <b>{reconCount}</b>
                            <span>
                                {reconCount > 0 ? 'правил приоритетов источников' : 'значения перезаписываются по мере поступления'}
                            </span>
                        </div>
                        {reconCount > 0 && identCount === 0 && (
                            <div className="ent-error">Требуется хотя бы одно правило идентификации</div>
                        )}
                    </Field>
                </div>
            </FormSection>

            {renderPicker('Проекции', '⇢', 'Атрибуты, которые автоматически подгружаются при обращении к объекту через Reference.', projection, 'projection')}
            {renderPicker('Атрибуты для поиска', '⌕', 'Поиск объектов выполняется не только по лейблу, но и по этим атрибутам.', searching, 'searching')}

            <FormSection title="Граф и сканирование" icon="◉">
                <div className="ent-ov__grid">
                    <Field label="Цвет иконки на диаграмме связей" full>
                        <div className="ent-swatches">
                            <button
                                className={'ent-swatch ent-swatch--none' + (!entity.graphView?.iconColor ? ' ent-swatch--active' : '')}
                                title="Без цвета"
                                onClick={() => commit((doc) => setEntityGraphColor(doc, entity.id, undefined))}
                            >∅</button>
                            {GRAPH_COLORS.map((c) => (
                                <button
                                    key={c}
                                    className={'ent-swatch' + (entity.graphView?.iconColor === c ? ' ent-swatch--active' : '')}
                                    style={{ background: GRAPH_COLOR_HEX[c] }}
                                    title={c}
                                    onClick={() => commit((doc) => setEntityGraphColor(doc, entity.id, c))}
                                />
                            ))}
                        </div>
                    </Field>
                    <Field label="Сканирование" full>
                        <div className="ent-ov__switches">
                            <Switch checked={!!entity.scanTarget} onChange={(v) => set('scanTarget', v ? true : undefined)} label="Цель сканирования" />
                            <Switch checked={!!entity.scanTargetGroup} onChange={(v) => set('scanTargetGroup', v ? true : undefined)} label="Группа целей сканирования" />
                        </div>
                    </Field>
                </div>
            </FormSection>

            {linkages.length > 0 && (
                <FormSection title="Связи сущности" icon="⇄">
                    <div className="ent-chips">
                        {linkages.map((l) => (
                            <Chip
                                key={l.id}
                                onClick={() => { select(`linkage:${l.id}`); setActiveTab('linkages'); }}
                                title="Открыть связь"
                            >{l.name || l.id} · {l.type}</Chip>
                        ))}
                    </div>
                </FormSection>
            )}

            <ConfirmDialog
                open={!!pendingRename}
                title={`Переименовать сущность в «${pendingRename?.id}»?`}
                confirmLabel="Переименовать"
                description={
                    <div className="ent">
                        {published && (
                            <div className="ent-banner ent-banner--error">
                                Сущность опубликована: смена ID несовместима с предыдущей версией домена.
                            </div>
                        )}
                        <p>Будет обновлено <b>{pendingRename?.usages ?? 0}</b> ссылок в схеме.</p>
                        <p className="ent-hint">Ссылки из других доменов и внутри RQL обновляются вручную. Отмена — ↶.</p>
                    </div>
                }
                onCancel={() => setPendingRename(null)}
                onConfirm={() => { if (pendingRename) applyRename(pendingRename.id); setPendingRename(null); }}
            />

            <ConfirmDialog
                open={!!pendingParent}
                title="Сменить родителя опубликованной сущности?"
                confirmLabel="Сменить"
                description={
                    <div className="ent">
                        <p>
                            Данные и настройки, унаследованные от <b>{entity.inherits}</b>, перестанут применяться:
                            атрибуты, правила данных, действия и интерфейсы.
                        </p>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingParent(null)}
                onConfirm={() => { if (pendingParent) applyParent(pendingParent.value); setPendingParent(null); }}
            />
        </div>
    );
};
import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { EntitySelect } from '../../ui/EntitySelect';
import { toast } from '../../ui/toast';
import type { LinkageSchema } from '../../types';
import { GRAPH_COLORS, GRAPH_COLOR_HEX } from '../entities/entity-utils';
import { cx, Field, FormSection, InlineText, Segmented, Switch } from '../entities/ui';
import {
    changeLinkageType, setLinkageGraphColor, swapLinkageSides,
    updateLinkageField, updateLinkageNameFrom,
} from './linkages-handlers';
import {
    isSymmetric, LINKAGE_TYPES, needsExplicitSide, shortRef, type LinkageTab, type LinkageType,
} from './linkage-model';

const GRAPH_MODES = [
    { key: 'show', label: 'Показывать', hint: 'Связь видна на диаграмме по умолчанию' },
    { key: 'hidden', label: 'Скрывать', hint: 'Показывается только после включения фильтра' },
    { key: 'off', label: 'Не показывать', hint: 'Связь исключена из диаграммы' },
];

export const LinkageMainTab: FC<{
    linkage: LinkageSchema;
    published: boolean;
    onOpenTab?: (tab: LinkageTab) => void;
}> = ({ linkage, published, onOpenTab }) => {
    const commit = useEditorStore((s) => s.commit);
    const schema = useEditorStore((s) => s.schema);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const [pendingSide, setPendingSide] = useState<{ side: 'side1' | 'side2'; value: string | null } | null>(null);

    const set = (field: string, value: unknown) =>
        commit((d) => updateLinkageField(d, linkage.id, field, value));

    const symmetric = isSymmetric(linkage);
    const explicitSide = needsExplicitSide(linkage);
    const undirected = linkage.type === 'n_n' && !!linkage.undirected;

    const entityName = (ref: string): string => {
        if (!ref) return '—';
        const local = shortRef(ref);
        const e = schema.entities.find((x) => x.id.toLowerCase() === local.toLowerCase());
        return e?.name || local;
    };

    const graphMode = linkage.excludeOnGraph === 'off' ? 'off'
        : linkage.excludeOnGraph === true ? 'hidden' : 'show';

    const applySide = (side: 'side1' | 'side2', value: string | null) => {
        set(side, value ?? '');
        toast.success(`Сторона ${side === 'side1' ? '1' : '2'}: ${value ?? '—'}`);
    };
    const requestSide = (side: 'side1' | 'side2', value: string | null) => {
        if (value === linkage[side]) return;
        if (published) { setPendingSide({ side, value }); return; }
        applySide(side, value);
    };

    const openEntity = (ref: string) => {
        if (!ref) return;
        if (ref.includes('/') && !ref.toLowerCase().startsWith(`${schema.metadata.id.toLowerCase()}/`)) {
            toast.info('Сущность в другом домене', ref);
            return;
        }
        const local = shortRef(ref);
        const target = schema.entities.find((e) => e.id.toLowerCase() === local.toLowerCase());
        if (!target) { toast.warning('Сущность не найдена в схеме', ref); return; }
        select(`entity:${target.id}`);
        setActiveTab('entities');
    };

    const descendants = useMemo(() => ({
        side1: linkage.side1Descendants ?? [],
        side2: linkage.side2Descendants ?? [],
    }), [linkage]);

    return (
        <div className="ent-ov">
            <FormSection
                title="Стороны связи"
                icon="⇄"
                hint="Связь направлена от стороны 1 к стороне 2. Глагольные формы описывают отношение с каждой стороны."
                extra={
                    <button
                        className="ent-btn ent-btn--sm"
                        title="Поменять стороны местами вместе с названиями"
                        onClick={() => {
                            commit((d) => swapLinkageSides(d, linkage.id));
                            toast.success('Стороны поменяны местами', 'Отмена — Ctrl+Z.');
                        }}
                    >⇄ Поменять стороны</button>
                }
            >
                <div className="lnk-flow">
                    <button type="button" className="lnk-flow__node" onClick={() => openEntity(linkage.side1)} title={linkage.side1}>
                        <span className="lnk-flow__name">{entityName(linkage.side1)}</span>
                        <code className="lnk-flow__id">{shortRef(linkage.side1) || '—'}</code>
                    </button>
                    <span className="lnk-flow__link">
                        <span className="lnk-flow__label">{linkage.nameFrom?.side1 || 'сторона 1'}</span>
                        <span className={cx('lnk-flow__line', undirected && 'lnk-flow__line--both')}>
                            {undirected ? '⇄' : '→'}
                        </span>
                        <span className="lnk-flow__label">{linkage.nameFrom?.side2 || 'сторона 2'}</span>
                    </span>
                    <button type="button" className="lnk-flow__node" onClick={() => openEntity(linkage.side2)} title={linkage.side2}>
                        <span className="lnk-flow__name">{entityName(linkage.side2)}</span>
                        <code className="lnk-flow__id">{shortRef(linkage.side2) || '—'}</code>
                    </button>
                </div>

                <div className="ent-ov__grid">
                    <Field
                        label="Сущность стороны 1"
                        help="Левая сторона связи — от неё идёт направление. Для древовидных связей используется тип 1–N."
                        actions={linkage.side1 && (
                            <button className="ent-linkbtn" onClick={() => openEntity(linkage.side1)}>Открыть →</button>
                        )}
                    >
                        <EntitySelect
                            value={linkage.side1 || null}
                            onChange={(v) => requestSide('side1', v)}
                            placeholder="— выберите сущность —"
                        />
                    </Field>
                    <Field
                        label="Сущность стороны 2"
                        help="Правая сторона связи — к ней идёт направление."
                        actions={linkage.side2 && (
                            <button className="ent-linkbtn" onClick={() => openEntity(linkage.side2)}>Открыть →</button>
                        )}
                    >
                        <EntitySelect
                            value={linkage.side2 || null}
                            onChange={(v) => requestSide('side2', v)}
                            placeholder="— выберите сущность —"
                        />
                    </Field>
                    <Field label="Название со стороны 1" hint="Например: «Содержит», «Владеет», «Блокирует»">
                        <InlineText
                            value={linkage.nameFrom?.side1 ?? ''}
                            placeholder="Содержит"
                            onCommit={(v) => commit((d) => updateLinkageNameFrom(d, linkage.id, 'side1', v))}
                        />
                    </Field>
                    <Field label="Название со стороны 2" hint="Например: «Связан с», «Владелец», «Блокируется»">
                        <InlineText
                            value={linkage.nameFrom?.side2 ?? ''}
                            placeholder="Связан с"
                            onCommit={(v) => commit((d) => updateLinkageNameFrom(d, linkage.id, 'side2', v))}
                        />
                    </Field>
                </div>

                {symmetric && (
                    <div className={cx('ent-banner', explicitSide && 'ent-banner--error')}>
                        {explicitSide
                            ? 'Симметричная направленная связь: в виджетах, действиях и правилах данных обязательно указывать сторону (side: 1 или 2). Названия сторон должны различаться.'
                            : 'Симметричная ненаправленная связь: сторона в виджетах не требуется, объекты отображаются с обеих сторон.'}
                    </div>
                )}
            </FormSection>

            <FormSection title="Сила и направленность" icon="⚖">
                <div className="ent-ov__grid">
                    <Field
                        label="Тип связи"
                        help={<>
                            <b>1–1</b> — идентификаторы объектов не повторяются ни с одной стороны.<br />
                            <b>1–N</b> — на стороне 1 один объект, на стороне 2 много. Используется для деревьев.<br />
                            <b>N–N</b> — много объектов с обеих сторон.
                        </>}
                        full
                    >
                        <div className="lnk-types">
                            {LINKAGE_TYPES.map((t) => (
                                <button
                                    key={t.value}
                                    type="button"
                                    className={cx('lnk-typecard', linkage.type === t.value && 'lnk-typecard--on')}
                                    style={{ ['--tc-hue' as never]: `var(${t.hue})` }}
                                    onClick={() => commit((d) => changeLinkageType(d, linkage.id, t.value))}
                                >
                                    <span className="lnk-typecard__glyph">{t.glyph}</span>
                                    <span className="lnk-typecard__label">{t.label}</span>
                                    <span className="lnk-typecard__hint">{t.hint}</span>
                                </button>
                            ))}
                        </div>
                    </Field>
                    <Field label="Ненаправленная связь" full>
                        <Switch
                            checked={undirected}
                            disabled={linkage.type !== 'n_n'}
                            onChange={(v) => set('undirected', v ? true : undefined)}
                            label={linkage.type === 'n_n'
                                ? 'Обе стороны равноправны, направление не задаётся'
                                : 'Доступно только для типа N–N'}
                        />
                    </Field>
                </div>
            </FormSection>

            <FormSection
                title="Поиск и фильтрация"
                icon="⌕"
                extra={onOpenTab && (
                    <button className="ent-btn ent-btn--sm" onClick={() => onOpenTab('searching')}>
                        Атрибуты поиска →
                    </button>
                )}
            >
                <div className="ent-ov__grid">
                    <Field
                        label="Участие в поиске"
                        help="Включает данные связи и связанных объектов в поисковые запросы. Доступность конкретного атрибута задаётся флагом searchable в его описании."
                        full
                    >
                        <Switch
                            checked={!!linkage.useForSearch}
                            onChange={(v) => set('useForSearch', v ? true : undefined)}
                            label="Связь доступна для поиска (useForSearch)"
                        />
                    </Field>
                    <Field label="Атрибуты в поиске" full>
                        <div className="ent-ov__fact">
                            <b>{linkage.searching?.length ?? 0}</b>
                            <span>
                                {linkage.searching?.length
                                    ? linkage.searching.map((s) => s.attribute).join(', ')
                                    : 'не заданы — поиск выполняется по лейблу связанных объектов'}
                            </span>
                        </div>
                    </Field>
                </div>
            </FormSection>

            <FormSection title="Отображение на диаграмме связей" icon="◉">
                <div className="ent-ov__grid">
                    <Field label="Видимость связи" full>
                        <Segmented
                            className="ent-seg--wide"
                            active={graphMode}
                            onChange={(k) => set('excludeOnGraph', k === 'off' ? 'off' : k === 'hidden' ? true : undefined)}
                            tabs={GRAPH_MODES.map((m) => ({ key: m.key, label: m.label, title: m.hint }))}
                        />
                    </Field>
                    <Field
                        label="Цвет линии"
                        help="Цвет связи на диаграмме. Если не задан, используется цвет по умолчанию."
                        full
                    >
                        <div className="ent-swatches">
                            <button
                                className={'ent-swatch ent-swatch--none' + (!linkage.view?.iconColor ? ' ent-swatch--active' : '')}
                                title="Без цвета"
                                onClick={() => commit((d) => setLinkageGraphColor(d, linkage.id, undefined))}
                            >∅</button>
                            {GRAPH_COLORS.map((c) => (
                                <button
                                    key={c}
                                    className={'ent-swatch' + (linkage.view?.iconColor === c ? ' ent-swatch--active' : '')}
                                    style={{ background: GRAPH_COLOR_HEX[c] }}
                                    title={c}
                                    onClick={() => commit((d) => setLinkageGraphColor(d, linkage.id, c))}
                                />
                            ))}
                        </div>
                    </Field>
                </div>
            </FormSection>

            <FormSection title="Описание" icon="✎">
                <Field label="Назначение связи" full>
                    <InlineText
                        multiline
                        value={linkage.description ?? ''}
                        placeholder="Что означает эта связь — видно только в схеме домена"
                        onCommit={(v) => set('description', v || undefined)}
                    />
                </Field>
            </FormSection>

            {(descendants.side1.length > 0 || descendants.side2.length > 0) && (
                <FormSection
                    title="Наследники сторон"
                    icon="↳"
                    hint="Заполняется системой автоматически при регистрации домена. В схеме эти поля задавать нельзя."
                >
                    <div className="ent-ov__grid">
                        <Field label="Сторона 1">
                            <div className="ent-chips">
                                {descendants.side1.length
                                    ? descendants.side1.map((d) => <span key={d} className="ent-pill">{shortRef(d)}</span>)
                                    : <span className="ent-hint">нет</span>}
                            </div>
                        </Field>
                        <Field label="Сторона 2">
                            <div className="ent-chips">
                                {descendants.side2.length
                                    ? descendants.side2.map((d) => <span key={d} className="ent-pill">{shortRef(d)}</span>)
                                    : <span className="ent-hint">нет</span>}
                            </div>
                        </Field>
                    </div>
                </FormSection>
            )}

            <ConfirmDialog
                open={!!pendingSide}
                title="Сменить сторону опубликованной связи?"
                confirmLabel="Сменить"
                description={
                    <div className="ent">
                        <div className="ent-banner ent-banner--error">
                            Связь опубликована. Смена стороны меняет смысл отношения: существующие экземпляры
                            связи останутся привязанными к прежним сущностям, а представления и правила,
                            ожидающие другую сторону, перестанут работать корректно.
                        </div>
                        <p className="ent-hint">Отмена — ↶ (Ctrl+Z).</p>
                    </div>
                }
                onCancel={() => setPendingSide(null)}
                onConfirm={() => {
                    if (pendingSide) applySide(pendingSide.side, pendingSide.value);
                    setPendingSide(null);
                }}
            />
        </div>
    );
};
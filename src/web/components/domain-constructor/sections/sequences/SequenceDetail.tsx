import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { cx, EmptyState, Field, FormSection, InlineText, IssueList, Kbd, NumberInput } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import {
    deleteSequence, duplicateSequence, exportSequenceYaml,
    findSequenceUsages, renameSequence, updateSequenceField, validateSequence, validateSequenceId,
} from './sequences-handlers';

type Tab = 'main' | 'usages' | 'yaml';

export const SequenceDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>('main');
    const [pendingDelete, setPendingDelete] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.sequence');

    const seqId = selectionKey?.startsWith('sequence:')
        ? selectionKey.slice('sequence:'.length).split('/')[0]
        : null;

    useEffect(() => { setTab('main'); }, [seqId]);

    const seq = useMemo(
        () => (seqId ? schema.sequences.find((s) => s.id === seqId) ?? null : null),
        [schema.sequences, seqId],
    );
    const allIds = useMemo(() => schema.sequences.map((s) => s.id), [schema.sequences]);
    const issues = useMemo(
        () => (seq ? validateSequence(schema, seq, allIds) : []),
        [schema, seq, allIds],
    );
    const usages = useMemo(
        () => (seqId ? findSequenceUsages(schema, seqId) : []),
        [schema, seqId],
    );
    const yaml = useMemo(
        () => (seqId && tab === 'yaml' ? exportSequenceYaml(doc, seqId) : ''),
        [doc, seqId, tab],
    );

    if (!seqId || !seq) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="№"
                    title={seqId ? `Последовательность «${seqId}» не найдена` : 'Выберите последовательность слева'}
                    hint="Числовые последовательности питают атрибуты типа Identifier: счётчик {@inc} в шаблоне берёт следующее значение из последовательности."
                />
            </div>
        );
    }

    const errors = issues.filter((i) => i.severity === 'error').length;
    const warnings = issues.filter((i) => i.severity === 'warning').length;
    const domainId = schema.metadata.id.toLowerCase();
    const indexed = ((modelIndex as any).sequences ?? []).length > 0;
    const published = ((modelIndex as any).sequences ?? []).some(
        (s: any) => s.id === seq.id && String(s.domainId ?? '').toLowerCase() === domainId,
    );
    const takenIds = new Set(allIds.filter((x) => x !== seq.id));
    const fqid = `${schema.metadata.id}/${seq.id}`;
    const start = typeof seq.startFrom === 'number' ? seq.startFrom : 1;

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'main', label: 'Основное', count: null, issues: issues.length },
        { key: 'usages', label: 'Использование', count: usages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: 'linear-gradient(135deg, var(--ent-teal), var(--ent-primary), var(--ent-cyan))' }}
                    >№</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {seq.name || seq.id}
                            <span className="ent-pill ent-pill--accent">№ последовательность</span>
                            <span className="ent-pill" title="Стартовое значение счётчика">от {start}</span>
                            {usages.length > 0
                                ? <span className="ent-pill ent-pill--kind" title="Используется атрибутами Identifier">⚡ {usages.length}</span>
                                : <span className="ent-pill" title="Не используется ни одним атрибутом">не используется</span>}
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
                            title="Создать копию последовательности"
                            onClick={() => {
                                let nid: string | null = null;
                                commit((d) => { nid = duplicateSequence(d, seq.id); });
                                if (nid) { select(`sequence:${nid}`); toast.success(`Создана копия «${nid}»`); }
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
                    <Field label="ID последовательности" help="Data ID, до 30 символов. При переименовании обновятся ссылки в атрибутах Identifier.">
                        <InlineText
                            mono
                            value={seq.id}
                            validate={(v) => {
                                const e = validateSequenceId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Последовательность с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === seq.id) return;
                                let n = 0;
                                commit((d) => { n = renameSequence(d, seq.id, v); });
                                select(`sequence:${v}`);
                                toast.success(`ID изменён на «${v}»`, n ? `Обновлено ссылок в атрибутах: ${n}` : undefined);
                            }}
                        />
                    </Field>
                    <Field label="Название">
                        <InlineText
                            value={seq.name ?? ''}
                            placeholder="Нумерация инцидентов"
                            onCommit={(v) => commit((d) => updateSequenceField(d, seq.id, 'name', v || undefined))}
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
                <div className="ent-main__scroll ent-scroll" key={seq.id}>
                    <div className="act-params">
                        {issues.length > 0 && <IssueList issues={issues} />}

                        <FormSection title="Параметры" icon="№" hint="Счётчик для шаблонов Identifier ({@inc}).">
                            <div className="ent-grid ent-grid--1">
                                <Field
                                    label="Начальное значение (startFrom)"
                                    help="Первое значение счётчика. После создания первого объекта изменение не влияет на нумерацию."
                                >
                                    <NumberInput
                                        value={seq.startFrom}
                                        integer
                                        min={1}
                                        onCommit={(v) => commit((d) => updateSequenceField(d, seq.id, 'startFrom', v ?? 1))}
                                    />
                                </Field>
                                <div className="seq-preview">
                                    <span className="ent-hint">Пример нумерации:</span>
                                    {[0, 1, 2].map((i) => (
                                        <code key={i} className="ent-pill">{start + i}</code>
                                    ))}
                                    <span className="ent-hint">…</span>
                                </div>
                                <Field label="Описание">
                                    <InlineText
                                        multiline
                                        value={seq.description ?? ''}
                                        placeholder="Назначение последовательности"
                                        onCommit={(v) => commit((d) => updateSequenceField(d, seq.id, 'description', v || undefined))}
                                    />
                                </Field>
                            </div>
                        </FormSection>

                        <FormSection title="Как используется" icon="ℹ">
                            <ul className="uir-notes">
                                <li>Атрибут типа <b>Identifier</b> с сегментом <code>{'{@inc}'}</code> и ссылкой <code>sequence</code> берёт значения из этой последовательности.</li>
                                <li>Одна последовательность может питать несколько атрибутов и сущностей — нумерация общая.</li>
                                <li>Без ссылки на последовательность счётчик ведётся отдельно для каждого префикса/даты шаблона.</li>
                            </ul>
                        </FormSection>
                    </div>
                </div>
            )}

            {tab === 'usages' && (
                <div className="ent-main__scroll ent-scroll">
                    <div className="act-params">
                        {usages.length === 0 ? (
                            <EmptyState
                                icon="⚡"
                                title="Последовательность не используется"
                                hint="Откройте атрибут типа Identifier и выберите эту последовательность в поле sequence."
                                action={
                                    <button className="ent-btn ent-btn--primary" onClick={() => setActiveTab('entities')}>
                                        К сущностям →
                                    </button>
                                }
                            />
                        ) : (
                            <div className="ent-constraints">
                                {usages.map((u, i) => (
                                    <div key={`${u.ownerKind ?? 'entity'}-${u.entityId}-${u.attributeId}-${i}`} className="ent-constraint">
                                        <div className="ent-constraint__head">
                                            <span className="ent-constraint__kind">◈</span>
                                            <b>{u.entityName || u.entityId}</b>
                                            <code className="ent-inline ent-inline--mono ent-inline--static">.{u.attributeId}</code>
                                            <span className="ent-pill">{u.ownerKind === 'linkage' ? 'связь' : u.ownerKind === 'dataType' ? 'тип данных' : 'Identifier'}</span>
                                            <div className="ent-toolbar__spacer" />
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => {
                                                    if (u.ownerKind === 'linkage') { select(`linkage:${u.entityId}`); setActiveTab('linkages'); }
                                                    else if (u.ownerKind === 'dataType') { select(`dataType:${u.entityId}`); setActiveTab('dataTypes'); }
                                                    else { select(`entity:${u.entityId}/attribute:${u.attributeId}`); setActiveTab('entities'); }
                                                }}
                                            >Открыть атрибут →</button>
                                        </div>
                                    </div>
                                ))}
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
                        title={`Последовательность ${seq.id}`}
                        filename={`${safeFileName(seq.id)}.yaml`}
                        emptyHint="Последовательность ещё не записана в документ схемы."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить последовательность «${seq.id}»?`}
                description={
                    <div className="ent">
                        {usages.length > 0 ? (
                            <p>Используется в <b>{usages.length}</b> атрибутах Identifier — ссылки станут битыми, публикация будет отклонена.</p>
                        ) : (
                            <p>Последовательность будет удалена из схемы домена.</p>
                        )}
                        <p className="ent-hint">Отмена — <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd>.</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => deleteSequence(d, seq.id));
                    select(null);
                    toast.success(`Последовательность «${seq.id}» удалена`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(false);
                }}
            />
        </>
    );
};

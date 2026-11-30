import { useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { copyText } from '../../ui/text-io';
import { cx, Field, FormSection, InlineText, IssueList } from '../entities/ui';
import {
    readMetadata, updateMetadataField, validateDomainId, validateVersion, validateTags,
} from './metadata-handlers';

const STATUS_OPTIONS = ['', 'draft', 'test', 'published', 'deprecated'];

function bumpVersion(v: string, part: 'major' | 'minor' | 'patch'): string | null {
    const m = v.match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!m) return null;
    let [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (part === 'major') { major += 1; minor = 0; patch = 0; }
    if (part === 'minor') { minor += 1; patch = 0; }
    if (part === 'patch') { patch += 1; }
    return `${major}.${minor}.${patch}`;
}

export const MetadataSection: FC = () => {
    const doc = useEditorStore((s) => s.doc);
    const commit = useEditorStore((s) => s.commit);
    const isPublished = useEditorStore((s) => s.isPublished);
    const schema = useEditorStore((s) => s.schema);

    const [tagInput, setTagInput] = useState('');

    // doc мутируется на месте (fast-commit) — его ссылка не меняется;
    // schema пересоздаётся на каждый коммит и служит триггером пересчёта.
    const meta = useMemo(() => readMetadata(doc), [doc, schema]);
    const tags = meta.tags ?? [];

    const issues = useMemo(() => {
        const out: Array<{ severity: 'error' | 'warning'; message: string }> = [];
        const idErr = validateDomainId(meta.id);
        if (idErr) out.push({ severity: 'error', message: `ID: ${idErr}` });
        const verErr = validateVersion(meta.version);
        if (verErr) out.push({ severity: 'error', message: `Версия: ${verErr}` });
        if (!meta.name.trim()) out.push({ severity: 'error', message: 'Название (name) обязательно.' });
        else if (meta.name.length > 255) out.push({ severity: 'error', message: 'Название: не более 255 символов.' });
        for (const e of validateTags(tags)) out.push({ severity: 'error', message: `Теги: ${e}` });
        if (!meta.description) out.push({ severity: 'warning', message: 'Описание не заполнено — рекомендуется для каталога доменов.' });
        if (meta.status || meta.date) {
            out.push({ severity: 'warning', message: 'Поля status и date платформа игнорирует (в схеме только id, type, version, name, tags, description, author).' });
        }
        return out;
    }, [meta, tags]);

    const set = (field: Parameters<typeof updateMetadataField>[1], value: unknown) =>
        commit((d) => updateMetadataField(d, field, value));

    const addTag = (t: string) => {
        const tag = t.trim();
        if (!tag || tags.includes(tag)) return;
        set('tags', [...tags, tag]);
    };

    const errors = issues.filter((i) => i.severity === 'error');

    return (
        <div className="dc-section ent">
            <div className="ent-main__scroll ent-scroll">
                <div className="meta-wrap">
                    <div className="act-params">
                {issues.length > 0 && <IssueList issues={issues} />}

                <FormSection
                    title="Идентификация домена"
                    icon="⚙"
                    hint="FQID домена — корень всех ссылок (сущности, атрибуты, представления)."
                    extra={isPublished
                        ? <span className="ent-pill ent-pill--warn" title="ID нельзя менять после публикации">🔒 опубликовано</span>
                        : <span className="ent-pill ent-pill--draft">черновик</span>}
                >
                    <div className="ent-grid ent-grid--1">
                        <Field
                            label="ID домена (FQDN)"
                            help={isPublished
                                ? 'Заблокировано: на ID ссылаются другие домены инсталляции.'
                                : 'Например: iocs.test, assets.example.com. Минимум одна точка.'}
                            actions={
                                <button
                                    className="ent-btn ent-btn--ghost ent-btn--sm"
                                    title="Скопировать ID"
                                    onClick={async () => {
                                        const ok = await copyText(meta.id);
                                        toast[ok ? 'success' : 'error'](ok ? 'ID скопирован' : 'Не удалось скопировать');
                                    }}
                                >⧉</button>
                            }
                        >
                            <InlineText
                                mono
                                value={meta.id}
                                disabled={isPublished}
                                placeholder="iocs.test"
                                validate={(v) => (isPublished ? null : validateDomainId(v))}
                                onCommit={(v) => set('id', v)}
                            />
                        </Field>
                        <Field label="Тип">
                            <input className="ent-input" value="domain" disabled />
                        </Field>
                    </div>
                </FormSection>

                <FormSection
                    title="Версия"
                    icon="№"
                    hint="Semantic Versioning. При публикации новая версия должна быть обратно совместима: сущности нельзя удалять/переименовывать, типы атрибутов — менять несовместимо."
                >
                    <div className="ent-grid ent-grid--1">
                        <Field label="Версия (SemVer)">
                            <div className="meta-version">
                                <InlineText
                                    mono
                                    value={meta.version}
                                    placeholder="1.0.0"
                                    validate={validateVersion}
                                    onCommit={(v) => set('version', v)}
                                />
                                <div className="meta-version__bumps">
                                    {(['patch', 'minor', 'major'] as const).map((p) => (
                                        <button
                                            key={p}
                                            type="button"
                                            className="ent-btn ent-btn--sm"
                                            title={`+1 ${p} (сброс младших частей)`}
                                            disabled={!bumpVersion(meta.version, p)}
                                            onClick={() => {
                                                const next = bumpVersion(meta.version, p);
                                                if (next) set('version', next);
                                            }}
                                        >+{p}</button>
                                    ))}
                                </div>
                            </div>
                        </Field>
                    </div>
                </FormSection>

                <FormSection title="Описание" icon="✎">
                    <div className="ent-grid ent-grid--1">
                        <Field label="Название (name)" help="Отображается в каталоге доменов. Обязательно.">
                            <InlineText
                                value={meta.name}
                                placeholder="IOCs Domain"
                                validate={(v) => (!v.trim() ? 'Название обязательно' : v.length > 255 ? 'Не более 255 символов' : null)}
                                onCommit={(v) => set('name', v)}
                            />
                        </Field>
                        <Field label="Описание (description)">
                            <InlineText
                                multiline
                                value={meta.description ?? ''}
                                placeholder="Назначение домена, состав объектов, сценарии использования"
                                onCommit={(v) => set('description', v || undefined)}
                            />
                        </Field>
                        <div className="ent-grid">
                            <Field label="Автор (author)">
                                <InlineText
                                    value={meta.author ?? ''}
                                    placeholder="Ivan Ivanov"
                                    onCommit={(v) => set('author', v || undefined)}
                                />
                            </Field>
                            <Field label="Дата (date)" help="Платформа игнорирует это поле.">
                                <input
                                    className="ent-input"
                                    type="date"
                                    value={meta.date ?? ''}
                                    onChange={(e) => set('date', e.target.value || undefined)}
                                />
                            </Field>
                        </div>
                        <Field label="Статус (status)" help="Платформа игнорирует это поле — только для пометок в черновике.">
                            <select
                                className="ent-select"
                                value={meta.status ?? ''}
                                onChange={(e) => set('status', e.target.value || undefined)}
                            >
                                {STATUS_OPTIONS.map((s) => (
                                    <option key={s} value={s}>{s || '— не задано —'}</option>
                                ))}
                            </select>
                        </Field>
                    </div>
                </FormSection>

                <FormSection title={`Теги (${tags.length})`} icon="⌗" hint="Произвольные метки для каталога и поиска, до 63 символов.">
                    <div className="ent-chips">
                        {tags.length === 0 && <span className="ent-hint">Тегов нет</span>}
                        {tags.map((t) => (
                            <span key={t} className="ent-chip">
                                {t}
                                <button
                                    className="meta-tag__x"
                                    title="Удалить тег"
                                    onClick={() => set('tags', tags.filter((x) => x !== t).length ? tags.filter((x) => x !== t) : undefined)}
                                >×</button>
                            </span>
                        ))}
                    </div>
                    <div className="meta-tagadd">
                        <input
                            className="ent-input"
                            value={tagInput}
                            placeholder="Новый тег…"
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') {
                                    addTag(tagInput);
                                    setTagInput('');
                                }
                            }}
                        />
                        <button
                            className="ent-btn ent-btn--sm"
                            disabled={!tagInput.trim()}
                            onClick={() => { addTag(tagInput); setTagInput(''); }}
                        >+ тег</button>
                    </div>
                </FormSection>

                <FormSection title="Сводка схемы" icon="ℹ">
                    <div className="meta-summary">
                        <span className="ent-pill">◈ {schema.entities.length} сущностей</span>
                        <span className="ent-pill">⇄ {schema.linkages.length} связей</span>
                        <span className="ent-pill">▦ {schema.views.length} представлений</span>
                        <span className="ent-pill">⚡ {schema.actions.length} действий</span>
                        <span className="ent-pill">⛨ {schema.dataRules.length} правил данных</span>
                        <span className="ent-pill">◉ {schema.uiRules.length} UI-правил</span>
                    </div>
                </FormSection>
                    </div>
                </div>
            </div>
        </div>
    );
};

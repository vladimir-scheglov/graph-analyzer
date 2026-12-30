import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { YamlView } from '../../ui/YamlView';
import { copyText, safeFileName } from '../../ui/text-io';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { cx, EmptyState, Field, FormSection, InlineText, IssueList, Kbd } from '../entities/ui';
import { useCollapsed, CollapseButton } from '../../ui/collapse';
import {
    deletePattern, duplicatePattern, exportPatternYaml,
    findPatternUsages, renamePattern, updatePatternField, validatePatternId,
} from './counterColorPatterns-handlers';
import {
    QUICK_PERCENT, QUICK_TIME, minutesToLabel, thresholdFormat,
    thresholdValue, timeToMinutes, validatePattern,
} from './counterColorPatterns-model';

type Tab = 'main' | 'usages' | 'yaml';

/** Превью шкалы прогресса: зелёная зона → жёлтая → красная. */
const ThresholdPreview: FC<{ yellow: string; red: string }> = ({ yellow, red }) => {
    const fy = thresholdFormat(yellow);
    const fr = thresholdFormat(red);
    const y = thresholdValue(yellow);
    const r = thresholdValue(red);
    if (y === null || r === null || fy !== fr || y >= r) {
        return <div className="ent-hint">Превью появится, когда оба порога заданы корректно (yellow &lt; red, один формат).</div>;
    }
    const isPercent = fy === 'percent';
    const scaleMax = isPercent ? 100 : r;
    const yPct = (y / scaleMax) * 100;
    const label = (v: number) => (isPercent ? `${v}%` : minutesToLabel(v));
    return (
        <div className="ccp-preview">
            <div className="ccp-preview__bar">
                <div className="ccp-preview__zone ccp-preview__zone--green" style={{ width: `${yPct}%` }} />
                <div className="ccp-preview__zone ccp-preview__zone--yellow" style={{ width: `${100 - yPct}%` }} />
                <div className="ccp-preview__marker" style={{ left: `${yPct}%` }} title={`yellow: ${yellow}`} />
            </div>
            <div className="ccp-preview__labels">
                <span>0</span>
                <span className="ccp-preview__ylabel" style={{ left: `${yPct}%` }}>{label(y)}</span>
                <span>{label(scaleMax)}{!isPercent && ' (red)'}</span>
            </div>
            <div className="ccp-preview__samples">
                <span className="ccp-swatch ccp-swatch--green" title="До жёлтого порога">{label(Math.round(y / 2))}</span>
                <span className="ccp-swatch ccp-swatch--yellow" title="Между порогами">{label(Math.round((y + r) / 2))}</span>
                <span className="ccp-swatch ccp-swatch--red" title="После красного порога">{label(Math.round(r + (scaleMax - r) / 2 || r))}</span>
            </div>
        </div>
    );
};

const ThresholdField: FC<{
    label: string;
    value: string;
    onChange: (v: string) => void;
}> = ({ label, value, onChange }) => {
    const fmt = thresholdFormat(value);
    const quick = fmt === 'time' ? QUICK_TIME : QUICK_PERCENT;
    return (
        <Field
            label={label}
            help="Проценты (1–100%) или время (1w2d3h4m). Оба порога — в одном формате."
        >
            <div className="ccp-threshold">
                <input
                    className={cx('ent-input', fmt === 'invalid' && 'ent-input--error')}
                    style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                    value={value}
                    placeholder={label.startsWith('Yellow') ? '50% или 4h' : '80% или 8h'}
                    onChange={(e) => onChange(e.target.value)}
                />
                <span className={cx('ccp-threshold__dot', `ccp-threshold__dot--${label.startsWith('Yellow') ? 'yellow' : 'red'}`)} />
            </div>
            <div className="ent-chips" style={{ marginTop: 6 }}>
                {quick.map((q) => (
                    <button
                        key={q}
                        type="button"
                        className={cx('ent-chip', 'ent-chip--click', value === q && 'ent-chip--accent')}
                        onClick={() => onChange(q)}
                    >{q}</button>
                ))}
            </div>
        </Field>
    );
};

export const PatternDetail: FC = () => {
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const commit = useEditorStore((s) => s.commit);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [tab, setTab] = useState<Tab>('main');
    const [pendingDelete, setPendingDelete] = useState(false);
    const { collapsed: headCollapsed, toggle: toggleHead } = useCollapsed('header.ccp');

    const patternId = selectionKey?.startsWith('counterColorPattern:')
        ? selectionKey.slice('counterColorPattern:'.length).split('/')[0]
        : null;

    useEffect(() => { setTab('main'); }, [patternId]);

    const pattern = useMemo(
        () => (patternId ? schema.counterColorPatterns.find((p) => p.id === patternId) ?? null : null),
        [schema.counterColorPatterns, patternId],
    );
    const allIds = useMemo(() => schema.counterColorPatterns.map((p) => p.id), [schema.counterColorPatterns]);
    const issues = useMemo(
        () => (pattern ? validatePattern(schema, pattern, allIds) : []),
        [schema, pattern, allIds],
    );
    const usages = useMemo(
        () => (patternId ? findPatternUsages(schema, patternId) : []),
        [schema, patternId],
    );
    const yaml = useMemo(
        () => (patternId && tab === 'yaml' ? exportPatternYaml(doc, patternId) : ''),
        [doc, patternId, tab],
    );

    if (!patternId || !pattern) {
        return (
            <div className="ent-main__scroll ent-scroll">
                <EmptyState
                    icon="◐"
                    title={patternId ? `Схема «${patternId}» не найдена` : 'Выберите схему слева'}
                    hint="Цветовые схемы раскрашивают счётчики (Counter) в виджетах и колонках: зелёный → жёлтый → красный по порогам прогресса или времени."
                />
            </div>
        );
    }

    const errors = issues.filter((i) => i.severity === 'error').length;
    const warnings = issues.filter((i) => i.severity === 'warning').length;
    const domainId = schema.metadata.id.toLowerCase();
    const indexed = ((modelIndex as any).counterColorPatterns ?? []).length > 0;
    const published = ((modelIndex as any).counterColorPatterns ?? []).some(
        (p: any) => p.id === pattern.id && String(p.domainId ?? '').toLowerCase() === domainId,
    );
    const takenIds = new Set(allIds.filter((x) => x !== pattern.id));
    const fqid = `${schema.metadata.id}/${pattern.id}`;
    const fmt = thresholdFormat(pattern.red) === 'time' ? 'время' : 'проценты';

    const tabs: Array<{ key: Tab; label: string; count: number | null; issues?: number }> = [
        { key: 'main', label: 'Пороги', count: null, issues: issues.length },
        { key: 'usages', label: 'Использование', count: usages.length },
        { key: 'yaml', label: 'YAML', count: null },
    ];

    return (
        <>
            <header className={cx('ent-header', headCollapsed && 'ent-header--collapsed')}>
                <div className="ent-header__top">
                    <div
                        className="ent-header__avatar"
                        style={{ background: 'linear-gradient(135deg, var(--ent-green), var(--ent-orange), var(--ent-danger))' }}
                    >◐</div>
                    <div className="ent-header__titles">
                        <h2 className="ent-header__name">
                            {pattern.id}
                            <span className="ent-pill ent-pill--accent">◐ цветовая схема</span>
                            <span className="ent-pill" title="Формат порогов">{fmt}</span>
                            <span className="ccp-headswatch">
                                <span className="ccp-swatch ccp-swatch--yellow" title={`yellow: ${pattern.yellow}`}>{pattern.yellow || '—'}</span>
                                <span className="ccp-swatch ccp-swatch--red" title={`red: ${pattern.red}`}>{pattern.red || '—'}</span>
                            </span>
                            {usages.length > 0
                                ? <span className="ent-pill ent-pill--kind" title="Используется виджетами и колонками">⚡ {usages.length}</span>
                                : <span className="ent-pill" title="Не используется">не используется</span>}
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
                            title="Создать копию схемы"
                            onClick={() => {
                                let nid: string | null = null;
                                commit((d) => { nid = duplicatePattern(d, pattern.id); });
                                if (nid) { select(`counterColorPattern:${nid}`); toast.success(`Создана копия «${nid}»`); }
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
                    <Field label="ID схемы" help="Data ID, до 30 символов. При переименовании обновятся ссылки в виджетах и колонках.">
                        <InlineText
                            mono
                            value={pattern.id}
                            validate={(v) => {
                                const e = validatePatternId(v);
                                if (e) return e;
                                if (takenIds.has(v)) return 'Схема с таким ID уже есть';
                                return null;
                            }}
                            onCommit={(v) => {
                                if (v === pattern.id) return;
                                let n = 0;
                                commit((d) => { n = renamePattern(d, pattern.id, v); });
                                select(`counterColorPattern:${v}`);
                                toast.success(`ID изменён на «${v}»`, n ? `Обновлено ссылок: ${n}` : undefined);
                            }}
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
                <div className="ent-main__scroll ent-scroll" key={pattern.id}>
                    <div className="act-params">
                        {issues.length > 0 && <IssueList issues={issues} />}

                        <FormSection title="Пороги окраски" icon="◐" hint="Счётчик зелёный до yellow, жёлтый до red, красный после. Пороги — по прогрессу (проценты) или истекшему времени.">
                            <div className="ent-grid ent-grid--1">
                                <ThresholdField
                                    label="Yellow (ранний порог)"
                                    value={pattern.yellow}
                                    onChange={(v) => commit((d) => updatePatternField(d, pattern.id, 'yellow', v))}
                                />
                                <ThresholdField
                                    label="Red (критический порог)"
                                    value={pattern.red}
                                    onChange={(v) => commit((d) => updatePatternField(d, pattern.id, 'red', v))}
                                />
                            </div>
                        </FormSection>

                        <FormSection title="Превью" icon="◉" hint="Так раскрашивается счётчик по мере роста значения.">
                            <ThresholdPreview yellow={pattern.yellow} red={pattern.red} />
                        </FormSection>

                        <FormSection title="Как используется" icon="ℹ">
                            <ul className="uir-notes">
                                <li>Схема подключается в виджете-атрибуте типа <b>Counter</b> (поле counterColorPattern) и в колонках списка.</li>
                                <li>Оба порога — в одном формате: проценты <code>1–100%</code> или время <code>1w2d3h4m</code> (недели/дни/часы/минуты).</li>
                                <li><b>yellow</b> должен быть меньше <b>red</b> — он срабатывает раньше.</li>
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
                                title="Схема не используется"
                                hint="Подключите её в виджете-счётчике (вкладка Виджеты представления) или в колонке списка."
                                action={
                                    <button className="ent-btn ent-btn--primary" onClick={() => setActiveTab('views')}>
                                        К представлениям →
                                    </button>
                                }
                            />
                        ) : (
                            <div className="ent-constraints">
                                {usages.map((u, i) => (
                                    <div key={`${u.section ?? 'views'}-${u.viewId}-${u.kind}-${u.elementId}-${i}`} className="ent-constraint">
                                        <div className="ent-constraint__head">
                                            <span className="ent-constraint__kind">{u.kind === 'widget' ? '▦' : '☰'}</span>
                                            <b>{u.viewLabel || u.viewId}</b>
                                            <code className="ent-inline ent-inline--mono ent-inline--static">{u.elementId}</code>
                                            <span className="ent-pill">{u.kind === 'widget' ? 'виджет' : 'колонка'}</span>
                                            <div className="ent-toolbar__spacer" />
                                            <button
                                                className="ent-btn ent-btn--sm"
                                                onClick={() => {
                                                    if (u.section === 'mixins') { select(`mixin:${u.viewId}`); setActiveTab('mixins'); }
                                                    else { select(`view:${u.viewId}`); setActiveTab('views'); }
                                                }}
                                            >{u.section === 'mixins' ? 'Открыть примесь →' : 'Открыть представление →'}</button>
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
                        title={`Схема ${pattern.id}`}
                        filename={`${safeFileName(pattern.id)}.yaml`}
                        emptyHint="Схема ещё не записана в документ."
                        onCopied={(ok) => toast[ok ? 'success' : 'error'](ok ? 'YAML скопирован' : 'Не удалось скопировать')}
                    />
                </div>
            )}

            <ConfirmDialog
                open={pendingDelete}
                title={`Удалить схему «${pattern.id}»?`}
                description={
                    <div className="ent">
                        {usages.length > 0 ? (
                            <p>Используется в <b>{usages.length}</b> виджетах/колонках — ссылки станут битыми, публикация будет отклонена.</p>
                        ) : (
                            <p>Схема будет удалена из документа.</p>
                        )}
                        <p className="ent-hint">Отмена — <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd>.</p>
                    </div>
                }
                onCancel={() => setPendingDelete(false)}
                onConfirm={() => {
                    commit((d) => deletePattern(d, pattern.id));
                    select(null);
                    toast.success(`Схема «${pattern.id}» удалена`, 'Отмена — Ctrl+Z.');
                    setPendingDelete(false);
                }}
            />
        </>
    );
};

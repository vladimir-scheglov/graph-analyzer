import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { toast } from '../../ui/toast';
import { cx, Field } from '../entities/ui';
import { suggestId } from './entity-utils';
import {
    WIZARD_PRESETS, planWizard, runWizard, type WizardConfig,
} from './entity-wizard';
import type { NewAttributeData } from './entity-handlers';

interface Props { open: boolean; onClose: () => void }

const ATTR_TYPES = ['String', 'Text', 'Integer', 'Decimal', 'Bool', 'Timestamp', 'Date', 'Enum', 'Reference', 'Identifier'];

const DEFAULT_ATTRS: NewAttributeData[] = [
    { id: 'name', dataType: 'String', name: 'Название', required: true },
];

type Step = 0 | 1 | 2;

export const EntityWizardModal: FC<Props> = ({ open, onClose }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);

    const [step, setStep] = useState<Step>(0);
    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [attrs, setAttrs] = useState<NewAttributeData[]>(DEFAULT_ATTRS);
    const [flags, setFlags] = useState({
        includeList: true, includeCard: true, includeActions: true, includeMenu: true, includeExchange: false,
    });

    useEffect(() => {
        if (!open) return;
        setStep(0); setName(''); setId(''); setIdTouched(false);
        setAttrs(DEFAULT_ATTRS);
        setFlags({ includeList: true, includeCard: true, includeActions: true, includeMenu: true, includeExchange: false });
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const existingIds = useMemo(() => new Set(schema.entities.map((e) => e.id)), [schema.entities]);
    const autoId = useMemo(() => suggestId(name.trim() || 'Entity', 'pascal', existingIds, 'Entity'), [name, existingIds]);
    const effectiveId = idTouched ? id : autoId;

    const cfg: WizardConfig = useMemo(() => ({
        entityId: effectiveId,
        entityName: name.trim(),
        attributes: attrs.filter((a) => a.id.trim()),
        ...flags,
    }), [effectiveId, name, attrs, flags]);

    const plan = useMemo(() => (open && step === 2 ? planWizard(schema, cfg) : []), [open, step, schema, cfg]);
    const toCreate = plan.filter((p) => !p.exists).length;

    const idError = !effectiveId
        ? 'ID обязателен'
        : effectiveId.length > 30
            ? 'Не более 30 символов'
            : !/^[A-Za-z][A-Za-z0-9]*$/.test(effectiveId)
                ? 'PascalCase: латиница и цифры, с буквы'
                : existingIds.has(effectiveId)
                    ? 'Сущность с таким ID уже есть — мастер дополнит её недостающими элементами'
                    : null;
    const idBlocks = !!idError && !existingIds.has(effectiveId);
    const attrIds = attrs.map((a) => a.id.trim()).filter(Boolean);
    const attrError = new Set(attrIds).size !== attrIds.length ? 'ID атрибутов должны быть уникальны' : null;

    if (!open) return null;

    const setAttr = (i: number, patch: Partial<NewAttributeData>) =>
        setAttrs((prev) => prev.map((a, j) => (j === i ? { ...a, ...patch } : a)));

    const apply = () => {
        let res = { created: 0, skipped: 0 };
        commit((d) => { res = runWizard(d, schema, cfg); });
        select(`entity:${effectiveId}`);
        setActiveTab('entities');
        toast.success(
            `Мастер: создано ${res.created} элементов`,
            res.skipped ? `Пропущено (уже есть): ${res.skipped}. Отмена — Ctrl+Z.` : 'Отмена — Ctrl+Z.',
        );
        onClose();
    };

    const stepTitles = ['Сущность', 'Состав набора', 'Превью'];

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll ent" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">⚡ Мастер новой сущности</h3>

                <div className="ewiz-steps">
                    {stepTitles.map((t, i) => (
                        <button
                            key={t}
                            type="button"
                            className={cx('ewiz-step', i === step && 'ewiz-step--on', i < step && 'ewiz-step--done')}
                            onClick={() => { if (i < step || (i === 1 && !idBlocks && !attrError)) setStep(i as Step); }}
                        >
                            <span className="ewiz-step__n">{i < step ? '✓' : i + 1}</span> {t}
                        </button>
                    ))}
                </div>

                {step === 0 && (
                    <div className="ewiz-body">
                        <div className="ent-grid ent-grid--1">
                            <Field label="Название сущности" help="Отображаемое имя (name). Из него предлагается ID.">
                                <input
                                    className="ent-input"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Например: Уязвимость"
                                    autoFocus
                                />
                            </Field>
                            <Field label="ID сущности" help="PascalCase, до 30 символов.">
                                <input
                                    className="ent-input"
                                    style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                                    value={effectiveId}
                                    onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
                                    placeholder="Vulnerability"
                                />
                                {idError && (
                                    <div className={cx('ent-hint', existingIds.has(effectiveId) ? '' : 'ewiz-error')}>{idError}</div>
                                )}
                            </Field>
                        </div>

                        <div className="ewiz-attrs">
                            <div className="ewiz-attrs__head">
                                <span className="ent-label">Атрибуты ({attrs.length})</span>
                                <button
                                    className="ent-btn ent-btn--sm"
                                    onClick={() => setAttrs((p) => [...p, { id: `attr${p.length + 1}`, dataType: 'String' }])}
                                >+ атрибут</button>
                            </div>
                            {attrs.map((a, i) => (
                                <div key={i} className="ewiz-attr">
                                    <input
                                        className="ent-input ewiz-attr__id"
                                        value={a.id}
                                        placeholder="id"
                                        onChange={(e) => setAttr(i, { id: e.target.value })}
                                    />
                                    <input
                                        className="ent-input ewiz-attr__name"
                                        value={a.name ?? ''}
                                        placeholder="Название"
                                        onChange={(e) => setAttr(i, { name: e.target.value || undefined })}
                                    />
                                    <select
                                        className="ent-select ewiz-attr__type"
                                        value={a.dataType}
                                        onChange={(e) => setAttr(i, { dataType: e.target.value })}
                                    >
                                        {ATTR_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                    <label className="ewiz-attr__req" title="Обязательный (required)">
                                        <input
                                            type="checkbox"
                                            checked={!!a.required}
                                            onChange={(e) => setAttr(i, { required: e.target.checked || undefined })}
                                        /> обяз.
                                    </label>
                                    <button
                                        className="ent-iconbtn ent-iconbtn--danger"
                                        title="Убрать атрибут"
                                        onClick={() => setAttrs((p) => p.filter((_, j) => j !== i))}
                                    >×</button>
                                </div>
                            ))}
                            {attrError && <div className="ent-hint ewiz-error">{attrError}</div>}
                            <div className="ent-hint">
                                Enum/Reference/Identifier потребуют настройки после создания (тип, связанная сущность, шаблон).
                            </div>
                        </div>
                    </div>
                )}

                {step === 1 && (
                    <div className="ewiz-body">
                        <div className="ent-label" style={{ marginBottom: 6 }}>Пресет набора</div>
                        <div className="ent-chips">
                            {WIZARD_PRESETS.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    className="ent-chip ent-chip--click"
                                    title={p.hint}
                                    onClick={() => setFlags((f) => ({ ...f, ...p.flags }))}
                                >{p.label}</button>
                            ))}
                        </div>
                        <div className="ewiz-flags">
                            {([
                                ['includeList', '☰ Список', 'Списочное представление: колонки по атрибутам, фильтр, пагинация.'],
                                ['includeCard', '◈ Карточка', 'Представление сущности: виджеты атрибутов, блок «Информация», панель, формы создания/изменения.'],
                                ['includeActions', '⚡ Действия', 'Создание, изменение, удаление, массовое удаление, открытие панели.'],
                                ['includeMenu', '☰ Меню', 'Пункт корневого меню со ссылкой на список (корень создаётся при отсутствии).'],
                                ['includeExchange', '⇄ Обмен данными', 'Сущность в exchangeSettings: label, forExport по атрибуту name.'],
                            ] as const).map(([key, label, hint]) => (
                                <label key={key} className="ewiz-flag" title={hint}>
                                    <input
                                        type="checkbox"
                                        checked={(flags as any)[key]}
                                        onChange={(e) => setFlags((f) => ({ ...f, [key]: e.target.checked }))}
                                    />
                                    <span className="ewiz-flag__body">
                                        <b>{label}</b>
                                        <span className="ent-hint">{hint}</span>
                                    </span>
                                </label>
                            ))}
                        </div>
                        {!flags.includeList && flags.includeMenu && (
                            <div className="ent-hint ewiz-error">Пункт меню ссылается на список — включите «Список» или отключите «Меню».</div>
                        )}
                        {!flags.includeCard && flags.includeActions && (
                            <div className="ent-hint">Без карточки формы создания/изменения не генерируются — останутся удаление и массовое удаление.</div>
                        )}
                    </div>
                )}

                {step === 2 && (
                    <div className="ewiz-body">
                        <div className="ent-hint" style={{ marginBottom: 8 }}>
                            Будет создано: <b>{toCreate}</b> · уже есть (пропуск): <b>{plan.length - toCreate}</b>.
                            Всё применяется одним действием — отмена Ctrl+Z.
                        </div>
                        <div className="ewiz-plan">
                            {plan.map((p, i) => (
                                <div key={`${p.section}-${p.id}-${i}`} className={cx('ewiz-plan__row', p.exists && 'ewiz-plan__row--skip')}>
                                    <span className="ewiz-plan__section">{p.section}</span>
                                    <code className="ewiz-plan__id">{p.id}</code>
                                    <span className="ewiz-plan__title">{p.title}</span>
                                    <span className={cx('ent-pill', p.exists ? '' : 'ent-pill--draft')}>
                                        {p.exists ? 'пропуск' : 'создать'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="ent-modal__actions">
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <div style={{ flex: 1 }} />
                    {step > 0 && (
                        <button className="ent-btn" onClick={() => setStep((step - 1) as Step)}>← Назад</button>
                    )}
                    {step === 0 && (
                        <button className="ent-btn ent-btn--primary" disabled={idBlocks || !!attrError || attrs.length === 0} onClick={() => setStep(1)}>
                            Далее →
                        </button>
                    )}
                    {step === 1 && (
                        <button className="ent-btn ent-btn--primary" disabled={!flags.includeList && flags.includeMenu} onClick={() => setStep(2)}>
                            Превью →
                        </button>
                    )}
                    {step === 2 && (
                        <button className="ent-btn ent-btn--primary" disabled={toCreate === 0} onClick={apply}>
                            ⚡ Создать {toCreate} элементов
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

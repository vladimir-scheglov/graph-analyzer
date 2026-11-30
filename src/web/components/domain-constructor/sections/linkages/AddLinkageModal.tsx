import { useEffect, useMemo, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import { EntitySelect } from '../../ui/EntitySelect';
import { toast } from '../../ui/toast';
import { suggestId } from '../entities/entity-utils';
import { cx, Field, InlineText, Segmented, Switch } from '../entities/ui';
import { addLinkage, validateLinkageDraft } from './linkages-handlers';
import { LINKAGE_TYPES, shortRef, typeMeta, type LinkageType } from './linkage-model';
import {
    findDuplicateLinkages, linkageCountWord, suggestLinkageNames,
} from './linkage-suggest';

type Preset = 'empty' | 'period' | 'hierarchy';

const PRESETS: Array<{ value: Preset; label: string; hint: string }> = [
    { value: 'empty', label: 'Пустая', hint: 'Только стороны и названия — атрибуты добавите сами' },
    { value: 'period', label: 'С периодом действия', hint: 'Поля «Действует с», «Действует по» и интервал' },
    { value: 'hierarchy', label: 'Иерархия 1–N', hint: 'Тип 1–N для древовидных связей' },
];

interface Props {
    open: boolean;
    onClose: () => void;
    presetSide1?: string;
    presetSide2?: string;
    onCreated?: (linkageId: string) => void;
    /** Переход к существующей связи из детектора дублей. */
    onOpenLinkage?: (linkageId: string) => void;
    title?: string;
}

const eq = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const AddLinkageModal: FC<Props> = ({
    open, onClose, presetSide1, presetSide2, onCreated, onOpenLinkage, title,
}) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const select = useEditorStore((s) => s.select);

    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [side1, setSide1] = useState<string | null>(null);
    const [side2, setSide2] = useState<string | null>(null);
    const [type, setType] = useState<LinkageType>('1_n');
    const [undirected, setUndirected] = useState(false);
    const [nf1, setNf1] = useState('');
    const [nf2, setNf2] = useState('');
    const [nf1Auto, setNf1Auto] = useState(true);
    const [nf2Auto, setNf2Auto] = useState(true);
    const [ackDuplicates, setAckDuplicates] = useState(false);
    const [useForSearch, setUseForSearch] = useState(false);
    const [preset, setPreset] = useState<Preset>('empty');

    useEffect(() => {
        if (!open) return;
        setName(''); setId(''); setIdTouched(false);
        setSide1(presetSide1 ?? null);
        setSide2(presetSide2 ?? null);
        setType('1_n'); setUndirected(false);
        setNf1(''); setNf2(''); setNf1Auto(true); setNf2Auto(true);
        setAckDuplicates(false); setUseForSearch(false); setPreset('empty');
    }, [open, presetSide1, presetSide2]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    // Новая пара сторон / тип — решение о дубле принимаем заново.
    useEffect(() => { setAckDuplicates(false); }, [side1, side2, type, undirected]);

    const existingIds = useMemo(() => new Set([
        ...schema.entities.map((e) => e.id),
        ...schema.linkages.map((l) => l.id),
    ]), [schema]);

    const entityLabel = (ref: string | null): string => {
        if (!ref) return '';
        const local = shortRef(ref);
        return schema.entities.find((e) => e.id.toLowerCase() === local.toLowerCase())?.name || local;
    };

    const isUndirected = type === 'n_n' && undirected;
    const bothSides = !!side1 && !!side2;

    const suggestions = useMemo(() => suggestLinkageNames({
        type,
        undirected: isUndirected,
        side1Name: entityLabel(side1),
        side2Name: entityLabel(side2),
    }), [type, isUndirected, side1, side2, schema.entities]); // eslint-disable-line react-hooks/exhaustive-deps

    const verbSuggestion = suggestions[0];
    const nameFrom1 = nf1Auto ? (bothSides ? verbSuggestion.s1 : '') : nf1;
    const nameFrom2 = nf2Auto ? (bothSides ? verbSuggestion.s2 : '') : nf2;
    const autoActive = bothSides && nf1Auto && nf2Auto;

    const autoId = useMemo(() => {
        if (name.trim()) return suggestId(name, 'pascal', existingIds, 'Linkage');
        if (side1 && side2) {
            return suggestId(`${shortRef(side1)}_${shortRef(side2)}`, 'pascal', existingIds, 'Linkage');
        }
        return '';
    }, [name, side1, side2, existingIds]);

    const effectiveId = idTouched ? id : autoId;

    const duplicates = useMemo(() => findDuplicateLinkages(schema, {
        side1: side1 ?? '',
        side2: side2 ?? '',
        type,
        undirected: isUndirected,
        nameFrom: { side1: nameFrom1, side2: nameFrom2 },
    }), [schema, side1, side2, type, isUndirected, nameFrom1, nameFrom2]);

    const hasExact = duplicates.some((d) => d.exact);
    const duplicateGate = hasExact && !ackDuplicates;

    const validation = useMemo(() => validateLinkageDraft({
        id: effectiveId,
        side1: side1 ?? '',
        side2: side2 ?? '',
        type,
        undirected,
        nameFrom: { side1: nameFrom1, side2: nameFrom2 },
        existingIds,
    }), [effectiveId, side1, side2, type, undirected, nameFrom1, nameFrom2, existingIds]);

    const canSubmit = validation.errors.length === 0 && !duplicateGate;

    if (!open) return null;

    const applySuggestion = (s1: string, s2: string) => {
        setNf1(s1); setNf2(s2);
        setNf1Auto(eq(s1, verbSuggestion.s1));
        setNf2Auto(eq(s2, verbSuggestion.s2));
    };

    const commitNameFrom = (side: 1 | 2, value: string) => {
        const suggested = side === 1 ? verbSuggestion.s1 : verbSuggestion.s2;
        const keepAuto = value.trim() !== '' && eq(value, suggested);
        if (side === 1) { setNf1(value); setNf1Auto(keepAuto); }
        else { setNf2(value); setNf2Auto(keepAuto); }
    };

    const swapSides = () => {
        const a = side1; const b = side2;
        const v1 = nameFrom1; const v2 = nameFrom2;
        setSide1(b); setSide2(a);
        setNf1(v2); setNf2(v1);
        setNf1Auto(false); setNf2Auto(false);
    };

    const openExisting = (linkageId: string) => {
        select(`linkage:${linkageId}`);
        onOpenLinkage?.(linkageId);
        onClose();
    };

    const submit = () => {
        if (!canSubmit) return;
        const attributes: Array<Record<string, unknown>> = [];
        if (preset === 'period') {
            attributes.push(
                { id: 'validFrom', dataType: 'Timestamp', name: 'Действует с' },
                { id: 'validTo', dataType: 'Timestamp', name: 'Действует по' },
                { id: 'activePeriod', dataType: 'TimestampRange', name: 'Период действия' },
            );
        }
        const newId = effectiveId;
        commit((d) => addLinkage(d, {
            id: newId,
            side1: side1!,
            side2: side2!,
            type: preset === 'hierarchy' ? '1_n' : type,
            name: name.trim() || undefined,
            undirected: isUndirected,
            nameFrom: { side1: nameFrom1.trim(), side2: nameFrom2.trim() },
            useForSearch,
            attributes,
        }));
        select(`linkage:${newId}`);
        toast.success(
            `Связь «${newId}» создана`,
            attributes.length ? `Добавлено атрибутов: ${attributes.length}` : undefined,
        );
        onCreated?.(newId);
        onClose();
    };

    const symmetric = bothSides && side1!.toLowerCase() === side2!.toLowerCase();
    const directed = !isUndirected;

    return (
        <div className="ent-modal-backdrop" onClick={onClose}>
            <div className="ent-modal ent-modal--wide ent-scroll ent" onClick={(e) => e.stopPropagation()}>
                <h3 className="ent-modal__title">{title ?? 'Новая связь'}</h3>

                {presetSide1 && (
                    <div className="ent-banner lnk-modal__preset">
                        ⇄ Сторона 1 — <b>{entityLabel(presetSide1)}</b>. Выберите вторую сторону:
                        названия сторон подставятся автоматически по типу связи.
                    </div>
                )}

                <div className="ent-ov__grid">
                    <Field label="Название связи" hint="Можно на русском — ID предложится автоматически">
                        <InlineText
                            value={name}
                            onCommit={setName}
                            placeholder="Например: Инцидент содержит индикатор"
                            autoFocus={!presetSide1}
                        />
                    </Field>
                    <Field
                        label="ID (Data ID, ≤ 30)"
                        help="Должен быть уникален среди сущностей и связей домена. Латиница, цифры и подчёркивание."
                    >
                        <input
                            className="ent-input"
                            style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                            value={effectiveId}
                            placeholder="Incident_Ioc"
                            autoFocus={!!presetSide1}
                            onChange={(e) => { setIdTouched(true); setId(e.target.value); }}
                            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && canSubmit) submit(); }}
                        />
                    </Field>
                </div>

                <div className="ent-ov__grid" style={{ marginTop: 12 }}>
                    <Field
                        label="Сущность стороны 1"
                        actions={presetSide1 && side1 === presetSide1
                            ? <span className="ent-pill ent-pill--accent">текущая</span> : undefined}
                    >
                        <EntitySelect value={side1} onChange={setSide1} placeholder="— выберите —" />
                    </Field>
                    <Field label="Сущность стороны 2">
                        <EntitySelect value={side2} onChange={setSide2} placeholder="— выберите —" />
                    </Field>
                </div>

                {duplicates.length > 0 && (
                    <div className={cx('lnk-dupes', hasExact && 'lnk-dupes--exact')}>
                        <div className="lnk-dupes__head">
                            <span className="lnk-dupes__icon" aria-hidden="true">{hasExact ? '⚠' : 'ℹ'}</span>
                            <span className="lnk-dupes__title">
                                Между этими сущностями уже есть {duplicates.length === 1 ? 'связь' : `${duplicates.length} ${linkageCountWord(duplicates.length)}`}
                                {duplicates.length === 1 && (
                                    <> <b>{duplicates[0].linkage.name || duplicates[0].linkage.id}</b>
                                        {' '}({typeMeta(duplicates[0].linkage.type).label})</>
                                )}
                            </span>
                            <span className="lnk-dupes__hint">
                                {hasExact
                                    ? 'Похоже на дубль. Откройте существующую связь или подтвердите, что нужен отдельный смысл отношения.'
                                    : 'Проверьте, не описывает ли существующая связь то же отношение.'}
                            </span>
                        </div>

                        {duplicates.map((d) => {
                            const meta = typeMeta(d.linkage.type);
                            const attrs = d.linkage.attributes?.length ?? 0;
                            return (
                                <div key={d.linkage.id} className={cx('lnk-dupe', d.exact && 'lnk-dupe--exact')}>
                                    <span
                                        className={cx('lnk-dupe__dir', d.sameDirection ? 'lnk-dupe__dir--same' : 'lnk-dupe__dir--rev')}
                                        title={d.sameDirection
                                            ? 'Стороны в том же направлении'
                                            : 'Стороны в обратном направлении'}
                                    >{d.sameDirection ? '→' : '←'}</span>
                                    <span className="lnk-dupe__main">
                                        <span className="lnk-dupe__name">{d.linkage.name || d.linkage.id}</span>
                                        <code className="lnk-dupe__id">{d.linkage.id}</code>
                                    </span>
                                    <span
                                        className="ent-pill"
                                        style={{
                                            color: `var(${meta.hue})`,
                                            borderColor: `color-mix(in srgb, var(${meta.hue}) 45%, transparent)`,
                                        }}
                                    >{meta.glyph} {meta.label}</span>
                                    {d.linkage.type === 'n_n' && d.linkage.undirected && (
                                        <span className="ent-pill" title="Ненаправленная">⇄</span>
                                    )}
                                    <span className="lnk-dupe__verbs" title="Названия сторон существующей связи">
                                        {d.linkage.nameFrom?.side1 || '—'} / {d.linkage.nameFrom?.side2 || '—'}
                                    </span>
                                    {d.sameVerbs && <span className="ent-pill ent-pill--warn">те же названия</span>}
                                    {attrs > 0 && <span className="ent-pill">{attrs} атр.</span>}
                                    <button className="ent-btn ent-btn--sm" onClick={() => openExisting(d.linkage.id)}>
                                        Открыть →
                                    </button>
                                </div>
                            );
                        })}

                        {hasExact && (
                            <label className="lnk-dupes__ack">
                                <input
                                    type="checkbox"
                                    className="ent-check"
                                    checked={ackDuplicates}
                                    onChange={(e) => setAckDuplicates(e.target.checked)}
                                />
                                <span>
                                    Нужна <b>отдельная</b> связь — смысл отношения отличается от существующей
                                </span>
                            </label>
                        )}
                    </div>
                )}

                <div className="lnk-naming">
                    <div className="lnk-naming__head">
                        <span className="lnk-naming__title">Названия сторон</span>
                        {autoActive && (
                            <span className="lnk-naming__auto" title="Подставлено по типу связи и именам сущностей">
                                ✦ авто
                            </span>
                        )}
                        <span className="lnk-naming__hint">
                            Что увидит пользователь на карточке каждой сущности
                        </span>
                        <div className="ent-toolbar__spacer" />
                        <button
                            type="button"
                            className="ent-iconbtn"
                            disabled={!bothSides}
                            title="Поменять стороны и названия местами"
                            onClick={swapSides}
                        >⇄</button>
                    </div>

                    {bothSides && (
                        <div className="lnk-naming__chips">
                            {suggestions.map((s) => {
                                const active = eq(nameFrom1, s.s1) && eq(nameFrom2, s.s2);
                                const clash = directed && eq(s.s1, s.s2);
                                return (
                                    <button
                                        key={s.key}
                                        type="button"
                                        className={cx(
                                            'lnk-namechip',
                                            active && 'lnk-namechip--on',
                                            clash && 'lnk-namechip--clash',
                                        )}
                                        title={clash
                                            ? symmetric
                                                ? 'У симметричной направленной связи названия сторон должны различаться'
                                                : 'Совпадающие названия сторон скрывают направление отношения'
                                            : s.hint}
                                        onClick={() => applySuggestion(s.s1, s.s2)}
                                    >
                                        <span className="lnk-namechip__label">
                                            {s.recommended && <span className="lnk-namechip__star">★</span>}
                                            {s.label}
                                            {clash && <span className="lnk-namechip__warn">⚠</span>}
                                        </span>
                                        <span className="lnk-namechip__hint">{s.hint}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className="ent-ov__grid">
                        <Field
                            label={`Со стороны 1${side1 ? ` · ${entityLabel(side1)}` : ''}`}
                            actions={!nf1Auto && bothSides && (
                                <button
                                    type="button"
                                    className="ent-linkbtn"
                                    title="Вернуть автоподстановку"
                                    onClick={() => setNf1Auto(true)}
                                >↺ авто</button>
                            )}
                        >
                            <InlineText
                                value={nameFrom1}
                                onCommit={(v) => commitNameFrom(1, v)}
                                placeholder={bothSides ? verbSuggestion.s1 : 'Содержит'}
                            />
                        </Field>
                        <Field
                            label={`Со стороны 2${side2 ? ` · ${entityLabel(side2)}` : ''}`}
                            actions={!nf2Auto && bothSides && (
                                <button
                                    type="button"
                                    className="ent-linkbtn"
                                    title="Вернуть автоподстановку"
                                    onClick={() => setNf2Auto(true)}
                                >↺ авто</button>
                            )}
                        >
                            <InlineText
                                value={nameFrom2}
                                onCommit={(v) => commitNameFrom(2, v)}
                                placeholder={bothSides ? verbSuggestion.s2 : 'Входит в'}
                            />
                        </Field>
                    </div>
                </div>

                <Field label="Тип связи" full>
                    <Segmented
                        className="ent-seg--wide"
                        active={preset === 'hierarchy' ? '1_n' : type}
                        onChange={(k) => { setType(k as LinkageType); if (k !== 'n_n') setUndirected(false); }}
                        tabs={LINKAGE_TYPES.map((t) => ({ key: t.value, label: `${t.glyph} ${t.label}`, title: t.hint }))}
                    />
                </Field>

                <div className="lnk-modal__flags">
                    <Switch
                        checked={isUndirected}
                        disabled={type !== 'n_n'}
                        onChange={setUndirected}
                        label={type === 'n_n' ? 'Ненаправленная связь' : 'Ненаправленная — только для N–N'}
                    />
                    <Switch checked={useForSearch} onChange={setUseForSearch} label="Доступна для поиска" />
                </div>

                <Field label="Стартовый набор полей" full>
                    <div className="lnk-presets">
                        {PRESETS.map((p) => (
                            <button
                                key={p.value}
                                type="button"
                                className={cx('lnk-preset', preset === p.value && 'lnk-preset--on')}
                                onClick={() => {
                                    setPreset(p.value);
                                    if (p.value === 'hierarchy') { setType('1_n'); setUndirected(false); }
                                }}
                            >
                                <b>{p.label}</b>
                                <span className="ent-hint">{p.hint}</span>
                            </button>
                        ))}
                    </div>
                </Field>

                {validation.warnings.length > 0 && (
                    <div className="ent-banner">
                        <ul className="lnk-errors">
                            {validation.warnings.map((w, i) => <li key={i}>{w}</li>)}
                        </ul>
                    </div>
                )}

                <div className="ent-modal__actions">
                    {duplicateGate && (
                        <span className="ent-hint lnk-dupes__gate">
                            Подтвердите отдельный смысл связи или откройте существующую
                        </span>
                    )}
                    <span style={{ flex: 1 }} />
                    <button className="ent-btn" onClick={onClose}>Отмена</button>
                    <button
                        className={cx('ent-btn', 'ent-btn--primary', duplicateGate && 'ent-btn--muted')}
                        disabled={!canSubmit}
                        onClick={submit}
                    >
                        {hasExact ? 'Создать ещё одну связь' : 'Создать связь'}
                    </button>
                </div>
            </div>
        </div>
    );
};
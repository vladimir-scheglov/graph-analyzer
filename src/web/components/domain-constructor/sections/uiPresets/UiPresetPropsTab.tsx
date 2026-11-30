import { useEffect, useState, type FC } from 'react';
import { useEditorStore } from '../../store/editor-store';
import type { UiPresetSchema } from '../../types';
import { cx, Field, FormSection, InlineText, IssueList, Switch } from '../entities/ui';
import {
    addPresetProp, convertPropsArrayToObject, removePresetProp,
    removeUiPresetField, renamePresetProp, setPresetPropValue,
} from './uiPresets-handlers';
import {
    KNOWN_PROPS, parsePropValue, presetPreviewStyle, propValueToString,
    type UiPresetIssue,
} from './uiPreset-model';

interface Props {
    preset: UiPresetSchema;
    issues: UiPresetIssue[];
}

const PropRow: FC<{
    presetId: string;
    propKey: string;
    value: unknown;
}> = ({ presetId, propKey, value }) => {
    const commit = useEditorStore((s) => s.commit);
    const def = KNOWN_PROPS.find((p) => p.key === propKey);
    const [text, setText] = useState(propValueToString(value));

    useEffect(() => { setText(propValueToString(value)); }, [value]);

    const commitText = (v: string) => {
        commit((d) => setPresetPropValue(d, presetId, propKey, parsePropValue(v)));
    };

    const isBool = typeof value === 'boolean' || def?.kind === 'bool';
    const isColor = def?.kind === 'color';

    return (
        <div className="uip-prop">
            <div className="uip-prop__key">
                <InlineText
                    mono
                    value={propKey}
                    validate={(v) => (!v.trim() ? 'Имя обязательно' : null)}
                    onCommit={(v) => {
                        if (v !== propKey) commit((d) => renamePresetProp(d, presetId, propKey, v));
                    }}
                />
                {def && <span className="ent-hint" title={def.hint}>{def.label}</span>}
            </div>
            <div className="uip-prop__value">
                {isBool ? (
                    <Switch
                        small
                        checked={value === true || value === 'true'}
                        onChange={(v) => commit((d) => setPresetPropValue(d, presetId, propKey, v))}
                        label={value === true || value === 'true' ? 'true' : 'false'}
                    />
                ) : (
                    <>
                        {isColor && (
                            <input
                                type="color"
                                className="uip-prop__swatch"
                                value={/^#[0-9a-f]{6}$/i.test(text) ? text : '#888888'}
                                title="Выбрать цвет"
                                onChange={(e) => {
                                    setText(e.target.value);
                                    commit((d) => setPresetPropValue(d, presetId, propKey, e.target.value));
                                }}
                            />
                        )}
                        <input
                            className="ent-input uip-prop__input"
                            value={text}
                            placeholder={def?.example ?? 'значение'}
                            onChange={(e) => setText(e.target.value)}
                            onBlur={() => commitText(text)}
                            onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') { commitText(text); (e.target as HTMLInputElement).blur(); }
                            }}
                        />
                    </>
                )}
            </div>
            <button
                className="ent-iconbtn ent-iconbtn--danger"
                title="Удалить свойство"
                onClick={() => commit((d) => removePresetProp(d, presetId, propKey))}
            >×</button>
        </div>
    );
};

export const UiPresetPropsTab: FC<Props> = ({ preset, issues }) => {
    const commit = useEditorStore((s) => s.commit);
    const [newKey, setNewKey] = useState('');
    const [newValue, setNewValue] = useState('');

    const entries = Object.entries(preset.props ?? {});
    const missingKnown = KNOWN_PROPS.filter((p) => !(p.key in (preset.props ?? {})));
    const preview = presetPreviewStyle(preset.props ?? {});
    const collapsed = preset.props?.collapsed === true || preset.props?.collapsed === 'true';

    const addProp = (key: string, value: unknown) => {
        commit((d) => addPresetProp(d, preset.id, key, value));
    };

    return (
        <div className="act-params">
            {issues.length > 0 && <IssueList issues={issues} />}

            {preset.propsArray ? (
                <FormSection title="props — массив объектов" icon="⚠" hint="Альтернативная форма из zod. Конструктор редактирует объектную форму.">
                    <div className="ent-banner">
                        <span>Свойства заданы массивом ({preset.propsArray.length} объектов). Конвертируйте в объект для редактирования.</span>
                        <button
                            className="ent-btn ent-btn--primary ent-btn--sm"
                            onClick={() => commit((d) => convertPropsArrayToObject(d, preset.id))}
                        >Конвертировать в объект</button>
                    </div>
                    <pre className="uip-json">{JSON.stringify(preset.propsArray, null, 2)}</pre>
                </FormSection>
            ) : (
                <>
                    <FormSection title="Превью" icon="◉" hint="Так пресет выглядит на тексте (визуализируются CSS-свойства).">
                        <div className="uip-preview">
                            <span className="uip-preview__sample" style={preview}>
                                Образец текста пресета «{preset.id}»
                            </span>
                            {collapsed && <span className="ent-pill">▸ группа свёрнута</span>}
                            {entries.length === 0 && <span className="ent-hint">Свойств нет — превью не изменено.</span>}
                        </div>
                    </FormSection>

                    <FormSection title={`Свойства (${entries.length})`} icon="⌘" hint="Используются CSS-обозначения: цвет, начертание, заливка, свёрнутость группы.">
                        {entries.length === 0 && (
                            <div className="ent-hint">Добавьте свойства ниже или выберите готовое из каталога.</div>
                        )}
                        {entries.map(([k, v]) => (
                            <PropRow key={k} presetId={preset.id} propKey={k} value={v} />
                        ))}

                        <div className="uip-addprop">
                            <input
                                className="ent-input"
                                list="uip-known-props"
                                placeholder="свойство (color, font-weight…)"
                                value={newKey}
                                onChange={(e) => setNewKey(e.target.value)}
                                onKeyDown={(e) => e.stopPropagation()}
                            />
                            <datalist id="uip-known-props">
                                {KNOWN_PROPS.map((p) => (
                                    <option key={p.key} value={p.key}>{p.label} — {p.hint}</option>
                                ))}
                            </datalist>
                            <input
                                className="ent-input"
                                placeholder="значение"
                                value={newValue}
                                onChange={(e) => setNewValue(e.target.value)}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter' && newKey.trim()) {
                                        addProp(newKey.trim(), parsePropValue(newValue));
                                        setNewKey(''); setNewValue('');
                                    }
                                }}
                            />
                            <button
                                className="ent-btn ent-btn--primary ent-btn--sm"
                                disabled={!newKey.trim()}
                                onClick={() => {
                                    addProp(newKey.trim(), parsePropValue(newValue));
                                    setNewKey(''); setNewValue('');
                                }}
                            >+ добавить</button>
                        </div>

                        {missingKnown.length > 0 && (
                            <div className="ent-chips" style={{ marginTop: 8 }}>
                                <span className="ent-hint">Из каталога:</span>
                                {missingKnown.map((p) => (
                                    <button
                                        key={p.key}
                                        type="button"
                                        className="ent-chip ent-chip--click"
                                        title={`${p.hint} (пример: ${p.example})`}
                                        onClick={() => addProp(p.key, parsePropValue(p.example))}
                                    >+ {p.key}</button>
                                ))}
                            </div>
                        )}
                    </FormSection>
                </>
            )}

            {(preset.name || preset.description) && (
                <FormSection title="Неподдерживаемые поля" icon="⚠" hint="В zod-схеме платформы у пресета только id и props.">
                    <div className="ent-banner">
                        Поля {preset.name ? 'name' : ''}{preset.name && preset.description ? ' и ' : ''}{preset.description ? 'description' : ''} платформа игнорирует.
                    </div>
                    <div className="ent-chips" style={{ marginTop: 8 }}>
                        {preset.name && (
                            <button className="ent-btn ent-btn--danger ent-btn--sm"
                                onClick={() => commit((d) => removeUiPresetField(d, preset.id, 'name'))}
                            >× Удалить name</button>
                        )}
                        {preset.description && (
                            <button className="ent-btn ent-btn--danger ent-btn--sm"
                                onClick={() => commit((d) => removeUiPresetField(d, preset.id, 'description'))}
                            >× Удалить description</button>
                        )}
                    </div>
                </FormSection>
            )}
        </div>
    );
};

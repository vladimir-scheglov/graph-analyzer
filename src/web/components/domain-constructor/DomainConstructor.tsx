import { useCallback, useEffect, useMemo, useRef, useState, type FC } from 'react';
import { debounce } from './yaml/debounce';
import { useEditorStore } from './store/editor-store';
import { EntitiesSection } from './sections/entities/EntitiesSection';
import { ModelIndexLike } from './resolver/ref-resolver';
import { ModelIndex } from '../../../shared/model-types';
import { DataTypesSection } from './sections/dataTypes/DataTypesSection';
import { SequencesSection } from './sections/sequences/SequencesSection';
import { CounterColorPatternsSection } from './sections/counterColorPatterns/CounterColorPatternsSection';
import { LinkagesSection } from './sections/linkages/LinkagesSection';
import { MenusSection } from './sections/menus/MenusSection';
import { ActionsSection } from './sections/actions/ActionsSection';
import { TransitiveLinkagesSection } from './sections/transitiveLinkages/TransitiveLinkagesSection';
import { ViewsSection } from './sections/views/ViewsSection';
import { DataRulesSection } from './sections/dataRules/DataRulesSection';
import { UiRulesSection } from './sections/uiRules/UiRulesSection';
import { UiPresetsSection } from './sections/uiPresets/UiPresetsSection';
import { TreesSection } from './sections/trees/TreesSection';
import { MixinsSection } from './sections/mixins/MixinsSection';
import { WidgetsSection } from './sections/widgets/WidgetsSection';
import { ExchangeSettingsSection } from './sections/exchangeSettings/ExchangeSettingsSection';
import { YamlDocument } from './yaml/document';
import { MetadataSection } from './sections/metadata/MetadataSection';
import { SectionNavigator } from './ui/SectionNavigator';
import { MIcon } from '../common/MIcon';
import { ToastContainer } from './ui/ToastContainer';
import { toast } from './ui/toast';
import { DomainGraph } from './graph/DomainGraph';
import {
    EVT_CONSTRUCTOR_FLUSH, flushPendingCommits,
    type ConstructorFlushDetail,
} from './ui/pending-commit';

// ============ Типы ============

const TABS = [
    { key: 'metadata', label: 'Метаданные' },
    { key: 'entities', label: 'Сущности' },
    { key: 'dataTypes', label: 'Расширенные атрибуты' },
    { key: 'linkages', label: 'Связи' },
    { key: 'transitiveLinkages', label: 'Транзитивные связи' },
    { key: 'trees', label: 'Деревья' },
    { key: 'actions', label: 'Действия' },
    { key: 'views', label: 'Формы и представления' },
    { key: 'menus', label: 'Разделы меню' },
    { key: 'dataRules', label: 'Правила данных' },
    { key: 'uiRules', label: 'UI-правила' },
    { key: 'uiPresets', label: 'Пресеты UI' },
    { key: 'mixins', label: 'Примеси' },
    { key: 'sequences', label: 'Последовательности' },
    { key: 'counterColorPatterns', label: 'Цветовые схемы' },
    { key: 'exchangeSettings', label: 'Обмен данными' },
] as const;


type TabKey = (typeof TABS)[number]['key'];

/** Префикс ключа выделения → секция для хлебных крошек. */
const CRUMB_SECTIONS: Record<string, { tab: string; label: string }> = {
    entity: { tab: 'entities', label: 'Сущности' },
    dataType: { tab: 'dataTypes', label: 'Типы данных' },
    linkage: { tab: 'linkages', label: 'Связи' },
    transitive: { tab: 'transitiveLinkages', label: 'Транзитивные связи' },
    tree: { tab: 'trees', label: 'Деревья' },
    action: { tab: 'actions', label: 'Действия' },
    view: { tab: 'views', label: 'Представления' },
    menu: { tab: 'menus', label: 'Меню' },
    dataRule: { tab: 'dataRules', label: 'Правила данных' },
    uiRule: { tab: 'uiRules', label: 'UI-правила' },
    uiPreset: { tab: 'uiPresets', label: 'Пресеты UI' },
    mixin: { tab: 'mixins', label: 'Примеси' },
    sequence: { tab: 'sequences', label: 'Последовательности' },
    counterColorPattern: { tab: 'counterColorPatterns', label: 'Цветовые схемы' },
    exchange: { tab: 'exchangeSettings', label: 'Обмен данными' },
};

// ============ Основной компонент ============

export interface DomainConstructorProps {
    /** YAML-текст схемы домена. */
    yaml: string;
    /** Глобальный ModelIndex (статичен до серверного сохранения). */
    modelIndex: ModelIndex;
    /** Колбэк с новым YAML (debounce внутри компонента, 400ms). */
    onChange: (yaml: string) => void;
    /** Схема уже опубликована → блокировки id/порядка и т.д. */
    isPublished?: boolean;
    /** Задержка onChange, мс. По умолчанию 400. */
    debounceMs?: number;
    /** Класс для внешней стилизации корня. */
    className?: string;
    initialTab?: TabKey;
    /** Режим «Карта»: граф домена вместо секций (переключается снаружи). */
    mapMode?: boolean;
}

export const DomainConstructor: FC<DomainConstructorProps> = ({
    yaml,
    modelIndex,
    onChange,
    isPublished = false,
    debounceMs = 400,
    className,
    initialTab = 'entities',
    mapMode = false,
}) => {
    // ---------- Store ----------
    const schema = useEditorStore((s) => s.schema);
    const doc = useEditorStore((s) => s.doc);
    const structuralErrors = useEditorStore((s) => s.structuralErrors);
    const initialized = useEditorStore((s) => s.initialized);
    const activeTab = useEditorStore((s) => s.activeTab);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const init = useEditorStore((s) => s.init);

    // ---------- onChange (debounced) ----------
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const lastEmittedYamlRef = useRef<string | null>(null);

    const emitChange = useMemo(
        () => debounce<string>((v) => {
            lastEmittedYamlRef.current = v;
            onChangeRef.current(v);
        }, debounceMs),
        [debounceMs],
    );

    // ── Мгновенная отдача YAML по запросу (без дебаунса) ──
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent<ConstructorFlushDetail>).detail ?? {};
            detail.accept?.();

            // 1) уводим фокус — естественный UX, поле выходит из режима правки
            const active = document.activeElement;
            if (active instanceof HTMLElement && active !== document.body) {
                try { active.blur(); } catch { /* noop */ }
            }

            // 2) коммитим ВСЕ грязные поля, а не только focused
            flushPendingCommits();

            // 3) источник истины — doc, а не буфер дебаунсера
            emitChange.cancel();
            let yaml: string | null = null;
            try {
                yaml = useEditorStore.getState().doc.toString();
                // критично: иначе init-эффект пересоздаст doc и побьёт !rql-блоки
                lastEmittedYamlRef.current = yaml;
                onChangeRef.current(yaml);
            } catch (err) {
                console.error('[constructor-flush] emit failed', err);
            }

            // 4) подтверждение после кадра — родитель успел применить setContent
            requestAnimationFrame(() => detail.done?.(yaml));
        };

        document.addEventListener(EVT_CONSTRUCTOR_FLUSH, handler);
        return () => document.removeEventListener(EVT_CONSTRUCTOR_FLUSH, handler);
    }, [emitChange]);

    // ---------- Локальный UI-стейт ---------

    const undoStack = useEditorStore((s) => s.undoStack);
    const redoStack = useEditorStore((s) => s.redoStack);
    const canUndo = undoStack.length > 0;
    const canRedo = redoStack.length > 0;
    const goBack = useEditorStore((s) => s.goBack);
    const goForward = useEditorStore((s) => s.goForward);
    const canBack = useEditorStore((s) => s.navBack.length > 0);
    const canForward = useEditorStore((s) => s.navForward.length > 0);

    // ---------- Разворот центральной панели секции на весь экран ----------
    const [sectionFullscreen, setSectionFullscreen] = useState(false);

    useEffect(() => {
        if (mapMode) setSectionFullscreen(false);
    }, [mapMode]);

    // .help-modal редактора навсегда сохраняет transform из entrance-анимации —
    // он стал бы containing block для fixed-панели и обрезал бы её. Снимаем
    // transform только на время разворота (DOM не переносим — state секций цел).
    useEffect(() => {
        const on = sectionFullscreen && !mapMode;
        document.body.classList.toggle('dc-section-fullscreen', on);
        return () => document.body.classList.remove('dc-section-fullscreen');
    }, [sectionFullscreen, mapMode]);

    useEffect(() => {
        if (!sectionFullscreen) return;
        const handler = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            // Вложенные оверлеи закрывают только себя — не перехватываем их Esc.
            if (document.querySelector('.ent-modal-backdrop, .st-modal-overlay, .help-overlay--above-yaml')) return;
            const t = e.target as HTMLElement | null;
            if (
                t &&
                (t.tagName === 'INPUT' ||
                    t.tagName === 'TEXTAREA' ||
                    t.isContentEditable ||
                    t.closest('.monaco-editor'))
            ) {
                return;
            }
            setSectionFullscreen(false);
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [sectionFullscreen]);

    const handleUndo = useCallback(() => {
        if (!canUndo) return;
        emitChange.flush();
        useEditorStore.getState().undo();
        toast.info('Отменено');
    }, [canUndo, emitChange]);

    const handleRedo = useCallback(() => {
        if (!canRedo) return;
        emitChange.flush();
        useEditorStore.getState().redo();
        toast.info('Повторено');
    }, [canRedo, emitChange]);

    // Горячие клавиши (только в режиме секций, не на Карте)
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (mapMode) return;
            const mod = e.metaKey || e.ctrlKey;
            if (!mod) return;

            // Не перехватываем, если фокус в Monaco / input / textarea
            const target = e.target as HTMLElement | null;
            if (target) {
                const tag = target.tagName.toLowerCase();
                if (
                    tag === 'input' ||
                    tag === 'textarea' ||
                    target.isContentEditable ||
                    target.classList.contains('monaco-editor') ||
                    target.closest('.monaco-editor')
                ) {
                    return;
                }
            }

            if (e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
            } else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') {
                e.preventDefault();
                handleRedo();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [handleUndo, handleRedo, mapMode]);

    // ---------- Init ----------
    // Переинициализация — только при смене yaml «снаружи» (не от нашего onChange).
    const initialYamlRef = useRef<string | null>(null);
    const initialModelIndexRef = useRef<string | null>(null);

    useEffect(() => {
        if (!modelIndex?.generatedAt) return;
        const modelKey = modelIndex.generatedAt;
        if (
            initialYamlRef.current === yaml &&
            initialModelIndexRef.current === modelKey
        ) {
            return; // ничего не поменялось
        }

        // ⚠ Если yaml — это наш последний emit, store уже знает состояние.
        // Пересоздавать doc НЕ надо — иначе сломаем !rql-блоки, которые
        // doc.toString() отдал в неидеальном виде.
        if (yaml === lastEmittedYamlRef.current) {
            initialYamlRef.current = yaml;
            initialModelIndexRef.current = modelKey;
            // Документ не трогаем, но модель инсталляции могла обновиться
            // (серверное сохранение) — иначе бейджи и пикеры устареют.
            useEditorStore.getState().refreshModelIndex(modelIndex as ModelIndexLike);
            return;
        }

        initialYamlRef.current = yaml;
        initialModelIndexRef.current = modelKey;

        init({
            yaml,
            modelIndex: modelIndex as ModelIndexLike,
            isPublished,
            initialTab,
            onYamlChange: emitChange,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [yaml, modelIndex.generatedAt]);

    // ---------- Cleanup при unmount ----------
    // НЕ отдаём YAML наружу: переключение режимов и сохранение делают явный
    // flush (EVT_CONSTRUCTOR_FLUSH). Flush здесь при remount (смена key после
    // правок в «Код») отправлял родителю устаревший документ старого экземпляра
    // и перезаписывал свежие правки пользователя. Только отменяем дебаунс.
    useEffect(() => () => {
        emitChange.cancel();
    }, [emitChange]);

    // ---------- Хлебные крошки выделения ----------
    const selectionKey = useEditorStore((s) => s.selectionKey);
    const select = useEditorStore((s) => s.select);
    const crumb = useMemo(() => {
        if (!selectionKey) return null;
        const parts = selectionKey.split('/');
        const [prefix, id] = parts[0].split(':');
        const section = CRUMB_SECTIONS[prefix];
        if (!section || !id) return null;
        const sub = parts[1]?.split(':');
        return { section, id, baseKey: parts[0], sub: sub?.[1] ? { kind: sub[0], id: sub[1] } : null };
    }, [selectionKey]);

    // ---------- Errors ----------
    const yamlErrors = doc.errors;
    const allErrors = [
        ...yamlErrors.map((e) => ({
            kind: 'yaml' as const,
            message: `Строка ${e.line}, колонка ${e.col}: ${e.message}`,
        })),
        ...structuralErrors.map((e) => ({
            kind: 'structural' as const,
            message: `${e.key}: ${e.message}`,
        })),
    ];

    return (
        <div className={`dc-root ${sectionFullscreen && !mapMode ? 'dc-root--fullscreen' : ''} ${className ?? ''}`}>
            {!mapMode && (
                <div className="dc-navbar ent">
                    <SectionNavigator
                        tab={activeTab}
                        onChange={(k) => setActiveTab(k)}
                        schema={schema}
                    />
                    {crumb && (
                        <div className="dc-crumb" title={selectionKey ?? ''}>
                            <button className="dc-crumb__item" onClick={() => setActiveTab(crumb.section.tab)}>
                                {crumb.section.label}
                            </button>
                            <span className="dc-crumb__sep">›</span>
                            <button
                                className="dc-crumb__item dc-crumb__item--id"
                                title="Выделить элемент"
                                onClick={() => select(crumb.baseKey)}
                            >{crumb.id}</button>
                            {crumb.sub && (
                                <>
                                    <span className="dc-crumb__sep">›</span>
                                    <span className="dc-crumb__sub" title={crumb.sub.kind}>{crumb.sub.id}</span>
                                </>
                            )}
                        </div>
                    )}
                    <div className="dc-navbar__spacer" />
                    <div className="dc-navbar__actions">
                        <button type="button" className="dc-navbtn" title="Отменить (Ctrl+Z)" disabled={!canUndo} onClick={handleUndo}>
                            <MIcon name="undo" size="sm" />
                        </button>
                        <button type="button" className="dc-navbtn" title="Вернуть (Ctrl+Shift+Z)" disabled={!canRedo} onClick={handleRedo}>
                            <MIcon name="redo" size="sm" />
                        </button>
                        <span className="dc-navbar__sep" />
                        <button type="button" className="dc-navbtn" title="Назад по истории переходов" disabled={!canBack} onClick={goBack}>
                            <MIcon name="arrow_back" size="sm" />
                        </button>
                        <button type="button" className="dc-navbtn" title="Вперёд по истории переходов" disabled={!canForward} onClick={goForward}>
                            <MIcon name="arrow_forward" size="sm" />
                        </button>
                        <span className="dc-navbar__sep" />
                        <button
                            type="button"
                            className={`dc-navbtn ${sectionFullscreen ? 'dc-navbtn--on' : ''}`}
                            title={sectionFullscreen ? 'Вернуть обычный размер (Esc)' : 'Развернуть панель секции на весь экран'}
                            aria-pressed={sectionFullscreen}
                            onClick={() => setSectionFullscreen((v) => !v)}
                        >
                            <MIcon name={sectionFullscreen ? 'fullscreen_exit' : 'fullscreen'} size="sm" />
                        </button>
                    </div>
                </div>
            )}

            {initialized && allErrors.length > 0 && (
                <div className="dc-banner dc-banner--error" role="alert">
                    <strong>Ошибки схемы:</strong>
                    {yamlErrors.length > 0 && (
                        <div className="dc-banner__hint">
                            YAML содержит синтаксические ошибки — конструктор работает в режиме
                            только чтения. Исправьте их в режиме «Код».
                        </div>
                    )}
                    <ul>
                        {allErrors.map((e, i) => (
                            <li key={i}>{e.message}</li>
                        ))}
                    </ul>
                </div>
            )}

            {!initialized ? (
                <div className="dc-content">
                    <div className="dc-placeholder">
                        <p>Загрузка схемы…</p>
                    </div>
                </div>
            ) : (
                mapMode ? (
                    <div className="dc-content dc-content--map">
                        <DomainGraph />
                    </div>
                ) : (
                    <div className="dc-content dc-content--section">
                        {renderSection(activeTab)}
                    </div>
                )
            )}
            <ToastContainer />
        </div>
    );
};

// ============ Рендер секции по ключу ============

function renderSection(tab: string): React.ReactNode {
    switch (tab) {
        case 'metadata': return <MetadataSection />;
        case 'entities': return <EntitiesSection />;
        case 'dataTypes': return <DataTypesSection />;
        case 'linkages': return <LinkagesSection />;
        case 'transitiveLinkages': return <TransitiveLinkagesSection />;
        case 'trees': return <TreesSection />;
        case 'actions': return <ActionsSection />;
        case 'views': return <ViewsSection />;
        case 'menus': return <MenusSection />;
        case 'dataRules': return <DataRulesSection />;
        case 'uiRules': return <UiRulesSection />;
        case 'uiPresets': return <UiPresetsSection />;
        case 'mixins': return <MixinsSection />;
        case 'widgets': return <WidgetsSection />;
        case 'sequences': return <SequencesSection />;
        case 'counterColorPatterns': return <CounterColorPatternsSection />;
        case 'exchangeSettings': return <ExchangeSettingsSection />;
        default: return null;
    }
}

export default DomainConstructor;
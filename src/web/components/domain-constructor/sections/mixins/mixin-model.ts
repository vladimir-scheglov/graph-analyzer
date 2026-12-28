import type { DomainSchema, MixinSchema, MixinViewSchema, ViewSchema } from '../../types';

export const MIXIN_VIEW_TYPES: Array<{ value: MixinViewSchema['type']; label: string; glyph: string; hint: string }> = [
    { value: 'panel', label: 'Панель', glyph: '◧', hint: 'Вкладки и меню правой панели объекта.' },
    { value: 'page', label: 'Страница', glyph: '▣', hint: 'Блоки, вкладки и панель действий полноэкранной карточки.' },
    { value: 'form', label: 'Форма', glyph: '▤', hint: 'Подмешивание формы в модальное окно / форму объекта.' },
    { value: 'tab', label: 'Вкладка', glyph: '⊟', hint: 'Компоненты (виджеты и блоки) внутрь вкладки.' },
    { value: 'list', label: 'Список', glyph: '☰', hint: 'Списки, колонки и панель действий списочного представления.' },
];

export const MIXIN_TYPE_META = {
    linkage: {
        label: 'Через связь', glyph: '⇄', hue: '--ent-cyan',
        hint: 'Примесь работает через связь 1–1 (любая сторона) или 1–N (сторона 1): при создании целевого объекта создаётся объект-примесь и связь.',
    },
    view: {
        label: 'Представление', glyph: '▦', hue: '--ent-violet',
        hint: 'Встраивание UI без связи: компоненты исходного представления (isMixin) добавляются в целевое.',
    },
} as const;

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const localId = (ref: string): string => (ref.includes('/') ? ref.split('/').slice(1).join('/') : ref);

export function entityViewOf(schema: DomainSchema, entityRef: string | undefined): ViewSchema | undefined {
    if (!entityRef) return undefined;
    const id = localId(entityRef).toLowerCase();
    return schema.views.find((v) => v.type === 'entity' && String(v.entity ?? '').toLowerCase() === id);
}

export function mixinTargetEntity(mixin: MixinSchema): string {
    if (mixin.type === 'linkage') {
        const e = mixin.entity as { from?: string; to?: string } | undefined;
        return e?.to ?? '';
    }
    return typeof mixin.entity === 'string' ? mixin.entity : '';
}

export function mixinSourceEntity(mixin: MixinSchema): string {
    if (mixin.type === 'linkage') {
        const e = mixin.entity as { from?: string; to?: string } | undefined;
        return e?.from ?? '';
    }
    return '';
}

export interface MixinViewContext {
    targetView?: ViewSchema;
    sourceView?: ViewSchema;
    innerCards: Array<{ id: string; type: string; label?: string }>;
    targetGroups: Array<{ id: string; type: string; label?: string }>;
    targetWidgets: Array<{ id: string; type: string; label?: string }>;
    sourceGroups: Array<{ id: string; type: string; label?: string }>;
    sourceWidgets: Array<{ id: string; type: string; label?: string }>;
    actions: Array<{ id: string; name?: string }>;
    lists: Array<{ id: string; label?: string }>;
}

export function resolveMixinViewContext(schema: DomainSchema, mixin: MixinSchema, view?: MixinViewSchema, targetSchema?: DomainSchema): MixinViewContext {
    // Цель может быть в другом домене: целевые карточки/группы/списки берём из
    // схемы домена цели (targetSchema), источник и действия — из текущей схемы.
    const tgt = targetSchema ?? schema;
    const targetView = entityViewOf(tgt, mixinTargetEntity(mixin));
    let sourceView: ViewSchema | undefined;
    if (mixin.type === 'linkage') {
        sourceView = entityViewOf(schema, mixinSourceEntity(mixin));
    } else if (view?.fromView) {
        const id = localId(view.fromView);
        sourceView = schema.views.find((v) => v.id === id && v.type === 'entity')
            ?? tgt.views.find((v) => v.id === id && v.type === 'entity');
    }
    const groups = (v?: ViewSchema) => arr(v?.groups).filter((g) => g?.id)
        .map((g) => ({ id: g.id, type: String(g.type ?? ''), label: g.label }));
    const widgets = (v?: ViewSchema) => arr(v?.widgets).filter((w) => w?.id)
        .map((w) => ({ id: w.id, type: String(w.type ?? ''), label: w.label ?? w.description ?? w.attribute ?? w.action }));
    return {
        targetView,
        sourceView,
        innerCards: arr(targetView?.views).filter((c) => c?.id)
            .map((c) => ({ id: c.id, type: String(c.type ?? ''), label: c.label })),
        targetGroups: groups(targetView),
        targetWidgets: widgets(targetView),
        sourceGroups: groups(sourceView),
        sourceWidgets: widgets(sourceView),
        actions: schema.actions.map((a) => ({ id: a.id, name: a.name })),
        lists: tgt.views.filter((v) => v.type === 'list').map((v) => ({ id: v.id, label: v.label })),
    };
}

export interface MixinTemplate {
    id: string;
    label: string;
    hint: string;
    glyph: string;
    type: 'linkage' | 'view';
    views: Array<Record<string, unknown>>;
}

export const MIXIN_TEMPLATES: MixinTemplate[] = [
    {
        id: 'linkageMixin', label: 'Объект-примесь через связь', glyph: '⇄', type: 'linkage',
        hint: 'Связь 1–1 или 1–N: при создании целевого объекта создаётся объект примеси (например, комментарии или история).',
        views: [],
    },
    {
        id: 'extraTab', label: 'Дополнительная вкладка', glyph: '⊟', type: 'view',
        hint: 'Компоненты исходного представления добавляются вкладкой в целевую карточку.',
        views: [{ id: 'tabView', type: 'tab', to: {}, change: { add: { components: [] } } }],
    },
    {
        id: 'panelTabs', label: 'Вкладки в панель', glyph: '◧', type: 'view',
        hint: 'Вкладки и меню исходного представления подмешиваются в правую панель объекта.',
        views: [{ id: 'panelView', type: 'panel', to: {}, change: { add: {} } }],
    },
    {
        id: 'pageActions', label: 'Действия на странице', glyph: '▣', type: 'view',
        hint: 'Виджеты действий исходного представления добавляются в панель действий страницы.',
        views: [{ id: 'pageView', type: 'page', to: {}, change: { add: { actionPanel: { actionPanel: [] } } } }],
    },
    {
        id: 'listExtend', label: 'Расширение списка', glyph: '☰', type: 'view',
        hint: 'Подмешивание списка и удаление лишних колонок / действий.',
        views: [{ id: 'listView', type: 'list', to: {}, change: { add: {} } }],
    },
];

import type { YamlDocument } from '../../yaml/document';
import type { DomainSchema } from '../../types';
import { addEntity, type NewAttributeData } from './entity-handlers';
import { addAction } from '../actions/actions-handlers';
import { addView, updateViewPath } from '../views/view-handlers';
import { addMenu, addItem } from '../menus/menus-handlers';
import {
    enableExchange, enableEntityExchange, updateEntityExchangeField,
} from '../exchangeSettings/exchangeSettings-handlers';

export interface WizardConfig {
    entityId: string;
    entityName: string;
    attributes: NewAttributeData[];
    includeList: boolean;
    includeCard: boolean;
    includeActions: boolean;
    includeMenu: boolean;
    includeExchange: boolean;
}

export interface WizardPlanItem {
    section: string;
    id: string;
    title: string;
    exists: boolean;
}

export const WIZARD_PRESETS: Array<{ id: string; label: string; hint: string; flags: Partial<WizardConfig> }> = [
    {
        id: 'crud', label: 'CRUD', hint: 'Список, карточка с формами, действия создания/изменения/удаления, меню.',
        flags: { includeList: true, includeCard: true, includeActions: true, includeMenu: true, includeExchange: false },
    },
    {
        id: 'dictionary', label: 'Справочник', hint: 'Список и карточка просмотра без форм создания — данные ведутся внешне.',
        flags: { includeList: true, includeCard: true, includeActions: false, includeMenu: true, includeExchange: true },
    },
    {
        id: 'listOnly', label: 'Только список', hint: 'Списочное представление и пункт меню, без карточки.',
        flags: { includeList: true, includeCard: false, includeActions: false, includeMenu: true, includeExchange: false },
    },
];

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/** Имена блоков в конвенции CRUD-профиля генератора. */
export function wizardIds(E: string) {
    const e = E.toLowerCase();
    return {
        list: `lists_${e}`,
        view: `view${E}`,
        panel: `panels_info${E}`,
        formNew: `forms_new${E}`,
        formEdit: `forms_edit${E}`,
        blockInfo: `blocks_info${E}`,
        blockFormNew: `blocks_forms_new${E}`,
        blockFormEdit: `blocks_forms_edit${E}`,
        actCreate: `actions_create${E}`,
        actEdit: `actions_edit${E}`,
        actPanel: `actions_open${E}Panel`,
        actRemove: `actions_remove${E}`,
        actBulkRemove: `actions_bulkRemove${E}`,
        menuItem: `item_${e}`,
    };
}

export function planWizard(schema: DomainSchema, cfg: WizardConfig): WizardPlanItem[] {
    const ids = wizardIds(cfg.entityId);
    const out: WizardPlanItem[] = [];
    const hasEntity = schema.entities.some((x) => x.id === cfg.entityId);
    const hasAction = (id: string) => schema.actions.some((a) => a.id === id);
    const hasView = (id: string) => schema.views.some((v) => v.id === id);
    const entityView = schema.views.find((v) => v.id === ids.view);
    const hasNested = (id: string) => arr(entityView?.views).some((c: any) => c?.id === id);
    const hasGroup = (id: string) => arr(entityView?.groups).some((g: any) => g?.id === id);
    const hasWidget = (id: string) => arr(entityView?.widgets).some((w: any) => w?.id === id);

    out.push({ section: 'Сущность', id: cfg.entityId, title: `${cfg.entityName || cfg.entityId} (${cfg.attributes.length} атр.)`, exists: hasEntity });

    if (cfg.includeActions) {
        if (cfg.includeCard) {
            out.push({ section: 'Действия', id: ids.actCreate, title: 'Создание (модальная форма)', exists: hasAction(ids.actCreate) });
            out.push({ section: 'Действия', id: ids.actEdit, title: 'Изменение (модальная форма)', exists: hasAction(ids.actEdit) });
        }
        out.push({ section: 'Действия', id: ids.actRemove, title: 'Удаление объекта', exists: hasAction(ids.actRemove) });
        if (cfg.includeList) {
            out.push({ section: 'Действия', id: ids.actBulkRemove, title: 'Массовое удаление', exists: hasAction(ids.actBulkRemove) });
        }
        if (cfg.includeCard) {
            out.push({ section: 'Действия', id: ids.actPanel, title: 'Открыть панель объекта', exists: hasAction(ids.actPanel) });
        }
    }
    if (cfg.includeList) {
        out.push({ section: 'Представления', id: ids.list, title: `Список (${cfg.attributes.length} колонок)`, exists: hasView(ids.list) });
    }
    if (cfg.includeCard) {
        out.push({ section: 'Представления', id: ids.view, title: 'Карточка сущности (виджеты, группы, панель, формы)', exists: hasView(ids.view) });
        for (const a of cfg.attributes) {
            out.push({ section: 'Виджеты', id: `w_${a.id}`, title: `Виджет атрибута ${a.id}`, exists: hasWidget(`w_${a.id}`) });
        }
        out.push({ section: 'Группы', id: ids.blockInfo, title: 'Блок «Информация»', exists: hasGroup(ids.blockInfo) });
        if (cfg.includeActions) {
            out.push({ section: 'Группы', id: ids.blockFormNew, title: 'Форма создания', exists: hasGroup(ids.blockFormNew) });
            out.push({ section: 'Группы', id: ids.blockFormEdit, title: 'Форма изменения', exists: hasGroup(ids.blockFormEdit) });
            out.push({ section: 'Карточки', id: ids.formNew, title: 'Модальное окно создания', exists: hasNested(ids.formNew) });
            out.push({ section: 'Карточки', id: ids.formEdit, title: 'Модальное окно изменения', exists: hasNested(ids.formEdit) });
        }
        out.push({ section: 'Карточки', id: ids.panel, title: 'Панель объекта', exists: hasNested(ids.panel) });
    }
    if (cfg.includeMenu && cfg.includeList) {
        const root = schema.menus.find((m: any) => m.type === 'root_group');
        if (!root) {
            out.push({ section: 'Меню', id: `menus_${schema.metadata.id.split('.')[0]}`, title: 'Корневое меню домена', exists: false });
        }
        out.push({ section: 'Меню', id: ids.menuItem, title: 'Пункт меню → список', exists: arr(root?.items).some((i: any) => i?.id === ids.menuItem) });
    }
    if (cfg.includeExchange) {
        out.push({ section: 'Обмен данными', id: cfg.entityId, title: 'Сущность в обмене (label, forExport)', exists: !!schema.exchangeSettings?.entities?.[cfg.entityId] });
    }
    return out;
}

/** Применение мастера: один commit → один снимок undo. */
export function runWizard(doc: YamlDocument, schema: DomainSchema, cfg: WizardConfig): { created: number; skipped: number } {
    const ids = wizardIds(cfg.entityId);
    const E = cfg.entityId;
    let created = 0;
    let skipped = 0;
    const count = (exists: boolean) => { if (exists) skipped++; else created++; };

    const hasEntity = schema.entities.some((x) => x.id === E);
    count(hasEntity);
    if (!hasEntity) {
        addEntity(doc, {
            id: E,
            name: cfg.entityName || E,
            label: cfg.attributes.some((a) => a.id === 'name') ? '{name}' : undefined,
            attributes: cfg.attributes as unknown as Array<Record<string, unknown>>,
        });
    }

    const hasAction = (id: string) => arr(doc.get(['actions'])).some((a: any) => a?.id === id);
    const hasView = (id: string) => arr(doc.get(['views'])).some((v: any) => v?.id === id);

    // ── Действия ──
    if (cfg.includeActions) {
        if (cfg.includeCard) {
            if (!hasAction(ids.actCreate)) {
                addAction(doc, { id: ids.actCreate, type: 'open_modal', name: `Создать ${cfg.entityName || E}`, entity: E, extra: { modal: ids.formNew, operation: 'create' } });
                created++;
            } else skipped++;
            if (!hasAction(ids.actEdit)) {
                addAction(doc, { id: ids.actEdit, type: 'open_modal', name: `Изменить ${cfg.entityName || E}`, entity: E, extra: { modal: ids.formEdit, operation: 'edit' } });
                created++;
            } else skipped++;
        }
        if (!hasAction(ids.actRemove)) {
            addAction(doc, { id: ids.actRemove, type: 'remove', name: `Удалить ${cfg.entityName || E}`, entity: E });
            created++;
        } else skipped++;
        if (cfg.includeList) {
            if (!hasAction(ids.actBulkRemove)) {
                addAction(doc, { id: ids.actBulkRemove, type: 'bulk', name: 'Массовое удаление', entity: E, extra: { operation: 'remove' } });
                created++;
            } else skipped++;
        }
        if (cfg.includeCard && !hasAction(ids.actPanel)) {
            addAction(doc, { id: ids.actPanel, type: 'open_panel', name: 'Открыть панель', entity: E, extra: { panel: ids.panel } });
            created++;
        } else if (cfg.includeCard) skipped++;
    }

    // ── Карточка сущности ──
    if (cfg.includeCard) {
        if (!hasView(ids.view)) {
            addView(doc, { id: ids.view, type: 'entity', entity: E, label: cfg.entityName || E });
            created++;
        } else skipped++;

        const widgets: any[] = [];
        for (const a of cfg.attributes) {
            const wid = `w_${a.id}`;
            widgets.push({ id: wid, type: 'attribute', attribute: a.id, ...(a.name ? { label: a.name } : {}) });
        }
        if (cfg.includeActions) {
            widgets.push({ id: `w_create${E}`, type: 'action', action: ids.actCreate, label: 'Создать' });
            widgets.push({ id: `w_edit${E}`, type: 'action', action: ids.actEdit, label: 'Изменить' });
            widgets.push({ id: `w_remove${E}`, type: 'action', action: ids.actRemove, label: 'Удалить' });
            if (cfg.includeList) widgets.push({ id: `w_bulkRemove${E}`, type: 'action', action: ids.actBulkRemove, label: 'Удалить выбранные' });
        }
        const attrWidgetRefs = cfg.attributes.map((a) => ({ widget: `w_${a.id}` }));
        const groups: any[] = [
            { id: ids.blockInfo, type: 'block', label: 'Информация', components: attrWidgetRefs },
        ];
        if (cfg.includeActions) {
            groups.push({ id: ids.blockFormNew, type: 'form', components: attrWidgetRefs });
            groups.push({ id: ids.blockFormEdit, type: 'form', components: attrWidgetRefs });
        }
        const nested: any[] = [
            {
                id: ids.panel, type: 'panel',
                tabs: [{ tab: ids.blockInfo }],
                ...(cfg.includeActions ? { menu: [{ action: ids.actEdit }, { action: ids.actRemove }] } : {}),
            },
        ];
        if (cfg.includeActions) {
            nested.push({ id: ids.formNew, type: 'modal', form: ids.blockFormNew });
            nested.push({ id: ids.formEdit, type: 'modal', form: ids.blockFormEdit });
        }
        // Дописываем только недостающее (skipExisting).
        const existing = arr(doc.get(['views'])).find((v: any) => v?.id === ids.view);
        const exWidgets = new Set(arr(existing?.widgets).map((w: any) => w?.id));
        const exGroups = new Set(arr(existing?.groups).map((g: any) => g?.id));
        const exNested = new Set(arr(existing?.views).map((c: any) => c?.id));
        const addWidgets = widgets.filter((w) => !exWidgets.has(w.id));
        const addGroups = groups.filter((g) => !exGroups.has(g.id));
        const addNested = nested.filter((c) => !exNested.has(c.id));
        if (addWidgets.length) updateViewPath(doc, ids.view, ['widgets'], [...arr(existing?.widgets), ...addWidgets]);
        if (addGroups.length) updateViewPath(doc, ids.view, ['groups'], [...arr(existing?.groups), ...addGroups]);
        if (addNested.length) updateViewPath(doc, ids.view, ['views'], [...arr(existing?.views), ...addNested]);
        created += addWidgets.length + addGroups.length + addNested.length;
        skipped += (widgets.length - addWidgets.length) + (groups.length - addGroups.length) + (nested.length - addNested.length);
    }

    // ── Список ──
    if (cfg.includeList) {
        if (!hasView(ids.list)) {
            addView(doc, { id: ids.list, type: 'list', entity: E, label: cfg.entityName || E });
            created++;
        } else skipped++;
        const columns = cfg.attributes.map((a) => ({
            id: a.id, attribute: a.id, ...(a.name ? { label: a.name } : {}),
        }));
        updateViewPath(doc, ids.list, ['table', 'columns'], columns);
        updateViewPath(doc, ids.list, ['filter'], { attributes: { use: cfg.attributes.map((a) => a.id) } });
        if (cfg.includeCard && cfg.includeActions) {
            updateViewPath(doc, ids.list, ['actionPanel'], [{ widget: `w_bulkRemove${E}` }]);
        }
    }

    // ── Меню ──
    if (cfg.includeMenu && cfg.includeList) {
        let root = arr(doc.get(['menus'])).find((m: any) => m?.type === 'root_group');
        let rootId = root?.id;
        if (!rootId) {
            const slug = schema.metadata.id.split('.')[0] || 'domain';
            rootId = addMenu(doc, { id: `menus_${slug}`, type: 'root_group', label: schema.metadata.name || schema.metadata.id, placement: 'top' });
            created++;
        }
        const rootIdx = arr(doc.get(['menus'])).findIndex((m: any) => m?.id === rootId);
        const items = arr(doc.get(['menus', rootIdx, 'items']));
        if (!items.some((i: any) => i?.id === ids.menuItem)) {
            addItem(doc, rootId, { id: ids.menuItem, label: cfg.entityName || E, view: ids.list });
            created++;
        } else skipped++;
    }

    // ── Обмен ──
    if (cfg.includeExchange) {
        enableExchange(doc);
        const existed = !!schema.exchangeSettings?.entities?.[E];
        enableEntityExchange(doc, E);
        updateEntityExchangeField(doc, E, 'label', cfg.entityName || E);
        if (cfg.attributes.some((a) => a.id === 'name')) {
            updateEntityExchangeField(doc, E, 'forExport', 'name');
        }
        count(existed);
    }

    return { created, skipped };
}

import type { DomainSchema, MixinSchema } from '../../types';
import { validateMixinId } from './mixins-handlers';
import { entityViewOf, mixinTargetEntity, resolveMixinViewContext } from './mixin-model';

export interface MixinIssue {
    severity: 'error' | 'warning';
    message: string;
    tab?: 'main' | 'views';
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const localId = (ref: string): string => (ref.includes('/') ? ref.split('/').slice(1).join('/') : ref);

export function validateMixin(schema: DomainSchema, mixin: MixinSchema, allIds: string[]): MixinIssue[] {
    const out: MixinIssue[] = [];
    const err = (message: string, tab: MixinIssue['tab'] = 'main') => out.push({ severity: 'error', message, tab });
    const warn = (message: string, tab: MixinIssue['tab'] = 'main') => out.push({ severity: 'warning', message, tab });

    const idErr = validateMixinId(mixin.id);
    if (idErr) err(`ID: ${idErr}`);
    if (allIds.filter((x) => x === mixin.id).length > 1) err(`Дубликат ID «${mixin.id}»`);
    if (mixin.name) warn('Поле name платформа игнорирует (в zod только id, description, weight).');
    if (mixin.weight !== undefined && typeof mixin.weight !== 'number') err('weight должен быть числом');

    const entityExists = (ref: string): boolean => {
        if (!ref) return false;
        if (ref.includes('/')) return true; // внешний домен — проверяет сервер
        return schema.entities.some((e) => e.id.toLowerCase() === ref.toLowerCase());
    };

    if (mixin.type === 'linkage') {
        const e = mixin.entity as { from?: string; to?: string } | undefined;
        if (!mixin.linkage) err('Не указана связь (linkage)');
        else {
            const l = schema.linkages.find((x) => x.id === localId(mixin.linkage!));
            if (!l && !mixin.linkage.includes('/')) err(`Связь «${mixin.linkage}» не найдена в домене`);
            if (l) {
                if (l.type === 'n_n') err('Примесь через связь n–n не поддерживается (MIXIN_LINK_INVALID)');
                if (l.type === '1_n' && e?.from && localId(l.side1).toLowerCase() !== localId(e.from).toLowerCase()) {
                    err('Для связи 1–N примесь работает только со стороны 1 (entity.from = side1)');
                }
            }
        }
        if (!e?.from) err('Не указана сущность-источник (entity.from)');
        else if (!entityExists(e.from)) err(`Сущность «${e.from}» не найдена`);
        if (!e?.to) err('Не указана целевая сущность (entity.to)');
        else if (!entityExists(e.to)) err(`Сущность «${e.to}» не найдена`);
    } else {
        const entity = typeof mixin.entity === 'string' ? mixin.entity : '';
        if (!entity) err('Не указана целевая сущность (entity)');
        else if (!entityExists(entity)) err(`Сущность «${entity}» не найдена`);
    }

    const views = arr(mixin.views);
    const seenIds = new Set<string>();
    views.forEach((v: any, i: number) => {
        const at = `Представление #${i + 1}`;
        if (!v?.id) err(`${at}: не задан id`, 'views');
        else if (seenIds.has(v.id)) err(`${at}: дубликат id «${v.id}»`, 'views');
        if (v?.id) seenIds.add(v.id);

        const type = String(v?.type ?? '');
        if (!['panel', 'page', 'form', 'tab', 'list'].includes(type)) {
            err(`${at}: неизвестный тип «${type}»`, 'views');
            return;
        }
        const to = String(v?.to?.[type] ?? '');
        if (!to) err(`${at}: не указано целевое представление (to.${type})`, 'views');

        const ctx = resolveMixinViewContext(schema, mixin, v);
        if (to && ctx.targetView) {
            if (type === 'panel' || type === 'page') {
                if (!ctx.innerCards.some((c) => c.id === to)) err(`${at}: карточка «${to}» не найдена в целевом представлении`, 'views');
            } else if (type === 'form' || type === 'tab') {
                const g = ctx.targetGroups.find((x) => x.id === to);
                if (!g) err(`${at}: группа «${to}» не найдена в целевом представлении`, 'views');
                else if (type === 'tab' && g.type !== 'tab') err(`${at}: группа «${to}» должна иметь тип tab`, 'views');
            }
        }
        if (type === 'list' && to && !ctx.lists.some((l) => l.id === to)) {
            err(`${at}: список «${to}» не найден`, 'views');
        }

        if (mixin.type === 'view') {
            if (type !== 'list') {
                if (!v?.fromView) err(`${at}: не указано исходное представление (fromView)`, 'views');
                else if (!ctx.sourceView && !String(v.fromView).includes('/')) {
                    err(`${at}: исходное представление «${v.fromView}» не найдено`, 'views');
                }
            }
            const hasChange = v?.change !== undefined;
            const hasReplace = v?.replace !== undefined;
            if (hasChange && hasReplace) err(`${at}: change и replace одновременно запрещены`, 'views');
            if (!hasChange && !hasReplace) err(`${at}: нужно задать change или replace`, 'views');
        } else {
            if (v?.replace !== undefined) err(`${at}: replace доступен только для примесей типа view`, 'views');
            if (!v?.change?.add) err(`${at}: для примеси через связь нужен change.add`, 'views');
        }

        // position: top / end / after
        const checkPos = (p: any, where: string) => {
            if (!p) return;
            if (!['top', 'end', 'after'].includes(String(p.type))) {
                err(`${at}: position ${where} — допустимы top / end / after`, 'views');
            }
            if (p.type === 'after' && !p.after) err(`${at}: position ${where} — не указан after`, 'views');
        };
        const add = v?.change?.add ?? {};
        checkPos(add.position, 'add');
        for (const g of ['tabs', 'menu', 'actionPanel']) checkPos(add[g]?.position, `add.${g}`);
    });

    if (views.length === 0) warn('Нет встраиваемых представлений — примесь ничего не делает.', 'views');

    // целевая сущность должна иметь представление
    const target = mixinTargetEntity(mixin);
    if (target && !entityViewOf(schema, target) && !target.includes('/')) {
        warn(`У сущности «${target}» нет представления сущности (views type: entity).`, 'views');
    }

    return out;
}

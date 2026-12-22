// Настройки проверок редактора: какие коды маркеров отключены пользователем.
// Хранятся в localStorage (глобально для всех доменов), применяются фильтром
// маркеров в воркере. Каталог — курируемый список переключемых проверок.

export interface LintCheck {
    code: string;
    label: string;
    group: string;
}

export const LINT_CHECKS: LintCheck[] = [
    { code: "recommended/entity-description", label: "У сущности есть description", group: "Рекомендации" },
    { code: "recommended/entity-label", label: "У сущности есть label", group: "Рекомендации" },
    { code: "recommended/attribute-description", label: "У атрибута есть description", group: "Рекомендации" },
    { code: "entity/label-unknown-attribute", label: "label ссылается на известный атрибут", group: "Сущности" },
    { code: "entity/inherits-unknown", label: "inherits ссылается на существующую сущность", group: "Сущности" },
    { code: "attribute/reference-unknown-entity", label: "Reference: entity существует", group: "Атрибуты" },
    { code: "duplicate-id/entities", label: "Уникальность entity.id в домене", group: "Сущности" },
    { code: "structure/duplicate-entity-id", label: "entityId уникален в индексе (между доменами)", group: "Структура" },
    { code: "semantic/duplicate-attribute", label: "Уникальность attribute.id в сущности", group: "Сущности" },
    { code: "attribute/reference-without-entity", label: "Reference требует entity", group: "Атрибуты" },
    { code: "attribute/identifier-conflict", label: "Identifier: sequence/segmentation", group: "Атрибуты" },
    { code: "attribute/template-missing-inc", label: "Identifier template содержит {@inc}", group: "Атрибуты" },
    { code: "attribute/template-duplicate-date", label: "Identifier template: повторы дат", group: "Атрибуты" },
    { code: "attribute/prefix-not-configured", label: "Identifier: defaultPrefix для {@prefix}", group: "Атрибуты" },
    { code: "attribute/prefix-not-used", label: "Identifier: defaultPrefix используется", group: "Атрибуты" },
    { code: "attribute/template-bad-separator", label: "Identifier template: разделители", group: "Атрибуты" },
    { code: "linkage/searchable-ignored", label: "Связь: searchable ignorable", group: "Связи" },
    { code: "linkage/side-unknown-entity", label: "Связь: side1/side2 существуют", group: "Связи" },
    { code: "action/entity-unknown", label: "Действие: entity существует", group: "Действия" },
    { code: "linkage/exclude-on-graph-off", label: "Связь: exclude при выключенном графе", group: "Связи" },
    { code: "datatype/workflow-initial-unknown", label: "Workflow: initial среди statuses", group: "Типы данных" },
    { code: "datatype/workflow-initial-stuck", label: "Workflow: initial не тупиковый", group: "Типы данных" },
    { code: "action/open-page-create-without-view", label: "Действие open_page/create без вида", group: "Действия" },
    { code: "action/open-list-without-context", label: "Действие open_list без контекста", group: "Действия" },
    { code: "action/open-list-attr-linkage-conflict", label: "Действие open_list: attr/linkage конфликт", group: "Действия" },
    { code: "action/bulk-edit-without-target", label: "Bulk edit без цели", group: "Действия" },
    { code: "action/bulk-edit-attr-without-values", label: "Bulk edit attr без значений", group: "Действия" },
    { code: "action/bulk-edit-attr-wrong-type", label: "Bulk edit attr: неверный тип", group: "Действия" },
    { code: "fqid/domain-not-loaded", label: "FQID: домен не загружен в кэш", group: "Ссылки FQID" },
    { code: "fqid/entity-not-found", label: "FQID: сущность не найдена в домене", group: "Ссылки FQID" },
];

const KEY = "dg-lint-disabled-checks";
const listeners = new Set<() => void>();
let snapshot: Set<string> = load();

function load(): Set<string> {
    try {
        const raw = localStorage.getItem(KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
    } catch {
        return new Set();
    }
}

export function getDisabledChecks(): Set<string> {
    return snapshot;
}

export function setDisabledChecks(next: Set<string>): void {
    snapshot = new Set(next);
    try {
        localStorage.setItem(KEY, JSON.stringify([...snapshot]));
    } catch { /* приватный режим и т.п. */ }
    listeners.forEach((l) => l());
}

export function toggleCheck(code: string, disabled: boolean): void {
    const next = new Set(snapshot);
    if (disabled) next.add(code);
    else next.delete(code);
    setDisabledChecks(next);
}

export function subscribeDisabledChecks(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
}
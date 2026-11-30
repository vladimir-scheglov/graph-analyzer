import { useMemo, type FC } from 'react';
import { useEditorStore } from '../store/editor-store';
import { SchemaSelect, type SchemaSelectOption } from './SchemaSelect';

interface Props {
    value: string | null;
    onChange: (v: string | null) => void;
    domainId?: string;
    allowOtherDomains?: boolean;
    placeholder?: string;
    disabled?: boolean;
    /** ID/FQID, которые нельзя выбрать (например, сама сущность и её потомки). */
    excludeIds?: string[];
}

const norm = (s: string) => s.toLowerCase();

export const EntitySelect: FC<Props> = ({
    value,
    onChange,
    domainId,
    allowOtherDomains = true,
    placeholder,
    disabled,
    excludeIds,
}) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const schemaDomain = norm(schema.metadata.id);
    const currentDomainId = norm(domainId ?? schema.metadata.id);

    const options = useMemo((): SchemaSelectOption[] => {
        const byFqid = new Map<string, SchemaSelectOption>();
        const excluded = new Set((excludeIds ?? []).map(norm));
        const blocked = (id: string, fqid: string) => excluded.has(norm(id)) || excluded.has(fqid);

        for (const [rawFqid, entity] of Object.entries(modelIndex.entitiesByFqid ?? {})) {
            const fqid = norm(rawFqid);
            const slash = fqid.indexOf('/');
            if (slash < 0) continue;
            const domain = fqid.slice(0, slash);
            const id = fqid.slice(slash + 1);
            if (!allowOtherDomains && domain !== currentDomainId) continue;
            if (blocked(id, fqid)) continue;
            byFqid.set(fqid, {
                value: domain === currentDomainId ? id : fqid,
                name: (entity as { name?: string })?.name ?? '',
                id,
                domain,
            });
        }

        for (const e of schema.entities) {
            const fqid = `${schemaDomain}/${norm(e.id)}`;
            if (blocked(e.id, fqid)) { byFqid.delete(fqid); continue; }
            const known = byFqid.get(fqid);
            byFqid.set(fqid, {
                value: currentDomainId === schemaDomain ? e.id : fqid,
                name: e.name ?? known?.name ?? '',
                id: e.id,
                domain: schemaDomain,
                unsaved: !known,
            });
        }

        // Сначала сущности текущего домена, затем чужие домены по алфавиту.
        const list = [...byFqid.values()].sort((a, b) => {
            const aOwn = a.domain === currentDomainId ? 0 : 1;
            const bOwn = b.domain === currentDomainId ? 0 : 1;
            if (aOwn !== bOwn) return aOwn - bOwn;
            if (a.domain !== b.domain) return a.domain.localeCompare(b.domain);
            return (a.name || a.id).toLowerCase().localeCompare((b.name || b.id).toLowerCase());
        });

        if (value) {
            const v = norm(value);
            const matched = list.find((o) => norm(o.value) === v)
                ?? list.find((o) => norm(`${o.domain}/${o.id}`) === v)
                ?? list.find((o) => !value.includes('/') && o.domain === currentDomainId && norm(o.id) === v);
            if (!matched) {
                const slash = value.indexOf('/');
                list.push({
                    value,
                    name: '',
                    id: slash < 0 ? value : value.slice(slash + 1),
                    domain: slash < 0 ? currentDomainId : norm(value.slice(0, slash)),
                    missing: true,
                });
            }
        }
        return list;
    }, [modelIndex, schema.entities, schemaDomain, currentDomainId, allowOtherDomains, excludeIds, value]);

    const resolvedValue = useMemo(() => {
        if (!value) return null;
        const v = norm(value);
        return (
            options.find((o) => norm(o.value) === v)?.value
            ?? options.find((o) => norm(`${o.domain}/${o.id}`) === v)?.value
            ?? options.find((o) => !value.includes('/') && o.domain === currentDomainId && norm(o.id) === v)?.value
            ?? value
        );
    }, [options, value, currentDomainId]);

    return (
        <SchemaSelect
            value={resolvedValue}
            onChange={onChange}
            options={options}
            currentDomainId={currentDomainId}
            placeholder={placeholder ?? '— выберите сущность —'}
            disabled={disabled}
            title="Сущность"
            ariaLabel="Сущность"
        />
    );
};
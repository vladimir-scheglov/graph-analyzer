import type { FC } from 'react';
import type { EntitySchema, DomainSchema } from '../../types';
import type { ModelIndexLike } from '../../resolver/ref-resolver';

export interface AttrOption {
    value: string;
    label: string;
    dataType: string;
    inherited?: boolean;
}

/**
 * Атрибуты сущности + атрибуты родительской цепочки.
 * Системные атрибуты не включаются: identification/reconciliation их не резолвят.
 */
export function buildAttributeOptions(
    entity: EntitySchema,
    schema: DomainSchema,
    modelIndex: ModelIndexLike,
): AttrOption[] {
    const out: AttrOption[] = entity.attributes.map((a) => ({
        value: a.id,
        label: `${a.name || a.id} · ${a.dataType}`,
        dataType: a.dataType,
    }));
    const seen = new Set(entity.attributes.map((a) => a.id));
    const domainId = schema.metadata.id.toLowerCase();
    const visited = new Set<string>();
    let ref: string | null | undefined = entity.inherits;

    while (ref && !visited.has(ref.toLowerCase())) {
        visited.add(ref.toLowerCase());
        const fqid = ref.includes('/')
            ? ref.toLowerCase()
            : `${domainId}/${ref.toLowerCase()}`;
        const parent = modelIndex.entitiesByFqid[fqid] as
            | { attributes?: any[]; inherits?: string | null }
            | undefined;
        if (!parent) break;
        const localId = fqid.split('/')[1] ?? fqid;
        const prefix = fqid.startsWith(`${domainId}/`) ? localId : fqid;
        for (const a of parent.attributes ?? []) {
            if (!a?.id || seen.has(a.id)) continue;
            seen.add(a.id);
            out.push({
                value: `${prefix}.${a.id}`,
                label: `${a.name || a.id} · ${a.dataType} · ${localId}`,
                dataType: String(a.dataType ?? 'String'),
                inherited: true,
            });
        }
        ref = parent.inherits;
    }
    return out;
}

export function attrTypeOf(options: AttrOption[], ref: string): string | undefined {
    return options.find((o) => o.value === ref)?.dataType;
}

export const AttributeSelect: FC<{
    value: string;
    options: AttrOption[];
    onChange: (v: string) => void;
    disabled?: boolean;
    placeholder?: string;
    className?: string;
}> = ({ value, options, onChange, disabled, placeholder = '— атрибут —', className }) => {
    const known = options.some((o) => o.value === value);
    return (
        <select
            className={`ent-select ${className ?? ''}`}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
        >
            <option value="">{placeholder}</option>
            {value && !known && <option value={value}>{value} ⚠</option>}
            {options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
            ))}
        </select>
    );
};
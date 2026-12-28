import { useEffect, useState } from "react";
import { useEditorStore } from "../../store/editor-store";
import { useGraphStore } from "../../../../state/useGraphStore";
import { YamlDocument } from "../../yaml/document";
import { parseDomainSchema } from "../../yaml/parser";
import { mixinTargetEntity } from "./mixin-model";
import type { DomainSchema, MixinSchema } from "../../types";

const low = (v: unknown) => String(v ?? "").trim().toLowerCase();

export interface MixinTargetSchemaResult {
    /** Схема домена целевой сущности (текущая, если цель в том же домене). */
    targetSchema: DomainSchema;
    isCross: boolean;
    targetDomain: string;
    loading: boolean;
    error: string | null;
}

/**
 * Загружает схему домена целевой сущности примеси. Миксины почти всегда живут
 * в отдельном домене от цели — целевые карточки/группы/списки нужно брать из
 * схемы того домена, а не из текущей.
 */
export function useMixinTargetSchema(mixin: MixinSchema | null): MixinTargetSchemaResult {
    const schema = useEditorStore((s) => s.schema);
    const currentDomain = low(schema?.metadata?.id);
    const targetEntity = mixin ? mixinTargetEntity(mixin) : "";
    const targetDomain = targetEntity.includes("/") ? low(targetEntity.split("/")[0]) : currentDomain;
    const isCross = !!targetDomain && targetDomain !== currentDomain;

    const [crossSchema, setCrossSchema] = useState<DomainSchema | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isCross) { setCrossSchema(null); setError(null); return; }
        const nodes = useGraphStore.getState().nodes as any[];
        const node = nodes.find((n) => low(n?.data?.domainId ?? n?.id) === targetDomain);
        const filePath = node?.data?.filePath;
        if (!filePath) {
            setCrossSchema(null);
            setError(`Не найден файл домена «${targetDomain}».`);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setError(null);
        fetch(`/file?path=${encodeURIComponent(filePath)}`)
            .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
            .then((text) => {
                if (cancelled) return;
                setCrossSchema(parseDomainSchema(new YamlDocument(text)).schema);
            })
            .catch((e) => { if (!cancelled) setError(`Не удалось загрузить домен «${targetDomain}»: ${e?.message ?? e}`); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [isCross, targetDomain]);

    return {
        targetSchema: isCross ? (crossSchema ?? schema) : schema,
        isCross,
        targetDomain,
        loading,
        error,
    };
}

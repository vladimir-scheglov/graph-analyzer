import type { FC } from "react";
import {
    RUI_ICONS, RUI_ICON_NAMES, categoryOf, categoryMeta, renderGlyph,
} from "../../ui/rui-icons-registry";

/**
 * Мост к реальному реестру rui-icons.
 * Раньше здесь был ручной каталог на 54 символа — всё, чего в нём не было,
 * рисовалось заглушкой. Теперь имя разрешается через индекс пакета,
 * поэтому в предпросмотре видна ровно та иконка, что выбрана в medias[].
 */
export const RuiIcon: FC<{ name: string; size?: number; className?: string }> = ({
    name, size = 18, className,
}) => (
    <span
        className={["mn-rui", className].filter(Boolean).join(" ")}
        style={{ width: size, height: size }}
        data-known={RUI_ICONS[name] ? undefined : "no"}
    >
        {renderGlyph(name)}
    </span>
);

export interface RuiIconDef { id: string; label: string; group: string; keywords: string; path: string; }

export const RUI_ICON_CATALOG: RuiIconDef[] = RUI_ICON_NAMES.map((id) => ({
    id, label: id, group: categoryMeta(categoryOf(id)).label, keywords: id.toLowerCase(), path: "",
}));

export const ICON_GROUPS = [...new Set(RUI_ICON_CATALOG.map((i) => i.group))];

export const iconById = (id: string): RuiIconDef | undefined =>
    RUI_ICON_CATALOG.find((i) => i.id.toLowerCase() === String(id || "").toLowerCase());
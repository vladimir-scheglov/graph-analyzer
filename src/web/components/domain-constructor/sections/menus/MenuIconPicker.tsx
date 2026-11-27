import { useMemo, useState, type FC } from "react";
import { useEditorStore } from "../../store/editor-store";
import { toast } from "../../ui/toast";
import { RuiIconPicker, renderGlyph } from "../../ui/rui-icons-registry-picker";
import { arr, str, low, resolveIcon } from "./menu-model";
import { ensureIconMedia, uniqueId } from "./menus-handlers";

interface Props {
    /** id записи medias[] — то, что пишется в menus[].icon. */
    value: string;
    onChange: (mediaId: string) => void;
}

/**
 * Привязка иконки к medias[]. Сам выбор символа — в пикере по всему
 * реестру rui-icons; здесь решается, к какой медиа-записи он относится.
 */
export const MenuIconPicker: FC<Props> = ({ value, onChange }) => {
    const schema = useEditorStore((s) => s.schema);
    const commit = useEditorStore((s) => s.commit);
    const [open, setOpen] = useState(false);
    const [reuse, setReuse] = useState(true);

    const target = resolveIcon(schema, value);
    const medias = useMemo(
        () => arr((schema as any)?.medias).filter((m: any) => low(m?.type) === "icon_name"),
        [schema],
    );

    const applyIcon = (iconName: string) => {
        const name = str(iconName).trim();
        if (!name) { onChange(""); return; }

        const existing = reuse ? medias.find((m: any) => low(m?.iconName) === low(name)) : null;
        if (existing?.id) {
            onChange(str(existing.id));
            toast.success(`Иконка «${str(existing.id)}»`, `Переиспользована медиа · iconName: ${name}`);
            return;
        }
        const used = new Set(arr((schema as any)?.medias).map((m: any) => str(m?.id)).filter(Boolean));
        const mediaId = value && !target.found ? value : uniqueId(`icons@${low(name)}`, used);
        commit((d) => { ensureIconMedia(d, mediaId, name); });
        onChange(mediaId);
        toast.success(`Создана медиа «${mediaId}»`, `medias[] · type: icon_name · iconName: ${name}`);
    };

    return (
        <>
            <div className="mn-iconfield">
                <button type="button"
                    className={`mn-icontrigger ${!value ? "mn-icontrigger--empty" : ""} ${value && !target.valid ? "mn-icontrigger--bad" : ""}`}
                    onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
                    title={value ? `${value} → ${target.iconName || "?"}` : "Иконка не выбрана"}>
                    <span className="mn-icontrigger__glyph">{renderGlyph(target.iconName)}</span>
                    <span className="mn-icontrigger__text">
                        {value
                            ? <><b>{value}</b><code>{target.found ? (target.iconName || "iconName не задан") : "медиа не найдено"}</code></>
                            : <i>Иконка не выбрана</i>}
                    </span>
                    {value && !target.valid && <span className="mn-icontrigger__warn">!</span>}
                    <span className="mn-icontrigger__chev">▾</span>
                </button>
                {value && <button className="mn-btn mn-btn--xs" title="Убрать иконку" onClick={() => onChange("")}>∅</button>}
            </div>

            <label className="mn-iconreuse">
                <input type="checkbox" checked={reuse} onChange={(e) => setReuse(e.target.checked)} />
                <span>Переиспользовать существующую медиа с тем же iconName</span>
                <b>{medias.length}</b>
            </label>

            <RuiIconPicker
                open={open}
                value={target.iconName}
                title={`Иконка раздела · ${value || "новая медиа"}`}
                onPick={applyIcon}
                onClose={() => setOpen(false)}
            />
        </>
    );
};
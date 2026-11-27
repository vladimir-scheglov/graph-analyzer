import { useMemo, useState, type FC, type ReactNode } from "react";
import { useEditorStore } from "../../store/editor-store";
import { cx } from "../entities/ui";
import { Icon, type IconName } from "../../ui/icons";
import { RuiIcon } from "./menu-icons";
import {
    defaultItemIndex, navOrder, placementMeta, readMenus, resolveIcon, resolveView,
    type MenuRec, type MenuSelection, type ViewTarget,
} from "./menu-model";

interface Props {
    menuId: string;
    selection: MenuSelection;
    onSelect: (sel: MenuSelection) => void;
    onOpenMenu: (menuId: string) => void;
    width: number;
    theme: "dark" | "light";
    dense: boolean;
    showIcons: boolean;
    showRoutes: boolean;
    showPriority: boolean;
    scope: "all" | "top" | "settings";
}

export const MenuPreview: FC<Props> = ({
    menuId, selection, onSelect, onOpenMenu, width, theme, dense,
    showIcons, showRoutes, showPriority, scope,
}) => {
    const schema = useEditorStore((s) => s.schema);
    const modelIndex = useEditorStore((s) => s.modelIndex);
    const [folded, setFolded] = useState<Set<string>>(() => new Set());

    const all = useMemo(() => readMenus(schema), [schema]);
    const current = all.find((m) => m.id === menuId) ?? null;
    const others = useMemo(
        () => navOrder(all.filter((m) => m.id !== menuId && (scope === "all" || m.placement === scope))),
        [all, menuId, scope],
    );

    const defIdx = defaultItemIndex(current);
    const selectedItem = selection.kind === "item" ? current?.items[selection.index] ?? null : null;
    const effectiveItem = selectedItem
        ?? (current?.type === "root_group" && defIdx !== null ? current!.items[defIdx] : null);
    const target: ViewTarget | null = effectiveItem
        ? resolveView(schema, modelIndex, effectiveItem.view)
        : current?.type === "root_menu" ? resolveView(schema, modelIndex, current.view) : null;

    const iconOf = (ref: string, fallback: IconName): ReactNode => {
        const ic = resolveIcon(schema, ref);
        if (ic.valid && ic.iconName) return <RuiIcon name={ic.iconName} size={17} />;
        return <Icon name={fallback} />;
    };

    /** Клик по корню только выбирает — раскрытием управляет исключительно шеврон. */
    const clickRoot = (m: MenuRec, isCurrent: boolean) => {
        if (!isCurrent) { onOpenMenu(m.id); return; }
        if (m.type === "root_menu") { onSelect({ kind: "root" }); return; }
        const d = defaultItemIndex(m);
        onSelect(d !== null ? { kind: "item", index: d } : { kind: "root" });
    };

    const toggleFold = (key: string) => setFolded((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    const renderRoot = (m: MenuRec, isCurrent: boolean) => {
        const isRootActive = isCurrent && selection.kind === "root";
        const open = !folded.has(m.id);
        const items = isCurrent ? navOrder(m.items) : navOrder(m.items).slice(0, 4);
        const ownDef = isCurrent ? defIdx : defaultItemIndex(m);
        const rootHue = m.type === "root_menu" ? "--ent-cyan" : "--ent-violet";

        return (
            <div key={m.id} className="mnp-root">
                <div className="mnp-rootline">
                    {m.type === "root_group" && (
                        <button className="mnp-fold" data-folded={folded.has(m.id) || undefined}
                            onClick={(e) => { e.stopPropagation(); toggleFold(m.id); }}
                            aria-label={folded.has(m.id) ? "Развернуть раздел" : "Свернуть раздел"}
                            title={folded.has(m.id) ? "Развернуть раздел" : "Свернуть раздел"}>
                            <Icon name="chevronRight" />
                        </button>
                    )}
                    <button
                        className={cx("mnp-item", isCurrent && "mnp-item--current", isRootActive && "mnp-item--active")}
                        style={{ ["--k" as never]: `var(${rootHue})` }}
                        onClick={() => clickRoot(m, isCurrent)}
                        title={`${m.label || m.id} · ${m.route}${m.type === "root_group" ? " · открывает пункт по умолчанию" : ""}`}>
                        {showIcons && (
                            <span className="mnp-ico">
                                {iconOf(m.icon, m.type === "root_menu" ? "listView" : "folder")}
                            </span>
                        )}
                        <span className="mnp-label">{m.label || m.id}</span>
                        {showPriority && m.priority !== undefined && <span className="mnp-prio">{m.priority}</span>}
                        {m.type === "root_group" && m.items.length > 0 && <span className="mnp-count">{m.items.length}</span>}
                    </button>
                </div>

                {showRoutes && (
                    <div className="mnp-route" style={{ paddingLeft: showIcons ? 52 : 28 }}>
                        <span className="mnp-route__tick" aria-hidden="true" />
                        <code>{m.route || "route не задан"}</code>
                    </div>
                )}

                {m.type === "root_group" && open && items.map((it) => {
                    const active = isCurrent && selection.kind === "item" && selection.index === it.index;
                    const isDefault = ownDef === it.index;
                    const vt = resolveView(schema, modelIndex, it.view);
                    return (
                        <div key={`${m.id}:${it.id}:${it.index}`} className="mnp-leaf">
                            <button
                                className={cx("mnp-item", "mnp-item--child", active && "mnp-item--active")}
                                style={{
                                    ["--k" as never]: `var(${vt.found ? vt.hue : "--danger"})`,
                                    paddingLeft: showIcons ? 48 : 34,
                                }}
                                onClick={() => isCurrent && onSelect({ kind: "item", index: it.index })}
                                title={`${it.label || it.id} · ${it.route}`}>
                                {showIcons && (
                                    <span className="mnp-ico">
                                        {iconOf(it.icon, (vt.found ? vt.icon : "listView") as IconName)}
                                    </span>
                                )}
                                <span className="mnp-label">{it.label || it.id}</span>
                                {isDefault && <span className="mnp-def" title="Открывается при переходе на маршрут корня">default</span>}
                                {showPriority && it.priority !== undefined && <span className="mnp-prio">{it.priority}</span>}
                                {isCurrent && (!it.view || !vt.found || !vt.allowed) && <span className="mnp-bad">!</span>}
                            </button>
                            {showRoutes && (
                                <div className="mnp-route mnp-route--child" style={{ paddingLeft: showIcons ? 66 : 42 }}>
                                    <span className="mnp-route__tick" aria-hidden="true" />
                                    <code>{it.route || "route не задан"}</code>
                                </div>
                            )}
                        </div>
                    );
                })}

                {m.type === "root_group" && open && m.items.length === 0 && (
                    <div className="mnp-nokids" style={{ paddingLeft: showIcons ? 52 : 34 }}>Раздел пуст</div>
                )}
            </div>
        );
    };

    const inScope = (m: MenuRec) => scope === "all" || m.placement === scope;
    const topRoots = [...(current && current.placement === "top" && inScope(current) ? [current] : []), ...others.filter((m) => m.placement === "top")];
    const setRoots = [...(current && current.placement === "settings" && inScope(current) ? [current] : []), ...others.filter((m) => m.placement === "settings")];

    const routeShown = effectiveItem ? effectiveItem.route : current?.route ?? "";
    const detailTitle = effectiveItem ? (effectiveItem.label || effectiveItem.id) : (current?.label || current?.id || "");
    const viaDefault = !selectedItem && !!effectiveItem;

    return (
        <div className="mnp">
            <div className="mnp-frame" data-theme={theme} data-dense={dense || undefined} style={{ width }}>
                <div className="mnp-brand"><Icon name="home" /><span>R-Vision EVO</span></div>
                <div className="mnp-body ent-scroll">
                    {topRoots.length > 0 && <div className="mnp-section">Главное меню</div>}
                    {topRoots.map((m) => renderRoot(m, m.id === menuId))}
                    {setRoots.length > 0 && <div className="mnp-section mnp-section--settings">Настройки</div>}
                    {setRoots.map((m) => renderRoot(m, m.id === menuId))}
                    {topRoots.length + setRoots.length === 0 && <div className="mnp-empty">Нет разделов в этой области</div>}
                </div>
            </div>

            <div className="mnp-detail">
                {current ? (
                    <>
                        <div className="mnp-detail__head">
                            <span className="mnp-detail__kind" style={{ ["--k" as never]: `var(${placementMeta(current.placement).hue})` }}>
                                {placementMeta(current.placement).label}
                            </span>
                            <b>{detailTitle}</b>
                            {viaDefault && <span className="mnp-detail__auto">открывается по умолчанию</span>}
                        </div>

                        {current.type === "root_group" && viaDefault && (
                            <div className="mnp-detail__row"><span>Маршрут корня</span><code>{current.route || "—"}</code></div>
                        )}
                        <div className="mnp-detail__row">
                            <span>{effectiveItem ? "Маршрут пункта" : "Маршрут"}</span><code>{routeShown || "—"}</code>
                        </div>
                        {effectiveItem && <div className="mnp-detail__row"><span>Пункт</span><b>{effectiveItem.id}</b></div>}

                        {current.type === "root_group" && !effectiveItem ? (
                            <div className="mnp-detail__bad">
                                В разделе нет пунктов — переход по маршруту корня ничего не откроет.
                            </div>
                        ) : !target?.ref ? (
                            <div className="mnp-detail__bad">Представление не выбрано — пункт не откроется</div>
                        ) : !target.found ? (
                            <div className="mnp-detail__bad">
                                Представление «{target.ref}» не найдено{target.external ? ` (домен ${target.domain} не загружен)` : ""}
                            </div>
                        ) : !target.allowed ? (
                            <div className="mnp-detail__bad">Тип «{target.type}» недопустим в меню</div>
                        ) : (
                            <>
                                <div className="mnp-detail__row"><span>Представление</span><code>{target.ref}</code></div>
                                <div className="mnp-detail__row"><span>Тип</span><b style={{ color: `var(${target.hue})` }}>{target.glyph} {target.typeLabel}</b></div>
                                {target.entity && <div className="mnp-detail__row"><span>Сущность</span><b>{target.entity}</b></div>}
                                {target.external && <div className="mnp-detail__row"><span>Домен</span><b>{target.domain}</b></div>}
                                <div className="mnp-canvas" style={{ ["--k" as never]: `var(${target.hue})` }}>
                                    <span className="mnp-canvas__glyph">{target.glyph}</span>
                                    <span>{target.label}</span>
                                    <em>откроется при переходе по маршруту</em>
                                </div>
                            </>
                        )}
                    </>
                ) : (
                    <div className="mnp-detail__hint">
                        <Icon name="target" />
                        Нажмите раздел или пункт — увидите маршрут, представление и сущность. Шеврон слева сворачивает раздел, клик по названию — нет.
                    </div>
                )}
            </div>
        </div>
    );
};
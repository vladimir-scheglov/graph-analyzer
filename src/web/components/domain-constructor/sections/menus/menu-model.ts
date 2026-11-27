export const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);
export const low = (v: unknown): string => str(v).trim().toLowerCase();
export const numOr = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export type MenuRootType = "root_group" | "root_menu";
export type MenuPlacement = "top" | "settings";

export const ROOT_TYPES = [
  {
    value: "root_group",
    label: "Группа разделов",
    short: "группа",
    glyph: "⊞",
    hue: "--ent-violet",
    hint: "Раскрывающийся раздел левой панели. Содержит items[] — плоский список подразделов, каждый со своим view. При переходе на маршрут корня открывается пункт из поля default.",
  },
  {
    value: "root_menu",
    label: "Одиночный пункт",
    short: "пункт",
    glyph: "▤",
    hue: "--ent-cyan",
    hint: "Самостоятельный пункт меню без подразделов. Открывает одно представление, указанное в view.",
  },
] as const;

export const PLACEMENTS = [
  {
    value: "top",
    label: "Главное меню",
    short: "top",
    glyph: "☰",
    hue: "--ent-cyan",
    hint: "Раздел попадает в основную навигацию системы — верхняя часть левой панели.",
  },
  {
    value: "settings",
    label: "Настройки",
    short: "settings",
    glyph: "⚙",
    hue: "--ent-amber",
    hint: "Раздел попадает в блок «Настройки» главного меню — для справочников и конфигурации.",
  },
] as const;

export const rootTypeMeta = (t: string) =>
  ROOT_TYPES.find((x) => x.value === t) ?? ROOT_TYPES[0];
export const placementMeta = (p: string) =>
  PLACEMENTS.find((x) => x.value === p) ?? PLACEMENTS[0];

export const MENU_VIEW_TYPES = new Set([
  "list",
  "tabs_list",
  "tree",
  "dashboard",
  "dashboard_tree",
]);

const VIEW_META: Record<
  string,
  { glyph: string; hue: string; label: string; icon: string }
> = {
  list: { glyph: "▤", hue: "--ent-cyan", label: "Список", icon: "listView" },
  tabs_list: {
    glyph: "⊟",
    hue: "--ent-teal",
    label: "Список с вкладками",
    icon: "listView",
  },
  tree: { glyph: "⌸", hue: "--ent-green", label: "Дерево", icon: "treeView" },
  dashboard: {
    glyph: "◫",
    hue: "--ent-amber",
    label: "Дашборд",
    icon: "dashboardView",
  },
  dashboard_tree: {
    glyph: "⌺",
    hue: "--ent-violet",
    label: "Дашборд с деревом",
    icon: "dashboardView",
  },
  entity: {
    glyph: "▣",
    hue: "--ent-blue",
    label: "Форма объекта",
    icon: "formView",
  },
  page: {
    glyph: "▢",
    hue: "--ent-pink",
    label: "Полноэкранная карточка",
    icon: "formView",
  },
  panel: { glyph: "▭", hue: "--ent-blue", label: "Панель", icon: "formView" },
  modal: {
    glyph: "◱",
    hue: "--ent-amber",
    label: "Модальное окно",
    icon: "formView",
  },
};
export const viewMeta = (t: string) =>
  VIEW_META[t] ?? {
    glyph: "▫",
    hue: "--text-500",
    label: t || "—",
    icon: "listView",
  };

/* ═══════════ slug / route ═══════════ */

const TRANSLIT: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "c",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

export function slugify(input: string): string {
  const s = str(input).trim().toLowerCase();
  let out = "";
  for (const ch of s) out += TRANSLIT[ch] ?? ch;
  return (
    out
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "section"
  );
}

export const ROUTE_RE = /^\/(?!-)[a-z0-9-]+(?<!-)(\/(?!-)[a-z0-9-]+(?<!-))*$/;
export const ID_RE = /^[A-Za-z_][A-Za-z0-9_.:#@$-]{0,62}$/;

export const joinRoute = (root: string, leaf: string): string =>
  `${str(root).replace(/\/+$/, "")}/${slugify(leaf)}`;

export const routeParent = (route: string): string => {
  const s = str(route).replace(/\/+$/, "");
  const i = s.lastIndexOf("/");
  return i > 0 ? s.slice(0, i) : "";
};
export const routeLeaf = (route: string): string => {
  const s = str(route).replace(/\/+$/, "");
  return s.slice(s.lastIndexOf("/") + 1);
};

/* ═══════════ записи ═══════════ */

export interface MenuItemRec {
  index: number;
  id: string;
  route: string;
  label: string;
  type: string;
  view: string;
  icon: string;
  priority?: number;
  description: string;
  raw: Record<string, unknown>;
}

export interface MenuRec {
  index: number;
  id: string;
  route: string;
  label: string;
  type: MenuRootType;
  rawType: string;
  placement: MenuPlacement;
  rawPlacement: string;
  icon: string;
  priority?: number;
  view: string;
  /** YAML-поле называется `default`; defaultItem оставлен для чтения старых файлов. */
  defaultItem: string;
  description: string;
  items: MenuItemRec[];
  raw: Record<string, unknown>;
}

export function readMenus(schema: any): MenuRec[] {
  return arr(schema?.menus).map((m: any, index: number) => ({
    index,
    id: str(m?.id),
    route: str(m?.route),
    label: str(m?.label),
    type: low(m?.type) === "root_menu" ? "root_menu" : "root_group",
    rawType: str(m?.type),
    placement: low(m?.placement) === "settings" ? "settings" : "top",
    rawPlacement: str(m?.placement),
    icon: str(m?.icon),
    priority: numOr(m?.priority),
    view: str(m?.view),
    defaultItem: str(m?.default ?? m?.defaultItem),
    description: str(m?.description),
    items: arr(m?.items).map((it: any, i: number) => ({
      index: i,
      id: str(it?.id),
      route: str(it?.route),
      label: str(it?.label),
      type: str(it?.type),
      view: str(it?.view),
      icon: str(it?.icon),
      priority: numOr(it?.priority),
      description: str(it?.description),
      raw: (it ?? {}) as Record<string, unknown>,
    })),
    raw: (m ?? {}) as Record<string, unknown>,
  }));
}

export function navOrder<
  T extends { priority?: number; label: string; id: string },
>(list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      (b.priority ?? 1000) - (a.priority ?? 1000) ||
      (a.label || a.id).localeCompare(b.label || b.id, "ru"),
  );
}

/** Какой пункт откроется при переходе на маршрут корня. */
export function defaultItemIndex(menu: MenuRec | null): number | null {
  if (!menu || menu.type !== "root_group" || !menu.items.length) return null;
  if (menu.defaultItem) {
    const hit = menu.items.find((i) => i.id === menu.defaultItem);
    if (hit) return hit.index;
  }
  const ordered = navOrder(menu.items);
  return ordered.length ? ordered[0].index : null;
}

/* ═══════════ выделение в предпросмотре ═══════════ */

export type MenuSelection = { kind: "root" } | { kind: "item"; index: number };

export const sameSelection = (a: MenuSelection, b: MenuSelection): boolean =>
  a.kind === b.kind &&
  (a.kind === "root" || (b.kind === "item" && a.index === b.index));

/* ═══════════ ссылки ═══════════ */

export interface ViewTarget {
  ref: string;
  local: string;
  domain: string | null;
  external: boolean;
  found: boolean;
  type: string;
  label: string;
  entity: string;
  allowed: boolean;
  glyph: string;
  hue: string;
  typeLabel: string;
  icon: string;
}

export function splitRef(ref: unknown): {
  domain: string | null;
  local: string;
} {
  const s = str(ref).trim();
  const i = s.indexOf("/");
  return i > 0
    ? { domain: s.slice(0, i), local: s.slice(i + 1) }
    : { domain: null, local: s };
}

export function resolveView(
  schema: any,
  modelIndex: any,
  ref: unknown,
): ViewTarget {
  const raw = str(ref);
  const { domain, local } = splitRef(raw);
  const current = str(schema?.metadata?.id);
  const external = !!domain && low(domain) !== low(current);
  const base: ViewTarget = {
    ref: raw,
    local,
    domain,
    external,
    found: false,
    type: "",
    label: "",
    entity: "",
    allowed: false,
    glyph: "▫",
    hue: "--text-500",
    typeLabel: "—",
    icon: "listView",
  };
  if (!raw) return base;
  let hit: any = null;
  if (!external)
    hit =
      arr(schema?.views).find((v: any) => low(v?.id) === low(local)) ?? null;
  else {
    const items = modelIndex?.schemasByDomain?.[domain]?.sections?.views?.items;
    hit = arr(items).find((v: any) => low(v?.id) === low(local)) ?? null;
  }
  if (!hit) return base;
  const type = str(hit.type) || "list";
  const m = viewMeta(type);
  return {
    ...base,
    found: true,
    type,
    allowed: MENU_VIEW_TYPES.has(type),
    label: str(hit.label) || local,
    entity: str(hit.entity) || str(hit.source?.entity),
    glyph: m.glyph,
    hue: m.hue,
    typeLabel: m.label,
    icon: m.icon,
  };
}

export function viewOptions(schema: any, modelIndex: any) {
  const current = str(schema?.metadata?.id);
  const out: Array<{
    value: string;
    label: string;
    hint: string;
    group: string;
    badge: string;
    glyph: string;
    hue: string;
  }> = [];
  const push = (v: any, domainPrefix: string, group: string) => {
    const id = str(v?.id);
    if (!id) return;
    const type = str(v?.type) || "list";
    const m = viewMeta(type);
    const ok = MENU_VIEW_TYPES.has(type);
    out.push({
      value: domainPrefix ? `${domainPrefix}/${id}` : id,
      label: str(v?.label) || id,
      hint: `${id} · ${m.label}${v?.entity ? ` · ${str(v.entity)}` : ""}${ok ? "" : " · недопустимый тип для меню"}`,
      group: `${group} · ${m.label}`,
      badge: ok ? m.glyph : "✕",
      glyph: m.glyph,
      hue: ok ? m.hue : "--danger",
    });
  };
  for (const v of arr(schema?.views)) push(v, "", "Текущий домен");
  const domains = modelIndex?.schemasByDomain ?? {};
  for (const key of Object.keys(domains)) {
    if (low(key) === low(current)) continue;
    for (const v of arr(domains[key]?.sections?.views?.items))
      push(v, key, `Внешние · ${key}`);
  }
  return out;
}

export interface MediaTarget {
  ref: string;
  found: boolean;
  iconName: string;
  type: string;
  valid: boolean;
  external: boolean;
}

export function resolveIcon(schema: any, ref: unknown): MediaTarget {
  const raw = str(ref);
  if (!raw)
    return {
      ref: raw,
      found: false,
      iconName: "",
      type: "",
      valid: false,
      external: false,
    };
  const { domain, local } = splitRef(raw);
  const current = str(schema?.metadata?.id);
  const external = !!domain && low(domain) !== low(current);
  const hit = arr(schema?.medias).find((m: any) => low(m?.id) === low(local));
  if (!hit)
    return {
      ref: raw,
      found: false,
      iconName: "",
      type: "",
      valid: false,
      external,
    };
  const type = str(hit.type);
  return {
    ref: raw,
    found: true,
    iconName: str(hit.iconName),
    type,
    valid: type === "icon_name" && !!str(hit.iconName),
    external,
  };
}

/* ═══════════ валидация ═══════════ */

export interface MenuIssue {
  severity: "error" | "warning";
  message: string;
  scope: "root" | "item";
  itemIndex?: number;
  field: string;
  fix?:
    | "unique-id"
    | "route-format"
    | "route-prefix"
    | "priority"
    | "item-type"
    | "default";
}

export function allRoutes(schema: any): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of arr(schema?.menus)) {
    const r = low(m?.route);
    if (r && !map.has(r)) map.set(r, str(m?.id));
    for (const it of arr(m?.items)) {
      const ir = low(it?.route);
      if (ir && !map.has(ir)) map.set(ir, `${str(m?.id)}/${str(it?.id)}`);
    }
  }
  return map;
}

export function validateMenu(
  schema: any,
  modelIndex: any,
  menu: MenuRec | null,
) {
  const issues: MenuIssue[] = [];
  const byItem = new Map<number, MenuIssue[]>();
  const root: MenuIssue[] = [];
  const add = (i: MenuIssue) => {
    issues.push(i);
    if (i.scope === "root") root.push(i);
    else {
      const k = i.itemIndex ?? -1;
      byItem.set(k, [...(byItem.get(k) ?? []), i]);
    }
  };
  if (!menu) return { issues, root, byItem, errors: 0, warnings: 0 };

  const others = arr(schema?.menus).filter((m: any) => str(m?.id) !== menu.id);
  const routes = allRoutes(schema);

  if (!menu.id)
    add({
      severity: "error",
      scope: "root",
      field: "id",
      message: "Не задан ID раздела",
    });
  else {
    if (!ID_RE.test(menu.id))
      add({
        severity: "error",
        scope: "root",
        field: "id",
        message: `ID «${menu.id}»: латиница, цифры, _ . : # @ $ -, до 63 символов`,
      });
    if (others.some((m: any) => low(m?.id) === low(menu.id)))
      add({
        severity: "error",
        scope: "root",
        field: "id",
        message: `ID «${menu.id}» уже используется другим разделом`,
        fix: "unique-id",
      });
  }

  if (!menu.route)
    add({
      severity: "error",
      scope: "root",
      field: "route",
      message: "Не задан route — раздел не попадёт в адресную строку",
    });
  else {
    if (!ROUTE_RE.test(menu.route))
      add({
        severity: "error",
        scope: "root",
        field: "route",
        message: `route «${menu.route}»: только /, строчные буквы, цифры и дефис; сегмент не начинается и не заканчивается дефисом`,
        fix: "route-format",
      });
    const owner = routes.get(low(menu.route));
    if (owner && owner !== menu.id)
      add({
        severity: "error",
        scope: "root",
        field: "route",
        message: `route «${menu.route}» уже занят (${owner}) — маршруты уникальны в системе`,
      });
  }

  if (!menu.label)
    add({
      severity: "warning",
      scope: "root",
      field: "label",
      message: "Не задан label — в панели будет показан ID",
    });
  if (!menu.rawType)
    add({
      severity: "error",
      scope: "root",
      field: "type",
      message: "Не задан type: root_group или root_menu",
    });
  else if (!["root_group", "root_menu"].includes(low(menu.rawType)))
    add({
      severity: "error",
      scope: "root",
      field: "type",
      message: `type «${menu.rawType}»: допустимы root_group и root_menu`,
    });
  if (!menu.rawPlacement)
    add({
      severity: "error",
      scope: "root",
      field: "placement",
      message: "Не задан placement: top или settings",
    });
  else if (!["top", "settings"].includes(low(menu.rawPlacement)))
    add({
      severity: "error",
      scope: "root",
      field: "placement",
      message: `placement «${menu.rawPlacement}»: допустимы top и settings`,
    });

  if (menu.priority !== undefined && menu.priority < 1000)
    add({
      severity: "warning",
      scope: "root",
      field: "priority",
      message: `priority = ${menu.priority} — должно быть ≥ 1000`,
      fix: "priority",
    });

  const checkIcon = (
    ref: string,
    scope: "root" | "item",
    itemIndex?: number,
  ) => {
    if (!ref) return;
    const ic = resolveIcon(schema, ref);
    const at =
      scope === "root"
        ? { scope, field: "icon" }
        : { scope, itemIndex, field: "icon" };
    if (ic.external)
      add({
        ...at,
        severity: "error",
        message: `Иконка «${ref}»: медиа должна быть объявлена в medias[] текущего домена`,
      } as MenuIssue);
    else if (!ic.found)
      add({
        ...at,
        severity: "error",
        message: `Иконка «${ref}» не найдена в medias[]`,
      } as MenuIssue);
    else if (ic.type !== "icon_name")
      add({
        ...at,
        severity: "error",
        message: `Медиа «${ref}» имеет type «${ic.type}» — для меню нужен icon_name`,
      } as MenuIssue);
    else if (!ic.iconName)
      add({
        ...at,
        severity: "warning",
        message: `У медиа «${ref}» не задан iconName — иконка не отрисуется`,
      } as MenuIssue);
  };
  checkIcon(menu.icon, "root");

  if (menu.type === "root_menu") {
    if (!menu.view)
      add({
        severity: "error",
        scope: "root",
        field: "view",
        message: "root_menu обязан иметь view",
      });
    else {
      const t = resolveView(schema, modelIndex, menu.view);
      if (!t.found)
        add({
          severity: t.external ? "warning" : "error",
          scope: "root",
          field: "view",
          message: t.external
            ? `Домен «${t.domain}» не загружен — view не проверен`
            : `Представление «${menu.view}» не найдено`,
        });
      else if (!t.allowed)
        add({
          severity: "error",
          scope: "root",
          field: "view",
          message: `view «${menu.view}» имеет тип «${t.type}» — в меню допустимы list, tabs_list, tree, dashboard, dashboard_tree`,
        });
    }
    if (menu.items.length)
      add({
        severity: "warning",
        scope: "root",
        field: "items",
        message: "items[] у root_menu игнорируется — используйте root_group",
      });
    if (menu.defaultItem)
      add({
        severity: "warning",
        scope: "root",
        field: "default",
        message: "default у root_menu игнорируется",
      });
  } else {
    if (menu.view)
      add({
        severity: "warning",
        scope: "root",
        field: "view",
        message: "view у root_group игнорируется — задайте view каждому пункту",
      });
    if (!menu.items.length)
      add({
        severity: "warning",
        scope: "root",
        field: "items",
        message: "root_group без items[] — раздел будет пустым",
      });
    if (
      menu.defaultItem &&
      !menu.items.some((i) => i.id === menu.defaultItem)
    ) {
      add({
        severity: "error",
        scope: "root",
        field: "default",
        message: `default «${menu.defaultItem}» не найден среди items[] — при переходе на маршрут корня откроется первый пункт`,
        fix: "default",
      });
    }
    if (!menu.defaultItem && menu.items.length > 1) {
      add({
        severity: "warning",
        scope: "root",
        field: "default",
        message:
          "default не задан — корень откроет пункт с наибольшим priority",
        fix: "default",
      });
    }
  }

  const itemIds = new Set<string>();
  for (const it of menu.items) {
    const label = it.label || it.id || `пункт ${it.index + 1}`;
    const at = { scope: "item" as const, itemIndex: it.index };
    if (!it.id)
      add({
        ...at,
        severity: "error",
        field: "id",
        message: `Пункт «${label}»: не задан ID`,
      });
    else {
      if (!ID_RE.test(it.id))
        add({
          ...at,
          severity: "error",
          field: "id",
          message: `Пункт «${it.id}»: недопустимый ID`,
        });
      if (itemIds.has(low(it.id)))
        add({
          ...at,
          severity: "error",
          field: "id",
          message: `ID «${it.id}» встречается в разделе дважды`,
          fix: "unique-id",
        });
      if (low(it.id) === low(menu.id))
        add({
          ...at,
          severity: "error",
          field: "id",
          message: `ID пункта совпадает с ID корневого раздела «${menu.id}»`,
          fix: "unique-id",
        });
      itemIds.add(low(it.id));
    }
    if (!it.label)
      add({
        ...at,
        severity: "warning",
        field: "label",
        message: `Пункт «${label}»: не задан label`,
      });
    if (low(it.type) !== "menu")
      add({
        ...at,
        severity: "error",
        field: "type",
        message: `Пункт «${label}»: type должен быть menu`,
        fix: "item-type",
      });

    if (!it.route)
      add({
        ...at,
        severity: "error",
        field: "route",
        message: `Пункт «${label}»: не задан route`,
      });
    else {
      if (!ROUTE_RE.test(it.route))
        add({
          ...at,
          severity: "error",
          field: "route",
          message: `route «${it.route}»: недопустимый формат`,
          fix: "route-format",
        });
      const owner = routes.get(low(it.route));
      if (owner && owner !== `${menu.id}/${it.id}`)
        add({
          ...at,
          severity: "error",
          field: "route",
          message: `route «${it.route}» уже занят (${owner})`,
        });
      if (
        menu.route &&
        !low(it.route).startsWith(low(menu.route).replace(/\/+$/, "") + "/")
      ) {
        add({
          ...at,
          severity: "warning",
          field: "route",
          message: `route пункта не начинается с пути раздела «${menu.route}»`,
          fix: "route-prefix",
        });
      }
    }

    if (!it.view)
      add({
        ...at,
        severity: "error",
        field: "view",
        message: `Пункт «${label}»: не выбрано представление`,
      });
    else {
      const t = resolveView(schema, modelIndex, it.view);
      if (!t.found)
        add({
          ...at,
          severity: t.external ? "warning" : "error",
          field: "view",
          message: t.external
            ? `Домен «${t.domain}» не загружен — view не проверен`
            : `Представление «${it.view}» не найдено`,
        });
      else if (!t.allowed)
        add({
          ...at,
          severity: "error",
          field: "view",
          message: `view «${it.view}» имеет тип «${t.type}» — недопустим для меню`,
        });
    }
    if (it.priority !== undefined && it.priority < 1000)
      add({
        ...at,
        severity: "warning",
        field: "priority",
        message: `priority = ${it.priority} — должно быть ≥ 1000`,
        fix: "priority",
      });
    checkIcon(it.icon, "item", it.index);
  }

  return {
    issues,
    root,
    byItem,
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
  };
}

export function menuStats(m: MenuRec) {
  return {
    items: m.items.length,
    views: new Set(m.items.map((i) => i.view).filter(Boolean)).size,
    noView: m.items.filter((i) => !i.view).length,
    noRoute: m.items.filter((i) => !i.route).length,
    icons: m.items.filter((i) => !!i.icon).length + (m.icon ? 1 : 0),
    depth: m.type === "root_group" ? 2 : 1,
  };
}

export function findMenuUsages(
  schema: any,
  menuId: string,
): Array<{ path: string }> {
  const out: Array<{ path: string }> = [];
  if (!menuId) return out;
  const walk = (node: any, path: string) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${path}[${i}]`));
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      const p = path ? `${path}.${k}` : k;
      if (typeof v === "string" && v === menuId && /menu/i.test(k))
        out.push({ path: p });
      else walk(v, p);
    }
  };
  for (const key of [
    "views",
    "actions",
    "uiRules",
    "accessRules",
    "mixins",
    "settings",
  ])
    walk(schema?.[key], key);
  return out;
}

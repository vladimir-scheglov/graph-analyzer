import {
  arr,
  str,
  low,
  readMenus,
  ROUTE_RE,
  type MenuIssue,
  type MenuRec,
} from "./menu-model";

/* ═══════════════════════════════════════════════════════════
   route уникален в системе, КРОМЕ корневых групп.
   root_group с одинаковым route в разных доменах — это ОДИН
   общий узел навигации, куда каждый домен добавляет свои пункты.
   Конфликтуют только root_menu и items.
   ═══════════════════════════════════════════════════════════ */

const norm = (v: unknown) => str(v).trim().toLowerCase();

export function identityKeys(
  domainId: string,
  menuId: string,
  itemId: string | null,
): string[] {
  const d = norm(domainId);
  const m = norm(menuId);
  const i = itemId ? norm(itemId) : null;
  const keys = new Set<string>();
  if (!d || !m) return [];

  if (i) {
    keys.add(`${d}/${m}::${i}`);
    keys.add(`${d}/${m}.${i}`);
    keys.add(`${d}/${m}/${i}`);
    keys.add(`${d}/${i}`);
  } else {
    keys.add(`${d}/${m}::@root`);
    keys.add(`${d}/${m}`);
    const dot = m.lastIndexOf(".");
    if (dot > 0) {
      const head = m.slice(0, dot);
      const tail = m.slice(dot + 1);
      keys.add(`${d}/${head}::${tail}`);
      keys.add(`${d}/${head}.${tail}`);
      keys.add(`${d}/${head}/${tail}`);
      keys.add(`${d}/${tail}`);
    }
  }
  return [...keys];
}

export interface PublishedRoute {
  key: string;
  keys: string[];
  route: string;
  raw: string;
  domainId: string;
  menuId: string;
  itemId: string | null;
  label: string;
  view: string;
  type: string;
  placement: string;
  /** Корневая группа: маршрут может разделяться между доменами. */
  isGroup: boolean;
}

export interface PublishedRouteIndex {
  ready: boolean;
  generatedAt: string;
  domains: string[];
  routes: PublishedRoute[];
  byRoute: Map<string, PublishedRoute[]>;
  sources: string[];
}

const looksLikeGroup = (type: unknown, itemId: string | null, view: unknown) =>
  norm(type) === "root_group" || (!itemId && !str(view));

function harvest(modelIndex: any): {
  routes: PublishedRoute[];
  sources: string[];
} {
  const out: PublishedRoute[] = [];
  const sources: string[] = [];

  const pushMenu = (m: any, domainRaw: unknown) => {
    const domainId = str(domainRaw);
    const menuId = str(m?.id);
    if (!domainId || !menuId) return;

    const add = (
      routeRaw: unknown,
      itemId: string | null,
      label: unknown,
      view: unknown,
      type: unknown,
      placement: unknown,
    ) => {
      const raw = str(routeRaw);
      const route = norm(raw);
      if (!route) return;
      const keys = identityKeys(domainId, menuId, itemId);
      out.push({
        key: keys[0] ?? `${norm(domainId)}/${norm(menuId)}`,
        keys,
        route,
        raw,
        domainId,
        menuId,
        itemId,
        label: str(label) || itemId || menuId,
        view: str(view),
        type: str(type),
        placement: str(placement) || "top",
        isGroup: looksLikeGroup(type, itemId, view),
      });
    };

    add(m?.route, null, m?.label, m?.view, m?.type, m?.placement);
    for (const it of arr(m?.items)) {
      add(
        it?.route,
        str(it?.id) || null,
        it?.label,
        it?.view,
        it?.type,
        m?.placement,
      );
    }
  };

  const flat = arr(modelIndex?.menus);
  if (flat.length) {
    sources.push("modelIndex.menus");
    for (const m of flat) pushMenu(m, m?.domainId);
  }

  const sbd = (modelIndex?.schemasByDomain ?? {}) as Record<string, any>;
  let nested = 0;
  for (const [domainId, snap] of Object.entries(sbd)) {
    const items = arr(snap?.sections?.menus?.items);
    nested += items.length;
    for (const m of items) pushMenu(m, domainId);
  }
  if (nested) sources.push("schemasByDomain[].sections.menus");

  const byFqid = modelIndex?.menusByFqid as Record<string, any> | undefined;
  if (byFqid && typeof byFqid === "object") {
    let n = 0;
    for (const [fqid, m] of Object.entries(byFqid)) {
      const domainId = fqid.includes("/")
        ? fqid.slice(0, fqid.indexOf("/"))
        : str((m as any)?.domainId);
      const before = out.length;
      pushMenu(m, domainId);
      n += out.length - before;
    }
    if (n) sources.push("menusByFqid");
  }

  return { routes: out, sources };
}

/**
 * Один узел приходит из нескольких источников индекса и в разных
 * формах записи (вложенный пункт / плоский составной id).
 * Склеиваем записи, у которых пересекается набор алиасов.
 */
function clusterRecords(records: PublishedRoute[]): PublishedRoute[] {
  const clusters: PublishedRoute[][] = [];
  for (const r of records) {
    const hit = clusters.find((c) =>
      c.some((x) => x.keys.some((k) => r.keys.includes(k))),
    );
    if (hit) hit.push(r);
    else clusters.push([r]);
  }
  return clusters.map((c) => {
    const rep = c.find((x) => x.itemId) ?? c.find((x) => x.view) ?? c[0];
    return {
      ...rep,
      keys: [...new Set(c.flatMap((x) => x.keys))],
      isGroup: c.every((x) => x.isGroup),
    };
  });
}

const indexCache = new WeakMap<object, PublishedRouteIndex>();

export function publishedRoutes(modelIndex: any): PublishedRouteIndex {
  if (!modelIndex || typeof modelIndex !== "object") {
    return {
      ready: false,
      generatedAt: "",
      domains: [],
      routes: [],
      byRoute: new Map(),
      sources: [],
    };
  }
  const hit = indexCache.get(modelIndex);
  if (hit) return hit;

  const { routes: rawRoutes, sources } = harvest(modelIndex);
  const grouped = new Map<string, PublishedRoute[]>();
  for (const r of rawRoutes)
    grouped.set(r.route, [...(grouped.get(r.route) ?? []), r]);

  const byRoute = new Map<string, PublishedRoute[]>();
  const routes: PublishedRoute[] = [];
  const domains = new Set<string>();
  for (const [route, list] of grouped) {
    const merged = clusterRecords(list);
    byRoute.set(route, merged);
    routes.push(...merged);
    for (const r of merged) domains.add(r.domainId);
  }

  const idx: PublishedRouteIndex = {
    ready: routes.length > 0,
    generatedAt: str(modelIndex?.generatedAt),
    domains: [...domains].sort((a, b) => a.localeCompare(b, "en")),
    routes,
    byRoute,
    sources,
  };
  indexCache.set(modelIndex, idx);
  return idx;
}

/* ═══════════════ вердикты ═══════════════ */

export type RouteVerdict =
  | "ok"
  | "new"
  | "moved"
  | "renamed"
  | "shared"
  | "foreign"
  | "reassigned"
  | "invalid"
  | "unverified";

export const VERDICT_META: Record<
  RouteVerdict,
  { label: string; short: string; hue: string; glyph: string; hint: string }
> = {
  ok: {
    label: "Совпадает с моделью",
    short: "ок",
    hue: "--ent-green",
    glyph: "✓",
    hint: "Маршрут опубликован за этим же узлом — изменений нет.",
  },
  new: {
    label: "Новый маршрут",
    short: "новый",
    hue: "--ent-cyan",
    glyph: "＋",
    hint: "В опубликованной модели такого узла нет — путь свободен.",
  },
  moved: {
    label: "Маршрут изменён",
    short: "изменён",
    hue: "--ent-amber",
    glyph: "⇄",
    hint: "Узел опубликован под другим путём: внешние ссылки на старый адрес перестанут работать.",
  },
  renamed: {
    label: "ID изменён",
    short: "переименован",
    hue: "--ent-teal",
    glyph: "✎",
    hint: "Тот же путь и то же представление, но id узла изменился. Маршрут остаётся рабочим.",
  },
  shared: {
    label: "Общий узел навигации",
    short: "общий",
    hue: "--ent-violet",
    glyph: "⊕",
    hint: "root_group с одинаковым route в разных доменах — это один общий раздел, пункты всех доменов собираются вместе. Конфликта нет.",
  },
  foreign: {
    label: "Занят чужим доменом",
    short: "чужой",
    hue: "--danger",
    glyph: "✕",
    hint: "Маршрут уникален в системе. Другой домен опубликовал этот путь для пункта или корневого меню — публикация будет отклонена.",
  },
  reassigned: {
    label: "Занят другим узлом",
    short: "переназначен",
    hue: "--danger",
    glyph: "⇉",
    hint: "В опубликованной версии этого домена путь принадлежит другому разделу или пункту с другим представлением.",
  },
  invalid: {
    label: "Некорректный маршрут",
    short: "ошибка",
    hue: "--danger",
    glyph: "!",
    hint: "Путь пуст или не соответствует формату /segment/segment.",
  },
  unverified: {
    label: "Не проверено",
    short: "не проверено",
    hue: "--text-400",
    glyph: "?",
    hint: "Модель инсталляции не загружена. Обновите кэш модели, чтобы проверить уникальность в системе.",
  },
};

export interface RouteAuditRow {
  key: string;
  menuId: string;
  itemId: string | null;
  itemIndex: number | null;
  label: string;
  route: string;
  view: string;
  placement: string;
  isRoot: boolean;
  isGroup: boolean;
  verdict: RouteVerdict;
  severity: "error" | "warning" | "info" | "ok";
  message: string;
  owners: PublishedRoute[];
  sharedWith: PublishedRoute[];
  publishedRoute: string;
  suggestion: string;
}

export interface RouteAudit {
  ready: boolean;
  generatedAt: string;
  domains: string[];
  sources: string[];
  currentDomain: string;
  rows: RouteAuditRow[];
  removed: PublishedRoute[];
  counts: Record<RouteVerdict, number>;
  foreignDomains: string[];
  errors: number;
  warnings: number;
  blocking: boolean;
}

const takenSet = (schema: any, idx: PublishedRouteIndex): Set<string> => {
  const taken = new Set<string>();
  for (const m of readMenus(schema)) {
    if (m.type !== "root_group" && m.route) taken.add(low(m.route));
    for (const it of m.items) if (it.route) taken.add(low(it.route));
  }
  for (const r of idx.routes) if (!r.isGroup) taken.add(r.route);
  return taken;
};

export function freeRouteFor(base: string, taken: Set<string>): string {
  const clean = str(base).replace(/\/+$/, "") || "/section";
  let candidate = clean;
  let n = 2;
  while (taken.has(low(candidate))) candidate = `${clean}-${n++}`;
  return candidate;
}

const localOf = (ref: string) => {
  const s = norm(ref);
  return s.includes("/") ? s.slice(s.indexOf("/") + 1) : s;
};

export function auditRoutes(
  schema: any,
  modelIndex: any,
  menuId?: string,
): RouteAudit {
  const idx = publishedRoutes(modelIndex);
  const currentDomain = str(schema?.metadata?.id);
  const current = norm(currentDomain);
  const menus = readMenus(schema).filter((m) => !menuId || m.id === menuId);
  const taken = takenSet(schema, idx);
  const rows: RouteAuditRow[] = [];
  const claimed = new Set<string>();
  const groupRoutes = new Set<string>();
  const foreignDomains = new Set<string>();

  const counts: Record<RouteVerdict, number> = {
    ok: 0,
    new: 0,
    moved: 0,
    renamed: 0,
    shared: 0,
    foreign: 0,
    reassigned: 0,
    invalid: 0,
    unverified: 0,
  };

  for (const m of menus)
    if (m.type === "root_group" && m.route) groupRoutes.add(norm(m.route));

  const evaluate = (
    menu: MenuRec,
    route: string,
    itemId: string | null,
    itemIndex: number | null,
    label: string,
    view: string,
    isRoot: boolean,
  ) => {
    const isGroup = isRoot && menu.type === "root_group";
    const myKeys = identityKeys(currentDomain, menu.id, itemId);
    const myKeySet = new Set(myKeys);
    for (const k of myKeys) claimed.add(k);
    const key = myKeys[0] ?? `${current}/${norm(menu.id)}`;
    const r = norm(route);
    const owners = r ? (idx.byRoute.get(r) ?? []) : [];

    const isMine = (o: PublishedRoute) => o.keys.some((k) => myKeySet.has(k));
    const sameTarget = (o: PublishedRoute) =>
      !!view && !!o.view && localOf(o.view) === localOf(view);
    // общий узел: обе стороны — корневые группы
    const shareable = (o: PublishedRoute) => isGroup && o.isGroup;

    const mineOnRoute = owners.find(isMine);
    const mineAnywhere =
      mineOnRoute ??
      idx.routes.find(
        (o) =>
          norm(o.domainId) === current && o.keys.some((k) => myKeySet.has(k)),
      );

    const sharedWith = owners.filter((o) => shareable(o) && !isMine(o));
    const foreign = owners.filter(
      (o) => norm(o.domainId) !== current && !shareable(o),
    );
    const siblings = owners.filter(
      (o) =>
        norm(o.domainId) === current &&
        !isMine(o) &&
        !sameTarget(o) &&
        !shareable(o),
    );
    const renamedTwin = owners.find(
      (o) => norm(o.domainId) === current && !isMine(o) && sameTarget(o),
    );

    let verdict: RouteVerdict;
    let severity: RouteAuditRow["severity"];
    let message: string;

    if (!route) {
      verdict = "invalid";
      severity = "error";
      message = "Маршрут не задан — узел не попадёт в адресную строку";
    } else if (!ROUTE_RE.test(route)) {
      verdict = "invalid";
      severity = "error";
      message = `«${route}»: допустимы /, строчные буквы, цифры и дефис; сегмент не начинается и не заканчивается дефисом`;
    } else if (foreign.length) {
      verdict = "foreign";
      severity = "error";
      for (const o of foreign) foreignDomains.add(o.domainId);
      message = `Путь занят доменом ${[...new Set(foreign.map((o) => o.domainId))].join(", ")} — маршруты пунктов уникальны в системе`;
    } else if (siblings.length) {
      verdict = "reassigned";
      severity = "error";
      message = `В опубликованной версии путь принадлежит ${siblings.map((o) => (o.itemId ? `${o.menuId}/${o.itemId}` : o.menuId)).join(", ")}`;
    } else if (!idx.ready) {
      verdict = "unverified";
      severity = "info";
      message =
        "Модель инсталляции не загружена — уникальность в системе не проверена";
    } else if (mineAnywhere && mineAnywhere.route !== r) {
      verdict = "moved";
      severity = "warning";
      message = `Опубликован как «${mineAnywhere.raw}» — смена адреса ломает внешние ссылки`;
    } else if (!mineAnywhere && sharedWith.length) {
      verdict = "shared";
      severity = "info";
      message = `Общий раздел с ${[...new Set(sharedWith.map((o) => o.domainId))].join(", ")} — пункты доменов собираются в одном узле`;
    } else if (renamedTwin && !mineOnRoute) {
      verdict = "renamed";
      severity = "info";
      message = `Опубликован как «${renamedTwin.itemId ? `${renamedTwin.menuId}/${renamedTwin.itemId}` : renamedTwin.menuId}» — id изменён, маршрут и представление те же`;
    } else if (!mineAnywhere) {
      verdict = "new";
      severity = "info";
      message = "Новый узел: в опубликованной модели отсутствует";
    } else {
      verdict = "ok";
      severity = "ok";
      message = "Маршрут совпадает с опубликованной моделью";
    }

    if (sharedWith.length && verdict !== "shared") {
      message += ` · общий узел с ${[...new Set(sharedWith.map((o) => o.domainId))].join(", ")}`;
    }

    counts[verdict]++;
    if (!isGroup) taken.delete(r);
    const needsFix =
      verdict === "foreign" ||
      verdict === "reassigned" ||
      verdict === "invalid";
    const suggestion = needsFix
      ? freeRouteFor(route || `/${menu.id.replace(/^menus\./, "")}`, taken)
      : "";
    if (suggestion) taken.add(low(suggestion));

    rows.push({
      key,
      menuId: menu.id,
      itemId,
      itemIndex,
      label,
      route,
      view,
      placement: menu.placement,
      isRoot,
      isGroup,
      verdict,
      severity,
      message,
      owners: [...foreign, ...siblings],
      sharedWith,
      publishedRoute: mineAnywhere?.raw ?? "",
      suggestion,
    });
  };

  for (const m of menus) {
    evaluate(
      m,
      m.route,
      null,
      null,
      m.label || m.id,
      m.type === "root_menu" ? m.view : "",
      true,
    );
    for (const it of m.items) {
      evaluate(m, it.route, it.id, it.index, it.label || it.id, it.view, false);
    }
  }

  const removed = idx.routes.filter((o) => {
    if (norm(o.domainId) !== current) return false;
    if (o.keys.some((k) => claimed.has(k))) return false;
    // общий узел живёт под тем же маршрутом, даже если id изменился
    if (o.isGroup && groupRoutes.has(o.route)) return false;
    return true;
  });

  const errors = rows.filter((r) => r.severity === "error").length;
  const warnings =
    rows.filter((r) => r.severity === "warning").length + removed.length;

  return {
    ready: idx.ready,
    generatedAt: idx.generatedAt,
    domains: idx.domains,
    sources: idx.sources,
    currentDomain,
    rows,
    removed,
    counts,
    foreignDomains: [...foreignDomains].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    errors,
    warnings,
    blocking: errors > 0,
  };
}

/* ═══════════════ привязка issues к вкладкам ═══════════════ */

export type MenuIssueTab = "root" | "items" | "routes";

export function issueTab(i: MenuIssue): MenuIssueTab {
  if (i.field === "route") return "routes";
  return i.scope === "root" ? "root" : "items";
}

export function groupIssuesByTab(
  issues: MenuIssue[],
): Record<MenuIssueTab, MenuIssue[]> {
  const out: Record<MenuIssueTab, MenuIssue[]> = {
    root: [],
    items: [],
    routes: [],
  };
  for (const i of issues) out[issueTab(i)].push(i);
  return out;
}

/* ═══════════════ отчёт ═══════════════ */

const csvCell = (v: unknown) => {
  const s = str(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function auditToCsv(audit: RouteAudit): string {
  const head = [
    "verdict",
    "severity",
    "menu",
    "item",
    "kind",
    "route",
    "publishedRoute",
    "label",
    "view",
    "owners",
    "sharedWith",
    "message",
    "suggestion",
  ];
  const lines = [head.join(";")];
  for (const r of audit.rows) {
    lines.push(
      [
        r.verdict,
        r.severity,
        r.menuId,
        r.itemId ?? "",
        r.isGroup ? "root_group" : r.isRoot ? "root_menu" : "item",
        r.route,
        r.publishedRoute,
        r.label,
        r.view,
        r.owners
          .map(
            (o) => `${o.domainId}/${o.menuId}${o.itemId ? `/${o.itemId}` : ""}`,
          )
          .join(" | "),
        r.sharedWith.map((o) => o.domainId).join(" | "),
        r.message,
        r.suggestion,
      ]
        .map(csvCell)
        .join(";"),
    );
  }
  for (const r of audit.removed) {
    lines.push(
      [
        "removed",
        "warning",
        r.menuId,
        r.itemId ?? "",
        r.isGroup ? "root_group" : "item",
        r.raw,
        r.raw,
        r.label,
        r.view,
        `${r.domainId}/${r.menuId}`,
        "",
        "Узел удалён из черновика — маршрут исчезнет",
        "",
      ]
        .map(csvCell)
        .join(";"),
    );
  }
  return lines.join("\n");
}

export function auditToMarkdown(audit: RouteAudit): string {
  const out: string[] = [
    "# Проверка маршрутов по опубликованной модели",
    "",
    `Домен: **${audit.currentDomain}**`,
    `Модель: ${audit.ready ? `${audit.domains.length} доменов · ${audit.generatedAt || "без отметки времени"}` : "не загружена"}`,
    `Блокирует публикацию: **${audit.blocking ? "да" : "нет"}** · ошибок ${audit.errors} · предупреждений ${audit.warnings}`,
    "",
    "| Вердикт | Кол-во |",
    "| - | -: |",
  ];
  for (const [k, v] of Object.entries(audit.counts))
    out.push(`| ${VERDICT_META[k as RouteVerdict].label} | ${v} |`);
  out.push("", "## Маршруты", "");
  for (const r of audit.rows) {
    const meta = VERDICT_META[r.verdict];
    out.push(
      `- ${meta.glyph} **${r.label}** — \`${r.route || "—"}\` · ${meta.label}`,
    );
    if (r.severity !== "ok") out.push(`  - ${r.message}`);
    if (r.publishedRoute && r.publishedRoute !== r.route)
      out.push(`  - опубликован: \`${r.publishedRoute}\``);
    if (r.suggestion) out.push(`  - свободный вариант: \`${r.suggestion}\``);
  }
  if (audit.removed.length) {
    out.push("", "## Исчезающие маршруты", "");
    for (const r of audit.removed)
      out.push(
        `- \`${r.raw}\` — ${r.label} (${r.menuId}${r.itemId ? `/${r.itemId}` : ""})`,
      );
  }
  return out.join("\n");
}

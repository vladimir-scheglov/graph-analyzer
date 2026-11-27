import {
  arr,
  str,
  low,
  numOr,
  readMenus,
  resolveView,
  resolveIcon,
  splitRef,
  MENU_VIEW_TYPES,
  navOrder,
  viewMeta,
  ROUTE_RE,
  routeLeaf,
  type MenuRec,
  type MenuPlacement,
} from "./menu-model";

import { auditRoutes } from "./menu-routes-model";
import { buildReachability, type ViewReach } from "./menu-reachability";

/* ═══════════════ узлы карты маршрутов ═══════════════ */

export type RouteKind = "root_group" | "root_menu" | "item";

export interface RouteIssue {
  code:
    | "no-route"
    | "bad-route"
    | "collision"
    | "orphan"
    | "no-view"
    | "no-label"
    | "view-missing"
    | "view-type"
    | "view-external"
    | "icon-missing"
    | "icon-bad"
    | "empty-group"
    | "priority"
    | "dup-label"
    | "no-default";
  severity: "error" | "warning";
  message: string;
}

export interface RouteNode {
  key: string;
  menuId: string;
  itemId: string | null;
  itemIndex: number | null;
  route: string;
  label: string;
  kind: RouteKind;
  placement: MenuPlacement;
  view: string;
  icon: string;
  iconName: string;
  priority: number;
  depth: number;
  parentKey: string | null;
  children: RouteNode[];
  issues: RouteIssue[];
  isDefault: boolean;
  viewFound: boolean;
  viewAllowed: boolean;
  viewType: string;
  viewLabel: string;
  viewHue: string;
  viewGlyph: string;
  entity: string;
}

export interface UnreachableView {
  id: string;
  label: string;
  type: string;
  entity: string;
  glyph: string;
  hue: string;
  typeLabel: string;
}

export interface Collision {
  route: string;
  owners: Array<{ key: string; menuId: string; label: string }>;
}

export interface DomainMap {
  roots: RouteNode[];
  flat: RouteNode[];
  collisions: Collision[];
  reach: ReturnType<typeof buildReachability>;
  orphans: ViewReach[];
  menuless: ViewReach[];
  coverage: { navigable: number; reachable: number; percent: number };
  counts: {
    menus: number;
    groups: number;
    singles: number;
    items: number;
    routes: number;
    errors: number;
    warnings: number;
    maxDepth: number;
    noIcon: number;
    emptyGroups: number;
    orphans: number;
  };
  health: {
    score: number;
    grade: "excellent" | "good" | "fair" | "poor";
    label: string;
  };
}

const nodeKey = (menuId: string, itemId: string | null) =>
  `${menuId}::${itemId ?? "@root"}`;
const depthOf = (route: string) => str(route).split("/").filter(Boolean).length;

export function buildDomainMap(schema: any, modelIndex: any): DomainMap {
  const menus = readMenus(schema);
  const currentDomain = low(schema?.metadata?.id);

  const owners = new Map<
    string,
    Array<{ key: string; menuId: string; label: string; isGroup: boolean }>
  >();
  const register = (
    route: string,
    key: string,
    menuId: string,
    label: string,
    isGroup: boolean,
  ) => {
    const r = low(route);
    if (!r) return;
    const list = owners.get(r) ?? [];
    if (list.some((x) => x.key === key)) return;
    owners.set(r, [...list, { key, menuId, label, isGroup }]);
  };
  for (const m of menus) {
    register(
      m.route,
      nodeKey(m.id, null),
      m.id,
      m.label || m.id,
      m.type === "root_group",
    );
    for (const it of m.items)
      register(it.route, nodeKey(m.id, it.id), m.id, it.label || it.id, false);
  }

  const referenced = new Set<string>();
  const markRef = (ref: string) => {
    const { domain, local } = splitRef(ref);
    if (!local) return;
    if (!domain || low(domain) === currentDomain) referenced.add(low(local));
  };

  const roots: RouteNode[] = [];
  const flat: RouteNode[] = [];
  let noIcon = 0,
    emptyGroups = 0;

  for (const m of menus) {
    const rootIssues: RouteIssue[] = [];
    const rootIcon = resolveIcon(schema, m.icon);
    const rootTarget = resolveView(schema, modelIndex, m.view);
    const rootKey = nodeKey(m.id, null);

    if (!m.route)
      rootIssues.push({
        code: "no-route",
        severity: "error",
        message: "Маршрут корня не задан",
      });
    else {
      if (!ROUTE_RE.test(m.route))
        rootIssues.push({
          code: "bad-route",
          severity: "error",
          message: `Недопустимый формат маршрута «${m.route}»`,
        });
      if ((owners.get(low(m.route)) ?? []).length > 1)
        rootIssues.push({
          code: "collision",
          severity: "error",
          message: `Маршрут «${m.route}» занят несколькими узлами`,
        });
    }
    if (!m.label)
      rootIssues.push({
        code: "no-label",
        severity: "warning",
        message: "Не задан label — в панели будет ID",
      });
    if (!m.icon) {
      rootIssues.push({
        code: "icon-missing",
        severity: "warning",
        message: "Иконка не выбрана — раздел будет без символа",
      });
      noIcon++;
    } else if (!rootIcon.valid)
      rootIssues.push({
        code: "icon-bad",
        severity: "error",
        message: `Иконка «${m.icon}» не разрешается в medias[] с type: icon_name`,
      });
    if (m.priority !== undefined && (m.priority ?? 0) < 1000)
      rootIssues.push({
        code: "priority",
        severity: "warning",
        message: `priority ${m.priority ?? 0} < 1000`,
      });

    if (m.type === "root_menu") {
      markRef(m.view);
      if (!m.view)
        rootIssues.push({
          code: "no-view",
          severity: "error",
          message: "root_menu без view",
        });
      else if (!rootTarget.found)
        rootIssues.push({
          code: rootTarget.external ? "view-external" : "view-missing",
          severity: rootTarget.external ? "warning" : "error",
          message: rootTarget.external
            ? `Домен «${rootTarget.domain}» не загружен`
            : `Представление «${m.view}» не найдено`,
        });
      else if (!rootTarget.allowed)
        rootIssues.push({
          code: "view-type",
          severity: "error",
          message: `Тип «${rootTarget.type}» недопустим в меню`,
        });
    } else {
      if (!m.items.length) {
        rootIssues.push({
          code: "empty-group",
          severity: "warning",
          message: "Группа без пунктов — раздел будет пустым",
        });
        emptyGroups++;
      } else if (!m.defaultItem && m.items.length > 1)
        rootIssues.push({
          code: "no-default",
          severity: "warning",
          message: "default не задан — откроется первый по приоритету",
        });
    }

    const rootNode: RouteNode = {
      key: rootKey,
      menuId: m.id,
      itemId: null,
      itemIndex: null,
      route: m.route,
      label: m.label || m.id,
      kind: m.type,
      placement: m.placement,
      view: m.view,
      icon: m.icon,
      iconName: rootIcon.iconName,
      priority: m.priority ?? 1000,
      depth: depthOf(m.route),
      parentKey: null,
      children: [],
      issues: rootIssues,
      isDefault: false,
      viewFound: rootTarget.found,
      viewAllowed: rootTarget.allowed,
      viewType: rootTarget.type,
      viewLabel: rootTarget.label,
      viewHue: rootTarget.hue,
      viewGlyph: rootTarget.glyph,
      entity: rootTarget.entity,
    };

    const labelSeen = new Map<string, number>();
    for (const it of m.items)
      labelSeen.set(
        low(it.label || it.id),
        (labelSeen.get(low(it.label || it.id)) ?? 0) + 1,
      );

    const defId =
      m.defaultItem || (m.items.length ? navOrder(m.items)[0]?.id : "");

    for (const it of m.items) {
      markRef(it.view);
      const t = resolveView(schema, modelIndex, it.view);
      const ic = resolveIcon(schema, it.icon);
      const issues: RouteIssue[] = [];
      const key = nodeKey(m.id, it.id);

      if (!it.route)
        issues.push({
          code: "no-route",
          severity: "error",
          message: "Маршрут пункта не задан",
        });
      else {
        if (!ROUTE_RE.test(it.route))
          issues.push({
            code: "bad-route",
            severity: "error",
            message: `Недопустимый формат «${it.route}»`,
          });
        if ((owners.get(low(it.route)) ?? []).length > 1)
          issues.push({
            code: "collision",
            severity: "error",
            message: `Маршрут «${it.route}» занят несколькими узлами`,
          });
        if (
          m.route &&
          !low(it.route).startsWith(low(m.route).replace(/\/+$/, "") + "/")
        ) {
          issues.push({
            code: "orphan",
            severity: "warning",
            message: `Маршрут не под корнем «${m.route}»`,
          });
        }
      }
      if (!it.label)
        issues.push({
          code: "no-label",
          severity: "warning",
          message: "Не задан label пункта",
        });
      else if ((labelSeen.get(low(it.label)) ?? 0) > 1)
        issues.push({
          code: "dup-label",
          severity: "warning",
          message: `Название «${it.label}» повторяется в разделе`,
        });
      if (!it.view)
        issues.push({
          code: "no-view",
          severity: "error",
          message: "Пункт без представления",
        });
      else if (!t.found)
        issues.push({
          code: t.external ? "view-external" : "view-missing",
          severity: t.external ? "warning" : "error",
          message: t.external
            ? `Домен «${t.domain}» не загружен`
            : `Представление «${it.view}» не найдено`,
        });
      else if (!t.allowed)
        issues.push({
          code: "view-type",
          severity: "error",
          message: `Тип «${t.type}» недопустим в меню`,
        });
      if (it.icon && !ic.valid)
        issues.push({
          code: "icon-bad",
          severity: "error",
          message: `Иконка «${it.icon}» не разрешается`,
        });
      if (it.priority !== undefined && it.priority < 1000)
        issues.push({
          code: "priority",
          severity: "warning",
          message: `priority ${it.priority} < 1000`,
        });

      const child: RouteNode = {
        key,
        menuId: m.id,
        itemId: it.id,
        itemIndex: it.index,
        route: it.route,
        label: it.label || it.id,
        kind: "item",
        placement: m.placement,
        view: it.view,
        icon: it.icon,
        iconName: ic.iconName,
        priority: it.priority ?? 1000,
        depth: depthOf(it.route),
        parentKey: rootKey,
        children: [],
        issues,
        isDefault: it.id === defId,
        viewFound: t.found,
        viewAllowed: t.allowed,
        viewType: t.type,
        viewLabel: t.label,
        viewHue: t.hue,
        viewGlyph: t.glyph,
        entity: t.entity,
      };
      rootNode.children.push(child);
      flat.push(child);
    }

    rootNode.children = navOrder(
      rootNode.children.map((c) => ({
        ...c,
        label: c.label,
        id: c.itemId ?? "",
      })),
    ).map((c) => rootNode.children.find((x) => x.key === c.key)!);
    roots.push(rootNode);
    flat.push(rootNode);
  }

  const orderedRoots = [
    ...navOrder(
      roots
        .filter((r) => r.placement === "top")
        .map((r) => ({ ...r, id: r.menuId })),
    ).map((r) => roots.find((x) => x.key === r.key)!),
    ...navOrder(
      roots
        .filter((r) => r.placement === "settings")
        .map((r) => ({ ...r, id: r.menuId })),
    ).map((r) => roots.find((x) => x.key === r.key)!),
  ];

  const routeAudit = auditRoutes(schema, modelIndex);

  // черновик: общий root_group не считается коллизией
  const collisions: Collision[] = [...owners.entries()]
    .filter(([, list]) => list.length > 1 && !list.every((o) => o.isGroup))
    .map(([route, list]) => ({
      route,
      owners: list.map(({ key, menuId, label }) => ({
        key,
        menuId,
        label,
      })),
    }))
    .sort((a, b) => b.owners.length - a.owners.length);

  // опубликованная модель: только реальные конфликты, без дублей
  for (const r of routeAudit.rows) {
    if (r.verdict !== "foreign" && r.verdict !== "reassigned") continue;
    const route = low(r.route);
    let entry = collisions.find((c) => low(c.route) === route);
    if (!entry) {
      entry = { route: r.route, owners: [] };
      collisions.push(entry);
    }
    for (const o of r.owners) {
      const key = `${o.domainId}/${o.menuId}${o.itemId ? `/${o.itemId}` : ""}`;
      if (entry.owners.some((x) => x.key === key)) continue;
      entry.owners.push({
        key,
        menuId: o.menuId,
        label: `${o.domainId} · ${o.label}`,
      });
    }
  }
  for (const c of collisions) {
    const seen = new Set<string>();
    c.owners = c.owners.filter((o) => {
      const k = `${o.key}|${o.label}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  const reach = buildReachability(schema, modelIndex);
  const orphans = reach.orphans;
  const menuless = reach.menuless;

  const errors = flat.reduce(
    (n, x) => n + x.issues.filter((i) => i.severity === "error").length,
    0,
  );
  const warnings = flat.reduce(
    (n, x) => n + x.issues.filter((i) => i.severity === "warning").length,
    0,
  );
  const reachable = reach.reachable;
  const percent = reach.coverage;

  const penalty =
    errors * 6 +
    warnings * 2 +
    collisions.length * 8 +
    orphans.length * 5 +
    routeAudit.errors * 10 +
    routeAudit.removed.length * 4;
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const grade =
    score >= 90
      ? "excellent"
      : score >= 72
        ? "good"
        : score >= 48
          ? "fair"
          : "poor";
  const label =
    grade === "excellent"
      ? "Навигация здорова"
      : grade === "good"
        ? "Небольшие замечания"
        : grade === "fair"
          ? "Требует внимания"
          : "Навигация сломана";

  return {
    roots: orderedRoots,
    flat,
    collisions,
    reach,
    orphans,
    menuless,
    coverage: { navigable: reach.navigable, reachable, percent },
    counts: {
      menus: menus.length,
      groups: menus.filter((m) => m.type === "root_group").length,
      singles: menus.filter((m) => m.type === "root_menu").length,
      items: menus.reduce((n, m) => n + m.items.length, 0),
      routes: owners.size,
      errors,
      warnings,
      maxDepth: flat.reduce((n, x) => Math.max(n, x.depth), 0),
      noIcon,
      emptyGroups,
      orphans: orphans.length,
    },
    health: { score, grade, label },
  };
}

/* ═══════════════ влияние смены маршрута ═══════════════ */

export interface RouteImpactRow {
  itemId: string;
  label: string;
  from: string;
  to: string;
}

export function routeChangeImpact(
  schema: any,
  menuId: string,
  nextRoute: string,
): {
  root: { from: string; to: string };
  items: RouteImpactRow[];
  collisions: string[];
} {
  const menus = readMenus(schema);
  const menu = menus.find((m) => m.id === menuId);
  const from = str(menu?.route).replace(/\/+$/, "");
  const to = str(nextRoute).replace(/\/+$/, "");
  const items: RouteImpactRow[] = [];
  if (menu && from && to && from !== to) {
    for (const it of menu.items) {
      if (!low(it.route).startsWith(low(from) + "/")) continue;
      items.push({
        itemId: it.id,
        label: it.label || it.id,
        from: it.route,
        to: `${to}${it.route.slice(from.length)}`,
      });
    }
  }
  const taken = new Set<string>();
  for (const m of menus) {
    if (m.id === menuId) continue;
    if (m.route) taken.add(low(m.route));
    for (const it of m.items) if (it.route) taken.add(low(it.route));
  }
  const collisions = [to, ...items.map((i) => i.to)].filter((r) =>
    taken.has(low(r)),
  );
  return { root: { from, to }, items, collisions };
}

/* ═══════════════ лестница приоритетов ═══════════════ */

export const LADDER_BASE = 1000;
export const LADDER_STEP = 10;
export const ladderValues = (count: number): number[] =>
  Array.from(
    { length: count },
    (_, i) => LADDER_BASE + (count - 1 - i) * LADDER_STEP,
  );

/* ═══════════════ экспорт ═══════════════ */

const csvCell = (v: unknown) => {
  const s = str(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function mapToCsv(map: DomainMap): string {
  const head = [
    "placement",
    "root",
    "item",
    "route",
    "label",
    "view",
    "viewType",
    "priority",
    "icon",
    "default",
    "problems",
  ];
  const rows: string[] = [head.join(";")];
  for (const root of map.roots) {
    rows.push(
      [
        root.placement,
        root.menuId,
        "",
        root.route,
        root.label,
        root.view,
        root.viewType,
        root.priority,
        root.iconName || root.icon,
        "",
        root.issues.map((i) => i.message).join(" | "),
      ]
        .map(csvCell)
        .join(";"),
    );
    for (const c of root.children) {
      rows.push(
        [
          c.placement,
          c.menuId,
          c.itemId ?? "",
          c.route,
          c.label,
          c.view,
          c.viewType,
          c.priority,
          c.iconName || c.icon,
          c.isDefault ? "yes" : "",
          c.issues.map((i) => i.message).join(" | "),
        ]
          .map(csvCell)
          .join(";"),
      );
    }
  }
  return rows.join("\n");
}

export function mapToMarkdown(map: DomainMap): string {
  const out: string[] = [
    `# Карта навигации домена`,
    "",
    `Здоровье: **${map.health.score}/100** — ${map.health.label}`,
    `Покрытие: **${map.coverage.reachable}/${map.coverage.navigable}** (${map.coverage.percent}%)`,
    `Маршрутов: ${map.counts.routes} · ошибок: ${map.counts.errors} · предупреждений: ${map.counts.warnings}`,
    "",
  ];
  let placement = "";
  for (const root of map.roots) {
    if (root.placement !== placement) {
      placement = root.placement;
      out.push(`## ${placement === "top" ? "Главное меню" : "Настройки"}`, "");
    }
    out.push(
      `- **${root.label}** — \`${root.route}\` · ${root.kind}${root.priority ? ` · ↑${root.priority}` : ""}`,
    );
    for (const c of root.children) {
      out.push(
        `  - ${c.isDefault ? "⌂ " : ""}${c.label} — \`${c.route}\` → ${c.view || "—"}${c.issues.length ? ` ⚠ ${c.issues.length}` : ""}`,
      );
    }
    out.push("");
  }
  if (map.orphans.length) {
    out.push("## Недостижимые представления", "");
    for (const v of map.orphans)
      out.push(
        `- ${v.label} (\`${v.id}\`) · ${v.typeLabel} — нет ни пункта меню, ни переходов`,
      );
  }
  if (map.menuless.length) {
    out.push("", "## Без прямого пункта меню (достигаются переходами)", "");
    for (const v of map.menuless) {
      out.push(
        `- ${v.label} (\`${v.id}\`) — ${v.entries.map((e) => e.label).join("; ") || "через переходы"}`,
      );
    }
  }
  if (map.collisions.length) {
    out.push("", "## Коллизии маршрутов", "");
    for (const c of map.collisions)
      out.push(`- \`${c.route}\` — ${c.owners.map((o) => o.label).join(", ")}`);
  }
  return out.join("\n");
}

export { routeLeaf };
export type { MenuRec };

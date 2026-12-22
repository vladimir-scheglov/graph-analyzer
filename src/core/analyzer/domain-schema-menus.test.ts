import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDomainSchemaSummary } from "./domain-schema";

const rootMenu = { id: "menus_projects", route: "/projects", label: "Projects", type: "root_group", placement: "top", items: [] };

test("menus-массив: root_group обнаруживается", () => {
    const s = buildDomainSchemaSummary("projects.rvision.ru", { menus: [rootMenu] });
    const roots = s.sections.menus.items.filter((m) => m.type === "root_group");
    assert.equal(roots.length, 1);
    assert.equal(roots[0].id, "menus_projects");
});

test("menus-одиночный объект: root_group тоже обнаруживается (ленient)", () => {
    const s = buildDomainSchemaSummary("projects.rvision.ru", { menus: rootMenu });
    const roots = s.sections.menus.items.filter((m) => m.type === "root_group");
    assert.equal(roots.length, 1);
    assert.equal(roots[0].id, "menus_projects");
});

test("без menus: пусто", () => {
    const s = buildDomainSchemaSummary("projects.rvision.ru", {});
    assert.equal(s.sections.menus.items.length, 0);
});

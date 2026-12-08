import test from "node:test";
import assert from "node:assert/strict";
import { verifyServer } from "./interactive";

test("verifyServer: недоступный сервер → ok:false с сетевой ошибкой", async () => {
  const res = await verifyServer("https://nonexistent.invalid", undefined, undefined, false);
  assert.equal(res.ok, false);
  assert.match(res.message, /недоступен/);
});

test("verifyServer: недоступный сервер с кредами → ok:false", async () => {
  const res = await verifyServer("https://nonexistent.invalid", "user", "pass", false);
  assert.equal(res.ok, false);
});

test("verifyServer: некорректный URL → ok:false", async () => {
  const res = await verifyServer("not-a-url", undefined, undefined, false);
  assert.equal(res.ok, false);
});
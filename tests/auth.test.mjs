// Вход по ключу: кого пускает proxy и куда ведёт после входа.
import "./temp-data.mjs";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { NextRequest } from "next/server.js";
import { getAccessKey, isAuthorized, safeNext } from "../src/lib/auth.ts";
import { proxy } from "../src/proxy.ts";

afterEach(() => { delete process.env.ACCESS_KEY; });
const ask = (path, { key, cookie, method = "GET" } = {}) =>
  proxy(new NextRequest(`http://x${path}`, { method, headers: { ...(key ? { "x-dnd-key": key } : {}), ...(cookie ? { cookie: `dnd_key=${cookie}` } : {}) } }));
const passed = (r) => r.headers.get("x-middleware-next") === "1";

test("ключ не задан — вход без ключа; пробелы вокруг ключа не считаются", () => {
  assert.equal(isAuthorized(undefined), true);
  process.env.ACCESS_KEY = "  ";
  assert.equal(getAccessKey(), undefined);
  process.env.ACCESS_KEY = " тайна ";
  assert.deepEqual([isAuthorized("тайна"), isAuthorized("Тайна"), isAuthorized(""), isAuthorized(undefined)], [true, false, false, false]);
});

test("без ключа: данные — 401, страницы — на вход; визитка и CORS открыты", () => {
  process.env.ACCESS_KEY = "k";
  for (const p of ["/api/sync/worlds", "/api/sync/characters/1", "/api/battle"]) {
    assert.equal(ask(p).status, 401, p);
    assert.equal(ask(p, { cookie: "wrong" }).status, 401, p);
  }
  const page = ask("/heroes/8?tab=1");
  assert.deepEqual([page.status, page.headers.get("location")], [307, "http://x/login?next=%2Fheroes%2F8%3Ftab%3D1"]);
  assert.equal(passed(ask("/api/sync/hello")), true);
  assert.equal(ask("/api/sync/worlds", { method: "OPTIONS" }).status, 204);
  assert.equal(ask("/api/sync/worlds").headers.get("access-control-allow-origin"), "*"); // иначе веб-клиент не увидит причину отказа
});

test("с ключом: телефон — заголовком, мастер — cookie; заголовок открывает только обмен", () => {
  process.env.ACCESS_KEY = "k";
  assert.equal(passed(ask("/api/sync/worlds", { key: "k" })), true);
  assert.equal(passed(ask("/api/sync/worlds", { cookie: "k" })), true);
  assert.equal(passed(ask("/heroes", { cookie: "k" })), true);
  assert.equal(ask("/heroes", { key: "k" }).status, 307);
});

test("после входа — только на свои страницы", () => {
  assert.deepEqual(["/heroes/8?tab=1", "/"].map(safeNext), ["/heroes/8?tab=1", "/"]);
  for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "", "heroes"]) assert.equal(safeNext(bad), "/", bad);
});

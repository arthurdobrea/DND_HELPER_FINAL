/**
 * Сквозной тест: собранный сервер на временной базе. «Телефон» ходит в /api/sync/* с ключом и слушает WebSocket,
 * «мастер» вызывает те же server actions, что и кнопки на страницах. Запуск: npm run test:e2e (сам собирает проект).
 */
import { dir, seed } from "../temp-data.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import { after, before, test } from "node:test";
import WebSocket from "ws";
import { rawItems } from "../fixtures/items.mjs";

const KEY = "test-key";
let base, wsPort, server, log = "", world, hero;

const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });

before(async () => {
  const s = await seed();
  world = s.world("Мир");
  hero = s.hero(world, "Бран", { hpCurrent: 20, hpMax: 28 });
  // Каталог кладём сами: с пустым сервер пошёл бы за ним в интернет.
  for (const r of rawItems) s.db.insert(s.schema.catalog).values({ kind: "items", key: r.key, data: JSON.stringify(r) }).run();
  s.db.$client.close();

  const port = await freePort();
  wsPort = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: { ...process.env, NODE_ENV: "production", NODE_OPTIONS: "", DATA_DIR: dir, ACCESS_KEY: KEY, WS_PORT: String(wsPort), GEMINI_API_KEY: "" },
  });
  for (const out of [server.stdout, server.stderr]) out.on("data", (d) => (log += d));
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/api/sync/hello`).then((r) => r.ok, () => false)) break;
    if (i > 100 || server.exitCode !== null) throw new Error(`Сервер не поднялся:\n${log}`);
    await new Promise((r) => setTimeout(r, 200));
  }
});
after(async () => {
  if (!server || server.exitCode !== null) return;
  const gone = new Promise((r) => server.once("exit", r));
  server.kill();
  await gone;
});

const phone = async (method, path, body, headers = { "x-dnd-key": KEY, "x-dnd-client": "phone" }) => {
  const r = await fetch(`${base}/api/sync${path}`, { method, headers, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const actions = () => Object.entries(JSON.parse(fs.readFileSync(".next/server/server-reference-manifest.json", "utf8")).node);
/** Нажать кнопку мастера: вызвать server action по имени функции. */
async function master(name, ...args) {
  const id = actions().find(([, a]) => a.exportedName === name)?.[0];
  assert.ok(id, `нет действия ${name}`);
  const r = await fetch(`${base}/heroes`, {
    method: "POST", redirect: "manual", body: JSON.stringify(args),
    headers: { "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component", Origin: base, Cookie: `dnd_key=${KEY}; dnd_world=${world}` },
  });
  const text = await r.text();
  assert.equal(r.status, 200, `${name}: ${r.status}\n${text.slice(0, 500)}\n${log.slice(-1500)}`);
  return text;
}
const hear = async (query) => {
  const ws = new WebSocket(`ws://127.0.0.1:${wsPort}/?${query}`);
  const got = [];
  ws.on("message", (m) => got.push(JSON.parse(String(m)).type));
  const closed = new Promise((r) => ws.on("close", r));
  await new Promise((ok, fail) => { ws.on("open", ok); ws.on("error", fail); });
  const wait = async (type) => {
    for (let i = 0; i < 60 && !got.includes(type); i++) await new Promise((r) => setTimeout(r, 50));
    assert.ok(got.includes(type), `не пришло «${type}», пришло: ${got}`);
  };
  return { ws, closed, wait };
};

test("без ключа — ни данных, ни страниц, ни сокета", async () => {
  assert.equal((await phone("GET", "/worlds", undefined, {})).status, 401);
  assert.equal((await phone("GET", "/worlds", undefined, { "x-dnd-key": "wrong" })).status, 401);
  assert.equal((await fetch(`${base}/heroes`, { redirect: "manual" })).status, 307);
  const { closed } = await hear("key=wrong");
  assert.equal(await closed, 4401);
});

test("мастер даёт вещь — телефон слышит звонок, получает её с бонусами и забирает один раз", async () => {
  const { ws, wait } = await hear(`hero=${hero}&key=${KEY}&client=phone`);
  await wait("hello");
  await master("giveItem", hero, { key: "srd_cloak", qty: 1 });
  await wait("changed");
  ws.close();
  const { gifts } = (await phone("GET", `/characters/${hero}`)).body;
  assert.equal(gifts.length, 1);
  assert.equal(gifts[0].item.requiresAttunement, true);
  assert.deepEqual(gifts[0].item.effects[0].parts.map((p) => [p.target.stat, p.value.flat]), [["AC", 1], ["SAVE", 1]]);
  await phone("POST", `/characters/${hero}/gifts`, { taken: [gifts[0].id] });
  assert.deepEqual((await phone("GET", `/characters/${hero}`)).body.gifts, []);
});

test("мастер снимает хиты и пишет предысторию — запоздалый лист телефона их не затирает", async () => {
  const { sheet } = (await phone("GET", `/characters/${hero}`)).body;
  await new Promise((r) => setTimeout(r, 10));
  await master("adjustCharacterHp", hero, -7);
  await master("saveCharacter", hero, { ...sheet, backstory: "Ищет брата" }, sheet);
  const late = (await phone("PUT", `/characters/${hero}`, { sheet: { hpCurrent: 20, speed: 25 }, file: { schemaVersion: 1, character: { id: "c1", name: "Бран", items: [{ name: "Longsword", category: "WEAPON", state: "HELD", hand: "MAIN", damage: "1d8", damageType: "Slashing" }] } } })).body;
  assert.deepEqual([late.sheet.hpCurrent, late.sheet.speed, late.sheet.backstory], [13, 25, "Ищет брата"]);
  assert.deepEqual(late.masterKept, ["hpCurrent"]);
});

test("бой мастера виден телефону: враг без имени, с номером и уроном", async () => {
  const c = { refKey: "", sheetId: 0, init: null, dex: 0, ac: 10, conditions: [], note: "", cr: 0, type: "", loot: null };
  await master("saveBattle", { started: true, combatants: [
    { ...c, id: "w", kind: "monster", name: "Wolf", num: 14, hp: 4, hpMax: 11 },
    { ...c, id: "h", kind: "hero", name: "Бран", sheetId: hero, init: 12, hp: 13, hpMax: 28 },
  ] });
  const { body } = await phone("GET", `/battle?world=${world}`);
  assert.equal(body.started, true);
  assert.deepEqual(body.order.map((x) => [x.name, x.hp, x.damage]), [["Бран", 13, undefined], ["Цель 14", undefined, 7]]);
  assert.equal(JSON.stringify(body).includes("Wolf"), false);
});

test("страницы мастера открываются с этими данными", async () => {
  const ok = { headers: { Cookie: `dnd_key=${KEY}; dnd_world=${world}` }, redirect: "manual" };
  for (const [path, text] of [["/heroes", "Longsword"], [`/heroes/${hero}`, "Ищет брата"], ["/battle", "Wolf"], ["/table", "Идёт бой"], ["/connect", "Бран"]]) {
    const r = await fetch(`${base}${path}`, ok);
    assert.equal(r.status, 200, `${path}\n${log.slice(-1500)}`);
    assert.ok((await r.text()).includes(text), `${path}: нет «${text}»`);
  }
});

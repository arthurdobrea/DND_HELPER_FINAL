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
let base, wsPort, server, log = "", world, hero, npc;

const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });

before(async () => {
  const s = await seed();
  world = s.world("Мир");
  hero = s.hero(world, "Бран", { hpCurrent: 20, hpMax: 28 });
  npc = s.hero(world, "Мирон", {}, "npc");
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

test("заклинание героя на враге: мастер видит метку, снял — у телефона её тоже нет", async () => {
  const { ws, wait } = await hear(`key=${KEY}`);
  await phone("POST", `/characters/${hero}/marks`, { marks: [{ target: "w", name: "Hold Person", title: "Hold Person", held: "Hold Person" }] });
  await wait("marks");
  ws.close();
  const page = async () => (await fetch(`${base}/battle`, { headers: { Cookie: `dnd_key=${KEY}; dnd_world=${world}` } })).text();
  assert.ok((await page()).includes("✦"), "метки нет на странице боя");
  const enemy = async () => (await phone("GET", `/battle?world=${world}`)).body.order.find((x) => x.id === "w").marks;
  assert.deepEqual(await enemy(), [{ hero, name: "Hold Person", held: "Hold Person" }]);
  await master("dropMark", hero, "w", "Hold Person");
  assert.deepEqual(await enemy(), []);
});

test("игрок просит купить — мастер продаёт: монеты списаны, вещь пришла, остаток меньше", async () => {
  await master("toggleShopItem", "srd_cloak");
  await master("setShopOpen", true);
  const shelf = async () => (await phone("GET", `/shop?world=${world}`)).body.items[0];
  const item = await shelf();
  await phone("PUT", `/characters/${hero}`, { sheet: { coins: { cp: 0, sp: 0, ep: 0, gp: 60, pp: 0 } } });
  const { ws, wait } = await hear(`key=${KEY}`);
  await phone("POST", `/characters/${hero}/order`, { item: item.id, qty: 1 });
  await wait("order");
  ws.close();
  const page = await (await fetch(`${base}/shop`, { headers: { Cookie: `dnd_key=${KEY}; dnd_world=${world}` } })).text();
  assert.ok(page.includes("Хотят купить"), "нет заявки на странице магазина");

  assert.match(await master("sellOrder", 1, 61), /не хватает монет/);
  await master("sellOrder", 1, 50.5);
  const { body } = await phone("GET", `/characters/${hero}`);
  assert.deepEqual([body.sheet.coins.gp, body.sheet.coins.sp, body.orders, body.gifts.length], [9, 5, [], 1]);
  assert.equal(await shelf(), undefined); // была последняя
  assert.match(await master("sellOrder", 1, 1), /уже нет/); // второе нажатие не продаёт ещё раз
});

test("картинка показана и убрана, отдых партии виден телефону", async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const put = (body, headers = {}) => fetch(`${base}/api/show/upload`, { method: "PUT", body, headers: { Cookie: `dnd_key=${KEY}; dnd_world=${world}`, "x-title": encodeURIComponent("Письмо"), "x-show": "1", ...headers } });
  assert.equal((await put(jpeg, { Cookie: "" })).status, 401);
  assert.equal((await put(Buffer.from("<script>"))).status, 400);
  assert.equal((await put(jpeg)).status, 201);
  const { show, rests } = (await phone("GET", `/characters/${hero}`)).body;
  assert.equal(show.title, "Письмо");
  assert.equal((await phone("GET", `/show/${show.id}`)).body.image, jpeg.toString("base64"));
  await master("showPicture", null);
  await master("partyRest", "long");
  const after = (await phone("GET", `/characters/${hero}`)).body;
  assert.deepEqual([after.show, after.rests.long, after.sheet.hpCurrent], [null, rests.long + 1, 13]); // хиты восстановит сам телефон
});

test("добычу выложили — игрок попросил — вещь и монеты дошли, второй раз не отдать", async () => {
  await phone("PUT", `/characters/${hero}`, { sheet: { coins: { cp: 0, sp: 0, ep: 0, gp: 1, pp: 0 } } });
  const had = (await phone("GET", `/characters/${hero}`)).body.gifts.length;
  await master("shareLoot", { coins: { cp: 5, sp: 0, ep: 0, gp: 12, pp: 0 }, items: [{ key: "srd_cloak", name: "Cloak", rarity: "uncommon", price: 1 }], trophies: ["Клык (≈12 зм)"] });
  const { items, coinsCp } = (await phone("GET", `/loot?world=${world}`)).body;
  assert.deepEqual([items.length, items[1].name, coinsCp], [2, "Клык", 1205]);

  const { ws, wait } = await hear(`key=${KEY}`);
  await phone("POST", `/characters/${hero}/want`, { item: items[1].id, want: true });
  await wait("want");
  ws.close();
  await master("giveLoot", items[1].id, hero);
  assert.match(await master("giveLoot", items[1].id, hero), /уже отдали/);
  await master("giveLoot", items[0].id, null);
  await master("splitLootCoins", [hero]);
  assert.match(await master("splitLootCoins", [hero]), /больше нет/);
  const { body } = await phone("GET", `/characters/${hero}`);
  assert.deepEqual([body.loot, body.gifts.length - had, body.gifts.at(-1).costCp, body.sheet.coins.gp, body.sheet.coins.cp], [0, 1, 1200, 13, 5]);
});

test("портрет: без имени игроки его не узнают", async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9]);
  await fetch(`${base}/api/show/upload`, { method: "PUT", body: jpeg, headers: { Cookie: `dnd_key=${KEY}; dnd_world=${world}`, "x-title": encodeURIComponent("Мирон"), "x-src": `npc:${npc}` } });
  const show = async () => (await phone("GET", `/characters/${hero}`)).body.show;
  await master("showPortrait", npc, false);
  assert.equal((await show()).title, "");
  await master("showPortrait", npc, true);
  assert.equal((await show()).title, "Мирон");
  await master("showPicture", null);
});

test("квесты, фракции и угрозы сохраняются и видны на столе мастера", async () => {
  await master("saveQuest", null, { title: "Найти брата", goal: "Обыскать порт" });
  await master("saveFaction", null, { name: "Синий плащ" });
  for (let i = 0; i < 5; i++) await master("setAttitude", 1, 3 + i); // выше союзников не бывает
  await master("saveThreat", null, { title: "Ритуал", days: "0", hours: "5" });
  await master("partyRest", "long");
});

test("удалённый мир возвращается из копии", async () => {
  await master("deleteWorld", world);
  assert.deepEqual((await phone("GET", "/worlds")).body.worlds, []);
  const [name] = fs.readdirSync(`${dir}/backups`).filter((n) => /^\d/.test(n)).sort().reverse();
  await master("restore", name);
  assert.deepEqual((await phone("GET", "/worlds")).body.worlds.map((w) => [w.name, w.characters[0].name]), [["Мир", "Бран"]]);
});

test("страницы мастера открываются с этими данными", async () => {
  const ok = { headers: { Cookie: `dnd_key=${KEY}; dnd_world=${world}` }, redirect: "manual" };
  for (const [path, text] of [["/heroes", "Longsword"], [`/heroes/${hero}`, "Ищет брата"], ["/battle", "Wolf"], ["/table", "Идёт бой"], ["/connect", "Бран"], ["/show", "Мирон"], ["/table", "Найти брата"], ["/table", "случилось 3 ч назад"], ["/story/quests", "Обыскать порт"], ["/story/factions", "Союзники"], ["/story/threats", "Ритуал"], ["/story/ideas", "Таверны"], ["/npcs", "Мирон"], ["/show", "Письмо"], ["/shop", "Открыт для игроков"], ["/backup", "Перед удалением мира"]]) {
    const r = await fetch(`${base}${path}`, ok);
    assert.equal(r.status, 200, `${path}\n${log.slice(-1500)}`);
    assert.ok((await r.text()).includes(text), `${path}: нет «${text}»`);
  }
});

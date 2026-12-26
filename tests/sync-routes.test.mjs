// Обмен с телефоном игрока: сами обработчики /api/sync/*, на временной базе.
import { seed, trackerFile, writeTracker } from "./temp-data.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { beforeEach, test } from "node:test";

const { db, schema, world, hero } = await seed();
const one = await import("../src/app/api/sync/characters/[id]/route.ts");
const all = await import("../src/app/api/sync/characters/route.ts");
const gifts = await import("../src/app/api/sync/characters/[id]/gifts/route.ts");
const give = await import("../src/app/api/sync/characters/[id]/give/route.ts");
const fileRoute = await import("../src/app/api/sync/characters/[id]/file/route.ts");
const worlds = await import("../src/app/api/sync/worlds/route.ts");
const battle = await import("../src/app/api/sync/battle/route.ts");
const { NextRequest } = await import("next/server");
const { addGift, customGift, readGifts, MAX_GIFTS } = await import("../src/lib/gifts.ts");
const { addCreatureGift, readCreatureGifts } = await import("../src/lib/creature-gifts.ts");
const { noteMasterEdit } = await import("../src/lib/master-edits.ts");

const w = world("Мир");
const other = world("Чужой мир");
let id;
beforeEach(() => { id = hero(w, "Бран", { hpCurrent: 20, hpMax: 28, backstory: "Ищет брата", coins: { cp: 0, sp: 5, ep: 0, gp: 10, pp: 0 } }); });

const ctx = (heroId) => ({ params: Promise.resolve({ id: String(heroId) }) });
const req = (method, body, client) =>
  new Request("http://x/", { method, headers: client ? { "x-dnd-client": client } : {}, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const get = async (h = id, client) => { const r = await one.GET(req("GET", undefined, client), ctx(h)); return { status: r.status, body: await r.json() }; };
const put = async (body, h = id, client) => { const r = await one.PUT(req("PUT", body, client), ctx(h)); return { status: r.status, body: await r.json() }; };
const post = async (route, body, h = id) => { const r = await route.POST(req("POST", body), ctx(h)); return { status: r.status, body: await r.json() }; };
const file = (name = "Бран") => ({ schemaVersion: 1, character: { id: "c1", name } });
const tick = () => new Promise((r) => setTimeout(r, 5));

test("лист игрока ложится поверх: предыстория мастера и неприсланные монеты остаются", async () => {
  const { status, body } = await put({ sheet: { hpCurrent: 7, coins: { gp: 3 }, abilities: { str: 18 } } });
  assert.equal(status, 200);
  assert.equal(body.sheet.hpCurrent, 7);
  assert.equal(body.sheet.backstory, "Ищет брата");
  assert.deepEqual(body.sheet.coins, { cp: 0, sp: 5, ep: 0, gp: 3, pp: 0 });
  assert.deepEqual([body.sheet.abilities.str, body.sheet.abilities.dex], [18, 10]);
  assert.equal((await get()).body.sheet.hpCurrent, 7);
});

test("урон от мастера не затирается листом, который телефон отправил до опроса", async () => {
  await get();
  await tick();
  db.update(schema.characters).set({ data: JSON.stringify({ hpCurrent: 5, hpMax: 28 }) }).run();
  noteMasterEdit(id, ["hpCurrent"]);
  const late = await put({ sheet: { hpCurrent: 20, speed: 25 } });
  assert.deepEqual([late.body.sheet.hpCurrent, late.body.sheet.speed, late.body.masterKept], [5, 25, ["hpCurrent"]]);
  // Телефон забрал 5 хитов и полечился: теперь его правка главная.
  await tick();
  assert.equal((await get()).body.sheet.hpCurrent, 5);
  const healed = await put({ sheet: { hpCurrent: 9 } });
  assert.deepEqual([healed.body.sheet.hpCurrent, healed.body.masterKept], [9, undefined]);
});

test("плохие запросы: понятная ошибка, лист не портится", async () => {
  assert.equal((await get(99999)).status, 404);
  assert.equal((await get(hero(w, "Страж", {}, "npc"))).status, 404); // NPC игрокам не отдаются
  for (const bad of ["{oops", {}, { sheet: null }, { sheet: "x" }]) assert.equal((await put(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await put({ sheet: { hpCurrent: 1 }, file: { character: {} } })).status, 400);
  assert.equal((await get()).body.sheet.hpCurrent, 20);
});

test("полный файл героя возвращается таким же; чужой формат не затирает прежний", async () => {
  assert.equal((await fileRoute.GET(req("GET"), ctx(id))).status, 404);
  assert.equal((await put({ sheet: {}, file: file() })).body.fileId, "c1");
  await put({ sheet: {}, file: { schemaVersion: "1", character: { id: "c2" } } });
  assert.deepEqual(await (await fileRoute.GET(req("GET"), ctx(id))).json(), file());
  assert.equal(fs.existsSync(trackerFile(`${id}.json.tmp`)), false);
});

test("героя держит одно устройство", async () => {
  assert.equal((await get(id, "phone-1")).status, 200);
  assert.equal((await get(id, "phone-2")).status, 409);
  assert.equal((await put({ sheet: { hpCurrent: 1 } }, id, "phone-2")).status, 409);
  assert.equal((await put({ sheet: { hpCurrent: 8 } }, id, "phone-1")).status, 200);
  const list = await (await worlds.GET(req("GET", undefined, "phone-2"))).json();
  assert.equal(list.worlds.find((x) => x.id === w).characters.find((c) => c.id === id).busy, true);
});

test("создать героя с телефона", async () => {
  const make = async (body) => { const r = await all.POST(req("POST", body)); return { status: r.status, body: await r.json() }; };
  const made = await make({ worldId: w, sheet: { name: "Элия", hpMax: 27 }, file: file("Элия") });
  assert.deepEqual([made.status, made.body.name, made.body.sheet.hpMax, made.body.fileId], [201, "Элия", 27, "c1"]);
  assert.equal((await make({ worldId: 999, sheet: {} })).status, 404);
  assert.equal((await make({ sheet: {} })).status, 400);
  assert.equal((await make({ worldId: w, sheet: {}, file: 5 })).status, 400);
});

test("подарок лежит в очереди, пока телефон его не забрал, и второй раз не приходит", async () => {
  const a = addGift(id, customGift("Верёвка", 1, "", 5));
  const b = addGift(id, customGift("Факел", 5, "", 1, 0.01));
  addCreatureGift(id, { name: "Lion" });
  // Ответ потерялся — телефон спросит ещё раз и получит то же самое.
  for (let i = 0; i < 2; i++) assert.deepEqual((await get()).body.gifts.map((g) => g.id), [a.id, b.id]);
  assert.equal((await post(gifts, { taken: [a.id] })).status, 200);
  const left = (await get()).body;
  assert.deepEqual([left.gifts.map((g) => [g.name, g.qty, g.costCp]), left.creatures.map((c) => c.creature.name)], [[["Факел", 5, 1]], ["Lion"]]);
  await post(gifts, { taken: [a.id, "нет такого"] }); // повторная отметка ничего не ломает
  assert.equal(readGifts(id).length, 1);
  await post(gifts, { takenCreatures: [left.creatures[0].id] });
  assert.deepEqual([readGifts(id).length, readCreatureGifts(id).length], [1, 0]);
  assert.equal((await post(gifts, {})).status, 400);
});

test("лист игрока не затирает подарок, выданный в ту же секунду", async () => {
  await get();
  addGift(id, customGift("Кольцо", 1, "", 0));
  const { body } = await put({ sheet: { hpCurrent: 3 }, file: file() });
  assert.deepEqual(body.gifts.map((g) => g.name), ["Кольцо"]);
});

test("очередь не бесконечная, битый файл очереди — пустая очередь", () => {
  for (let i = 0; i < MAX_GIFTS; i++) assert.ok(addGift(id, customGift(`Вещь ${i}`, 1, "", 0)));
  assert.equal(addGift(id, customGift("Лишняя", 1, "", 0)), null);
  assert.equal(readGifts(id).length, MAX_GIFTS);
  writeTracker(`gifts-${id}.json`, "{oops");
  assert.deepEqual(readGifts(id), []);
});

test("игрок передаёт вещь другу: только в своём мире и не себе", async () => {
  const friend = hero(w, "Элия");
  const item = { name: "Зелье", quantity: 2, chargesMax: 3 };
  assert.equal((await post(give, { to: friend, item })).status, 200);
  const [gift] = readGifts(friend);
  assert.deepEqual([gift.name, gift.qty, gift.from, gift.item], ["Зелье", 2, "Бран", item]);
  for (const bad of [{ to: id, item }, { to: hero(other, "Чужак"), item }, { to: friend, item: { name: " " } }, { to: friend, item: { name: "x", description: "ж".repeat(210 * 1024) } }, { item }])
    assert.equal((await post(give, bad)).status, 400);
  assert.equal(readGifts(friend).length, 1);
});

test("бой: нет боя, чужой номер и битое сохранение не роняют ответ", async () => {
  const ask = async (q) => { const r = await battle.GET(new NextRequest(`http://x/api/sync/battle${q}`)); return { status: r.status, body: await r.json() }; };
  assert.deepEqual((await ask(`?world=${other}`)).body, { started: false, updatedAt: 0, order: [] });
  assert.equal((await ask("?world=abc")).status, 400);
  db.insert(schema.battles).values({ worldId: other, state: "{oops", updatedAt: new Date() }).run();
  const broken = await ask(`?world=${other}`);
  assert.deepEqual([broken.status, broken.body.order], [200, []]);
});

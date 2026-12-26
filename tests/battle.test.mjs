// Бой мастера: сохранение, номера фигурок, инициатива. Что видят игроки — в battle-view.test.mjs.
import { seed } from "./temp-data.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { addCoins, coinsText, coinsToGp, emptyBattle, noCoins, ordered, rollInitiative, sanitizeBattle, setNumber } from "../src/lib/battle.ts";

const { db, schema, world } = await seed();
const { MAX_COMBATANTS, battleBrief, pushMonsters, readBattle } = await import("../src/lib/battle-store.ts");
const { battleView } = await import("../src/lib/sync.ts");
const wolf = { key: "wolf", name: "Wolf", dex: 15, ac: 13, hp: 11, cr: 0.25, type: "beast" };
const save = (worldId, state) => db.insert(schema.battles).values({ worldId, state, updatedAt: new Date() }).run();

test("монстры встают в бой с номерами фигурок, без инициативы и не сверх предела", () => {
  const b = emptyBattle();
  assert.equal(pushMonsters(b, wolf, 3), true);
  assert.deepEqual(b.combatants.map((c) => [c.name, c.num, c.init, c.dex, c.hp, c.hpMax]), [1, 2, 3].map((n) => ["Wolf", n, null, 2, 11, 11]));
  assert.equal(new Set(b.combatants.map((c) => c.id)).size, 3);
  pushMonsters(b, wolf, "мусор"); // непонятное количество — один
  assert.equal(b.combatants.length, 4);
  for (let i = 0; i < 2; i++) pushMonsters(b, wolf, 999); // за раз не больше 20
  assert.equal(b.combatants.length, 44);
  assert.equal(pushMonsters(b, wolf, 20), false);
  assert.ok(b.combatants.length <= MAX_COMBATANTS);
});

test("старый бой с раундами и ходом открывается", () => {
  const w = world("Старый");
  save(w, JSON.stringify({ started: true, round: 4, activeId: "a", combatants: [{ id: "a", kind: "monster", name: "Wolf", init: 17, hp: 5, hpMax: 11 }, { id: "h", kind: "hero", name: "Бран", init: 12, hp: 9, hpMax: 28, sheetId: 7 }] }));
  const b = readBattle(w);
  assert.deepEqual(Object.keys(b), ["started", "combatants"]);
  assert.deepEqual(b.combatants.map((c) => [c.name, c.num, c.init]), [["Wolf", 1, null], ["Бран", undefined, 12]]);
  assert.deepEqual(battleBrief(b), { started: true, count: 2 });
});

test("битое или пустое сохранение — пустой бой", () => {
  const w = world("Битый");
  assert.deepEqual(readBattle(w), emptyBattle());
  save(w, "{oops");
  assert.deepEqual(readBattle(w), emptyBattle());
  assert.equal(battleBrief(readBattle(w)), null);
});

test("присланное состояние приводится к безопасному виду", () => {
  const { combatants } = sanitizeBattle({ combatants: [{ kind: "dragon", name: "", hp: "10", hpMax: -5, num: 5000, conditions: "x", loot: { coins: { gp: 3 }, items: "x" } }, ...Array(80).fill({ kind: "hero" })] });
  assert.equal(combatants.length, 60);
  const c = combatants[0];
  assert.deepEqual([c.kind, c.name, c.hp, c.hpMax, c.num, c.conditions, c.loot.coins.gp, c.loot.items], ["monster", "Без имени", 0, 1, 999, [], 3, []]);
  for (const raw of [null, "x", { combatants: 5 }]) assert.deepEqual(sanitizeBattle(raw), emptyBattle());
});

test("сменить номер фигурки: занятым номером враги меняются", () => {
  const b = emptyBattle();
  pushMonsters(b, wolf, 3);
  const [a, , c] = b.combatants;
  assert.deepEqual(setNumber(b, a.id, 14).combatants.map((x) => x.num), [14, 2, 3]);
  assert.deepEqual(setNumber(b, a.id, c.num).combatants.map((x) => x.num), [3, 2, 1]);
});

test("инициатива: враги без неё, герои — только по кнопке", () => {
  const who = (id, kind, extra) => ({ id, kind, name: id, init: null, dex: 2, hp: 1, hpMax: 1, ...extra });
  const b = { started: false, combatants: [who("w", "monster", { num: 1 }), who("h", "hero"), who("p", "npc"), who("m", "monster", { side: "ally" })] };
  const init = (x) => Object.fromEntries(x.combatants.map((c) => [c.id, c.init]));
  assert.deepEqual(init(rollInitiative(b, "allies", () => 0.5)), { w: null, h: null, p: 13, m: 13 });
  assert.deepEqual(init(rollInitiative(b, "all", () => 0)), { w: null, h: 3, p: 3, m: 3 });
  assert.deepEqual(ordered([who("w2", "monster", { num: 2 }), who("w1", "monster", { num: 1 }), who("h", "hero", { init: 5 }), who("p", "npc", { init: 9 })]).map((c) => c.id), ["p", "h", "w1", "w2"]);
});

test("телефону: у героя хиты, у врага только номер и урон, имени и хитов нет", () => {
  const b = emptyBattle();
  pushMonsters(b, wolf, 1);
  b.combatants[0].hp = 4;
  b.combatants.push({ ...b.combatants[0], id: "h", kind: "hero", name: "Бран", hp: 9, hpMax: 28, sheetId: 7, num: undefined });
  const [h, w] = battleView(b, null).order;
  assert.deepEqual([h.name, h.hp, h.hpMax, h.sheetId], ["Бран", 9, 28, 7]);
  assert.deepEqual([w.name, w.damage, w.hp, w.hpMax], ["Цель 1", 7, undefined, undefined]);
  assert.equal(JSON.stringify(w).includes("Wolf"), false);
});

test("монеты", () => {
  const c = { cp: 50, sp: 5, ep: 2, gp: 3, pp: 1 };
  assert.equal(coinsToGp(c), 15);
  assert.deepEqual(addCoins(c, noCoins()), c);
  assert.deepEqual([coinsText(c), coinsText(noCoins())], ["1 пм, 3 зм, 2 эм, 5 см, 50 мм", "—"]);
});

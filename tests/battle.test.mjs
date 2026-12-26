// Бой мастера: сохранение, номера фигурок, инициатива. Что видят игроки — в battle-view.test.mjs.
import { seed } from "./temp-data.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_COMBATANTS, addCoins, coinsText, concentrationDc, lootLeft, releaseWave, withHp, coinsToGp, emptyBattle, noCoins, ordered, rollInitiative, numberEnemies, sanitizeBattle, setNumber, undoLast, withLog } from "../src/lib/battle.ts";

const { db, schema, world } = await seed();
const { battleBrief, pushMonsters, readBattle } = await import("../src/lib/battle-store.ts");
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

const man = (id, over = {}) => ({ id, kind: "monster", name: "Wolf", refKey: "", sheetId: 0, init: null, dex: 0, ac: 10, hp: 11, hpMax: 11, conditions: [], note: "", cr: 0, type: "", loot: null, ...over });
const loot = { coins: noCoins(), items: [{ key: "k", name: "Меч", rarity: null, price: 1 }], trophies: [] };

test("отмена возвращает хиты, убранных и добавленных, а заметки и отданную добычу не трогает", () => {
  const start = numberEnemies({ started: true, combatants: [man("a"), man("b"), man("dead", { hp: 0, loot })] });
  const step = (b, f, text) => withLog(b, numberEnemies(f(b)), text);
  const each = (b, id, p) => ({ ...b, combatants: b.combatants.map((c) => (c.id === id ? { ...c, ...p } : c)) });

  let b = step(start, (x) => each(x, "a", { hp: 0 }), "№1 Wolf: урон 11");
  b = each(b, "a", { loot }); // добыча выпадает позже записи в журнал
  b = step(b, (x) => ({ ...x, combatants: x.combatants.filter((c) => c.id !== "b") }), "№2 Wolf: убран");
  b = step(b, (x) => ({ ...x, combatants: [...x.combatants, man("new")] }), "Добавлены: Wolf");
  b = step(b, (x) => each(x, "dead", { conditions: ["Скован"] }), "№3 Wolf: состояние");
  b = each(b, "dead", { note: "у двери", loot: { ...loot, items: [{ ...loot.items[0], givenTo: "Бран" }] } });
  b = sanitizeBattle(JSON.parse(JSON.stringify(b))); // журнал переживает сохранение
  assert.equal(b.log.length, 4);

  b = undoLast(b);
  const dead = b.combatants.find((c) => c.id === "dead");
  assert.deepEqual([dead.conditions, dead.note, dead.loot.items[0].givenTo], [[], "у двери", "Бран"]);
  b = undoLast(b);
  assert.equal(b.combatants.some((c) => c.id === "new"), false);
  b = numberEnemies(undoLast(b));
  const plain = (c) => JSON.parse(JSON.stringify(c));
  assert.deepEqual(plain(b.combatants.find((c) => c.id === "b")), plain(start.combatants[1]));
  b = undoLast(b);
  const a = b.combatants.find((c) => c.id === "a");
  assert.deepEqual([a.hp, a.loot, a.num], [11, null, 1]);
  assert.equal(b.log.length, 0);
  assert.equal(undoLast(b), b);
});

test("отмена перехода в союзники возвращает номер; битый журнал не роняет бой", () => {
  const start = numberEnemies({ started: false, combatants: [man("a"), man("b")] });
  let b = withLog(start, numberEnemies({ ...start, combatants: start.combatants.map((c) => (c.id === "a" ? { ...c, side: "ally" } : c)) }), "в союзники");
  b = numberEnemies(undoLast(sanitizeBattle(JSON.parse(JSON.stringify(b)))));
  assert.deepEqual(b.combatants.map((c) => c.num), [1, 2]);
  const bad = sanitizeBattle({ combatants: [man("a")], log: [null, { undo: 5 }, "x"] });
  assert.equal(undoLast(bad).combatants.length, 1);
});

test("журнал не уходит игрокам: в нём настоящие имена врагов", () => {
  const start = numberEnemies({ started: true, combatants: [man("a")] });
  assert.equal(JSON.stringify(battleView(withLog(start, start, "№1 Wolf: урон 3"), null)).includes("Wolf"), false);
});

test("волна: игрокам не видна, выходит с номерами, отмена возвращает её обратно", () => {
  const start = { ...numberEnemies({ started: true, combatants: [man("a")] }), waves: [{ id: "w", name: "Волна 1", units: [man("x"), man("y")] }] };
  const saved = sanitizeBattle(JSON.parse(JSON.stringify(start)));
  assert.equal(saved.waves[0].units.length, 2);
  assert.equal(battleView(saved, null).order.length, 1);
  assert.equal(JSON.stringify(battleView(saved, null)).includes("Волна"), false);

  const out = withLog(saved, numberEnemies(releaseWave(saved, "w")), "вышли");
  assert.deepEqual([out.combatants.map((c) => c.num), out.waves], [[1, 2, 3], []]);
  const back = undoLast(sanitizeBattle(JSON.parse(JSON.stringify(out))));
  assert.deepEqual([back.combatants.length, back.waves.map((w) => w.units.length)], [1, [2]]);

  const full = { ...start, combatants: Array.from({ length: MAX_COMBATANTS - 1 }, (_, i) => man(`m${i}`)) };
  assert.equal(releaseWave(full, "w"), null); // не помещается — никого молча не теряем
});

test("учёт для итога: урон, лечение и падения; отмена их откатывает", () => {
  let c = man("a", { kind: "hero", hp: 10, hpMax: 20 });
  c = { ...c, ...withHp(c, 4) };
  c = { ...c, ...withHp(c, 0) };
  c = { ...c, ...withHp(c, 7) };
  assert.deepEqual([c.taken, c.healed, c.downs, c.hp], [10, 7, 1, 7]);
  const b = { started: true, combatants: [c] };
  const hit = withLog(b, { ...b, combatants: [{ ...c, ...withHp(c, 0), spent: { a1: 1 } }] }, "урон 7");
  const saved = sanitizeBattle(JSON.parse(JSON.stringify(hit)));
  assert.deepEqual([saved.combatants[0].taken, saved.combatants[0].spent], [17, { a1: 1 }]);
  const undone = sanitizeBattle(undoLast(saved)).combatants[0];
  assert.deepEqual([undone.taken, undone.downs, undone.spent, undone.hp], [10, 1, undefined, 7]);
});

test("Сл концентрации: половина урона, от 10 до 30", () => assert.deepEqual([1, 21, 22, 45, 90].map(concentrationDc), [10, 10, 11, 22, 30]));

test("на делёж идёт только то, что ещё не отдано и не выложено", () => {
  const coins = { ...noCoins(), gp: 5 };
  const it = (name, over) => ({ key: name, name, rarity: null, price: 1, ...over });
  const left = lootLeft({ started: true, combatants: [
    man("a", { hp: 0, loot: { coins, items: [it("меч"), it("щит", { givenTo: "Бран" })], trophies: ["Клык (≈3 зм)"] } }),
    man("b", { hp: 0, loot: { coins, items: [it("лук")], trophies: [], shared: true } }),
    man("c", { hp: 0, loot: { coins, items: [], trophies: [] } }),
  ] });
  assert.deepEqual([left.coins.gp, left.items.map((i) => i.name), left.trophies], [10, ["меч"], ["Клык (≈3 зм)"]]);
});

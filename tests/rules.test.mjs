// Расчёты: лист, CR, столкновения, добыча, магазин, рыбалка. Сверено с таблицами DMG 2014, по которым они написаны.
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyDamage, applyHeal, applyLongRest, emptySheet, initiative, normalizeSheet, passivePerception, profBonus, saveBonus, spellStats } from "../src/lib/character.ts";
import { pay, purseCp } from "../src/lib/coins.ts";
import { crText, estimateCr, profBonus as crProf } from "../src/lib/cr.ts";
import { difficultyOf, enemyRange, generateEncounter, multiplier, partyThresholds, xpForCr } from "../src/lib/encounter.ts";
import { rollCoins, rollLoot as monsterLoot, rollTrophies } from "../src/lib/battle-loot.ts";
import { rollLoot as shopLoot, sanitizeConfig } from "../src/lib/loot.ts";
import { TIERS, fitsTier, rollTreasure, scrollStats, stepTier, tierFor } from "../src/lib/fishing.ts";
import { rollDice } from "../src/lib/npc-actions.ts";

/** Случай с зерном: одно и то же зерно — одни и те же броски. */
const rng = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const many = (n, f) => Array.from({ length: n }, (_, i) => f(rng(i + 1), i));

test("лист: бонусы, спасброски, магия", () => {
  const s = { ...emptySheet(), level: 5, spellAbility: "wis", abilities: { str: 8, dex: 14, con: 10, int: 10, wis: 16, cha: 10 } };
  s.saves.wis = true;
  s.skills.perception = 2;
  assert.deepEqual([profBonus(s), saveBonus(s, "wis"), saveBonus(s, "str"), initiative(s), passivePerception(s)], [3, 6, -1, 2, 19]);
  assert.deepEqual(spellStats(s), { dc: 14, attack: 6 });
  assert.equal(spellStats(emptySheet()), null);
  assert.deepEqual([1, 4, 5, 8, 9, 17, 20].map((level) => profBonus({ ...s, level })), [2, 2, 3, 3, 4, 6, 6]);
});

test("хиты: временные снимаются первыми, ниже нуля и выше максимума не бывает", () => {
  const s = { ...emptySheet(), hpMax: 20, hpCurrent: 10, hpTemp: 5, deathFail: 2 };
  const hp = (x) => [x.hpCurrent, x.hpTemp];
  assert.deepEqual(hp(applyDamage(s, 3)), [10, 2]);
  assert.deepEqual(hp(applyDamage(s, 8)), [7, 0]);
  assert.deepEqual(hp(applyDamage(s, 99)), [0, 0]);
  assert.equal(applyHeal(s, 99).hpCurrent, 20);
  assert.equal(applyHeal(s, 1).deathFail, 2);
  assert.equal(applyHeal({ ...s, hpCurrent: 0 }, 1).deathFail, 0);
});

test("старый неполный лист дополняется", () => {
  const s = normalizeSheet({ name: "Бран", slots: [{ max: 2 }], abilities: { str: 16 } });
  assert.deepEqual([s.name, s.abilities.str, s.abilities.dex, s.slots.length, s.slots[0], s.spells.length, s.coins.gp], ["Бран", 16, 10, 9, { max: 2, used: 0 }, 10, 0]);
});

test("CR монстра: хиты, КД, урон с мультиатакой", () => {
  const m = (hp, ac, bonus, avg) => ({ hit_points: hp, armor_class: ac, actions: [{ name: "Bite", desc: `Melee Weapon Attack: +${bonus} to hit, reach 5 ft., one target. Hit: ${avg} (2d6 + 3) piercing damage.` }], special_abilities: [] });
  const e = estimateCr(m(140, 15, 6, 18), 2); // CR 5 по обеим сторонам таблицы
  assert.deepEqual([e.cr, e.defCr, e.offCr, e.dpr, e.offBy], [5, 5, 5, 36, "attack"]);
  assert.equal(estimateCr(m(140, 19, 6, 18), 2).defCr, 7); // КД на 4 выше таблицы — два шага
  const none = estimateCr({ hit_points: 5, armor_class: 10, actions: [], special_abilities: [] });
  assert.deepEqual([none.offCr, none.offBy, none.notes.length], [0, "none", 1]);
  assert.deepEqual([[0, 2], [4, 2], [5, 3], [17, 6]].every(([cr, b]) => crProf(cr) === b), true);
  assert.deepEqual([0.125, 0.25, 0.5, 3].map(crText), ["1/8", "1/4", "1/2", "3"]);
});

test("столкновения: бюджет партии и множитель за число врагов", () => {
  assert.deepEqual(partyThresholds([3, 3, 3, 2]), [275, 550, 825, 1400]);
  assert.deepEqual([[1, 4], [2, 4], [3, 4], [7, 4], [11, 4], [15, 4], [1, 2], [1, 6]].map(([n, p]) => multiplier(n, p)), [1, 1.5, 2, 2.5, 3, 4, 1.5, 0.5]);
  assert.deepEqual([100, 275, 550, 825, 5000].map((xp) => difficultyOf(xp, [275, 550, 825, 1400])), ["trivial", "easy", "medium", "hard", "deadly"]);
  assert.deepEqual([xpForCr(0.25), xpForCr(5), xpForCr(99)], [50, 1800, 0]);
});

test("генератор столкновений: число врагов по партии, опыт сходится, одно зерно — один результат", () => {
  const pool = [0.125, 0.25, 0.5, 1, 2, 3, 4, 5].flatMap((cr) => ["A", "B"].map((n) => ({ key: `${n}${cr}`, name: `${n} ${cr}`, cr, crLabel: crText(cr), type: "beast", subtype: "", legendary: false })));
  const levels = [3, 3, 3, 3];
  const [min, max] = enemyRange(levels.length);
  for (let seed = 1; seed <= 15; seed++) {
    const o = { levels, difficulty: "medium", boss: false, pool, seed };
    const e = generateEncounter(o);
    assert.equal(e.difficulty, "medium", `зерно ${seed}`);
    assert.ok(e.monsters >= min && e.monsters <= max);
    assert.equal(e.totalXp, e.groups.reduce((n, g) => n + g.count * xpForCr(g.monster.cr), 0));
    assert.deepEqual(generateEncounter(o), e);
  }
  const boss = generateEncounter({ levels, difficulty: "hard", boss: true, pool, seed: 3 });
  assert.ok(boss.groups[0].count === 1 && boss.groups[0].monster.cr > 3);
  assert.equal(generateEncounter({ levels, difficulty: "easy", boss: false, pool: [], seed: 1 }), null);
});

const thing = (key, o = {}) => ({ key, name: key, category: "adventuring-gear", rarity: null, magic: false, price: 5, weapon: null, armor: null, ...o });

test("добыча с монстра: монеты по CR, без телег и слишком дорогого", () => {
  const items = [thing("rope"), thing("plate", { category: "armor", price: 1500 }), thing("cart", { category: "land-vehicle" }), thing("ring", { rarity: "rare", magic: true, price: null })];
  many(300, (rand) => {
    const l = monsterLoot(1, "beast", items, rand);
    const c = l.coins;
    assert.ok([c.cp, c.sp, c.ep, c.gp, c.pp].filter(Boolean).length === 1 && c.cp <= 30 && c.gp <= 18 && c.pp <= 6);
    assert.ok(l.items.every((i) => !["cart", "plate"].includes(i.name)));
    assert.ok(l.trophies.length >= 1 && l.trophies.length <= 2);
  });
  many(100, (rand) => assert.ok(rollCoins(20, rand).gp >= 800));
  assert.deepEqual(rollTrophies("swarm", 1, () => 0), []);
});

test("магазин: столько, сколько просили, без повторов и дороже предела", () => {
  const catalog = Array.from({ length: 20 }, (_, i) => thing(`g${i}`, { price: i }));
  const cfg = sanitizeConfig({ rows: [{ category: "adventuring-gear", count: 6, rarities: ["none"] }, { category: "", count: 3, rarities: [] }], maxPrice: 12 });
  many(50, (rand) => {
    const { picks, report } = shopLoot(catalog, cfg, new Set(["g1"]), [], new Set(), rand);
    const keys = picks.map((p) => p.item.key);
    assert.deepEqual([keys.length, new Set(keys).size, keys.includes("g1")], [9, 9, false]);
    assert.ok(picks.every((p) => p.item.price <= 12 && p.qty >= 1));
    assert.deepEqual(report.map((r) => r.got), [6, 3]);
  });
  assert.deepEqual(sanitizeConfig({ rows: [{ count: 999 }, { count: -5 }, null] }).rows.map((r) => r.count), [50, 0, 0]);
});

test("рыбалка: уровни идут подряд, вещь подходит уровню", () => {
  for (let v = -20; v <= 60; v++) assert.equal(TIERS.filter((t) => v >= t.min && v <= t.max).length, 1, `бросок ${v}`);
  assert.deepEqual([1, 10, 18, 20, 23].map((v) => tierFor(v).id), ["junk", "gear", "rare", "very-rare", "legendary"]);
  assert.deepEqual([stepTier("rare", 1), stepTier("legendary", 3), stepTier("trinket", -1), stepTier("junk", 5)], ["very-rare", "legendary", "trinket", "junk"]);
  const ring = thing("ring", { rarity: "rare", magic: true, category: "ring" });
  assert.deepEqual([fitsTier(ring, "rare"), fitsTier(ring, "uncommon"), fitsTier(thing("rope"), "gear"), fitsTier(thing("cart", { category: "land-vehicle" }), "gear")], [true, false, true, false]);
  assert.equal(fitsTier({ ...ring, rarity: "artifact" }, "legendary"), false);
  assert.deepEqual([0, 3, 5, 7, 9].map((l) => scrollStats(l).dc), [13, 15, 17, 18, 19]);
  for (const t of TIERS) for (let i = 0; i < 30; i++) { const r = rollTreasure(t.id); assert.ok(r.gp > 0 && r.lines.length > 0 && Number.isFinite(r.gp)); }
});

test("кубики", () => {
  assert.deepEqual(rollDice("2d6+3", () => 0.999).total, 15);
  assert.deepEqual(rollDice("1d8 - 1", () => 0).total, 0);
  assert.equal(rollDice("ерунда"), null);
});

test("оплата с разменом: как в приложении игрока, сумма сходится до медяка", () => {
  const p = (gp, sp = 0, cp = 0, pp = 0, ep = 0) => ({ cp, sp, ep, gp, pp });
  assert.deepEqual(pay(p(1), 5), { cp: 5, sp: 9, ep: 0, gp: 0, pp: 0 });
  assert.deepEqual(pay(p(10, 5), 500), p(5, 5)); // мелочь уходит первой и возвращается разменом
  assert.equal(pay(p(2), 201), null);
  many(300, (r) => {
    const purse = { cp: Math.floor(r() * 20), sp: Math.floor(r() * 20), ep: Math.floor(r() * 5), gp: Math.floor(r() * 30), pp: Math.floor(r() * 4) };
    const cost = Math.floor(r() * (purseCp(purse) + 1));
    const left = pay(purse, cost);
    assert.equal(purseCp(left), purseCp(purse) - cost);
    assert.ok(Object.values(left).every((n) => n >= 0));
  });
});

test("длинный отдых заведённого вручную героя", () => {
  const s = { ...emptySheet(), hpMax: 30, hpCurrent: 0, hpTemp: 5, hitDiceUsed: 3, deathFail: 2, slots: [{ max: 4, used: 3 }] };
  const r = applyLongRest(s);
  assert.deepEqual([r.hpCurrent, r.hpTemp, r.hitDiceUsed, r.deathFail, r.slots[0]], [30, 0, 0, 0, { max: 4, used: 0 }]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFactor, damageFactor, petrified, weaponMatters } from "../src/lib/damage.ts";

const f = (d, type, magic = false) => damageFactor(d, type, magic);

test("обычные строки статблока", () => {
  const d = { damage_immunities: "poison", damage_resistances: "cold, fire", damage_vulnerabilities: "radiant" };
  assert.deepEqual(["poison", "cold", "radiant", "acid"].map((t) => f(d, t)), [0, 0.5, 2, 1]);
  assert.equal(weaponMatters(d), false);
  assert.equal(f({ damage_immunities: "poisoned" }, "poison"), 1); // это состояние, а не урон
});

test("«от немагических атак» — только пока оружие обычное, и только физический урон", () => {
  const d = { damage_resistances: "cold, fire; bludgeoning, piercing, and slashing from nonmagical attacks not made with silvered weapons" };
  assert.deepEqual([f(d, "slashing"), f(d, "slashing", true), f(d, "fire", true)], [0.5, 1, 0.5]);
  assert.equal(weaponMatters(d), true);
  for (const line of ["damage from nonmagical weapons", "nonmagic b/p/s attacks", "poison; damage from nonmagical, non-silvered weapons"])
    assert.deepEqual([f({ damage_resistances: line }, "piercing"), f({ damage_resistances: line }, "piercing", true), f({ damage_resistances: line }, "acid")], [0.5, 1, 1], line);
  assert.deepEqual([f({ damage_immunities: "bludgeoning and piercing from nonmagical attacks" }, "slashing")], [1]);
});

test("особое условие решает мастер; русские строки Кузницы понятны", () => {
  assert.equal(f({ damage_vulnerabilities: "piercing from magic weapons wielded by good creatures" }, "piercing", true), 1);
  const ru = { damage_resistances: "огонь, холод; дробящий от немагического оружия", damage_immunities: "яд" };
  assert.deepEqual([f(ru, "fire"), f(ru, "bludgeoning"), f(ru, "bludgeoning", true), f(ru, "slashing"), f(ru, "poison")], [0.5, 0.5, 1, 1, 0]);
});

test("окаменевший делит всё, уязвимость с сопротивлением гасят друг друга, половина — вниз", () => {
  assert.equal(f(petrified({}), "force"), 0.5);
  assert.equal(f({ damage_resistances: "fire", damage_vulnerabilities: "fire" }, "fire"), 1);
  assert.deepEqual([applyFactor(15, 0.5), applyFactor(15, 2), applyFactor(15, 0)], [7, 30, 0]);
});

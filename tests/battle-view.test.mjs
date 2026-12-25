import test from "node:test";
import assert from "node:assert/strict";
import { enemyView, isEnemy, numberEnemies, sanitizeBattle } from "../src/lib/battle.ts";

const who = (id, kind, name, extra = {}) => ({ id, kind, name, hp: 11, hpMax: 11, ...extra });
const nums = (b) => b.combatants.map((c) => c.num);

test("враги без имён: «Цель N», герой номера не получает", () => {
  const { combatants } = numberEnemies({ combatants: [who("w", "monster", "Wolf"), who("h", "hero", "Vasya"), who("g", "monster", "Goblin")] });
  assert.deepEqual(nums({ combatants }), [1, undefined, 2]);
  const views = [combatants[0], combatants[2]].map(enemyView);
  assert.deepEqual(views.map((v) => v.name), ["Цель 1", "Цель 2"]);
  assert.deepEqual(views.map((v) => Object.keys(v)), [["name", "damage"], ["name", "damage"]]);
});

test("урон по хитам, не меньше нуля и не больше максимума", () => {
  for (const [hp, damage] of [[4, 7], [-3, 11], [15, 0]]) {
    assert.equal(enemyView(who("w", "monster", "Wolf", { hp, num: 1 })).damage, damage);
  }
});

test("кто враг: сторона важнее вида, герой никогда", () => {
  assert.equal(isEnemy({ kind: "monster" }), true);
  assert.equal(isEnemy({ kind: "monster", side: "ally" }), false);
  assert.equal(isEnemy({ kind: "npc" }), false);
  assert.equal(isEnemy({ kind: "npc", side: "enemy" }), true);
  assert.equal(isEnemy({ kind: "hero", side: "enemy" }), false);
});

test("номера не меняются, когда врага убирают", () => {
  const first = numberEnemies({ combatants: ["a", "b", "c"].map((id) => who(id, "monster", "Wolf")) });
  const next = numberEnemies({ combatants: [...first.combatants.slice(1), who("d", "monster", "Wolf")] });
  assert.deepEqual(nums(next), [2, 3, 4]);
});

test("очистка присланного боя хранит номера и даёт их тем, у кого нет", () => {
  const raw = { combatants: [who("a", "monster", "Wolf", { num: 3 }), who("b", "monster", "Wolf")] };
  assert.deepEqual(nums(sanitizeBattle(JSON.parse(JSON.stringify(raw)))), [3, 4]);
});

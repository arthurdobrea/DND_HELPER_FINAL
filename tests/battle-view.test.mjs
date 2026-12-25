import test from "node:test";
import assert from "node:assert/strict";
import { enemyView, isEnemy } from "../src/lib/battle.ts";

const who = (id, kind, name, extra = {}) => ({ id, kind, name, hp: 11, hpMax: 11, ...extra });

test("враги без имён: «Цель N» по порядку добавления, герой не считается", () => {
  const combatants = [who("w", "monster", "Wolf"), who("h", "hero", "Vasya"), who("g", "monster", "Goblin")];
  const b = { combatants };
  const views = [combatants[0], combatants[2]].map((c) => enemyView(b, c));
  assert.deepEqual(views.map((v) => v.name), ["Цель 1", "Цель 2"]);
  assert.deepEqual(views.map((v) => Object.keys(v)), [["name", "damage"], ["name", "damage"]]);
});

test("урон по хитам, не меньше нуля и не больше максимума", () => {
  for (const [hp, damage] of [[4, 7], [-3, 11], [15, 0]]) {
    const c = who("w", "monster", "Wolf", { hp });
    assert.equal(enemyView({ combatants: [c] }, c).damage, damage);
  }
});

test("кто враг: сторона важнее вида, герой никогда", () => {
  assert.equal(isEnemy({ kind: "monster" }), true);
  assert.equal(isEnemy({ kind: "monster", side: "ally" }), false);
  assert.equal(isEnemy({ kind: "npc" }), false);
  assert.equal(isEnemy({ kind: "npc", side: "enemy" }), true);
  assert.equal(isEnemy({ kind: "hero", side: "enemy" }), false);
});

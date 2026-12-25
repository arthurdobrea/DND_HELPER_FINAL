import assert from "node:assert/strict";
import { test } from "node:test";
import { readHeroBag, ruWords, splitDamage } from "../src/lib/hero-bag.ts";

const file = (character) => JSON.stringify({ schemaVersion: 1, character: { id: "c1", ...character } });
const mod = (stat, value, op) => [{ name: "", parts: [{ type: "modify", target: { stat }, value, ...(op ? { op } : {}) }] }];

test("вещи: место, урон, КД, заряды", () => {
  const { items } = readHeroBag(file({ items: [
    { name: "Longsword", category: "WEAPON", state: "HELD", hand: "MAIN", damage: "1d8", damageType: "Slashing", weight: 3 },
    { name: "Shield", category: "SHIELD", state: "HELD", hand: "OFF", effects: mod("AC", { flat: 2 }) },
    { name: "Leather Armor", category: "ARMOR", state: "WORN", effects: mod("AC", { flat: 11, abilities: ["DEX"] }, "SET") },
    { name: "Wand", category: "MAGIC", chargesMax: 7, chargesUsed: 2, fromDm: true },
    { name: "Torch", quantity: 5, weight: 1, state: "STORED" },
    {}, null,
  ] }), 2);
  assert.deepEqual(items.map((i) => [i.name, i.kind, i.place, i.gist]), [
    ["Longsword", "weapon", "main", "1d8, рубящий"],
    ["Shield", "armor", "off", "+2 к КД"],
    ["Leather Armor", "armor", "armor", "КД 11 + ЛОВ"],
    ["Wand", "magic", null, ""],
    ["Torch", "gear", "home", ""],
  ]);
  assert.deepEqual(items[3].charges, { max: 7, left: 5 });
  assert.equal(items[3].from, "от мастера");
  assert.equal(items[4].weight, 5);
});

test("ресурсы: по бонусу мастерства и потраченные", () => {
  const { resources } = readHeroBag(file({ resources: [{ name: "Дар", max: 1, perProficiency: true, used: 1 }, { name: "Пусто", max: 0 }] }), 3);
  assert.deepEqual(resources, [{ name: "Дар", max: 3, left: 2 }]);
});

test("нет файла или он битый — null, а не ошибка", () => {
  assert.equal(readHeroBag(undefined, 2), null);
  assert.equal(readHeroBag("{oops", 2), null);
  assert.equal(readHeroBag("[]", 2), null);
});

test("подписи", () => {
  assert.equal(ruWords("Fighter (Champion) / Rogue"), "Воин (Champion) / Плут");
  assert.deepEqual(splitDamage("1d8+3 Slashing"), { dice: "1d8+3", type: "рубящий" });
  assert.deepEqual(splitDamage("1-1 Bludgeoning"), { dice: "0", type: "дробящий" });
  assert.deepEqual(splitDamage(""), { dice: "", type: "" });
});

test("звери: кто в бою, показан один раз с текущими хитами", () => {
  const lion = { name: "Lion", ac: 12, maxHp: 26, hp: 26, speeds: { WALK: 50 }, actions: [{ name: "Укус", attackBonus: 5, dice: "1d8+3", damageType: "Piercing", text: "…" }] };
  const { creatures } = readHeroBag(file({ bestiary: [lion, { name: "Wolf", ac: 13, maxHp: 11, hp: 11 }], creatures: [{ ...lion, hp: 9 }] }), 2);
  assert.deepEqual(creatures.map((c) => [c.name, c.hp, c.inBattle]), [["Lion", 9, true], ["Wolf", 11, false]]);
  assert.equal(creatures[0].speeds, "ходьба 50 фт");
  assert.equal(creatures[0].actions[0].gist, "+5 попасть, 1d8+3 колющий");
});

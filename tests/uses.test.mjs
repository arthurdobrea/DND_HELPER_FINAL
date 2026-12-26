import assert from "node:assert/strict";
import { test } from "node:test";
import { usesOf } from "../src/lib/uses.ts";

const a = (...names) => names.map((name) => ({ name }));
const brief = (m) => usesOf(m).map((u) => [u.key, u.name, u.max, u.kind, u.from]);

test("легендарные действия: число из текста 2014 и 2024 годов, по-русски, а без числа — 3", () => {
  const n = (legendary_desc) => usesOf({ legendary_desc, legendary_actions: a("Detect") })[0].max;
  assert.deepEqual(["The dragon can take 3 legendary actions, choosing", "Legendary Action Uses: 4 (5 in Lair).", "Существо может совершить 2 легендарных действия", "", null].map(n), [3, 4, 2, 3, 3]);
  assert.deepEqual(usesOf({ legendary_actions: [] }), []);
});

test("перезарядка и «N в день» на двух языках; обычные скобки не считаются", () => {
  assert.deepEqual(brief({
    special_abilities: a("Legendary Resistance (3/Day)", "Amphibious", "Невидимость (2/день)", "Смена облика (1 раз в сутки)"),
    actions: a("Fire Breath (Recharge 5–6)", "Bite (Beast Form Only)", "Дыхание (перезарядка 6)", "Web (Recharges after a Short or Long Rest)", "Curse (1/Day, While Bloodied)"),
    bonus_actions: null,
    legendary_actions: null,
  }), [
    ["s0", "Legendary Resistance", 3, "rest", undefined],
    ["s2", "Невидимость", 2, "rest", undefined],
    ["s3", "Смена облика", 1, "rest", undefined],
    ["a0", "Fire Breath", 1, "roll", 5],
    ["a2", "Дыхание", 1, "roll", 6],
    ["a3", "Web", 1, "rest", undefined],
    ["a4", "Curse", 1, "rest", undefined],
  ]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { chargesOf, clientItem } from "../src/lib/client-item.ts";

const item = (o) => ({ key: "x", name: "Вещь", magic: true, category: "wondrous-item", rarity: null, rarityRank: 0, attunement: false, attunementDetail: null, price: 4, priceEstimated: false, weight: 2, weapon: null, armor: null, desc: "", source: "", sourceKey: "", system: "", haystack: "", ...o });
const armor = (ac) => ({ ac, category: "medium", stealthDisadvantage: false, strength: null });
const nums = (i) => (clientItem(i, 1).effects ?? []).flatMap((e) => e.parts.map((p) => [p.target.stat, p.op ?? "ADD", p.value.flat, p.value.abilities?.[0] ?? "", p.value.abilityMax ?? ""].join(" ").trim()));

test("доспехи и щиты: КД, Ловкость и её потолок", () => {
  assert.deepEqual(nums(item({ name: "Chain Mail", category: "armor", armor: armor("16") })), ["AC SET 16"]);
  assert.deepEqual(nums(item({ name: "Leather Armor", category: "armor", armor: armor("11 + Dex modifier") })), ["AC SET 11 DEX"]);
  assert.deepEqual(nums(item({ name: "Half Plate Armor", category: "armor", armor: armor("15 + Dex modifier (max 2)") })), ["AC SET 15 DEX 2"]);
  assert.deepEqual(nums(item({ name: "Shield", category: "shield" })), ["AC ADD 2"]);
  assert.deepEqual(nums(item({ name: "Shield (+1)", category: "armor", armor: armor("2") })), ["AC ADD 2", "AC ADD 1"]);
  assert.equal(clientItem(item({ name: "Shield", category: "armor", armor: armor("2") }), 1).category, "SHIELD");
  assert.deepEqual(nums(item({ name: "Agile Chain Mail", category: "armor" })), ["AC SET 16"]); // КД в каталоге нет — по названию
});

test("бонусы из описания: только безусловные", () => {
  assert.deepEqual(nums(item({ desc: "You gain a +1 bonus to AC and saving throws while you wear this cloak." })), ["AC ADD 1", "SAVE ADD 1"]);
  assert.deepEqual(nums(item({ desc: "Пока вы носите этот плащ, вы получаете бонус +1 к КД и спасброскам." })), ["AC ADD 1", "SAVE ADD 1"]);
  assert.deepEqual(nums(item({ desc: "Вы получаете +2 к Классу Доспеха." })), ["AC ADD 2"]);
  for (const desc of [
    "You gain a +2 bonus to AC against ranged attacks while you wield this shield.",
    "You gain a +2 bonus to AC if you are wearing no armor and using no shield.",
    "Действием вы получаете бонус +2 к КД до конца хода.",
    "Вы получаете +5 к проверкам Ловкости.",
  ]) assert.deepEqual(nums(item({ desc })), [], desc);
});

test("оружие: английские свойства, дальность, бонус из названия", () => {
  const p = (name, detail = null) => ({ name, detail, desc: "" });
  const w = (properties) => ({ damage: "1d8", damageType: "piercing", kind: "martial", properties });
  const bow = clientItem(item({ name: "Longbow (+1)", category: "weapon", weapon: w([p("Ammunition", "Range 150/600; Arrow"), p("Slow"), p("Two-Handed")]) }), 1, { name: "Длинный лук +1", desc: "" });
  assert.deepEqual([bow.name, bow.damageType, bow.properties, bow.rangeNormal], ["Longbow (+1)", "Piercing", ["Ammunition", "Two-Handed"], 150]);
  assert.deepEqual(bow.effects.map((e) => [e.name, e.parts.map((x) => [x.target.stat, x.value.flat, x.filter.weapon])]), [["Longbow (+1): бонус", [["ATTACK", 1, "Longbow (+1)"], ["DAMAGE", 1, "Longbow (+1)"]]]]);
  const own = clientItem(item({ name: "Гарпун", category: "weapon", weapon: w([p("Метательное", "20/60"), p("Универсальное", "1к10"), p("Особое")]) }), 1);
  assert.deepEqual([own.properties, own.rangeNormal, own.versatileDamage], [["Thrown", "Versatile"], 5, "1d10"]);
});

test("заряды: сколько и как возвращаются", () => {
  assert.deepEqual(chargesOf("This wand has 7 charges. The wand regains 1d6 + 1 expended charges daily at dawn."), { chargesMax: 7, chargeRecovery: "DAWN", chargeRecoveryDice: "1d6+1" });
  assert.deepEqual(chargesOf("The rod has 3 charges and regains all expended charges daily at dawn."), { chargesMax: 3, chargeRecovery: "DAWN" });
  assert.deepEqual(chargesOf("Фонарь имеет 3 заряда и восстанавливает 1d3 израсходованных заряда ежедневно на рассвете."), { chargesMax: 3, chargeRecovery: "DAWN", chargeRecoveryDice: "1d3" });
  assert.deepEqual(chargesOf("У предмета 7 зарядов. Он восстанавливает все заряды на рассвете."), { chargesMax: 7, chargeRecovery: "DAWN" });
  assert.deepEqual(chargesOf("The sword has 1d8 + 1 charges. You can expend 1 to 3 charges."), {});
  assert.deepEqual(chargesOf("Обычная верёвка."), {});
});

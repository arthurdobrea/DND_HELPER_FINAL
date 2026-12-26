/**
 * Договор с приложением игрока: вещь каталога уходит телефону ровно в таком виде. Те же строки разбирает тест клиента
 * (dnd-tracker, DmGiftTest.kt). Если тест упал после правки сервера — формат изменился: сначала проверьте, что
 * приложение его понимает, и поправьте оба теста вместе.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildItems } from "../src/lib/catalog/items.ts";
import { clientItem } from "../src/lib/client-item.ts";
import { enemyView } from "../src/lib/battle.ts";
import { rawItems } from "./fixtures/items.mjs";

const sent = Object.fromEntries(buildItems(rawItems).map((i) => [i.name, { ...clientItem(i, 1), description: "" }]));
const modify = (stat, value, op) => ({ type: "modify", target: { stat }, ...(op ? { op } : {}), value });

test("доспех, щит, плащ и жезл", () => {
  assert.deepEqual(sent, {
    "Half Plate Armor": { name: "Half Plate Armor", quantity: 1, costCp: 75000, weight: 40, description: "", category: "ARMOR", requiresAttunement: false, effects: [{ name: "", parts: [modify("AC", { flat: 15, abilities: ["DEX"], abilityMax: 2 }, "SET")] }] },
    Shield: { name: "Shield", quantity: 1, costCp: 1000, weight: 6, description: "", category: "SHIELD", requiresAttunement: false, effects: [{ name: "", parts: [modify("AC", { flat: 2 })] }] },
    "Cloak of Protection": { name: "Cloak of Protection", quantity: 1, costCp: 40000, weight: 2, description: "", category: "MAGIC", requiresAttunement: true, effects: [{ name: "", parts: [modify("AC", { flat: 1 }), modify("SAVE", { flat: 1 })] }] },
    "Wand of Webs": { name: "Wand of Webs", quantity: 1, costCp: 40000, weight: 2, description: "", category: "MAGIC", requiresAttunement: false, chargesMax: 7, chargeRecovery: "DAWN", chargeRecoveryDice: "1d6+1" },
  });
});

test("враг: «Цель N» и урон — по этому имени приложение узнаёт номер", () => {
  assert.deepEqual(enemyView({ num: 3, hp: 4, hpMax: 11 }), { name: "Цель 3", damage: 7 });
});

/** Записи каталога в том виде, в каком их отдаёт Open5e v2 (сокращённые): из них buildItems собирает вещи. */
const base = { rarity: null, requires_attunement: false, attunement_detail: null, cost: "10.00", weight: "2.000", weapon: null, armor: null, desc: "", document: { key: "srd-2014", display_name: "5e 2014 Rules", gamesystem: { key: "5e-2014" } }, _source: "srd" };
export const rawItems = [
  { ...base, key: "srd_plate", name: "Half Plate Armor", category: { key: "armor", name: "Armor" }, cost: "750.00", weight: "40.000", armor: { ac_display: "15 + Dex modifier (max 2)", category: "medium", grants_stealth_disadvantage: true, strength_score_required: null } },
  { ...base, key: "srd_shield", name: "Shield", category: { key: "shield", name: "Shield" }, weight: "6.000" },
  { ...base, _source: "magic", key: "srd_cloak", name: "Cloak of Protection", category: { key: "wondrous-item", name: "Wondrous Item" }, rarity: { key: "uncommon", name: "Uncommon", rank: 2 }, requires_attunement: true, cost: "0.00", desc: "You gain a +1 bonus to AC and saving throws while you wear this cloak." },
  { ...base, _source: "magic", key: "srd_wand", name: "Wand of Webs", category: { key: "wand", name: "Wand" }, rarity: { key: "uncommon", name: "Uncommon", rank: 2 }, cost: "0.00", desc: "This wand has 7 charges. The wand regains 1d6 + 1 expended charges daily at dawn." },
];

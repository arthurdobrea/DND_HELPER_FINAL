import { seed, writeTracker } from "./temp-data.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { addPurse, purseCp, splitCp } from "../src/lib/coins.ts";
import { FOLK, randomName, randomRumor, randomTavern } from "../src/lib/ideas.ts";
import { dueText, openThreats } from "../src/lib/threats.ts";
import { addRest } from "../src/lib/world-time.ts";

test("монеты поровну: сумма сходится, остаток первому", () => {
  assert.deepEqual(splitCp(1000, 3).map(purseCp), [334, 333, 333]);
  for (const [cp, n] of [[1, 4], [12345, 5], [99, 1], [7, 7]]) {
    const parts = splitCp(cp, n);
    assert.equal(parts.reduce((s, p) => s + purseCp(p), 0), cp);
    assert.equal(purseCp(parts.reduce(addPurse)), cp);
  }
});

test("срок угрозы идёт вместе со временем мира, в том числе от отдыха", async () => {
  const { db, schema, world } = await seed();
  const w = world("Мир");
  writeTracker(`time-${w}.json`, '{"hours":10}');
  const add = (title, due, closed = false) => db.insert(schema.threats).values({ worldId: w, title, due, closed }).run();
  add("Осада", 34);
  add("Ритуал", 18);
  add("Прошлое", 1, true);
  const view = () => openThreats(w).map((t) => [t.title, dueText(t.left)]);
  assert.deepEqual(view(), [["Ритуал", "через 8 ч"], ["Осада", "через 1 дн."]]);
  addRest(w, "long");
  assert.deepEqual(view()[0], ["Ритуал", "случилось"]);
  addRest(w, "short");
  assert.deepEqual(view()[0], ["Ритуал", "случилось 1 ч назад"]);
});

test("генератор: всё заполнено, в слухи попадают места, люди и фракции мира", () => {
  const known = { places: ["Чёрный бор"], people: ["Мирон Лис"], factions: ["Синий плащ"] };
  const rumors = Array.from({ length: 400 }, () => randomRumor(known).text).join("\n");
  for (const name of ["Чёрный бор", "Мирон Лис", "Синий плащ"]) assert.ok(rumors.includes(name), name);
  const all = [rumors, ...Object.keys(FOLK).flatMap((f) => ["male", "female"].flatMap((s) => Array.from({ length: 60 }, () => randomName(f, s))))];
  for (let i = 0; i < 200; i++) all.push(Object.values(randomTavern()).join(" "), randomRumor({ places: [], people: [], factions: [] }).text);
  assert.equal(all.join("\n").includes("undefined"), false);
});

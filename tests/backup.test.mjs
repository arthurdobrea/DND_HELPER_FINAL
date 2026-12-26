import { dir, seed, trackerFile, writeTracker } from "./temp-data.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { KEEP, discardFile, listBackups, makeBackup, repairIfBroken, repairedFrom, restoreBackup } from "../src/lib/backup.ts";
import { closeDb, getDb, schema } from "../src/lib/db/index.ts";

// После восстановления база открывается заново, поэтому мир и героя вставляем через свежий seed().
const world = async (name) => (await seed()).world(name);
const hero = async (w, name) => (await seed()).hero(w, name);
const names = () => getDb().select().from(schema.worlds).all().map((w) => w.name);
const w1 = await world("Первый");
const h1 = await hero(w1, "Бран");
writeTracker(`${h1}.json`, "файл Брана");

test("копия возвращает мир, героев и файлы, а новое сначала само уходит в копию", async () => {
  const map = path.join(dir, "maps", "a.png");
  fs.mkdirSync(path.dirname(map), { recursive: true });
  fs.writeFileSync(map, "карта");
  getDb().insert(schema.maps).values({ worldId: w1, title: "Лес", kind: "image", fileName: "a.png", mime: "image/png", createdAt: new Date() }).run();
  const name = makeBackup("Вручную");

  getDb().delete(schema.worlds).run();
  discardFile(map);
  const w2 = await world("Второй");
  const h2 = await hero(w2, "Новичок");
  writeTracker(`${h1}.json`, "испорчен");
  writeTracker(`${h2}.json`, "чужой");
  writeTracker(`gifts-${h2}.json`, "[]");
  writeTracker(`gifts-${h1}.json`, "[1]");

  assert.equal(restoreBackup(name), true);
  assert.deepEqual(names(), ["Первый"]);
  assert.equal(fs.readFileSync(trackerFile(`${h1}.json`), "utf8"), "файл Брана");
  assert.equal(fs.readFileSync(map, "utf8"), "карта");
  // Очередь живого героя не трогаем, а файлы исчезнувшего убраны: его номер достанется новому.
  assert.equal(fs.existsSync(trackerFile(`gifts-${h1}.json`)), true);
  assert.equal(fs.existsSync(trackerFile(`${h2}.json`)) || fs.existsSync(trackerFile(`gifts-${h2}.json`)), false);

  const [undo] = listBackups();
  assert.equal(undo.reason, "Перед восстановлением");
  restoreBackup(undo.name);
  assert.deepEqual(names(), ["Второй"]);
});

test("чужое имя не восстанавливается", () => {
  assert.equal(restoreBackup("../.."), false);
  assert.equal(restoreBackup("2020-01-01T00-00-00-000Z"), false);
});

test("без изменений новая копия не нужна; хранятся последние", async () => {
  const a = makeBackup("раз");
  assert.equal(makeBackup("два"), a);
  for (let i = 0; i < KEEP + 2; i++) {
    await world(`Мир ${i}`);
    makeBackup(`копия ${i}`);
  }
  const list = listBackups();
  assert.equal(list.length, KEEP);
  assert.equal(list[0].reason, `копия ${KEEP + 1}`);
  // Восстановление самой старой не должно удалить её саму до того, как она вернётся.
  const oldest = list.at(-1);
  await world("ещё один");
  assert.equal(restoreBackup(oldest.name), true);
});

test("испорченный файл базы заменяется последней копией, целый — нет", async () => {
  assert.equal(repairIfBroken(), false);
  await world("Живой");
  makeBackup("перед поломкой");
  const want = names();
  closeDb();
  fs.writeFileSync(path.join(dir, "app.db"), "мусор вместо базы ".repeat(500));
  assert.equal(repairIfBroken(), true);
  assert.deepEqual(names(), want);
  assert.ok(repairedFrom() > 0);
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith("app.db.broken-")));
});

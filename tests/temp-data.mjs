/**
 * Временная папка данных для теста: своя пустая база, настоящая ./data не трогается. Импортировать ПЕРВЫМ:
 * src/lib/config.ts читает DATA_DIR при загрузке. Каждый файл тестов идёт в своём процессе, поэтому базы не пересекаются.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dnd-test-"));
process.env.DATA_DIR = dir;
delete process.env.ACCESS_KEY;
delete process.env.PUBLIC_URL;
process.on("exit", () => {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows не даёт удалить открытую базу: папка останется во временных файлах.
  }
});

export const trackerFile = (name) => path.join(dir, "tracker", name);
export const writeTracker = (name, text) => {
  fs.mkdirSync(path.join(dir, "tracker"), { recursive: true });
  fs.writeFileSync(trackerFile(name), text);
};

/** Мир и герои прямо в базе. */
export async function seed() {
  const { getDb, schema } = await import("../src/lib/db/index.ts");
  const { emptySheet } = await import("../src/lib/character.ts");
  const db = getDb();
  const now = new Date();
  const world = (name) => db.insert(schema.worlds).values({ name, createdAt: now, openedAt: now }).returning().get().id;
  const hero = (worldId, name, sheet = {}, kind = "pc") =>
    db.insert(schema.characters).values({ worldId, kind, name, data: JSON.stringify({ ...emptySheet(name), ...sheet }), createdAt: now, updatedAt: now }).returning().get().id;
  return { db, schema, world, hero };
}

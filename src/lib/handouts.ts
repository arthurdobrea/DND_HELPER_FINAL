/** Картинки, которые мастер показывает игрокам: файлы в data/handouts/, в мире показана одна или ни одной. */
import fs from "node:fs";
import path from "node:path";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { HANDOUT_DIR } from "@/lib/config";
import { getDb, schema } from "@/lib/db";

export const MAX_HANDOUT_BYTES = 3 * 1024 * 1024;

export const listHandouts = (worldId: number) => getDb().select().from(schema.handouts).where(eq(schema.handouts.worldId, worldId)).orderBy(desc(schema.handouts.id)).all();

export const shownHandout = (worldId: number) => getDb().select().from(schema.handouts).where(and(eq(schema.handouts.worldId, worldId), isNotNull(schema.handouts.shownAt))).get();

/** Портреты NPC: id персонажа → id картинки. Портрет — обычная картинка для игроков с src «npc:<id>». */
export const portraits = (worldId: number) =>
  new Map(listHandouts(worldId).flatMap((h) => (h.src.startsWith("npc:") ? [[Number(h.src.slice(4)), h.id] as const] : [])));

export const handoutPath = (file: string) => path.join(HANDOUT_DIR, path.basename(file));

/** Показать картинку всем игрокам мира вместо прежней; null — убрать с телефонов. */
export function showHandout(worldId: number, id: number | null) {
  const db = getDb();
  db.update(schema.handouts).set({ shownAt: null }).where(eq(schema.handouts.worldId, worldId)).run();
  if (id !== null) db.update(schema.handouts).set({ shownAt: new Date() }).where(and(eq(schema.handouts.id, id), eq(schema.handouts.worldId, worldId))).run();
}

/** Сохранить картинку (JPEG, уменьшенный браузером). Та же карта или то же фото (src) заменяет свой прежний снимок. */
export function saveHandout(worldId: number, title: string, src: string, jpeg: Buffer): number {
  const db = getDb();
  fs.mkdirSync(HANDOUT_DIR, { recursive: true });
  const file = `${worldId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  fs.writeFileSync(handoutPath(file), jpeg);
  const old = src ? db.select().from(schema.handouts).where(and(eq(schema.handouts.worldId, worldId), eq(schema.handouts.src, src))).get() : undefined;
  if (!old) return db.insert(schema.handouts).values({ worldId, title, src, file, createdAt: new Date() }).returning().get().id;
  db.update(schema.handouts).set({ title, file }).where(eq(schema.handouts.id, old.id)).run();
  fs.rmSync(handoutPath(old.file), { force: true });
  return old.id;
}

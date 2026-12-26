/** Делёж добычи: мастер выкладывает вещи, игроки на телефонах отмечают «хочу», мастер раздаёт. */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { Gift } from "@/lib/gifts";

export type PoolItem = { id: number; name: string; desc: string; magic: boolean; wants: { id: number; name: string }[] };

export const poolCp = (worldId: number) => getDb().select().from(schema.lootCoins).where(eq(schema.lootCoins.worldId, worldId)).get()?.cp ?? 0;

export const lootCount = (worldId: number) => getDb().select({ n: sql<number>`count(*)` }).from(schema.lootItems).where(eq(schema.lootItems.worldId, worldId)).get()?.n ?? 0;

export function poolItems(worldId: number): PoolItem[] {
  const db = getDb();
  const rows = db.select().from(schema.lootItems).where(eq(schema.lootItems.worldId, worldId)).orderBy(asc(schema.lootItems.id)).all();
  if (rows.length === 0) return [];
  const wants = db
    .select({ itemId: schema.lootWants.itemId, id: schema.characters.id, name: schema.characters.name })
    .from(schema.lootWants)
    .innerJoin(schema.characters, eq(schema.characters.id, schema.lootWants.characterId))
    .where(inArray(schema.lootWants.itemId, rows.map((r) => r.id)))
    .orderBy(asc(schema.characters.name))
    .all();
  return rows.map((r) => {
    const g = JSON.parse(r.gift) as Omit<Gift, "id">;
    return { id: r.id, name: g.name, desc: g.desc, magic: g.category === "magic" || g.attunement, wants: wants.filter((w) => w.itemId === r.id).map(({ id, name }) => ({ id, name })) };
  });
}

/** «Хочу» или «не нужно». false — вещи уже нет. */
export function setWant(hero: { id: number; worldId: number }, itemId: number, want: boolean): boolean {
  const db = getDb();
  if (!db.select().from(schema.lootItems).where(and(eq(schema.lootItems.id, itemId), eq(schema.lootItems.worldId, hero.worldId))).get()) return false;
  if (want) db.insert(schema.lootWants).values({ itemId, characterId: hero.id }).onConflictDoNothing().run();
  else db.delete(schema.lootWants).where(and(eq(schema.lootWants.itemId, itemId), eq(schema.lootWants.characterId, hero.id))).run();
  return true;
}

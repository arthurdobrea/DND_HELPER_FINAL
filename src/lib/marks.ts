import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/**
 * Эффект героя на враге. target — id участника боя, name — ключ эффекта у приложения, title — как показать,
 * held — заклинание, на концентрации которого он держится (пусто — не на концентрации).
 */
export type HeroMark = { target: string; name: string; title: string; held: string };
export type WorldMark = HeroMark & { hero: number; heroName: string };

const MAX_MARKS = 300;

/** Список от приложения; null — не список. */
export function cleanMarks(raw: unknown): HeroMark[] | null {
  if (!Array.isArray(raw)) return null;
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  return raw
    .slice(0, MAX_MARKS)
    .map((m) => ({ target: str(m?.target, 20), name: str(m?.name, 80), title: str(m?.title, 80) || str(m?.name, 80), held: str(m?.held, 80) }))
    .filter((m) => m.target && m.name);
}

export function saveMarks(hero: number, marks: HeroMark[]) {
  const [db, json] = [getDb(), JSON.stringify(marks)];
  if (marks.length === 0) db.delete(schema.heroMarks).where(eq(schema.heroMarks.characterId, hero)).run();
  else db.insert(schema.heroMarks).values({ characterId: hero, marks: json }).onConflictDoUpdate({ target: schema.heroMarks.characterId, set: { marks: json } }).run();
}

export function worldMarks(worldId: number): WorldMark[] {
  return getDb()
    .select({ hero: schema.characters.id, heroName: schema.characters.name, marks: schema.heroMarks.marks })
    .from(schema.heroMarks)
    .innerJoin(schema.characters, eq(schema.characters.id, schema.heroMarks.characterId))
    .where(eq(schema.characters.worldId, worldId))
    .all()
    .flatMap((r) => (JSON.parse(r.marks) as HeroMark[]).map((m) => ({ ...m, hero: r.hero, heroName: r.heroName })));
}

/** Бой кончился — метки больше не нужны. */
export function clearMarks(worldId: number) {
  const db = getDb();
  db.delete(schema.heroMarks).where(inArray(schema.heroMarks.characterId, db.select({ id: schema.characters.id }).from(schema.characters).where(eq(schema.characters.worldId, worldId)))).run();
}

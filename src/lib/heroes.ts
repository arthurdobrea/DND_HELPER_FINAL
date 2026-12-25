import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { trackerFileId } from "@/lib/sync";
import { normalizeSheet, type CharacterSheet } from "@/lib/character";
import { ruWords } from "@/lib/hero-bag";
import { ONLINE_MS, ageMs } from "@/lib/presence";

/** Герой из приложения игрока: прислал полный файл или тему (руками заведённые персонажи их не имеют). */
export const isAppHero = (id: number, s: CharacterSheet) => !!(s.theme || trackerFileId(id));

export type HeroPick = { id: number; name: string; role: string; online: boolean };

/** Листы героев мира, которых ведут игроки в приложении. */
export function appHeroSheets(worldId: number): { id: number; s: CharacterSheet }[] {
  return getDb()
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.worldId, worldId), eq(schema.characters.kind, "pc")))
    .orderBy(asc(schema.characters.name))
    .all()
    .map((r) => ({ id: r.id, s: normalizeSheet(JSON.parse(r.data)) }))
    .filter(({ id, s }) => isAppHero(id, s));
}

/** Герои мира из приложения игрока: кому мастер может дать вещь. */
export function appHeroes(worldId: number): HeroPick[] {
  return appHeroSheets(worldId).map(({ id, s }) => ({ id, name: s.name || "Без имени", role: s.className, online: (ageMs(id) ?? Infinity) < ONLINE_MS }));
}

/** Вкладки героев над страницей «Герои». */
export const partyTabs = (worldId: number) =>
  appHeroSheets(worldId).map(({ id, s }) => ({ id, name: s.name || "Без имени", role: s.className, roleText: ruWords(s.className), hp: s.hpCurrent, hpMax: s.hpMax, ageMs: ageMs(id) }));

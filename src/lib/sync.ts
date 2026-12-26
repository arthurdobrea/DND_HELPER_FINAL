/**
 * Обмен с приложением игрока DnD Tracker: общие помощники для /api/sync/*.
 * Игрок присылает свой лист и опрашивает сервер раз в несколько секунд (HTTP JSON, без WebSocket).
 */
import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { DATA_DIR } from "@/lib/config";
import { getDb, schema } from "@/lib/db";
import { normalizeSheet, type CharacterSheet } from "@/lib/character";
import { CORS_HEADERS } from "@/lib/sync-cors";
import { enemyView, isEnemy, ordered, sideOf, type Battle } from "@/lib/battle";
import { readGifts } from "@/lib/gifts";
import { readCreatureGifts } from "@/lib/creature-gifts";
import { shownHandout } from "@/lib/handouts";
import { heroOrders, isShopOpen } from "@/lib/shop";
import type { WorldMark } from "@/lib/marks";
import { lootCount } from "@/lib/loot-pool";
import { readClock } from "@/lib/world-time";

export { CORS_HEADERS, SYNC_KEY_HEADER, SYNC_CLIENT_HEADER } from "@/lib/sync-cors";

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } });

export const notFound = () => json({ error: "not found" }, 404);
export const badRequest = (error: string) => json({ error }, 400);

/** Герой (PC) по id; NPC мастера через обмен не отдаются и не правятся. */
export function findPc(id: number) {
  return getDb()
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.id, id), eq(schema.characters.kind, "pc")))
    .get();
}

export function pcView(row: { id: number; worldId: number; name: string; data: string; updatedAt: Date }) {
  const { hours, long, short } = readClock(row.worldId);
  const show = shownHandout(row.worldId);
  return {
    id: row.id,
    worldId: row.worldId,
    name: row.name,
    updatedAt: row.updatedAt.getTime(),
    /** id персонажа в приложении игрока из сохранённого файла; null — файла нет. */
    fileId: trackerFileId(row.id),
    sheet: normalizeSheet(JSON.parse(row.data)),
    /** Вещи от мастера, которые приложение ещё не забрало. */
    gifts: readGifts(row.id),
    /** Звери от мастера, которых приложение ещё не забрало. */
    creatures: readCreatureGifts(row.id),
    /** Время в мире, часов с начала кампании: приложение уменьшает сроки хранения вещей на разницу. */
    hours,
    /** Сколько раз партия отдыхала: выросло — приложение отдыхает (длинный) или предлагает отдохнуть (короткий). */
    rests: { long, short },
    /** Картинка, которую мастер показывает сейчас (сама она — /api/sync/show/<id>); at — когда показал. */
    show: show ? { id: show.id, title: show.title, at: show.shownAt!.getTime() } : null,
    /** Магазин открыт для игроков (полка — /api/sync/shop) и заявки этого героя. */
    shop: isShopOpen(row.worldId),
    orders: heroOrders(row.id),
    /** Сколько вещей на делёже (сами они — /api/sync/loot). */
    loot: lootCount(row.worldId),
  };
}

// ---------- Полный файл персонажа DnD Tracker ----------
// Лист мастера хранит не всё (эффекты, заклинания целиком, предметы с зарядами), поэтому рядом с базой лежит
// полный файл персонажа в формате приложения игрока — чтобы игрок мог забрать его обратно на телефон.

const TRACKER_DIR = path.join(DATA_DIR, "tracker");
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const trackerPath = (id: number) => path.join(TRACKER_DIR, `${id}.json`);

/** Похоже ли на файл персонажа DnD Tracker: {schemaVersion, character: {id, …}} не больше 2 МБ. */
export function isTrackerFile(file: unknown): boolean {
  const f = file as { schemaVersion?: unknown; character?: { id?: unknown } } | null;
  return !!f && typeof f === "object" && typeof f.schemaVersion === "number" && typeof f.character?.id === "string" &&
    JSON.stringify(f).length <= MAX_FILE_BYTES;
}

/** Перезаписывает полный файл персонажа. false — файл не тот. */
export function saveTrackerFile(id: number, file: unknown): boolean {
  if (!isTrackerFile(file)) return false;
  const text = JSON.stringify(file);
  fs.mkdirSync(TRACKER_DIR, { recursive: true });
  // Сначала во временный файл, потом переименование: обрыв записи не портит прежний файл.
  const tmp = `${trackerPath(id)}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, trackerPath(id));
  return true;
}

export function readTrackerFile(id: number): string | undefined {
  try {
    return fs.readFileSync(trackerPath(id), "utf8");
  } catch {
    return undefined;
  }
}

// Id берём из файла часто (каждый опрос, список героев): разбираем файл заново, только если он изменился.
const idCache = new Map<number, { stamp: string; id: string | null }>();

export function trackerFileId(id: number): string | null {
  let stamp: string;
  try {
    const st = fs.statSync(trackerPath(id));
    stamp = `${st.mtimeMs}:${st.size}`;
  } catch {
    idCache.delete(id);
    return null;
  }
  const hit = idCache.get(id);
  if (hit?.stamp === stamp) return hit.id;
  let result: string | null = null;
  try {
    const f = JSON.parse(readTrackerFile(id) ?? "") as { character?: { id?: unknown } };
    result = typeof f.character?.id === "string" ? f.character.id : null;
  } catch {
    // Битый файл: id нет.
  }
  idCache.set(id, { stamp, id: result });
  return result;
}

/**
 * Присланные игроком поля поверх сохранённого листа: чего игрок не прислал (предыстория, заметки мастера…),
 * остаётся как было.
 */
export function mergeSheet(existing: unknown, patch: unknown): CharacterSheet {
  const base = normalizeSheet(existing);
  const p = (patch && typeof patch === "object" ? patch : {}) as Partial<CharacterSheet>;
  return normalizeSheet({
    ...base,
    ...p,
    abilities: { ...base.abilities, ...p.abilities },
    saves: { ...base.saves, ...p.saves },
    skills: { ...base.skills, ...p.skills },
    coins: { ...base.coins, ...p.coins },
  });
}

/** Бой для игроков: кто участвует. Ходов и раундов нет: их ведёт мастер за столом. Хиты — только героев; у врагов вместо имени «Цель N» (номер фигурки) и полученный урон. */
export function battleView(b: Battle, updatedAt: Date | null, marks: WorldMark[] = []) {
  return {
    started: b.started,
    updatedAt: updatedAt?.getTime() ?? 0,
    order: ordered(b.combatants).map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      side: sideOf(c),
      init: c.init,
      sheetId: c.sheetId,
      down: c.hp <= 0,
      ...(c.kind === "hero" ? { hp: c.hp, hpMax: c.hpMax } : {}),
      ...(isEnemy(c) ? { ...enemyView(c), marks: marks.filter((m) => m.target === c.id).map(({ hero, name, held }) => ({ hero, name, held })) } : {}),
    })),
  };
}

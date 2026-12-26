/**
 * Время в мире: сколько часов прошло с начала кампании. Мастер отмечает «прошло N дней/часов» на странице «Герои»,
 * приложение игрока видит число в GET /api/sync/characters/<id> (поле hours) и уменьшает сроки хранения вещей на разницу.
 * Файл DATA_DIR/tracker/time-<worldId>.json, без новых таблиц.
 */
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/config";

const file = (worldId: number) => path.join(DATA_DIR, "tracker", `time-${worldId}.json`);

/** long и short — сколько раз партия отдыхала: телефон сравнивает с тем, что видел, и отдыхает, если число выросло. */
export type WorldClock = { hours: number; long: number; short: number };

export function readClock(worldId: number): WorldClock {
  let raw: Partial<WorldClock> = {};
  try {
    raw = JSON.parse(fs.readFileSync(file(worldId), "utf8")) ?? {};
  } catch {
    // Файла ещё нет: всё по нулям.
  }
  const n = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);
  return { hours: n(raw.hours), long: n(raw.long), short: n(raw.short) };
}

function writeClock(worldId: number, c: WorldClock) {
  fs.mkdirSync(path.dirname(file(worldId)), { recursive: true });
  const tmp = `${file(worldId)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(c));
  fs.renameSync(tmp, file(worldId));
}

export const readHours = (worldId: number) => readClock(worldId).hours;

export function addHours(worldId: number, n: number): number {
  const c = readClock(worldId);
  writeClock(worldId, { ...c, hours: c.hours + n });
  return c.hours + n;
}

export type RestKind = "long" | "short";
/** Отдых партии: длинный — 8 часов в мире, короткий — 1. */
export function addRest(worldId: number, kind: RestKind) {
  const c = readClock(worldId);
  writeClock(worldId, { ...c, hours: c.hours + (kind === "long" ? 8 : 1), [kind]: c[kind] + 1 });
}

/** «2 дн. 5 ч», «5 ч», «0 ч». */
export const hoursText = (h: number) => (h < 24 ? `${h} ч` : h % 24 === 0 ? `${h / 24} дн.` : `${Math.floor(h / 24)} дн. ${h % 24} ч`);

/**
 * Время в мире: сколько часов прошло с начала кампании. Мастер отмечает «прошло N дней/часов» на странице «Герои»,
 * приложение игрока видит число в GET /api/sync/characters/<id> (поле hours) и уменьшает сроки хранения вещей на разницу.
 * Файл DATA_DIR/tracker/time-<worldId>.json, без новых таблиц.
 */
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/config";

const file = (worldId: number) => path.join(DATA_DIR, "tracker", `time-${worldId}.json`);

export function readHours(worldId: number): number {
  try {
    const h = JSON.parse(fs.readFileSync(file(worldId), "utf8")).hours;
    return Number.isInteger(h) && h >= 0 ? h : 0;
  } catch {
    return 0;
  }
}

export function addHours(worldId: number, n: number): number {
  const hours = readHours(worldId) + n;
  fs.mkdirSync(path.dirname(file(worldId)), { recursive: true });
  const tmp = `${file(worldId)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ hours }));
  fs.renameSync(tmp, file(worldId));
  return hours;
}

/** «2 дн. 5 ч», «5 ч», «0 ч». */
export const hoursText = (h: number) => (h < 24 ? `${h} ч` : h % 24 === 0 ? `${h / 24} дн.` : `${Math.floor(h / 24)} дн. ${h % 24} ч`);

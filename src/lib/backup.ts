/**
 * Копии данных: база и файлы героев в DATA_DIR/backups/<время>/. Делаются при запуске сервера, раз в сутки, перед удалением
 * мира и по кнопке; хранятся последние KEEP. Карты, книги и картинки не копируются (они большие): удалённый файл
 * уходит в backups/files и лежит там, пока жива хоть одна копия, где он ещё нужен.
 */
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DATA_DIR, DB_PATH, HANDOUT_DIR, MAP_DIR, PDF_DIR } from "@/lib/config";
import { closeDb, getDb, schema } from "@/lib/db";

export const KEEP = 10;
const DIR = path.join(DATA_DIR, "backups");
const FILES = path.join(DIR, "files");
const TRACKER = path.join(DATA_DIR, "tracker");
const REPAIRED = path.join(DIR, "repaired.json");
const NAME = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/;
const DAY = 24 * 3600 * 1000;

export type Backup = { name: string; at: number; reason: string; bytes: number };

const toName = (d: Date) => d.toISOString().replace(/[:.]/g, "-");
const toTime = (name: string) => Date.parse(name.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z$/, "T$1:$2:$3.$4Z"));
const names = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((n) => NAME.test(n) && fs.existsSync(path.join(DIR, n, "app.db"))).sort().reverse() : []);

/** Копии, новые сверху. */
export function listBackups(): Backup[] {
  return names().map((name) => {
    let reason = "";
    try {
      reason = String(JSON.parse(fs.readFileSync(path.join(DIR, name, "meta.json"), "utf8")).reason ?? "");
    } catch {
      // Без пометки копия всё равно годится.
    }
    return { name, at: toTime(name), reason, bytes: fs.statSync(path.join(DIR, name, "app.db")).size };
  });
}

/** Файлы героев и часы миров. Очереди подарков не копируем: вернувшись, они выдали бы игрокам те же вещи ещё раз. */
const trackerFiles = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^(\d+|time-\d+)\.json$/.test(f)).sort() : []);

const sameFile = (a: string, b: string) => fs.existsSync(a) && fs.existsSync(b) && fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));
function sameBackup(a: string, b: string): boolean {
  const [x, y] = [trackerFiles(path.join(a, "tracker")), trackerFiles(path.join(b, "tracker"))];
  return x.join() === y.join() && sameFile(path.join(a, "app.db"), path.join(b, "app.db")) && x.every((f) => sameFile(path.join(a, "tracker", f), path.join(b, "tracker", f)));
}

/**
 * Новая копия; возвращает её имя. С прошлой копии ничего не изменилось — новая не нужна (иначе десять перезапусков подряд
 * вытеснили бы все старые). keep — копия, которую сейчас нельзя убирать.
 */
export function makeBackup(reason: string, keep?: string): string {
  const [last] = names();
  // Имя — время; второй раз в ту же миллисекунду — следующая.
  const name = toName(new Date(Math.max(Date.now(), last ? toTime(last) + 1 : 0)));
  const tmp = path.join(DIR, `${name}.tmp`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmp, "tracker"), { recursive: true });
  try {
    getDb().$client.prepare("VACUUM INTO ?").run(path.join(tmp, "app.db"));
    for (const f of trackerFiles(TRACKER)) fs.copyFileSync(path.join(TRACKER, f), path.join(tmp, "tracker", f));
    fs.writeFileSync(path.join(tmp, "meta.json"), JSON.stringify({ reason }));
    if (last && sameBackup(tmp, path.join(DIR, last))) return last;
    fs.renameSync(tmp, path.join(DIR, name));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  for (const old of names().slice(KEEP)) if (old !== keep) fs.rmSync(path.join(DIR, old), { recursive: true, force: true });
  prune();
  return name;
}

/** Копия, которая не должна мешать основному делу: не вышла — только запись в журнал сервера. */
export function tryBackup(reason: string) {
  try {
    makeBackup(reason);
  } catch (e) {
    console.error("[backup] копия не сделана:", e instanceof Error ? e.message : e);
  }
}

/** Удалённые файлы старше самой старой копии уже никому не нужны. */
function prune() {
  const oldest = names().at(-1);
  if (!oldest || !fs.existsSync(FILES)) return;
  for (const f of fs.readdirSync(FILES)) {
    const p = path.join(FILES, f);
    if (fs.statSync(p).mtimeMs < toTime(oldest)) fs.rmSync(p, { force: true });
  }
}

/** Удалить файл карты, книги или картинки так, чтобы его могла вернуть копия. */
export function discardFile(file: string) {
  if (!fs.existsSync(file)) return;
  fs.mkdirSync(FILES, { recursive: true });
  const to = path.join(FILES, path.basename(file));
  fs.renameSync(file, to);
  fs.utimesSync(to, new Date(), new Date()); // время удаления: по нему prune решает, нужен ли файл
}

/** Файлы, на которые ссылается база, но которых уже нет на месте, — вернуть из удалённых. */
function returnFiles() {
  const db = getDb();
  const need = [
    ...db.select({ f: schema.maps.fileName }).from(schema.maps).all().map((r) => path.join(MAP_DIR, path.basename(r.f))),
    ...db.select({ f: schema.mapPins.photo }).from(schema.mapPins).all().flatMap((r) => (r.f ? [path.join(MAP_DIR, "pins", path.basename(r.f))] : [])),
    ...db.select({ f: schema.books.fileName }).from(schema.books).all().map((r) => path.join(PDF_DIR, path.basename(r.f))),
    ...db.select({ f: schema.handouts.file }).from(schema.handouts).all().map((r) => path.join(HANDOUT_DIR, path.basename(r.f))),
  ];
  for (const to of need) {
    const from = path.join(FILES, path.basename(to));
    if (fs.existsSync(to) || !fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
  }
}

function putDb(name: string) {
  const tmp = `${DB_PATH}.tmp`;
  fs.copyFileSync(path.join(DIR, name, "app.db"), tmp);
  for (const ext of ["-wal", "-shm"]) fs.rmSync(`${DB_PATH}${ext}`, { force: true });
  fs.renameSync(tmp, DB_PATH);
}

/** Вернуть данные из копии. То, что было до этого, сначала само уходит в копию. false — такой копии нет. */
export function restoreBackup(name: string): boolean {
  if (!names().includes(name)) return false;
  makeBackup("Перед восстановлением", name);
  closeDb();
  putDb(name);
  const from = path.join(DIR, name, "tracker");
  fs.mkdirSync(TRACKER, { recursive: true });
  for (const f of trackerFiles(from)) fs.copyFileSync(path.join(from, f), path.join(TRACKER, f));
  // Герои, появившиеся после копии, исчезли из базы, а их номера достанутся новым: чужих файлов и подарков у тех быть не должно.
  const alive = new Set(getDb().select({ id: schema.characters.id }).from(schema.characters).all().map((r) => r.id));
  for (const f of fs.readdirSync(TRACKER)) {
    const id = /^(?:gifts-|creatures-)?(\d+)\.json$/.exec(f)?.[1];
    if (id && !alive.has(Number(id))) fs.rmSync(path.join(TRACKER, f), { force: true });
  }
  returnFiles();
  return true;
}

/** Базу нельзя прочитать именно потому, что файл испорчен (а не занят или недоступен). */
function broken(): boolean {
  if (!fs.existsSync(DB_PATH)) return false;
  let db: Database.Database | undefined;
  try {
    db = new Database(DB_PATH);
    return db.pragma("quick_check(1)", { simple: true }) !== "ok";
  } catch (e) {
    return /^SQLITE_(CORRUPT|NOTADB)/.test((e as { code?: string }).code ?? "");
  } finally {
    db?.close();
  }
}

/** Файл базы испорчен — откладываем его в сторону и берём последнюю копию. Нет копий — ничего не трогаем. */
export function repairIfBroken(): boolean {
  const [last] = names();
  if (!last || !broken()) return false;
  console.error(`[backup] база повреждена, беру копию ${last}`);
  fs.renameSync(DB_PATH, `${DB_PATH}.broken-${toName(new Date())}`);
  putDb(last);
  fs.writeFileSync(REPAIRED, JSON.stringify({ from: toTime(last) }));
  return true;
}

/** База чинилась сама: время копии, из которой она взята; null — не чинилась или мастер уже прочёл. */
export function repairedFrom(): number | null {
  try {
    return Number(JSON.parse(fs.readFileSync(REPAIRED, "utf8")).from) || null;
  } catch {
    return null;
  }
}
export const forgetRepair = () => fs.rmSync(REPAIRED, { force: true });

/** При запуске сервера: починить базу, если нужно, сделать копию и дальше повторять раз в сутки. */
export function startBackups() {
  const g = globalThis as unknown as { __dndBackups?: boolean };
  if (g.__dndBackups) return; // dev-сервер вызывает register повторно
  g.__dndBackups = true;
  try {
    repairIfBroken();
  } catch (e) {
    console.error("[backup]", e instanceof Error ? e.message : e);
  }
  tryBackup("Запуск сервера");
  setInterval(() => tryBackup("Раз в сутки"), DAY).unref();
}

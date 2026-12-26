import fs from "node:fs";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { DATA_DIR, DB_PATH, MAP_DIR, PDF_DIR } from "@/lib/config";
import * as schema from "./schema";

type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

// Схема создаётся при старте — отдельный шаг миграций не нужен.
const INIT_SQL = `
CREATE TABLE IF NOT EXISTS worlds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  opened_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS world_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  grp TEXT NOT NULL DEFAULT '',
  ref TEXT NOT NULL DEFAULT '',
  book_id INTEGER REFERENCES books(id) ON DELETE CASCADE,
  page INTEGER,
  title TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  data TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS world_entries_world_idx ON world_entries(world_id, kind);
CREATE UNIQUE INDEX IF NOT EXISTS world_entries_ref_uq ON world_entries(world_id, kind, ref) WHERE kind != 'page';
CREATE TABLE IF NOT EXISTS world_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS world_categories_world_idx ON world_categories(world_id);
CREATE TABLE IF NOT EXISTS characters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'pc',
  monster_key TEXT,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS characters_world_idx ON characters(world_id);
CREATE TABLE IF NOT EXISTS story_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  character_id INTEGER REFERENCES characters(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  trigger TEXT NOT NULL DEFAULT '',
  boon TEXT NOT NULL DEFAULT '',
  boon_given INTEGER NOT NULL DEFAULT 0,
  told INTEGER NOT NULL DEFAULT 0,
  told_at INTEGER,
  reaction TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_notes_world_idx ON story_notes(world_id, character_id);
CREATE TABLE IF NOT EXISTS encounter_presets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  groups TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS encounter_presets_world_idx ON encounter_presets(world_id);
CREATE TABLE IF NOT EXISTS battles (
  world_id INTEGER PRIMARY KEY REFERENCES worlds(id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  price REAL,
  qty INTEGER,
  locked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (world_id, item_key)
);
CREATE TABLE IF NOT EXISTS maps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  page INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS maps_world_idx ON maps(world_id);
CREATE TABLE IF NOT EXISTS map_pins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  map_id INTEGER NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
  x REAL NOT NULL,
  y REAL NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#ef4444',
  photo TEXT,
  entity_id INTEGER REFERENCES book_entities(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS map_pins_map_idx ON map_pins(map_id);
CREATE TABLE IF NOT EXISTS map_pin_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pin_id INTEGER NOT NULL REFERENCES map_pins(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS map_pin_notes_pin_idx ON map_pin_notes(pin_id);
CREATE TABLE IF NOT EXISTS map_pin_bookmarks (
  pin_id INTEGER NOT NULL REFERENCES map_pins(id) ON DELETE CASCADE,
  entry_id INTEGER NOT NULL REFERENCES world_entries(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (pin_id, entry_id)
);
CREATE INDEX IF NOT EXISTS map_pin_bookmarks_entry_idx ON map_pin_bookmarks(entry_id);
CREATE TABLE IF NOT EXISTS book_entities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  pages TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  UNIQUE (book_id, kind, key)
);
CREATE TABLE IF NOT EXISTS book_parse_chunks (
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  start_page INTEGER NOT NULL,
  end_page INTEGER NOT NULL,
  found INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (book_id, start_page)
);
CREATE TABLE IF NOT EXISTS story_locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planned',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_locations_world_idx ON story_locations(world_id);
CREATE TABLE IF NOT EXISTS custom_monsters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  draft TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS custom_monsters_world_idx ON custom_monsters(world_id);
CREATE TABLE IF NOT EXISTS fishing_stash (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  tier TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fishing_stash_world_idx ON fishing_stash(world_id);
CREATE TABLE IF NOT EXISTS ai_creations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  starred INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_creations_world_idx ON ai_creations(world_id);
CREATE TABLE IF NOT EXISTS story_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location_id INTEGER NOT NULL REFERENCES story_locations(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  session TEXT NOT NULL DEFAULT '',
  happened INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_events_location_idx ON story_events(location_id);
CREATE TABLE IF NOT EXISTS story_location_characters (
  location_id INTEGER NOT NULL REFERENCES story_locations(id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  PRIMARY KEY (location_id, character_id)
);
CREATE INDEX IF NOT EXISTS story_location_characters_char_idx ON story_location_characters(character_id);
CREATE TABLE IF NOT EXISTS story_event_characters (
  event_id INTEGER NOT NULL REFERENCES story_events(id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, character_id)
);
CREATE INDEX IF NOT EXISTS story_event_characters_char_idx ON story_event_characters(character_id);
CREATE TABLE IF NOT EXISTS translations_ru (
  hash TEXT PRIMARY KEY,
  src TEXT NOT NULL,
  ru TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS handouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  file TEXT NOT NULL,
  src TEXT NOT NULL DEFAULT '',
  shown_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS handouts_world_idx ON handouts(world_id);
CREATE TABLE IF NOT EXISTS loot_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  gift TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS loot_items_world_idx ON loot_items(world_id);
CREATE TABLE IF NOT EXISTS loot_coins (
  world_id INTEGER PRIMARY KEY REFERENCES worlds(id) ON DELETE CASCADE,
  cp INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS loot_wants (
  item_id INTEGER NOT NULL REFERENCES loot_items(id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, character_id)
);
CREATE TABLE IF NOT EXISTS hero_marks (
  character_id INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  marks TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  goal TEXT NOT NULL DEFAULT '',
  giver TEXT NOT NULL DEFAULT '',
  reward TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quests_world_idx ON quests(world_id);
CREATE TABLE IF NOT EXISTS factions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '',
  attitude INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS factions_world_idx ON factions(world_id);
CREATE TABLE IF NOT EXISTS threats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  world_id INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT '',
  due INTEGER NOT NULL,
  closed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS threats_world_idx ON threats(world_id);
CREATE TABLE IF NOT EXISTS shop_open (
  world_id INTEGER PRIMARY KEY REFERENCES worlds(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS shop_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  shop_item_id INTEGER NOT NULL REFERENCES shop_items(id) ON DELETE CASCADE,
  qty INTEGER NOT NULL,
  declined INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (character_id, shop_item_id)
);
CREATE TABLE IF NOT EXISTS catalog (
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (kind, key)
);
CREATE TABLE IF NOT EXISTS catalog_meta (
  kind TEXT PRIMARY KEY,
  synced_at INTEGER NOT NULL,
  count INTEGER NOT NULL
);
`;

/** Копия базы рядом с ней перед миграцией, которая меняет существующие данные. */
function backupDb(sqlite: Database.Database, suffix: string) {
  sqlite.pragma("wal_checkpoint(TRUNCATE)");
  fs.copyFileSync(DB_PATH, `${DB_PATH}.backup-${suffix}`);
}

function migrate(sqlite: Database.Database) {
  const version = sqlite.pragma("user_version", { simple: true }) as number;
  if (version < 1) migrateToV1(sqlite);
  if (version < 2) migrateToV2(sqlite);
  if (version < 3) migrateToV3(sqlite);
  if (version < 4) migrateToV4(sqlite);
  if (version < 5) migrateToV5(sqlite);
  if (version < 6) migrateToV6(sqlite);
  if (version < 7) migrateToV7(sqlite);
}

/** v6 → v7: пин карты может ссылаться на найденного парсером персонажа/предмет (entity_id) — только добавление столбца. */
function migrateToV7(sqlite: Database.Database) {
  const columns = sqlite.prepare("PRAGMA table_info(map_pins)").all() as { name: string }[];
  sqlite.transaction(() => {
    if (!columns.some((c) => c.name === "entity_id")) sqlite.exec("ALTER TABLE map_pins ADD COLUMN entity_id INTEGER REFERENCES book_entities(id) ON DELETE SET NULL");
    sqlite.pragma("user_version = 7");
  })();
}

/** v5 → v6: у пинов карт появилось фото (photo) — только добавление столбца, данные не меняются. */
function migrateToV6(sqlite: Database.Database) {
  const columns = sqlite.prepare("PRAGMA table_info(map_pins)").all() as { name: string }[];
  sqlite.transaction(() => {
    if (!columns.some((c) => c.name === "photo")) sqlite.exec("ALTER TABLE map_pins ADD COLUMN photo TEXT");
    sqlite.pragma("user_version = 6");
  })();
}

/** v4 → v5: у персонажей появился вид (pc / npc) и ключ монстра-основы — только добавление столбцов. */
function migrateToV5(sqlite: Database.Database) {
  const columns = sqlite.prepare("PRAGMA table_info(characters)").all() as { name: string }[];
  sqlite.transaction(() => {
    if (!columns.some((c) => c.name === "kind")) sqlite.exec("ALTER TABLE characters ADD COLUMN kind TEXT NOT NULL DEFAULT 'pc'");
    if (!columns.some((c) => c.name === "monster_key")) sqlite.exec("ALTER TABLE characters ADD COLUMN monster_key TEXT");
    sqlite.pragma("user_version = 5");
  })();
}

/** v3 → v4: у вещей магазина появился замок (locked) — только добавление столбца, данные не меняются. */
function migrateToV4(sqlite: Database.Database) {
  const columns = sqlite.prepare("PRAGMA table_info(shop_items)").all() as { name: string }[];
  sqlite.transaction(() => {
    if (!columns.some((c) => c.name === "locked")) sqlite.exec("ALTER TABLE shop_items ADD COLUMN locked INTEGER NOT NULL DEFAULT 0");
    sqlite.pragma("user_version = 4");
  })();
}

/**
 * v2 → v3: появились категории «Монстры» и «Карты». Монстры, которые в v2 автоматически попали в NPC,
 * переезжают в «Монстры» (положить закладку в любую категорию можно в один клик).
 * Перед миграцией (если есть что менять) делается копия базы: app.db.backup-v2.
 */
function migrateToV3(sqlite: Database.Database) {
  const toMove = (sqlite.prepare("SELECT count(*) AS c FROM world_entries WHERE kind = 'monster' AND grp = 'npc'").get() as { c: number }).c;
  if (toMove > 0) backupDb(sqlite, "v2");
  sqlite.transaction(() => {
    sqlite.exec("UPDATE world_entries SET grp = 'monster' WHERE kind = 'monster' AND grp = 'npc'");
    sqlite.pragma("user_version = 3");
  })();
}

/**
 * v1 → v2: у закладок мира появилась группа (локация / NPC / артефакт).
 * Существующим закладкам: монстры → NPC, предметы → артефакты, остальные — «Прочее».
 * Перед миграцией (если закладки есть) делается копия базы: app.db.backup-v1.
 */
function migrateToV2(sqlite: Database.Database) {
  const columns = sqlite.prepare("PRAGMA table_info(world_entries)").all() as { name: string }[];
  const hasGroup = columns.some((c) => c.name === "grp");
  const entries = (sqlite.prepare("SELECT count(*) AS c FROM world_entries").get() as { c: number }).c;
  if (!hasGroup && entries > 0) backupDb(sqlite, "v1");

  sqlite.transaction(() => {
    if (!hasGroup) sqlite.exec("ALTER TABLE world_entries ADD COLUMN grp TEXT NOT NULL DEFAULT ''");
    // Выполняется один раз (по user_version), поэтому позже выбранные вручную группы не затрутся.
    sqlite.exec("UPDATE world_entries SET grp = 'npc' WHERE kind = 'monster' AND grp = ''");
    sqlite.exec("UPDATE world_entries SET grp = 'artifact' WHERE kind = 'item' AND grp = ''");
    sqlite.pragma("user_version = 2");
  })();
}

/**
 * v0 → v1: избранные монстры (favorites), закреплённые заклинания/предметы (pins)
 * и закладки книг (bookmarks) переезжают в world_entries мира «Мой мир».
 * Перед миграцией делается копия базы рядом: app.db.backup-v0.
 */
function migrateToV1(sqlite: Database.Database) {
  const hasTable = (name: string) =>
    !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  const legacy = ["favorites", "pins", "bookmarks"].filter(hasTable);
  const legacyRows = legacy.reduce(
    (n, t) => n + (sqlite.prepare(`SELECT count(*) AS c FROM ${t}`).get() as { c: number }).c,
    0,
  );

  if (legacyRows > 0) backupDb(sqlite, "v0");

  sqlite.transaction(() => {
    if (legacyRows > 0) {
      const now = Math.floor(Date.now() / 1000);
      const worldId = sqlite
        .prepare("INSERT INTO worlds (name, description, created_at, opened_at) VALUES (?, ?, ?, ?)")
        .run("Мой мир", "Закладки, созданные до появления миров", now, now).lastInsertRowid;

      if (legacy.includes("favorites")) {
        sqlite
          .prepare(
            `INSERT INTO world_entries (world_id, kind, ref, title, notes, data, created_at)
             SELECT ?, 'monster', slug, name, notes, data, created_at FROM favorites`,
          )
          .run(worldId);
      }
      if (legacy.includes("pins")) {
        sqlite
          .prepare(
            `INSERT INTO world_entries (world_id, kind, ref, title, notes, data, created_at)
             SELECT ?, CASE kind WHEN 'spells' THEN 'spell' ELSE 'item' END, key, name, notes, data, created_at FROM pins`,
          )
          .run(worldId);
      }
      if (legacy.includes("bookmarks")) {
        sqlite
          .prepare(
            `INSERT INTO world_entries (world_id, kind, book_id, page, title, tags, created_at)
             SELECT ?, 'page', book_id, page, title, tags, created_at FROM bookmarks`,
          )
          .run(worldId);
      }
    }
    for (const t of legacy) sqlite.exec(`DROP TABLE ${t}`);
    sqlite.pragma("user_version = 1");
  })();
}

function openSqlite(): Database.Database {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(PDF_DIR, { recursive: true });
  fs.mkdirSync(MAP_DIR, { recursive: true });
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return sqlite;
}

// Один экземпляр на процесс (и переживает HMR в dev).
const globalForDb = globalThis as unknown as { __dndDb?: Db; __dndSqlite?: Database.Database; __dndSchema?: string };

export function getDb(): Db {
  if (!globalForDb.__dndSqlite || !globalForDb.__dndDb) {
    globalForDb.__dndSqlite = openSqlite();
    globalForDb.__dndDb = drizzle(globalForDb.__dndSqlite, { schema });
  }
  // Схема применяется при первом подключении и заново, если её SQL поменялся
  // (в dev код обновляется без перезапуска процесса).
  if (globalForDb.__dndSchema !== INIT_SQL) {
    globalForDb.__dndSqlite.exec(INIT_SQL);
    migrate(globalForDb.__dndSqlite);
    globalForDb.__dndSchema = INIT_SQL;
  }
  return globalForDb.__dndDb;
}

/** Закрыть базу, чтобы подменить её файл (восстановление копии). Следующий getDb откроет новую. */
export function closeDb() {
  globalForDb.__dndSqlite?.close();
  globalForDb.__dndSqlite = globalForDb.__dndDb = globalForDb.__dndSchema = undefined;
}

export { schema };

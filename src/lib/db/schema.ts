import { sqliteTable, integer, text, real, primaryKey, unique } from "drizzle-orm/sqlite-core";

/** Мир (кампания): у каждого свой набор закладок. */
export const worlds = sqliteTable("worlds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  openedAt: integer("opened_at", { mode: "timestamp" }).notNull(),
});

/** PDF-книги — общая библиотека для всех миров. */
export const books = sqliteTable("books", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  fileName: text("file_name").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const ENTRY_KINDS = ["page", "spell", "item", "monster", "hero"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** Встроенные категории закладок; пустая строка — без категории. См. lib/groups.ts. */
export type BuiltinGroup = "monster" | "npc" | "artifact" | "location" | "map" | "";
/** Категория закладки: встроенная или своя (ключ `c<id>` строки world_categories). */
export type EntryGroup = BuiltinGroup | `c${number}`;

/** Свои категории закладок мира: название, цвет (hex из палитры) и значок (ключ из lib/groups.ts). */
export const worldCategories = sqliteTable("world_categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color").notNull(),
  icon: text("icon").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/**
 * Закладка мира: страница книги, заклинание, предмет или монстр.
 * Для заклинаний/предметов/монстров в data лежит копия записи — работает офлайн
 * и переживает обновление каталога.
 */
export const worldEntries = sqliteTable("world_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  kind: text("kind").$type<EntryKind>().notNull(),
  grp: text("grp").$type<EntryGroup>().notNull().default(""),
  /** Ключ в каталоге (spell/item) или slug монстра; для страниц — пусто. */
  ref: text("ref").notNull().default(""),
  bookId: integer("book_id").references(() => books.id, { onDelete: "cascade" }),
  page: integer("page"),
  title: text("title").notNull(),
  tags: text("tags").notNull().default(""),
  notes: text("notes").notNull().default(""),
  data: text("data"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Персонажи игроков мира. Лист целиком — JSON (см. lib/character.ts). */
export const characters = sqliteTable("characters", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** pc — герой игрока (партия), npc — персонаж мастера, собранный из существа бестиария. */
  kind: text("kind").$type<"pc" | "npc">().notNull().default("pc"),
  /** Для NPC: ключ существа из каталога монстров, на котором он основан. */
  monsterKey: text("monster_key"),
  data: text("data").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

/**
 * Магазин артефактов мира: вещи из общего каталога предметов.
 * price — в золотых (null — не указана), qty — остаток на складе (null — без ограничений).
 * data — копия записи каталога, чтобы магазин переживал обновление каталога.
 */
export const shopItems = sqliteTable(
  "shop_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    worldId: integer("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    name: text("name").notNull(),
    data: text("data").notNull(),
    price: real("price"),
    qty: integer("qty"),
    /** 🔒 Закреплено: рандомайзер лута не заменяет эту вещь. */
    locked: integer("locked", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [unique().on(t.worldId, t.itemKey)],
);

/** Магазин мира открыт для игроков: есть строка — товары видны на телефонах. */
export const shopOpen = sqliteTable("shop_open", {
  worldId: integer("world_id")
    .primaryKey()
    .references(() => worlds.id, { onDelete: "cascade" }),
});

/** Игрок просит купить вещь. Мастер продал — строка удаляется, отказал — declined, пока игрок не попросит снова. */
export const shopOrders = sqliteTable(
  "shop_orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    characterId: integer("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    shopItemId: integer("shop_item_id")
      .notNull()
      .references(() => shopItems.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    declined: integer("declined", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [unique().on(t.characterId, t.shopItemId)],
);

/** Картинки для игроков (портрет, письмо, карта). shownAt — показана сейчас и с какого момента; в мире такая одна. */
export const handouts = sqliteTable("handouts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  /** Имя файла в data/handouts/. */
  file: text("file").notNull(),
  /** Откуда взята: "map:12", "pin:7"; пусто — загружена. Повторный показ той же карты не плодит копии. */
  src: text("src").notNull().default(""),
  shownAt: integer("shown_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Добыча, выложенная игрокам на делёж. gift — вещь, готовая уйти герою (Gift без id). */
export const lootItems = sqliteTable("loot_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  gift: text("gift").notNull(),
});

/** Неподелённые монеты мира, в медных. */
export const lootCoins = sqliteTable("loot_coins", {
  worldId: integer("world_id")
    .primaryKey()
    .references(() => worlds.id, { onDelete: "cascade" }),
  cp: integer("cp").notNull(),
});

/** Кто из героев просит вещь из добычи. */
export const lootWants = sqliteTable(
  "loot_wants",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => lootItems.id, { onDelete: "cascade" }),
    characterId: integer("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.characterId] })],
);

/** Что герой навесил на врагов в текущем бою (HeroMark[]): присылает приложение игрока. */
export const heroMarks = sqliteTable("hero_marks", {
  characterId: integer("character_id")
    .primaryKey()
    .references(() => characters.id, { onDelete: "cascade" }),
  marks: text("marks").notNull(),
});

export const QUEST_STATUSES = ["offered", "active", "done", "failed"] as const;
export type QuestStatus = (typeof QUEST_STATUSES)[number];

/** Квесты партии: что сделать, кто дал, что обещано. */
export const quests = sqliteTable("quests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  goal: text("goal").notNull().default(""),
  giver: text("giver").notNull().default(""),
  reward: text("reward").notNull().default(""),
  status: text("status").$type<QuestStatus>().notNull().default("active"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Фракции и отношение к партии: от −3 (враги) до 3 (союзники). */
export const factions = sqliteTable("factions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  about: text("about").notNull().default(""),
  attitude: integer("attitude").notNull().default(0),
  /** Почему так относятся. */
  reason: text("reason").notNull().default(""),
});

/** Угрозы со сроком. due — час мира (см. lib/world-time.ts), когда это случится. closed — предотвращено или уже сыграно. */
export const threats = sqliteTable("threats", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  /** Что случится, если не успеть. */
  outcome: text("outcome").notNull().default(""),
  due: integer("due").notNull(),
  closed: integer("closed", { mode: "boolean" }).notNull().default(false),
});

export const STORY_KINDS = ["hook", "backstory", "deity", "boon"] as const;
export type StoryKind = (typeof STORY_KINDS)[number];

/**
 * Сюжетные заметки мастера: зацепки из предыстории, факты, послания божества/покровителя, награды и бафы.
 * characterId = null — для всей партии. Рассказано / баф выдан — отметки мастера по ходу кампании.
 */
export const storyNotes = sqliteTable("story_notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  characterId: integer("character_id").references(() => characters.id, { onDelete: "cascade" }),
  kind: text("kind").$type<StoryKind>().notNull(),
  title: text("title").notNull(),
  /** Что сказать / рассказать игроку. */
  body: text("body").notNull().default(""),
  /** Божество (для послания) или с чем связано (NPC, место). */
  subject: text("subject").notNull().default(""),
  /** Когда рассказать: условие, момент, место. */
  trigger: text("trigger").notNull().default(""),
  /** Баф или награда: механика. */
  boon: text("boon").notNull().default(""),
  boonGiven: integer("boon_given", { mode: "boolean" }).notNull().default(false),
  told: integer("told", { mode: "boolean" }).notNull().default(false),
  toldAt: integer("told_at", { mode: "timestamp" }),
  /** Что ответил / как отреагировал игрок — пишется после рассказа. */
  reaction: text("reaction").notNull().default(""),
  pinned: integer("pinned", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Сохранённые наборы монстров для будущих столкновений. groups — JSON [{key, name, count}]. */
export const encounterPresets = sqliteTable("encounter_presets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  groups: text("groups").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Текущий бой мира (трекер инициативы): состояние целиком лежит JSON-ом, один бой на мир. См. lib/battle.ts. */
export const battles = sqliteTable("battles", {
  worldId: integer("world_id")
    .primaryKey()
    .references(() => worlds.id, { onDelete: "cascade" }),
  state: text("state").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

/** Локальная копия каталогов Open5e (заклинания, предметы) — фильтрация идёт по ней. */
export const catalog = sqliteTable(
  "catalog",
  {
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    data: text("data").notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.key] })],
);

export const catalogMeta = sqliteTable("catalog_meta", {
  kind: text("kind").primaryKey(),
  syncedAt: integer("synced_at", { mode: "timestamp" }).notNull(),
  count: integer("count").notNull(),
});

/**
 * Кэш автоперевода «английский текст → русский». Ключ — sha256 исходного текста:
 * одинаковые тексты (например, «A battleaxe.» у десятков предметов) переводятся один раз.
 */
export const translationsRu = sqliteTable("translations_ru", {
  hash: text("hash").primaryKey(),
  src: text("src").notNull(),
  ru: text("ru").notNull(),
  model: text("model").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Карты мира: изображение (jpg/png/webp) или PDF; файл лежит в data/maps. page — какая страница PDF показывается. */
export const maps = sqliteTable("maps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  kind: text("kind").$type<"image" | "pdf">().notNull(),
  fileName: text("file_name").notNull(),
  mime: text("mime").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  page: integer("page").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Пин на карте. x и y — доли ширины и высоты карты (0…1), поэтому не зависят от масштаба. */
export const mapPins = sqliteTable("map_pins", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mapId: integer("map_id")
    .notNull()
    .references(() => maps.id, { onDelete: "cascade" }),
  x: real("x").notNull(),
  y: real("y").notNull(),
  title: text("title").notNull().default(""),
  color: text("color").notNull().default("#ef4444"),
  /** Имя файла маленького фото пина (data/maps/pins/); null — без фото. */
  photo: text("photo"),
  /** Откуда пин: персонаж или предмет, найденный парсером в книге (book_entities); null — пин поставлен вручную. */
  entityId: integer("entity_id").references(() => bookEntities.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Подробности пина: у каждого пина сколько угодно записей (сюжет, секреты, NPC, ловушки…). */
export const mapPinNotes = sqliteTable("map_pin_notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pinId: integer("pin_id")
    .notNull()
    .references(() => mapPins.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Закладки книг (страницы PDF из world_entries), прикреплённые к пину карты. */
export const mapPinBookmarks = sqliteTable(
  "map_pin_bookmarks",
  {
    pinId: integer("pin_id")
      .notNull()
      .references(() => mapPins.id, { onDelete: "cascade" }),
    entryId: integer("entry_id")
      .notNull()
      .references(() => worldEntries.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.pinId, t.entryId] })],
);

/**
 * Результаты парсера книг: найденные в тексте персонажи и предметы. Относятся к книге (общей для всех миров).
 * key — нормализованное имя (для склейки одного и того же героя из разных страниц), data — JSON (см. lib/parser.ts),
 * pages — JSON-массив номеров страниц, где сущность встретилась.
 */
export const bookEntities = sqliteTable(
  "book_entities",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"character" | "item">().notNull(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    data: text("data").notNull(),
    pages: text("pages").notNull().default("[]"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [unique().on(t.bookId, t.kind, t.key)],
);

/** Какие окна страниц книги уже разобраны (для докачки после остановки или ошибки). */
export const bookParseChunks = sqliteTable(
  "book_parse_chunks",
  {
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    startPage: integer("start_page").notNull(),
    endPage: integer("end_page").notNull(),
    found: integer("found").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.bookId, t.startPage] })],
);

export type BookEntityRow = typeof bookEntities.$inferSelect;

/** Локации сюжета: места, куда идёт партия. Внутри — события (что там происходит) и персонажи (кто там находится). */
export const storyLocations = sqliteTable("story_locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** Описание места: что видят герои, атмосфера, общая канва. */
  summary: text("summary").notNull().default(""),
  /** planned — планируется, current — партия сейчас здесь, visited — посещена. */
  status: text("status").$type<"planned" | "current" | "visited">().notNull().default("planned"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** События локации: заготовки к сессии и записи о том, что произошло. */
export const storyEvents = sqliteTable("story_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  locationId: integer("location_id")
    .notNull()
    .references(() => storyLocations.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  /** Метка сессии, например «Сессия 5» (необязательно). */
  session: text("session").notNull().default(""),
  happened: integer("happened", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Кто находится в локации (герои и NPC мира). */
export const storyLocationCharacters = sqliteTable(
  "story_location_characters",
  {
    locationId: integer("location_id")
      .notNull()
      .references(() => storyLocations.id, { onDelete: "cascade" }),
    characterId: integer("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.locationId, t.characterId] })],
);

/** Кто участвует в событии. */
export const storyEventCharacters = sqliteTable(
  "story_event_characters",
  {
    eventId: integer("event_id")
      .notNull()
      .references(() => storyEvents.id, { onDelete: "cascade" }),
    characterId: integer("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.characterId] })],
);

export type World = typeof worlds.$inferSelect;
export type MapRow = typeof maps.$inferSelect;
export type MapPin = typeof mapPins.$inferSelect;
export type MapPinNote = typeof mapPinNotes.$inferSelect;
export type Book = typeof books.$inferSelect;
export type WorldEntry = typeof worldEntries.$inferSelect;
export type Character = typeof characters.$inferSelect;
export type WorldCategory = typeof worldCategories.$inferSelect;
export type StoryNote = typeof storyNotes.$inferSelect;
export type ShopItem = typeof shopItems.$inferSelect;

/**
 * Монстры, собранные в конструкторе NPC (/npcs/builder). data — статблок в формате каталога (Monster),
 * draft — исходный черновик конструктора (для повторного редактирования). Ключ в характеристиках: «custom:<id>».
 */
export const customMonsters = sqliteTable("custom_monsters", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  data: text("data").notNull(),
  draft: text("draft").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Рыбалка: заготовки мастера — понравившийся улов, отложенный на будущее. data — улов (FishCatch) целиком. */
export const fishingStash = sqliteTable("fishing_stash", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  tier: text("tier").notNull(),
  name: text("name").notNull(),
  data: text("data").notNull(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/**
 * Кузница: всё, что сгенерировал Gemini (монстры, заклинания, предметы). starred — «мои», не удаляются при чистке истории.
 * data — JSON сущности ({ kind, draft | spell | item }).
 */
export const aiCreations = sqliteTable("ai_creations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  worldId: integer("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"monster" | "spell" | "item">().notNull(),
  name: text("name").notNull(),
  prompt: text("prompt").notNull().default(""),
  data: text("data").notNull(),
  starred: integer("starred", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

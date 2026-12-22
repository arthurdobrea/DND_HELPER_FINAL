"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { AiError, generateJson, generateText, geminiEnabled } from "@/lib/ai/gemini";
import type { TierId } from "@/lib/fishing";
import {
  entityName,
  sanitizeItem,
  sanitizeMonster,
  sanitizeSpell,
  type AiCreation,
  type AiEntity,
  type AiKind,
  type AiOptions,
  type AiQuality,
} from "@/lib/ai-forge";
import type { Item } from "@/lib/catalog";
import { SYSTEM, TOKENS, constraints, parseVariants } from "@/lib/ai-forge-prompts";
import { getDb, schema } from "@/lib/db";
import { requireWorld } from "@/lib/world";
import { findPc } from "@/lib/sync";
import { addGift, customGift, giftFromItem } from "@/lib/gifts";
import { addCreatureGift } from "@/lib/creature-gifts";
import { draftToCreature } from "@/lib/forge-creature";
import { notifyBattle, notifyHero } from "@/lib/live";
import { FORGE_PREFIX, forgeKey, getForgeMonster } from "@/lib/custom-monsters";
import { d20, emptyBattle, mod, numberedName, sanitizeBattle, uid, type Battle } from "@/lib/battle";

/** Сколько обычных (не ⭐) записей истории хранить в мире. */
const HISTORY_LIMIT = 60;

function toEntity(kind: AiKind, raw: unknown, id: string): AiEntity {
  if (kind === "monster") return { kind, draft: sanitizeMonster(raw) };
  if (kind === "spell") return { kind, spell: sanitizeSpell(raw, id) };
  return { kind, item: sanitizeItem(raw, id) };
}

/** Убираем из JSON для уточнения служебные поля — модели они не нужны. */
function forModel(e: AiEntity): unknown {
  if (e.kind === "monster") {
    const { baseName: _b, ...rest } = e.draft;
    void _b;
    return { ...rest, abilities: rest.abilities.map(({ id: _i, from: _f, ...a }) => (void _i, void _f, a)) };
  }
  if (e.kind === "spell") {
    const { key: _k, haystack: _h, source: _s, sourceKey: _sk, system: _sy, effects: _e, ...rest } = e.spell;
    void [_k, _h, _s, _sk, _sy, _e];
    return rest;
  }
  const { key: _k, haystack: _h, source: _s, sourceKey: _sk, system: _sy, rarityRank: _r, priceEstimated: _p, ...rest } = e.item;
  void [_k, _h, _s, _sk, _sy, _r, _p];
  return rest;
}

const modelFor = (q: AiQuality | undefined) => (q === "quality" ? (process.env.GEMINI_MODEL_QUALITY ?? "").trim() || "gemini-3.5-flash" : undefined);

// ---------- История ----------

type Row = typeof schema.aiCreations.$inferSelect;
function toCreation(r: Row): AiCreation | null {
  try {
    return { id: r.id, kind: r.kind, name: r.name, prompt: r.prompt, starred: r.starred, createdAt: r.createdAt.getTime(), entity: JSON.parse(r.data) as AiEntity };
  } catch {
    return null;
  }
}

/** Текущий бой мира (битое состояние — пустой бой). */
function loadBattle(worldId: number): Battle {
  const row = getDb().select().from(schema.battles).where(eq(schema.battles.worldId, worldId)).get();
  try {
    return row ? sanitizeBattle(JSON.parse(row.state)) : emptyBattle();
  } catch {
    return emptyBattle();
  }
}

function store(worldId: number, kind: AiKind, prompt: string, raws: unknown[]): AiCreation[] {
  const db = getDb();
  const out: AiCreation[] = [];
  for (const raw of raws) {
    // Ключ сущности зависит от id записи — сначала вставляем заготовку, потом пишем данные.
    const row = db
      .insert(schema.aiCreations)
      .values({ worldId, kind, name: "…", prompt: prompt.slice(0, 2000), data: "{}", createdAt: new Date() })
      .returning()
      .get();
    const entity = toEntity(kind, raw, `ai:${row.id}`);
    const name = entityName(entity).slice(0, 100);
    db.update(schema.aiCreations).set({ name, data: JSON.stringify(entity) }).where(eq(schema.aiCreations.id, row.id)).run();
    out.push({ id: row.id, kind, name, prompt: row.prompt, starred: false, createdAt: row.createdAt.getTime(), entity });
  }
  // Чистка: обычных записей не больше HISTORY_LIMIT, ⭐ остаются всегда
  const keep = db
    .select({ id: schema.aiCreations.id })
    .from(schema.aiCreations)
    .where(and(eq(schema.aiCreations.worldId, worldId), eq(schema.aiCreations.starred, false)))
    .orderBy(desc(schema.aiCreations.id))
    .limit(HISTORY_LIMIT)
    .all()
    .map((r) => r.id);
  if (keep.length >= HISTORY_LIMIT) {
    // Существа, которые сейчас в бою, не чистим: иначе посреди боя пропадёт их статблок
    for (const c of loadBattle(worldId).combatants) if (c.refKey.startsWith(FORGE_PREFIX)) keep.push(Number(c.refKey.slice(FORGE_PREFIX.length)));
    db.delete(schema.aiCreations)
      .where(and(eq(schema.aiCreations.worldId, worldId), eq(schema.aiCreations.starred, false), notInArray(schema.aiCreations.id, keep)))
      .run();
  }
  return out;
}

export type AiResult = { ok: true; items: AiCreation[] } | { ok: false; error: string };

const fail = (e: unknown): AiResult => {
  if (e instanceof AiError) return { ok: false, error: e.message };
  console.error("[ai-forge]", e);
  return { ok: false, error: "Не удалось сгенерировать. Попробуйте ещё раз." };
};

/** Сгенерировать 1–3 варианта по описанию. Все варианты сразу попадают в историю. */
export async function aiGenerate(input: { kind: AiKind; prompt: string; options?: Partial<AiOptions>; count?: number; quality?: AiQuality }): Promise<AiResult> {
  const world = await requireWorld();
  if (!geminiEnabled()) return { ok: false, error: "ИИ выключен: добавьте GEMINI_API_KEY в файл .env и перезапустите приложение." };
  const kind: AiKind = ["monster", "spell", "item"].includes(input.kind) ? input.kind : "monster";
  const prompt = String(input.prompt ?? "").trim().slice(0, 2000);
  const extra = constraints(kind, input.options ?? {});
  if (!prompt && !extra.length) return { ok: false, error: "Опишите, что нужно создать." };
  const count = Math.max(1, Math.min(3, Math.round(Number(input.count) || 1)));
  const what = { monster: "существо", spell: "заклинание", item: "предмет" }[kind];
  const userPrompt = [
    `Придумай ${what}. Вариантов: ${count}.`,
    prompt && `Пожелания мастера: ${prompt}`,
    extra.length && `Обязательные условия: ${extra.join("; ")}.`,
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const text = await generateJson({ system: SYSTEM[kind], prompt: userPrompt, model: modelFor(input.quality), maxTokens: TOKENS[kind] * count + 2000 });
    const raws = parseVariants(text).slice(0, count);
    if (!raws.length) return { ok: false, error: "Gemini не вернул ни одного варианта. Попробуйте ещё раз." };
    const items = store(world.id, kind, prompt || extra.join("; "), raws);
    return { ok: true, items };
  } catch (e) {
    return fail(e);
  }
}

/** Доработать вариант по просьбе («сделай слабее», «добавь атаку хвостом»). Результат — новая запись истории. */
export async function aiRefine(input: { id: number; instruction: string; quality?: AiQuality }): Promise<AiResult> {
  const world = await requireWorld();
  if (!geminiEnabled()) return { ok: false, error: "ИИ выключен: добавьте GEMINI_API_KEY в файл .env и перезапустите приложение." };
  const instruction = String(input.instruction ?? "").trim().slice(0, 1000);
  if (!instruction) return { ok: false, error: "Напишите, что изменить." };
  const row = getDb()
    .select()
    .from(schema.aiCreations)
    .where(and(eq(schema.aiCreations.id, Number(input.id)), eq(schema.aiCreations.worldId, world.id)))
    .get();
  const base = row && toCreation(row);
  if (!base) return { ok: false, error: "Исходный вариант не найден." };
  const userPrompt = `Вот текущий вариант (JSON):\n${JSON.stringify(forModel(base.entity))}\n\nИзмени его по просьбе мастера: ${instruction}\nОстальное сохрани как есть. Верни {"variants": [один изменённый вариант]} в том же формате.`;
  try {
    const text = await generateJson({ system: SYSTEM[base.kind], prompt: userPrompt, model: modelFor(input.quality), maxTokens: TOKENS[base.kind] + 2000 });
    const raws = parseVariants(text).slice(0, 1);
    if (!raws.length) return { ok: false, error: "Gemini не вернул результат. Попробуйте ещё раз." };
    return { ok: true, items: store(world.id, base.kind, `${base.prompt}\n→ ${instruction}`.slice(0, 2000), raws) };
  } catch (e) {
    return fail(e);
  }
}

/** Одна запись кузницы текущего мира (для сборщиков). */
export async function aiGet(id: number): Promise<AiCreation | null> {
  const world = await requireWorld();
  const row = getDb()
    .select()
    .from(schema.aiCreations)
    .where(and(eq(schema.aiCreations.id, Number(id)), eq(schema.aiCreations.worldId, world.id)))
    .get();
  return row ? toCreation(row) : null;
}

/** Сохранить сущность как новую запись кузницы (копия или созданное с нуля в сборщике). */
export async function aiSaveNew(entity: AiEntity, prompt = "🧩 Сборщик"): Promise<{ ok: true; item: AiCreation } | { ok: false; error: string }> {
  const world = await requireWorld();
  const kind = entity?.kind;
  if (kind !== "monster" && kind !== "spell" && kind !== "item") return { ok: false, error: "Неизвестный тип" };
  const raw = kind === "monster" ? (entity as { draft: unknown }).draft : kind === "spell" ? (entity as { spell: unknown }).spell : (entity as { item: unknown }).item;
  const [item] = store(world.id, kind, String(prompt).slice(0, 200), [raw]);
  return { ok: true, item };
}

export async function aiHistory(): Promise<AiCreation[]> {
  const world = await requireWorld();
  return getDb()
    .select()
    .from(schema.aiCreations)
    .where(eq(schema.aiCreations.worldId, world.id))
    .orderBy(desc(schema.aiCreations.id))
    .limit(HISTORY_LIMIT + 200)
    .all()
    .map(toCreation)
    .filter((c): c is AiCreation => !!c && c.name !== "…");
}

/** Сохранить ручные правки варианта («редактировать как текст»). Данные заново проходят проверку, как и ответ Gemini. */
export async function aiUpdate(id: number, entity: AiEntity): Promise<{ ok: true; item: AiCreation } | { ok: false; error: string }> {
  const world = await requireWorld();
  const row = getDb()
    .select()
    .from(schema.aiCreations)
    .where(and(eq(schema.aiCreations.id, Number(id)), eq(schema.aiCreations.worldId, world.id)))
    .get();
  if (!row) return { ok: false, error: "Запись не найдена" };
  const e = (entity ?? {}) as Partial<AiEntity>;
  if (e.kind !== row.kind) return { ok: false, error: "Тип записи не совпадает" };
  const clean: AiEntity =
    e.kind === "monster" ? { kind: "monster", draft: sanitizeMonster((e as { draft?: unknown }).draft) } : e.kind === "spell" ? { kind: "spell", spell: sanitizeSpell((e as { spell?: unknown }).spell, `ai:${row.id}`) } : { kind: "item", item: sanitizeItem((e as { item?: unknown }).item, `ai:${row.id}`) };
  const name = entityName(clean).slice(0, 100);
  getDb().update(schema.aiCreations).set({ name, data: JSON.stringify(clean) }).where(eq(schema.aiCreations.id, row.id)).run();
  return { ok: true, item: { id: row.id, kind: row.kind, name, prompt: row.prompt, starred: row.starred, createdAt: row.createdAt.getTime(), entity: clean } };
}

export async function aiStar(id: number, starred: boolean): Promise<void> {
  const world = await requireWorld();
  getDb()
    .update(schema.aiCreations)
    .set({ starred: !!starred })
    .where(and(eq(schema.aiCreations.id, Number(id)), eq(schema.aiCreations.worldId, world.id)))
    .run();
}

export async function aiDelete(id: number): Promise<void> {
  const world = await requireWorld();
  getDb()
    .delete(schema.aiCreations)
    .where(and(eq(schema.aiCreations.id, Number(id)), eq(schema.aiCreations.worldId, world.id)))
    .run();
}

/** Положить сгенерированный предмет в магазин мира (один экземпляр). */
export async function aiItemToShop(id: number): Promise<{ ok: boolean; error?: string }> {
  const world = await requireWorld();
  const row = getDb()
    .select()
    .from(schema.aiCreations)
    .where(and(eq(schema.aiCreations.id, Number(id)), eq(schema.aiCreations.worldId, world.id)))
    .get();
  const c = row && toCreation(row);
  if (!c || c.entity.kind !== "item") return { ok: false, error: "Предмет не найден" };
  const item: Item = c.entity.item;
  const db = getDb();
  const exists = db
    .select({ id: schema.shopItems.id })
    .from(schema.shopItems)
    .where(and(eq(schema.shopItems.worldId, world.id), eq(schema.shopItems.itemKey, item.key)))
    .get();
  if (exists) return { ok: false, error: "Этот предмет уже в магазине" };
  db.insert(schema.shopItems)
    .values({ worldId: world.id, itemKey: item.key, name: item.name, data: JSON.stringify(item), price: item.price, qty: 1, createdAt: new Date() })
    .run();
  revalidatePath("/shop");
  return { ok: true };
}

/** Существо Кузницы — в текущий бой (добавляется к уже идущему), затем открывает трекер. Ошибка — текст. */
export async function aiToBattle(id: number, count: number): Promise<string> {
  const world = await requireWorld();
  const key = forgeKey(Number(id));
  const m = getForgeMonster(key, world.id);
  if (!m) return "Существо не найдено";
  const n = Math.min(20, Math.max(1, Math.floor(Number(count) || 1)));
  const state = loadBattle(world.id);
  if (state.combatants.length + n > 60) return "В бою уже слишком много участников (не больше 60)";
  const dex = mod(m.dexterity);
  for (let i = 0; i < n; i++) {
    state.combatants.push({
      id: uid(),
      kind: "monster",
      name: numberedName(m.name, state.combatants, n > 1),
      refKey: key,
      sheetId: 0,
      // В идущем бою новое существо сразу получает инициативу
      init: state.started ? d20() + dex : null,
      dex,
      ac: m.armor_class,
      hp: m.hit_points,
      hpMax: Math.max(1, m.hit_points),
      conditions: [],
      note: "",
      cr: m.cr,
      type: m.type,
      loot: null,
    });
  }
  const now = new Date();
  getDb()
    .insert(schema.battles)
    .values({ worldId: world.id, state: JSON.stringify(state), updatedAt: now })
    .onConflictDoUpdate({ target: schema.battles.worldId, set: { state: JSON.stringify(state), updatedAt: now } })
    .run();
  notifyBattle();
  redirect("/battle");
}

// ---------- Для рыбалки ----------

const FISH_ITEM_RULE: Partial<Record<TierId, string>> = {
  trinket: "немагическая мелочь ценой до 5 зм (rarity: null, magic: false)",
  gear: "немагическое снаряжение или оружие ценой до 50 зм (rarity: null, magic: false)",
  good: "дорогое немагическое снаряжение (50–500 зм) или обычный магический предмет (rarity: common)",
  uncommon: "магический предмет, rarity: uncommon",
  rare: "магический предмет, rarity: rare",
  "very-rare": "магический предмет, rarity: very-rare",
  legendary: "магический предмет, rarity: legendary",
};

const WATER = "Это находка, которую герои выловили удочкой из воды. Описание начни с того, как вещь выглядит после воды, и одной фразой намекни, кому она принадлежала. Вещь должна быть полезной в игре.";

/** Предмет или свиток для рыбалки через Gemini: попадает в историю Кузницы (там его можно править). */
export async function aiCatch(input: { kind: "item" | "spell"; tier: TierId; level?: number }): Promise<{ ok: true; item: AiCreation } | { ok: false; error: string }> {
  const world = await requireWorld();
  if (!geminiEnabled()) return { ok: false, error: "ИИ выключен: добавьте GEMINI_API_KEY в файл .env и перезапустите приложение." };
  const kind = input.kind === "spell" ? "spell" : "item";
  const rule =
    kind === "item"
      ? `Обязательные условия: ${FISH_ITEM_RULE[input.tier] ?? FISH_ITEM_RULE.gear}.`
      : `Обязательные условия: заклинание ${Math.max(0, Math.min(9, Math.round(Number(input.level) || 0)))} круга (0 — заговор). Это заклинание записано на размокшем, но читаемом свитке.`;
  const userPrompt = `Придумай ${kind === "item" ? "предмет" : "заклинание"}. Вариантов: 1.\n${kind === "item" ? WATER : "Заклинание должно быть оригинальным и интересным для игроков."}\n${rule}`;
  try {
    const text = await generateJson({ system: SYSTEM[kind], prompt: userPrompt, maxTokens: TOKENS[kind] + 2000 });
    const raws = parseVariants(text).slice(0, 1);
    if (!raws.length) return { ok: false, error: "Gemini не вернул результат. Попробуйте ещё раз." };
    const [item] = store(world.id, kind, `🎣 Рыбалка: ${kind === "item" ? "предмет" : "свиток"}`, raws);
    return { ok: true, item };
  } catch (e) {
    const r = fail(e);
    return { ok: false, error: r.ok ? "" : r.error };
  }
}

/** Зацепка для сюжета через Gemini (одна-две фразы). */
export async function aiHook(tier: TierId): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  await requireWorld();
  if (!geminiEnabled()) return { ok: false, error: "ИИ выключен: добавьте GEMINI_API_KEY в файл .env и перезапустите приложение." };
  const scale = TIER_ORDER_TEXT[tier] ?? "местного масштаба";
  try {
    const text = await generateText({
      system: "Ты помогаешь мастеру D&D. Пиши по-русски, коротко и образно, без вступлений и кавычек.",
      prompt: `Герои выловили из воды предмет-зацепку для приключения (бутылка с посланием, письмо, ключ, знак, карта, странная вещь). Опиши в 1–2 предложениях, что это и какую тайну или задание оно сулит. Масштаб тайны: ${scale}.`,
      maxTokens: 600,
    });
    return { ok: true, text: text.trim().replace(/^["«]|["»]$/g, "").slice(0, 600) };
  } catch (e) {
    const r = fail(e);
    return { ok: false, error: r.ok ? "" : r.error };
  }
}

const TIER_ORDER_TEXT: Partial<Record<TierId, string>> = {
  trinket: "мелкая бытовая история",
  gear: "местная история деревни",
  good: "история города",
  uncommon: "заговор или тайна знатного рода",
  rare: "опасная тайна региона",
  "very-rare": "древняя тайна, затрагивающая королевство",
  legendary: "легенда, способная изменить мир",
};

// ---------- Отдать герою из приложения игрока ----------

/** Предмет → вещь, заклинание → свиток, существо → «Мои существа» у игрока. Ошибка — текст, иначе null. */
export async function aiGiveToHero(id: number, heroId: number): Promise<string | null> {
  const world = await requireWorld();
  const pc = findPc(Number(heroId));
  if (!pc || pc.worldId !== world.id) return "Герой не найден";
  const row = getDb()
    .select()
    .from(schema.aiCreations)
    .where(and(eq(schema.aiCreations.id, Number(id)), eq(schema.aiCreations.worldId, world.id)))
    .get();
  const c = row && toCreation(row);
  if (!c) return "Запись не найдена";
  const e = c.entity;
  let ok: unknown;
  if (e.kind === "item") ok = addGift(pc.id, giftFromItem(e.item, 1));
  else if (e.kind === "spell") {
    const lvl = e.spell.level ? `${e.spell.level} круг` : "заговор";
    const desc = `Свиток заклинания (${lvl}).\n\n${e.spell.desc}${e.spell.higherLevel ? `\n\nНа более высоких кругах. ${e.spell.higherLevel}` : ""}`;
    ok = addGift(pc.id, { ...customGift(`Свиток: ${e.spell.name}`, 1, desc.slice(0, 4000), 0), category: "consumable" });
  } else ok = addCreatureGift(pc.id, draftToCreature(e.draft, `forge-${c.id}`));
  if (!ok) return "У героя уже много неполученного: пусть подключится";
  notifyHero(pc.id);
  revalidatePath("/heroes");
  return null;
}

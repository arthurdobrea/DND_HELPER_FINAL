import { and, eq, sql } from "drizzle-orm";
import { getItems, getMonsters, getSpells } from "@/lib/catalog";
import { ITEM_CATEGORIES, label } from "@/lib/catalog/labels";
import { spellLevelLabel } from "@/lib/catalog/spells";
import { getDb, schema } from "@/lib/db";
import { getCurrentWorld } from "@/lib/world";

type Hit = { href: string; title: string; sub: string; icon: string };
const MAX = 14;

/**
 * Поиск по всему сразу для Ctrl+K: GET /api/find?q=… Герои и NPC мира, Кузница, заметки сюжета, книги и три каталога.
 * Каталоги ищутся и по английскому названию, и по русскому, если перевод уже есть в кэше.
 */
export async function GET(request: Request) {
  const world = await getCurrentWorld();
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();
  if (!world || q.length < 2) return Response.json({ items: [] });
  const db = getDb();
  const hit = (s: string) => s.toLowerCase().includes(q);
  const mine: Hit[] = [];

  for (const c of db.select({ id: schema.characters.id, name: schema.characters.name, kind: schema.characters.kind }).from(schema.characters).where(eq(schema.characters.worldId, world.id)).all())
    if (hit(c.name)) mine.push(c.kind === "npc" ? { href: `/npcs/${c.id}`, title: c.name, sub: "NPC", icon: "mask" } : { href: `/characters/${c.id}`, title: c.name, sub: "Герой", icon: "person" });
  for (const c of db.select({ id: schema.aiCreations.id, name: schema.aiCreations.name }).from(schema.aiCreations).where(eq(schema.aiCreations.worldId, world.id)).all())
    if (hit(c.name)) mine.push({ href: `/ai-forge?open=${c.id}`, title: c.name, sub: "Кузница", icon: "anvil" });
  for (const n of db.select({ title: schema.storyNotes.title, hero: schema.storyNotes.characterId }).from(schema.storyNotes).where(eq(schema.storyNotes.worldId, world.id)).all())
    if (hit(n.title)) mine.push({ href: `/story?s=all&q=${encodeURIComponent(n.title)}`, title: n.title, sub: "Сюжет", icon: "scroll" });
  for (const l of db.select({ id: schema.storyLocations.id, name: schema.storyLocations.name }).from(schema.storyLocations).where(and(eq(schema.storyLocations.worldId, world.id))).all())
    if (hit(l.name)) mine.push({ href: `/story/locations?loc=${l.id}`, title: l.name, sub: "Локация", icon: "pin" });
  for (const b of db.select({ id: schema.books.id, title: schema.books.title }).from(schema.books).all())
    if (hit(b.title)) mine.push({ href: `/books/${b.id}`, title: b.title, sub: "Книга", icon: "book" });

  // Русские названия берём только из кэша переводов: сам поиск ничего не переводит.
  const ru = new Map(
    db.select({ src: schema.translationsRu.src, ru: schema.translationsRu.ru }).from(schema.translationsRu).where(sql`length(${schema.translationsRu.src}) < 80`).all().map((r) => [r.src, r.ru]),
  );
  const rows: (Hit & { rank: number })[] = [];
  const add = (en: string, href: string, sub: string, icon: string) => {
    const name = ru.get(en);
    const names = name ? [name, en] : [en];
    if (!names.some(hit)) return;
    rows.push({ href, title: name ?? en, sub: name ? `${sub} · ${en}` : sub, icon, rank: names.some((x) => x.toLowerCase().startsWith(q)) ? 0 : 1 });
  };
  const [monsters, spells, items] = await Promise.all([getMonsters().catch(() => []), getSpells().catch(() => []), getItems().catch(() => [])]);
  for (const m of monsters) add(m.name, `/monsters?open=${encodeURIComponent(m.key)}`, `CR ${m.crLabel}`, "claw");
  for (const s of spells) add(s.name, `/spells?open=${encodeURIComponent(s.key)}`, spellLevelLabel(s.level), "spark");
  for (const i of items) add(i.name, `/items?open=${encodeURIComponent(i.key)}`, label(ITEM_CATEGORIES, i.category), "bag");
  // Одно и то же из разных книг показываем один раз
  const seen = new Set<string>();
  const found = rows
    .sort((a, b) => a.rank - b.rank || a.title.length - b.title.length || a.title.localeCompare(b.title, "ru"))
    .filter((r) => !seen.has(`${r.icon}${r.title}`) && seen.add(`${r.icon}${r.title}`))
    .map(({ rank: _r, ...r }) => (void _r, r));
  return Response.json({ items: [...mine.slice(0, MAX), ...found].slice(0, MAX * 2) });
}

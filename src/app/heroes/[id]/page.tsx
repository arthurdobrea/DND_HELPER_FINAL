import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { HeroView } from "@/components/character/HeroView";
import { PartyTabs } from "@/components/character/PartyTabs";
import { CharacterLocations } from "@/components/story/CharacterLocations";
import { AutoTranslate } from "@/components/translate/AutoTranslate";
import { getItems, type Item } from "@/lib/catalog";
import { normalizeSheet, profBonus } from "@/lib/character";
import { getDb, schema } from "@/lib/db";
import { readHeroBag } from "@/lib/hero-bag";
import { isAppHero, partyTabs } from "@/lib/heroes";
import { pageMeta } from "@/lib/meta";
import { sheetSpellGroups } from "@/lib/sheet-spell-groups";
import { readTrackerFile } from "@/lib/sync";
import { localizeMany } from "@/lib/translate/view";
import { entryRefs, getCurrentWorld, requireWorld } from "@/lib/world";

const findRow = (id: string, worldId: number) =>
  getDb().select().from(schema.characters).where(and(eq(schema.characters.id, Number(id)), eq(schema.characters.worldId, worldId))).get();

export async function generateMetadata({ params }: PageProps<"/heroes/[id]">): Promise<Metadata> {
  const world = await getCurrentWorld();
  const { id } = await params;
  return pageMeta((world && findRow(id, world.id)?.name) || "Герой", "🦸");
}

/** Герой из приложения игрока. Кого мастер ведёт сам, открываются листом. */
export default async function HeroPage({ params }: PageProps<"/heroes/[id]">) {
  await connection();
  const world = await requireWorld();
  const row = findRow((await params).id, world.id);
  if (!row) notFound();
  const sheet = normalizeSheet(JSON.parse(row.data));
  if (row.kind !== "pc" || !isAppHero(row.id, sheet)) redirect(`/characters/${row.id}`);

  const { groups, loc } = await sheetSpellGroups(sheet);
  const bag = readHeroBag(readTrackerFile(row.id), profBonus(sheet));
  // Описания вещей приложение присылает по-английски: если такая вещь есть в каталоге, берём её описание (с переводом).
  const byName = new Map<string, Item>();
  if (bag?.items.length)
    for (const it of await getItems().catch(() => [])) {
      const k = it.name.toLowerCase();
      if (!byName.has(k) || (it.sourceKey.startsWith("srd") && !byName.get(k)!.sourceKey.startsWith("srd"))) byName.set(k, it);
    }
  const known = [...new Set((bag?.items ?? []).filter((i) => !/[а-яё]/i.test(i.desc)).map((i) => byName.get(i.name.toLowerCase())))].filter((i): i is Item => !!i?.desc);
  const itemLoc = localizeMany("item", known, "ru");
  const descs = new Map(known.map((i, n) => [i.name.toLowerCase(), itemLoc.entries[n].desc]));
  for (const i of bag?.items ?? []) if (!/[а-яё]/i.test(i.desc)) i.desc = descs.get(i.name.toLowerCase()) ?? i.desc;
  const missing = [...new Set([...loc.missing, ...itemLoc.missing])];
  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PartyTabs heroes={partyTabs(world.id)} current={row.id} />
      {loc.enabled && missing.length > 0 && <div className="mb-3"><AutoTranslate texts={missing} /></div>}
      <HeroView key={row.id} id={row.id} s={sheet} bag={bag} spells={groups} pinned={entryRefs(world.id, "hero").has(String(row.id))} />
      <CharacterLocations characterId={row.id} />
    </div>
  );
}

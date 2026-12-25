import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { normalizeSheet } from "@/lib/character";
import { CharacterSheet } from "@/components/character/CharacterSheet";
import { SpellSideCards, type SideGroup } from "@/components/character/SpellSideCards";
import { AutoTranslate } from "@/components/translate/AutoTranslate";
import { sheetSpellGroups } from "@/lib/sheet-spell-groups";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { getCurrentWorld, requireWorld } from "@/lib/world";
import { isAppHero } from "@/lib/heroes";
import { CharacterLocations } from "@/components/story/CharacterLocations";

export async function generateMetadata({ params }: PageProps<"/characters/[id]">): Promise<Metadata> {
  const world = await getCurrentWorld();
  const { id } = await params;
  const row = world
    ? getDb().select().from(schema.characters).where(and(eq(schema.characters.id, Number(id)), eq(schema.characters.worldId, world.id))).get()
    : undefined;
  return pageMeta(row?.name || "Персонаж", "🧙");
}

export default async function CharacterPage({ params }: PageProps<"/characters/[id]">) {
  await connection();
  const world = await requireWorld();
  const { id } = await params;
  const row = getDb()
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.id, Number(id)), eq(schema.characters.worldId, world.id)))
    .get();
  if (!row) notFound();
  // NPC открываются в своём разделе.
  if (row.kind === "npc") redirect(`/npcs/${row.id}`);

  const sheet = normalizeSheet(JSON.parse(row.data));
  // Герой из приложения игрока: лист ведёт телефон, у мастера для него своя страница. Лист остаётся тем, кого мастер ведёт сам.
  if (isAppHero(row.id, sheet)) redirect(`/heroes/${row.id}`);

  const { groups, loc } = await sheetSpellGroups(sheet);

  // Делим группы кругов на две колонки примерно поровну, не разрывая круг.
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  let acc = 0;
  const left: SideGroup[] = [];
  const right: SideGroup[] = [];
  for (const g of groups) {
    (acc < total / 2 ? left : right).push(g);
    acc += g.items.length;
  }
  const range = (list: SideGroup[]) => (list.length === 0 ? "" : list.length === 1 ? (list[0].level === 0 ? "заговоры" : `${list[0].level} круг`) : `${list[0].level === 0 ? "заговоры" : list[0].level} – ${list[list.length - 1].level} круг`);
  const leftTitle = right.length ? `Заклинания: ${range(left)}` : "Заклинания";
  const rightTitle = `Заклинания: ${range(right)}`;
  const stickyCol = "min-[1760px]:sticky min-[1760px]:top-[calc(var(--header-h,49px)+64px)] min-[1760px]:max-h-[calc(100dvh-var(--header-h,49px)-80px)] min-[1760px]:overflow-y-auto min-[1760px]:pr-1";

  return (
    <div>
      <CharacterLocations characterId={row.id} />
      {/* Недостающие переводы описаний дописываются в фоне, страница обновится сама. */}
      {loc.enabled && loc.missing.length > 0 && (
        <div className="no-print mx-auto mt-3 w-full max-w-3xl px-4">
          <AutoTranslate texts={loc.missing} />
        </div>
      )}
      {/* На широком экране: слева и справа карточки магии, по центру лист. На узком — карточки ниже листа. */}
      <div className="min-[1760px]:grid min-[1760px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] min-[1760px]:items-start min-[1760px]:gap-4 min-[1760px]:px-4">
        <SpellSideCards title={leftTitle} groups={left} className={`hidden min-[1760px]:block print:hidden! ${stickyCol}`} />
        <CharacterSheet key={row.id} id={row.id} initial={sheet} refreshOnSpells />
        <SpellSideCards title={rightTitle} groups={right} className={`hidden min-[1760px]:block print:hidden! ${stickyCol}`} />
      </div>
      <div className="mx-auto grid w-full max-w-3xl gap-6 px-4 pb-10 min-[1760px]:hidden print:hidden">
        <SpellSideCards title="Заклинания" groups={groups} />
      </div>
    </div>
  );
}

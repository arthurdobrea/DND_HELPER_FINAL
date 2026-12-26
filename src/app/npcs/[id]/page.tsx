import { Ico } from "@/components/Ico";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentWorld, requireWorld } from "@/lib/world";
import type { RawMonster } from "@/lib/catalog";
import { isCustomKey, resolveMonster } from "@/lib/custom-monsters";
import { normalizeSheet } from "@/lib/character";
import { localize } from "@/lib/translate/view";
import { pageMeta } from "@/lib/meta";
import { CharacterSheet } from "@/components/character/CharacterSheet";
import { StatBlock } from "@/components/StatBlock";
import { ImportSpellsButton } from "@/components/npc/ImportSpellsButton";
import { Portrait } from "@/components/npc/Portrait";
import { listHandouts } from "@/lib/handouts";
import { NpcCards } from "@/components/npc/NpcCards";
import { buildCards } from "@/lib/npc-actions";
import { CharacterLocations } from "@/components/story/CharacterLocations";

export async function generateMetadata({ params }: PageProps<"/npcs/[id]">): Promise<Metadata> {
  const world = await getCurrentWorld();
  const { id } = await params;
  const row = world
    ? getDb()
        .select()
        .from(schema.characters)
        .where(and(eq(schema.characters.id, Number(id)), eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "npc")))
        .get()
    : undefined;
  return pageMeta(row?.name || "NPC", "🎭");
}

export default async function NpcPage({ params }: PageProps<"/npcs/[id]">) {
  await connection();
  const world = await requireWorld();
  const { id } = await params;
  const row = getDb()
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.id, Number(id)), eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "npc")))
    .get();
  if (!row) notFound();

  const picture = listHandouts(world.id).find((h) => h.src === `npc:${row.id}`);

  // Исходный статблок существа — для сверки (если оно ещё есть в каталоге).
  const raw = row.monsterKey ? ((await resolveMonster(row.monsterKey, world.id)) as RawMonster | undefined) : undefined;
  const statblock = raw ? localize("monster", raw as RawMonster, "ru").entry : null;

  // Карточки по бокам от листа: слева действия и оружие, справа особенности (и заклинания в тексте умения).
  const cards = statblock ? buildCards(statblock) : [];
  const actionCards = cards.filter((c) => c.section !== "special");
  const traitCards = cards.filter((c) => c.section === "special");
  // Высота колонок: от шапки сайта и панели листа до низа окна.
  const stickyCol = "min-[1760px]:sticky min-[1760px]:top-[calc(var(--header-h,49px)+64px)] min-[1760px]:max-h-[calc(100dvh-var(--header-h,49px)-80px)] min-[1760px]:overflow-y-auto min-[1760px]:pr-1";

  return (
    <div>
      <CharacterLocations characterId={row.id} />
      <Portrait npcId={row.id} name={row.name} picture={picture ? { id: picture.id, file: picture.file, shown: !!picture.shownAt } : null} />
      <div className="no-print mx-auto mt-3 w-full max-w-3xl px-4">
        <Link href={`/npcs/builder?edit=${row.id}`} className="btn px-2.5 py-1 text-xs" title="Править блоками: перетаскивание, замена способностей">
          <Ico e="🧩" /> Править в сборщике
        </Link>
        {row.monsterKey && (
          <a href={`/api/npcs/${row.id}/pdf`} download className="btn ml-2 px-2.5 py-1 text-xs" title="Скачать лист NPC в PDF">
            <Ico e="📄" /> PDF-лист
          </a>
        )}
        {!isCustomKey(row.monsterKey) && <span className="ml-2 text-xs text-muted">статблок станет вашим монстром; характеристики, атаки и особенности листа пересоберутся</span>}
      </div>
      {row.monsterKey && !isCustomKey(row.monsterKey) && (
        <div className="no-print mx-auto mt-3 w-full max-w-3xl px-4">
          <ImportSpellsButton id={row.id} />
        </div>
      )}
      {raw && statblock && (
        <details className="no-print mx-auto mt-3 w-full max-w-3xl px-4">
          <summary className="cursor-pointer text-sm text-muted hover:text-accent">
            {isCustomKey(row.monsterKey) ? "Статблок из сборщика" : "Основа из бестиария"}: {raw.name} (CR {raw.challenge_rating}) — показать исходный статблок
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            <StatBlock m={statblock} lang="ru" />
            {!isCustomKey(row.monsterKey) && (
              <Link href={`/monsters?open=${encodeURIComponent(row.monsterKey!)}`} className="text-xs text-accent hover:underline">
                Открыть во вкладке «Монстры» →
              </Link>
            )}
          </div>
        </details>
      )}
      {/* На широком экране: слева действия, по центру лист, справа особенности. На узком — карточки ниже листа. */}
      <div className="min-[1760px]:grid min-[1760px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] min-[1760px]:items-start min-[1760px]:gap-4 min-[1760px]:px-4">
        <NpcCards title="Действия и оружие" cards={actionCards} className={`hidden min-[1760px]:block print:hidden! ${stickyCol}`} />
        <CharacterSheet key={`${row.id}-${row.updatedAt.getTime()}`} id={row.id} initial={normalizeSheet(JSON.parse(row.data))} backHref="/npcs" backLabel="← NPC" noun="NPC" />
        <NpcCards title="Особенности" cards={traitCards} className={`hidden min-[1760px]:block print:hidden! ${stickyCol}`} />
      </div>
      <div className="mx-auto grid w-full max-w-3xl gap-6 px-4 pb-10 min-[1760px]:hidden print:hidden">
        <NpcCards title="Действия и оружие" cards={actionCards} />
        <NpcCards title="Особенности" cards={traitCards} />
      </div>
    </div>
  );
}

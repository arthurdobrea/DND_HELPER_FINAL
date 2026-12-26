import type { Metadata } from "next";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { PageHead } from "@/components/PageHead";
import { Ideas } from "@/components/story/Ideas";
import { StoryTabs } from "@/components/story/StoryTabs";
import { getDb, schema } from "@/lib/db";
import { pageMeta } from "@/lib/meta";
import { requireWorld } from "@/lib/world";

export const metadata: Metadata = pageMeta("Имена и слухи", "📜");

export default async function IdeasPage() {
  await connection();
  const world = await requireWorld();
  const db = getDb();
  const known = {
    places: db.select({ n: schema.storyLocations.name }).from(schema.storyLocations).where(eq(schema.storyLocations.worldId, world.id)).all().map((r) => r.n),
    people: db.select({ n: schema.characters.name }).from(schema.characters).where(and(eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "npc"))).all().map((r) => r.n),
    factions: db.select({ n: schema.factions.name }).from(schema.factions).where(eq(schema.factions.worldId, world.id)).all().map((r) => r.n),
  };
  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Сюжет" sub="Когда игроки спросили, как зовут трактирщика. В слухи попадают места, NPC и фракции вашего мира.">
        <StoryTabs active="ideas" />
      </PageHead>
      <Ideas known={known} />
    </div>
  );
}

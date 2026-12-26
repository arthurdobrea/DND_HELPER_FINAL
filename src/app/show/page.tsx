import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHead } from "@/components/PageHead";
import { PictureBoard } from "@/components/ShowPicture";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { listHandouts } from "@/lib/handouts";
import { pageMeta } from "@/lib/meta";
import { requireWorld } from "@/lib/world";

export const metadata: Metadata = pageMeta("Показ", "🖼️");

/** Картинки для игроков: подготовить заранее и показать на всех телефонах. */
export default async function ShowPage() {
  await connection();
  const world = await requireWorld();
  // Портрет, показанный без имени, остаётся без подписи у игроков; мастеру напоминаем, кто это.
  const names = new Map(getDb().select({ id: schema.characters.id, name: schema.characters.name }).from(schema.characters).where(eq(schema.characters.worldId, world.id)).all().map((c) => [`npc:${c.id}`, c.name]));
  const npcName = (src: string) => names.get(src) ?? "";
  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Показ" sub="Картинка откроется на телефонах всех игроков на весь экран. Пока вы её не показали, игроки её не видят." />
      <PictureBoard list={listHandouts(world.id).map((h) => ({ id: h.id, title: h.title || npcName(h.src), file: h.file, shown: !!h.shownAt }))} />
    </div>
  );
}

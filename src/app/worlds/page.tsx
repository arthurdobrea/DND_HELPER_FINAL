import { connection } from "next/server";
import { desc, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentWorld } from "@/lib/world";
import { createWorld, selectWorld } from "@/app/actions";
import Link from "next/link";
import { RepairNotice } from "@/components/BackupList";
import { Ico } from "@/components/Ico";
import { PageHead } from "@/components/PageHead";
import { repairedFrom } from "@/lib/backup";
import { Scene } from "@/components/Scene";
import { WorldActions } from "@/components/WorldActions";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";

export const metadata: Metadata = pageMeta("Миры", "🐉");

export default async function WorldsPage() {
  await connection();
  const db = getDb();
  const current = await getCurrentWorld();
  const repaired = repairedFrom();
  const worlds = db.select().from(schema.worlds).orderBy(desc(schema.worlds.openedAt)).all();
  const counts = db
    .select({ worldId: schema.worldEntries.worldId, kind: schema.worldEntries.kind, n: sql<number>`count(*)` })
    .from(schema.worldEntries)
    .groupBy(schema.worldEntries.worldId, schema.worldEntries.kind)
    .all();

  return (
    <div className="mx-auto w-full max-w-[80rem] p-4 sm:p-6">
      <PageHead title="Миры" sub="У каждого мира свои герои, бои, сюжет, магазин и закладки.">
        <Link href="/backup" className="btn"><Ico n="save" /> Копии данных</Link>
      </PageHead>
      {repaired && <RepairNotice from={repaired} />}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {worlds.map((w, idx) => {
          const c = counts.filter((x) => x.worldId === w.id).reduce((n, x) => n + x.n, 0);
          return (
            <article key={w.id} className="card flex flex-col overflow-hidden">
              <form action={selectWorld.bind(null, w.id)} className="contents">
                <button className="block w-full text-left" aria-label={`Открыть мир «${w.name}»`}>
                  <Scene id={w.id} className="block h-40 w-full" />
                </button>
              </form>
              <div className="flex flex-1 flex-col p-4">
                <h2 className="font-display text-2xl leading-tight">{w.name}</h2>
                {w.description && <p className="mt-1 text-muted">{w.description}</p>}
                <p className="mt-1 mb-4 text-sm text-muted">
                  {current?.id === w.id ? "Открыт сейчас" : `Открывали ${w.openedAt.toLocaleDateString("ru-RU")}`}
                  {c > 0 && ` · закладок: ${c}`}
                </p>
                <div className="mt-auto flex gap-2">
                  <form action={selectWorld.bind(null, w.id)} className="flex-1">
                    <button className={`btn w-full ${idx === 0 ? "btn-primary" : ""}`}>{idx === 0 ? "Продолжить" : "Открыть"}</button>
                  </form>
                  <WorldActions id={w.id} name={w.name} description={w.description} />
                </div>
              </div>
            </article>
          );
        })}
        <form action={createWorld} className="card flex flex-col gap-3 p-4">
          <h2 className="font-display text-2xl">Новый мир</h2>
          <label className="block">
            <span className="mb-1 block text-sm text-muted">Название</span>
            <input name="name" required placeholder="Проклятие Страда" className="input w-full" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-muted">Описание, если нужно</span>
            <input name="description" className="input w-full" />
          </label>
          <button className="btn btn-primary mt-auto">Создать и открыть</button>
        </form>
      </div>
    </div>
  );
}

import { Ico } from "@/components/Ico";
import Link from "next/link";
import { connection } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getDb, schema } from "@/lib/db";
import { entryRefs, requireWorld } from "@/lib/world";
import { normalizeSheet } from "@/lib/character";
import { isAppHero } from "@/lib/heroes";
import { HeroCard } from "@/components/character/HeroCard";
import { pageMeta } from "@/lib/meta";
import { hoursText, readHours } from "@/lib/world-time";
import { PageHead } from "@/components/PageHead";
import { passWorldTime } from "./actions";

export const metadata: Metadata = pageMeta("Герои", "🦸");

/** Герои из приложения игрока (DnD Tracker): те, что прислали полный файл или тему. Руками заведённые персонажи — во вкладке «Персонажи». */
export default async function HeroesPage() {
  await connection();
  const world = await requireWorld();
  const rows = getDb()
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "pc")))
    .orderBy(asc(schema.characters.name))
    .all();
  const heroes = rows
    .map((r) => ({ id: r.id, s: normalizeSheet(JSON.parse(r.data)) }))
    .filter(({ id, s }) => isAppHero(id, s));
  const pinned = entryRefs(world.id, "hero");

  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Герои" sub="Герои из приложения игроков. Правки хитов и вещи уходят на телефон сразу. У кого игрок не в сети, карточка свёрнута.">
        <Link href="/connect" className="btn btn-primary"><Ico n="phone" /> Подключить игрока</Link>
        <Link href="/characters" className="btn"><Ico n="plus" /> Герой вручную</Link>
      </PageHead>
      {heroes.length === 0 ? (
        <p className="card p-6 text-muted">
          Пока никого. Игроки подключаются по QR на странице <Link href="/connect" className="text-accent hover:underline">«Подключение»</Link>.
        </p>
      ) : (
        <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,23rem),1fr))]">
          {heroes.map(({ id, s }) => (
            <HeroCard key={id} id={id} s={s} pinned={pinned.has(String(id))} />
          ))}
        </div>
      )}
      <form action={passWorldTime} className="card mt-5 flex flex-wrap items-center gap-2.5 p-4">
        <h2 className="mr-2 font-display text-xl">Время в мире</h2>
        <span className="text-muted">с начала: {hoursText(readHours(world.id))}. Прошло</span>
        <input name="days" type="number" min={0} defaultValue={0} aria-label="Дней" className="input w-20 text-center" /> дн.
        <input name="hours" type="number" min={0} max={23} defaultValue={0} aria-label="Часов" className="input w-20 text-center" /> ч
        <button className="btn btn-primary">Отправить игрокам</button>
        <span className="text-sm text-muted">У кого вещь хранится 3 дня и меньше, придёт оповещение.</span>
      </form>
    </div>
  );
}

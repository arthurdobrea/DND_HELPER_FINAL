import { Ico } from "@/components/Ico";
import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { requireWorld } from "@/lib/world";
import { passivePerception, profBonus } from "@/lib/character";
import { appHeroSheets, partyTabs } from "@/lib/heroes";
import { readHeroBag, ruWords, type BagItem } from "@/lib/hero-bag";
import { readTrackerFile } from "@/lib/sync";
import { Crest } from "@/components/Crest";
import { PartyTabs } from "@/components/character/PartyTabs";
import { pageMeta } from "@/lib/meta";
import { hoursText, readHours } from "@/lib/world-time";
import { PageHead } from "@/components/PageHead";
import { PartyRest } from "@/components/character/PartyRest";
import { asc, eq, and } from "drizzle-orm";
import { LootSplit } from "@/components/battle/LootSplit";
import { getDb, schema } from "@/lib/db";
import { poolCp, poolItems } from "@/lib/loot-pool";
import { dueText, openThreats } from "@/lib/threats";
import { passWorldTime } from "./actions";

export const metadata: Metadata = pageMeta("Герои", "🦸");

/** Герои из приложения игрока (DnD Tracker): те, что прислали полный файл или тему. Руками заведённые персонажи — во вкладке «Персонажи». */
export default async function HeroesPage() {
  await connection();
  const world = await requireWorld();
  const heroes = appHeroSheets(world.id).map(({ id, s }) => ({ id, s, items: readHeroBag(readTrackerFile(id), profBonus(s))?.items ?? null }));
  const pcs = getDb().select({ id: schema.characters.id, name: schema.characters.name }).from(schema.characters).where(and(eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "pc"))).orderBy(asc(schema.characters.name)).all();
  const near = openThreats(world.id).filter((t) => t.left <= 72);

  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Герои" sub="Герои из приложения игроков. Нажмите на героя: хиты, оружие, умения, сумка и предыстория.">
        <Link href="/connect" className="btn btn-primary"><Ico n="phone" /> Подключить игрока</Link>
        <Link href="/characters" className="btn"><Ico n="plus" /> Герой вручную</Link>
      </PageHead>
      {heroes.length === 0 ? (
        <p className="card p-6 text-muted">
          Пока никого. Игроки подключаются по QR на странице <Link href="/connect" className="text-accent hover:underline">«Подключение»</Link>.
        </p>
      ) : (
        <>
          <PartyTabs heroes={partyTabs(world.id)} current={null} />
          <section className="card p-4 sm:p-5">
            <h2 className="font-display text-2xl">Кто с чем</h2>
            <ul>
              {heroes.map(({ id, s, items }) => {
                const names = (test: (i: BagItem) => boolean) => items?.filter(test).map((i) => i.name).join(", ");
                const potions = items?.filter((i) => /potion of .*healing|зелье .*лечени/i.test(i.name)).reduce((n, i) => n + i.qty, 0);
                return (
                  <li key={id} className="grid gap-x-5 gap-y-2 border-t border-border py-3.5 first:border-0 md:grid-cols-[12rem_minmax(0,1fr)]">
                    <Link href={`/heroes/${id}`} className="group flex items-center gap-3 self-start">
                      <Crest id={id} role={s.className} size={46} />
                      <span className="min-w-0 leading-tight">
                        <b className="block break-words text-xl group-hover:text-accent">{s.name || "Без имени"}</b>
                        <span className="text-sm text-muted">{[ruWords(s.className), s.playerName].filter(Boolean).join(", ")}</span>
                      </span>
                    </Link>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 2xl:grid-cols-[repeat(3,5.5rem)_repeat(3,minmax(0,1fr))_5.5rem_5.5rem]">
                      {([
                        ["Хиты", `${s.hpCurrent} / ${s.hpMax}`],
                        ["КД", s.ac],
                        ["Замечает сам", passivePerception(s)],
                        ["В руках", names((i) => i.place === "main" || i.place === "off" || i.place === "both")],
                        ["Доспех", names((i) => i.place === "armor")],
                        ["Магия", names((i) => i.kind === "magic")],
                        ["Лечащие зелья", potions],
                        ["Золото", s.coins.gp],
                      ] as const).map(([l, v]) => (
                        <div key={l}>
                          <dt className="text-xs text-muted">{l}</dt>
                          <dd className={typeof v === "number" || l === "Хиты" ? "font-display text-xl" : "break-words"}>{v === undefined || v === "" ? "—" : v}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
      <div className="mt-5 empty:hidden">
        <LootSplit items={poolItems(world.id)} cp={poolCp(world.id)} heroes={pcs.map((p) => ({ ...p, app: heroes.some((h) => h.id === p.id) }))} />
      </div>
      <PartyRest />
      <form action={passWorldTime} className="card mt-3 flex flex-wrap items-center gap-2.5 p-4">
        <h2 className="mr-2 font-display text-xl">Время в мире</h2>
        <span className="text-muted">с начала: {hoursText(readHours(world.id))}. Прошло</span>
        <input name="days" type="number" min={0} defaultValue={0} aria-label="Дней" className="input w-20 text-center" /> дн.
        <input name="hours" type="number" min={0} max={23} defaultValue={0} aria-label="Часов" className="input w-20 text-center" /> ч
        <button className="btn btn-primary">Отправить игрокам</button>
        <span className="text-sm text-muted">У кого вещь хранится 3 дня и меньше, придёт оповещение.</span>
        {near.map((t) => (
          <Link key={t.id} href="/story/threats" className={`w-full hover:underline ${t.left <= 0 ? "font-bold text-blood" : ""}`}>
            <Ico n="clock" /> {t.title}: {dueText(t.left)}
          </Link>
        ))}
      </form>
    </div>
  );
}

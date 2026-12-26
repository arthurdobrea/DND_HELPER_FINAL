import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { setStoryFlag } from "@/app/actions";
import { passWorldTime } from "@/app/heroes/actions";
import { Crest } from "@/components/Crest";
import { Ico, type IcoName } from "@/components/Ico";
import { HpBar } from "@/components/PageHead";
import { Scene } from "@/components/Scene";
import { battleBrief, readBattle } from "@/lib/battle-store";
import { normalizeSheet } from "@/lib/character";
import { getDb, schema } from "@/lib/db";
import { isAppHero } from "@/lib/heroes";
import { pageMeta } from "@/lib/meta";
import { ONLINE_MS, ageMs } from "@/lib/presence";
import { STORY_META } from "@/lib/story";
import { dueText, openThreats } from "@/lib/threats";
import { requireWorld } from "@/lib/world";
import { hoursText, readHours } from "@/lib/world-time";

export const metadata: Metadata = pageMeta("Стол мастера", "🐉");

const STORY_SHOWN = 5;

/** Главная страница мира: где остановились, как дела у партии, что рассказать и что уже подготовлено. */
export default async function TablePage() {
  await connection();
  const world = await requireWorld();
  const db = getDb();
  const battle = battleBrief(readBattle(world.id));
  const heroes = db
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "pc")))
    .orderBy(asc(schema.characters.name))
    .all()
    .map((r) => ({ id: r.id, s: normalizeSheet(JSON.parse(r.data)) }));
  const heroName = new Map(heroes.map((h) => [h.id, h.s.name]));
  const notes = db
    .select()
    .from(schema.storyNotes)
    .where(and(eq(schema.storyNotes.worldId, world.id), eq(schema.storyNotes.told, false)))
    .orderBy(desc(schema.storyNotes.pinned), desc(schema.storyNotes.id))
    .all();
  const place = db
    .select({ id: schema.storyLocations.id, name: schema.storyLocations.name })
    .from(schema.storyLocations)
    .where(and(eq(schema.storyLocations.worldId, world.id), eq(schema.storyLocations.status, "current")))
    .get();

  const presets = db.select().from(schema.encounterPresets).where(eq(schema.encounterPresets.worldId, world.id)).orderBy(desc(schema.encounterPresets.id)).limit(2).all();
  const n = sql<number>`count(*)`;
  const shop = db.select({ n }).from(schema.shopItems).where(eq(schema.shopItems.worldId, world.id)).get()?.n ?? 0;
  const stash = db.select({ n }).from(schema.fishingStash).where(eq(schema.fishingStash.worldId, world.id)).get()?.n ?? 0;
  const forged = db.select().from(schema.aiCreations).where(eq(schema.aiCreations.worldId, world.id)).orderBy(desc(schema.aiCreations.id)).limit(2).all();
  const ready: { href: string; icon: IcoName; title: string; sub: string }[] = [
    ...presets.map((p) => ({ href: `/encounters?preset=${p.id}`, icon: "cross" as const, title: p.name, sub: (JSON.parse(p.groups) as { name: string; count: number }[]).map((g) => `${g.count}× ${g.name}`).join(", ") })),
    ...forged.map((f) => ({ href: `/ai-forge?open=${f.id}`, icon: "anvil" as const, title: f.name, sub: { monster: "Существо из Кузницы", spell: "Заклинание из Кузницы", item: "Предмет из Кузницы" }[f.kind] })),
    ...(shop ? [{ href: "/shop", icon: "shop" as const, title: "Магазин", sub: `Позиций на полках: ${shop}` }] : []),
    ...(stash ? [{ href: "/fishing", icon: "fish" as const, title: "Рыбалка", sub: `Заготовок улова: ${stash}` }] : []),
  ];

  const threats = openThreats(world.id).slice(0, 4);
  const quests = db.select().from(schema.quests).where(and(eq(schema.quests.worldId, world.id), eq(schema.quests.status, "active"))).orderBy(desc(schema.quests.id)).all();

  return (
    <div className="mx-auto w-full max-w-[94rem] space-y-5 p-4 sm:p-6">
      <section className="relative isolate flex min-h-[clamp(17rem,38vh,25rem)] items-end overflow-hidden rounded-[20px]">
        <Scene id={world.id} className="absolute inset-0 -z-10 h-full w-full" />
        <div className="max-w-xl p-5 sm:p-8">
          <h1 className="font-display text-[clamp(2.1rem,4.4vw,3.2rem)] leading-none [text-shadow:0_1px_14px_#12060f]">{world.name}</h1>
          <p className="mt-2 mb-4 text-lg [text-shadow:0_1px_10px_#12060f]">
            {place ? <>Партия здесь: {place.name}. </> : world.description ? `${world.description}. ` : ""}
            {battle?.started ? `Идёт бой, участников: ${battle.count}.` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={battle ? "/battle" : "/encounters"} className="btn btn-primary min-h-11 px-4">
              <Ico n="sword" /> {battle ? "Вернуться в бой" : "Подготовить бой"}
            </Link>
            <Link href={place ? `/story/locations?loc=${place.id}` : "/story"} className="btn min-h-11 px-4">
              <Ico n="scroll" /> {place ? "Открыть локацию" : "Открыть сюжет"}
            </Link>
          </div>
        </div>
      </section>

      {heroes.length > 0 ? (
        <section aria-label="Партия" className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,13.5rem),1fr))]">
          {heroes.map(({ id, s }) => {
            const app = isAppHero(id, s);
            const online = (ageMs(id) ?? Infinity) < ONLINE_MS;
            return (
              <Link key={id} href={`/characters/${id}`} className="card block p-3.5 hover:bg-panel-2">
                <div className="flex items-center gap-3">
                  <Crest id={id} role={s.className} />
                  <div className="min-w-0 leading-tight">
                    <b className="block truncate font-display text-xl">{s.name || "Без имени"}</b>
                    <span className="block truncate text-sm text-muted">
                      {[s.className, `ур. ${s.level}`].filter(Boolean).join(", ")}
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-sm">
                  {app && (
                    <>
                      <i className="h-2 w-2 rounded-full" style={{ background: online ? "#4fd1b0" : "#ff6b5e" }} />
                      <span className="text-muted">{online ? "на связи" : "не в сети"}</span>
                    </>
                  )}
                  <b className="ml-auto">
                    {s.hpCurrent} / {s.hpMax}
                  </b>
                </div>
                <HpBar hp={s.hpCurrent} max={s.hpMax} className="mt-1.5" />
              </Link>
            );
          })}
        </section>
      ) : (
        <section className="card flex flex-wrap items-center gap-3 p-5">
          <p className="min-w-0 flex-1">В партии пока никого. Подключите игроков по QR-коду или заведите героя сами.</p>
          <Link href="/connect" className="btn btn-primary"><Ico n="phone" /> Подключить игрока</Link>
          <Link href="/characters" className="btn">Завести героя</Link>
        </section>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <div className="mb-1 flex items-baseline">
            <h2 className="font-display text-2xl">Рассказать</h2>
            <Link href="/story" className="ml-auto text-accent hover:underline">
              Весь сюжет{notes.length > STORY_SHOWN ? ` (${notes.length})` : ""}
            </Link>
          </div>
          {notes.length === 0 ? (
            <p className="py-3 text-muted">Нерассказанных заметок нет. Зацепки, послания божеств и награды записываются в «Сюжете».</p>
          ) : (
            <ul>
              {notes.slice(0, STORY_SHOWN).map((x) => (
                <li key={x.id} className="flex items-center gap-3 border-t border-border/60 py-2.5 first:border-t-0">
                  <span className="shrink-0 self-start pt-0.5" style={{ color: STORY_META[x.kind].color }} title={STORY_META[x.kind].label}>
                    <Ico e={STORY_META[x.kind].icon} size={21} />
                  </span>
                  <Link href={`/story${x.characterId ? `?h=${x.characterId}` : "?h=party"}`} className="min-w-0 flex-1 leading-tight hover:text-accent">
                    <b className="block truncate">{x.title}</b>
                    <span className="block truncate text-sm text-muted">{[x.characterId ? heroName.get(x.characterId) : "вся партия", x.trigger].filter(Boolean).join(" · ")}</span>
                  </Link>
                  <form action={setStoryFlag.bind(null, x.id, "told", true)}>
                    <button className="btn btn-ghost">Рассказано</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          {threats.length > 0 && (
            <section className="card p-4">
              <div className="mb-1 flex items-baseline">
                <h2 className="font-display text-2xl">Угрозы</h2>
                <Link href="/story/threats" className="ml-auto text-accent hover:underline">Все</Link>
              </div>
              {threats.map((t) => (
                <Link key={t.id} href="/story/threats" className="row-link -mx-2 w-auto">
                  <Ico n="clock" size={21} className={t.left <= 0 ? "text-blood" : "text-accent"} />
                  <span className="min-w-0 leading-tight">
                    <b className="block truncate">{t.title}</b>
                    <span className={`block text-sm ${t.left <= 0 ? "font-bold text-blood" : "text-muted"}`}>{dueText(t.left)}</span>
                  </span>
                </Link>
              ))}
            </section>
          )}
          {quests.length > 0 && (
            <section className="card p-4">
              <div className="mb-1 flex items-baseline">
                <h2 className="font-display text-2xl">Квесты в работе</h2>
                <Link href="/story/quests" className="ml-auto text-accent hover:underline">Все</Link>
              </div>
              {quests.slice(0, 4).map((q) => (
                <Link key={q.id} href="/story/quests" className="row-link -mx-2 w-auto">
                  <Ico n="target" size={21} className="text-accent" />
                  <span className="min-w-0 leading-tight">
                    <b className="block truncate">{q.title}</b>
                    <span className="block truncate text-sm text-muted">{q.goal || q.giver}</span>
                  </span>
                </Link>
              ))}
            </section>
          )}
          <section className="card p-4">
            <h2 className="mb-1 font-display text-2xl">Подготовлено</h2>
            {ready.length === 0 && <p className="py-2 text-muted">Здесь появятся сохранённые столкновения, существа из Кузницы, магазин и заготовки рыбалки.</p>}
            {ready.map((r) => (
              <Link key={r.href + r.title} href={r.href} className="row-link -mx-2 w-auto">
                <Ico n={r.icon} size={21} className="text-accent" />
                <span className="min-w-0 leading-tight">
                  <b className="block truncate">{r.title}</b>
                  <span className="block truncate text-sm text-muted">{r.sub}</span>
                </span>
              </Link>
            ))}
          </section>
          <section className="card p-4">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="font-display text-2xl">Время в мире</h2>
              <span className="ml-auto text-muted">с начала прошло {hoursText(readHours(world.id))}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                [1, "Час"],
                [8, "8 часов"],
                [24, "Сутки"],
              ].map(([h, text]) => (
                <form key={h} action={passWorldTime}>
                  <input type="hidden" name="hours" value={h} />
                  <button className="btn">+ {text}</button>
                </form>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">Уходит игрокам в приложение сразу. Другой срок можно задать в «Героях».</p>
          </section>
        </div>
      </div>
    </div>
  );
}

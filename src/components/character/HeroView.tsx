import Link from "next/link";
import type { ReactNode } from "react";
import { toggleEntry } from "@/app/actions";
import { Crest } from "@/components/Crest";
import { Ico } from "@/components/Ico";
import { HpBar, hpColor } from "@/components/PageHead";
import { PinButton } from "@/components/PinButton";
import { GiveCreature, GiveToHero } from "@/components/character/GiveItem";
import { HeroBagList } from "@/components/character/HeroBagList";
import { DeleteHero, HeroBackstory, HeroHp } from "@/components/character/HeroControls";
import { SpellSideCards, type SideGroup } from "@/components/character/SpellSideCards";
import { ABILITY_KEYS, ABILITY_LABELS, SKILLS, initiative, mod, passivePerception, saveBonus, signed, skillBonus, spellStats, type CharacterSheet } from "@/lib/character";
import { ruWords, splitDamage, type BagItem, type HeroBag } from "@/lib/hero-bag";
import { themeStyle } from "@/lib/theme-style";

const Pips = ({ left, max }: { left: number; max: number }) =>
  max > 12 ? (
    <b>{left} из {max}</b>
  ) : (
    <span className="inline-flex flex-wrap gap-1" role="img" aria-label={`осталось ${left} из ${max}`}>
      {Array.from({ length: max }, (_, i) => <i key={i} className={`h-3.5 w-3.5 rounded-full border-2 border-[#6fb6ff] ${i < left ? "bg-[#6fb6ff]" : ""}`} />)}
    </span>
  );

/** Что в этом месте: правая рука, левая рука, доспех, надето. */
function Slot({ label, items, empty = "пусто" }: { label: string; items: BagItem[]; empty?: string }) {
  return (
    <div className={`rounded-xl border px-3 py-2 leading-tight ${items.length ? "border-border bg-well" : "border-dashed border-border text-muted"}`}>
      <span className="block text-sm text-muted">{label}</span>
      {items.length === 0 && empty}
      {items.map((i, n) => (
        <span key={n} className="block break-words [&+&]:mt-1.5">
          <b>{i.name}</b>
          {(i.gist || i.charges) && <span className="block text-sm font-bold text-accent">{i.gist || `зарядов ${i.charges!.left} из ${i.charges!.max}`}</span>}
        </span>
      ))}
    </div>
  );
}

const Row = ({ name, children }: { name: ReactNode; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 border-t border-border py-2 first-of-type:border-0">
    <span className="min-w-0 break-words">{name}</span>
    <span className="shrink-0">{children}</span>
  </div>
);

/** Страница героя из приложения игрока: вместо листа — кто это, чем бьёт, что умеет и что в сумке. Правит мастер только хиты и предысторию. */
export function HeroView({ id, s, bag, spells, pinned }: { id: number; s: CharacterSheet; bag: HeroBag | null; spells: SideGroup[]; pinned: boolean }) {
  const name = s.name || "Без имени";
  const items = bag?.items ?? [];
  const at = (...places: BagItem["place"][]) => items.filter((i) => places.includes(i.place));
  const spell = spellStats(s);
  const attacks = s.attacks.filter((a) => a.name.trim());
  // Бонусы приложение считает только для того, что в руках; остальное оружие показываем отдельно, без бонусов.
  const spare = items.filter((i) => i.kind === "weapon" && i.place === null);
  const best = Math.max(...ABILITY_KEYS.map((a) => s.abilities[a]));
  const skills = SKILLS.filter((k) => s.skills[k.key] > 0).sort((a, b) => skillBonus(s, b.key) - skillBonus(s, a.key));
  const weight = items.reduce((n, i) => n + (i.place === "home" ? 0 : i.weight), 0);
  const attuned = items.filter((i) => i.attuned).length;
  const slots = s.slots.map((x, i) => ({ level: i + 1, max: x.max, left: Math.max(0, x.max - x.used) })).filter((x) => x.max > 0);
  const coins = ([["pp", "пм"], ["gp", "зм"], ["ep", "эм"], ["sp", "см"], ["cp", "мм"]] as const).filter(([k]) => k === "gp" || s.coins[k] > 0);
  const pct = s.hpMax > 0 ? (s.hpCurrent / s.hpMax) * 100 : 0;

  return (
    <div className="grid gap-3.5">
      <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3.5">
        <section className="card flex flex-col gap-4 p-4 sm:p-5" style={themeStyle(s.theme ?? null)} aria-label="Герой">
          <div className="flex items-center gap-4 sm:gap-5">
            <Crest id={id} role={s.className} size={104} />
            <div className="min-w-0 flex-1">
              <h1 className="break-words font-display text-[clamp(1.9rem,3.4vw,2.7rem)] leading-[1.05]">{name}</h1>
              <p className="text-muted">{[ruWords(s.race), ruWords(s.className), `${s.level} уровень`].filter(Boolean).join(", ")}</p>
              {s.playerName && <p className="text-muted">Играет {s.playerName}</p>}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {s.inspiration && <span className="tag">вдохновение</span>}
                {bag?.concentration && <span className="tag">концентрация: {bag.concentration}</span>}
                {!!bag?.exhaustion && <span className="tag">истощение {bag.exhaustion}</span>}
              </div>
            </div>
          </div>
          {bag && (
            <div className="grid grid-cols-2 gap-2">
              {at("both").length > 0 ? <Slot label="В двух руках" items={at("both")} /> : <><Slot label="Правая рука" items={at("main")} /><Slot label="Левая рука" items={at("off")} /></>}
              <Slot label="Доспех" items={at("armor")} empty="без доспеха" />
              <Slot label="Надето" items={at("worn")} empty="ничего" />
            </div>
          )}
        </section>

        <section className="card flex-1 p-4 sm:p-5">
          <h2 className="font-display text-2xl">В чём силён</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
            {ABILITY_KEYS.map((a) => (
              <div key={a} title={ABILITY_LABELS[a].full} className={`rounded-xl px-1 py-2 text-xs leading-snug text-muted ${s.abilities[a] === best ? "bg-accent/15" : "bg-well"}`}>
                <b className={`block font-display text-[1.75rem] leading-tight ${s.abilities[a] === best ? "text-accent" : "text-text"}`}>{signed(mod(s.abilities[a]))}</b>
                {ABILITY_LABELS[a].short} {s.abilities[a]}
                <span className="block">спас {signed(saveBonus(s, a))}</span>
              </div>
            ))}
          </div>
          {skills.length > 0 && (
            <>
              <p className="mt-3.5 text-sm text-muted">Умеет лучше всего</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {skills.map((k) => (
                  <span key={k.key} title={s.skills[k.key] === 2 ? "Компетентность" : undefined} className={`rounded-[10px] bg-panel-2 px-3 py-1 ${s.skills[k.key] === 2 ? "ring-1 ring-accent" : ""}`}>
                    {k.label} <b className="text-accent">{signed(skillBonus(s, k.key))}</b>
                  </span>
                ))}
              </div>
            </>
          )}
        </section>
        </div>

        <div className="flex flex-col gap-3.5">
          <section className="card p-4 sm:p-5" aria-label="Хиты">
            <p className="font-display text-[3.4rem] leading-none" style={{ color: hpColor(pct) }}>
              {s.hpCurrent} <span className="text-2xl font-medium text-muted">из {s.hpMax} хитов</span>
              {s.hpTemp > 0 && <span className="text-2xl text-[#6fb6ff]"> +{s.hpTemp} врем.</span>}
            </p>
            <HpBar hp={s.hpCurrent} max={s.hpMax} className="mt-3" />
            {s.hpCurrent === 0 && (s.deathSuccess > 0 || s.deathFail > 0) && <p className="mt-2">Спасброски от смерти: успехов {s.deathSuccess}, провалов {s.deathFail}</p>}
            <HeroHp id={id} />
          </section>
          <dl className="grid grid-cols-4 gap-2 text-center">
            {[
              [s.ac, "Защита (КД)"],
              [signed(initiative(s)), "Инициатива"],
              [passivePerception(s), "Замечает сам"],
              spell ? [spell.dc, "Сл заклинаний"] : [s.speed, "Скорость, фт"],
            ].map(([v, l]) => (
              <div key={l} className="card flex flex-col-reverse justify-end px-1 py-2.5">
                <dt className="text-xs leading-tight text-muted">{l}</dt>
                <dd className="font-display text-3xl leading-tight">{v}</dd>
              </div>
            ))}
          </dl>
          <section className="card flex-1 p-4 sm:p-5">
            <h2 className="mb-1 font-display text-2xl">Чем бьёт</h2>
            {attacks.length === 0 && <p className="text-muted">В руках ничего нет.</p>}
            {attacks.map((a, i) => {
              const d = splitDamage(a.damage);
              return (
                <div key={i} className="flex items-center gap-4 border-t border-border py-2 leading-tight first-of-type:border-0">
                  <b className="min-w-0 flex-1 break-words">{a.name}</b>
                  <span className="text-right"><b className="block font-display text-[1.35rem]">{a.bonus || "—"}</b><span className="text-xs text-muted">попасть</span></span>
                  {d.dice && <span className="min-w-20 text-right"><b className="block font-display text-[1.35rem]">{d.dice}</b><span className="text-xs text-muted">{d.type || "урон"}</span></span>}
                </div>
              );
            })}
            {spare.length > 0 && <p className="mt-2 text-sm text-muted">В рюкзаке: {spare.map((i) => `${i.name}${i.qty > 1 ? ` ×${i.qty}` : ""}${i.gist ? ` (${i.gist})` : ""}`).join("; ")}</p>}
          </section>
        </div>
      </div>

        <section className="card p-4 sm:p-5">
          <h2 className="mb-1 font-display text-2xl">Умения</h2>
          {slots.map((x) => <Row key={x.level} name={`Ячейки ${x.level} круга`}><Pips left={x.left} max={x.max} /></Row>)}
          {bag?.resources.map((r) => <Row key={r.name} name={r.name}><Pips left={r.left} max={r.max} /></Row>)}
          {bag ? (
            <div className="mt-2 flex flex-wrap items-start gap-2">
              {bag.features.map((f, i) =>
                f.text ? (
                  <details key={i} className="rounded-[10px] bg-panel-2 px-3 py-1 text-sm open:w-full">
                    <summary className="list-none">{f.name}</summary>
                    <p className="mt-1.5 whitespace-pre-wrap pb-1 text-muted">{f.text}</p>
                  </details>
                ) : (
                  <span key={i} className="rounded-[10px] bg-panel-2 px-3 py-1 text-sm">{f.name}</span>
                ),
              )}
            </div>
          ) : (
            <p className="whitespace-pre-wrap">{s.features || <span className="text-muted">Игрок пока ничего не прислал.</span>}</p>
          )}
        </section>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <h2 className="font-display text-2xl">Сумка</h2>
          <span className="flex flex-wrap items-baseline gap-x-3">
            <Ico n="coins" className="self-center text-[#f0c667]" />
            {coins.map(([k, l]) => <span key={k}><b className="font-display text-2xl">{s.coins[k]}</b> {l}</span>)}
          </span>
          {bag && <span className="text-muted">Вес вещей: {String(Math.round(weight * 10) / 10).replace(".", ",")} фнт</span>}
          {bag && <span className="text-muted">Настроено: {attuned} из 3</span>}
        </div>
        {bag ? <HeroBagList items={items} /> : <p className="mt-2 whitespace-pre-wrap">{s.equipment || <span className="text-muted">Игрок пока не прислал список вещей.</span>}</p>}
        <div className="mt-4 grid items-start gap-2 sm:grid-cols-2 lg:max-w-2xl">
          <GiveToHero heroId={id} heroName={name} />
          <GiveCreature heroId={id} heroName={name} />
        </div>
      </section>

      {!!bag?.creatures.length && (
        <section className="card p-4 sm:p-5">
          <h2 className="font-display text-2xl">Звери и спутники</h2>
          <ul className="mt-3 grid items-start gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
            {bag.creatures.map((c, i) => (
              <li key={i} className="rounded-xl bg-well px-3.5 py-3">
                <div className="flex items-center gap-3">
                  <Ico n="claw" size={24} className="shrink-0 text-accent" />
                  <b className="min-w-0 flex-1 break-words text-lg leading-tight">{c.name}</b>
                  {c.inBattle && <span className="tag !bg-accent/15 !text-accent">в бою</span>}
                </div>
                <p className="mt-1 text-muted">Хиты <b className="text-text">{c.inBattle ? `${c.hp} / ${c.maxHp}` : c.maxHp}</b>, КД <b className="text-text">{c.ac}</b>{c.speeds && `, ${c.speeds}`}</p>
                <div className="mt-2 flex flex-wrap items-start gap-1.5">
                  {[...c.actions, ...c.traits.map((t) => ({ ...t, gist: "" }))].map((a, n) => (
                    <details key={n} className="rounded-[10px] bg-panel-2 px-2.5 py-1 text-sm open:w-full">
                      <summary className="list-none">{a.name}{a.gist && <b className="ml-1.5 text-accent">{a.gist}</b>}</summary>
                      {a.text && <p className="mt-1.5 whitespace-pre-wrap pb-1 text-muted">{a.text}</p>}
                    </details>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <HeroBackstory id={id} sheet={s} />

      {spells.length > 0 && (
        <details className="card p-4 sm:p-5">
          <summary className="font-display text-2xl">Заклинания ({spells.reduce((n, g) => n + g.items.length, 0)})</summary>
          <div className="mt-4 grid items-start gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,24rem),1fr))]">
            {spells.map((g) => <SpellSideCards key={g.level} title={g.level === 0 ? "Заговоры" : `${g.level} круг`} groups={[g]} />)}
          </div>
        </details>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href={`/story?h=${id}`} className="btn"><Ico n="scroll" /> Сюжет героя</Link>
        <PinButton pinned={pinned} toggle={toggleEntry.bind(null, "hero", String(id))} />
        <span className="ml-auto"><DeleteHero id={id} name={name} /></span>
      </div>
    </div>
  );
}

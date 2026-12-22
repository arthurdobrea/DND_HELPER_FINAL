import { abilityMod, formatSpeed, type Monster, type NamedDesc } from "@/lib/open5e";
import { ABILITY_SHORT_RU, STAT_LABELS, creatureLineRu, formatSpeedRu, skillRu } from "@/lib/translate/static";
import type { Lang } from "@/lib/translate/view";
import { RichText } from "./RichText";

const ABILITIES = [
  ["STR", "strength"],
  ["DEX", "dexterity"],
  ["CON", "constitution"],
  ["INT", "intelligence"],
  ["WIS", "wisdom"],
  ["CHA", "charisma"],
] as const;

const EN_LABELS = {
  ac: "Armor Class",
  hp: "Hit Points",
  speed: "Speed",
  saves: "Saving Throws",
  skills: "Skills",
  vulnerabilities: "Damage Vulnerabilities",
  resistances: "Damage Resistances",
  immunities: "Damage Immunities",
  conditionImmunities: "Condition Immunities",
  senses: "Senses",
  languages: "Languages",
  challenge: "Challenge",
  actions: "Actions",
  bonusActions: "Bonus Actions",
  reactions: "Reactions",
  legendaryActions: "Legendary Actions",
  source: "Source",
};

function Line({ label, value }: { label: string; value?: string | number | null }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <p>
      <span className="font-bold text-[var(--sb-rule)]">{label}</span> {value}
    </p>
  );
}

function Section({ title, items, intro }: { title: string; items?: NamedDesc[] | null; intro?: string }) {
  if (!items?.length) return null;
  return (
    <section className="mt-3">
      <h3 className="mt-4 border-t-2 border-[var(--sb-rule)]/25 pt-3 font-display text-xl text-[var(--sb-rule)]">{title}</h3>
      {intro && <RichText text={intro} className="mt-1" />}
      <div className="mt-1 space-y-1.5">
        {items.map((a, i) => (
          <div key={i}>
            <span className="font-bold">{a.name}.</span> <RichText text={a.desc} className="inline [&>p]:inline" />
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Статблок монстра. lang="ru" — подписи по-русски (тексты способностей приходят уже переведёнными
 * из localize(), если перевод есть в кэше).
 */
export function StatBlock({ m, lang = "ru" }: { m: Monster; lang?: Lang }) {
  const ru = lang === "ru";
  const L = ru ? STAT_LABELS : EN_LABELS;
  const saves = ABILITIES.map(([label, key]) => {
    const v = m[`${key}_save` as keyof Monster] as number | null | undefined;
    return v != null ? `${ru ? ABILITY_SHORT_RU[key] : label} ${v >= 0 ? "+" : ""}${v}` : null;
  })
    .filter(Boolean)
    .join(", ");
  const skills = Object.entries(m.skills ?? {})
    .map(([k, v]) => `${ru ? skillRu(k) : `${k[0].toUpperCase()}${k.slice(1)}`} ${v >= 0 ? "+" : ""}${v}`)
    .join(", ");

  return (
    <article className="page-card">
      <h2 className="font-display text-[1.95rem] leading-tight text-[var(--sb-rule)]">{m.name}</h2>
      <p className="opacity-70">
        {ru ? (
          creatureLineRu(m)
        ) : (
          <>
            {m.size} {m.type.toLowerCase()}
            {m.subtype ? ` (${m.subtype})` : ""}
            {m.alignment ? `, ${m.alignment}` : ""}
          </>
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
        {[
          [m.armor_class, ru ? "КД" : "AC", m.armor_desc],
          [m.hit_points, ru ? "хитов" : "HP", m.hit_dice],
          [m.challenge_rating, ru ? "опасность" : "CR", null],
        ].map(([v, l, d]) => (
          <span key={String(l)} className="whitespace-nowrap">
            <b className="mr-1 font-display text-2xl text-[var(--sb-rule)]">{v}</b>
            {l}
            {d && <span className="opacity-65"> ({d})</span>}
          </span>
        ))}
      </div>
      <p className="mt-1.5">
        {L.speed} {ru ? formatSpeedRu(m.speed) : formatSpeed(m.speed)}
      </p>
      <div className="my-3.5 grid grid-cols-6 border-y-2 border-[var(--sb-rule)] py-2.5 text-center">
        {ABILITIES.map(([label, key]) => (
          <div key={key}>
            <div className="text-sm opacity-65">{ru ? ABILITY_SHORT_RU[key] : label}</div>
            <div className="font-display text-2xl leading-tight">{m[key]}</div>
            <div className="text-sm opacity-65">{abilityMod(m[key])}</div>
          </div>
        ))}
      </div>
      <Line label={L.saves} value={saves} />
      <Line label={L.skills} value={skills} />
      <Line label={L.vulnerabilities} value={m.damage_vulnerabilities} />
      <Line label={L.resistances} value={m.damage_resistances} />
      <Line label={L.immunities} value={m.damage_immunities} />
      <Line label={L.conditionImmunities} value={m.condition_immunities} />
      <Line label={L.senses} value={m.senses} />
      <Line label={L.languages} value={m.languages || "—"} />
      {m.special_abilities?.length ? (
        <div className="mt-4 space-y-1.5 border-t-2 border-[var(--sb-rule)]/25 pt-3">
          {m.special_abilities.map((a, i) => (
            <div key={i}>
              <span className="font-bold">{a.name}.</span>{" "}
              <RichText text={a.desc} className="inline [&>p]:inline" />
            </div>
          ))}
        </div>
      ) : null}

      <Section title={L.actions} items={m.actions} />
      <Section title={L.bonusActions} items={m.bonus_actions} />
      <Section title={L.reactions} items={m.reactions} />
      <Section title={L.legendaryActions} items={m.legendary_actions} intro={m.legendary_desc} />

      {m.document__title && (
        <p className="mt-4 text-xs italic opacity-60">
          {L.source}: {m.document__title}
        </p>
      )}
    </article>
  );
}

import { Ico } from "@/components/Ico";
import Link from "next/link";
import { initiative, passivePerception, signed, spellStats, type CharacterSheet } from "@/lib/character";
import { Crest } from "@/components/Crest";
import { HpBar } from "@/components/PageHead";
import { QuickHp } from "@/components/character/QuickHp";
import { PresenceCard } from "@/components/character/PresenceCard";
import { ageMs } from "@/lib/presence";
import { PinButton } from "@/components/PinButton";
import { toggleEntry } from "@/app/actions";
import { GiveToHero } from "@/components/character/GiveItem";

/** Карточка героя игрока: имя, хиты, КД и прочее; бабл связи и тема игрока (PresenceCard). */
export function HeroCard({ id, s, pinned, manual = false }: { id: number; s: CharacterSheet; pinned: boolean; /** Ведёт мастер, приложения игрока нет: связь не показываем. */ manual?: boolean }) {
  const spell = spellStats(s);
  return (
    <PresenceCard
      id={id}
      ageMs={ageMs(id)}
      theme={s.theme ?? null}
      manual={manual}
      foot={
        <div className="mt-3 space-y-2">
          <div className="flex gap-2">
            <Link href={`/characters/${id}`} className="btn flex-1"><Ico n="file" /> Лист</Link>
            <Link href={`/story?h=${id}`} className="btn flex-1"><Ico n="scroll" /> Сюжет</Link>
          </div>
          <GiveToHero heroId={id} heroName={s.name || "герою"} />
          <PinButton pinned={pinned} toggle={toggleEntry.bind(null, "hero", String(id))} />
        </div>
      }
      head={
        <div className="flex items-center gap-3.5">
          <Crest id={id} role={s.className} size={56} />
          <div className="min-w-0 flex-1 leading-tight">
            <Link href={`/characters/${id}`} className="block truncate font-display text-[1.7rem] hover:text-accent">
              {s.name || "Без имени"}
            </Link>
            <div className="truncate text-muted">{[s.race, s.className, `ур. ${s.level}`].filter(Boolean).join(", ")}</div>
            {s.playerName && <div className="truncate text-sm text-muted">Игрок: {s.playerName}</div>}
          </div>
        </div>
      }
    >
      <div className="mt-3 flex items-center gap-2">
        <div className="min-w-0 flex-1 font-display text-3xl leading-none">
          {s.hpCurrent} <span className="text-lg font-medium text-muted">/ {s.hpMax}</span>
          {s.hpTemp > 0 && <span className="text-lg text-[#6fb6ff]"> +{s.hpTemp}</span>}
        </div>
        <QuickHp id={id} />
      </div>
      <HpBar hp={s.hpCurrent} max={s.hpMax} className="mt-2" />

      <div className="mt-3 grid grid-cols-4 gap-2 text-center">
        {[
          ["КД", s.ac],
          ["Иниц.", signed(initiative(s))],
          ["Вним.", passivePerception(s)],
          ["Сл закл.", spell ? spell.dc : "—"],
        ].map(([l, v]) => (
          <div key={l} className="rounded-[11px] bg-white/5 py-1.5" style={{ backgroundImage: "var(--tile-img, none)" }}>
            <div className="font-display text-2xl leading-tight">{v}</div>
            <div className="text-xs text-muted">{l}</div>
          </div>
        ))}
      </div>
    </PresenceCard>
  );
}

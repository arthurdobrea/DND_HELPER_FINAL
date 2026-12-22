/** NPC: список и лист NPC за столом — хиты, броски атак и урона, заметки, история. */
import { useMemo, useState } from "react";
import { useApp } from "@/app";
import type { Npc } from "@/lib/store";
import { buildMonster, type ForgeDraft } from "@/lib/forge";
import { buildCards, rollDice, type AbilityCard } from "@/lib/npc-actions";
import { creatureLineRu, formatSpeedRu } from "@/lib/translate/static";
import { ABILITY_KEYS, ABILITY_LABELS, mod } from "@/lib/character";
import { profBonus } from "@/lib/cr";
import { aiNpcStory } from "@/lib/forge-ai";
import { entityToText, shareText } from "@/lib/share";
import { RichText } from "@/components/RichText";
import { Empty, Field, SectionTitle, Sheet } from "@/ui/kit";
import { blankEntity } from "./Builder";

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const SECTION_TITLE: Record<AbilityCard["section"], string> = { action: "Действия", bonus: "Бонусные действия", reaction: "Реакции", legendary: "Легендарные", special: "Особенности" };

type Roll = { id: number; label: string; detail: string; total: number; tone?: "crit" | "fail" };

export function NpcScreen() {
  const { npcs, entries, openNpcId, openNpc, saveNpc, openBuilder, setTab, toast } = useApp();
  const [picking, setPicking] = useState(false);
  const open = npcs.find((n) => n.id === openNpcId) ?? null;
  const monsters = entries.filter((e) => e.entity.kind === "monster");

  if (open) return <NpcSheet key={open.id} npc={open} onBack={() => openNpc(null)} />;

  return (
    <div className="px-4 pt-3">
      <button type="button" className="btn btn-primary w-full" onClick={() => setPicking(true)}>
        ＋ Новый NPC
      </button>
      {npcs.length === 0 ? (
        <Empty icon="🎭" title="NPC пока нет" text="Сделайте NPC из существа Кузницы или соберите его в сборщике — здесь будет лист с хитами, бросками атак и заметками." />
      ) : (
        <div className="mt-3 space-y-2 pb-4">
          {npcs.map((n) => {
            const m = buildMonster(n.draft);
            const hp = n.hp ?? m.hit_points;
            const pct = Math.max(0, Math.min(100, (hp / Math.max(1, m.hit_points)) * 100));
            return (
              <button key={n.id} type="button" className="card block w-full p-3 text-left active:bg-panel-2" onClick={() => openNpc(n.id)}>
                <div className="flex items-baseline gap-2">
                  <span className="h-display min-w-0 flex-1 truncate text-xl text-accent">{n.draft.name || "Без имени"}</span>
                  <span className="text-xs text-muted">CR {m.challenge_rating}</span>
                </div>
                <div className="truncate text-[12px] text-muted">{creatureLineRu(m)}</div>
                <div className="mt-2 flex items-center gap-2 text-[12px]">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-2">
                    <div className={`h-full ${pct > 50 ? "bg-emerald-600" : pct > 25 ? "bg-amber-500" : "bg-red-600"}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-muted">
                    {hp}/{m.hit_points}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <Sheet open={picking} onClose={() => setPicking(false)} title="Новый NPC" full>
        <div className="space-y-3 pt-1">
          <button
            type="button"
            className="btn w-full"
            onClick={() => {
              setPicking(false);
              openBuilder({ entity: blankEntity("monster") });
              toast("Соберите существо и нажмите «В NPC»");
            }}
          >
            🧩 Собрать с нуля в сборщике
          </button>
          <button
            type="button"
            className="btn w-full"
            onClick={() => {
              setPicking(false);
              setTab("forge");
            }}
          >
            🔮 Выковать в Кузнице
          </button>
          <div className="label pt-2">Из коллекции</div>
          {monsters.length === 0 && <p className="text-sm text-muted">В коллекции пока нет существ.</p>}
          {monsters.map((e) => (
            <button
              key={e.id}
              type="button"
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-panel px-3 py-2.5 text-left active:bg-panel-2"
              onClick={() => {
                if (e.entity.kind !== "monster") return;
                const n = saveNpc({ draft: structuredClone(e.entity.draft) });
                setPicking(false);
                openNpc(n.id);
              }}
            >
              <span className="text-xl">🐲</span>
              <span className="min-w-0 flex-1 truncate text-[15px]">{e.name}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function NpcSheet({ npc, onBack }: { npc: Npc; onBack: () => void }) {
  const { saveNpc, removeNpc, openBuilder, settings, toast } = useApp();
  const d = npc.draft;
  const m = useMemo(() => buildMonster(d), [d]);
  const cards = useMemo(() => buildCards(m), [m]);
  const hp = npc.hp ?? m.hit_points;
  const [amount, setAmount] = useState("");
  const [rolls, setRolls] = useState<Roll[]>([]);
  const [storyBusy, setStoryBusy] = useState(false);
  const [wish, setWish] = useState("");

  const setDraft = (p: Partial<ForgeDraft>) => saveNpc({ ...npc, draft: { ...d, ...p } });
  const setHp = (v: number) => saveNpc({ ...npc, hp: Math.max(0, Math.min(m.hit_points, v)) });
  const push = (r: Omit<Roll, "id">) => setRolls((l) => [{ ...r, id: Date.now() + Math.random() }, ...l].slice(0, 6));

  const d20 = (label: string, bonus: number) => {
    const n = 1 + Math.floor(Math.random() * 20);
    push({ label, detail: `d20 ${n} ${signed(bonus)}`, total: n + bonus, tone: n === 20 ? "crit" : n === 1 ? "fail" : undefined });
  };
  const damage = (c: AbilityCard, crit: boolean) => {
    let total = 0;
    const parts: string[] = [];
    for (const p of c.damage) {
      const dice = crit ? p.dice.replace(/^(\d+)d/, (_, n: string) => `${Number(n) * 2}d`) : p.dice;
      const r = rollDice(dice);
      if (!r) continue;
      total += r.total;
      parts.push(`${dice} [${r.rolls.join(", ")}] ${p.type}`);
    }
    push({ label: `${c.name}: ${crit ? "крит" : "урон"}`, detail: parts.join(" + "), total, tone: crit ? "crit" : undefined });
  };

  async function story() {
    setStoryBusy(true);
    try {
      const r = await aiNpcStory(settings, d, wish);
      setDraft({ name: r.name || d.name, backstory: r.backstory || d.backstory, motivation: r.motivation || d.motivation });
      setWish("");
      toast("История готова");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Не удалось");
    } finally {
      setStoryBusy(false);
    }
  }

  const pct = Math.max(0, Math.min(100, (hp / Math.max(1, m.hit_points)) * 100));
  const perception = d.skills.includes("perception") ? profBonus(d.cr) : 0;
  const n = Math.max(1, Math.round(Number(amount) || 1));
  const sections = (["action", "bonus", "reaction", "legendary", "special"] as const).filter((s) => cards.some((c) => c.section === s));

  return (
    <div className="px-4 pt-2 pb-6">
      <button type="button" className="mb-2 text-sm text-muted" onClick={onBack}>
        ← Все NPC
      </button>
      <div className="card p-4" style={{ borderTop: "3px solid var(--accent)" }}>
        <div className="h-display text-3xl leading-tight text-accent">{d.name || "Без имени"}</div>
        <div className="text-[13px] text-muted italic">{creatureLineRu(m)} · CR {m.challenge_rating}</div>

        {/* Хиты */}
        <div className="mt-3 flex items-end gap-3">
          <div className="h-display text-5xl leading-none">{hp}</div>
          <div className="pb-1 text-muted">/ {m.hit_points} хитов</div>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-panel-2">
          <div className={`h-full transition-all ${pct > 50 ? "bg-emerald-600" : pct > 25 ? "bg-amber-500" : "bg-red-600"}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] gap-2">
          <button type="button" className="btn btn-danger" onClick={() => setHp(hp - n)}>
            − Урон
          </button>
          <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="1" className="input w-16 text-center text-lg" />
          <button type="button" className="btn border-emerald-800/60 text-emerald-300" onClick={() => setHp(hp + n)}>
            + Лечение
          </button>
        </div>
        {hp !== m.hit_points && (
          <button type="button" className="mt-2 w-full text-center text-xs text-muted" onClick={() => setHp(m.hit_points)}>
            ↺ полные хиты
          </button>
        )}

        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
          {[
            ["КД", String(m.armor_class)],
            ["Иниц.", signed(mod(d.scores.dex))],
            ["Пасс. вн.", String(10 + mod(d.scores.wis) + perception)],
            ["БМ", signed(profBonus(d.cr))],
          ].map(([l, v]) => (
            <button key={l} type="button" className="rounded-xl bg-panel-2 py-1.5" onClick={() => l === "Иниц." && d20("Инициатива", mod(d.scores.dex))}>
              <div className="h-display text-xl leading-tight">{v}</div>
              <div className="text-[10px] text-muted">{l}</div>
            </button>
          ))}
        </div>
        <div className="mt-2 text-[12px] text-muted">Скорость: {formatSpeedRu(m.speed)}</div>
        <div className="mt-2 grid grid-cols-6 gap-1 text-center">
          {ABILITY_KEYS.map((k) => (
            <button key={k} type="button" className="rounded-lg bg-panel-2 py-1" onClick={() => d20(`Проверка ${ABILITY_LABELS[k].short}`, mod(d.scores[k]))}>
              <div className="text-[10px] text-muted">{ABILITY_LABELS[k].short}</div>
              <div className="text-[15px] font-semibold">{signed(mod(d.scores[k]))}</div>
            </button>
          ))}
        </div>
      </div>

      {rolls.length > 0 && (
        <div className="sticky top-0 z-10 mt-3 space-y-1 rounded-2xl border border-accent/40 bg-panel/95 p-2 backdrop-blur">
          {rolls.map((r, i) => (
            <div key={r.id} className={`flex items-center gap-2 ${i ? "text-[12px] opacity-60" : "text-[14px]"}`}>
              <span className="min-w-0 flex-1 truncate">
                {r.label} <span className="text-muted">· {r.detail}</span>
              </span>
              <b className={`h-display text-2xl ${r.tone === "crit" ? "text-amber-300" : r.tone === "fail" ? "text-red-400" : "text-accent"}`}>{r.total}</b>
            </div>
          ))}
        </div>
      )}

      {sections.map((s) => (
        <div key={s}>
          <SectionTitle>{SECTION_TITLE[s]}</SectionTitle>
          <div className="space-y-2">
            {cards
              .filter((c) => c.section === s)
              .map((c, i) => (
                <div key={i} className="card p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold">{c.name}</span>
                    {c.usage && <span className="rounded bg-panel-2 px-1.5 text-[11px] text-muted">{c.usage}</span>}
                    {c.saveDc && <span className="rounded bg-red-950/60 px-1.5 text-[11px] text-red-200">Сл {c.saveDc}</span>}
                  </div>
                  {(c.attack || c.damage.length > 0) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.attack && (
                        <button type="button" className="btn min-h-9 px-3 text-sm" onClick={() => d20(`${c.name}: попадание`, c.attack!.bonus)}>
                          🎯 {signed(c.attack.bonus)}
                        </button>
                      )}
                      {c.damage.length > 0 && (
                        <button type="button" className="btn min-h-9 px-3 text-sm" onClick={() => damage(c, false)}>
                          🎲 {c.damage.map((p) => p.dice).join(" + ")}
                        </button>
                      )}
                      {c.attack && c.damage.length > 0 && (
                        <button type="button" className="btn min-h-9 px-3 text-sm text-amber-300" onClick={() => damage(c, true)}>
                          💥 крит
                        </button>
                      )}
                    </div>
                  )}
                  <details className="mt-1.5 text-[13px] text-muted">
                    <summary className="cursor-pointer">описание</summary>
                    <RichText text={c.desc} className="mt-1 leading-relaxed text-text/90" />
                  </details>
                </div>
              ))}
          </div>
        </div>
      ))}

      <SectionTitle>История</SectionTitle>
      <div className="space-y-2">
        <Field label="Мотивация">
          <textarea key={`mot-${d.motivation}`} defaultValue={d.motivation} onBlur={(e) => e.target.value !== d.motivation && setDraft({ motivation: e.target.value })} rows={2} className="input resize-y text-[14px]" />
        </Field>
        <Field label="Предыстория">
          <textarea key={`bs-${d.backstory}`} defaultValue={d.backstory} onBlur={(e) => e.target.value !== d.backstory && setDraft({ backstory: e.target.value })} rows={5} className="input resize-y text-[14px] leading-relaxed" />
        </Field>
        <div className="flex gap-2">
          <input value={wish} onChange={(e) => setWish(e.target.value)} placeholder="Пожелание к истории (необяз.)" className="input py-2 text-[14px]" />
          <button type="button" className={`btn shrink-0 px-3 ${storyBusy ? "forging" : ""}`} disabled={storyBusy || !settings.apiKey} onClick={() => void story()}>
            {storyBusy ? "…" : "✨ ИИ"}
          </button>
        </div>
        <Field label="Заметки мастера">
          <textarea defaultValue={npc.notes} onBlur={(e) => e.target.value !== npc.notes && saveNpc({ ...npc, notes: e.target.value })} rows={4} placeholder="Где встречен, что знает, отношение к героям…" className="input resize-y text-[14px]" />
        </Field>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary col-span-2" onClick={() => openBuilder({ entity: { kind: "monster", draft: structuredClone(d) }, npcId: npc.id })}>
          🧩 Править в сборщике
        </button>
        <button
          type="button"
          className="btn"
          onClick={() =>
            void shareText(d.name, `${entityToText({ kind: "monster", draft: d })}${d.motivation ? `\n\nМотивация. ${d.motivation}` : ""}${d.backstory ? `\nПредыстория. ${d.backstory}` : ""}`).then(
              (r) => r === "copied" && toast("Текст скопирован"),
            )
          }
        >
          📤 Поделиться
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            if (!confirm(`Удалить NPC «${d.name}»?`)) return;
            removeNpc(npc.id);
            onBack();
          }}
        >
          🗑 Удалить
        </button>
      </div>
    </div>
  );
}

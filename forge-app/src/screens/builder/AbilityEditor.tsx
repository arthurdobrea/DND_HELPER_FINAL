/** Редактор одной способности существа (нижний лист): атака, область со спасброском, текст, колдовство. */
import { ABIL_FULL, DMG_ADJ, SECTION_LABEL, USAGES, attackNumbers, abilityView, diceAvg, saveDc, type ForgeAbility, type ForgeDraft, type Section, type SpellEntry } from "@/lib/forge";
import { ABILITY_KEYS, type AbilityKey } from "@/lib/character";
import { Chip, Field, Sheet, Stepper } from "@/ui/kit";

const SECTIONS: Section[] = ["action", "bonus", "reaction", "legendary", "special"];
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const DMG_RU = DMG_ADJ;

function AbilSelect({ value, onChange, only }: { value: AbilityKey; onChange: (k: AbilityKey) => void; only?: readonly AbilityKey[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as AbilityKey)} className="input py-2 text-[14px]">
      {(only ?? ABILITY_KEYS).map((k) => (
        <option key={k} value={k}>
          {ABIL_FULL[k]}
        </option>
      ))}
    </select>
  );
}
function DmgSelect({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="input py-2 text-[14px]">
      {Object.entries(DMG_RU).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}
function UsageSelect({ value, onChange }: { value: string; onChange: (u: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="input py-2 text-[14px]">
      {USAGES.map((u) => (
        <option key={u} value={u}>
          {u || "без ограничений"}
        </option>
      ))}
    </select>
  );
}

export function AbilityEditor({ a, d, onChange, onDelete, onDuplicate, onClose }: { a: ForgeAbility; d: ForgeDraft; onChange: (a: ForgeAbility) => void; onDelete: () => void; onDuplicate: () => void; onClose: () => void }) {
  const upd = (p: Record<string, unknown>) => onChange({ ...a, ...p } as ForgeAbility);
  const preview = abilityView(d, a);
  const icon = { attack: "⚔️", save: "💥", text: "📜", spells: "🪄" }[a.kind];
  return (
    <Sheet
      open
      onClose={onClose}
      title={`${icon} ${a.kind === "spells" ? "Колдовство" : a.name || "Способность"}`}
      full
      footer={
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className="btn btn-danger px-2 text-sm" onClick={onDelete}>
            🗑 Удалить
          </button>
          <button type="button" className="btn px-2 text-sm" onClick={onDuplicate}>
            ⧉ Копия
          </button>
          <button type="button" className="btn btn-primary px-2 text-sm" onClick={onClose}>
            Готово
          </button>
        </div>
      }
    >
      <div className="space-y-3 pt-1">
        {a.kind !== "spells" && (
          <>
            <Field label="Название">
              <input value={a.name} onChange={(e) => upd({ name: e.target.value })} className="input font-semibold" />
            </Field>
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              {SECTIONS.filter((s) => a.kind === "text" || s !== "special").map((s) => (
                <Chip key={s} on={a.section === s} onClick={() => upd({ section: s })}>
                  {SECTION_LABEL[s]}
                </Chip>
              ))}
            </div>
          </>
        )}

        {a.kind === "attack" && (
          <>
            <div className="flex flex-wrap gap-1.5">
              <Chip on={!a.ranged} onClick={() => upd({ ranged: false, reach: a.reach || "5 фт." })}>
                🗡 Рукопашная
              </Chip>
              <Chip on={a.ranged} onClick={() => upd({ ranged: true, reach: /\//.test(a.reach) ? a.reach : "80/320 фт." })}>
                🏹 Дальнобойная
              </Chip>
              <Chip on={a.spell} onClick={() => upd({ spell: !a.spell })}>
                ✨ заклинанием
              </Chip>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Характеристика">
                <AbilSelect value={a.abil} onChange={(k) => upd({ abil: k })} />
              </Field>
              <Field label={a.ranged ? "Дистанция" : "Досягаемость"}>
                <input value={a.reach} onChange={(e) => upd({ reach: e.target.value })} className="input py-2 text-[14px]" />
              </Field>
              <Field label="Кости урона">
                <input value={a.dice} onChange={(e) => upd({ dice: e.target.value.replace(/\s/g, "") })} placeholder="2d6" className="input py-2 text-[14px]" />
              </Field>
              <Field label="Тип урона">
                <DmgSelect value={a.dmgType} onChange={(k) => upd({ dmgType: k })} />
              </Field>
              <Field label="Доп. урон">
                <input value={a.extraDice} onChange={(e) => upd({ extraDice: e.target.value.replace(/\s/g, "") })} placeholder="нет" className="input py-2 text-[14px]" />
              </Field>
              <Field label="Тип доп. урона">
                <DmgSelect value={a.extraType} onChange={(k) => upd({ extraType: k })} />
              </Field>
            </div>
            <Field label="Ограничение">
              <UsageSelect value={a.usage} onChange={(u) => upd({ usage: u })} />
            </Field>
            <p className="text-sm text-accent">
              {signed(attackNumbers(d, a).toHit)} к попаданию · урон ≈ {attackNumbers(d, a).dmg}
            </p>
          </>
        )}

        {a.kind === "save" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Сл от">
                <AbilSelect value={a.dcAbil} onChange={(k) => upd({ dcAbil: k })} />
              </Field>
              <Field label="Спасбросок">
                <AbilSelect value={a.saveAbil} onChange={(k) => upd({ saveAbil: k })} />
              </Field>
              <Field label="Область" className="col-span-2">
                <input value={a.shape} onChange={(e) => upd({ shape: e.target.value })} placeholder="конус 30 фт." className="input py-2 text-[14px]" />
              </Field>
              <Field label="Кости урона">
                <input value={a.dice} onChange={(e) => upd({ dice: e.target.value.replace(/\s/g, "") })} className="input py-2 text-[14px]" />
              </Field>
              <Field label="Тип урона">
                <DmgSelect value={a.dmgType} onChange={(k) => upd({ dmgType: k })} />
              </Field>
            </div>
            <Chip on={a.half} onClick={() => upd({ half: !a.half })}>
              ½ урона при успехе
            </Chip>
            <Field label="Доп. эффект">
              <textarea value={a.effect} onChange={(e) => upd({ effect: e.target.value })} rows={2} className="input resize-y text-[14px]" />
            </Field>
            <Field label="Ограничение">
              <UsageSelect value={a.usage} onChange={(u) => upd({ usage: u })} />
            </Field>
            <p className="text-sm text-accent">
              Сл {saveDc(d, a)} · урон ≈ {diceAvg(a.dice)}
            </p>
          </>
        )}

        {a.kind === "text" && (
          <Field label="Описание">
            <textarea value={a.desc} onChange={(e) => upd({ desc: e.target.value })} rows={9} className="input resize-y text-[15px] leading-relaxed" />
          </Field>
        )}

        {a.kind === "spells" && (
          <>
            <Field label="Базовая характеристика">
              <AbilSelect value={a.abil} onChange={(k) => upd({ abil: k })} only={["int", "wis", "cha"] as const} />
            </Field>
            <Field label="Ячейки по кругам">
              <div className="grid grid-cols-3 gap-2">
                {a.slots.map((n, i) => (
                  <div key={i}>
                    <div className="mb-0.5 text-center text-[11px] text-muted">{i + 1} круг</div>
                    <Stepper value={n} max={9} onChange={(v) => upd({ slots: a.slots.map((x, j) => (j === i ? v : x)) })} />
                  </div>
                ))}
              </div>
            </Field>
            <Field label="Заклинания">
              <div className="space-y-2">
                {a.spells.map((s, i) => {
                  const setS = (p: Partial<SpellEntry>) => upd({ spells: a.spells.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                  return (
                    <div key={i} className="flex gap-1.5">
                      <input value={s.name} onChange={(e) => setS({ name: e.target.value })} placeholder="Огненный шар" className="input py-2 text-[14px]" />
                      <select value={s.level} onChange={(e) => setS({ level: Number(e.target.value) })} className="input w-16 shrink-0 px-2 py-2 text-[14px]">
                        {Array.from({ length: 10 }, (_, l) => (
                          <option key={l} value={l}>
                            {l === 0 ? "0" : l}
                          </option>
                        ))}
                      </select>
                      <select value={s.usage} onChange={(e) => setS({ usage: e.target.value as SpellEntry["usage"] })} className="input w-24 shrink-0 px-2 py-2 text-[13px]">
                        <option value="slot">ячейка</option>
                        <option value="will">по жел.</option>
                        <option value="1">1/день</option>
                        <option value="2">2/день</option>
                        <option value="3">3/день</option>
                      </select>
                      <button type="button" className="shrink-0 px-1 text-muted" onClick={() => upd({ spells: a.spells.filter((_, j) => j !== i) })}>
                        ✕
                      </button>
                    </div>
                  );
                })}
                <button type="button" className="btn w-full text-sm" onClick={() => upd({ spells: [...a.spells, { name: "", level: 1, usage: "slot" }] })}>
                  ＋ Заклинание
                </button>
              </div>
            </Field>
          </>
        )}

        <div className="rounded-xl border border-border bg-[var(--sb-bg)] p-3 text-[14px] leading-snug text-[var(--sb-text)]">
          <b className="italic">{preview.name}.</b> <span className="whitespace-pre-line">{preview.desc}</span>
        </div>
      </div>
    </Sheet>
  );
}

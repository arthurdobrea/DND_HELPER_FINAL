/** Сборщик заклинания: параметры, механика с уроном по таблице DMG, эффекты блоками. */
import type { Spell } from "@/lib/catalog/types";
import { CASTING_TIMES, CLASSES, CONDITIONS, DAMAGE_TYPES, SCHOOLS } from "@/lib/catalog/labels";
import { SPELL_DAMAGE, SPELL_TEMPLATES, fill, higherLevelText, type TextBlock } from "@/lib/ai-blocks";
import { Chip, Field, SectionTitle, Toggles, options } from "@/ui/kit";
import { AddBlocks, BlockList } from "./Blocks";

const SAVES: Record<string, string> = { strength: "Сила", dexterity: "Ловкость", constitution: "Телосложение", intelligence: "Интеллект", wisdom: "Мудрость", charisma: "Харизма" };

export function SpellBuilder({ s, onChange, blocks, onBlocks }: { s: Spell; onChange: (s: Spell) => void; blocks: TextBlock[]; onBlocks: (b: TextBlock[]) => void }) {
  const set = (p: Partial<Spell>) => onChange({ ...s, ...p });
  const rec = SPELL_DAMAGE[s.level] ?? SPELL_DAMAGE[1];
  const dmgWord = (DAMAGE_TYPES[s.damageTypes[0]] ?? "Огонь").toLowerCase();
  const sel = "input py-2 text-[14px]";
  return (
    <div className="space-y-1 pb-4">
      <div className="card space-y-3 p-3" style={{ borderTop: "3px solid var(--accent)" }}>
        <input value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder="Название заклинания…" className="input h-display py-2 text-2xl" />
        <div className="grid grid-cols-2 gap-2">
          <select value={s.level} onChange={(e) => set({ level: Number(e.target.value) })} className={sel}>
            <option value={0}>Заговор</option>
            {Array.from({ length: 9 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1} круг
              </option>
            ))}
          </select>
          <select value={s.school} onChange={(e) => set({ school: e.target.value })} className={sel}>
            {options(SCHOOLS)}
          </select>
          <select value={s.castingTime} onChange={(e) => set({ castingTime: e.target.value })} className={sel}>
            {options(CASTING_TIMES)}
          </select>
          <input value={s.duration} onChange={(e) => set({ duration: e.target.value })} placeholder="Длительность" className={sel} />
          <input value={s.range} onChange={(e) => set({ range: e.target.value })} placeholder="Дистанция" className={sel} />
          <input value={s.area ?? ""} onChange={(e) => set({ area: e.target.value || null })} placeholder="Область" className={sel} />
        </div>
        {s.castingTime === "reaction" && <input value={s.reactionCondition ?? ""} onChange={(e) => set({ reactionCondition: e.target.value || null })} placeholder="Условие реакции" className={sel} />}
        <div className="flex flex-wrap gap-1.5">
          <Chip on={s.components.v} onClick={() => set({ components: { ...s.components, v: !s.components.v } })}>
            В
          </Chip>
          <Chip on={s.components.s} onClick={() => set({ components: { ...s.components, s: !s.components.s } })}>
            С
          </Chip>
          <Chip on={s.components.m} onClick={() => set({ components: { ...s.components, m: !s.components.m } })}>
            М
          </Chip>
          <Chip on={s.concentration} onClick={() => set({ concentration: !s.concentration })}>
            концентрация
          </Chip>
          <Chip on={s.ritual} onClick={() => set({ ritual: !s.ritual })}>
            ритуал
          </Chip>
        </div>
        {s.components.m && <input value={s.material} onChange={(e) => set({ material: e.target.value })} placeholder="Материальный компонент" className={sel} />}
      </div>

      <SectionTitle>⚙️ Механика</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Спасбросок">
          <select value={s.save} onChange={(e) => set({ save: e.target.value })} className={sel}>
            <option value="">нет</option>
            {options(SAVES)}
          </select>
        </Field>
        <Field label="Урон (кости)">
          <input value={s.damageRoll} onChange={(e) => set({ damageRoll: e.target.value })} placeholder={rec.multi} className={sel} />
        </Field>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
        <Chip on={s.attack} onClick={() => set({ attack: !s.attack })}>
          🎯 бросок атаки
        </Chip>
        <span>DMG для {s.level ? `${s.level} круга` : "заговора"}:</span>
        <Chip onClick={() => set({ damageRoll: rec.single })}>{rec.single} цель</Chip>
        <Chip onClick={() => set({ damageRoll: rec.multi })}>{rec.multi} область</Chip>
      </div>
      <Field label="Типы урона" className="mt-3">
        <Toggles map={DAMAGE_TYPES} value={s.damageTypes} onChange={(v) => set({ damageTypes: v })} />
      </Field>
      <Field label="Состояния" className="mt-3">
        <Toggles map={CONDITIONS} value={s.conditions} onChange={(v) => set({ conditions: v })} />
      </Field>
      <Field label="Классы" className="mt-3">
        <Toggles map={CLASSES} value={s.classes} onChange={(v) => set({ classes: v })} />
      </Field>

      <SectionTitle>📜 Эффекты и описание</SectionTitle>
      <BlockList blocks={blocks} onChange={onBlocks} />
      <div className="pt-2">
        <AddBlocks templates={SPELL_TEMPLATES} title="Эффекты" onAdd={(b) => onBlocks([...blocks, b])} make={(t) => fill(t.text, { single: rec.single, multi: rec.multi, dmg: dmgWord })} />
      </div>

      <SectionTitle right={<button type="button" className="chip" onClick={() => set({ higherLevel: higherLevelText(s.level, s.attack ? "1d10" : "1d6") })}>шаблон</button>}>⬆️ Выше кругом</SectionTitle>
      <textarea value={s.higherLevel} onChange={(e) => set({ higherLevel: e.target.value })} rows={3} placeholder="Что даёт ячейка выше…" className="input resize-y text-[14px] leading-relaxed" />
    </div>
  );
}

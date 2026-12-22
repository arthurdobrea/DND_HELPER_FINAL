/** Карточка любого объекта Кузницы + быстрая правка текста. */
import { useMemo, useState } from "react";
import type { AiEntity } from "@/lib/ai-forge";
import { abilityView, buildMonster, SECTION_LABEL, type ForgeAbility, type ForgeDraft, type Section } from "@/lib/forge";
import { estimateCr, crText, CR_LIST } from "@/lib/cr";
import { StatBlock } from "@/components/StatBlock";
import { ItemCard } from "@/components/ItemCard";
import { SpellCard } from "@/components/SpellCard";
import { Field, Sheet } from "@/ui/kit";

export const KIND_ICON = { monster: "🐲", spell: "✨", item: "🗡️" } as const;
export const KIND_LABEL = { monster: "Существо", spell: "Заклинание", item: "Предмет" } as const;

export function EntityView({ e }: { e: AiEntity }) {
  const monster = useMemo(() => (e.kind === "monster" ? buildMonster(e.draft) : null), [e]);
  if (monster && e.kind === "monster") {
    return (
      <div className="space-y-2">
        <StatBlock m={monster} lang="ru" />
        <CrNote d={e.draft} />
        {(e.draft.motivation || e.draft.backstory) && (
          <div className="card space-y-1.5 p-3 text-[14px] leading-relaxed">
            {e.draft.motivation && (
              <p>
                <b className="text-accent">Мотивация.</b> {e.draft.motivation}
              </p>
            )}
            {e.draft.backstory && (
              <p>
                <b className="text-accent">Предыстория.</b> {e.draft.backstory}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }
  if (e.kind === "spell") return <SpellCard s={e.spell} />;
  if (e.kind === "item") return <ItemCard i={e.item} />;
  return null;
}

/** Расчётный CR по таблице мастера рядом с заявленным. */
export function CrNote({ d }: { d: ForgeDraft }) {
  const est = useMemo(() => estimateCr(buildMonster(d), d.multiattack), [d]);
  const gap = CR_LIST.indexOf(est.cr) - CR_LIST.indexOf(d.cr);
  const ok = Math.abs(gap) <= 1;
  return (
    <p className={`rounded-xl border p-2.5 text-[13px] leading-snug ${ok ? "border-emerald-700/50 bg-emerald-900/20 text-emerald-200" : "border-amber-700/50 bg-amber-900/20 text-amber-200"}`}>
      Расчётный CR ≈ <b>{crText(est.cr)}</b> (защита {crText(est.defCr)}, атака {crText(est.offCr)}, урон ≈ {Math.round(est.dpr)}/раунд), заявлен <b>{crText(d.cr)}</b>.
      {!ok && (gap > 0 ? " Сильнее заявленного." : " Слабее заявленного.")}
    </p>
  );
}

// ---------- Быстрая правка текста ----------

type Row = { id: string; section: Section; name: string; desc: string; orig: ForgeAbility; origName: string; origDesc: string };

const area = "input resize-y text-[15px] leading-relaxed";

/** Правка только текста: имя, описание, тексты способностей. Тронутая способность становится обычным текстом. */
export function QuickTextEdit({ e, onSave, onClose }: { e: AiEntity; onSave: (e: AiEntity) => void; onClose: () => void }) {
  const [cur, setCur] = useState<AiEntity>(() => structuredClone(e));
  const [rows, setRows] = useState<Row[]>(() =>
    e.kind === "monster"
      ? e.draft.abilities.map((a) => {
          const v = abilityView(e.draft, a);
          return { id: a.id, section: a.section, name: v.name, desc: v.desc, orig: a, origName: v.name, origDesc: v.desc };
        })
      : [],
  );
  const setRow = (id: string, p: Partial<Row>) => setRows((l) => l.map((r) => (r.id === id ? { ...r, ...p } : r)));

  function save() {
    if (cur.kind === "monster") {
      const abilities: ForgeAbility[] = rows.map((r) =>
        r.name === r.origName && r.desc === r.origDesc ? r.orig : { id: r.id, kind: "text", section: r.orig.kind === "spells" ? "special" : r.section, name: r.name.trim() || "Способность", desc: r.desc },
      );
      onSave({ kind: "monster", draft: { ...cur.draft, abilities } });
    } else onSave(cur);
  }

  return (
    <Sheet open onClose={onClose} title="✏️ Правка текста" full footer={<button type="button" className="btn btn-primary w-full" onClick={save}>💾 Сохранить</button>}>
      <div className="space-y-3 pt-1">
        {cur.kind === "monster" && (
          <>
            <Field label="Имя">
              <input value={cur.draft.name} onChange={(x) => setCur({ kind: "monster", draft: { ...cur.draft, name: x.target.value } })} className="input h-display text-xl" />
            </Field>
            <p className="text-xs text-muted">Нетронутые атаки пересчитываются сами. Если поправить текст способности, числа в ней будут ваши.</p>
            {rows.map((r) => (
              <div key={r.id} className="card space-y-2 p-3">
                <div className="flex items-center gap-2">
                  <input value={r.name} onChange={(x) => setRow(r.id, { name: x.target.value })} className="input py-2 font-semibold" />
                  <span className="shrink-0 text-[11px] text-muted">{SECTION_LABEL[r.section]}</span>
                </div>
                <textarea value={r.desc} onChange={(x) => setRow(r.id, { desc: x.target.value })} rows={Math.min(10, Math.max(3, Math.ceil(r.desc.length / 45)))} className={area} />
              </div>
            ))}
            <Field label="Мотивация">
              <textarea value={cur.draft.motivation} onChange={(x) => setCur({ kind: "monster", draft: { ...cur.draft, motivation: x.target.value } })} rows={2} className={area} />
            </Field>
            <Field label="Предыстория">
              <textarea value={cur.draft.backstory} onChange={(x) => setCur({ kind: "monster", draft: { ...cur.draft, backstory: x.target.value } })} rows={4} className={area} />
            </Field>
          </>
        )}
        {cur.kind === "item" && (
          <>
            <Field label="Название">
              <input value={cur.item.name} onChange={(x) => setCur({ kind: "item", item: { ...cur.item, name: x.target.value } })} className="input h-display text-xl" />
            </Field>
            <Field label="Описание">
              <textarea value={cur.item.desc} onChange={(x) => setCur({ kind: "item", item: { ...cur.item, desc: x.target.value } })} rows={16} className={area} />
            </Field>
          </>
        )}
        {cur.kind === "spell" && (
          <>
            <Field label="Название">
              <input value={cur.spell.name} onChange={(x) => setCur({ kind: "spell", spell: { ...cur.spell, name: x.target.value } })} className="input h-display text-xl" />
            </Field>
            <Field label="Описание">
              <textarea value={cur.spell.desc} onChange={(x) => setCur({ kind: "spell", spell: { ...cur.spell, desc: x.target.value } })} rows={12} className={area} />
            </Field>
            <Field label="На более высоких кругах">
              <textarea value={cur.spell.higherLevel} onChange={(x) => setCur({ kind: "spell", spell: { ...cur.spell, higherLevel: x.target.value } })} rows={3} className={area} />
            </Field>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Сборщик предмета: основа, оружие/доспех, свойства блоками, предпросмотр. */
import type { Item } from "@/lib/catalog/types";
import { DAMAGE_TYPES, ITEM_CATEGORIES, RARITIES } from "@/lib/catalog/labels";
import { ITEM_TEMPLATES, WEAPON_PROPS, type TextBlock } from "@/lib/ai-blocks";
import { Chip, Field, SectionTitle, Stepper, options } from "@/ui/kit";
import { AddBlocks, BlockList } from "./Blocks";

const ARMOR_CATS: Record<string, string> = { light: "Лёгкий", medium: "Средний", heavy: "Тяжёлый", shield: "Щит" };

export function ItemBuilder({ it, onChange, blocks, onBlocks }: { it: Item; onChange: (i: Item) => void; blocks: TextBlock[]; onBlocks: (b: TextBlock[]) => void }) {
  const set = (p: Partial<Item>) => onChange({ ...it, ...p });
  const sel = "input py-2 text-[14px]";
  const w = it.weapon;
  const a = it.armor;
  return (
    <div className="space-y-1 pb-4">
      <div className="card space-y-3 p-3" style={{ borderTop: "3px solid var(--accent)" }}>
        <input value={it.name} onChange={(e) => set({ name: e.target.value })} placeholder="Название предмета…" className="input h-display py-2 text-2xl" />
        <div className="grid grid-cols-2 gap-2">
          <select value={it.category} onChange={(e) => set({ category: e.target.value })} className={sel}>
            {options(ITEM_CATEGORIES)}
          </select>
          <select value={it.rarity ?? ""} onChange={(e) => set({ rarity: e.target.value || null, magic: !!e.target.value })} className={sel}>
            <option value="">немагический</option>
            {options(RARITIES)}
          </select>
          <Field label="Цена, зм">
            <Stepper value={it.price ?? 0} max={1000000} step={10} onChange={(n) => set({ price: n || null, priceEstimated: false })} />
          </Field>
          <Field label="Вес, фнт.">
            <Stepper value={it.weight ?? 0} max={10000} onChange={(n) => set({ weight: n || null })} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip on={it.attunement} onClick={() => set({ attunement: !it.attunement })}>
            🔗 требует настройки
          </Chip>
          {it.attunement && <input value={it.attunementDetail ?? ""} onChange={(e) => set({ attunementDetail: e.target.value || null })} placeholder="кем: жрецом…" className="input w-auto flex-1 py-1.5 text-[14px]" />}
        </div>
        <div className="flex gap-2">
          {!w && (
            <button type="button" className="btn flex-1 text-sm" onClick={() => set({ weapon: { damage: "1d8", damageType: "slashing", kind: "martial", properties: [] } })}>
              ⚔️ + Оружие
            </button>
          )}
          {!a && (
            <button type="button" className="btn flex-1 text-sm" onClick={() => set({ armor: { ac: "14 + модификатор Ловкости (макс. 2)", category: "medium", stealthDisadvantage: false, strength: null } })}>
              🛡️ + Доспех
            </button>
          )}
        </div>
      </div>

      {w && (
        <>
          <SectionTitle right={<button type="button" className="text-xs text-muted" onClick={() => set({ weapon: null })}>убрать</button>}>⚔️ Оружие</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Урон">
              <input value={w.damage} onChange={(e) => set({ weapon: { ...w, damage: e.target.value } })} className={sel} />
            </Field>
            <Field label="Тип урона">
              <select value={w.damageType} onChange={(e) => set({ weapon: { ...w, damageType: e.target.value } })} className={sel}>
                {options(DAMAGE_TYPES)}
              </select>
            </Field>
          </div>
          <div className="mt-2 flex gap-1.5">
            <Chip on={w.kind === "simple"} onClick={() => set({ weapon: { ...w, kind: "simple" } })}>
              простое
            </Chip>
            <Chip on={w.kind === "martial"} onClick={() => set({ weapon: { ...w, kind: "martial" } })}>
              воинское
            </Chip>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WEAPON_PROPS.map((p) => {
              const cur = w.properties.find((x) => x.name === p.name);
              return (
                <span key={p.name} className="inline-flex items-center gap-1">
                  <Chip on={!!cur} onClick={() => set({ weapon: { ...w, properties: cur ? w.properties.filter((x) => x.name !== p.name) : [...w.properties, { name: p.name, detail: p.detail ?? null, desc: "" }] } })}>
                    {p.name}
                  </Chip>
                  {cur && p.detail && (
                    <input
                      value={cur.detail ?? ""}
                      onChange={(e) => set({ weapon: { ...w, properties: w.properties.map((x) => (x.name === p.name ? { ...x, detail: e.target.value || null } : x)) } })}
                      className="input w-20 px-2 py-1 text-[13px]"
                    />
                  )}
                </span>
              );
            })}
          </div>
        </>
      )}

      {a && (
        <>
          <SectionTitle right={<button type="button" className="text-xs text-muted" onClick={() => set({ armor: null })}>убрать</button>}>🛡️ Доспех</SectionTitle>
          <div className="space-y-2">
            <input value={a.ac} onChange={(e) => set({ armor: { ...a, ac: e.target.value } })} className={sel} />
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(ARMOR_CATS).map(([k, v]) => (
                <Chip key={k} on={a.category === k} onClick={() => set({ armor: { ...a, category: k } })}>
                  {v}
                </Chip>
              ))}
              <Chip on={a.stealthDisadvantage} onClick={() => set({ armor: { ...a, stealthDisadvantage: !a.stealthDisadvantage } })}>
                помеха Скрытности
              </Chip>
            </div>
          </div>
        </>
      )}

      <SectionTitle>📜 Свойства и описание</SectionTitle>
      <BlockList blocks={blocks} onChange={onBlocks} />
      <div className="pt-2">
        <AddBlocks templates={ITEM_TEMPLATES} title="Свойства" onAdd={(b) => onBlocks([...blocks, b])} />
      </div>
    </div>
  );
}

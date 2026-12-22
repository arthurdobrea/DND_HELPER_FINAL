import type { Item } from "@/lib/catalog";
import { DAMAGE_TYPES, ITEM_CATEGORIES, RARITIES, label } from "@/lib/catalog/labels";
import { formatPrice } from "@/lib/catalog/items";
import { RichText } from "./RichText";

function Row({ k, v }: { k: string; v?: string | null }) {
  if (!v) return null;
  return (
    <p>
      <span className="font-bold text-[var(--sb-rule)]">{k}:</span> {v}
    </p>
  );
}

export function ItemCard({ i }: { i: Item }) {
  return (
    <article className="page-card">
      <h2 className="font-display text-[1.95rem] leading-tight text-[var(--sb-rule)]">{i.name}</h2>
      <p className="opacity-70">
        {label(ITEM_CATEGORIES, i.category)}
        {i.rarity && `, ${label(RARITIES, i.rarity).toLowerCase()}`}
        {i.attunement && ` (требует настройки${i.attunementDetail ? ` ${i.attunementDetail}` : ""})`}
      </p>
      <div className="my-3 h-0.5 bg-[var(--sb-rule)]" />
      <Row
        k="Цена"
        v={i.price !== null ? `${i.priceEstimated ? "≈ " : ""}${formatPrice(i.price)}${i.priceEstimated ? " (оценка по редкости, XGtE)" : ""}` : "—"}
      />
      <Row k="Вес" v={i.weight !== null ? `${i.weight} фнт.` : null} />
      {i.weapon && (
        <>
          <Row
            k="Урон"
            v={`${i.weapon.damage} ${label(DAMAGE_TYPES, i.weapon.damageType).toLowerCase()}`}
          />
          <Row k="Тип" v={i.weapon.kind === "martial" ? "Воинское оружие" : i.weapon.kind === "simple" ? "Простое оружие" : null} />
          <Row
            k="Свойства"
            v={i.weapon.properties.map((p) => (p.detail ? `${p.name} (${p.detail})` : p.name)).join(", ")}
          />
        </>
      )}
      {i.armor && (
        <>
          <Row k="КД" v={i.armor.ac} />
          <Row k="Категория" v={i.armor.category} />
          {i.armor.strength && <Row k="Требуется Сила" v={String(i.armor.strength)} />}
          {i.armor.stealthDisadvantage && <Row k="Скрытность" v="помеха" />}
        </>
      )}
      {i.desc && (
        <>
          <div className="my-3 h-0.5 bg-[var(--sb-rule)]" />
          <RichText text={i.desc} />
        </>
      )}
      <p className="mt-3 text-xs italic opacity-60">Источник: {i.source}</p>
    </article>
  );
}

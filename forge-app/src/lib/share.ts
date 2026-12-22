/** Текст объекта для «Поделиться» и экспорт резервной копии. */
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import type { AiEntity } from "@/lib/ai-forge";
import { buildMonster } from "@/lib/forge";
import { ABILITY_SHORT_RU, STAT_LABELS, creatureLineRu, formatSpeedRu, skillRu } from "@/lib/translate/static";
import { abilityMod } from "@/lib/open5e";
import { CASTING_TIMES, ITEM_CATEGORIES, RARITIES, SCHOOLS, label } from "@/lib/catalog/labels";
import { formatPrice, spellLevelLabel } from "@/lib/catalog/types";

const md = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\\n/g, "\n");

export function entityToText(e: AiEntity): string {
  if (e.kind === "item") {
    const i = e.item;
    return [
      i.name,
      [label(ITEM_CATEGORIES, i.category), i.rarity && label(RARITIES, i.rarity).toLowerCase(), i.attunement && "требует настройки"].filter(Boolean).join(", "),
      i.price ? `Цена: ${formatPrice(i.price)}` : "",
      i.weapon ? `Урон: ${i.weapon.damage}` : "",
      i.armor ? `КД: ${i.armor.ac}` : "",
      "",
      md(i.desc),
    ].filter((x) => x !== "").join("\n");
  }
  if (e.kind === "spell") {
    const s = e.spell;
    return [
      s.name,
      `${spellLevelLabel(s.level)}, ${label(SCHOOLS, s.school).toLowerCase()}`,
      `Время: ${label(CASTING_TIMES, s.castingTime)} · Дистанция: ${s.range} · Длительность: ${s.concentration ? "концентрация, " : ""}${s.duration}`,
      "",
      md(s.desc),
      s.higherLevel ? `\nНа более высоких кругах. ${md(s.higherLevel)}` : "",
    ].filter((x) => x !== "").join("\n");
  }
  const m = buildMonster(e.draft);
  const scores = (["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"] as const).map((k) => `${ABILITY_SHORT_RU[k]} ${m[k]} (${abilityMod(m[k])})`).join(" · ");
  const sec = (t: string, l?: { name: string; desc: string }[] | null) => (l?.length ? [`\n${t}`, ...l.map((a) => `${a.name}. ${md(a.desc)}`)] : []);
  return [
    m.name,
    creatureLineRu(m),
    `${STAT_LABELS.ac}: ${m.armor_class}${m.armor_desc ? ` (${m.armor_desc})` : ""} · ${STAT_LABELS.hp}: ${m.hit_points} (${m.hit_dice}) · ${STAT_LABELS.speed}: ${formatSpeedRu(m.speed)}`,
    scores,
    Object.keys(m.skills ?? {}).length ? `${STAT_LABELS.skills}: ${Object.entries(m.skills ?? {}).map(([k, v]) => `${skillRu(k)} +${v}`).join(", ")}` : "",
    m.senses ? `${STAT_LABELS.senses}: ${m.senses}` : "",
    m.languages ? `${STAT_LABELS.languages}: ${m.languages}` : "",
    `${STAT_LABELS.challenge}: ${m.challenge_rating}`,
    ...sec("Особенности", m.special_abilities),
    ...sec(STAT_LABELS.actions, m.actions),
    ...sec(STAT_LABELS.bonusActions, m.bonus_actions),
    ...sec(STAT_LABELS.reactions, m.reactions),
    ...sec(STAT_LABELS.legendaryActions, m.legendary_actions),
  ].filter((x) => x !== "").join("\n");
}

/** Поделиться текстом (на телефоне — системное меню; в браузере — копирование). */
export async function shareText(title: string, text: string): Promise<"shared" | "copied"> {
  if (Capacitor.isNativePlatform()) {
    await Share.share({ title, text, dialogTitle: title });
    return "shared";
  }
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return "shared";
    } catch {
      /* отмена */
    }
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}

/** Отправить PDF (base64): на телефоне — через «Поделиться», в браузере — скачать. */
export async function sharePdf(name: string, base64: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const res = await Filesystem.writeFile({ path: name, data: base64, directory: Directory.Cache });
    await Share.share({ title: name, url: res.uri, dialogTitle: "Сохранить PDF" });
    return;
  }
  const bin = atob(base64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Резервная копия в файл: на телефоне — сохранить и предложить «Поделиться», в браузере — скачать. */
export async function shareFile(name: string, json: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const res = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, url: res.uri, dialogTitle: "Сохранить копию" });
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

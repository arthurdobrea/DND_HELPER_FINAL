import type { SideGroup } from "@/components/character/SpellSideCards";
import { getSpells, type Spell } from "@/lib/catalog";
import type { CharacterSheet } from "@/lib/character";
import { resolveSheetSpells } from "@/lib/sheet-spells";
import { localizeMany } from "@/lib/translate/view";

/** Магия с листа по кругам, с описаниями из каталога и переводом. loc.missing — что ещё не переведено. */
export async function sheetSpellGroups(sheet: CharacterSheet) {
  const entries = resolveSheetSpells(sheet.spells, await getSpells().catch(() => []));
  const found = entries.filter((e) => e.spell).map((e) => e.spell!);
  const loc = localizeMany("spell", found, "ru");
  const localized = new Map(found.map((s, i) => [s.key, loc.entries[i]]));
  const groups: SideGroup[] = sheet.spells
    .map((_, level) => ({
      level,
      slots: level > 0 ? sheet.slots[level - 1].max : 0,
      items: entries
        .filter((e) => e.level === level)
        .map((e) => {
          const spell = e.spell ? localized.get(e.spell.key) : null;
          // Служебное поле поиска не нужно браузеру — не передаём.
          const { haystack: _h, ...rest } = spell ?? ({} as Spell);
          void _h;
          return { name: e.name, spell: spell ? rest : null };
        }),
    }))
    .filter((g) => g.items.length > 0);
  return { groups, loc };
}

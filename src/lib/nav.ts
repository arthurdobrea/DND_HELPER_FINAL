import type { IcoName } from "@/components/Ico";

export type NavItem = { href: string; label: string; icon: IcoName; /** Другие адреса этого же раздела (подсветка в меню). */ also?: string[] };

/** Разделы меню, собранные по задачам мастера. */
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: "", items: [{ href: "/table", label: "Стол мастера", icon: "table" }] },
  {
    title: "За столом",
    items: [
      { href: "/battle", label: "Бой", icon: "sword" },
      { href: "/heroes", label: "Герои", icon: "people" },
      { href: "/characters", label: "Персонажи", icon: "person" },
      { href: "/story", label: "Сюжет", icon: "scroll" },
      { href: "/maps", label: "Карты", icon: "map" },
      { href: "/show", label: "Показ", icon: "camera" },
    ],
  },
  {
    title: "Справочник",
    items: [
      { href: "/monsters", label: "Монстры", icon: "claw" },
      { href: "/spells", label: "Заклинания", icon: "spark" },
      { href: "/items", label: "Предметы", icon: "bag" },
      { href: "/books", label: "Книги и разбор", icon: "book", also: ["/parser"] },
      { href: "/world", label: "Закладки", icon: "mark" },
    ],
  },
  {
    title: "Мастерская",
    items: [
      { href: "/ai-forge", label: "Кузница", icon: "anvil" },
      { href: "/npcs/builder", label: "Сборщик", icon: "block" },
      { href: "/npcs", label: "NPC", icon: "mask" },
      { href: "/encounters", label: "Столкновения", icon: "cross" },
    ],
  },
  {
    title: "Находки",
    items: [
      { href: "/shop", label: "Магазин", icon: "shop" },
      { href: "/fishing", label: "Рыбалка", icon: "fish" },
    ],
  },
  { title: "", items: [{ href: "/connect", label: "Подключение", icon: "phone" }] },
];

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/** Страницы внутри разделов: в меню их нет, но поиск (Ctrl+K) находит. */
export const EXTRA_PAGES: NavItem[] = [
  { href: "/story/locations", label: "Локации", icon: "pin" },
  { href: "/story/quests", label: "Квесты", icon: "target" },
  { href: "/story/factions", label: "Фракции", icon: "shield" },
  { href: "/story/threats", label: "Угрозы", icon: "clock" },
  { href: "/story/ideas", label: "Имена и слухи", icon: "bulb" },
];

/** Активный пункт: самое длинное совпадение («/npcs/builder» — это Сборщик, а не NPC). */
export function activeHref(path: string): string | null {
  let best: { href: string; len: number } | null = null;
  for (const g of NAV)
    for (const i of g.items)
      for (const base of [i.href, ...(i.also ?? [])]) if (under(path, base) && base.length > (best?.len ?? 0)) best = { href: i.href, len: base.length };
  return best?.href ?? null;
}

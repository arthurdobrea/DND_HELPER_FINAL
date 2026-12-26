import Link from "next/link";

const TABS = [
  ["notes", "/story", "Заметки"],
  ["locations", "/story/locations", "Локации"],
  ["quests", "/story/quests", "Квесты"],
  ["factions", "/story/factions", "Фракции"],
  ["threats", "/story/threats", "Угрозы"],
  ["ideas", "/story/ideas", "Имена и слухи"],
] as const;

/** Разделы вкладки «Сюжет». Не помещаются в строку — переносятся на следующую. */
export function StoryTabs({ active }: { active: (typeof TABS)[number][0] }) {
  return (
    <div className="seg">
      {TABS.map(([key, href, text]) => (
        <Link key={key} href={href} data-on={active === key}>{text}</Link>
      ))}
    </div>
  );
}

import Link from "next/link";

/** Переключатель разделов вкладки «Сюжет»: заметки героев и повествование по локациям. */
export function StoryTabs({ active }: { active: "notes" | "locations" }) {
  return (
    <div className="seg">
      <Link href="/story" data-on={active === "notes"} className="min-w-28">Заметки</Link>
      <Link href="/story/locations" data-on={active === "locations"} className="min-w-28">Локации</Link>
    </div>
  );
}

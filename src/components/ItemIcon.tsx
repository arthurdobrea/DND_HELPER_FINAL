import { Ico, type IcoName } from "@/components/Ico";

export const RARITY_HEX: Record<string, string> = { common: "#d8cbd2", uncommon: "#7bdc8b", rare: "#6fb6ff", "very-rare": "#c39bff", legendary: "#ffb05c", artifact: "#ff8f6b" };

const BY_CATEGORY: [RegExp, IcoName][] = [
  [/weapon|ammun/, "sword"],
  [/armor|shield/, "shield"],
  [/potion|poison/, "flask"],
  [/scroll/, "scroll"],
  [/^ring|jewel|gem/, "gem"],
  [/wand|staff|rod|focus/, "wand"],
  [/mount|vehicle/, "compass"],
  [/tool/, "cog"],
  [/trade|coin/, "coins"],
  [/wondrous/, "star"],
];

/** Плитка предмета: рисунок по категории, цвет по редкости. */
export function ItemIcon({ category, rarity, size = 42 }: { category: string; rarity: string | null; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-[11px] bg-well" style={{ width: size, height: size, color: (rarity && RARITY_HEX[rarity]) || "#c4acb8" }}>
      <Ico n={BY_CATEGORY.find(([re]) => re.test(category))?.[1] ?? "bag"} size={size * 0.52} />
    </span>
  );
}

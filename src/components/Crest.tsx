import { Ico, type IcoName } from "@/components/Ico";

const COLORS = ["#4fd1b0", "#f3b562", "#a99bff", "#ff8f6b", "#6fb6ff", "#e58ab8", "#b9d36c"];

/** Что нарисовать на щите: по классу героя, у каждого класса свой рисунок (или по типу существа у NPC). */
const BY_WORD: [RegExp, IcoName][] = [
  [/плут|вор|rogue|ассас/i, "dagger"],
  [/паладин|paladin/i, "crown"],
  [/жрец|cleric|священ/i, "sun"],
  [/чарод|sorcer/i, "flame"],
  [/колдун|warlock/i, "eye"],
  [/волшеб|маг|wizard/i, "star"],
  [/варвар|barbar/i, "axe"],
  [/воин|боец|fighter|рыцар|страж/i, "sword"],
  [/следопыт|ranger|лучн/i, "bow"],
  [/друид|druid|растен/i, "leaf"],
  [/бард|bard/i, "feather"],
  [/монах|monk/i, "swirl"],
  [/изобрет|artific|конструкт/i, "cog"],
  [/нежит|undead/i, "skull"],
  [/дракон|dragon/i, "flame"],
  [/исчад|fiend|демон|дьявол/i, "horns"],
  [/зверь|beast/i, "paw"],
];

/** Герб-щит: цвет держится за id, рисунок подбирается по классу. */
export function Crest({ id, role = "", size = 44, kind = "pc" }: { id: number; role?: string; size?: number; kind?: "pc" | "npc" | "party" }) {
  const color = kind === "party" ? "#c4acb8" : COLORS[id % COLORS.length];
  const icon = kind === "party" ? "people" : (BY_WORD.find(([re]) => re.test(role))?.[1] ?? (kind === "npc" ? "mask" : "shield"));
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size * 1.14 }} aria-hidden="true">
      <svg viewBox="0 0 42 48" width="100%" height="100%">
        <path d="M3 3h36v20c0 12-8 19-18 23C11 42 3 35 3 23z" fill={color} />
        <path d="M21 3h18v20c0 12-8 19-18 23z" fill="#0000001f" />
        <path d="M6 6h30v17c0 10-6 16-15 20C12 39 6 33 6 23z" fill="none" stroke="#ffffff88" />
      </svg>
      <span className="absolute inset-x-0 top-[21%] flex justify-center text-[#1d0a14]">
        <Ico n={icon} size={size * 0.53} />
      </span>
    </span>
  );
}

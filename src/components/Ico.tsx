import type { CSSProperties, ReactNode } from "react";

/**
 * Единый набор значков интерфейса (сетка 24×24, контур). Значок можно взять по имени (<Ico n="sword" />)
 * или по эмодзи (<Ico e="⚔️" />): в данных (виды сюжета, уровни улова, типы врагов…) значки хранятся как эмодзи,
 * а на экране рисуются этим набором. Эмодзи, которого здесь нет, выводится как есть.
 */
const PATHS = {
  check: "M4 12.5l5 5L20 6.5",
  back: "M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3",
  hand: "M7 12V6a1.5 1.5 0 0 1 3 0v5M10 11V4.5a1.5 1.5 0 0 1 3 0V11M13 11V6a1.5 1.5 0 0 1 3 0v6M16 9a1.5 1.5 0 0 1 3 0v5c0 4-2.5 7-6.5 7S7 19 5 15l-1-2c1-1.5 2-1 3 1",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5",
  table: "M3 9h18M5 9l1.5 11M19 9l-1.5 11M7 5h10l2 4H5z",
  sword: "M20 3l-1 5-9.5 9.5-3-3L16 5zM5 13l6 6M7.5 16.5L3.5 20.5",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6M16 4.5a3.2 3.2 0 0 1 0 6M18 14.5c2 .8 3.2 2.6 3.5 5.5",
  person: "M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5c.5-4.5 3.5-6.5 7.5-6.5s7 2 7.5 6.5",
  scroll: "M6 4h11a2 2 0 0 1 2 2v9M6 4a2 2 0 0 0-2 2v2h4M8 6v12a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1H12v1a2 2 0 0 1-2 2M11.5 8.5h4M11.5 12h4",
  claw: "M5 3c1 6 1 11-1 18M12 3c1 6 1 12-1 18M19 3c1 6 1 11-1 18",
  mask: "M4 5c5-2 11-2 16 0 .5 8-2 14-8 16C6 19 3.5 13 4 5M8 10.5c1-.8 2-.8 3 0M13 10.5c1-.8 2-.8 3 0M9 15.5c2 1.3 4 1.3 6 0",
  cross: "M4 4l12 12M20 4L8 16M4 4v4M4 4h4M20 4v4M20 4h-4M14 18l3-3M7 15l3 3M17 17l3.5 3.5M7 17l-3.5 3.5",
  spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  bag: "M9 7l-2-4h10l-2 4M9 7c-4 3-5 6-5 9a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4c0-3-1-6-5-9z",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1M12 6v14",
  map: "M9 4L3 6.5v14L9 18l6 2.5 6-2.5V4l-6 2.5zM9 4v14M15 6.5v14",
  shop: "M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5",
  fish: "M3 12c4-6 11-6 15 0-4 6-11 6-15 0M18 12l3.5-4v8zM7.5 11h.01",
  hook: "M12 3v11a4 4 0 0 1-8 0l2.5 2M12 3a1.5 1.5 0 1 0 .01 0",
  mark: "M6 3h12v18l-6-4.5L6 21z",
  anvil: "M3 7h5V5h13c0 4-3 6-7 6v3h3v4H7v-4h3v-3C6 11 3.5 10 3 7M5 21h14",
  block: "M4 4h7v7H4zM13 13h7v7h-7zM13 4h7v7h-7zM4 13h7v7H4z",
  phone: "M7 2.5h10a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1M11 18.5h2",
  dice: "M12 2l9 5.5v9L12 22l-9-5.5v-9zM12 7l5.5 8h-11zM12 2v5M3 7.5L6.5 15M21 7.5L17.5 15M12 22v-7",
  more: "M4 7h16M4 12h16M4 17h16",
  plus: "M12 5v14M5 12h14",
  dagger: "M12 2l2.5 5v8h-5V7zM7 15h10M12 15v6",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  star: "M12 3l2.7 6 6.3.6-4.8 4.2 1.5 6.3L12 16.8 6.3 20.1l1.5-6.3L3 9.6 9.3 9z",
  axe: "M8 21L15 7M13 4c4-2 7 0 8 4-3 0-5 1-6 3l-4-2c1-2 2-3 2-5M9 3l3 2",
  crown: "M4 18L3 7l5 4 4-7 4 7 5-4-1 11z",
  feather: "M4 20C5 10 10 4 20 4c0 8-4 13-12 13M4 20l9-9",
  shield: "M12 3l8 3c0 7-2 12-8 15-6-3-8-8-8-15z",
  flask: "M10 3h4M10.5 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5.5-9V3M7.5 15h9",
  heart: "M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.5 2",
  gift: "M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C8 7 6 3 9 3c2 0 3 2 3 4 0-2 1-4 3-4 3 0 1 4-3 4",
  file: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5",
  world: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c-5 6-5 12 0 18M12 3c5 6 5 12 0 18",
  edit: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6",
  lock: "M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  unlock: "M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2",
  save: "M4 4h13l3 3v13H4zM8 4v5h7V4M7 20v-7h10v7",
  pin: "M12 21C6 15 5 12.5 5 10a7 7 0 0 1 14 0c0 2.5-1 5-7 11M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
  pushpin: "M9 3h6l-1 6 4 4H6l4-4zM12 13v8",
  wand: "M4 20L15 9M17 3v4M15 5h4M20 10v3M18.5 11.5h3M9 4v2M8 5h2",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3",
  flame: "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2.5-5 .2 1.7 1 2.5 2 2.8C10.5 9 11 6 12 3",
  bolt: "M13 2L5 14h6l-1 8 8-12h-6z",
  paw: "M7 8.5a1.7 2 0 1 0 0 4 1.7 2 0 0 0 0-4M12 5a1.7 2 0 1 0 0 4 1.7 2 0 0 0 0-4M17 8.5a1.7 2 0 1 0 0 4 1.7 2 0 0 0 0-4M12 12c-3 0-5 3-5 5 0 2 2 2.5 3 2 1.2-.5 2.8-.5 4 0 1.3.5 3 0 3-2s-2-5-5-5",
  swirl: "M12 12a2 2 0 1 0 2 2c0-4-6-5-7-1-1.3 5 5 8 9 5.5 5-3 4-11-2-13C9 4 5 6 4 9",
  boot: "M8 3h6v9c2 1 6 1 6 5v2H6c0-6 2-8 2-16M6 19v2h14v-2",
  refresh: "M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5",
  coins: "M9 5c3.3 0 6 1.1 6 2.5S12.3 10 9 10 3 8.9 3 7.5 5.7 5 9 5M3 7.5v8C3 17 5.7 18 9 18s6-1 6-2.5v-8M3 11.5C3 13 5.7 14 9 14s6-1 6-2.5M15 12c3 0 6 1 6 2.5V18c0 1.5-2.5 2.5-6 2.5-2 0-4-.5-5-1.2",
  skull: "M12 3C7.5 3 4 6 4 10.3c0 2.5 1.2 4.5 3 5.8V20h10v-3.9c1.8-1.3 3-3.3 3-5.8C20 6 16.5 3 12 3M8.8 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M15.2 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M10 20v-3M14 20v-3",
  gem: "M7 4h10l4 5-9 11L3 9zM3 9h18M10 4L8.2 9 12 20l3.8-11L14 4",
  dna: "M7 3c0 6 10 6 10 12v6M17 3c0 6-10 6-10 12v6M8.5 6h7M8.5 18h7",
  camera: "M4 8h4l1.5-3h5L16 8h4v12H4zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12h.01",
  cog: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2 2M16.7 16.7l2 2M5.3 18.7l2-2M16.7 7.3l2-2",
  snow: "M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5",
  leaf: "M5 19C4 9 10 4 20 4c0 11-5 16-13 14M5 21c1-6 4-9 9-11",
  horns: "M5 3c0 5 2 6 3 7M19 3c0 5-2 6-3 7M12 8c-4 0-6 3-6 6 0 4 3 7 6 7s6-3 6-7c0-3-2-6-6-6M9.5 14h.01M14.5 14h.01",
  drop: "M12 3c4 5 6 8 6 11.5a6 6 0 0 1-12 0C6 11 8 8 12 3",
  candle: "M9 11h6v10H9zM12 11V8.5M12 2c2 2.5 2 5 0 6-2-1-2-3.5 0-6",
  bug: "M12 7a4.5 5 0 0 0-4.5 5v3a4.5 5 0 0 0 9 0v-3A4.5 5 0 0 0 12 7M9 7L7 4M15 7l2-3M7.5 13H3M21 13h-4.5M8 17l-3 2.5M16 17l3 2.5M12 7v13",
  hill: "M3 20l6-12 4 7 2.5-4L21 20z",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6",
  compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M15.5 8.5l-2 5-5 2 2-5z",
  key: "M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8M11 12l9-9M16 7l3 3",
  link: "M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7L12 17",
  box: "M12 3l9 4.5v9L12 21l-9-4.5v-9zM3 7.5L12 12l9-4.5M12 12v9",
  bow: "M6 3c11 2 13 13 15 15M6 3c-1 8 4 14 15 15M4 20L14 10M4 20v-4M4 20h4",
  bone: "M8 10l6-6a2.5 2.5 0 1 1 3.5 2.5A2.5 2.5 0 1 1 20 10l-6 6M8 10a2.5 2.5 0 1 0-3.5 3.5A2.5 2.5 0 1 0 8 17M14 16a2.5 2.5 0 0 1-3 4 2.5 2.5 0 0 1-3-3M8 10l6 6",
  warn: "M12 4l9.5 16h-19zM12 10v5M12 17.5h.01",
  mail: "M3 6h18v13H3zM3 7l9 7 9-7",
  out: "M14 4h6v16h-6M4 12h11M11 8l4 4-4 4",
  ruler: "M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2",
  print: "M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z",
} as const;
export type IcoName = keyof typeof PATHS;

const BY_EMOJI: Record<string, IcoName> = {
  "🎲": "dice", "✅": "check", "↩️": "back", "➕": "plus", "⌛": "clock", "✋": "hand", "🐙": "claw", "🗡️": "sword", "✨": "spark", "🧙": "person", "📜": "scroll", "🎭": "mask", "🛡️": "shield", "🛡": "shield", "🔎": "search", "🔍": "search", "📖": "book", "✏️": "edit", "⚔️": "cross", "🗑": "trash",
  "🧩": "block", "🗺️": "map", "🔒": "lock", "🔓": "unlock", "💾": "save", "📚": "book", "🐲": "claw", "🐉": "claw", "👹": "claw", "🔮": "anvil", "📍": "pin", "🎁": "gift", "🔖": "mark", "📄": "file", "🪄": "wand", "🦸": "people",
  "💡": "bulb", "🏺": "shop", "🎣": "fish", "⭐": "star", "🌟": "star", "🔥": "flame", "📱": "phone", "👑": "crown", "🐾": "paw", "🌍": "world", "🌐": "world", "🌀": "swirl", "⚡": "bolt", "🪝": "hook", "🧱": "block", "🥾": "boot", "🔄": "refresh", "↻": "refresh",
  "📌": "pushpin", "💰": "coins", "🪙": "coins", "💎": "gem", "💜": "gem", "🔷": "gem", "💠": "gem", "💚": "heart", "💞": "heart", "💀": "skull", "☠️": "skull", "☠": "skull", "⚠": "warn", "⏱": "clock", "🕓": "clock", "⏳": "clock", "🪶": "feather", "🧬": "dna", "🧪": "flask", "🍾": "mail", "🧠": "bulb",
  "📷": "camera", "📝": "edit", "👥": "people", "🐺": "paw", "🎯": "target", "❄️": "snow", "🧊": "snow", "⚙️": "cog", "🦴": "bone", "🧭": "compass", "🧚": "wand", "🧑": "person", "🧍": "person", "🦂": "bug", "🐝": "bug", "😈": "horns", "👺": "horns", "🗿": "hill", "🖨": "print",
  "🕯️": "candle", "🔨": "anvil", "🔧": "cog", "🔗": "link", "🔑": "key", "🔋": "bolt", "📦": "box", "📏": "ruler", "👁️": "eye", "🏹": "bow", "🏘️": "shop", "🎒": "bag", "🌿": "leaf", "🌅": "sun", "💥": "flame", "💢": "bolt", "🟢": "drop", "🤺": "sword", "🌩️": "bolt", "🌬️": "swirl", "🌫️": "swirl",
};

export function Ico({ n, e, size = "1.15em", className = "", style }: { n?: IcoName; e?: string; size?: number | string; className?: string; style?: CSSProperties }) {
  const name = n ?? (e ? BY_EMOJI[e.trim()] : undefined);
  if (!name) return e ? <>{e}</> : null;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={`ico ${className}`} style={style} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

const LEAD = new RegExp(`^(${Object.keys(BY_EMOJI).sort((a, b) => b.length - a.length).join("|")})\\s*`, "u");

/** Подпись вида «🎲 Бросить» → значок из набора + текст. Для строк, которые приходят из данных или пропсов. */
export function icoText(text: string): ReactNode {
  const m = LEAD.exec(text);
  if (!m) return text;
  return (
    <>
      <Ico e={m[1]} /> {text.slice(m[0].length)}
    </>
  );
}

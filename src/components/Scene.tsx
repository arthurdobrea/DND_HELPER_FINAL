import { useId } from "react";

const SKY = [
  ["#2a1038", "#a33a5a", "#f08a6a", "#ffe3c9"],
  ["#0f2f3d", "#2f8a86", "#b5e0c2", "#ffffff"],
  ["#33101a", "#b13a24", "#ffb35a", "#ffe9c0"],
  ["#141a4a", "#4b4fa8", "#c6a4e8", "#f4efff"],
] as const;

/** Обложка мира: озеро, замок и луна. Палитра зависит от id, поэтому миры легко различать. */
export function Scene({ id, className = "" }: { id: number; className?: string }) {
  const g = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [a, b, c, moon] = SKY[Math.abs(id) % SKY.length];
  return (
    <svg viewBox="0 0 1200 420" preserveAspectRatio="xMaxYMax slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={a} />
          <stop offset=".62" stopColor={b} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
        <linearGradient id={`${g}w`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={b} />
          <stop offset="1" stopColor="#1a0a16" />
        </linearGradient>
        <linearGradient id={`${g}s`} x1="0" x2="1">
          <stop stopColor="#150713" stopOpacity=".78" />
          <stop offset=".55" stopColor="#150713" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 0h1200v420H0z" fill={`url(#${g})`} />
      <circle cx="905" cy="118" r="96" fill={moon} opacity=".12" />
      <circle cx="905" cy="118" r="64" fill={moon} />
      <path d="M0 250C90 190 150 220 230 170s120-30 190 30 130 0 200-40 150-10 220 50 150-30 220-70 100 0 140 40v210H0z" fill={b} opacity=".75" />
      <path d="M0 300c120-60 220-30 330-70s170 50 280 20 150-60 250-90l60-22 70 20c70 30 130 70 210 90v182H0z" fill="#4a1d3a" />
      <path d="M842 152V96l12-26 12 26v24h12V74l18-44 18 44v40h12V88l11-24 11 24v60l24 10v20H820v-18z" fill="#260d20" />
      <path d="M896 30l18 44v84h-14z" fill="#3a1630" />
      <path d="M892 88h7v14h-7zM850 108h6v10h-6zM933 104h6v10h-6zM908 124h6v11h-6z" fill="#ffcf7a" />
      <path d="M896 30V14l16 5-16 5" fill={c} />
      <path d="M0 330c150-20 330 8 520-6s420-24 680-4v100H0z" fill={`url(#${g}w)`} />
      <path d="M842 338h130M868 350h80M886 362h44" stroke={moon} strokeWidth="4" strokeLinecap="round" opacity=".6" />
      <path d="M560 356c60-10 180-10 260 0M980 372c70-8 140-6 200 0M640 384c50-6 120-6 170 0" stroke={c} strokeWidth="2.5" opacity=".35" fill="none" />
      <g fill="#170814">
        <path d="M0 420V300l24-46 20 46 18-60 22 66 20-40 26 154zM1200 420V286l-22-54-20 56-20-40-24 62-16-30-28 140z" />
        <path d="M700 372c20 14 62 14 86 0l-8 16h-70zM744 330v42M744 334l26 32h-26z" stroke="#170814" strokeWidth="3" />
      </g>
      <circle cx="768" cy="362" r="4" fill="#ffd98a" />
      <path d="M0 0h1200v420H0z" fill={`url(#${g}s)`} />
    </svg>
  );
}

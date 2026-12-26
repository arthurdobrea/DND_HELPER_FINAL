/** Отношение фракции к партии: от −3 до 3. */
export const ATTITUDE = [
  { value: -3, label: "Враги", color: "#ff6b5e" },
  { value: -2, label: "Злы", color: "#ff8f6b" },
  { value: -1, label: "Недоверчивы", color: "#f3b562" },
  { value: 0, label: "Безразличны", color: "#c4acb8" },
  { value: 1, label: "Благосклонны", color: "#b9d36c" },
  { value: 2, label: "Дружелюбны", color: "#4fd1b0" },
  { value: 3, label: "Союзники", color: "#6fb6ff" },
];
export const attitudeOf = (n: number) => ATTITUDE.find((a) => a.value === n) ?? ATTITUDE[3];

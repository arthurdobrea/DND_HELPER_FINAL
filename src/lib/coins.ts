/** Монеты листа: оплата с разменом. Тот же порядок, что в приложении игрока (Money.pay в Spells.kt). */
export type Purse = { cp: number; sp: number; ep: number; gp: number; pp: number };
const KINDS = [["cp", 1], ["sp", 10], ["ep", 50], ["gp", 100], ["pp", 1000]] as const;

export const purseCp = (p: Purse) => KINDS.reduce((n, [k, v]) => n + p[k] * v, 0);

/** Кошелёк после оплаты cp медных: сначала целые монеты от мелких к крупным, остаток — разменом одной. null — не хватает. */
export function pay(p: Purse, cp: number): Purse | null {
  if (purseCp(p) < cp) return null;
  const out = { ...p };
  let left = cp;
  for (const [k, v] of KINDS) {
    const n = Math.min(out[k], Math.floor(left / v));
    out[k] -= n;
    left -= n * v;
  }
  if (left > 0) {
    const [k, v] = KINDS.find(([k, v]) => out[k] > 0 && v >= left)!; // найдётся всегда: монету мельче забрал бы первый проход
    out[k]--;
    const change = v - left;
    out.gp += Math.floor(change / 100);
    out.sp += Math.floor((change % 100) / 10);
    out.cp += change % 10;
  }
  return out;
}

/** Делёж поровну: каждому одинаково (золотом, серебром и медью), неделимый остаток — первому. */
export function splitCp(cp: number, people: number): Purse[] {
  const each = Math.floor(cp / people);
  return Array.from({ length: people }, (_, i) => {
    const n = each + (i === 0 ? cp - each * people : 0);
    return { cp: n % 10, sp: Math.floor((n % 100) / 10), ep: 0, gp: Math.floor(n / 100), pp: 0 };
  });
}
export const addPurse = (a: Purse, b: Purse): Purse => ({ cp: a.cp + b.cp, sp: a.sp + b.sp, ep: a.ep + b.ep, gp: a.gp + b.gp, pp: a.pp + b.pp });

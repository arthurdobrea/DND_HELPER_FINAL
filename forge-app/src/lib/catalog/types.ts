/** Типы предметов и заклинаний (как в каталоге DnD Helper) и мелкие подписи. */

export type Item = {
  key: string;
  name: string;
  magic: boolean;
  category: string;
  rarity: string | null;
  rarityRank: number;
  attunement: boolean;
  attunementDetail: string | null;
  /** Цена в золотых. У магических предметов в API её нет — берём оценку по редкости. */
  price: number | null;
  priceEstimated: boolean;
  weight: number | null;
  weapon: {
    damage: string;
    damageType: string;
    kind: "simple" | "martial" | null;
    properties: { name: string; detail: string | null; desc: string }[];
  } | null;
  armor: { ac: string; category: string; stealthDisadvantage: boolean; strength: number | null } | null;
  desc: string;
  source: string;
  sourceKey: string;
  system: string;
  haystack: string;
};

export const SPELL_EFFECTS = {
  heal: "Лечение",
  revive: "Воскрешение",
  damage: "Урон",
  control: "Контроль (состояния)",
  buff: "Защита и усиление",
  cleanse: "Снятие эффектов",
  summon: "Призыв",
  movement: "Перемещение и телепорт",
  info: "Обнаружение и разведка",
  stealth: "Скрытность и иллюзии",
} as const;
export type SpellEffect = keyof typeof SPELL_EFFECTS;

export type Spell = {
  key: string;
  name: string;
  level: number;
  school: string;
  classes: string[];
  castingTime: string;
  reactionCondition: string | null;
  range: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  components: { v: boolean; s: boolean; m: boolean };
  material: string;
  save: string;
  attack: boolean;
  damageRoll: string;
  damageTypes: string[];
  conditions: string[];
  effects: SpellEffect[];
  area: string | null;
  desc: string;
  higherLevel: string;
  source: string;
  sourceKey: string;
  system: string;
  /** name + desc в нижнем регистре — для полнотекстового поиска */
  haystack: string;
};

export function spellLevelLabel(level: number) {
  return level === 0 ? "Заговор" : `${level} круг`;
}

export function formatPrice(gp: number): string {
  if (gp >= 1) return `${gp.toLocaleString("ru-RU")} зм`;
  if (gp >= 0.1) return `${Math.round(gp * 10)} см`;
  return `${Math.round(gp * 100)} мм`;
}

/** Данные приложения: всё хранится на телефоне (IndexedDB), настройки — в localStorage. */
import { get, set } from "idb-keyval";
import type { AiEntity, AiKind } from "@/lib/ai-forge";
import type { ForgeDraft } from "@/lib/forge";

/** Созданное в Кузнице или Сборщике: предмет, заклинание или существо. */
export type Entry = { id: string; kind: AiKind; name: string; prompt: string; starred: boolean; createdAt: number; updatedAt: number; entity: AiEntity };

/** NPC: существо + имя/предыстория/мотивация (в черновике) + текущие хиты и заметки мастера. */
export type Npc = { id: string; draft: ForgeDraft; hp: number | null; notes: string; createdAt: number; updatedAt: number };

/** Тип персонажа истории и сама история: набор именованных разделов, которые правятся и переписываются по одному. */
export type StoryKind = "hero" | "npc" | "villain" | "deity";
export type StoryForm = {
  kind: StoryKind;
  name: string;
  race: string;
  cls: string;
  age: string;
  psyche: string;
  traits: string[];
  strengths: string;
  weaknesses: string;
  secret: string;
  motivation: string;
  ties: string;
  tone: string;
  length: "short" | "normal" | "long";
};
export type StorySection = { id: string; title: string; body: string };
export type Story = { id: string; name: string; kind: StoryKind; tagline: string; form: StoryForm; sections: StorySection[]; qa: { q: string; a: string }[]; starred: boolean; createdAt: number; updatedAt: number };

export type Settings = { apiKey: string; modelFast: string; modelQuality: string; quality: "fast" | "quality"; world: string };
export const DEFAULT_SETTINGS: Settings = { apiKey: "", modelFast: "gemini-3.1-flash-lite", modelQuality: "gemini-3.5-flash", quality: "fast", world: "" };

const SETTINGS_KEY = "dnd-forge:settings:v1";

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* хранилище недоступно */
  }
}

export const loadEntries = async () => ((await get<Entry[]>("entries").catch(() => undefined)) ?? []);
export const saveEntries = (list: Entry[]) => set("entries", list).catch(() => undefined);
export const loadNpcs = async () => ((await get<Npc[]>("npcs").catch(() => undefined)) ?? []);
export const saveNpcs = (list: Npc[]) => set("npcs", list).catch(() => undefined);

export const loadStories = async () => ((await get<Story[]>("stories").catch(() => undefined)) ?? []);
export const saveStories = (list: Story[]) => set("stories", list).catch(() => undefined);

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Резервная копия: всё в один JSON. */
export type Backup = { app: "dnd-forge"; version: 1; exportedAt: number; entries: Entry[]; npcs: Npc[]; stories?: Story[] };
export function parseBackup(text: string): Backup | null {
  try {
    const b = JSON.parse(text) as Partial<Backup>;
    if (b.app !== "dnd-forge" || !Array.isArray(b.entries) || !Array.isArray(b.npcs)) return null;
    return b as Backup;
  } catch {
    return null;
  }
}

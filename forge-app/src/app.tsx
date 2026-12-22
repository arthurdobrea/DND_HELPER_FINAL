/** Состояние приложения: коллекция, NPC, настройки, открытый в сборщике объект и тосты. */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DEFAULT_SETTINGS, loadEntries, loadNpcs, loadSettings, loadStories, saveEntries, saveNpcs, saveSettings, saveStories, uid, type Entry, type Npc, type Settings, type Story, type StoryForm, type StorySection } from "@/lib/store";
import type { AiEntity } from "@/lib/ai-forge";
import { entityName } from "@/lib/ai-forge";
import { blankDraft, type ForgeDraft } from "@/lib/forge";

export type Tab = "forge" | "builder" | "stories" | "npc" | "collection" | "settings";

/** Что открыто в сборщике: сама сущность и откуда она (запись коллекции или NPC). */
export type BuildTarget = { entity: AiEntity; entryId?: string; npcId?: string };

type Ctx = {
  ready: boolean;
  tab: Tab;
  setTab: (t: Tab) => void;
  settings: Settings;
  setSettings: (s: Settings) => void;
  entries: Entry[];
  npcs: Npc[];
  stories: Story[];
  addStory: (s: { name: string; tagline: string; kind: Story["kind"]; form: StoryForm; sections: StorySection[]; qa: Story["qa"] }) => Story;
  updateStory: (id: string, patch: Partial<Story>) => void;
  removeStory: (id: string) => void;
  openStoryId: string | null;
  openStory: (id: string | null) => void;
  addEntries: (items: { entity: AiEntity; prompt: string }[]) => Entry[];
  updateEntry: (id: string, patch: Partial<Entry>) => void;
  removeEntry: (id: string) => void;
  saveNpc: (npc: Partial<Npc> & { draft: ForgeDraft }) => Npc;
  removeNpc: (id: string) => void;
  replaceAll: (entries: Entry[], npcs: Npc[], stories?: Story[]) => void;
  build: BuildTarget | null;
  openBuilder: (t: BuildTarget) => void;
  openNpcId: string | null;
  openNpc: (id: string | null) => void;
  toast: (msg: string) => void;
};

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

const BUILD_KEY = "dnd-forge:builder:v1";
const loadBuild = (): BuildTarget | null => {
  try {
    return JSON.parse(localStorage.getItem(BUILD_KEY) ?? "null") as BuildTarget | null;
  } catch {
    return null;
  }
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("forge");
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [npcs, setNpcs] = useState<Npc[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [openStoryId, openStory] = useState<string | null>(null);
  const [build, setBuild] = useState<BuildTarget | null>(null);
  const [openNpcId, openNpc] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setSettingsState(loadSettings());
    setBuild(loadBuild() ?? { entity: { kind: "monster", draft: blankDraft() } });
    void Promise.all([loadEntries(), loadNpcs(), loadStories()]).then(([e, n, st]) => {
      setEntries(e);
      setNpcs(n);
      setStories(st);
      setReady(true);
    });
  }, []);

  const setSettings = (s: Settings) => {
    setSettingsState(s);
    saveSettings(s);
  };
  const commitEntries = (fn: (l: Entry[]) => Entry[]) =>
    setEntries((l) => {
      const next = fn(l);
      void saveEntries(next);
      return next;
    });
  const commitNpcs = (fn: (l: Npc[]) => Npc[]) =>
    setNpcs((l) => {
      const next = fn(l);
      void saveNpcs(next);
      return next;
    });

  const commitStories = (fn: (l: Story[]) => Story[]) =>
    setStories((l) => {
      const next = fn(l);
      void saveStories(next);
      return next;
    });
  const addStory: Ctx["addStory"] = (p) => {
    const now = Date.now();
    const st: Story = { id: uid(), starred: false, createdAt: now, updatedAt: now, ...p };
    commitStories((l) => [st, ...l]);
    return st;
  };
  const updateStory: Ctx["updateStory"] = (id, patch) => commitStories((l) => l.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: Date.now() } : x)));
  const removeStory = (id: string) => commitStories((l) => l.filter((x) => x.id !== id));

  const addEntries: Ctx["addEntries"] = (items) => {
    const now = Date.now();
    const made = items.map((it, i) => ({ id: uid(), kind: it.entity.kind, name: entityName(it.entity), prompt: it.prompt, starred: false, createdAt: now + i, updatedAt: now + i, entity: it.entity }));
    commitEntries((l) => [...made.slice().reverse(), ...l]);
    return made;
  };
  const updateEntry: Ctx["updateEntry"] = (id, patch) =>
    commitEntries((l) => l.map((e) => (e.id === id ? { ...e, ...patch, ...(patch.entity ? { name: entityName(patch.entity), kind: patch.entity.kind } : {}), updatedAt: Date.now() } : e)));
  const removeEntry = (id: string) => commitEntries((l) => l.filter((e) => e.id !== id));

  const saveNpc: Ctx["saveNpc"] = (n) => {
    const now = Date.now();
    const existing = n.id ? npcs.find((x) => x.id === n.id) : undefined;
    const npc: Npc = { id: n.id ?? uid(), hp: n.hp ?? existing?.hp ?? null, notes: n.notes ?? existing?.notes ?? "", createdAt: existing?.createdAt ?? now, updatedAt: now, draft: n.draft };
    commitNpcs((l) => (existing ? l.map((x) => (x.id === npc.id ? npc : x)) : [npc, ...l]));
    return npc;
  };
  const removeNpc = (id: string) => commitNpcs((l) => l.filter((x) => x.id !== id));
  const replaceAll = (e: Entry[], n: Npc[], st?: Story[]) => {
    commitEntries(() => e);
    commitNpcs(() => n);
    if (st) commitStories(() => st);
  };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab, build, openNpcId, openStoryId]);

  const openBuilder = (t: BuildTarget) => {
    setBuild(t);
    try {
      localStorage.setItem(BUILD_KEY, JSON.stringify(t));
    } catch {}
    setTab("builder");
  };

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  return (
    <AppCtx.Provider
      value={{ ready, tab, setTab, settings, setSettings, entries, npcs, stories, addStory, updateStory, removeStory, openStoryId, openStory, addEntries, updateEntry, removeEntry, saveNpc, removeNpc, replaceAll, build, openBuilder, openNpcId, openNpc, toast }}
    >
      {children}
      {toastMsg && (
        <div className="fade-in pointer-events-none fixed inset-x-0 top-[calc(64px+env(safe-area-inset-top))] z-[60] flex justify-center px-4">
          <div className="rounded-full border border-accent/50 bg-panel px-4 py-2 text-sm text-text shadow-lg shadow-black/40">{toastMsg}</div>
        </div>
      )}
    </AppCtx.Provider>
  );
}

/** Сохранить текущий объект сборщика в localStorage (чтобы не потерять при закрытии приложения). */
export function persistBuild(t: BuildTarget) {
  try {
    localStorage.setItem(BUILD_KEY, JSON.stringify(t));
  } catch {}
}

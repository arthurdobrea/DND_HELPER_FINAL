import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import "./index.css";
import { AppProvider, useApp, type Tab } from "@/app";
import { ForgeScreen } from "@/screens/Forge";
import { BuilderScreen } from "@/screens/Builder";
import { NpcScreen } from "@/screens/Npc";
import { StoriesScreen } from "@/screens/Stories";
import { Segmented } from "@/ui/kit";
import { CollectionScreen } from "@/screens/Collection";
import { SettingsScreen } from "@/screens/Settings";

const TABS: { id: Tab; icon: string; label: string; title: string }[] = [
  { id: "forge", icon: "🔮", label: "Кузница", title: "Кузница" },
  { id: "builder", icon: "🧩", label: "Сборщик", title: "Сборщик" },
  { id: "stories", icon: "📖", label: "Истории", title: "Истории" },
  { id: "npc", icon: "🎭", label: "NPC", title: "NPC" },
  { id: "collection", icon: "📚", label: "Ещё", title: "Ещё" },
];
const isMore = (t: Tab) => t === "collection" || t === "settings";

function Shell() {
  const { tab, setTab, ready, settings } = useApp();
  const t = TABS.find((x) => x.id === (isMore(tab) ? "collection" : tab))!;
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border/60 bg-bg/90 px-4 pt-[calc(0.6rem+env(safe-area-inset-top))] pb-2.5 backdrop-blur">
        <img src="./icon.svg" alt="" className="h-8 w-8" />
        <h1 className="h-display flex-1 text-[26px] leading-none text-accent">{t.title}</h1>
        {!settings.apiKey && tab !== "settings" && (
          <button type="button" className="chip border-amber-700/60 text-amber-300" onClick={() => setTab("settings")}>
            🔑 нет ключа
          </button>
        )}
      </header>
      <main className="flex-1 pb-[calc(76px+env(safe-area-inset-bottom))]">
        {!ready ? (
          <div className="p-10 text-center text-muted">Загрузка…</div>
        ) : (
          <>
            {tab === "forge" && <ForgeScreen />}
            {tab === "builder" && <BuilderScreen />}
            {tab === "stories" && <StoriesScreen />}
            {tab === "npc" && <NpcScreen />}
            {isMore(tab) && (
              <>
                <div className="px-4 pt-3">
                  <Segmented value={tab} onChange={setTab} options={[{ id: "collection" as Tab, label: "📚 Коллекция" }, { id: "settings" as Tab, label: "⚙️ Настройки" }]} />
                </div>
                {tab === "collection" ? <CollectionScreen /> : <SettingsScreen />}
              </>
            )}
          </>
        )}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {TABS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                setTab(x.id);
                window.scrollTo({ top: 0 });
              }}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${(isMore(tab) ? x.id === "collection" : tab === x.id) ? "text-accent" : "text-muted"}`}
            >
              <span className={`text-[22px] leading-none transition-transform ${(isMore(tab) ? x.id === "collection" : tab === x.id) ? "scale-110" : "opacity-70 grayscale-[40%]"}`}>{x.icon}</span>
              {x.label}
              <span className={`h-0.5 w-6 rounded-full ${(isMore(tab) ? x.id === "collection" : tab === x.id) ? "bg-accent" : "bg-transparent"}`} />
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

if (Capacitor.isNativePlatform()) {
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  void StatusBar.setBackgroundColor({ color: "#16130f" }).catch(() => undefined);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppProvider>
      <Shell />
    </AppProvider>
  </StrictMode>,
);

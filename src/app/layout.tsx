import type { Metadata } from "next";
import { NavBar } from "@/components/NavBar";
import { ReactionFloat } from "@/components/ReactionFloat";
import { battleBrief, readBattle } from "@/lib/battle-store";
import { getCurrentWorld } from "@/lib/world";
import { pageMeta } from "@/lib/meta";
import "./globals.css";

// Значок и заголовок по умолчанию; у каждой страницы свои (lib/meta.ts) — так вкладки браузера легко различать.
export const metadata: Metadata = {
  ...pageMeta("DnD Helper", "🐉"),
  description: "Помощник мастера: миры, закладки по книгам, заклинания, предметы, монстры",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const world = await getCurrentWorld();
  return (
    <html lang="ru" className="h-full antialiased">
      {/* Сетка каркаса (.shell) описана в globals.css: меню слева, шапка сверху, страница под ней. */}
      <body className={`font-sans ${world ? "shell" : "flex min-h-full flex-col"}`}>
        <NavBar worldName={world?.name} battle={world ? battleBrief(readBattle(world.id)) : null} />
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
        <ReactionFloat />
      </body>
    </html>
  );
}

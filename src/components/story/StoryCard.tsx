"use client";

import { Ico } from "@/components/Ico";
import { Crest } from "@/components/Crest";
import { useState, useTransition } from "react";
import { deleteStoryNote, saveStoryReaction, setStoryFlag } from "@/app/actions";
import type { StoryKind } from "@/lib/db/schema";
import { STORY_META } from "@/lib/story";
import { StoryForm, type HeroOption } from "./StoryForm";

export type StoryCardData = {
  id: number;
  characterId: number | null;
  heroName: string | null;
  kind: StoryKind;
  title: string;
  body: string;
  subject: string;
  trigger: string;
  boon: string;
  boonGiven: boolean;
  told: boolean;
  toldAt: string | null;
  reaction: string;
  pinned: boolean;
};

/** Карточка заметки: текст для зачитывания, условие, баф, отметки «рассказано» / «баф выдан» и реакция игрока. */
export function StoryCard({
  note,
  heroes,
  suggestions,
  showHero,
  aiEnabled,
}: {
  note: StoryCardData;
  heroes: HeroOption[];
  suggestions: string[];
  showHero: boolean;
  aiEnabled: boolean;
}) {
  const meta = STORY_META[note.kind];
  // false — просмотр; "edit" — обычная правка; "ai" — правка, которая сразу просит ИИ дополнить заметку.
  const [editing, setEditing] = useState<false | "edit" | "ai">(false);
  const [copied, setCopied] = useState(false);
  const [reaction, setReaction] = useState(note.reaction);
  const [pending, start] = useTransition();

  if (editing) {
    return (
      <StoryForm
        id={note.id}
        heroes={heroes}
        suggestions={suggestions}
        aiEnabled={aiEnabled}
        autoFill={editing === "ai"}
        initial={{
          characterId: note.characterId,
          kind: note.kind,
          title: note.title,
          body: note.body,
          subject: note.subject,
          trigger: note.trigger,
          boon: note.boon,
        }}
        onDone={() => setEditing(false)}
      />
    );
  }

  const flag = (f: "told" | "boonGiven" | "pinned", value: boolean) => start(() => setStoryFlag(note.id, f, value));

  return (
    <article
      className={`card p-4 ${note.told ? "opacity-70" : ""}`}
    >
      <header className="flex items-start gap-3">
        <Crest id={note.characterId ?? 0} kind={note.characterId ? "pc" : "party"} role={heroes.find((h) => h.id === note.characterId)?.role ?? ""} size={42} />
        <div className="min-w-0 flex-1 leading-tight">
          <h3 className="font-display text-xl">{note.title}</h3>
          <p className="text-sm text-muted">
            <span style={{ color: meta.color }}>{meta.label}</span>
            {[note.subject, showHero ? (note.heroName ?? "вся партия") : ""].filter(Boolean).map((x) => ` · ${x}`)}
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => flag("pinned", !note.pinned)}
          title={note.pinned ? "Открепить" : "Закрепить наверху списка"}
          className={`text-base ${note.pinned ? "" : "opacity-30 hover:opacity-100"}`}
        >
          <Ico e="📌" />
        </button>
      </header>

      {note.body && (
        <blockquote className="mt-3 text-lg leading-snug whitespace-pre-wrap">
          {note.body}
        </blockquote>
      )}

      {(note.trigger || note.boon) && (
        <div className="mt-2 space-y-1.5 text-sm">
          {note.trigger && (
            <p>
              <span className="text-muted"><Ico e="⏱" /> Когда:</span> {note.trigger}
            </p>
          )}
          {note.boon && (
            <div className="rounded-xl bg-white/5 p-3">
              <p className="whitespace-pre-wrap">
                <span className="font-medium text-accent"><Ico e="✨" /> Баф / награда:</span> {note.boon}
              </p>
              <label className="mt-1 flex cursor-pointer items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={note.boonGiven}
                  disabled={pending}
                  onChange={(e) => flag("boonGiven", e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                {note.boonGiven ? "Выдан" : "Ещё не выдан"}
              </label>
            </div>
          )}
        </div>
      )}

      {note.told && (
        <label className="mt-2 block text-xs text-muted">
          Как отреагировал игрок / что вышло:
          <textarea
            value={reaction}
            onChange={(e) => setReaction(e.target.value)}
            onBlur={() => reaction !== note.reaction && start(() => saveStoryReaction(note.id, reaction))}
            rows={2}
            className="input mt-1 w-full resize-y text-sm text-text"
            placeholder="Запишите, пока свежо"
          />
        </label>
      )}

      <footer className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => flag("told", !note.told)} className={`btn ${note.told ? "btn-ghost" : "btn-primary"}`}>
          {note.told ? `✓ Рассказано${note.toldAt ? ` · ${note.toldAt}` : ""} — вернуть` : "✓ Рассказал"}
        </button>
        {note.body && (
          <button
            type="button"
            className="btn btn-ghost"
            title="Скопировать текст"
            onClick={() =>
              navigator.clipboard?.writeText(note.body).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              })
            }
          >
            {copied ? "Скопировано" : "⧉ Копировать"}
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setEditing("ai")}
          title={
            aiEnabled
              ? note.kind === "deity"
                ? "ИИ дополнит заметку: превратит черновик в текст, допишет момент и баф, укажет источник"
                : "ИИ предложит доработку текста"
              : "Нужен ключ Gemini в файле .env"
          }
        >
          <Ico e="🪄" /> Дополнить ИИ
        </button>
        <span className="flex-1" />
        <button type="button" className="btn btn-ghost" onClick={() => setEditing("edit")} title="Править">
          <Ico e="✏️" />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-danger"
          disabled={pending}
          title="Удалить"
          onClick={() => confirm(`Удалить заметку «${note.title}»?`) && start(() => deleteStoryNote(note.id))}
        >
          <Ico e="🗑" />
        </button>
      </footer>
    </article>
  );
}

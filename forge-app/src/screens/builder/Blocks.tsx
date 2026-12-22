/** Блоки описания предмета/заклинания: название + текст, порядок, копия, удаление; шаблоны в нижнем листе. */
import { useState } from "react";
import { rid } from "@/lib/forge";
import type { Template, TextBlock } from "@/lib/ai-blocks";
import { Sheet } from "@/ui/kit";

export function BlockList({ blocks, onChange }: { blocks: TextBlock[]; onChange: (b: TextBlock[]) => void }) {
  const set = (id: string, p: Partial<TextBlock>) => onChange(blocks.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {blocks.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted">Пока пусто — добавьте блок из шаблонов или пустой.</p>}
      {blocks.map((b, i) => (
        <div key={b.id} className="rounded-xl border border-border bg-panel p-2" style={{ borderLeft: "4px solid var(--accent)" }}>
          <div className="mb-1.5 flex items-center gap-1">
            <input value={b.title} onChange={(e) => set(b.id, { title: e.target.value })} placeholder="Название (необяз.)" className="input py-1.5 text-[14px] font-semibold" />
            <button type="button" className="px-1.5 text-muted disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)}>
              ▲
            </button>
            <button type="button" className="px-1.5 text-muted disabled:opacity-30" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>
              ▼
            </button>
            <button type="button" className="px-1.5 text-muted" onClick={() => onChange([...blocks.slice(0, i + 1), { ...b, id: rid() }, ...blocks.slice(i + 1)])}>
              ⧉
            </button>
            <button type="button" className="px-1.5 text-muted" onClick={() => onChange(blocks.filter((x) => x.id !== b.id))}>
              ✕
            </button>
          </div>
          <textarea value={b.text} onChange={(e) => set(b.id, { text: e.target.value })} rows={Math.min(10, Math.max(2, Math.ceil(b.text.length / 42)))} className="input resize-y text-[14px] leading-relaxed" />
        </div>
      ))}
    </div>
  );
}

/** Кнопки «＋ Блок» и «＋ Из шаблона» + лист шаблонов. make — текст блока из шаблона (с подстановками). */
export function AddBlocks({ templates, title, onAdd, make }: { templates: Template[]; title: string; onAdd: (b: TextBlock) => void; make?: (t: Template) => string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn text-sm" onClick={() => onAdd({ id: rid(), title: "", text: "" })}>
          ＋ Пустой блок
        </button>
        <button type="button" className="btn btn-primary text-sm" onClick={() => setOpen(true)}>
          ＋ Из шаблона
        </button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} full>
        <div className="space-y-1.5 pt-1">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-panel px-3 py-2.5 text-left active:bg-panel-2"
              onClick={() => {
                onAdd({ id: rid(), title: t.title, text: make ? make(t) : t.text });
                setOpen(false);
              }}
            >
              <span className="text-xl">{t.icon}</span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold">{t.title || t.hint}</span>
                {t.title && <span className="block text-[12px] text-muted">{t.hint}</span>}
              </span>
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

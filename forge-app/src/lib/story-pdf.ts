/** PDF истории: чистый лист A4 с кириллицей (DejaVu), разделами и переносом строк. */
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { KIND_LABEL } from "@/lib/story-ai";
import type { Story } from "@/lib/store";

const W = 595.28;
const H = 841.89;
const M = 54;
const INK = rgb(0.12, 0.1, 0.08);
const ACCENT = rgb(0.61, 0.17, 0.14);
const MUTED = rgb(0.4, 0.36, 0.3);

const font = async (file: string) => new Uint8Array(await (await fetch(`./fonts/${file}`)).arrayBuffer());

type Run = { text: string; bold: boolean };

/** Разбор **жирного** внутри строки на куски. */
function runs(line: string): Run[] {
  return line
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((t) => (t.startsWith("**") && t.endsWith("**") ? { text: t.slice(2, -2), bold: true } : { text: t, bold: false }));
}

export async function storyToPdf(st: Story): Promise<string> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(st.name);
  doc.setCreator("Кузница D&D");
  const [reg, bold, ital] = await Promise.all([font("DejaVuSansCondensed.ttf"), font("DejaVuSansCondensed-Bold.ttf"), font("DejaVuSansCondensed-Oblique.ttf")]);
  const F: { reg: PDFFont; bold: PDFFont; ital: PDFFont } = { reg: await doc.embedFont(reg, { subset: true }), bold: await doc.embedFont(bold, { subset: true }), ital: await doc.embedFont(ital, { subset: true }) };

  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const newPage = () => {
    page = doc.addPage([W, H]);
    y = H - M;
  };
  const need = (h: number) => {
    if (y - h < M) newPage();
  };

  /** Абзац с переносом слов, жирным и отступом. */
  const paragraph = (text: string, size: number, opts: { indent?: number; bullet?: boolean; color?: ReturnType<typeof rgb>; italic?: boolean } = {}) => {
    const indent = opts.indent ?? 0;
    const width = W - M * 2 - indent;
    const lh = size * 1.42;
    const words: { w: string; font: PDFFont }[] = [];
    for (const r of runs(text)) for (const w of r.text.split(/\s+/).filter(Boolean)) words.push({ w, font: opts.italic ? F.ital : r.bold ? F.bold : F.reg });
    let line: { w: string; font: PDFFont }[] = [];
    let lw = 0;
    const flush = (first: boolean) => {
      need(lh);
      if (first && opts.bullet) page.drawText("•", { x: M + indent - 12, y: y - size, size, font: F.reg, color: ACCENT });
      let x = M + indent;
      for (const it of line) {
        page.drawText(it.w, { x, y: y - size, size, font: it.font, color: opts.color ?? INK });
        x += it.font.widthOfTextAtSize(it.w + " ", size);
      }
      y -= lh;
    };
    let first = true;
    for (const it of words) {
      const wlen = it.font.widthOfTextAtSize(it.w + " ", size);
      if (lw + wlen > width && line.length) {
        flush(first);
        first = false;
        line = [];
        lw = 0;
      }
      line.push(it);
      lw += wlen;
    }
    if (line.length) flush(first);
  };

  // Шапка
  const KIND = KIND_LABEL[st.kind].toUpperCase();
  page.drawText(KIND, { x: M, y: y - 10, size: 10, font: F.bold, color: ACCENT });
  y -= 22;
  for (const l of wrapPlain(st.name, F.bold, 28, W - M * 2)) {
    need(34);
    page.drawText(l, { x: M, y: y - 28, size: 28, font: F.bold, color: INK });
    y -= 34;
  }
  if (st.tagline) {
    y -= 2;
    paragraph(`«${st.tagline.replace(/^[«"]|[»"]$/g, "")}»`, 12, { italic: true, color: MUTED });
  }
  y -= 4;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.2, color: ACCENT });
  y -= 14;

  for (const sec of st.sections) {
    need(60);
    y -= 6;
    page.drawText(sec.title.toUpperCase(), { x: M, y: y - 12, size: 12, font: F.bold, color: ACCENT });
    y -= 22;
    for (const raw of sec.body.split("\n")) {
      const t = raw.trim();
      if (!t) {
        y -= 4;
        continue;
      }
      if (/^[-•*]\s+/.test(t)) paragraph(t.replace(/^[-•*]\s+/, ""), 10.5, { indent: 14, bullet: true });
      else paragraph(t, 10.5);
      y -= 3;
    }
    y -= 4;
  }

  // Нижний колонтитул
  const pages = doc.getPages();
  pages.forEach((p, i) => p.drawText(`${st.name} · ${i + 1}/${pages.length}`, { x: M, y: 28, size: 8, font: F.reg, color: MUTED }));
  return doc.saveAsBase64();
}

function wrapPlain(text: string, f: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (f.widthOfTextAtSize(next, size) > width && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

// Turns what a PDF holds (bits of text, each at a place on the page) back into lines of text that
// findExercises in savedArticles.ts can read. Pure: the reading itself is in pdfRead.ts.
import { MAX_TITLE } from "./savedArticles";

/** One bit of text: where it starts (x from the left, y from the bottom), its width and letter height. */
export type PdfPiece = { str: string; x: number; y: number; width: number; height: number };

type Line = { text: string; x: number; y: number; height: number };

// The pieces of one page as lines, in the PDF's own order (so a two-column page stays column by
// column when it was saved that way). A wide gap becomes a tab, like a table copied from a web page.
function pageLines(pieces: PdfPiece[]): Line[] {
  const lines: Line[] = [];
  let last: PdfPiece | null = null;
  for (const piece of pieces) {
    if (!piece.str.trim()) continue; // gaps are measured, so blank pieces add nothing
    const line = lines[lines.length - 1];
    const size = Math.max(last?.height ?? 0, piece.height, 1);
    const gap = last ? piece.x - (last.x + last.width) : 0;
    if (!last || Math.abs(piece.y - last.y) > size * 0.6 || gap < -size) {
      lines.push({ text: piece.str, x: piece.x, y: piece.y, height: piece.height });
    } else {
      const split = gap > size * 0.15 && !/\s$/.test(line.text) && !/^\s/.test(piece.str);
      line.text += (gap > size * 1.5 ? "\t" : split ? " " : "") + piece.str;
      line.height = Math.max(line.height, piece.height);
    }
    last = piece;
  }
  return lines
    .map((line) => ({
      ...line,
      text: line.text
        .replace(/\u00ad/g, "") // hyphens that only show at a line's end
        .replace(/[^\S\t]+/g, " ")
        .replace(/ *\t[ \t]*/g, "\t")
        .trim(),
    }))
    .filter((line) => line.text);
}

// "Close-" at the end of a line keeps its hyphen ("close-grip"); "low-" + "ering" loses it.
const KEEPS_HYPHEN = /(?:^|[\s(-])(?:close|wide|well|single|one|two|three|half|full|self|side|front|back|bottoms|split|body|chest|neutral|\d+)-$/i;
const OWN_LABEL = /^[A-Z0-9][\w'’-]*(?: [\w'’()-]+){0,7}:/; // "Goblet Squat: Stand with…"
const TITLE = /^(?:[A-Z0-9][\w'’-]*(?: |$)){1,6}$/; // "Trap-Bar Staggered Stance"

/** Does line `b` carry on the sentence (or the exercise's name) that line `a` started? */
function carriesOn(a: Line, b: Line): boolean {
  const size = Math.max(a.height, b.height, 1);
  const drop = a.y - b.y;
  if (drop <= 0 || drop > size * 1.9 || Math.abs(a.height - b.height) > size * 0.25) return false; // another block
  if (a.text.includes("\t") || b.text.includes("\t") || /[.!?]$/.test(a.text)) return false;
  if (/^(?:[-•*·▪●]|\(?\d{1,2}[.)])\s/.test(b.text)) return false; // the next item in a list
  if (/^[a-z(]/.test(b.text) || /[a-z]-$/.test(a.text)) return true;
  if (/:$/.test(a.text)) return !OWN_LABEL.test(b.text);
  if (/(?:,| (?:of|to|for|the|a|an|and|or|with|your|in|on|at|from|do))$/.test(a.text)) return true;
  if (OWN_LABEL.test(b.text)) return TITLE.test(a.text) && Math.abs(a.x - b.x) < size; // a name over two lines
  return a.text.split(" ").length >= 6 && !/\d/.test(a.text); // a long line that stops mid-sentence
}

/**
 * The text of each page. Lines a magazine or book wrapped are joined back into sentences, and what's
 * printed in the same place on most pages (the title, "page 7 of 30", a menu of links) is left out.
 */
export function pdfPages(pages: PdfPiece[][]): string[] {
  const all = pages.map(pageLines);
  // The same words (page numbers aside) at the same height.
  const key = (line: Line) => `${Math.round(line.y / 6)} ${line.text.replace(/\d+/g, "#").replace(/\s+/g, " ")}`;
  const keep = (line: Line) => /[.!?;,]$|^[a-z]|\b(?:sets?|reps?)\b/.test(line.text); // part of a sentence, or a workout's numbers
  const onPages = new Map<string, number>();
  for (const lines of all) for (const k of new Set(lines.map(key))) onPages.set(k, (onPages.get(k) ?? 0) + 1);
  const repeated = (line: Line) => pages.length >= 4 && !keep(line) && (onPages.get(key(line)) ?? 0) > pages.length / 2;

  return all.map((lines) => {
    let out = "";
    let last: Line | null = null;
    for (const line of lines) {
      if (repeated(line)) continue;
      if (!last) out = line.text;
      else if (carriesOn(last, line)) {
        const hyphen = /[a-z\d]-$/i.test(last.text) && /^[a-z]/i.test(line.text);
        if (hyphen && /^[a-z]/.test(line.text) && !KEEPS_HYPHEN.test(last.text)) out = out.slice(0, -1);
        out += (hyphen ? "" : " ") + line.text;
      } else out += (Math.abs(last.y - line.y) > Math.max(last.height, line.height) * 2.2 ? "\n\n" : "\n") + line.text;
      last = line;
    }
    return out;
  });
}

/** The text of pages `from` to `to` (counted from 1, both included). */
export function pagesText(pages: string[], from: number, to: number): string {
  return pages.slice(from - 1, to).filter(Boolean).join("\n\n");
}

/** The last page that still fits in `max` characters when you start at `from` (at least `from` itself). */
export function lastPageThatFits(pages: string[], from: number, max: number): number {
  let to = from;
  while (to < pages.length && pagesText(pages, from, to + 1).length <= max) to++;
  return to;
}

/** A title to start from: the one inside the PDF, unless it's a leftover file name, else the file's name. */
export function pdfTitle(inside: unknown, fileName: string): string {
  const title = typeof inside === "string" ? inside.replace(/\s+/g, " ").trim() : "";
  const leftover = /^(?:untitled|microsoft word\b|document\d*$|print$|about:)|\.(?:docx?|pdf|indd|pages|html?|rtf|txt)$/i;
  const name = fileName.replace(/\.pdf$/i, "").replace(/[_\s]+/g, " ").trim();
  return (title && !leftover.test(title) ? title : name).slice(0, MAX_TITLE).trim();
}

// Opens a PDF in the browser and takes out its text. The PDF never leaves your phone: only the text
// you save is sent. Kept apart because the reader (Mozilla's PDF.js, the one inside Firefox) is
// large: the Plan tab only downloads it when you pick a PDF.
// The "legacy" build is the same reader with extra code for phones that aren't on the newest iOS.
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { pdfPages, pdfTitle, type PdfPiece } from "./pdfText";

export const MAX_PDF_MB = 50;
export const MAX_PDF_PAGES = 400;

export type PdfRead = { ok: true; title: string; pages: string[] } | { ok: false; message: string };

const no = (message: string): PdfRead => ({ ok: false, message });

export async function readPdf(file: File): Promise<PdfRead> {
  if (file.size > MAX_PDF_MB * 1024 * 1024) return no(`That PDF is too big: up to ${MAX_PDF_MB} MB.`);
  // The reading happens in a worker (a second thread), so the page doesn't freeze.
  const port = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  // (Its type says `null`, a mistake in the library: its own docs pass a Worker.)
  const worker = new pdfjs.PDFWorker({ port: port as never });
  try {
    const task = pdfjs.getDocument({ data: await file.arrayBuffer(), worker, disableFontFace: true, useSystemFonts: false });
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PDF_PAGES) return no(`That PDF has ${pdf.numPages} pages: up to ${MAX_PDF_PAGES} work here.`);
    const pieces: PdfPiece[][] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      pieces.push(
        items.flatMap((item) =>
          "str" in item ? [{ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: item.height }] : [],
        ),
      );
      page.cleanup();
    }
    const pages = pdfPages(pieces);
    if (!pages.some(Boolean)) {
      return no("There's no text in that PDF: its pages are pictures, like a scan. Copy the text and paste it below instead.");
    }
    const info = (await pdf.getMetadata().catch(() => null))?.info as { Title?: unknown } | undefined;
    return { ok: true, title: pdfTitle(info?.Title, file.name), pages };
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      return no("That PDF is locked with a password. Save a copy without one, then choose it again.");
    }
    return no("Couldn't read that PDF. Try another copy, or paste the text below.");
  } finally {
    worker.destroy();
    port.terminate();
  }
}

import { describe, expect, it } from "vitest";
import { lastPageThatFits, pagesText, pdfPages, pdfTitle, type PdfPiece } from "./pdfText";
import { findExercises } from "./savedArticles";

const at = (str: string, x: number, y: number, width = str.length * 5): PdfPiece => ({ str, x, y, width, height: 10 });

const pageText = (pieces: PdfPiece[]) => pdfPages([pieces])[0];

describe("one page", () => {
  it("joins pieces on a line and starts a new line when the height changes", () => {
    expect(pageText([at("Bench", 50, 700), at("press", 79, 700), at("Lower slowly.", 50, 688)])).toBe("Bench press\nLower slowly.");
  });
  it("joins a word that was split into pieces", () => {
    expect(pageText([at("Dead", 50, 700), at("lift", 70, 700)])).toBe("Deadlift");
  });
  it("keeps a small raised or lowered piece on its line", () => {
    expect(pageText([at("Squat", 50, 700), at("1", 78, 703)])).toBe("Squat 1");
  });
  it("starts a new line when the next column begins at the same height", () => {
    expect(pageText([at("right column", 300, 700), at("left column", 50, 700)])).toBe("right column\nleft column");
  });
  it("leaves a blank line before a far-away piece, and drops soft hyphens and blank pieces", () => {
    expect(pageText([at("Push\u00adups", 50, 700), at(" ", 90, 700), at("Next", 50, 600)])).toBe("Pushups\n\nNext");
  });
  it("turns a table into rows the exercise finder can read", () => {
    const row = (y: number, ...cells: string[]) => cells.map((c, i) => at(c, 50 + i * 150, y));
    const text = pageText([...row(700, "Exercise", "Sets", "Reps"), ...row(685, "Bench press", "3", "8-10"), ...row(670, "Barbell row", "4", "6")]);
    expect(findExercises(text)).toEqual([
      { name: "Bench press", sets: 3, rep_min: 8, rep_max: 10 },
      { name: "Barbell row", sets: 4, rep_min: 6, rep_max: 6 },
    ]);
  });
  it("is empty for a page with no text", () => expect(pageText([])).toBe(""));
});

// Made up, in the layout fitness magazines use: the name, then how to do it, then the sets, in a narrow column.
const column = (...lines: string[]) => lines.map((text, i) => at(text, 50, 700 - i * 12));

describe("wrapped lines", () => {
  it("joins a sentence back together, with or without its hyphen", () => {
    expect(pageText(column("Box Squat: Sit back, low-", "ering to the box, then use a close-", "stance drive. That's 1 rep; do 3 sets", "of 6 to 8."))).toBe(
      "Box Squat: Sit back, lowering to the box, then use a close-stance drive. That's 1 rep; do 3 sets of 6 to 8.",
    );
  });
  it("joins a name that runs over two lines, or has its steps on the next", () => {
    expect(pageText(column("Slow Seated Cable", "Row: Sit tall.", "Standing Cable Fly:", "Stand tall."))).toBe("Slow Seated Cable Row: Sit tall.\nStanding Cable Fly: Stand tall.");
  });
  it("leaves a list of short lines alone", () => {
    expect(pageText(column("Bench press 3 x 8", "Barbell row 3 x 10", "Squat", "Lunge"))).toBe("Bench press 3 x 8\nBarbell row 3 x 10\nSquat\nLunge");
  });
  it("leaves out what's printed on most pages, but not in a short PDF", () => {
    const page = (n: number) => [at(`${n} MY MAGAZINE`, 50, 750), at(`Words of page ${"abcde"[n]}.`, 50, 700)];
    expect(pdfPages([0, 1, 2, 3].map(page))).toEqual(["Words of page a.", "Words of page b.", "Words of page c.", "Words of page d."]);
    expect(pdfPages([page(0), page(1)])[1]).toContain("1 MY MAGAZINE");
  });
  it("keeps sets and reps that are the same on every page", () => {
    const page = (n: number) => column(`Row ${"ABCD"[n]}: Pull up; do 4 sets`, "of 6 to 8.");
    expect(pdfPages([0, 1, 2, 3].map(page))[3]).toBe("Row D: Pull up; do 4 sets of 6 to 8.");
  });
});

describe("choosing pages", () => {
  const pages = ["aaaa", "", "bbbb", "cccc"];
  it("joins the pages you chose, skipping blank ones", () => {
    expect(pagesText(pages, 1, 3)).toBe("aaaa\n\nbbbb");
    expect(pagesText(pages, 4, 4)).toBe("cccc");
  });
  it("finds the last page that fits", () => {
    expect(lastPageThatFits(pages, 1, 10)).toBe(3);
    expect(lastPageThatFits(pages, 1, 100)).toBe(4);
    expect(lastPageThatFits(pages, 3, 1)).toBe(3); // one page that's too long is still offered; saving explains why
  });
});

describe("pdfTitle", () => {
  it("uses the title inside the PDF", () => expect(pdfTitle(" The  Best Chest Workout ", "x.pdf")).toBe("The Best Chest Workout"));
  it("uses the file's name when the title is missing or a leftover", () => {
    for (const inside of [undefined, "", "Untitled", "Microsoft Word - draft", "chest_v2.indd", 7]) {
      expect(pdfTitle(inside, "Chest_day plan.PDF")).toBe("Chest day plan");
    }
  });
});

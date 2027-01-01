# 8. PDFs are read on the phone, and uploads can go straight into the plan

**Status:** accepted

## Context
Magazine programs often come as PDFs. The owner wants to upload one, put its workouts (or parts of them) into the plan quickly, see everything ever uploaded, and never remove any of it by accident.

## Decision
- **The browser reads the PDF.** `lib/pdfRead.ts` uses PDF.js (Mozilla, Apache-2.0, the reader inside Firefox), downloaded only when a PDF is picked. The file never leaves the phone and isn't kept; its text goes in the same box as a paste, and is saved only when you tap Save.
- **Text is put back together by plain rules** (`lib/pdfText.ts`): wrapped lines become sentences again, table cells become tabs, and headers printed in the same place on most pages are dropped. `findExercises` also knows the magazine layout, where a paragraph starts with the exercise's name and ends with its sets, and a superset gives its sets once.
- **You pick the pages** when the PDF has more than one. One save holds 60,000 characters.
- **"Add to my plan" only adds.** You tick exercises, pick a day and see that day before and after. The server works the change out again from the saved article (`lib/workouts/addToPlan.ts`), so the browser can't send its own numbers. Exercises already on that day are left as they are, and a rest day becomes a lifting day.
- **Removing takes two steps, always.** "Remove" opens a sheet that names what goes and what stays; only its second button removes. One exercise can go too: off the list, and its how-to out of the text, because the coach reads the text.

## Options not taken
- **Scanned PDFs (pictures of pages).** They get a clear message instead. Reading them on the phone (Tesseract) is private but slow, a large download, and weak on tables. Gemini reads them better, but the pages would go to Google, so that is the owner's call.
- **Gemini for every PDF.** More forgiving of odd layouts, but it sends the whole document out and can invent numbers.
- **Keeping the PDF file.** Nothing needs it once the text is saved.

## Consequences
- A blank log chart in a PDF comes through as loose words. It's harmless, and can be deleted in the box before saving.
- The Pi reads a whole upload (up to 120 passages) after its next update. Until then, no upload reaches the coach.

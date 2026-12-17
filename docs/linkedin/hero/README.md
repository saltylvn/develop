# The README hero and the social preview

Two images in the app's own **dark theme**: its charcoal page and cards, orange accent, mint for "done / live", and its fonts (Inter, Inter Display for headings, JetBrains Mono for the plain-text details). The colors are the dark-mode tokens in `app/globals.css` and the fonts are loaded straight from `app/fonts`, so the images can't drift from the app. The layout is the one the owner approved in November 2026 (in the style of the Atlas showcase): one sentence, the coach agent's run in five steps, a plain-text block and four numbers.

| File in the repo | Size | Shows |
| --- | --- | --- |
| `../DEVELOP-project-4x3.png` | 1600 x 1200 (4:3) | The README hero: the Coach window in the live demo, the coach agent's run, how it is built, four numbers |
| `../../social-preview.png` | 1280 x 640 | The GitHub social preview, uploaded by hand in the repo Settings |

The full-size renders (3200 x 2400 and 2560 x 1280) are what goes to LinkedIn; they are git-ignored here.

## Remake them

Needs Python 3 and Node with Playwright (Chromium). Works on macOS and Linux.

1. Refresh the phone screenshot if the app changed: `node ../capture.cjs` (in `docs/linkedin/`) writes `docs/screens/coach.png`, a real dark-mode screenshot of the Coach window in the live demo.
2. `cd src && python3 build.py`: writes one HTML page per image and renders each at 2x into `../linkedin/` and `../github/` (`render.cjs`).
3. Scale them into place at the sizes above (`sips -Z 1600 ...` on a Mac, or any image tool).

All text and numbers are in `src/build.py`; the look is in `src/style.css`. If a color or font changes in `app/globals.css` or `app/fonts`, change the matching token at the top of `style.css` and rebuild.

## Where the numbers come from

Recount before reusing them. As of 17 December 2026:

- **434 app tests:** `npx vitest run --exclude '.claude/**'` (44 files). Without the exclude, vitest also counts any worktrees under `.claude/worktrees`.
- **89 agent tests:** `uv run pytest -q` in the coach agent's repository (last counted 18 November 2026).
- **18/18 tables with row-level security:** 18 distinct tables across the 34 migrations (16 in `public`, 2 in `coach`). `supabase/tests/database.test.ts` fails if a public table lacks it, and the two coach tables enable it in their migrations.
- **12.5 s down to about 2 s:** the measured figure in the main README (12.5 s to 1.3-2.5 s) for a photo estimate after racing models.
- **$0 a month, two database logins with one function each, 7 allowlisted publishers, the schedule, one retry then a note written by code:** the main README's "The coach" section.
- **Evals, 6 scenarios, 50% to 100% first try:** the coach agent's eval log.

The coach agent's code is in a separate private repository. The images describe what it does and name no host, address or file from it.

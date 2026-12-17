# LinkedIn / showcase images

Everything here is in the app's own **dark theme**: the charcoal page (#1e1e20) and cards (#28282a), the orange accent (#ffac60), mint (#88e1d1), and the app's fonts (Inter, Inter Display, JetBrains Mono, loaded from `app/fonts`). The style rules are in CLAUDE.md ("Showcase images").

- The README hero (`DEVELOP-project-4x3.png`) and the GitHub social preview (`../social-preview.png`) are made in [`hero/`](hero/): see its README.
- The architecture diagram (`DEVELOP-architecture.png`), the 8-slide carousel, the wide covers and the earlier fanned-phones 4:3 cover (`DEVELOP-project-cover-4x3.png`, not re-rendered since November) are made by the scripts in this folder, below. `LinkedIn-copy.md` holds the post and Projects text.

To remake them (needs Node with Playwright and Python 3):

1. `node capture.cjs`: signs in to the live app with "Try the demo" on an emulated iPhone 15 Pro
   (393x852 @3x) in dark mode, hides the demo banner, adds room for the status bar, opens the Coach
   window for one shot, and saves `ph-*.png`. It also writes the README screens to `../screens/` (@2x).
   Dates are taken from today, because the demo rebuilds its data around the visitor's date.
2. `python3 make_slides.py`: writes one HTML page per image (uses `base.css` and the `ph-*.png` files).
3. `node render.cjs`: renders each page to `out-*.png` at 2x (`ONLY=cover-4x3,project-architecture,social-preview`
   to render just the README images; `CHROMIUM=/path/to/headless_shell` to use a specific browser) (carousel 1080x1350, wide 1200x627,
   the 4:3 cover 1200x900, so 2400x1800; the architecture diagram 1200x690; the GitHub social preview at exactly 1280x640).
4. Copy `out-cover-4x3.png` to `DEVELOP-project-cover-4x3.png` and `out-project-architecture.png` to
   `DEVELOP-architecture.png`. Working files are git-ignored.

Update the numbers in `make_slides.py` (tests, tables, migrations) from the repo before re-rendering: count tests without the `.claude/` worktrees (`npx vitest run --exclude '.claude/**'`), and tables with row-level security on a migrated PGlite database.

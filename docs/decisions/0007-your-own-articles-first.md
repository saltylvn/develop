# 7. Your own articles come first

**Status:** accepted

## Context
Some of the best articles are behind a login, where the coach can't read them. The owner can, and wants to add them by hand, the way Atlas takes a pasted job posting, and have the coach prefer them over what it finds itself.

## Decision
- **Paste, check, save.** "Manually upload data" on the Plan tab takes a title, an optional link and the article's text. Plain rules in `lib/savedArticles.ts` find the exercises, sets and reps, and show them before you save.
- **The app never opens the link.** It only keeps what you pasted, in `saved_articles`, which only you can read (row-level security).
- **The coach reads them through one function.** `coach.saved_articles()` gives the Raspberry Pi the newest 30 of one configured person. Its login still can't read any table.
- **Uploads first, the rest second.** The Pi searches your uploads before the publishers' articles (raspberry-pi-5, decision 0008). Your log still decides what is worth changing, and you still tap Apply.
- **No link from the coach.** Advice based on an upload says "Your upload" with no link, and the app adds the one you saved. So the list of sites the coach may link to stays as it was.

## Not doing
Opening or scraping the page for you, reading screenshots (PDFs came later: [0008](0008-pdfs-read-on-the-phone.md)), sharing articles between accounts, or changing "What to do next", which uses only your log.

## Consequences
- The short passages of an upload that fit a suggestion go to Gemini's free tier, like the publishers' passages do. Google may use free-tier prompts to improve its products.
- The rules can miss an exercise or misread one. That's why you see the list first, and the full text is kept either way.
- The demo account can't save articles, because every visitor shares it.
- Order: run `20270101000000_saved_articles.sql` first, then update the Pi. The Pi's older version keeps working in between.

# AI Social Post Generator

Turn a short brief **or a link to your page** into ready-to-publish posts for **Facebook, Instagram, LinkedIn, X and Threads** — in your brand voice, with hashtags and a live character counter for each platform.

**Try it:** https://mateuszrynkiewicz.github.io/ai-social-posts/ (bring your own Claude API key) · or download this repo and double-click `index.html`.

![Screenshot](docs/screenshot.png)

## What it does

- **One click, all platforms:** 1–3 variants per platform, each written for that platform (not the same text trimmed), each with a different angle.
- **Your voice:** paste brand-voice notes and a few posts you like — they are saved in the browser, and can be exported/imported as a file to share with a colleague.
- **Reads your page:** give a link and Claude fetches it for facts (prices, dates, features) — it is told never to invent numbers or claims.
- **Fits the limits:** every post shows `characters / limit` using each platform's own rules (on X a link counts as 23 characters). Anything over the limit is shortened automatically before you see it.
- **Edit, copy, done:** edit any post in place (the counter updates), copy one post or all of them, download a `.txt`, or a **spreadsheet (.csv)** with platform, variant, angle, post, character count and source link — opens in Excel / Google Sheets / Notion.
- **No-code alternative:** [`prompts/PROMPT_LIBRARY.md`](prompts/PROMPT_LIBRARY.md) has the same instructions as copy-paste prompts for ChatGPT / Claude.ai.

See [`examples/yoga-sample-run.md`](examples/yoga-sample-run.md) for 10 unedited posts generated from one test brief.

## Setup (once, ~3 minutes)

1. Create a Claude API key at [console.anthropic.com](https://console.anthropic.com) → *API keys* and add a few dollars of credit.
2. Open the app, click **⚙️ Setup**, paste the key.
3. Fill in **Brand profile** (voice notes + sample posts). It's saved for next time.

## Everyday use

1. Write the brief (what, key facts, goal) — optionally paste a link.
2. Tick the platforms, choose the number of variants, click **Generate posts**.
3. Pick the variant you like, tweak if needed, **Copy**, publish.

## Cost & privacy

- One run (4–5 platforms × 2 variants) costs about **$0.01–0.05** with Claude Opus 5.5, a few cents more when a page link is read. Sonnet 5.5 is about half that.
- The API key is stored **only in your browser** (localStorage) and is sent only to Anthropic's API. There is no server in between; nothing is stored anywhere else.

## Customising

All platform rules (limits, ideal length, hashtag count, style guidance) are in the `PLATFORMS` block at the top of [`generator.js`](generator.js) — plain text, easy to change. The writing rules are in `systemPrompt()` just below.

## Files

| File | Purpose |
|---|---|
| `index.html` | The app (open in any browser) |
| `generator.js` | Prompting, platform rules, character counting, auto-shortening |
| `prompts/PROMPT_LIBRARY.md` | Copy-paste version for ChatGPT / Claude.ai |
| `examples/` | Sample run: input + 10 generated posts |
| `test/` | `run.mjs` (generate from a JSON brief in Node) and `ui_test.cjs` (end-to-end browser test) |

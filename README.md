# 🌍 Remote Job Hunter

A self-hosted React + Node app that finds **international remote jobs**, uses **any LLM** to score them against **your CV**, writes a tailored cover letter for each good match, and **applies from your Outlook** with your CV attached.

```
Job boards ──► fetch every 6h ──► dedupe ──► keyword + region filter (free)
                                              │
                                              ▼
                                   AI fit score vs your CV (0–100)
                                              │  ≥ your threshold
                                              ▼
                                   AI-written application email
                                   │                         │
                          job lists an email          job uses a web form
                                   │                         │
                    send from Outlook + CV attached   "Apply on site" queue
                    (auto or one click, daily cap)    (letter ready to paste)
```

## Features

- **6 public job boards, no scraping:** Remotive, Remote OK, Arbeitnow, Jobicy, Himalayas, We Work Remotely (RSS). Duplicates across boards are merged.
- **Region filter:** hides jobs restricted to countries you can't work from (default: worldwide, India, Asia/APAC, EMEA, IST).
- **Any LLM:** OpenAI, Anthropic Claude, Google Gemini, Groq, OpenRouter, DeepSeek, Mistral, Together, local Ollama, or any OpenAI-compatible URL.
- **CV-aware:** upload a PDF/DOCX; the AI scores fit, lists gaps, and writes letters using only facts from your CV. It can also fill your search keywords from the CV.
- **Outlook sending:** Microsoft Graph sign-in (recommended) or SMTP + app password. CV is attached; emails land in your Sent folder.
- **Safety rails:** auto-send is off by default, there's a daily send limit, the app never applies to the same job twice, and it stops on API-key or billing errors.
- **Tracker:** Ready / Apply-on-site / Sent / Applied / Failed, with an editable draft for each.

## Quick start

Requires **Node 18.17+**.

```bash
npm run install:all          # installs root, server and client
cp server/.env.example server/.env   # optional — you can set everything in the UI
npm run dev                  # API on :4000, UI on http://localhost:5173
```

Production (single port):

```bash
npm run build && npm start   # http://127.0.0.1:4000
```

Then open **Settings** and work through the steps:

1. **Profile:** name, email, phone, links, keywords, regions.
2. **CV:** upload, then optionally click *Fill keywords from CV*.
3. **AI model:** pick a provider, paste a key, then click *Save & test AI*.
4. **Email:** connect Outlook or configure Gmail (see below), then click *Send test email to me*.
5. **Automation:** set thresholds. Leave *Auto-send* off until you've reviewed a few drafts.

Click **Fetch jobs**, then **Run AI match**. Review drafts in **Applications**.

## Email setup (Outlook or Gmail)

### Option A: Gmail setup (recommended alternative, ~2 minutes)
1. Ensure **2-Step Verification** is turned on for your Google Account (`myaccount.google.com` → **Security** → **2-Step Verification**).
2. Go to **App passwords** (search for "App passwords" in your Google Account or under Security).
3. Create a new app password (name it `Remote Job Hunter`) and copy the 16-character password.
4. In the app settings (**Settings** → **Email**), select **Gmail + App Password**, enter your Gmail address and the 16-character app password, and click **Save & send test email**.

### Option B: Outlook setup (Microsoft sign-in, ~3 minutes, free)
Microsoft requires an app registration before a program can send mail as you:

1. Go to <https://portal.azure.com> → **Microsoft Entra ID** → **App registrations** → **New registration**.
   - Name: `Remote Job Hunter`
   - Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**
   - Redirect URI: leave empty, then click **Register**.
2. Open **Authentication**, set **Allow public client flows** to **Yes**, and click **Save**.
3. Open **API permissions** → **Add a permission** → **Microsoft Graph** → **Delegated** and add **Mail.Send** and **User.Read**.
4. Copy the **Application (client) ID** from the Overview page into *Settings → Email → Azure app Client ID*.
5. Click **Connect Outlook**. A Microsoft page opens; enter the code shown in the app and approve. The app keeps a refresh token in `server/data/outlook-token.json`.

> Work/school accounts may need an admin to allow the app. If so, pick *Personal only* and use an outlook.com/hotmail address, or ask IT.

**Outlook SMTP alternative:** turn on 2-step verification, create an app password, then choose *Outlook SMTP + app password*. Microsoft is retiring password-based SMTP for many accounts, so Microsoft sign-in or Gmail is recommended.

## Picking an AI provider

| Provider | Default model | Notes |
|---|---|---|
| OpenAI | `gpt-4o-mini` | cheap and good at JSON |
| Anthropic | `claude-haiku-5-5` | |
| Gemini | `gemini-2.5-flash` | free tier available |
| Groq | `llama-3.3-70b-versatile` | very fast, free tier |
| OpenRouter | `openai/gpt-4o-mini` | one key for hundreds of models |
| DeepSeek | `deepseek-chat` | very cheap |
| Ollama | `llama3.1` | fully local, no key (`ollama serve`) |
| Custom | — | any OpenAI-compatible `/v1` URL (LM Studio, vLLM, Azure OpenAI proxy…) |

You can type any model name to override the default. Each processed job uses two short calls (score and letter). The free keyword filter and the *Max AI-scored jobs per run* setting keep costs low: about 30 calls per run with the defaults.

## What "auto-apply" can and can't do

- ✅ **Jobs that list an apply email** (common on Remotive, We Work Remotely and smaller companies): fully automatic. The app writes the letter, attaches your CV and sends from Outlook.
- ↗️ **Jobs that apply through a website or ATS** (Greenhouse, Lever, Workable…): the app can't fill those forms. It drafts the letter and puts the job in **Apply on site**. You open the link, paste the letter, then click *Mark applied*.
- The app only ever sends what the AI wrote from your CV. Read a few drafts before turning on auto-send.

## Configuration reference

All settings live in the UI and are saved to `server/data/settings.json`. `.env` values are used only when the matching UI field is empty.

| Setting | Default | Meaning |
|---|---|---|
| Fetch schedule | `0 */6 * * *` | cron expression; Remotive asks for at most ~4 requests/day |
| Min keyword score | 30 | free pre-filter before any AI call |
| Min AI fit score | 70 | below this → "Low match", no letter |
| Max AI-scored per run | 15 | caps token spend |
| Daily send limit | 10 | hard cap on emails per day |
| Only jobs posted within | 14 days | ignore stale postings |

Command line: `npm run fetch --prefix server` fetches once. Add `-- --process` to also run the AI and auto-apply.

## Project layout

```
server/
  src/index.js        Express API (+ serves client/dist in production)
  src/sources/*.js    one file per job board — add your own here
  src/aggregator.js   fetch, dedupe, store
  src/matching.js     keyword + region scoring
  src/llm.js          provider-agnostic LLM client
  src/ai.js           fit scoring, cover letters, CV keywords
  src/cv.js           PDF/DOCX parsing
  src/outlook.js      Microsoft Graph device sign-in + SMTP
  src/applier.js      automation pipeline, send limits
  src/scheduler.js    cron
  data/               your jobs, applications, CV, settings, tokens (git-ignored)
client/
  src/                React UI (Vite)
```

## Privacy & security

- Runs on your machine and binds to `127.0.0.1` with no login. Don't expose it to the internet as-is.
- Your CV text and job descriptions go only to the LLM provider you configure. Emails go only through your Outlook account.
- `server/data/` holds your API key and Outlook token. It's git-ignored; keep it private.
- Respect each board's terms. This app uses their official public APIs/feeds and links every job back to its source.

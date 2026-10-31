# Explain Better

A practice platform for explaining ideas clearly: **Challenge → Write → AI feedback → Revise → Compare → Repeat.**

Stack: Next.js (App Router, TypeScript), Tailwind + shadcn/ui, Supabase (Postgres, Auth, RLS), Google Gemini via `@google/genai`, Zod, PostHog, Vercel.

## 1. Local setup

1. Install Node.js 20 or newer, then run `npm install`.
2. Copy `.env.example` to `.env.local` and fill in every value (see the table below). Never commit `.env.local`.
3. Set up Supabase (section 2), then seed the challenges with `npm run seed`.
4. Check the AI connection with `npm run smoke`.
5. Start the app with `npm run dev` and open http://localhost:3000

## 2. Supabase

1. **Create the database tables.** Supabase → SQL Editor → New query → paste all of `supabase/schema.sql` → Run. The file is safe to run again after updates.
2. **Turn on anonymous sign-ins.** Authentication → Sign In / Providers → turn on **Allow anonymous sign-ins**. Without this, nobody can submit an answer.
3. **Turn on email.** Authentication → Sign In / Providers → Email: enabled. Keep "Confirm email" on.
4. **Set the URLs.** Authentication → URL Configuration:
   - **Site URL:** your live address, e.g. `https://your-app.vercel.app` (use `http://localhost:3000` while developing).
   - **Redirect URLs:** add `http://localhost:3000/**` and `https://your-app.vercel.app/**`. Magic links land on `/auth/callback`.
5. **Email rate limit.** Supabase's built-in email sender allows only a few emails per hour per project. That is fine for testing but not for real users. Before launch, add your own SMTP provider under Authentication → Emails → SMTP Settings. When the limit is hit, users see "Please try again in a few minutes. Your progress is safe on this device."

## 3. Commands

| Command | What it does | Live AI calls? |
|---|---|---|
| `npm run doctor` | Checks env var names, Supabase, guest sign-in, seeding (count must match `docs/challenges.json`) and the exact database calls the app makes (with a throwaway user it then deletes). Prints PASS/FAIL with a fix hint | no |
| `npm run ai:recent` | Last 40 AI calls (model, success, error, latency) and today's counts per error. No user text | no |
| `npm run latency -- --yes` | Times one golden answer on the configured models (up to 6 calls). `--models a,b` tests other models; `--why` shows which check failed | **yes** |
| `npm run dev` | Starts the app locally | when you submit |
| `npm run validate:challenges` | Checks `docs/challenges.json`: fields, unique titles and slugs, difficulty 1 to 3, allowed types, prompt length, and that the original 40 are unchanged. Prints counts per type and topic | no |
| `npm run seed` | Loads `docs/challenges.json` into the database (upsert by title, safe to re-run) | no |
| `npm test` | Unit tests with a fake AI | **no** |
| `npm run lint` / `npm run typecheck` / `npm run build` | Code checks and production build | no |
| `npm run smoke` | One tiny real call per model; prints model, success and latency | **yes (2 calls)** |
| `npm run golden` | Scores all 20 golden-set answers and compares them with the founder's scores. Saves `scripts/output/golden_results.md` | **yes (about 20 to 40 calls)** |
| `npm run golden:consistency -- --id 3 --label B` | Scores one answer 5 times and shows how much the scores move | **yes (5 to 10 calls)** |

The golden scripts ask for confirmation (skip it with `-- --yes`). They stop immediately if the model is unavailable, the key is wrong, or the daily quota is used up.

**Golden runs resume.** After every answer, progress is saved to `scripts/output/golden_partial.json`. If the run stops (Google busy, Ctrl+C), run `npm run golden` again and finished answers are skipped. Use `npm run golden -- --fresh` to start over. If Google returns a temporary error, the same answer is retried up to 3 times (waiting 20s, 40s, then 60s). After 3 answers in a row fail, the run stops with a message. The report covers completed answers only and says how many are incomplete. Golden scores are never edited.

**Something not working?** Run `npm run doctor` first. "Submit does nothing" and "We couldn't start your guest session" almost always mean anonymous sign-ins are off, or the schema needs re-running.

## Supabase checklist

- [ ] SQL Editor: run all of `supabase/schema.sql` (again after every update; it is safe to re-run)
- [ ] Authentication → Sign In / Providers → **Allow anonymous sign-ins**: ON
- [ ] Authentication → Sign In / Providers → Email: ON
- [ ] Authentication → URL Configuration → Site URL and Redirect URLs (`http://localhost:3000/**`, `https://your-app.vercel.app/**`)
- [ ] Run `npm run validate:challenges`, `npm run seed`, then `npm run doctor` (all PASS)

## Challenge types

There are 15 types: the original six (explain, analogy, simplify, constraint, summarize, argue) and nine added later (persuade, spot-the-flaw, pitch, story, how-to, decision, estimate, empathy, two-level). Labels, one-line descriptions and icons live in `lib/challenge-types.ts`; an unknown type still shows, with a generic icon. How challenges are designed, the quality checklist and the sources for every fact are in `docs/CHALLENGE_DESIGN.md`. To add challenges: append them to the end of `docs/challenges.json` (never edit the first 40), run `npm run validate:challenges`, then `npm run seed`.

## Look and feel

Light and dark themes. The app follows the device setting until someone taps the sun/moon button in the header; that choice is remembered on that device (via `next-themes`, with no flash on load). All colours are CSS variables in `app/globals.css`, including the three band colours (Clear, Mostly clear, Needs work). Headings use the Fraunces serif; body text uses Geist. Animations are gentle and switch off when the device asks for reduced motion.

## Voice answers

"Speak your answer" uses the browser's built-in speech recognition (Web Speech API). It works in Chrome, Edge and Android browsers; elsewhere the button is hidden. In Chrome and Edge, the browser sends microphone audio to Google's or Microsoft's speech service to produce text. **We never receive or store audio**, only the text and how long the person spoke. Listening stops at 400 words or 5 minutes. The feedback prompt is told the answer was dictated, so it ignores punctuation slips. Voice answers get a "Speaking pace" card (words per minute, as a guide). Filler words and pauses are not analysed; that needs audio analysis.

## Reliability

Gemini sometimes returns "503 overloaded" or is slow. Each feedback request follows one plan inside a 45-second budget (the route limit is 60s):

1. Main model (`AI_FEEDBACK_MODEL`), 20-second timeout.
2. On a brief server error (500/503), wait about 1 second and try the main model once more.
3. Then, or straight away after a timeout, a 429 or an exhausted daily quota, switch to `AI_FALLBACK_MODEL` (up to 2 tries, with exponential backoff). No attempt starts with less than 5 seconds left.
4. A model that just ran out of daily quota is skipped for an hour; one that was overloaded twice or timed out is skipped for a minute. If every model is skipped, the user gets a friendly message at once and no quota is spent. Each request logs one `[ai:gemini] … path=model:result,…` line (no user text).
4. A daily quota error, a bad model name or a missing key never retries.

The model that actually answered is saved on the feedback row and in `ai_calls`. The page shows a timer, lets people edit, delete or try another challenge while they wait, and shows a Try again button if it fails. The answer is always saved first.

**Daily limits** count only successful AI results, so failures and retries never use up a person's allowance. The global cap counts successes plus quota refusals.

## 4. Environment variables

| Variable | Where it is used | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser and server | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser and server | no (protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | **yes** |
| `AI_PROVIDER` | server (`gemini`) | no |
| `GEMINI_API_KEY` | server only | **yes** |
| `AI_FEEDBACK_MODEL` | server (e.g. `gemini-3.8-flash`) | no |
| `AI_FAST_MODEL` | server, used for model answers (e.g. `gemini-3.5-flash-lite`) | no |
| `AI_FALLBACK_MODEL` | server, used when the main model is busy, slow or out of daily quota (default: `AI_FAST_MODEL`). Use a different model family from the main one, e.g. `gemini-3.5-flash-lite`, and never a deprecated alias. Check with `npm run latency` | no |
| `AI_THINKING_LEVEL` | Gemini 3+ only: `minimal`, `low` (default) or `medium`. Some models reject `minimal` | no |
| `AI_USER_DAILY_LIMIT` | AI requests per person per day (default 10) | no |
| `AI_IP_DAILY_LIMIT` | AI requests per network per day (default 30) | no |
| `AI_GLOBAL_DAILY_CAP` | AI requests in total per day (default 150) | no |
| `NEXT_PUBLIC_POSTHOG_KEY` | browser analytics (the app works without it) | no |
| `NEXT_PUBLIC_POSTHOG_HOST` | e.g. `https://us.i.posthog.com` or `https://eu.i.posthog.com` | no |
| `NEXT_PUBLIC_SITE_URL` | links and Open Graph tags | no |
| `NEXT_PUBLIC_CONTACT_EMAIL` | footer "Send feedback" and the policy pages | no |
| `IP_HASH_SALT` | server only, a long random string | **yes** |

Days are counted in India time (Asia/Kolkata).

## 5. Deploying to Vercel (when you are ready)

1. Push the repository to GitHub and import it in Vercel (framework: Next.js; build command: `npm run build`).
2. In Vercel → Project → Settings → Environment Variables, add every variable above for Production (and Preview if you use it). Do **not** prefix `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` or `IP_HASH_SALT` with `NEXT_PUBLIC_`; they must stay server-only.
3. Set `NEXT_PUBLIC_SITE_URL` to your Vercel address, and add that address to Supabase's Site URL and Redirect URLs (section 2).
4. Deploy. The build regenerates the rubric module from `docs/` automatically, so nothing reads `docs/` at runtime.
5. Keep the database awake: Supabase pauses free projects after about a week with no activity. `vercel.json` schedules a daily call to `/api/keepalive` that does one tiny read. Optionally add a `CRON_SECRET` variable in Vercel (any long random string) so only Vercel's scheduler can call it.

## 6. Free-tier warning

The Gemini free tier has small per-minute and per-day quotas, and free-tier models are often overloaded at busy times. **It is not production capacity.** On the free tier, Google may use inputs and outputs to improve its products, and people may review them; the Privacy page says so. The daily limits above protect the quota. For real launch traffic, move to a paid Gemini tier and raise the limits.

## 7. Known limitations

- **Guest data is not merged when logging in.** Everyone starts as an anonymous (guest) user. "Save your progress" adds an email to that same guest account, so nothing is lost. But "Log in" on a new device switches to the saved account, and anything written as a separate guest on that device stays with that guest account. It is not merged.
- Model answers are generated once per original answer and cached. They are never regenerated.
- The revision survey is asked once per person (stored in `revision_surveys`).
- Limits count requests, not tokens.
- The Terms and Privacy pages are plain-English starting drafts, not legal advice.

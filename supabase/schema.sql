-- Explain Better: database schema.
-- Paste this whole file into the Supabase SQL Editor and click Run.
-- Safe to re-run: it only creates what is missing and recreates policies.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- challenges: public practice prompts
-- ---------------------------------------------------------------------------
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null unique,
  prompt text not null,
  type text not null,
  topic text not null,
  difficulty int not null check (difficulty between 1 and 5),
  audience text not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- attempts: one written answer to a challenge
-- ---------------------------------------------------------------------------
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  parent_attempt_id uuid references public.attempts (id) on delete set null,
  body text not null check (char_length(body) between 1 and 6000),
  word_count int not null check (word_count >= 0),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- feedback: AI feedback for an attempt (at most one per attempt)
-- ---------------------------------------------------------------------------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.attempts (id) on delete cascade,
  scores jsonb not null,
  justifications jsonb,
  overall numeric(2, 1) not null check (overall between 0 and 5),
  band text not null check (band in ('Clear', 'Mostly clear', 'Needs work')),
  strengths text[] not null default '{}',
  issues jsonb not null default '[]',
  one_priority_fix text not null,
  audience_fit_note text,
  feedback_text text not null,
  revision_note jsonb,
  model_answer text,
  model text not null,
  prompt_version text not null,
  helpful boolean,
  created_at timestamptz not null default now()
);
-- Columns added after the first version (kept for re-runs on older databases)
alter table public.feedback add column if not exists justifications jsonb;
alter table public.feedback add column if not exists audience_fit_note text;
alter table public.feedback add column if not exists model_answer text;
alter table public.feedback add column if not exists helpful boolean;

-- ---------------------------------------------------------------------------
-- drafts: autosaved, not-yet-submitted text (one per user per challenge)
-- ---------------------------------------------------------------------------
create table if not exists public.drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 6000),
  updated_at timestamptz not null default now(),
  unique (user_id, challenge_id)
);

-- ---------------------------------------------------------------------------
-- ai_calls: one row per AI request (no user text, no prompts, no keys)
-- ---------------------------------------------------------------------------
create table if not exists public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  ip_hash text,
  kind text not null,
  model text,
  latency_ms int,
  input_tokens int,
  output_tokens int,
  success boolean not null,
  error text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- revision_surveys and pro_waitlist (used in later sessions)
-- ---------------------------------------------------------------------------
create table if not exists public.revision_surveys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  attempt_id uuid references public.attempts (id) on delete cascade,
  felt_better boolean,
  created_at timestamptz not null default now()
);

create table if not exists public.pro_waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists attempts_user_id_idx on public.attempts (user_id);
create index if not exists attempts_challenge_id_idx on public.attempts (challenge_id);
create index if not exists attempts_created_at_idx on public.attempts (created_at);
create index if not exists attempts_parent_idx on public.attempts (parent_attempt_id);
create index if not exists feedback_created_at_idx on public.feedback (created_at);
create index if not exists drafts_challenge_id_idx on public.drafts (challenge_id);
create index if not exists ai_calls_user_id_created_idx on public.ai_calls (user_id, created_at);
create index if not exists ai_calls_created_at_idx on public.ai_calls (created_at);
create index if not exists revision_surveys_user_id_idx on public.revision_surveys (user_id);
create index if not exists revision_surveys_attempt_id_idx on public.revision_surveys (attempt_id);
create index if not exists revision_surveys_created_at_idx on public.revision_surveys (created_at);
create index if not exists challenges_created_at_idx on public.challenges (created_at);

-- ---------------------------------------------------------------------------
-- Row Level Security (on every table)
-- ---------------------------------------------------------------------------
alter table public.challenges enable row level security;
alter table public.attempts enable row level security;
alter table public.feedback enable row level security;
alter table public.drafts enable row level security;
alter table public.ai_calls enable row level security;
alter table public.revision_surveys enable row level security;
alter table public.pro_waitlist enable row level security;

-- challenges: everyone can read published challenges
drop policy if exists "challenges_read_published" on public.challenges;
create policy "challenges_read_published" on public.challenges
  for select to anon, authenticated
  using (is_published);

-- attempts: users read and insert only their own
drop policy if exists "attempts_select_own" on public.attempts;
create policy "attempts_select_own" on public.attempts
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "attempts_insert_own" on public.attempts;
create policy "attempts_insert_own" on public.attempts
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (
      parent_attempt_id is null
      or exists (
        select 1 from public.attempts p
        where p.id = parent_attempt_id and p.user_id = auth.uid()
      )
    )
  );

-- feedback: users read only feedback on their own attempts.
-- Inserts happen only in the server route (service role), so nobody can
-- write their own scores from the browser.
drop policy if exists "feedback_insert_own" on public.feedback;
drop policy if exists "feedback_select_own" on public.feedback;
create policy "feedback_select_own" on public.feedback
  for select to authenticated
  using (
    exists (
      select 1 from public.attempts a
      where a.id = attempt_id and a.user_id = auth.uid()
    )
  );

-- drafts: users manage only their own
drop policy if exists "drafts_select_own" on public.drafts;
create policy "drafts_select_own" on public.drafts
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "drafts_insert_own" on public.drafts;
create policy "drafts_insert_own" on public.drafts
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "drafts_update_own" on public.drafts;
create policy "drafts_update_own" on public.drafts
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "drafts_delete_own" on public.drafts;
create policy "drafts_delete_own" on public.drafts
  for delete to authenticated
  using (user_id = auth.uid());

-- ai_calls, revision_surveys, pro_waitlist: no policies on purpose.
-- With RLS on and no policies, browsers cannot read or write them.
-- Server routes use the service role key, which bypasses RLS.

-- ---------------------------------------------------------------------------
-- Session 2 additions (safe to re-run)
-- ---------------------------------------------------------------------------

-- Revision drafts: a draft belongs to a challenge AND (optionally) the attempt being revised.
alter table public.drafts
  add column if not exists parent_attempt_id uuid references public.attempts (id) on delete cascade;
alter table public.drafts drop constraint if exists drafts_user_id_challenge_id_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'drafts_user_challenge_parent_key') then
    alter table public.drafts
      add constraint drafts_user_challenge_parent_key
      unique nulls not distinct (user_id, challenge_id, parent_attempt_id);
  end if;
end $$;

-- The revision survey is asked once per person.
create unique index if not exists revision_surveys_user_once_idx on public.revision_surveys (user_id);

-- Per-IP daily limit lookups.
create index if not exists ai_calls_ip_hash_created_idx on public.ai_calls (ip_hash, created_at);

-- ---------------------------------------------------------------------------
-- Session 3 additions (safe to re-run): voice answers
-- ---------------------------------------------------------------------------
alter table public.attempts add column if not exists input_mode text not null default 'text';
alter table public.attempts add column if not exists speech_seconds int;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'attempts_input_mode_check') then
    alter table public.attempts
      add constraint attempts_input_mode_check check (input_mode in ('text', 'voice'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'attempts_speech_seconds_check') then
    alter table public.attempts
      add constraint attempts_speech_seconds_check check (speech_seconds is null or speech_seconds between 0 and 3600);
  end if;
end $$;

-- Ask the API to reload its column list right away.
notify pgrst, 'reload schema';

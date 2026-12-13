-- Comments from players: reviews (stars, shown on the website and in the game), problem reports and ideas
-- (only you see those). Run this once in Supabase: SQL Editor → New query → paste all of it → Run.
--
-- Where to read them: Table Editor → feedback. To hide a review, untick its "approved" box.
-- Want to check every review before it shows? Run this line too:
--   alter table public.feedback alter column approved set default false;
-- (then new reviews only show once you tick "approved").

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('review', 'problem', 'idea')),
  stars smallint check (stars between 1 and 5),
  name text not null default 'A player' check (char_length(name) between 1 and 24),
  message text not null check (char_length(message) between 1 and 500),
  tags text[] not null default '{}' check (cardinality(tags) <= 6),
  source text not null default 'web' check (source in ('web', 'app')),
  approved boolean not null default true,
  constraint review_has_stars check (kind <> 'review' or stars is not null)
);

alter table public.feedback enable row level security;

-- Anyone playing can send feedback. They can only fill in these columns (not the date, the id or "approved").
drop policy if exists "players can send feedback" on public.feedback;
create policy "players can send feedback" on public.feedback for insert to anon, authenticated with check (true);
revoke all on public.feedback from anon, authenticated;
grant insert (kind, stars, name, message, tags, source) on public.feedback to anon, authenticated;

-- Everyone can read approved reviews. Problem reports and ideas stay private: only you see them, in the Table Editor.
drop policy if exists "everyone can read approved reviews" on public.feedback;
create policy "everyone can read approved reviews" on public.feedback for select to anon, authenticated using (kind = 'review' and approved);
grant select (id, created_at, kind, stars, name, message, tags) on public.feedback to anon, authenticated;

create index if not exists feedback_reviews on public.feedback (created_at desc) where kind = 'review' and approved;

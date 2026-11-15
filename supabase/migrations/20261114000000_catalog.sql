-- Sprint 1: curated catalog, API response cache, and a review queue for live discoveries.
-- RLS is enabled with NO policies: only the service role (Edge Functions, scripts) can read/write.
-- Kids never query these tables directly.

create table if not exists public.books (
  id                 text primary key,               -- slug, e.g. 'dog-man'
  title              text not null,
  author             text not null,                  -- display string
  authors            text[] not null,
  grade_bands        text[] not null check (grade_bands <@ array['K-1','2-3','4-5'] and cardinality(grade_bands) > 0),
  genre              text not null check (genre in ('funny','adventure','fantasy','scifi','mystery','spooky','heart','sports','real')),
  tags               text[] not null default '{}',
  famous_for         boolean not null default false,
  read_alike_authors text[] not null default '{}',
  -- enrichment (never overwrites the curated columns above)
  ol_work_key        text,
  cover_id           integer,
  google_cover       text,
  isbn               text,
  description        text,
  review             text not null default 'pending' check (review in ('pending','approved','rejected')),
  updated_at         timestamptz not null default now()
);
create index if not exists books_review_idx on public.books (review);

create table if not exists public.api_cache (
  key        text primary key,
  value      jsonb not null,
  expires_at timestamptz not null
);
create index if not exists api_cache_expires_idx on public.api_cache (expires_at);

-- Live Open Library results that passed the automatic kid filters, waiting for a human.
-- A curator approves one by copying it into books with review = 'approved'.
create table if not exists public.discovery_queue (
  ol_work_key text primary key,
  title       text not null,
  authors     text[] not null,
  cover_id    integer,
  subjects    text[] not null default '{}',
  genre       text not null,
  seen_count  integer not null default 1,
  first_seen  timestamptz not null default now(),
  status      text not null default 'pending' check (status in ('pending','approved','rejected'))
);

alter table public.books           enable row level security;
alter table public.api_cache       enable row level security;
alter table public.discovery_queue enable row level security;

-- Daily cleanup of expired cache rows (pg_cron is available on Supabase; enable it in Dashboard → Database → Extensions).
-- select cron.schedule('purge-api-cache', '17 3 * * *', $$delete from public.api_cache where expires_at < now()$$);

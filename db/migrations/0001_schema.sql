-- Tables, indexes and counters.
-- Runs unchanged on Supabase (production) and PGlite (local development, tests).

-- Supabase has a schema for extensions, which its public web API does not serve.
do $$
declare
  home text := coalesce(to_regnamespace('extensions')::text, 'public');
begin
  execute format('create extension if not exists postgis with schema %s', home);
  execute format('create extension if not exists pg_trgm with schema %s', home);
end $$;

create table users (
  id uuid primary key default gen_random_uuid(),
  handle text not null unique check (handle ~ '^[a-z0-9-]{3,40}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  role text not null default 'user' check (role in ('user', 'admin')),
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table areas (
  id text primary key,
  name text not null,
  blurb text not null default '',
  lat double precision not null,
  lng double precision not null,
  radius_m integer not null check (radius_m > 0)
);

-- A food festival, night market or fair. The grounds are a point and a radius,
-- which is close enough to answer "am I at this event?".
create table events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 120),
  venue text not null check (char_length(venue) between 2 and 120),
  area_id text references areas (id),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  grounds_radius_m integer not null default 200 check (grounds_radius_m between 20 and 5000),
  starts_on date not null,
  ends_on date not null,
  opens_at time not null default '12:00',
  closes_at time not null default '22:00',
  status text not null default 'unverified' check (status in ('unverified', 'verified')),
  is_sample boolean not null default false,
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check (closes_at > opens_at)
);

-- The brand behind a stall. It outlives any single event.
create table vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index vendors_name_key on vendors (lower(name));

-- Everything you can stop at. Cafés, restaurants and pubs are 'place' rows;
-- a festival stall is a 'kiosk' row tied to its event. One table means one
-- search, one ranking and one planner cover both.
create table spots (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('place', 'kiosk')),
  name text not null check (char_length(name) between 1 and 120),
  category text not null
    check (category in ('cafe', 'restaurant', 'quick_bite', 'dessert', 'bar')),
  cuisine text[] not null default '{}',
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  geog geography (Point, 4326) generated always as
    (st_setsrid(st_makepoint(lng, lat), 4326)::geography) stored,
  address text,
  area_id text references areas (id),
  opening_hours text, -- OpenStreetMap syntax, e.g. "Mo-Su 10:00-23:00"
  veg text check (veg in ('only', 'yes', 'no')),
  is_chain boolean not null default false,
  source text not null default 'community' check (source in ('osm', 'community', 'sample')),
  source_id text,
  event_id uuid references events (id) on delete cascade,
  vendor_id uuid references vendors (id) on delete set null,
  stall_label text check (char_length(stall_label) <= 40),
  official jsonb not null default '{}', -- details published by a verified owner
  claimed_by uuid references users (id) on delete set null,
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint kiosks_belong_to_an_event check ((kind = 'kiosk') = (event_id is not null)),
  unique (source, source_id)
);
create index spots_geog_idx on spots using gist (geog);
create index spots_name_trgm_idx on spots using gin (name gin_trgm_ops);
create index spots_event_idx on spots (event_id) where event_id is not null;

create table trails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  summary text not null default '' check (char_length(summary) <= 1000),
  area_id text references areas (id),
  walked_on date,
  visibility text not null default 'private'
    check (visibility in ('private', 'unlisted', 'public')),
  origin text not null default 'journal' check (origin in ('journal', 'planner', 'fork')),
  forked_from uuid references trails (id) on delete set null,
  is_sample boolean not null default false,
  save_count integer not null default 0,
  fork_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index trails_feed_idx on trails (published_at desc) where visibility = 'public';
create index trails_user_idx on trails (user_id, updated_at desc);

create table stops (
  id uuid primary key default gen_random_uuid(),
  trail_id uuid not null references trails (id) on delete cascade,
  spot_id uuid not null references spots (id),
  position integer not null check (position >= 0),
  at_time time,
  items text[] not null default '{}',
  rating smallint check (rating between 1 and 5),
  note text not null default '' check (char_length(note) <= 1000),
  spend integer check (spend between 0 and 100000), -- rupees, per person
  created_at timestamptz not null default now(),
  unique (trail_id, position) deferrable initially deferred
);
create index stops_spot_idx on stops (spot_id);

-- Photos live in Postgres to keep the demo to one service.
-- See docs/decisions/0004-photos-in-postgres.md for when to change that.
create table photos (
  id uuid primary key default gen_random_uuid(),
  stop_id uuid not null references stops (id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes bytea not null check (octet_length(bytes) <= 2000000),
  created_at timestamptz not null default now()
);
create index photos_stop_idx on photos (stop_id);

create table saves (
  user_id uuid not null references users (id) on delete cascade,
  trail_id uuid not null references trails (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, trail_id)
);

-- "I own this place." Approved by an admin through decide_claim().
create table claims (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid not null references spots (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  evidence text not null check (char_length(evidence) between 10 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index claims_one_pending_per_person
  on claims (spot_id, user_id) where status = 'pending';

-- Every model call, so cost and latency are measured rather than guessed.
create table ai_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users (id) on delete set null,
  purpose text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd double precision not null default 0,
  latency_ms integer not null default 0,
  outcome text not null check (outcome in ('ok', 'invalid', 'refused', 'error')),
  created_at timestamptz not null default now()
);
create index ai_calls_recent_idx on ai_calls (purpose, created_at desc);

-- Plans made by a model, kept for a day so that an identical request reuses the
-- result instead of paying for a second call. Holds nothing about who asked.
create table plan_cache (
  request_key text primary key,
  result jsonb not null,
  created_at timestamptz not null default now()
);

-- Counters stay correct no matter which code path adds a save or a copy.
create function count_saves() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update trails set save_count = save_count + 1 where id = new.trail_id;
  else
    update trails set save_count = greatest(save_count - 1, 0) where id = old.trail_id;
  end if;
  return null;
end $$;

create trigger saves_counter after insert or delete on saves
  for each row execute function count_saves();

create function count_forks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.forked_from is not null then
    update trails set fork_count = fork_count + 1 where id = new.forked_from;
  end if;
  return null;
end $$;

create trigger trails_fork_counter after insert on trails
  for each row execute function count_forks();

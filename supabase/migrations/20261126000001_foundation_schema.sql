create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 1 and 80),
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.private_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 1 and 80),
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.login_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null check (char_length(ip_hash) = 64),
  display_name text not null check (char_length(display_name) between 1 and 64),
  attempted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists login_attempts_ip_hash_attempted_at_idx
  on public.login_attempts (ip_hash, attempted_at desc);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  roblox_username text not null unique check (roblox_username ~ '^[A-Za-z0-9_]{3,20}$'),
  status text not null default 'Active' check (status in ('Trial', 'Active', 'Inactive', 'Retired')),
  join_date date not null default current_date,
  tags text[] not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists members_active_idx
  on public.members (display_name)
  where deleted_at is null;

create table if not exists public.member_private (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references public.members(id) on delete cascade,
  discord_tag text check (discord_tag is null or char_length(discord_tag) <= 64),
  notes text not null default '' check (char_length(notes) <= 4000),
  member_code_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 32),
  color text not null default '#C9C9CE' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default 'shield' check (char_length(icon) between 1 and 40),
  position integer not null default 0,
  permissions text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.member_roles (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, role_id)
);

create table if not exists public.stats_library (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 20),
  description text not null default '' check (char_length(description) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists stats_library_name_lower_uidx
  on public.stats_library (lower(name));

create table if not exists public.stat_sets (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 40),
  stat_ids uuid[] not null default '{}',
  scale_min numeric not null default 0,
  scale_max numeric not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scale_max > scale_min)
);

create table if not exists public.member_stats (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  stat_id uuid not null references public.stats_library(id) on delete cascade,
  value numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, stat_id)
);

create table if not exists public.result_fields (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 60),
  field_type text not null check (field_type in ('number', 'rating', 'duration', 'boolean', 'dropdown')),
  unit text not null default '' check (char_length(unit) <= 24),
  min_value numeric not null default 0,
  target_value numeric not null default 1,
  max_value numeric not null default 100,
  direction text not null default 'higher_better' check (direction in ('higher_better', 'lower_better')),
  weight numeric not null default 1 check (weight >= 0),
  active boolean not null default true,
  period_scope text not null default 'weekly' check (period_scope in ('weekly', 'monthly', 'season', 'custom')),
  options jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_value >= min_value)
);

create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  field_id uuid not null references public.result_fields(id) on delete cascade,
  period_key text not null check (char_length(period_key) between 1 and 40),
  period_start date,
  period_end date,
  value_numeric numeric,
  value_text text check (value_text is null or char_length(value_text) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, field_id, period_key)
);

create table if not exists public.grade_config (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 40),
  bands jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wars (
  id uuid primary key default gen_random_uuid(),
  opponent text not null check (char_length(trim(opponent)) between 1 and 80),
  war_date date not null default current_date,
  war_type text not null default 'Clan War' check (char_length(war_type) between 1 and 40),
  result text not null check (result in ('win', 'loss', 'draw')),
  score text not null default '' check (char_length(score) <= 40),
  screenshot_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.war_participants (
  id uuid primary key default gen_random_uuid(),
  war_id uuid not null references public.wars(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (war_id, member_id)
);

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  time_limit_seconds integer not null default 300 check (time_limit_seconds > 0),
  attempts_allowed integer not null default 1 check (attempts_allowed > 0),
  pass_mark numeric not null default 70 check (pass_mark between 0 and 100),
  shuffle_questions boolean not null default false,
  linked_field_id uuid references public.result_fields(id) on delete set null,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  question_type text not null check (question_type in ('multiple_choice', 'true_false')),
  prompt text not null check (char_length(trim(prompt)) between 1 and 1000),
  options jsonb not null,
  correct_option_index integer not null check (correct_option_index >= 0),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  answers jsonb not null,
  score numeric not null check (score between 0 and 100),
  passed boolean not null,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (char_length(trim(name)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 240),
  rule jsonb not null default '{}'::jsonb,
  badge_variant text not null default 'crimson',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.member_achievements (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  awarded_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, achievement_id)
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  roblox_username text not null check (roblox_username ~ '^[A-Za-z0-9_]{3,20}$'),
  discord_tag text not null check (char_length(trim(discord_tag)) between 2 and 64),
  reason text not null check (char_length(trim(reason)) between 1 and 1500),
  availability text not null check (char_length(trim(availability)) between 1 and 300),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  review_note text not null default '' check (char_length(review_note) <= 500),
  ip_hash text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.avatar_cache (
  id uuid primary key default gen_random_uuid(),
  roblox_username text not null unique check (roblox_username ~ '^[a-z0-9_]{3,20}$'),
  roblox_user_id bigint,
  image_url text,
  data_url text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor text not null check (char_length(trim(actor)) between 1 and 64),
  tier text not null check (tier in ('admin', 'member', 'anonymous')),
  action text not null check (char_length(trim(action)) between 1 and 80),
  entity text not null check (char_length(trim(entity)) between 1 and 80),
  entity_id text,
  summary jsonb not null default '{}'::jsonb,
  via_master_key boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists audit_log_created_at_idx
  on public.audit_log (created_at desc);

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'settings',
    'private_settings',
    'login_attempts',
    'members',
    'member_private',
    'roles',
    'member_roles',
    'stats_library',
    'stat_sets',
    'member_stats',
    'result_fields',
    'results',
    'grade_config',
    'wars',
    'war_participants',
    'quizzes',
    'quiz_questions',
    'quiz_attempts',
    'achievements',
    'member_achievements',
    'applications',
    'avatar_cache',
    'audit_log'
  ] loop
    execute format('drop trigger if exists %I on public.%I;', tbl || '_set_updated_at', tbl);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at();',
      tbl || '_set_updated_at',
      tbl
    );
    execute format('alter table public.%I enable row level security;', tbl);
  end loop;
end
$$;

create or replace function public.visitor_can_see(section_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  visibility jsonb;
  raw_value text;
begin
  select s.value into visibility
  from public.settings s
  where s.key = 'visitor_visibility'
  limit 1;

  if visibility is not null and jsonb_typeof(visibility -> section_key) = 'boolean' then
    raw_value := visibility ->> section_key;
    return raw_value::boolean;
  end if;

  return section_key in ('roster', 'stats', 'leaderboard');
end;
$$;

revoke all on all tables in schema public from public, anon, authenticated;
grant all on all tables in schema public to service_role;

grant select on
  public.settings,
  public.roles,
  public.member_roles,
  public.members,
  public.stats_library,
  public.stat_sets,
  public.member_stats,
  public.result_fields,
  public.results,
  public.grade_config,
  public.wars,
  public.war_participants,
  public.achievements,
  public.member_achievements,
  public.avatar_cache
to anon;

drop policy if exists settings_anon_read on public.settings;
create policy settings_anon_read on public.settings
  for select to anon using (true);

drop policy if exists avatar_cache_anon_read on public.avatar_cache;
create policy avatar_cache_anon_read on public.avatar_cache
  for select to anon using (true);

drop policy if exists members_anon_read on public.members;
create policy members_anon_read on public.members
  for select to anon
  using (deleted_at is null and public.visitor_can_see('roster'));

drop policy if exists roles_anon_read on public.roles;
create policy roles_anon_read on public.roles
  for select to anon
  using (public.visitor_can_see('roster'));

drop policy if exists member_roles_anon_read on public.member_roles;
create policy member_roles_anon_read on public.member_roles
  for select to anon
  using (public.visitor_can_see('roster'));

drop policy if exists stats_library_anon_read on public.stats_library;
create policy stats_library_anon_read on public.stats_library
  for select to anon
  using (public.visitor_can_see('stats'));

drop policy if exists stat_sets_anon_read on public.stat_sets;
create policy stat_sets_anon_read on public.stat_sets
  for select to anon
  using (public.visitor_can_see('stats'));

drop policy if exists member_stats_anon_read on public.member_stats;
create policy member_stats_anon_read on public.member_stats
  for select to anon
  using (public.visitor_can_see('stats'));

drop policy if exists result_fields_anon_read on public.result_fields;
create policy result_fields_anon_read on public.result_fields
  for select to anon
  using (public.visitor_can_see('results'));

drop policy if exists results_anon_read on public.results;
create policy results_anon_read on public.results
  for select to anon
  using (public.visitor_can_see('results'));

drop policy if exists grade_config_anon_read on public.grade_config;
create policy grade_config_anon_read on public.grade_config
  for select to anon
  using (public.visitor_can_see('results'));

drop policy if exists wars_anon_read on public.wars;
create policy wars_anon_read on public.wars
  for select to anon
  using (public.visitor_can_see('wars'));

drop policy if exists war_participants_anon_read on public.war_participants;
create policy war_participants_anon_read on public.war_participants
  for select to anon
  using (public.visitor_can_see('wars'));

drop policy if exists achievements_anon_read on public.achievements;
create policy achievements_anon_read on public.achievements
  for select to anon
  using (public.visitor_can_see('achievements'));

drop policy if exists member_achievements_anon_read on public.member_achievements;
create policy member_achievements_anon_read on public.member_achievements
  for select to anon
  using (public.visitor_can_see('achievements'));

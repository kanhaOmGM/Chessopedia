create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 200),
  channel text not null,
  channel_handle text,
  source text not null default 'gm' check (source in ('stl','gm','community','chessable')),
  instructor text,
  series text,
  url text not null check (url ~ '^https://'),
  resource_type text not null check (resource_type in ('playlist','single_video')),
  phase text not null check (phase in ('opening','middlegame','endgame','calculation')),
  categories text[] not null default '{}',
  from_playlist boolean not null default false,
  opening text,
  openings text[] not null default '{}',
  rating_band text not null check (rating_band in ('<1000','1000-1400','1400-1800','1800+')),
  playlist_id text,
  video_id text,
  thumbnail_url text check (thumbnail_url is null or thumbnail_url ~ '^https://'),
  duration_seconds int check (duration_seconds > 0),
  video_count int check (video_count > 0),
  eco_code text,
  description text not null default '' check (char_length(description) <= 600),
  is_approved boolean not null default true,
  created_at timestamptz not null default now(),
  -- standalone videos not unpacked from a playlist must meet minimum lecture duration
  check (resource_type <> 'single_video' or from_playlist or coalesce(duration_seconds, 0) >= 2400),
  check (resource_type <> 'playlist' or coalesce(video_count, 0) >= 1)
);

create table public.user_progress (
  user_id uuid not null references auth.users on delete cascade,
  resource_id uuid not null references public.resources on delete cascade,
  status text not null check (status in ('not_started','in_progress','completed')),
  updated_at timestamptz not null default now(),
  primary key (user_id, resource_id)
);

alter table public.resources enable row level security;
alter table public.user_progress enable row level security;
create policy "read approved" on public.resources for select using (is_approved);
create policy "suggest for review" on public.resources for insert to anon, authenticated with check (not is_approved);
create policy "own progress" on public.user_progress for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

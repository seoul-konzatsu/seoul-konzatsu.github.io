-- ソウル混雑予報: 1タップ体感投票
-- 前提: Supabase ダッシュボード > Authentication > Sign In / Providers で
--       「Allow anonymous sign-ins」を ON にする。
-- 方針: テーブルは RLS で直接アクセスを全面禁止し、検証付きの関数経由でのみ読み書きする。

create table if not exists public.votes (
  user_id   uuid        not null references auth.users (id) on delete cascade,
  area_code text        not null check (area_code ~ '^POI[0-9]{3}$'),
  choice    smallint    not null check (choice between 0 and 2),
  voted_at  timestamptz not null default now(),
  primary key (user_id, area_code)
);

create index if not exists votes_area_time_idx on public.votes (area_code, voted_at desc);

alter table public.votes enable row level security;
alter table public.votes force row level security;
-- ポリシーは作らない = anon / authenticated からの直接 select/insert/update/delete は不可
revoke all on table public.votes from anon, authenticated;

-- 直近60分の集計（誰でも読める。個人は特定されない）
create or replace function public.vote_summary(p_area text)
returns table (choice smallint, n bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select v.choice, count(*)::bigint
  from public.votes v
  where v.area_code = p_area
    and v.voted_at > now() - interval '60 minutes'
  group by v.choice;
$$;

-- 投票（1ユーザー × 1エリアにつき1票。上書き可。連打は60秒に1回まで）
create or replace function public.cast_vote(p_area text, p_choice smallint)
returns table (choice smallint, n bigint)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_area !~ '^POI[0-9]{3}$' or p_choice not between 0 and 2 then
    raise exception 'invalid input' using errcode = '22023';
  end if;

  insert into public.votes as v (user_id, area_code, choice, voted_at)
  values (uid, p_area, p_choice, now())
  on conflict (user_id, area_code) do update
    set choice = excluded.choice, voted_at = excluded.voted_at
    where v.voted_at < now() - interval '60 seconds';

  return query select * from public.vote_summary(p_area);
end;
$$;

revoke all on function public.vote_summary(text) from public;
revoke all on function public.cast_vote(text, smallint) from public;
grant execute on function public.vote_summary(text) to anon, authenticated;
grant execute on function public.cast_vote(text, smallint) to authenticated;

-- 古い票の掃除（任意: pg_cron を有効にした場合）
-- select cron.schedule('purge-old-votes', '17 * * * *', $$delete from public.votes where voted_at < now() - interval '2 days'$$);

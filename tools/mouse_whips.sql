-- ============================================================================================================
-- Mouse whip recordings (2026-12-14, thread "Fix mouse whipping in browser game"). Two streamers' views whipped
-- round on rc11 and nobody could say what the mouse data looked like. The game's whip recorder (MouseLock.jslib)
-- keeps the frames round a jump: what the browser's mouse events said beside what Unity handed the game. The page
-- sends each record here (index.html, "cdgame" what "mouse-whip", at most 3 a visit) so the game's mouse filter can
-- be set from real data. A record holds mouse movement numbers, frame times, the browser's name and the game's
-- size on screen; the Twitch name is only there so a streamer's report can be found, and may be empty.
-- Anyone can call it (players aren't signed in), so it is bounded: one record is 40 KB at most, 300 are taken an
-- hour from everyone together, and rows older than 30 days go as new ones come.
-- Read them:  select at, twitch, build, why, data from private.mouse_whips order by at desc;
-- Also in the game project's Online/supabase/creations.sql (Update Online applies it).
-- ============================================================================================================
create table if not exists private.mouse_whips (
    id     bigint generated always as identity primary key,
    at     timestamptz not null default now(),
    twitch text not null default '',
    build  text not null default '',
    why    text not null default '',
    data   jsonb not null
);
alter table private.mouse_whips enable row level security;
create index if not exists mouse_whips_at on private.mouse_whips (at);

create or replace function public.mouse_whip(q_twitch text, q_build text, q_data jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    if q_data is null or jsonb_typeof(q_data) <> 'object' or octet_length(q_data::text) > 40000 then return false; end if;
    if (select count(*) from private.mouse_whips where at > now() - interval '1 hour') >= 300 then return false; end if;
    delete from private.mouse_whips where at < now() - interval '30 days';
    insert into private.mouse_whips (twitch, build, why, data)
    values (case when coalesce(q_twitch, '') ~ '^[A-Za-z0-9_]{1,25}$' then q_twitch else '' end,
            left(regexp_replace(coalesce(q_build, ''), '[^A-Za-z0-9._-]', '', 'g'), 40),
            left(regexp_replace(coalesce(q_data->>'why', ''), '[^a-z]', '', 'g'), 12),
            q_data);
    return true;
end;
$$;
revoke all on function public.mouse_whip(text, text, jsonb) from public;
grant execute on function public.mouse_whip(text, text, jsonb) to anon, authenticated;

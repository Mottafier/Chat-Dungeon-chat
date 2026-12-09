-- ============================================================================================================
-- Streamer search for the homepage (2026-12-09, thread "Redo the mobile homepage"). Mott: when nobody is live the
-- phone page should still have a streamer search "so it seems like people are playing it". The search box already
-- filters the live dungeons in the page; this adds the streamers who aren't live right now: any channel that has
-- opened a dungeon, with how long ago it was last open. Names only, 2+ letters typed, 8 rows at most.
-- Also in the game project's Online/supabase/creations.sql (Update Online applies it).
-- ============================================================================================================
create or replace function public.find_streamers(q text)
returns table(twitch text, live boolean, ago int)
language sql stable security definer set search_path = public as $$
    select s.twitch, s.open_until > now(), greatest(0, extract(epoch from now() - s.open_until))::int
      from (select distinct on (lower(r.twitch)) r.twitch, r.open_until
              from public.chat_rooms r
             where coalesce(q, '') ~ '^[A-Za-z0-9_]{2,25}$'
               and r.twitch <> '' and r.open_until > 'epoch'
               and position(lower(q) in lower(r.twitch)) > 0
             order by lower(r.twitch), r.open_until desc) s
     order by s.open_until desc
     limit 8;
$$;
revoke all on function public.find_streamers(text) from public;
grant execute on function public.find_streamers(text) to anon, authenticated;

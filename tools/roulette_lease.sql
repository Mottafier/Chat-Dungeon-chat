-- ============================================================================================================
-- One roulette per stream (2026-12-23, ultradan_'s stream: two copies of the game page, in two browsers, both ran
-- the roulette for his channel and split the website's sends between them, so website entries went to a page whose
-- round never had them; Mott "yes fix"). The page's own lock (localStorage cdRoulette:<channel>) only reaches tabs of
-- one browser; this lease reaches every page with the streamer's key. The page holding the lease runs the roulette
-- and takes the website's sends; it renews it every few seconds, and a lease not renewed for 20 s is free.
-- Keyed by the key's streamer AND the channel the page plays (the PC's hidden test games use the owner's key on a
-- test channel and must never take the real stream's lease).
-- (Also in Online/supabase/creations.sql; run by Update Online.)
-- ============================================================================================================
create table if not exists private.roulette_leases (
    lease text primary key,                 -- '<key streamer>|<channel>'
    tab   text not null,                    -- the page's random id
    at    timestamptz not null default now()
);
revoke all on private.roulette_leases from public, anon, authenticated;

-- true: this page holds the lease (taken or renewed); false: another page holds it. q_release: let it go.
create or replace function public.roulette_lease(stream_key text, q_channel text, q_tab text, q_release boolean default false)
returns boolean
language plpgsql volatile security definer set search_path = private, public, extensions as $$
declare v_lease text; v_tab text; v_ok boolean;
begin
    if not private.stream_key_any(stream_key) then raise exception 'wrong stream key' using errcode = '42501'; end if;
    v_tab := left(coalesce(q_tab, ''), 40);
    if v_tab = '' then return false; end if;
    v_lease := lower(left(coalesce(nullif(private.stream_key_streamer(stream_key), ''), '?'), 25)) || '|' ||
               lower(left(regexp_replace(coalesce(q_channel, ''), '[^A-Za-z0-9_]', '', 'g'), 25));
    if q_release then
        delete from private.roulette_leases where lease = v_lease and tab = v_tab;
        return false;
    end if;
    insert into private.roulette_leases as l (lease, tab, at) values (v_lease, v_tab, now())
    on conflict (lease) do update set tab = excluded.tab, at = now()
        where l.tab = excluded.tab or l.at < now() - interval '20 seconds'
    returning true into v_ok;
    if random() < 0.01 then delete from private.roulette_leases where at < now() - interval '1 day'; end if;
    return coalesce(v_ok, false);
end $$;
revoke all on function public.roulette_lease(text, text, text, boolean) from public;
grant execute on function public.roulette_lease(text, text, text, boolean) to anon, authenticated;

notify pgrst, 'reload schema';

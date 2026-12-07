-- ============================================================================================================
-- Browser streamer rooms (2026-12-07, thread "Make chat work in the browser game"). Mott: anyone signed in with
-- Twitch can stream the browser game; their room shows in Fill the Dungeon ONLY while they're live, and the
-- website's sends reach their game. chat.py's open_room / take_requests / answer_requests / mark_requests stay
-- trusted-key only (any room code). These browser_* versions take ANY stream key (an access key from the site's
-- sign-in included) but only ever touch THAT streamer's own room:
--   * private.streamer_rooms   one fixed 4-character room code per streamer (a room they already had keeps its code)
--   * browser_room             open (live) / close the key's own room; never takes over another streamer's room
--   * browser_take_requests    the website sends waiting in the key's own room
--   * browser_answer_requests / browser_mark_requests   status updates, own room's rows only (refunds as usual)
-- The page (browser-chat.js) opens the room only while Twitch says the streamer is live, every 30 s (90 s expiry).
-- ============================================================================================================
create table if not exists private.streamer_rooms (
    streamer text primary key,                                   -- lower(twitch login)
    code     text not null unique check (code ~ '^[A-Z0-9]{4}$'),
    at       timestamptz not null default now()
);
alter table private.streamer_rooms enable row level security;

create or replace function private.key_room(p_key text, p_make boolean default false) returns text
language plpgsql volatile security definer set search_path = private, public, extensions as $$
declare v_st text; v_code text; i int := 0;
begin
    if not private.stream_key_any(p_key) then return null; end if;
    v_st := lower(coalesce(private.stream_key_streamer(p_key), ''));
    if v_st !~ '^[a-z0-9_]{1,25}$' then return null; end if;
    select s.code into v_code from private.streamer_rooms s where s.streamer = v_st;
    if v_code is not null or not p_make then return v_code; end if;
    perform pg_advisory_xact_lock(hashtext('chat dungeon streamer_rooms'));
    select s.code into v_code from private.streamer_rooms s where s.streamer = v_st;
    if v_code is not null then return v_code; end if;
    -- a room this streamer already had (Mott's MOTT from chat.py) keeps its code, unless someone else holds it
    select r.code into v_code from public.chat_rooms r where lower(r.twitch) = v_st order by r.open_until desc limit 1;
    if v_code is not null and exists (select 1 from private.streamer_rooms s where s.code = v_code) then v_code := null; end if;
    while v_code is null loop
        i := i + 1;
        if i > 60 then raise exception 'no room code'; end if;
        v_code := upper(left(regexp_replace(encode(extensions.gen_random_bytes(8), 'base64'), '[^A-Za-z2-9]|[OoIiLl]', '', 'g'), 4));
        if v_code !~ '^[A-Z0-9]{4}$' or exists (select 1 from public.chat_rooms r where r.code = v_code)
           or exists (select 1 from private.streamer_rooms s where s.code = v_code) then
            v_code := null;
        end if;
    end loop;
    insert into private.streamer_rooms (streamer, code) values (v_st, v_code);
    return v_code;
end $$;
revoke all on function private.key_room(text, boolean) from public, anon, authenticated;

-- open (q_open true: the streamer is live, good for 90 s) or close the key's own room; returns its code
create or replace function public.browser_room(stream_key text, q_open boolean default true) returns text
language plpgsql volatile security definer set search_path = private, public as $$
declare v_code text; v_st text;
begin
    v_code := private.key_room(stream_key, coalesce(q_open, false));
    if v_code is null then
        if coalesce(q_open, false) then raise exception 'wrong stream key' using errcode = '42501'; end if;
        return null;
    end if;
    v_st := lower(private.stream_key_streamer(stream_key));
    if coalesce(q_open, false) then
        insert into public.chat_rooms as r (code, twitch, open_until) values (v_code, v_st, now() + interval '90 seconds')
        on conflict (code) do update set twitch = excluded.twitch, open_until = excluded.open_until
         where lower(r.twitch) in ('', excluded.twitch);          -- (never takes over another streamer's room)
    else
        update public.chat_rooms r set open_until = least(r.open_until, now()) where r.code = v_code and lower(r.twitch) = v_st;
    end if;
    return v_code;
end $$;
revoke all on function public.browser_room(text, boolean) from public;
grant execute on function public.browser_room(text, boolean) to anon, authenticated;

create or replace function public.browser_take_requests(stream_key text, k integer default 20)
returns setof public.creation_requests
language plpgsql volatile security definer set search_path = private, public as $$
declare v_code text := private.key_room(stream_key, false);
begin
    if v_code is null then raise exception 'wrong stream key' using errcode = '42501'; end if;
    return query
    update public.creation_requests r set taken_at = now(), updated_at = now()
    where r.id in (select q.id from public.creation_requests q
                   where q.taken_at is null and q.channel = v_code
                     and q.created_at > now() - interval '2 minutes'
                     and (q.paid_action <> 'make' or not exists (select 1 from private.designer_config))
                   order by q.created_at limit least(greatest(coalesce(k, 20), 1), 50)
                   for update skip locked)
    returning r.*;
end $$;
revoke all on function public.browser_take_requests(text, integer) from public;
grant execute on function public.browser_take_requests(text, integer) to anon, authenticated;

-- only rows of the key's own room that it took
create or replace function private.own_rows(p_key text, rows jsonb) returns jsonb
language sql stable security definer set search_path = private, public as $$
    select coalesce(jsonb_agg(x), '[]'::jsonb)
      from jsonb_array_elements(case when jsonb_typeof(rows) = 'array' then rows else '[]'::jsonb end) x
     where exists (select 1 from public.creation_requests q
                    where q.id = (x ->> 'id')::bigint and q.taken_at is not null
                      and q.channel = private.key_room(p_key, false));
$$;
revoke all on function private.own_rows(text, jsonb) from public, anon, authenticated;

create or replace function public.browser_answer_requests(stream_key text, rows jsonb) returns integer
language plpgsql volatile security definer set search_path = private, public as $$
declare n int; v jsonb;
begin
    if private.key_room(stream_key, false) is null then raise exception 'wrong stream key' using errcode = '42501'; end if;
    v := private.own_rows(stream_key, rows);
    update public.creation_requests q
       set answered_ok = coalesce((x ->> 'ok')::boolean, false), answer = left(coalesce(x ->> 'message', ''), 200), updated_at = now()
      from jsonb_array_elements(v) x
     where q.id = (x ->> 'id')::bigint;
    get diagnostics n = row_count;
    perform private.refund_failed(v);
    return n;
end $$;
revoke all on function public.browser_answer_requests(text, jsonb) from public;
grant execute on function public.browser_answer_requests(text, jsonb) to anon, authenticated;

create or replace function public.browser_mark_requests(stream_key text, rows jsonb) returns integer
language plpgsql volatile security definer set search_path = private, public as $$
declare n int; v jsonb;
begin
    if private.key_room(stream_key, false) is null then raise exception 'wrong stream key' using errcode = '42501'; end if;
    v := private.own_rows(stream_key, rows);
    update public.creation_requests q
       set status = case when q.funded_at is not null and x ->> 'status' = 'pledge' then q.status
                         else left(coalesce(nullif(x ->> 'status', ''), q.status), 20) end,
           kind   = left(coalesce(nullif(x ->> 'kind', ''), q.kind), 20),
           thing  = left(coalesce(nullif(x ->> 'thing', ''), q.thing), 80),
           updated_at = now()
      from jsonb_array_elements(v) x
     where q.id = (x ->> 'id')::bigint;
    get diagnostics n = row_count;
    perform private.refund_failed(v);
    return n;
end $$;
revoke all on function public.browser_mark_requests(text, jsonb) from public;
grant execute on function public.browser_mark_requests(text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';

-- ============================================================================================================
-- Emote reactions on website chat (2026-12-18, Mott: "just like discord reactions work"; site thread "Add emote
-- reactions to site chat"). The site's chat is Twitch's own chat (read over IRC), and Twitch has no reactions, so
-- they live here, keyed by the Twitch channel and the Twitch message id. Only Twitch's own emotes, by Twitch id.
--   * private.chat_reacts         who reacted: one row per (channel, message, emote, account), so one of each emote
--   * private.chat_react_counts   the count per (channel, message, emote), with when it last changed
--   * chat_react(name, token, channel, msg, emote, emote_name, on)   add (on) or take back (off) the caller's own
--       reaction. Signed in with Twitch only (a guest: 'twitch needed'). 40 a minute per account ('slow down'),
--       20 different emotes per message ('too many'). Returns {n, me}: the count now, and whether the caller is in it.
--   * chat_reacts(channel, since, name, token)   {at, rows: [{m, e, k, n, me}]}: m message id, e emote id, k emote
--       name, n count. since null = everything live from the last 12 h, with me (the caller's own, if signed in);
--       since = the 'at' of the last answer: only the counts that changed after it (n 0 = gone; me is not looked up).
--       Polled by every viewer of a stream page (4 s while reactions are happening, else 10 s): no ids, tokens or
--       addresses come back, and it reads one index range.
-- Rows older than 2 days go as new ones come. (Also the last section of Online/supabase/creations.sql on the PC.)
-- ============================================================================================================
create table if not exists private.chat_reacts (
    channel text not null,
    msg     text not null,
    emote   text not null,
    owner   text not null,                                       -- 'name:<account>'
    at      timestamptz not null default now(),
    primary key (channel, msg, emote, owner)
);
alter table private.chat_reacts enable row level security;
create index if not exists chat_reacts_at on private.chat_reacts (at);

create table if not exists private.chat_react_counts (
    channel  text not null,
    msg      text not null,
    emote    text not null,
    name     text not null default '',                           -- the emote's name (hover text), from its first reactor
    n        int not null default 0,
    first_at timestamptz not null default now(),                 -- chips keep the order they first appeared in
    changed  timestamptz not null default now(),
    primary key (channel, msg, emote)
);
alter table private.chat_react_counts enable row level security;
create index if not exists chat_react_counts_changed on private.chat_react_counts (channel, changed);

create table if not exists private.chat_react_rate (
    owner  text primary key,
    minute timestamptz not null,
    n      int not null
);
alter table private.chat_react_rate enable row level security;

create or replace function public.chat_react(q_name text, q_token text, q_channel text, q_msg text, q_emote text,
                                             q_emote_name text default '', q_on boolean default true)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
    o      text := private.points_owner(q_name, q_token);
    v_ch   text := lower(coalesce(q_channel, ''));
    v_name text := left(coalesce(q_emote_name, ''), 40);
    v_n    int;
    v_rows int;
begin
    if o = '' then raise exception 'not signed in'; end if;
    if private.twitch_needed(o) then raise exception 'twitch needed'; end if;
    if v_ch !~ '^[a-z0-9_]{1,25}$' or coalesce(q_msg, '') !~ '^[A-Za-z0-9-]{1,64}$'
       or coalesce(q_emote, '') !~ '^[A-Za-z0-9_]{1,64}$' or v_name ~ '\s' then
        raise exception 'bad reaction';
    end if;

    insert into private.chat_react_rate as r (owner, minute, n) values (o, date_trunc('minute', now()), 1)
    on conflict (owner) do update set n = case when r.minute = excluded.minute then r.n + 1 else 1 end, minute = excluded.minute
    returning r.n into v_n;
    if v_n > 40 then raise exception 'slow down'; end if;

    perform pg_advisory_xact_lock(hashtext('chat react:' || v_ch || ':' || q_msg));
    if coalesce(q_on, true) then
        if not exists (select 1 from private.chat_react_counts c
                        where c.channel = v_ch and c.msg = q_msg and c.emote = q_emote and c.n > 0)
           and (select count(*) from private.chat_react_counts c
                 where c.channel = v_ch and c.msg = q_msg and c.n > 0) >= 20 then
            raise exception 'too many';
        end if;
        insert into private.chat_reacts (channel, msg, emote, owner) values (v_ch, q_msg, q_emote, o)
        on conflict do nothing;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then
            insert into private.chat_react_counts as c (channel, msg, emote, name, n, changed)
            values (v_ch, q_msg, q_emote, v_name, 1, clock_timestamp())
            on conflict (channel, msg, emote) do update
               set n = c.n + 1, changed = clock_timestamp(),
                   name = case when c.n = 0 or c.name = '' then excluded.name else c.name end,
                   first_at = case when c.n = 0 then now() else c.first_at end;
        end if;
    else
        delete from private.chat_reacts r
         where r.channel = v_ch and r.msg = q_msg and r.emote = q_emote and r.owner = o;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then
            update private.chat_react_counts c set n = greatest(c.n - 1, 0), changed = clock_timestamp()
             where c.channel = v_ch and c.msg = q_msg and c.emote = q_emote;
        end if;
    end if;

    if random() < 0.02 then
        delete from private.chat_reacts where at < now() - interval '2 days';
        delete from private.chat_react_counts where changed < now() - interval '2 days';
        delete from private.chat_react_rate where minute < now() - interval '1 day';
    end if;

    return jsonb_build_object(
        'n', coalesce((select c.n from private.chat_react_counts c
                        where c.channel = v_ch and c.msg = q_msg and c.emote = q_emote), 0),
        'me', exists (select 1 from private.chat_reacts r
                       where r.channel = v_ch and r.msg = q_msg and r.emote = q_emote and r.owner = o));
end $$;
revoke all on function public.chat_react(text, text, text, text, text, text, boolean) from public;
grant execute on function public.chat_react(text, text, text, text, text, text, boolean) to anon, authenticated;

create or replace function public.chat_reacts(q_channel text, q_since timestamptz default null,
                                              q_name text default '', q_token text default '')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
    v_ch   text := lower(coalesce(q_channel, ''));
    o      text := '';
    v_from timestamptz;
    j      jsonb;
begin
    if v_ch !~ '^[a-z0-9_]{1,25}$' then return jsonb_build_object('at', now(), 'rows', '[]'::jsonb); end if;
    if q_since is null and coalesce(q_token, '') <> '' then o := private.points_owner(q_name, q_token); end if;
    -- (2 s of overlap: a reaction still being saved while the last read ran is not missed; counts are whole numbers,
    --  so reading one twice changes nothing)
    v_from := case when q_since is null then now() - interval '12 hours'
                   else greatest(q_since, now() - interval '12 hours') - interval '2 seconds' end;
    select coalesce(jsonb_agg(jsonb_build_object('m', x.msg, 'e', x.emote, 'k', x.name, 'n', x.n, 'me', x.me)
                              order by x.first_at, x.emote), '[]'::jsonb)
      into j
      from (select c.msg, c.emote, c.name, c.n, c.first_at, c.changed,
                   (o <> '' and exists (select 1 from private.chat_reacts r
                                         where r.channel = c.channel and r.msg = c.msg and r.emote = c.emote and r.owner = o)) as me
              from private.chat_react_counts c
             where c.channel = v_ch and c.changed > v_from and (q_since is not null or c.n > 0)
             order by c.changed desc limit 400) x;
    -- (the cursor is this read's own time, not the newest change it saw: with the newest change, every later read
    --  would send the last 2 s of changes again, to every viewer, until something new happened)
    return jsonb_build_object('at', now(), 'rows', j);
end $$;
revoke all on function public.chat_reacts(text, timestamptz, text, text) from public;
grant execute on function public.chat_reacts(text, timestamptz, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

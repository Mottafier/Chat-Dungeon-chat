-- ============================================================================================================
-- Browser streamer pets (2026-12-07, thread "Make chat work in the browser game"): team (pet) sends reach a browser
-- streamer's game. Same as team_send_info / team_report (chat.py, trusted keys) but for ANY stream key, and only for
-- sends in THAT streamer's own room (creation_requests.channel = private.key_room(key)). "left" is once-only as
-- before (team_left). private.browser_team_xp() = false makes browser streams give pets no XP (reported as never
-- arrived) without touching the game or the page.
-- ============================================================================================================
create or replace function private.browser_team_xp() returns boolean language sql immutable as $$ select true $$;

create or replace function public.browser_team_send_info(stream_key text, q_request bigint)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare
    q public.creation_requests; c private.cards; f private.creature_forms; nx private.creature_forms;
    ef private.egg_forms; en private.egg_forms; v_code text; v_owner text; v_level int; v_side text;
begin
    v_code := private.key_room(stream_key, false);
    if v_code is null then raise exception 'wrong stream key' using errcode = '42501'; end if;
    select * into q from public.creation_requests r where r.id = q_request and r.paid_action = 'team' and r.channel = v_code;
    if q.id is null or q.team_left then return null; end if;
    select * into c from private.cards x where x.id = q.team_card;
    if c.id is null then return null; end if;
    v_side := case when q.team_egg then null else coalesce(q.team_side, 'attack') end;
    select a.name into v_owner from private.accounts a where 'name:' || a.name_key = c.owner;
    if q.team_path is not null then
        select * into ef from private.egg_forms x where x.path = q.team_path;
        if ef.design is null then return null; end if;
        if q.team_next is not null then
            select * into en from private.egg_forms x where x.path = q.team_next and x.status = 'ready';
        end if;
        v_level := private.egg_level(c.xp);
        return jsonb_build_object('id', q.id, 'card', c.id, 'owner', coalesce(v_owner, q.chatter), 'title', q.title,
                                  'egg', q.team_egg, 'hue', private.egg_hue(c.id), 'evolve', en.design is not null,
                                  'level', v_level, 'side', v_side,
                                  'form', jsonb_build_object('n', ef.n, 'name', ef.design ->> 'name', 'danger', coalesce(ef.danger, ef.tier),
                                                             'design', private.egg_scaled(ef.design, v_level)),
                                  'next', case when en.design is not null then
                                      jsonb_build_object('n', en.n, 'name', en.design ->> 'name', 'danger', coalesce(en.danger, en.tier),
                                                         'design', private.egg_scaled(en.design, v_level)) end);
    end if;
    select * into f from private.creature_forms x where x.creation_id = c.creation_id and x.n = q.team_form;
    if f.design is null then return null; end if;
    if q.team_evolve is not null then
        select * into nx from private.creature_forms x where x.creation_id = c.creation_id and x.n = q.team_evolve;
    end if;
    return jsonb_build_object('id', q.id, 'card', c.id, 'owner', coalesce(v_owner, q.chatter), 'title', q.title,
                              'egg', q.team_egg, 'hue', private.egg_hue(c.id), 'evolve', nx.design is not null, 'side', v_side,
                              'form', jsonb_build_object('n', f.n, 'name', f.name, 'danger', coalesce(f.danger, f.tier), 'design', f.design),
                              'next', case when nx.design is not null then
                                  jsonb_build_object('n', nx.n, 'name', nx.name, 'danger', coalesce(nx.danger, nx.tier), 'design', nx.design) end);
end $$;
revoke all on function public.browser_team_send_info(text, bigint) from public;
grant execute on function public.browser_team_send_info(text, bigint) to anon, authenticated;

create or replace function public.browser_team_report(stream_key text, rows jsonb)
 returns jsonb language plpgsql security definer set search_path = public as $$
declare
    v_code text; r jsonb; q public.creation_requests; c private.cards; res jsonb := '[]'::jsonb; one jsonb; v_event text;
begin
    v_code := private.key_room(stream_key, false);
    if v_code is null then raise exception 'wrong stream key' using errcode = '42501'; end if;
    if jsonb_typeof(rows) <> 'array' then return res; end if;
    for r in select x from jsonb_array_elements(rows) x limit 100 loop
        v_event := lower(coalesce(r ->> 'event', ''));
        one := jsonb_build_object('id', r -> 'id', 'event', v_event, 'ok', false);
        q := null;
        begin
            select * into q from public.creation_requests y
             where y.id = (r ->> 'id')::bigint and y.paid_action = 'team' and y.channel = v_code for update;
        exception when others then q := null;
        end;
        if q.id is not null then
            perform pg_advisory_xact_lock(hashtext('cards:' || q.points_owner));
            select * into c from private.cards y where y.id = q.team_card for update;
            if c.id is not null and v_event = 'hatch' and q.team_egg then
                update public.creation_requests y set team_side = private.team_side_of(r ->> 'side'), updated_at = now()
                 where y.id = q.id and y.team_side is null and private.team_side_of(r ->> 'side') is not null;
                update private.cards y set egg = false, fresh = true, hatched_at = now(), form = q.team_form,
                       evolve_level = case when y.seed is not null then 1 + private.egg_gap(1) else y.evolve_level end
                 where y.id = c.id and y.egg;
                one := one || jsonb_build_object('ok', true, 'side', private.team_side_of(r ->> 'side'));
            elsif c.id is not null and v_event = 'evolve' and q.team_next is not null then
                if c.next_path = q.team_next then perform private.egg_apply(c.id); end if;
                one := one || jsonb_build_object('ok', true);
            elsif c.id is not null and v_event = 'evolve' and q.team_evolve is not null then
                update private.cards y set form = q.team_evolve, evolved_at = now() where y.id = c.id and y.form < q.team_evolve;
                one := one || jsonb_build_object('ok', true);
            elsif c.id is not null and v_event = 'left' then
                if not private.browser_team_xp() then r := r || '{"arrived": false}'::jsonb; end if;
                one := one || coalesce(private.team_left(q, r, now()), '{}'::jsonb) || jsonb_build_object('ok', not q.team_left);
            end if;
        end if;
        res := res || jsonb_build_array(one);
    end loop;
    return res;
end $$;
revoke all on function public.browser_team_report(text, jsonb) from public;
grant execute on function public.browser_team_report(text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';

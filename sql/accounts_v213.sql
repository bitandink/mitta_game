begin;
create or replace function public.mitta_account_action(p_id uuid,p_action text,p_target uuid default null) returns void language plpgsql set search_path=public as $$
declare s game_passengers%rowtype; t game_passengers%rowtype; slot uuid;
begin
 perform 1 from game_passengers where id in (p_id,p_target) order by id for update;
 select * into strict s from game_passengers where id=p_id;
 if p_action='inactive' and s.account_status='active' then
 update game_passengers set account_status='inactive',session_version=session_version+1 where id=p_id;
 elsif p_action='restore' and s.account_status='inactive' then
 update game_passengers set account_status='active',session_version=session_version+1 where id=p_id;
 elsif p_action='delete' and s.account_status='inactive' then
 if exists(select 1 from game_passengers where merged_into=p_id) then raise exception 'Account has merge history'; end if;
 delete from mitta_personal_codes where passenger_id=p_id;
 delete from game_passengers where id=p_id;
 elsif p_action in ('merge','rebind') then
 if p_id=p_target or p_target is null then raise exception 'Invalid target'; end if;
 select * into strict t from game_passengers where id=p_target;
 if t.account_status<>'active' or s.account_status<>'active' then raise exception 'Invalid account status'; end if;
 if p_action='merge' then
 if exists(select 1 from game_passengers where merged_into=p_id) then raise exception 'Source has merge history'; end if;
 if not exists(select 1 from game_progress where passenger_id=p_id) or not exists(select 1 from game_progress where passenger_id=p_target) then raise exception 'Missing progress'; end if;
 if not exists(select 1 from passenger_credentials where passenger_id=p_target and password_hash is not null) then raise exception 'Target credentials unavailable'; end if;
 -- Preserve target puzzle; source moon completion is not transferred unless target already completed moon.
 perform 1 from game_progress where passenger_id in(p_id,p_target) order by passenger_id for update;
 update game_progress g set completed_stages=array(select distinct x from unnest(g.completed_stages || array(select unnest(completed_stages) from game_progress where passenger_id=p_id)) x where x<>'moon' or 'moon'=any(g.completed_stages)),revision=revision+1,saved_at=now() where g.passenger_id=p_target;
 insert into mitta_stage_records(passenger_id,stage,first_at,best_ms) select p_target,stage,first_at,best_ms from mitta_stage_records where passenger_id=p_id and stage<>'moon' on conflict(passenger_id,stage) do update set first_at=least(mitta_stage_records.first_at,excluded.first_at),best_ms=least(mitta_stage_records.best_ms,excluded.best_ms);
 insert into mitta_mileage(passenger_id,event_key,amount,earned_at) select p_target,event_key,amount,earned_at from mitta_mileage where passenger_id=p_id and event_key<>'journey' and event_key not like '%:moon%' on conflict do nothing;
 insert into mitta_mileage(passenger_id,event_key,amount) select p_target,'journey',500 from game_progress where passenger_id=p_target and completed_stages @> array['candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest','moon'] on conflict do nothing;
 delete from mitta_stage_attempts where passenger_id in(p_id,p_target);
 update game_passengers set account_status='merged',merged_into=p_target where id=p_id;
 end if;
 select id into slot from mitta_personal_codes where passenger_id=p_id for update;
 if slot is not null then
 if p_action='merge' or exists(select 1 from mitta_personal_codes where passenger_id=p_target) then
 if p_action='rebind' then raise exception 'Target already has code'; end if;
 update mitta_personal_codes set blocked=true,version=version+1 where id=slot;
 else
 update mitta_personal_codes set passenger_id=p_target,nickname=t.nickname,code_hash=encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text,'UTF8')),'hex'),blocked=true,version=version+1 where id=slot;
 end if;
 delete from mitta_personal_grace where slot_id=slot;
 elsif p_action='rebind' then raise exception 'Source has no code'; end if;
 update game_passengers set session_version=session_version+1 where id in(p_id,p_target);
 delete from mitta_auth_limits where slot_id in(select id from mitta_personal_codes where passenger_id in(p_id,p_target));
 else raise exception 'Invalid action or state'; end if;
 insert into mitta_admin_audit(action,passenger_id) values(p_action,p_id);
end;$$;

create or replace function public.mitta_guard_merged_code() returns trigger language plpgsql set search_path=public as $$
begin
 if exists(select 1 from game_passengers where id=new.passenger_id and account_status='merged') then
  if not new.blocked then raise exception 'Merged account code must remain blocked'; end if;
 end if;
 return new;
end;$$;
drop trigger if exists mitta_guard_merged_code on public.mitta_personal_codes;
create trigger mitta_guard_merged_code before insert or update on public.mitta_personal_codes for each row execute function public.mitta_guard_merged_code();
update public.mitta_personal_codes c set blocked=true,version=version+1 where not blocked and exists(select 1 from public.game_passengers p where p.id=c.passenger_id and p.account_status='merged');
delete from public.mitta_personal_grace g using public.mitta_personal_codes c,public.game_passengers p where g.slot_id=c.id and c.passenger_id=p.id and p.account_status='merged';
-- Clear only expired rate-limit windows; active limits remain enforced.
delete from public.mitta_auth_limits where window_at<=now()-interval '10 minutes';
revoke all on function public.mitta_account_action(uuid,text,uuid),public.mitta_guard_merged_code() from public,anon,authenticated;
grant execute on function public.mitta_account_action(uuid,text,uuid) to service_role;
commit;

begin;

create table if not exists public.mitta_stage_attempts (
 passenger_id uuid references public.game_passengers(id) on delete cascade,
 stage text not null check(stage in ('candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest','moon')),
 token uuid not null default gen_random_uuid(), started_at timestamptz not null default clock_timestamp(), primary key(passenger_id,stage)
);
create table if not exists public.mitta_stage_records (
 passenger_id uuid references public.game_passengers(id) on delete cascade,
 stage text not null check(stage in ('candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest','moon')),
 first_at timestamptz, best_ms bigint check(best_ms>=1000), primary key(passenger_id,stage)
);
create table if not exists public.mitta_mileage (
 passenger_id uuid references public.game_passengers(id) on delete cascade,
 event_key text not null, amount integer not null check(amount>0), earned_at timestamptz, primary key(passenger_id,event_key)
);
alter table public.mitta_stage_attempts enable row level security;
alter table public.mitta_stage_records enable row level security;
alter table public.mitta_mileage enable row level security;
revoke all on public.mitta_stage_attempts,public.mitta_stage_records,public.mitta_mileage from public,anon,authenticated;
grant all on public.mitta_stage_attempts,public.mitta_stage_records,public.mitta_mileage to service_role;
-- Historical dates and times are unknown: never invent weekly or speed records.
insert into public.mitta_stage_records(passenger_id,stage)
 select passenger_id,unnest(completed_stages) from public.game_progress on conflict do nothing;
insert into public.mitta_mileage(passenger_id,event_key,amount)
 select passenger_id,'clear:'||stage,case when stage='moon' then 300 else 100 end from public.mitta_stage_records on conflict do nothing;
insert into public.mitta_mileage(passenger_id,event_key,amount)
 select passenger_id,'journey',500 from public.game_progress where completed_stages @> array['candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest','moon'] on conflict do nothing;
create or replace function public.mitta_start_ranked(p_id uuid,p_stage text) returns jsonb language plpgsql set search_path=public as $$
declare a mitta_stage_attempts%rowtype;
begin
 perform 1 from game_passengers where id=p_id and account_status='active' for update;
 if not found then raise exception 'Inactive passenger'; end if;
 perform 1 from game_progress where passenger_id=p_id for update;
 if not found then raise exception 'Missing passenger'; end if;
 if p_stage='moon' and not exists(select 1 from game_progress where passenger_id=p_id and completed_stages @> array['candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest']) then raise exception 'Locked stage'; end if;
 insert into mitta_stage_attempts(passenger_id,stage) values(p_id,p_stage) on conflict(passenger_id,stage) do update set token=gen_random_uuid(),started_at=clock_timestamp() returning * into a;
 return jsonb_build_object('token',a.token);
end;$$;
create or replace function public.mitta_finish_ranked(p_id uuid,p_stage text,p_token uuid,p_answer jsonb) returns jsonb language plpgsql set search_path=public as $$
declare g game_progress%rowtype; a mitta_stage_attempts%rowtype; elapsed bigint; t timestamptz; old_best bigint;
begin
 perform 1 from game_passengers where id=p_id and account_status='active' for update;
 if not found then raise exception 'Inactive passenger'; end if;
 select * into strict g from game_progress where passenger_id=p_id for update;
 select * into a from mitta_stage_attempts where passenger_id=p_id and stage=p_stage and token=p_token for update;
 if not found then raise exception 'Invalid or consumed attempt'; end if;
 t=clock_timestamp(); elapsed=floor(extract(epoch from (t-a.started_at))*1000);
 if elapsed<1000 or elapsed>7200000 then raise exception 'Invalid attempt duration'; end if;
 if p_stage='moon' and (not g.completed_stages @> array['candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest'] or p_answer is distinct from g.rune_puzzle->'answer') then raise exception 'Invalid moon solution'; end if;
 delete from mitta_stage_attempts where passenger_id=p_id and stage=p_stage;
 select best_ms into old_best from mitta_stage_records where passenger_id=p_id and stage=p_stage;
 insert into mitta_stage_records(passenger_id,stage,first_at,best_ms) values(p_id,p_stage,t,elapsed) on conflict(passenger_id,stage) do update set best_ms=least(mitta_stage_records.best_ms,excluded.best_ms);
 insert into mitta_mileage values(p_id,'clear:'||p_stage,case when p_stage='moon' then 300 else 100 end,t) on conflict do nothing;
 if old_best is not null and elapsed<old_best then
 insert into mitta_mileage values(p_id,'pb:'||p_stage||':'||to_char(t at time zone 'Asia/Seoul','YYYY-MM-DD'),20,t) on conflict do nothing;
 end if;
 if not p_stage=any(g.completed_stages) then
 update game_progress set completed_stages=array_append(completed_stages,p_stage),revision=revision+1,saved_at=t where passenger_id=p_id returning * into g;
 end if;
 if g.completed_stages @> array['candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest','moon'] then insert into mitta_mileage values(p_id,'journey',500,t) on conflict do nothing; end if;
 return to_jsonb(g);
end;$$;
create or replace function public.mitta_rankings(p_id uuid,p_mode text,p_stage text) returns jsonb language sql stable set search_path=public as $$
 with totals as (select passenger_id,sum(amount) total,sum(amount) filter(where earned_at >= (date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')) weekly from mitta_mileage group by passenger_id),
 times as (select passenger_id,count(best_ms) n,sum(best_ms) ms,min(best_ms) filter(where stage=p_stage) stage_ms from mitta_stage_records group by passenger_id),
 base as (select p.id,p.nickname,p.character,coalesce(t.total,0) mileage,coalesce(t.weekly,0) weekly,cardinality(g.completed_stages) clears,case when x.n=13 then x.ms end speed,x.stage_ms from game_passengers p join game_progress g on g.passenger_id=p.id left join totals t on t.passenger_id=p.id left join times x on x.passenger_id=p.id where p.account_status='active'),
 scored as (select *,case p_mode when 'weekly' then weekly when 'explore' then clears when 'speed' then -speed when 'stage' then -stage_ms else mileage end score from base),
 ranked as (select *,rank() over(order by score desc) position from scored where score is not null),
 public_rows as (select position,nickname,character,mileage,weekly,clears,speed,stage_ms,(id=p_id) is_me from ranked order by position,id limit 100)
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(public_rows) order by position) from public_rows),'[]'::jsonb),'me',(select to_jsonb(ranked)-'id'-'score' from ranked where id=p_id),'profile',(select to_jsonb(base)-'id' from base where id=p_id),'records',coalesce((select jsonb_agg(jsonb_build_object('stage',stage,'best_ms',best_ms)) from mitta_stage_records where passenger_id=p_id),'[]'::jsonb));
$$;
revoke all on function public.mitta_start_ranked(uuid,text),public.mitta_finish_ranked(uuid,text,uuid,jsonb),public.mitta_rankings(uuid,text,text) from public,anon,authenticated;
grant execute on function public.mitta_start_ranked(uuid,text),public.mitta_finish_ranked(uuid,text,uuid,jsonb),public.mitta_rankings(uuid,text,text) to service_role;

alter table public.passenger_credentials add column if not exists reset_required boolean not null default false, add column if not exists reset_expires_at timestamptz;
alter table public.game_passengers add column if not exists merged_into uuid;
-- Existing reset credentials: require a change, with a new 24-hour window at migration.
update passenger_credentials c set reset_required=true,reset_expires_at=now()+interval '24 hours' where exists(select 1 from mitta_admin_audit a where a.passenger_id=c.passenger_id and a.action='password_reset') and not exists(select 1 from mitta_admin_audit a where a.passenger_id=c.passenger_id and a.action='password_change') and not c.reset_required;
create or replace function public.mitta_reset_password(p_id uuid,p_hash text) returns void language plpgsql set search_path=public as $$
begin
 update game_passengers set session_version=session_version+1 where id=p_id and account_status='active';
 if not found then raise exception 'Account unavailable'; end if;
 update passenger_credentials set password_hash=p_hash,password_lookup=null,reset_required=true,reset_expires_at=now()+interval '24 hours' where passenger_id=p_id;
 if not found then raise exception 'Credentials unavailable'; end if;
 insert into mitta_admin_audit(action,passenger_id) values('password_reset',p_id);
end;$$;
create or replace function public.mitta_change_password(p_id uuid,p_old_hash text,p_hash text,p_version integer) returns integer language plpgsql set search_path=public as $$
declare v integer;
begin
 update game_passengers set session_version=session_version+1 where id=p_id and account_status='active' and session_version=p_version returning session_version into v;
 if not found then raise exception 'Session changed'; end if;
 update passenger_credentials set password_hash=p_hash,password_lookup=null,reset_required=false,reset_expires_at=null where passenger_id=p_id and password_hash=p_old_hash and (not reset_required or reset_expires_at>now());
 if not found then raise exception 'Credential changed or expired'; end if;
 insert into mitta_admin_audit(action,passenger_id) values('password_change',p_id);
 return v;
end;$$;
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
 if exists(select 1 from mitta_personal_codes where passenger_id=p_id) then raise exception 'Remove or rebind code first'; end if;
 delete from game_passengers where id=p_id;
 elsif p_action in ('merge','rebind') then
 if p_id=p_target or p_target is null then raise exception 'Invalid target'; end if;
 select * into strict t from game_passengers where id=p_target;
 if t.account_status<>'active' or s.account_status='merged' then raise exception 'Invalid account status'; end if;
 if p_action='merge' then
 -- Preserve target puzzle; source moon completion is not transferred unless target already completed moon.
 perform 1 from game_progress where passenger_id in(p_id,p_target) order by passenger_id for update;
 update game_progress g set completed_stages=array(select distinct x from unnest(g.completed_stages || array(select unnest(completed_stages) from game_progress where passenger_id=p_id)) x where x<>'moon' or 'moon'=any(g.completed_stages)),revision=revision+1,saved_at=now() where g.passenger_id=p_target;
 insert into mitta_stage_records(passenger_id,stage,first_at,best_ms) select p_target,stage,first_at,best_ms from mitta_stage_records where passenger_id=p_id and stage<>'moon' on conflict(passenger_id,stage) do update set first_at=least(mitta_stage_records.first_at,excluded.first_at),best_ms=least(mitta_stage_records.best_ms,excluded.best_ms);
 insert into mitta_mileage(passenger_id,event_key,amount,earned_at) select p_target,event_key,amount,earned_at from mitta_mileage where passenger_id=p_id and event_key<>'journey' and event_key not like '%:moon%' on conflict do nothing;
 insert into mitta_mileage(passenger_id,event_key,amount) select p_target,'journey',500 from game_progress where passenger_id=p_target and cardinality(completed_stages)=13 on conflict do nothing;
 update game_passengers set account_status='merged',merged_into=p_target,session_version=session_version+1 where id=p_id;
 end if;
 select id into slot from mitta_personal_codes where passenger_id=p_id for update;
 if slot is not null then
 if exists(select 1 from mitta_personal_codes where passenger_id=p_target) then
 if p_action='rebind' then raise exception 'Target already has code'; end if;
 update mitta_personal_codes set blocked=true,version=version+1 where id=slot;
 else
 update mitta_personal_codes set passenger_id=p_target,nickname=t.nickname,blocked=true,version=version+1 where id=slot;
 end if;
 delete from mitta_personal_grace where slot_id=slot;
 elsif p_action='rebind' then raise exception 'Source has no code'; end if;
 update game_passengers set session_version=session_version+1 where id in(p_id,p_target);
 else raise exception 'Invalid action or state'; end if;
 insert into mitta_admin_audit(action,passenger_id) values(p_action,p_id);
end;$$;
revoke all on function public.mitta_change_password(uuid,text,text,integer),public.mitta_account_action(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.mitta_change_password(uuid,text,text,integer),public.mitta_account_action(uuid,text,uuid) to service_role;
commit;

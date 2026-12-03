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
 perform 1 from game_progress where passenger_id=p_id for update;
 if not found then raise exception 'Missing passenger'; end if;
 if p_stage='moon' and not exists(select 1 from game_progress where passenger_id=p_id and completed_stages @> array['candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest']) then raise exception 'Locked stage'; end if;
 insert into mitta_stage_attempts(passenger_id,stage) values(p_id,p_stage) on conflict(passenger_id,stage) do update set token=gen_random_uuid(),started_at=clock_timestamp() returning * into a;
 return jsonb_build_object('token',a.token);
end;$$;
create or replace function public.mitta_finish_ranked(p_id uuid,p_stage text,p_token uuid,p_answer jsonb) returns jsonb language plpgsql set search_path=public as $$
declare g game_progress%rowtype; a mitta_stage_attempts%rowtype; elapsed bigint; t timestamptz; old_best bigint;
begin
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
 base as (select p.id,p.nickname,p.character,coalesce(t.total,0) mileage,coalesce(t.weekly,0) weekly,cardinality(g.completed_stages) clears,case when x.n=13 then x.ms end speed,x.stage_ms from game_passengers p join game_progress g on g.passenger_id=p.id left join totals t on t.passenger_id=p.id left join times x on x.passenger_id=p.id),
 scored as (select *,case p_mode when 'weekly' then weekly when 'explore' then clears when 'speed' then -speed when 'stage' then -stage_ms else mileage end score from base),
 ranked as (select *,rank() over(order by score desc) position from scored where score is not null),
 public_rows as (select position,nickname,character,mileage,weekly,clears,speed,stage_ms,(id=p_id) is_me from ranked order by position,id limit 100)
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(public_rows) order by position) from public_rows),'[]'::jsonb),'me',(select to_jsonb(ranked)-'id'-'score' from ranked where id=p_id),'profile',(select to_jsonb(base)-'id' from base where id=p_id),'records',coalesce((select jsonb_agg(jsonb_build_object('stage',stage,'best_ms',best_ms)) from mitta_stage_records where passenger_id=p_id),'[]'::jsonb));
$$;
revoke all on function public.mitta_start_ranked(uuid,text),public.mitta_finish_ranked(uuid,text,uuid,jsonb),public.mitta_rankings(uuid,text,text) from public,anon,authenticated;
grant execute on function public.mitta_start_ranked(uuid,text),public.mitta_finish_ranked(uuid,text,uuid,jsonb),public.mitta_rankings(uuid,text,text) to service_role;
commit;

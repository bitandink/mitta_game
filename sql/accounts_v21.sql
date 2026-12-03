begin;
alter table public.game_passengers add column if not exists account_status text not null default 'active' check(account_status in ('active','inactive','merged')), add column if not exists session_version integer not null default 0;
create table if not exists public.mitta_auth_limits(slot_id uuid primary key references public.mitta_personal_codes(id) on delete cascade, window_at timestamptz not null, attempts integer not null);
create table if not exists public.mitta_admin_audit(id uuid primary key default gen_random_uuid(), action text not null, passenger_id uuid, created_at timestamptz not null default now());
alter table public.mitta_auth_limits enable row level security;
alter table public.mitta_admin_audit enable row level security;
revoke all on public.mitta_auth_limits,public.mitta_admin_audit from public,anon,authenticated;
grant all on public.mitta_auth_limits,public.mitta_admin_audit to service_role;
create or replace function public.mitta_auth_limit(p_slot uuid) returns boolean language plpgsql set search_path=public as $$
declare n integer;
begin
 insert into mitta_auth_limits values(p_slot,now(),1) on conflict(slot_id) do update set attempts=case when mitta_auth_limits.window_at<=now()-interval '10 minutes' then 1 else least(mitta_auth_limits.attempts+1,1000) end,window_at=case when mitta_auth_limits.window_at<=now()-interval '10 minutes' then now() else mitta_auth_limits.window_at end returning attempts into n;
 return n<=10;
end;$$;
create or replace function public.mitta_reset_password(p_id uuid,p_hash text) returns void language plpgsql set search_path=public as $$
begin
 update game_passengers set session_version=session_version+1 where id=p_id and account_status='active';
 if not found then raise exception 'Account unavailable'; end if;
 update passenger_credentials set password_hash=p_hash,password_lookup=null where passenger_id=p_id;
 if not found then raise exception 'Credentials unavailable'; end if;
 insert into mitta_admin_audit(action,passenger_id) values('password_reset',p_id);
end;$$;
revoke all on function public.mitta_auth_limit(uuid),public.mitta_reset_password(uuid,text) from public,anon,authenticated;
grant execute on function public.mitta_auth_limit(uuid),public.mitta_reset_password(uuid,text) to service_role;
commit;

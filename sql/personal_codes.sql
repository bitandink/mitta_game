begin;
create table if not exists public.mitta_personal_codes (
 id uuid primary key default gen_random_uuid(), nickname text not null check(char_length(nickname) between 1 and 12),
 passenger_id uuid unique references public.game_passengers(id), code_hash text unique not null,
 version integer not null default 1, expires_at timestamptz not null, blocked boolean not null default false
);
create table if not exists public.mitta_personal_grace (
 slot_id uuid references public.mitta_personal_codes(id) on delete cascade, version integer not null, until_at timestamptz not null, primary key(slot_id,version)
);
alter table public.mitta_personal_codes enable row level security;
alter table public.mitta_personal_grace enable row level security;
revoke all on public.mitta_personal_codes,public.mitta_personal_grace from public,anon,authenticated;
grant all on public.mitta_personal_codes,public.mitta_personal_grace to service_role;
create or replace function public.mitta_rotate_personal(p_id uuid,p_hash text,p_exp timestamptz) returns void language plpgsql set search_path=public as $$
declare s mitta_personal_codes%rowtype;
begin
 select * into strict s from mitta_personal_codes where id=p_id for update;
 if not s.blocked and s.expires_at>now() then insert into mitta_personal_grace values(s.id,s.version,least(s.expires_at,now()+interval '60 minutes')); end if;
 delete from mitta_personal_grace where until_at<=now();
 update mitta_personal_codes set code_hash=p_hash,version=version+1,expires_at=p_exp where id=p_id;
end;$$;
create or replace function public.mitta_register_personal(p_slot uuid,p_version integer,p_id uuid,p_nickname text,p_character text,p_puzzle jsonb,p_lookup text,p_password text) returns void language plpgsql set search_path=public as $$
declare s mitta_personal_codes%rowtype;
begin
 select * into strict s from mitta_personal_codes where id=p_slot for update;
 if s.passenger_id is not null or s.blocked or s.expires_at<=now() or s.version<>p_version or s.nickname<>p_nickname then raise exception 'Invalid registration'; end if;
 insert into game_passengers(id,nickname,character) values(p_id,p_nickname,p_character);
 insert into game_progress(passenger_id,rune_puzzle) values(p_id,p_puzzle);
 insert into passenger_credentials(passenger_id,recovery_hash,password_lookup,password_hash) values(p_id,null,p_lookup,p_password);
 update mitta_personal_codes set passenger_id=p_id where id=p_slot;
end;$$;
revoke all on function public.mitta_rotate_personal(uuid,text,timestamptz),public.mitta_register_personal(uuid,integer,uuid,text,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.mitta_rotate_personal(uuid,text,timestamptz),public.mitta_register_personal(uuid,integer,uuid,text,text,jsonb,text,text) to service_role;
create or replace function public.mitta_block_personal(p_id uuid,p_block boolean) returns void language plpgsql set search_path=public as $$
begin
 update mitta_personal_codes set blocked=p_block,version=version+1 where id=p_id;
 delete from mitta_personal_grace where slot_id=p_id;
end;$$;
revoke all on function public.mitta_block_personal(uuid,boolean) from public,anon,authenticated;
grant execute on function public.mitta_block_personal(uuid,boolean) to service_role;

commit;

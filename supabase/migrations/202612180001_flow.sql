begin;
create table public.profiles(
 id uuid primary key references auth.users, role text not null check(role in ('creator','reviewer')), created_at timestamptz not null default now());
create table public.requests(
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(title) between 1 and 120 and title !~ '^[[:space:]]|[[:space:]]$'),
 description text not null check(length(description) between 1 and 5000 and description !~ '^[[:space:]]|[[:space:]]$'),
 status text not null default 'draft' check(status in ('draft','submitted','approved','rejected','cancelled')),
 created_by uuid not null references public.profiles, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), submitted_at timestamptz, version int not null default 1 check(version>0));
create table public.request_history(
 id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,
 actor_id uuid not null references public.profiles,from_status text,to_status text not null,
 action text not null,created_at timestamptz not null default clock_timestamp());
create index on public.requests(created_by,updated_at);
create index on public.requests(status,updated_at);
create index on public.request_history(request_id,created_at);
create table public.ai_usage(actor uuid primary key references public.profiles,bucket timestamptz not null,hits int not null);
alter table public.ai_usage enable row level security;
alter table public.profiles enable row level security;
alter table public.requests enable row level security;
alter table public.request_history enable row level security;
revoke all on public.profiles,public.requests,public.request_history,public.ai_usage from public,anon,authenticated;
grant select on public.profiles,public.requests,public.request_history to authenticated;
grant select,insert on public.profiles to service_role;
create policy self on public.profiles for select to authenticated using(id=auth.uid());
create policy visible on public.requests for select to authenticated using(
 exists(select from public.profiles where id=auth.uid() and
 ((role='creator' and created_by=auth.uid()) or (role='reviewer' and submitted_at is not null))));
create policy timeline on public.request_history for select to authenticated using(
 exists(select from public.requests where id=request_id));

-- One mutation entry point keeps locking, visibility and audit identical.
create function public.write_request(op text,rid uuid default null,expected int default null,
 heading text default null,body text default null,target text default null)
returns public.requests language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); kind text; r public.requests; prior text; stamp timestamptz;
begin
 select role into kind from public.profiles where id=actor;
 if kind is null then raise sqlstate 'PT403'; end if;
 if op='create' and rid is null and expected is null and target is null then
   if kind<>'creator' then raise sqlstate 'PT403'; end if;
   insert into public.requests(title,description,created_by) values(heading,body,actor) returning * into r;
 else
   select * into r from public.requests where id=rid and
     ((kind='creator' and created_by=actor) or (kind='reviewer' and submitted_at is not null)) for update;
   if not found then raise sqlstate 'PT404'; end if;
   prior:=r.status;
   if expected is distinct from r.version then raise sqlstate 'PT409'; end if;
   stamp:=clock_timestamp();
   if op='edit' and target is null then
     if kind<>'creator' then raise sqlstate 'PT403'; end if;
     if prior<>'draft' then raise sqlstate 'PT409'; end if;
     update public.requests set title=heading,description=body,updated_at=stamp,version=version+1 where id=rid returning * into r;
   elsif op='transition' and heading is null and body is null and target is not null then
     if (kind='creator' and target in ('approved','rejected')) or
        (kind='reviewer' and target in ('submitted','cancelled')) then raise sqlstate 'PT403'; end if;
     if not ((kind='creator' and prior='draft' and target in ('submitted','cancelled'))
       or (kind='creator' and prior='submitted' and target='cancelled')
       or (kind='reviewer' and prior='submitted' and target in ('approved','rejected'))) then raise sqlstate 'PT409'; end if;
     update public.requests set status=target,version=version+1,updated_at=stamp,
       submitted_at=case when target='submitted' then stamp else submitted_at end where id=rid returning * into r;
   else raise sqlstate 'PT422';
   end if;
 end if;
 insert into public.request_history(request_id,actor_id,from_status,to_status,action)
 values(r.id,actor,prior,r.status,op);
 return r;
end $$;
create function public.take_credit() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.profiles where id=auth.uid() and role='creator') then raise sqlstate 'PT403'; end if;
 insert into public.ai_usage as u values(auth.uid(),date_trunc('hour',now()),1)
 on conflict(actor) do update set hits=case when u.bucket=excluded.bucket then u.hits+1 else 1 end,
 bucket=excluded.bucket where u.bucket<>excluded.bucket or u.hits<10;
 return found;
end $$;
revoke execute on function public.write_request(text,uuid,int,text,text,text),public.take_credit() from public,anon;
grant execute on function public.write_request(text,uuid,int,text,text,text),public.take_credit() to authenticated;
commit;

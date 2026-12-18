begin;

-- Auth owns the insert. Client-editable user metadata is never read.
create function public.provision_creator() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Admin-created evaluation accounts are provisioned by scripts/seed.mjs.
  if coalesce(new.raw_app_meta_data ->> 'requestflow_seed', '') not in
      ('CREATOR','SECOND','REVIEWER') then
    insert into public.profiles(id,role) values(new.id,'creator');
  end if;
  return new;
end;
$$;
revoke all on function public.provision_creator() from public, anon, authenticated;
create trigger requestflow_creator after insert on auth.users
  for each row execute function public.provision_creator();

-- A safe preflight prevents the app creating unprofiled accounts during rollout.
create function public.registration_ready() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid=t.tgrelid
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='auth' and c.relname='users'
      and t.tgname='requestflow_creator' and t.tgenabled in ('O','A')
  );
$$;
revoke all on function public.registration_ready() from public;
grant execute on function public.registration_ready() to anon, authenticated;
notify pgrst, 'reload schema';
commit;

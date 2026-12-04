-- Las funciones expuestas son invocadoras. Solo la implementación, en un
-- esquema fuera de la API, puede consultar o escribir la tabla de roles completa.
create schema if not exists admin_access_private;

create function admin_access_private.client_admin_access(p_user_id uuid, p_promote boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not public.is_admin() then
    raise exception 'admin_access_required' using errcode = '42501';
  end if;

  if not p_promote then
    return exists (select 1 from public.admin_users where user_id = p_user_id);
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'client_not_found' using errcode = 'P0002';
  end if;

  insert into public.admin_users (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  if found then
    insert into public.admin_audit_log (admin_id, action, entity, entity_id)
    values (v_actor, 'grant_admin_role', 'user', p_user_id::text);
  end if;

  return true;
end;
$$;

create function public.admin_client_is_admin(p_user_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select admin_access_private.client_admin_access(p_user_id, false);
$$;

create function public.admin_promote_client(p_user_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select admin_access_private.client_admin_access(p_user_id, true);
$$;

revoke all on schema admin_access_private from public, anon;
grant usage on schema admin_access_private to authenticated;
revoke execute on function admin_access_private.client_admin_access(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.admin_client_is_admin(uuid) from public, anon, authenticated;
revoke execute on function public.admin_promote_client(uuid) from public, anon, authenticated;
grant execute on function admin_access_private.client_admin_access(uuid, boolean) to authenticated;
grant execute on function public.admin_client_is_admin(uuid) to authenticated;
grant execute on function public.admin_promote_client(uuid) to authenticated;

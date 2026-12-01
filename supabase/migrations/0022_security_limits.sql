-- 0022 · Más blindaje (defensa en profundidad). RLS ya protege cada tabla (revisado: los datos privados piden sesión
-- o is_admin()); esto quita permisos que nadie usa y pone límites a lo que cada usuario escribe de sí mismo y se
-- muestra en la web.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Los visitantes sin sesión (anon) nunca escriben directo en las tablas: la landing solo lee, y lo que escribe
--    pasa por funciones (newsletter_subscribe, newsletter_unsubscribe). Sin sesión no se puede insertar, cambiar ni
--    borrar nada aunque mañana una política quede mal escrita. TRUNCATE no pasa por RLS: no es para nadie de afuera.
revoke insert, update, delete, truncate on all tables in schema public from anon;
revoke truncate on all tables in schema public from authenticated;
-- y lo mismo para las tablas que se creen después
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon;
alter default privileges in schema public revoke truncate on tables from authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Límites a lo que el usuario escribe de sí mismo (se ve en las reseñas de la landing y en el panel). La app ya
--    pone los mismos topes en los formularios; esto los hace cumplir aunque alguien llame a la API directo.
--    - nombre: hasta 60 caracteres
--    - foto: solo su archivo en el bucket avatars de este proyecto (no enlaces a otros sitios ni data:)
--    - reseña: hasta 1000 caracteres (el formulario corta en 600)
alter table public.profiles
  add constraint profiles_name_length check (name is null or char_length(name) <= 60),
  add constraint profiles_avatar_url_format check (
    avatar_url is null
    or avatar_url ~ '^https://usowduoeozgtzpyfcwzg\.supabase\.co/storage/v1/object/public/avatars/[0-9a-f-]{36}/[A-Za-z0-9._-]+(\?t=[0-9]+)?$'
  );
alter table public.reviews
  add constraint reviews_comment_length check (comment is null or char_length(comment) <= 1000);

-- el nombre que llega al crear la cuenta (signUp) también se recorta, para que un nombre largo no impida registrarse
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, left(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), 60))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

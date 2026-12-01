-- 0021 · Corte que sí se guarda, reseñas con Instagram y orden, y secciones de la web que se pueden ocultar.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. «Realizar corte» fallaba siempre: la función corría con los permisos del admin y la tabla settlements solo
--    tiene política de lectura (no de inserción), así que RLS rechazaba el corte. Ahora es security definer (sigue
--    exigiendo is_admin() al empezar). Además, el panel manda el fin del periodo como exclusivo (el día siguiente
--    al último) y la función lo tomaba como incluido: sumaba las ventas de ese día de más. Se guarda el último
--    día incluido.
create or replace function public.admin_create_settlement(
  p_period_start date, p_period_end date, p_partner_a_confirmed boolean, p_partner_b_confirmed boolean
)
returns public.settlements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gross numeric(10, 2);
  v_fees numeric(10, 2);
  v_net numeric(10, 2);
  v_share_a numeric(10, 2);
  v_share_b numeric(10, 2);
  v_settlement public.settlements;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede realizar un corte';
  end if;
  if p_period_end <= p_period_start then
    raise exception 'El periodo del corte no es válido';
  end if;

  select coalesce(sum(amount), 0), coalesce(sum(fee_amount), 0), coalesce(sum(net_amount), 0)
    into v_gross, v_fees, v_net
    from public.purchases
    where status = 'paid'
      and settlement_id is null
      and paid_at >= p_period_start
      and paid_at < p_period_end;

  v_share_a := round(v_net / 2, 2);
  v_share_b := v_net - v_share_a;

  insert into public.settlements (
    period_start, period_end, status, gross_amount, fees_amount, net_amount,
    partner_a_share, partner_b_share, partner_a_confirmed, partner_b_confirmed,
    created_by, completed_by, completed_at
  ) values (
    p_period_start, p_period_end - 1,
    case when p_partner_a_confirmed and p_partner_b_confirmed then 'completed' else 'pending' end,
    v_gross, v_fees, v_net, v_share_a, v_share_b, p_partner_a_confirmed, p_partner_b_confirmed,
    auth.uid(),
    case when p_partner_a_confirmed and p_partner_b_confirmed then auth.uid() else null end,
    case when p_partner_a_confirmed and p_partner_b_confirmed then now() else null end
  ) returning * into v_settlement;

  update public.purchases
    set settlement_id = v_settlement.id
    where status = 'paid'
      and settlement_id is null
      and paid_at >= p_period_start
      and paid_at < p_period_end;

  return v_settlement;
end;
$$;
revoke execute on function public.admin_create_settlement(date, date, boolean, boolean) from public, anon;
grant execute on function public.admin_create_settlement(date, date, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Reseñas: usuario de Instagram opcional (sin @; en la web enlaza a su perfil) y orden manual del admin
--    (las de número más bajo primero; sin número, las más recientes después).
alter table public.reviews add column if not exists instagram text;
alter table public.reviews add column if not exists sort_order integer;
alter table public.reviews drop constraint if exists reviews_instagram_format;
alter table public.reviews add constraint reviews_instagram_format
  check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$');

-- El autor solo puede cambiar lo suyo (estrellas, texto, Instagram): ni el orden ni si está oculta (moderación).
-- Antes la política de edición dejaba que el autor volviera a mostrar una reseña que el admin había ocultado.
create or replace function public.reviews_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.hidden := false;
    new.sort_order := null;
  else
    new.hidden := old.hidden;
    new.sort_order := old.sort_order;
  end if;
  return new;
end;
$$;
drop trigger if exists reviews_guard on public.reviews;
create trigger reviews_guard before insert or update on public.reviews
  for each row execute function public.reviews_guard();

-- La web pública lee las reseñas con esta función (nombre corto del autor y su foto, nunca el correo).
drop function if exists public.public_reviews();
create function public.public_reviews()
returns table (id uuid, rating smallint, comment text, created_at timestamptz, author text, avatar_url text, instagram text)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.id,
    r.rating,
    r.comment,
    r.created_at,
    nullif(
      trim(
        split_part(trim(coalesce(p.name, '')), ' ', 1)
        || case
             when position(' ' in trim(coalesce(p.name, ''))) > 0
               then ' ' || upper(left(regexp_replace(trim(p.name), '^.*\s', ''), 1)) || '.'
             else ''
           end
      ),
      ''
    ) as author,
    p.avatar_url,
    r.instagram
  from public.reviews r
  left join public.profiles p on p.id = r.user_id
  where not r.hidden
  order by r.sort_order nulls last, r.created_at desc
  limit 60;
$$;
grant execute on function public.public_reviews() to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Configuración pública de la web (la lee la landing): por ahora, las secciones ocultas.
--    value de 'landing': { "hidden": ["preguntas", "resenas", ...] } (ids de las secciones).
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.site_settings enable row level security;
drop policy if exists "la configuración de la web es pública" on public.site_settings;
create policy "la configuración de la web es pública" on public.site_settings for select using (true);
drop policy if exists "admins cambian la configuración de la web" on public.site_settings;
create policy "admins cambian la configuración de la web" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;
insert into public.site_settings (key, value) values ('landing', '{"hidden": []}'::jsonb) on conflict (key) do nothing;

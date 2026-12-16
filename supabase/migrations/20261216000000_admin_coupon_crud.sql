-- Edición y eliminación segura de cupones desde el panel.
-- Conserva el código aplicado en compras/pedidos aunque se borre el cupón.

alter table public.purchases
  add column if not exists coupon_code_snapshot text;

update public.purchases p
set coupon_code_snapshot = c.code
from public.coupons c
where p.coupon_id = c.id
  and p.coupon_code_snapshot is null;

alter table public.paypal_orders
  add column if not exists coupon_code_snapshot text;

update public.paypal_orders o
set coupon_code_snapshot = c.code
from public.coupons c
where o.coupon_id = c.id
  and o.coupon_code_snapshot is null;

create or replace function public.snapshot_coupon_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  if tg_op = 'UPDATE' and new.code is not distinct from old.code then
    return new;
  end if;

  update public.purchases
  set coupon_code_snapshot = coalesce(coupon_code_snapshot, old.code)
  where coupon_id = old.id;

  update public.paypal_orders
  set coupon_code_snapshot = coalesce(coupon_code_snapshot, old.code)
  where coupon_id = old.id;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

drop trigger if exists coupons_snapshot_history on public.coupons;
create trigger coupons_snapshot_history
before update of code or delete on public.coupons
for each row execute function public.snapshot_coupon_history();

alter table public.purchases drop constraint if exists purchases_coupon_id_fkey;
alter table public.purchases
  add constraint purchases_coupon_id_fkey
  foreign key (coupon_id) references public.coupons (id) on delete set null;

alter table public.paypal_orders drop constraint if exists paypal_orders_coupon_id_fkey;
alter table public.paypal_orders
  add constraint paypal_orders_coupon_id_fkey
  foreign key (coupon_id) references public.coupons (id) on delete set null;

create or replace function public.my_purchase_coupons()
returns table (purchase_id uuid, code text)
language sql
stable
security definer
set search_path = public
as $function$
  select p.id, coalesce(p.coupon_code_snapshot, c.code)
  from public.purchases p
  left join public.coupons c on c.id = p.coupon_id
  where p.user_id = auth.uid()
    and coalesce(p.coupon_code_snapshot, c.code) is not null;
$function$;

revoke all on function public.my_purchase_coupons() from public, anon;
grant execute on function public.my_purchase_coupons() to authenticated;

create or replace function public.admin_delete_coupon(p_coupon_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_code text;
begin
  if not public.is_admin() then
    raise exception 'No autorizado para eliminar cupones';
  end if;

  select code into v_code
  from public.coupons
  where id = p_coupon_id
  for update;

  if not found then
    raise exception 'El cupón ya no existe';
  end if;

  update public.purchases
  set coupon_code_snapshot = coalesce(coupon_code_snapshot, v_code), coupon_id = null
  where coupon_id = p_coupon_id;

  update public.paypal_orders
  set coupon_code_snapshot = coalesce(coupon_code_snapshot, v_code), coupon_id = null
  where coupon_id = p_coupon_id;

  delete from public.coupons where id = p_coupon_id;
  return v_code;
end;
$function$;

revoke all on function public.admin_delete_coupon(uuid) from public, anon;
grant execute on function public.admin_delete_coupon(uuid) to authenticated;

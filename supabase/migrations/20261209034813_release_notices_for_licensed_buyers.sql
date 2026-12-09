alter table release_mail_private.deliveries
  alter column subscriber_id drop not null,
  add column recipient_user_id uuid,
  add unique (version_id, recipient_user_id);

with resolved as (
  select distinct on (d.version_id, u.id) d.id as delivery_id, u.id as user_id
  from release_mail_private.deliveries d
  join public.newsletter_subscribers n on n.id = d.subscriber_id
  join auth.users u on lower(u.email) = n.email
  order by d.version_id, u.id, d.id
)
update release_mail_private.deliveries d set recipient_user_id = r.user_id
from resolved r where d.id = r.delivery_id;

create function release_mail_private.release_buyers(p_product_id uuid)
returns table(user_id uuid, email text)
language sql stable set search_path = ''
as $$
  select u.id, u.email::text
  from auth.users u
  where u.email_confirmed_at is not null and nullif(btrim(u.email), '') is not null
    and exists (
      select 1 from public.licenses l
      join public.purchases p on p.id = l.purchase_id and p.status = 'paid'
      where l.user_id = u.id and l.product_id = p_product_id and l.status = 'active'
        and p.user_id = u.id and p.product_id = p_product_id
    )
$$;

create function release_mail_private.queue_buyers(p_version_id uuid, p_product_id uuid)
returns void language sql set search_path = ''
as $$
  insert into release_mail_private.deliveries(version_id, recipient_user_id)
    select p_version_id, b.user_id from release_mail_private.release_buyers(p_product_id) b
    on conflict (version_id, recipient_user_id) do nothing;
  update public.release_email_notices
    set recipient_count = (select count(*) from release_mail_private.deliveries where version_id = p_version_id)
    where version_id = p_version_id;
$$;

create or replace function public.admin_publish_version_with_email(p_version_id uuid, p_subject text, p_message text)
returns public.product_versions
language plpgsql security definer set search_path = ''
as $$
declare
  v_version public.product_versions;
  v_subject text := btrim(p_subject);
  v_message text := btrim(p_message);
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede publicar una versión' using errcode = '42501';
  end if;
  if coalesce(char_length(v_subject), 0) not between 1 and 150
    or v_subject ~ E'[\\r\\n]' or coalesce(char_length(v_message), 0) not between 1 and 5000 then
    raise exception 'Escribe un asunto y un mensaje válidos para el correo';
  end if;
  perform 1 from public.products p
    join public.product_versions v on v.product_id = p.id and v.id = p_version_id
    for update of p;
  select * into v_version from public.product_versions where id = p_version_id for update;
  if v_version.status = 'published' and exists (
    select 1 from public.release_email_notices where version_id = p_version_id
  ) then
    return v_version;
  end if;
  if v_version.status is null or v_version.status not in ('draft', 'ready') then
    raise exception 'Solo puedes enviar el correo al publicar una versión nueva';
  end if;
  v_version := public.admin_publish_version(p_version_id);
  insert into public.release_email_notices(version_id, subject, message)
    values (p_version_id, v_subject, v_message);
  perform release_mail_private.queue_buyers(p_version_id, v_version.product_id);
  return v_version;
end;
$$;

create or replace function public.claim_release_emails(p_token text)
returns table(delivery_id bigint, attempt integer, expired boolean, subject text, message text,
  version text, product text, email text, unsubscribe_token uuid)
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from release_mail_private.worker_key where token = p_token) then
    raise exception 'Invalid worker' using errcode = '42501';
  end if;
  return query
  with due as (
    select d.id from release_mail_private.deliveries d
    where d.result is null and d.due_at <= now()
    order by d.due_at, d.id limit 12 for update skip locked
  ), claimed as (
    update release_mail_private.deliveries d
      set due_at = now() + interval '3 min', attempts = d.attempts + 1,
          first_attempt_at = coalesce(d.first_attempt_at, now())
      from due where d.id = due.id returning d.*
  )
  select d.id, d.attempts, d.first_attempt_at < now() - interval '23 hours',
    notice.subject, notice.message, v.version, p.name, buyer.email, prior.unsubscribe_token
  from claimed d
  join public.release_email_notices notice on notice.version_id = d.version_id
  join public.product_versions v on v.id = d.version_id
  join public.products p on p.id = v.product_id
  left join release_mail_private.release_buyers(v.product_id) buyer
    on buyer.user_id = d.recipient_user_id and v.status = 'published'
  left join public.newsletter_subscribers prior on prior.id = d.subscriber_id;
end;
$$;

-- Keep the installer object keys and the release ID used by the customer library.
with corrected as (
  update public.product_versions v set version = '1.2.0'
  from public.products p
  where p.id = v.product_id and p.slug = 'hyro-visuals'
    and v.status = 'published' and v.version = '1.2'
    and not exists (select 1 from public.product_versions other
      where other.product_id = v.product_id and other.version = '1.2.0')
  returning v.product_id
)
update public.products p set version = '1.2.0'
from corrected c where p.id = c.product_id;

-- The email already approved in the panel for this release had an empty audience.
select release_mail_private.queue_buyers(v.id, v.product_id)
from public.product_versions v
join public.products p on p.id = v.product_id and p.slug = 'hyro-visuals'
join public.release_email_notices n on n.version_id = v.id and n.recipient_count = 0
where v.status = 'published' and v.version in ('1.2', '1.2.0');

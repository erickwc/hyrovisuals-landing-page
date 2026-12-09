create schema if not exists release_mail_private;
revoke all on schema release_mail_private from public, anon, authenticated;

create table public.release_email_notices (
  version_id uuid primary key references public.product_versions(id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 150),
  message text not null check (char_length(message) between 1 and 5000),
  recipient_count integer not null default 0,
  sent_count integer not null default 0,
  skipped_count integer not null default 0,
  failed_count integer not null default 0
);
alter table public.release_email_notices enable row level security;
revoke all on public.release_email_notices from anon, authenticated;
grant select on public.release_email_notices to authenticated;
create policy release_email_notices_admin_read on public.release_email_notices
  for select to authenticated using ((select public.is_admin()));

create table release_mail_private.deliveries (
  id bigint generated always as identity primary key,
  version_id uuid not null references public.release_email_notices(version_id) on delete cascade,
  subscriber_id uuid not null,
  due_at timestamptz not null default now(),
  first_attempt_at timestamptz,
  attempts integer not null default 0,
  result text check (result in ('sent', 'skipped', 'failed')),
  unique (version_id, subscriber_id)
);
create index release_mail_due on release_mail_private.deliveries (due_at, id) where result is null;

create table release_mail_private.worker_key (token text not null);
insert into release_mail_private.worker_key values (gen_random_uuid()::text || gen_random_uuid()::text);

create function public.admin_publish_version_with_email(p_version_id uuid, p_subject text, p_message text)
returns public.product_versions
language plpgsql security definer set search_path = ''
as $$
declare
  v_version public.product_versions;
  v_count integer;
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
  insert into release_mail_private.deliveries(version_id, subscriber_id)
    select distinct p_version_id, n.id
    from public.licenses l
    join auth.users u on u.id = l.user_id and u.email_confirmed_at is not null
    join public.newsletter_subscribers n on n.email = lower(u.email)
    where l.product_id = v_version.product_id and l.status = 'active';
  get diagnostics v_count = row_count;
  update public.release_email_notices set recipient_count = v_count where version_id = p_version_id;
  return v_version;
end;
$$;

revoke all on function public.admin_publish_version_with_email(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_publish_version_with_email(uuid, text, text) to authenticated;

create function public.claim_release_emails(p_token text)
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
    notice.subject, notice.message, v.version, p.name, subscriber.email, subscriber.unsubscribe_token
  from claimed d
  join public.release_email_notices notice on notice.version_id = d.version_id
  join public.product_versions v on v.id = d.version_id
  join public.products p on p.id = v.product_id
  left join public.newsletter_subscribers subscriber on subscriber.id = d.subscriber_id and v.status = 'published'
    and exists (
      select 1 from public.licenses l
      join auth.users u on u.id = l.user_id and u.email_confirmed_at is not null
      where l.status = 'active' and l.product_id = v.product_id and lower(u.email) = subscriber.email
    );
end;
$$;

create function public.finish_release_email(p_id bigint, p_attempt integer, p_result text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_version uuid;
begin
  if p_result = 'retry' then
    update release_mail_private.deliveries set due_at = now() + make_interval(mins => 2 * p_attempt)
      where id = p_id and attempts = p_attempt and result is null;
    return;
  end if;
  if p_result is null or p_result not in ('sent', 'failed', 'skipped') then
    raise exception 'Invalid delivery result';
  end if;
  update release_mail_private.deliveries set result = p_result
    where id = p_id and attempts = p_attempt and result is null
    returning version_id into v_version;
  if found then
    update public.release_email_notices set
      sent_count = sent_count + (p_result = 'sent')::integer,
      skipped_count = skipped_count + (p_result = 'skipped')::integer,
      failed_count = failed_count + (p_result = 'failed')::integer
    where version_id = v_version;
  end if;
end;
$$;

revoke all on function public.claim_release_emails(text) from public, anon, authenticated;
revoke all on function public.finish_release_email(bigint, integer, text) from public, anon, authenticated;
grant execute on function public.claim_release_emails(text) to service_role;
grant execute on function public.finish_release_email(bigint, integer, text) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('hyro-release-emails', '* * * * *', $job$
  select net.http_post(
    url := 'https://usowduoeozgtzpyfcwzg.supabase.co/functions/v1/release-email-worker',
    headers := jsonb_build_object('content-type', 'application/json', 'x-hyro-worker', key.token),
    timeout_milliseconds := 100000
  )
  from release_mail_private.worker_key key
  where exists (
    select 1 from release_mail_private.deliveries where result is null and due_at <= now()
  );
$job$);

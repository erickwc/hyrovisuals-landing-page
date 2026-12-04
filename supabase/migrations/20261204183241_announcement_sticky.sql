alter table public.announcements
  add column if not exists sticky boolean not null default true;

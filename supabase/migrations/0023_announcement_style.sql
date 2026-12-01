-- Estilo de los anuncios de la landing: etiqueta (ej. «-40%»), color de la franja y cuenta atrás hasta ends_at.
alter table public.announcements
  add column if not exists badge text check (badge is null or char_length(badge) <= 16),
  add column if not exists tone text not null default 'red' check (tone in ('red', 'dark')),
  add column if not exists countdown boolean not null default false;

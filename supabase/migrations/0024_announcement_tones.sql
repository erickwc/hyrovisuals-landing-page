-- 0024 · Más colores para las franjas de anuncios de la landing:
--   red    roja (como la cinta)
--   dark   negra
--   light  blanca
--   auto   según el tema de la página: blanca en el modo oscuro y negra en el modo claro (siempre contrasta)
alter table public.announcements drop constraint if exists announcements_tone_check;
alter table public.announcements
  add constraint announcements_tone_check check (tone in ('red', 'dark', 'light', 'auto'));

alter table public.product_installers
  drop constraint product_installers_platform_check,
  add constraint product_installers_platform_check
    check (platform in ('windows', 'macos', 'macos-intel'));

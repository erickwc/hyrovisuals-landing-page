alter table public.product_version_reads
  drop constraint product_version_reads_version_id_fkey,
  add constraint product_version_reads_version_id_fkey
    foreign key (version_id) references public.product_versions (id) on delete cascade;

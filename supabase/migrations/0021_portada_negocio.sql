begin;

alter table public.negocios
  add column portada_url text,
  add constraint negocios_portada_url_propia check (
    portada_url is null or (
      portada_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/menu-media/[0-9a-f-]{36}/portada-[0-9a-f-]{36}\.(jpg|png|webp)$'
      and split_part(portada_url, '/', 9) = id::text
    )
  );

-- La edición conserva las políticas por local de negocios y del bucket menu-media.
grant select (portada_url) on public.negocios to anon, authenticated;
grant update (portada_url) on public.negocios to authenticated;

commit;

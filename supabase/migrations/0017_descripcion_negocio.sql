-- Descripción pública independiente del horario existente.
begin;
alter table public.negocios add column if not exists descripcion text;
alter table public.negocios add constraint negocios_descripcion_largo check (descripcion is null or char_length(descripcion) <= 200);
grant select (descripcion) on public.negocios to anon, authenticated;
grant update (descripcion) on public.negocios to authenticated;
commit;

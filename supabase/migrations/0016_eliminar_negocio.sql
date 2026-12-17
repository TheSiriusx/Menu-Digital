-- La eliminación es exclusiva del superadministrador con segundo factor verificado.
-- Las claves foráneas eliminan los datos del local y sus perfiles, pero no las cuentas Auth.
begin;

create or replace function public.eliminar_negocio(p_negocio uuid, p_confirmacion text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.es_superadmin()) or coalesce((select auth.jwt()->>'aal'), '') <> 'aal2' then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  perform 1 from public.negocios where id = p_negocio for update;
  if not found then
    raise exception 'Local no encontrado' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.negocios where id = p_negocio and slug = p_confirmacion) then
    raise exception 'El enlace de confirmación no coincide.' using errcode = '22023';
  end if;
  delete from public.negocios where id = p_negocio;
end
$$;

revoke all on function public.eliminar_negocio(uuid, text) from public, anon;
grant execute on function public.eliminar_negocio(uuid, text) to authenticated;
commit;

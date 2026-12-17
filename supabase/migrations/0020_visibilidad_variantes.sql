begin;
drop policy menu_opciones_lectura on public.menu_grupo_opciones;
create policy menu_opciones_lectura on public.menu_grupo_opciones for select to anon, authenticated using (
  exists (select 1 from public.productos p where p.id = producto_id)
);
drop policy menu_grupos_publico on public.menu_grupos;
create policy menu_grupos_publico on public.menu_grupos for select to anon, authenticated using (
  exists (select 1 from public.negocios n where n.id = negocio_id and n.activo)
  and exists (select 1 from public.menu_grupo_opciones o where o.grupo_id = id)
);
commit;

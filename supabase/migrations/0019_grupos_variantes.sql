begin;
create table public.menu_grupos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nombre text not null check (char_length(trim(nombre)) between 1 and 120)
);
create index menu_grupos_negocio_idx on public.menu_grupos(negocio_id);
create table public.menu_grupo_opciones (
  grupo_id uuid not null references public.menu_grupos(id) on delete cascade,
  producto_id uuid not null unique references public.productos(id) on delete cascade,
  etiqueta text not null check (char_length(trim(etiqueta)) between 1 and 60),
  primary key (grupo_id, producto_id)
);
alter table public.menu_grupos enable row level security;
alter table public.menu_grupo_opciones enable row level security;
grant select on public.menu_grupos, public.menu_grupo_opciones to anon, authenticated;
create policy menu_grupos_publico on public.menu_grupos for select to anon, authenticated using (
  exists (select 1 from public.negocios n where n.id = negocio_id and n.activo)
);
create policy menu_grupos_panel on public.menu_grupos for select to authenticated using (
  negocio_id = (select public.mi_negocio_id()) or (select public.es_superadmin())
);
create policy menu_opciones_lectura on public.menu_grupo_opciones for select to anon, authenticated using (
  exists (select 1 from public.menu_grupos g where g.id = grupo_id)
  and exists (select 1 from public.productos p where p.id = producto_id)
);
-- La creación completa de un grupo es atómica; los productos no se modifican.
create function public.crear_grupo_menu(p_negocio uuid, p_nombre text, p_opciones jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_grupo uuid; v_count integer; v_cat integer; item jsonb;
begin
  if not coalesce((p_negocio = (select public.mi_negocio_activo_id())) or ((select public.es_superadmin()) and (select auth.jwt()->>'aal') = 'aal2'), false) then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  if p_nombre is null or char_length(trim(p_nombre)) not between 1 and 120 or coalesce(jsonb_typeof(p_opciones), '') <> 'array' or jsonb_array_length(p_opciones) not between 2 and 20 then
    raise exception 'Elige de 2 a 20 productos e indica el nombre del grupo.' using errcode='22023';
  end if;
  for item in select * from jsonb_array_elements(p_opciones) loop
    if coalesce(item->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or char_length(trim(coalesce(item->>'etiqueta',''))) not between 1 and 60 then
      raise exception 'Cada opción necesita un nombre válido.' using errcode='22023';
    end if;
  end loop;
  select count(*), count(distinct coalesce(p.categoria_id::text, 'sin-categoria')) into v_count, v_cat
  from public.productos p where p.negocio_id=p_negocio and p.id in (select (e->>'id')::uuid from jsonb_array_elements(p_opciones) e);
  if v_count <> jsonb_array_length(p_opciones) or v_cat <> 1 then
    raise exception 'Elige productos diferentes de la misma categoría y local.' using errcode='22023';
  end if;
  insert into public.menu_grupos(negocio_id,nombre) values (p_negocio,trim(p_nombre)) returning id into v_grupo;
  insert into public.menu_grupo_opciones(grupo_id,producto_id,etiqueta)
  select v_grupo,(e->>'id')::uuid,trim(e->>'etiqueta') from jsonb_array_elements(p_opciones) e;
exception when unique_violation then
  raise exception 'Uno de esos productos ya pertenece a un grupo.' using errcode='22023';
end $$;
create function public.eliminar_grupo_menu(p_negocio uuid, p_grupo uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((p_negocio = (select public.mi_negocio_activo_id())) or ((select public.es_superadmin()) and (select auth.jwt()->>'aal') = 'aal2'), false) then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  delete from public.menu_grupos where id=p_grupo and negocio_id=p_negocio;
  if not found then raise exception 'Grupo no encontrado' using errcode='P0002'; end if;
end $$;
revoke all on function public.crear_grupo_menu(uuid,text,jsonb), public.eliminar_grupo_menu(uuid,uuid) from public, anon;
grant execute on function public.crear_grupo_menu(uuid,text,jsonb), public.eliminar_grupo_menu(uuid,uuid) to authenticated;
commit;

begin;

alter table public.menu_grupos
  add column descripcion text check (char_length(descripcion) <= 500),
  add column foto_url text check (
    foto_url is null or (
      foto_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/menu-media/[0-9a-f-]{36}/variantes-[0-9a-f-]{36}\.(jpg|png|webp)$'
      and split_part(foto_url, '/', 9) = negocio_id::text
    )
  );

-- Cada opción sigue siendo un producto real para inventario, historial y pedidos de WhatsApp.
-- p_producto identifica el producto que se conserva al convertirlo en la primera variante.
create function public.guardar_variantes_menu(
  p_negocio uuid, p_grupo uuid, p_producto uuid, p_nombre text, p_descripcion text,
  p_categoria uuid, p_foto text, p_opciones jsonb
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_grupo uuid := p_grupo;
  v_anterior text;
  v_id uuid;
  v_orden integer;
  v_nombre text;
  opcion record;
begin
  if (select auth.uid()) is null or not coalesce(
    p_negocio = (select public.mi_negocio_activo_id())
    or ((select public.es_superadmin()) and (select auth.jwt()->>'aal') = 'aal2'), false
  ) then
    raise exception 'No autorizado.' using errcode = '42501';
  end if;

  if p_nombre is null or char_length(trim(p_nombre)) not between 1 and 120
     or char_length(p_descripcion) > 500
     or coalesce(jsonb_typeof(p_opciones), '') <> 'array' then
    raise exception 'Revisa el nombre y las opciones.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_opciones) not between 2 and 20 then
    raise exception 'Agrega entre 2 y 20 opciones.' using errcode = '22023';
  end if;
  if p_categoria is not null and not exists (
    select 1 from public.categorias where id = p_categoria and negocio_id = p_negocio
  ) then
    raise exception 'La categoría no es válida.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_opciones) as o(id uuid, etiqueta text, precio numeric)
    where char_length(trim(coalesce(etiqueta, ''))) not between 1 and 60
      or precio is null or precio < 0 or precio > 100000 or precio <> round(precio, 2)
  ) or exists (
    select 1 from jsonb_to_recordset(p_opciones) as o(id uuid, etiqueta text, precio numeric)
    group by lower(trim(etiqueta)) having count(*) > 1
  ) or exists (
    select 1 from jsonb_to_recordset(p_opciones) as o(id uuid, etiqueta text, precio numeric)
    where id is not null group by id having count(*) > 1
  ) then
    raise exception 'Cada variante necesita un nombre distinto y un precio válido.' using errcode = '22023';
  end if;

  if p_grupo is not null then
    select g.foto_url into v_anterior from public.menu_grupos g
      where g.id = p_grupo and g.negocio_id = p_negocio for update;
    if not found or p_producto is not null then
      raise exception 'No se encontró el grupo.' using errcode = '22023';
    end if;
    if exists (
      select producto_id from public.menu_grupo_opciones where grupo_id = p_grupo
      except select id from jsonb_to_recordset(p_opciones) as o(id uuid)
    ) then
      raise exception 'El grupo cambió. Recarga la página antes de guardarlo.' using errcode = '22023';
    end if;
    update public.menu_grupos
      set nombre = trim(p_nombre), descripcion = p_descripcion, foto_url = coalesce(p_foto, v_anterior)
      where id = p_grupo;
  else
    if p_producto is not null then
      perform 1 from public.productos where id = p_producto and negocio_id = p_negocio for update;
      if not found or exists (select 1 from public.menu_grupo_opciones where producto_id = p_producto)
         or not exists (select 1 from jsonb_to_recordset(p_opciones) as o(id uuid) where id = p_producto) then
        raise exception 'No se puede convertir ese producto. Recarga el menú.' using errcode = '22023';
      end if;
    end if;
    insert into public.menu_grupos(negocio_id, nombre, descripcion, foto_url)
      values (p_negocio, trim(p_nombre), p_descripcion, p_foto) returning id into v_grupo;
  end if;

  select coalesce(max(orden), 0) into v_orden from public.productos
    where negocio_id = p_negocio and categoria_id is not distinct from p_categoria;

  for opcion in select * from jsonb_to_recordset(p_opciones) as o(id uuid, etiqueta text, precio numeric)
  loop
    v_nombre := left(trim(p_nombre), 117 - char_length(trim(opcion.etiqueta))) || ' · ' || trim(opcion.etiqueta);
    if opcion.id is null then
      v_orden := v_orden + 1;
      insert into public.productos(negocio_id, categoria_id, nombre, descripcion, precio_usd, orden)
        values (p_negocio, p_categoria, v_nombre, p_descripcion, opcion.precio, v_orden) returning id into v_id;
      insert into public.menu_grupo_opciones(grupo_id, producto_id, etiqueta)
        values (v_grupo, v_id, trim(opcion.etiqueta));
    else
      if p_grupo is null then
        if opcion.id is distinct from p_producto then
          raise exception 'Para vincular otros productos usa Agrupar productos existentes.' using errcode = '22023';
        end if;
        insert into public.menu_grupo_opciones(grupo_id, producto_id, etiqueta)
          values (v_grupo, opcion.id, trim(opcion.etiqueta));
      else
        update public.menu_grupo_opciones set etiqueta = trim(opcion.etiqueta)
          where grupo_id = p_grupo and producto_id = opcion.id;
        if not found then
          raise exception 'La variante no pertenece al plato.' using errcode = '22023';
        end if;
      end if;

      update public.productos
        set nombre = v_nombre, descripcion = p_descripcion, precio_usd = opcion.precio, categoria_id = p_categoria
        where id = opcion.id and negocio_id = p_negocio;
      if not found then
        raise exception 'No se encontró la variante del local.' using errcode = '22023';
      end if;
    end if;
  end loop;

  return case when p_foto is not null then v_anterior end;
exception when unique_violation then
  raise exception 'Uno de esos productos ya pertenece a un grupo.' using errcode = '22023';
end $$;

revoke all on function public.guardar_variantes_menu(uuid, uuid, uuid, text, text, uuid, text, jsonb) from public, anon;
grant execute on function public.guardar_variantes_menu(uuid, uuid, uuid, text, text, uuid, text, jsonb) to authenticated;

commit;

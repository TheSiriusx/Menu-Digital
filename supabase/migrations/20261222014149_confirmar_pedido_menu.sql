begin;

create or replace function public.crear_pedido(
  p_instancia         text,
  p_slug              text,
  p_telefono          text,
  p_nombre            text,
  p_items             jsonb,
  p_metodo_pago       text default null,
  p_entrega           text default 'retiro',
  p_direccion         text default null,
  p_notas             text default null,
  p_origen_mensaje_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_neg       record;
  v_prod      record;
  v_item      record;
  v_existente record;
  v_tel       text := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  v_nombre    text := nullif(left(btrim(coalesce(p_nombre, '')), 80), '');
  v_dir       text := nullif(left(btrim(coalesce(p_direccion, '')), 300), '');
  v_notas     text := nullif(left(btrim(coalesce(p_notas, '')), 500), '');
  v_pago      text := nullif(left(btrim(coalesce(p_metodo_pago, '')), 40), '');
  v_lineas    jsonb := '[]'::jsonb;
  v_total     numeric(12,2) := 0;
  v_cliente   uuid;
  v_pedido    uuid;
  v_cuantos   integer;
  v_cat_activa boolean;
  v_detalle   text;
  e           jsonb;
begin
  -- 1) WhatsApp se acota por instancia. La confirmación web llega por el slug.
  select n.id, n.slug, n.activo, n.tasa_bs into v_neg
  from public.negocios n where (p_instancia is not null and n.evolution_instance_name = p_instancia)
    or (p_instancia is null and n.slug = p_slug);
  if not found then return jsonb_build_object('ok', false, 'error', 'negocio_no_encontrado'); end if;
  if not v_neg.activo then return jsonb_build_object('ok', false, 'error', 'negocio_pausado'); end if;
  if p_slug is distinct from v_neg.slug then
    return jsonb_build_object('ok', false, 'error', 'slug_no_coincide', 'detalle', jsonb_build_object('esperado', v_neg.slug));
  end if;

  -- 2) Validaciones baratas, antes de tocar nada.
  if v_tel !~ '^[0-9]{10,15}$' then return jsonb_build_object('ok', false, 'error', 'telefono_invalido'); end if;
  if p_entrega not in ('retiro', 'domicilio') then return jsonb_build_object('ok', false, 'error', 'entrega_invalida'); end if;
  if p_entrega = 'domicilio' and v_dir is null then return jsonb_build_object('ok', false, 'error', 'direccion_requerida'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    return jsonb_build_object('ok', false, 'error', 'items_invalidos');
  end if;
  for e in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(e) <> 'object'
       or coalesce(e->>'codigo', '') !~ '^[0-9a-f]{8}$'
       or coalesce(e->>'cantidad', '') !~ '^[1-9][0-9]{0,2}$' then
      return jsonb_build_object('ok', false, 'error', 'items_invalidos', 'detalle', jsonb_build_object('item', e));
    end if;
  end loop;

  -- 3) Idempotencia: el mismo mensaje no crea otro pedido.
  if p_origen_mensaje_id is not null then
    select p.id, p.total_usd into v_existente
    from public.pedidos p where p.negocio_id = v_neg.id and p.origen_mensaje_id = p_origen_mensaje_id;
    if found then
      return jsonb_build_object('ok', true, 'duplicado', true, 'pedido_id', v_existente.id, 'total_usd', v_existente.total_usd);
    end if;
  end if;

  begin
    -- 4) Productos: se agrupan por código (sumando cantidades) y se recorren en orden fijo para no
    --    provocar bloqueos cruzados entre pedidos simultáneos.
    for v_item in
      select x.codigo, sum(x.cantidad)::integer as cantidad
      from (select e2->>'codigo' as codigo, (e2->>'cantidad')::integer as cantidad
            from jsonb_array_elements(p_items) e2) x
      group by x.codigo order by x.codigo
    loop
      if v_item.cantidad > 999 then
        raise exception 'items_invalidos' using detail = jsonb_build_object('codigo', v_item.codigo)::text;
      end if;

      select count(*) into v_cuantos from public.productos p
      where p.negocio_id = v_neg.id and left(p.id::text, 8) = v_item.codigo;
      if v_cuantos = 0 then
        raise exception 'producto_no_encontrado' using detail = jsonb_build_object('codigo', v_item.codigo)::text;
      elsif v_cuantos > 1 then
        raise exception 'codigo_ambiguo' using detail = jsonb_build_object('codigo', v_item.codigo)::text;
      end if;

      select p.id, p.nombre, p.precio_usd, p.disponible, p.stock, p.categoria_id into v_prod
      from public.productos p
      where p.negocio_id = v_neg.id and left(p.id::text, 8) = v_item.codigo
      for update of p;

      v_cat_activa := true;
      if v_prod.categoria_id is not null then
        select c.activa into v_cat_activa from public.categorias c where c.id = v_prod.categoria_id;
      end if;

      if not v_prod.disponible or not v_cat_activa then
        raise exception 'producto_no_disponible'
          using detail = jsonb_build_object('codigo', v_item.codigo, 'nombre', v_prod.nombre)::text;
      end if;
      if v_prod.stock is not null then
        if v_prod.stock < v_item.cantidad then
          raise exception 'stock_insuficiente'
            using detail = jsonb_build_object('codigo', v_item.codigo, 'nombre', v_prod.nombre,
                                              'pedido', v_item.cantidad, 'disponible', v_prod.stock)::text;
        end if;
        update public.productos set stock = stock - v_item.cantidad where id = v_prod.id;
      end if;

      v_total := v_total + round(v_prod.precio_usd * v_item.cantidad, 2);
      v_lineas := v_lineas || jsonb_build_array(jsonb_build_object(
        'producto_id', v_prod.id, 'codigo', v_item.codigo, 'nombre_producto', v_prod.nombre,
        'cantidad', v_item.cantidad, 'precio_unitario_usd', v_prod.precio_usd));
    end loop;

    -- 5) Cliente (uno por teléfono y local) y pedido con sus líneas.
    insert into public.clientes (negocio_id, telefono, nombre)
    values (v_neg.id, v_tel, v_nombre)
    on conflict (negocio_id, telefono)
    do update set ultima_compra = now(), nombre = coalesce(excluded.nombre, public.clientes.nombre)
    returning id into v_cliente;

    insert into public.pedidos (negocio_id, cliente_id, cliente_telefono, cliente_nombre, total_usd, tasa_bs,
                                metodo_pago, entrega, direccion, notas, origen_mensaje_id)
    values (v_neg.id, v_cliente, v_tel, v_nombre, v_total, v_neg.tasa_bs, v_pago, p_entrega, v_dir, v_notas, p_origen_mensaje_id)
    returning id into v_pedido;

    insert into public.pedido_items (pedido_id, negocio_id, producto_id, nombre_producto, cantidad, precio_unitario_usd)
    select v_pedido, v_neg.id, l.producto_id, l.nombre_producto, l.cantidad, l.precio_unitario_usd
    from jsonb_to_recordset(v_lineas) as l(producto_id uuid, nombre_producto text, cantidad integer, precio_unitario_usd numeric);

    return jsonb_build_object('ok', true, 'duplicado', false, 'pedido_id', v_pedido, 'negocio', v_neg.slug,
                              'total_usd', v_total, 'tasa_bs', v_neg.tasa_bs, 'items', v_lineas);
  exception
    when raise_exception then
      -- Este bloque ya deshizo todo lo hecho dentro de él (stock incluido).
      get stacked diagnostics v_detalle = pg_exception_detail;
      return jsonb_build_object('ok', false, 'error', sqlerrm,
                                'detalle', coalesce(nullif(v_detalle, '')::jsonb, '{}'::jsonb));
    when unique_violation then
      -- Dos entregas simultáneas del mismo mensaje: ganó la otra.
      select p.id, p.total_usd into v_existente
      from public.pedidos p where p.negocio_id = v_neg.id and p.origen_mensaje_id = p_origen_mensaje_id;
      if found then
        return jsonb_build_object('ok', true, 'duplicado', true, 'pedido_id', v_existente.id, 'total_usd', v_existente.total_usd);
      end if;
      raise;
  end;
end
$$;

create function public.confirmar_pedido_menu(
  p_slug text, p_intento uuid, p_telefono text, p_nombre text, p_items jsonb,
  p_entrega text, p_direccion text, p_notas text, p_subtotal numeric,
  p_tasa numeric, p_envio numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_neg record;
  v_pedido record;
  v_items jsonb;
  v_resultado jsonb;
  v_origen text := 'menu-' || p_intento::text;
  v_ahora timestamp := now() at time zone 'America/Caracas';
  v_dia text := (array['domingo','lunes','martes','miercoles','jueves','viernes','sabado'])[extract(dow from v_ahora)::int+1];
  v_hora text := to_char(v_ahora, 'HH24:MI');
begin
  if p_intento is null or coalesce(p_telefono, '') !~ '^[0-9]{10,15}$'
      or char_length(btrim(coalesce(p_nombre, ''))) not between 1 and 60
      or coalesce(p_entrega, '') not in ('retiro', 'domicilio') then
    return jsonb_build_object('ok', false, 'error', 'datos_invalidos');
  end if;

  select n.id, n.activo, c.horario, c.acepta_fuera_horario, c.delivery_modo into v_neg
  from public.negocios n left join public.agente_config c on c.negocio_id = n.id
  where n.slug = p_slug;
  if not found then return jsonb_build_object('ok', false, 'error', 'negocio_pausado'); end if;

  -- Serializa confirmaciones del mismo local antes de contar o consumir stock.
  perform pg_advisory_xact_lock(hashtextextended('confirmar-pedido:' || v_neg.id::text, 0));
  select id, cliente_telefono into v_pedido from public.pedidos
    where negocio_id = v_neg.id and origen_mensaje_id = v_origen;
  if found then
    if v_pedido.cliente_telefono <> p_telefono then return jsonb_build_object('ok', false, 'error', 'datos_invalidos'); end if;
    return jsonb_build_object('ok', true, 'pedido_id', v_pedido.id);
  end if;

  if not v_neg.activo then return jsonb_build_object('ok', false, 'error', 'negocio_pausado'); end if;
  if p_entrega = 'domicilio' and v_neg.delivery_modo = 'retiro' then
    return jsonb_build_object('ok', false, 'error', 'solo_retiro');
  end if;
  if v_neg.acepta_fuera_horario is false and not exists (
    select 1 from jsonb_array_elements(coalesce(v_neg.horario->v_dia, '[]'::jsonb)) t
    where t->>'desde' <= v_hora and v_hora < t->>'hasta'
  ) then return jsonb_build_object('ok', false, 'error', 'fuera_horario'); end if;

  if (select count(*) from public.pedidos where negocio_id = v_neg.id and created_at > now() - interval '1 minute') >= 30
    or (select count(*) from public.pedidos where negocio_id = v_neg.id and cliente_telefono = p_telefono
        and created_at > now() - interval '1 minute') >= 4
  then return jsonb_build_object('ok', false, 'error', 'demasiados_pedidos'); end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'items_invalidos');
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    return jsonb_build_object('ok', false, 'error', 'items_invalidos');
  end if;
  select jsonb_agg(jsonb_build_object('codigo', left(p.id::text, 8), 'cantidad', e->>'cantidad')) into v_items
  from jsonb_array_elements(p_items) e
  join public.productos p on p.id::text = e->>'producto' and p.negocio_id = v_neg.id
  where (e->>'cantidad') ~ '^[1-9][0-9]?$';
  if coalesce(jsonb_array_length(v_items), 0) <> jsonb_array_length(p_items) then
    return jsonb_build_object('ok', false, 'error', 'items_invalidos');
  end if;

  begin
    v_resultado := public.crear_pedido(null, p_slug, p_telefono, p_nombre, v_items,
      null, p_entrega, p_direccion, p_notas, v_origen);
    if not (v_resultado->>'ok')::boolean then
      return jsonb_build_object('ok', false, 'error', v_resultado->>'error');
    end if;
    select id, total_usd, tasa_bs, delivery_usd into v_pedido from public.pedidos
      where id = (v_resultado->>'pedido_id')::uuid;
    if v_pedido.total_usd is distinct from p_subtotal or v_pedido.tasa_bs is distinct from p_tasa
       or v_pedido.delivery_usd is distinct from p_envio then
      raise exception using errcode = 'P1001', message = 'montos_actualizados';
    end if;
    return jsonb_build_object('ok', true, 'pedido_id', v_pedido.id);
  exception when sqlstate 'P1001' then
    return jsonb_build_object('ok', false, 'error', 'montos_actualizados');
  end;
end;
$$;
revoke all on function public.confirmar_pedido_menu(text,uuid,text,text,jsonb,text,text,text,numeric,numeric,numeric) from public, anon, authenticated;
grant execute on function public.confirmar_pedido_menu(text,uuid,text,text,jsonb,text,text,text,numeric,numeric,numeric) to anon, authenticated;

commit;

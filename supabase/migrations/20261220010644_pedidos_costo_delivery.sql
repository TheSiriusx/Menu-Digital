begin;

-- total_usd sigue siendo el subtotal de productos. El importe de envío se
-- guarda por separado para que una tarifa nueva no cambie los pedidos previos.
alter table public.pedidos_web add column delivery_usd numeric(8,2) check (delivery_usd >= 0);
alter table public.pedidos add column delivery_usd numeric(8,2) check (delivery_usd >= 0);

create function public._fijar_costo_delivery()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.delivery_usd := null;
  if new.entrega <> 'domicilio' then
    return new;
  end if;

  -- El origen web identifica el carrito que vio el cliente. Conserva incluso
  -- una tarifa pendiente, aunque el local ya haya cambiado su configuración.
  if tg_table_name = 'pedidos' then
    if new.origen_mensaje_id like 'web-%' then
      select w.delivery_usd into new.delivery_usd
      from public.pedidos_web w
      where w.codigo = substr(new.origen_mensaje_id, 5)
        and w.negocio_id = new.negocio_id and w.entrega = new.entrega;
      return new;
    end if;
  end if;

  -- Carrito recién creado o pedido directo por WhatsApp. Los envíos cotizados
  -- quedan pendientes y una tarifa fija de cero sigue siendo un importe válido.
  select c.delivery_tarifa_usd into new.delivery_usd
  from public.agente_config c
  where c.negocio_id = new.negocio_id and c.delivery_modo = 'tarifa';

  return new;
end;
$$;

create trigger pedidos_web_fijar_costo_delivery
  before insert on public.pedidos_web
  for each row execute function public._fijar_costo_delivery();

create trigger pedidos_fijar_costo_delivery
  before insert on public.pedidos
  for each row execute function public._fijar_costo_delivery();

revoke all on function public._fijar_costo_delivery() from public, anon, authenticated, service_role;

commit;

-- Solo las condiciones de entrega destinadas a los clientes de locales activos.
grant select (delivery_tarifa_usd, delivery_texto) on public.agente_config to anon;

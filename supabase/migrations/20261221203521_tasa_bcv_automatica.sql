alter table public.negocios
  add column tasa_modo text not null default 'manual'
    check (tasa_modo in ('manual', 'bcv')),
  add column tasa_bcv_fecha date;

grant select (tasa_modo, tasa_bcv_fecha), update (tasa_modo, tasa_bcv_fecha)
  on public.negocios to authenticated;

create schema if not exists tasa_privada;
revoke all on schema tasa_privada from public, anon, authenticated;

create table tasa_privada.bcv (
  fecha date primary key,
  monto numeric(12,4) not null check (monto > 0)
);

create function public.usar_tasa_bcv(p_negocio uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tasa tasa_privada.bcv;
  v_hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if auth.uid() is null or not (
    coalesce(p_negocio = public.mi_negocio_activo_id(), false) or public.es_superadmin()
  ) then
    raise insufficient_privilege;
  end if;

  select * into v_tasa from tasa_privada.bcv
    where fecha between v_hoy - 7 and v_hoy order by fecha desc limit 1;
  if not found then return false; end if;

  update public.negocios set tasa_modo = 'bcv', tasa_bs = v_tasa.monto, tasa_bcv_fecha = v_tasa.fecha
    where id = p_negocio;
  return found;
end;
$$;
revoke all on function public.usar_tasa_bcv(uuid) from public, anon;
grant execute on function public.usar_tasa_bcv(uuid) to authenticated;

create function tasa_privada.sincronizar_bcv(p_respuesta jsonb default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_fecha date;
  v_monto numeric;
  v_hoy date := (now() at time zone 'America/Caracas')::date;
  v_tasa tasa_privada.bcv;
begin
  if p_respuesta is not null
    and jsonb_typeof(p_respuesta->'USD') = 'number'
    and (p_respuesta->>'effective_date') ~ '^\d{4}-\d{2}-\d{2}$'
  then
    begin
      v_fecha := (p_respuesta->>'effective_date')::date;
      v_monto := (p_respuesta->>'USD')::numeric;
      if v_fecha between v_hoy - 7 and v_hoy + 7 and v_monto between 0.0001 and 99999999.9999 then
        insert into tasa_privada.bcv (fecha, monto) values (v_fecha, v_monto)
          on conflict (fecha) do update set monto = excluded.monto;
      end if;
    exception when datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range then
      null;
    end;
  end if;

  select * into v_tasa from tasa_privada.bcv where fecha <= v_hoy order by fecha desc limit 1;
  if found then
    update public.negocios set tasa_bs = v_tasa.monto, tasa_bcv_fecha = v_tasa.fecha
      where tasa_modo = 'bcv' and
        (tasa_bcv_fecha is null or tasa_bcv_fecha < v_tasa.fecha or
          (tasa_bcv_fecha = v_tasa.fecha and tasa_bs <> v_tasa.monto));
  end if;
  delete from tasa_privada.bcv where fecha < v_hoy - 14;
end;
$$;

create function tasa_privada.consultar_bcv()
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_respuesta jsonb;
begin
  begin
    select content::jsonb into v_respuesta
      from extensions.http_get('https://bcv.today/api/v1/rate.json') where status = 200;
  exception when others then
    raise warning 'No se pudo consultar BCV Today: %', sqlerrm;
  end;
  perform tasa_privada.sincronizar_bcv(v_respuesta);
end;
$$;

-- El simulador local no instala extensiones de red ni tareas programadas.
do $$
begin
  if exists (select from pg_available_extensions where name = 'http')
    and exists (select from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists http with schema extensions;
    create extension if not exists pg_cron;
    perform cron.schedule('pidelo-tasa-bcv', '*/15 * * * *', 'select tasa_privada.consultar_bcv()');
  end if;
end;
$$;

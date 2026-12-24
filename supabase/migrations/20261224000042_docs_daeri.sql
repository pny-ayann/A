-- 서류(★팩스★) 오더가 탁송인지 대리인지. 서류 오더가 아니면 언제나 false (탁송·대리는 kind로 구분)
alter table public.orders add column docs_daeri boolean not null default false;

-- 0028 정의 + docs_daeri 비우기
create or replace function public.orders_capital_check() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.kind = 'docs' then
    if auth.uid() is not null and not public.is_staff()
       and (tg_op = 'INSERT' or old.kind is distinct from 'docs') then
      raise exception 'DOCS_STAFF_ONLY';
    end if;
    if new.capital_company_id is null then raise exception 'CAPITAL_REQUIRED'; end if;
  else
    new.capital_company_id := null;
    new.docs_daeri := false;
  end if;
  return new;
end $$;

drop trigger orders_capital_check on public.orders;
create trigger orders_capital_check before insert or update of kind, capital_company_id, docs_daeri on public.orders
  for each row execute function public.orders_capital_check();

-- 접수: 0026 정의 + docs_daeri
create or replace function public.create_order(p_order jsonb, p_waypoints jsonb, p_mission_ids uuid[])
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  r public.orders;
  v_id uuid;
  v_ids uuid[] := array(select distinct x from unnest(coalesce(p_mission_ids, '{}')) x);
  v_found int;
begin
  select count(*) into v_found from public.missions where id = any(v_ids) and active;
  if v_found <> cardinality(v_ids) then raise exception 'INVALID_MISSION'; end if;

  r := jsonb_populate_record(null::public.orders, p_order);
  insert into public.orders(
    company_id, kind, docs_daeri, capital_company_id, dispatch_mode, reserved_at,
    pickup_address, pickup_detail, pickup_area, pickup_lat, pickup_lng, pickup_contact_name, pickup_contact_phone,
    dropoff_address, dropoff_detail, dropoff_area, dropoff_lat, dropoff_lng, dropoff_contact_name, dropoff_contact_phone,
    vehicle_number, vehicle_model, vehicle_color, transmission, driver_memo, payment_method, fare, distance_km
  ) values (
    r.company_id, r.kind, coalesce(r.docs_daeri, false), r.capital_company_id, coalesce(r.dispatch_mode, 'open'), r.reserved_at,
    r.pickup_address, r.pickup_detail, r.pickup_area, r.pickup_lat, r.pickup_lng, r.pickup_contact_name, r.pickup_contact_phone,
    r.dropoff_address, r.dropoff_detail, r.dropoff_area, r.dropoff_lat, r.dropoff_lng, r.dropoff_contact_name, r.dropoff_contact_phone,
    r.vehicle_number, r.vehicle_model, r.vehicle_color, r.transmission, r.driver_memo, r.payment_method, r.fare, r.distance_km
  ) returning id into v_id;

  insert into public.order_waypoints(order_id, seq, address, detail, area, lat, lng, contact_name, contact_phone)
  select v_id, x.n, x.w->>'address', x.w->>'detail', x.w->>'area',
         (x.w->>'lat')::double precision, (x.w->>'lng')::double precision, x.w->>'contact_name', x.w->>'contact_phone'
  from jsonb_array_elements(coalesce(p_waypoints, '[]'::jsonb)) with ordinality as x(w, n);

  insert into public.order_missions(order_id, mission_id, extra_fare)
  select v_id, m.id, m.extra_fare from public.missions m where m.id = any(v_ids);

  return v_id;
end $$;

-- 기사 오더 목록: 0026 정의 + docs_daeri
drop function public.list_open_orders(double precision, double precision);
create function public.list_open_orders(p_lat double precision default null,
                                        p_lng double precision default null)
returns table(id uuid, order_no text, kind text, reserved_at timestamptz, pickup_area text, dropoff_area text, fare int,
              payment_method text, distance_km double precision, mission_names text[], capital_name text, docs_daeri boolean)
language sql stable security definer set search_path = public as $$
  with base as (
    select o.*,
           case when p_lat is not null and p_lng is not null and o.pickup_lat is not null and o.pickup_lng is not null
                then ceil(public.haversine_km(p_lat, p_lng, o.pickup_lat, o.pickup_lng) * 2) / 2 end as km
    from public.orders o
    where public.is_active_driver() and o.status = 'open' and o.dispatch_mode = 'open'
  )
  select b.id, b.order_no, b.kind, b.reserved_at, b.pickup_area, b.dropoff_area, b.fare, b.payment_method, b.km,
         coalesce((select array_agg(m.name order by m.name)
                   from public.order_missions om join public.missions m on m.id = om.mission_id
                   where om.order_id = b.id), '{}'),
         (select c.name from public.capital_companies c where c.id = b.capital_company_id),
         b.docs_daeri
  from base b
  order by (b.reserved_at is not null),
           case when b.reserved_at is null then b.km end nulls last,
           b.reserved_at,
           b.created_at
$$;
revoke execute on function public.list_open_orders(double precision, double precision) from public, anon;
grant execute on function public.list_open_orders(double precision, double precision) to authenticated;

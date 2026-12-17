-- 정산 검토에서 미뤄 둔 M2: 정산을 바꾸는 값은 RPC로만 바뀐다
-- 1. 관제가 완료 시각을 직접 고치면 정산이 몰래 되돌려지거나 생긴다 ---------------------------
create or replace function public.guard_order_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or current_setting('app.rpc', true) = 'on' then
    return new;
  end if;
  if public.is_staff() then
    if new.status is distinct from old.status
       or new.driver_id is distinct from old.driver_id
       or new.assigned_at is distinct from old.assigned_at
       or new.completed_at is distinct from old.completed_at
       or new.first_completed_at is distinct from old.first_completed_at then
      raise exception 'FORBIDDEN';
    end if;
    return new;
  end if;
  if old.company_id = public.my_company_id()
     and old.status = 'open'
     and new.status = old.status
     and new.company_id = old.company_id
     and new.dispatch_mode = old.dispatch_mode
     and new.driver_id is not distinct from old.driver_id
     and new.assigned_at is not distinct from old.assigned_at
     and new.created_by is not distinct from old.created_by then
    return new;
  end if;
  raise exception 'FORBIDDEN';
end $$;

-- 2. 정산 시작 시각은 start_settlement로만 (한 번 켜면 끌 수 없다) -----------------------------
create function public.guard_settings_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and current_setting('app.rpc', true) is distinct from 'on'
     and new.settlement_start_at is distinct from old.settlement_start_at then
    raise exception 'FORBIDDEN';
  end if;
  return new;
end $$;
create trigger guard_settings_update before update on public.settings
  for each row execute function public.guard_settings_update();

CREATE OR REPLACE FUNCTION public.start_settlement(p_openings jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x jsonb;
begin
  if not public.can_settle() then raise exception 'FORBIDDEN'; end if;
  -- 두 관리자가 동시에 눌러도 한 번만 (설정 줄을 잠그고 확인)
  perform 1 from public.settings where id = 1 for update;
  if (select settlement_start_at is not null from public.settings where id = 1) then raise exception 'INVALID_TRANSITION'; end if;
  for x in select * from jsonb_array_elements(coalesce(p_openings, '[]'::jsonb)) loop
    if coalesce((x->>'amount')::int, 0) <> 0 then
      perform public.admin_wallet_entry((x->>'driver_id')::uuid, 'opening', (x->>'amount')::int, null);
    end if;
  end loop;
  perform public.set_rpc_context(null, null, null); -- guard_settings_update 통과
  update public.settings set settlement_start_at = now() where id = 1;
end $function$;

-- 출금 자동 송금: 기사가 신청하면 서버 함수(payout)가 바로 claim → 은행 송금 → finish.
-- 안전장치에 걸리면 보내지 않고 지금처럼 관제 승인 대기(requested)로 남긴다.

alter table public.settings
  add column auto_payout_enabled boolean not null default false,
  add column auto_payout_daily_limit int not null default 1000000 check (auto_payout_daily_limit >= 0),
  add column auto_payout_hold_hours int not null default 24 check (auto_payout_hold_hours >= 0);

alter table public.withdrawal_requests drop constraint withdrawal_requests_status_check;
alter table public.withdrawal_requests add constraint withdrawal_requests_status_check
  check (status in ('requested', 'sending', 'paid', 'rejected'));

-- 기사가 계좌를 바꾼 시각은 서버가 적는다 (앱에서 옛날 시각을 넣어 보류를 피하지 못하게)
create function public.bank_accounts_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' or (old.bank, old.number, old.holder) is distinct from (new.bank, new.number, new.holder) then
      new.updated_at := now();
    else
      new.updated_at := old.updated_at;
    end if;
  end if;
  return new;
end $$;
create trigger bank_accounts_touch before insert or update on public.bank_accounts
  for each row execute function public.bank_accounts_touch();

create function public.claim_auto_withdrawal(p_id uuid) returns public.withdrawal_requests
language plpgsql security definer set search_path = public as $$
declare
  r public.withdrawal_requests;
  s public.settings;
  v_hold text;
  v_today numeric;
begin
  select * into r from public.withdrawal_requests where id = p_id for update;
  if not found or r.status <> 'requested' then return null; end if;
  select * into s from public.settings where id = 1;
  if not s.auto_payout_enabled then
    v_hold := '꺼짐';
  elsif exists (select 1 from public.bank_accounts b where b.driver_id = r.driver_id
                  and b.updated_at > now() - make_interval(hours => s.auto_payout_hold_hours)) then
    v_hold := '계좌 변경 직후';
  else
    -- 같은 기사의 자동 송금을 한 줄로 세워 하루 합계를 정확히 센다
    perform 1 from public.profiles where id = r.driver_id for update;
    select coalesce(sum(amount), 0) into v_today from public.withdrawal_requests
      where driver_id = r.driver_id and method = 'auto' and status in ('sending', 'paid') and id <> r.id
        and (created_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date;
    if v_today + r.amount > s.auto_payout_daily_limit then v_hold := '하루 한도'; end if;
  end if;
  if v_hold is not null then
    update public.withdrawal_requests set memo = '자동 송금 보류: ' || v_hold where id = p_id;
    return null;
  end if;
  update public.withdrawal_requests set status = 'sending', method = 'auto' where id = p_id returning * into r;
  return r;
end $$;

create function public.finish_auto_withdrawal(p_id uuid, p_ok boolean, p_ref text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.withdrawal_requests;
  v_reason text := coalesce(nullif(trim(coalesce(p_reason, '')), ''), '은행 송금 실패');
begin
  select * into r from public.withdrawal_requests where id = p_id for update;
  if not found or r.status <> 'sending' then raise exception 'NOT_SENDING'; end if;
  if p_ok then
    update public.withdrawal_requests set status = 'paid', external_ref = p_ref, processed_at = now() where id = p_id;
    begin
      perform public.send_push(array[r.driver_id], '출금 완료', public.won_text(r.amount) || ' 출금했어요',
        jsonb_build_object('screen', 'wallet'));
    exception when others then
      raise warning 'payout push failed: %', sqlerrm;
    end;
  else
    insert into public.wallet_entries(driver_id, amount, kind, label, reason, ref_id)
    values (r.driver_id, r.amount, 'withdraw_reject', '출금 실패: ' || v_reason, v_reason, p_id);
    update public.withdrawal_requests set status = 'rejected', fail_reason = v_reason, external_ref = p_ref, processed_at = now()
    where id = p_id;
    begin
      perform public.send_push(array[r.driver_id], '출금 실패', public.won_text(r.amount) || ' 출금 실패 · ' || v_reason,
        jsonb_build_object('screen', 'wallet'));
    exception when others then
      raise warning 'payout push failed: %', sqlerrm;
    end;
  end if;
end $$;

revoke execute on function public.claim_auto_withdrawal(uuid), public.finish_auto_withdrawal(uuid, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_auto_withdrawal(uuid), public.finish_auto_withdrawal(uuid, boolean, text, text)
  to service_role;

-- 관제 수동 지급 알림도 "얼마 출금했어요" (나머지는 0033 그대로)
create or replace function public.process_withdrawal(p_id uuid, p_result text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.withdrawal_requests;
begin
  if not public.can_settle() then raise exception 'FORBIDDEN'; end if;
  select * into r from public.withdrawal_requests where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if r.status <> 'requested' then raise exception 'ALREADY_PROCESSED'; end if;

  if p_result = 'paid' then
    update public.withdrawal_requests
    set status = 'paid', memo = nullif(trim(coalesce(p_note, '')), ''), processed_by = auth.uid(), processed_at = now()
    where id = p_id;
    begin
      perform public.send_push(array[r.driver_id], '출금 완료', public.won_text(r.amount) || ' 출금했어요',
        jsonb_build_object('screen', 'wallet'));
    exception when others then
      raise warning 'withdrawal push failed: %', sqlerrm;
    end;
  elsif p_result = 'rejected' then
    if nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'REASON_REQUIRED'; end if;
    insert into public.wallet_entries(driver_id, amount, kind, label, reason, ref_id)
    values (r.driver_id, r.amount, 'withdraw_reject', '출금 거절: ' || trim(p_note), trim(p_note), p_id);
    update public.withdrawal_requests
    set status = 'rejected', reason = trim(p_note), processed_by = auth.uid(), processed_at = now()
    where id = p_id;
    begin
      perform public.send_push(array[r.driver_id], '출금 거절', public.won_text(r.amount) || ' · ' || trim(p_note),
        jsonb_build_object('screen', 'wallet'));
    exception when others then
      raise warning 'withdrawal push failed: %', sqlerrm;
    end;
  else
    raise exception 'INVALID_TRANSITION';
  end if;
end $$;

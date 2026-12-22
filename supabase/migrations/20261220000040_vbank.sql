-- 가상계좌 입금 자동 반영. 기사 계좌 → 충전금, 업체 계좌 → 금액이 맞으면 그 달 입금 체크.
-- 반영 규칙은 vbank_apply 하나에: 나중 PG 웹훅(service_role)과 관제 가짜 입금 버튼이 같은 함수를 부른다.

create table public.virtual_accounts (
  account_no text primary key check (length(trim(account_no)) > 0),
  bank text not null check (length(trim(bank)) > 0),
  driver_id uuid references public.profiles(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((driver_id is null) <> (company_id is null))
);
alter table public.virtual_accounts enable row level security;
create policy virtual_accounts_settle on public.virtual_accounts for all to authenticated
  using ((select public.can_settle())) with check ((select public.can_settle()));

create table public.vbank_deposits (
  id uuid primary key default gen_random_uuid(),
  tx_id text not null unique,
  account_no text not null,
  amount int not null check (amount > 0),
  depositor text,
  deposited_at timestamptz not null,
  result text not null check (result in ('topup', 'company_paid', 'needs_review')),
  note text,
  wallet_entry_id uuid references public.wallet_entries(id),
  company_month date,
  created_at timestamptz not null default now()
);
create index vbank_deposits_created on public.vbank_deposits(created_at desc);
alter table public.vbank_deposits enable row level security;
create policy vbank_deposits_select on public.vbank_deposits for select to authenticated using ((select public.can_settle()));
-- 쓰기 정책 없음: vbank_apply로만

-- 자동 체크는 사람이 없다
alter table public.company_payments alter column checked_by drop not null;

create function public.vbank_apply(p_tx_id text, p_account text, p_amount int, p_depositor text, p_at timestamptz)
returns public.vbank_deposits
language plpgsql security definer set search_path = public as $$
declare
  v_dep public.vbank_deposits;
  v_acc public.virtual_accounts;
  v_entry uuid;
  v_now date := date_trunc('month', now() at time zone 'Asia/Seoul')::date;
  v_month date;
  v_total int;
begin
  if p_amount is null or p_amount < 1 then raise exception 'INVALID_AMOUNT'; end if;
  -- 같은 거래번호가 동시에 두 번 와도 한 줄로 세운다
  perform pg_advisory_xact_lock(hashtext('vbank:' || p_tx_id));
  select * into v_dep from public.vbank_deposits where tx_id = p_tx_id;
  if found then return v_dep; end if;

  select * into v_acc from public.virtual_accounts where account_no = p_account;
  if not found then
    insert into public.vbank_deposits(tx_id, account_no, amount, depositor, deposited_at, result, note)
    values (p_tx_id, p_account, p_amount, p_depositor, p_at, 'needs_review', '등록 안 된 계좌') returning * into v_dep;
    return v_dep;
  end if;

  if v_acc.driver_id is not null then
    insert into public.wallet_entries(driver_id, amount, kind, label, reason)
    values (v_acc.driver_id, p_amount, 'topup', '가상계좌 입금', p_depositor) returning id into v_entry;
    insert into public.vbank_deposits(tx_id, account_no, amount, depositor, deposited_at, result, wallet_entry_id)
    values (p_tx_id, p_account, p_amount, p_depositor, p_at, 'topup', v_entry) returning * into v_dep;
    update public.wallet_entries set ref_id = v_dep.id where id = v_entry;
    begin
      perform public.send_push(array[v_acc.driver_id], '충전 완료', public.won_text(p_amount) || ' 충전됐어요',
        jsonb_build_object('screen', 'wallet'));
    exception when others then
      raise warning 'topup push failed: %', sqlerrm;
    end;
    return v_dep;
  end if;

  -- 업체: 이번 달 전의 달 중 청구가 있고 아직 체크 안 된 가장 오래된 달
  for v_month in
    select distinct date_trunc('month', o.completed_at at time zone 'Asia/Seoul')::date m
    from public.orders o
    where o.company_id = v_acc.company_id and o.payment_method = 'postpaid' and o.status = 'completed'
      and o.completed_at is not null
    order by 1
  loop
    continue when v_month >= v_now;
    continue when exists (select 1 from public.company_payments p where p.company_id = v_acc.company_id and p.month = v_month);
    -- billing_totals와 같은 계산: 공급가 + 부가세(10% 버림) + 주유비
    select coalesce(sum(l.fare), 0)::int + coalesce(sum(l.fare), 0)::int / 10 + coalesce(sum(l.fuel), 0)::int into v_total
      from public.billing_lines_all(v_month) l where l.company_id = v_acc.company_id;
    continue when v_total <= 0;
    if v_total = p_amount then
      insert into public.company_payments(company_id, month, amount, checked_by) values (v_acc.company_id, v_month, v_total, null);
      insert into public.vbank_deposits(tx_id, account_no, amount, depositor, deposited_at, result, company_month)
      values (p_tx_id, p_account, p_amount, p_depositor, p_at, 'company_paid', v_month) returning * into v_dep;
    else
      insert into public.vbank_deposits(tx_id, account_no, amount, depositor, deposited_at, result, note, company_month)
      values (p_tx_id, p_account, p_amount, p_depositor, p_at, 'needs_review',
              '청구금액 ' || public.won_text(v_total) || '과 다름', v_month) returning * into v_dep;
    end if;
    return v_dep;
  end loop;

  insert into public.vbank_deposits(tx_id, account_no, amount, depositor, deposited_at, result, note)
  values (p_tx_id, p_account, p_amount, p_depositor, p_at, 'needs_review', '맞출 정산 달 없음') returning * into v_dep;
  return v_dep;
end $$;
revoke execute on function public.vbank_apply(text, text, int, text, timestamptz) from public, anon, authenticated;
grant execute on function public.vbank_apply(text, text, int, text, timestamptz) to service_role;

-- 시험용 가짜 입금 (실제 PG 연결 때 지운다)
create function public.vbank_fake_deposit(p_account text, p_amount int, p_depositor text)
returns public.vbank_deposits
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_settle() then raise exception 'FORBIDDEN'; end if;
  return public.vbank_apply('TEST-' || gen_random_uuid(), p_account, p_amount, nullif(trim(coalesce(p_depositor, '')), ''), now());
end $$;
revoke execute on function public.vbank_fake_deposit(text, int, text) from public, anon;
grant execute on function public.vbank_fake_deposit(text, int, text) to authenticated;

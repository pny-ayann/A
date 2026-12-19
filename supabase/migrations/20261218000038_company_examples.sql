-- 탁송업체 서류 예시(작성 예시 사진). 캐피탈 예시처럼 서류탁송 오더의 필수 사진 칸이 된다(캐피탈 서류 다음).
-- slot = company_examples.id. 파일은 버킷 capital-examples 의 company-examples/<업체id>/ 아래.
create table public.company_examples (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  seq int not null,
  title text not null,
  path text not null
);
create index company_examples_company_idx on public.company_examples(company_id, seq);

alter table public.company_examples enable row level security;
create policy company_examples_select on public.company_examples for select using (auth.uid() is not null);
create policy company_examples_admin on public.company_examples for all using (public.is_admin()) with check (public.is_admin());

-- 칸 이름 (푸시 문구): 업체 서류 예시도 찾는다
create or replace function public.doc_slot_label(p_slot text) returns text
language sql stable security definer set search_path = public as $$
  select case p_slot
    when 'registration' then '자동차등록증'
    when 'seal' then '인감(본인서명사실확인서)'
    else coalesce(
      (select e.title from public.capital_examples e where e.id::text = p_slot),
      (select e.title from public.company_examples e where e.id::text = p_slot),
      '캐피탈 서류')
  end
$$;

-- 필요한 서류 칸: 등록증·인감 → 캐피탈 예시(표지 빼고) → 오더 업체의 서류 예시
create or replace function public.required_doc_slots(p_order_id uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  o public.orders;
begin
  if auth.uid() is not null and not public.can_read_order(p_order_id) then raise exception 'FORBIDDEN'; end if;
  select * into o from public.orders where id = p_order_id;
  if not found or o.kind <> 'docs' then return '{}'; end if;
  return array['registration', 'seal']
    || coalesce((select array_agg(e.id::text order by e.seq) from public.capital_examples e
                 where e.company_id = o.capital_company_id and not e.is_cover), '{}')
    || coalesce((select array_agg(e.id::text order by e.seq) from public.company_examples e
                 where e.company_id = o.company_id), '{}');
end $$;

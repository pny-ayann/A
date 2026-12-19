-- 탁송업체 공통 빈 양식(출력용 JPG). 기사 앱이 캐피탈 빈 양식 다음에 이어 붙여 보낸다.
-- 파일은 버킷 capital-examples 의 company-forms/<업체id>/ 아래(버킷 권한 그대로: 로그인하면 보기, 관리자만 바꾸기).
create table public.company_forms (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  seq int not null,
  title text not null,
  path text not null
);
create index company_forms_company_idx on public.company_forms(company_id, seq);

alter table public.company_forms enable row level security;
create policy company_forms_select on public.company_forms for select using (auth.uid() is not null);
create policy company_forms_admin on public.company_forms for all using (public.is_admin()) with check (public.is_admin());

-- 캐피탈 회사 빈 양식(출력용 JPG). 기사가 공유 창으로 팩스·메일·문자에 넘긴다.
-- capital_examples(필수 서류 칸)와 섞지 않는다. 파일은 버킷 capital-examples 의 forms/<회사id>/ 아래.
create table public.capital_forms (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.capital_companies(id) on delete cascade,
  seq int not null,
  title text not null,
  path text not null
);
create index capital_forms_company_idx on public.capital_forms(company_id, seq);

alter table public.capital_forms enable row level security;
create policy capital_forms_select on public.capital_forms for select using (auth.uid() is not null);
create policy capital_forms_admin on public.capital_forms for all using (public.is_admin()) with check (public.is_admin());

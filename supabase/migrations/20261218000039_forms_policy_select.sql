-- 0036~0038 접근 규칙: 내 정보 함수를 select로 감싸 줄마다 다시 계산하지 않게
drop policy capital_forms_select on public.capital_forms;
create policy capital_forms_select on public.capital_forms for select using ((select auth.uid()) is not null);
drop policy capital_forms_admin on public.capital_forms;
create policy capital_forms_admin on public.capital_forms for all using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy company_forms_select on public.company_forms;
create policy company_forms_select on public.company_forms for select using ((select auth.uid()) is not null);
drop policy company_forms_admin on public.company_forms;
create policy company_forms_admin on public.company_forms for all using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy company_examples_select on public.company_examples;
create policy company_examples_select on public.company_examples for select using ((select auth.uid()) is not null);
drop policy company_examples_admin on public.company_examples;
create policy company_examples_admin on public.company_examples for all using ((select public.is_admin())) with check ((select public.is_admin()));

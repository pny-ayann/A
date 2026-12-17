-- 휴대폰 AI 사진 검사 (서류탁송 2단계). 판단은 휴대폰에서, 여기는 결과 저장과 '없는 사진' 처리만.
-- 기사가 경고를 비운 채 올리는 건 막을 수 없다: 보조 장치이지 보안 장치가 아니다.

-- 1. 차 사진 AI 경고 + 관제 풀기 -------------------------------------------------------------
alter table public.order_photos
  add column ai_warning text check (ai_warning in ('car_cut', 'no_car')),
  add column ai_cleared_by uuid references public.profiles(id) on delete set null,
  add column ai_cleared_at timestamptz;

-- 2. 서류: 스캐너로 찍음 + 인감 용도 글자 ------------------------------------------------------
alter table public.order_documents drop constraint order_documents_source_check;
alter table public.order_documents add constraint order_documents_source_check
  check (source in ('camera', 'gallery', 'scanner'));
alter table public.order_documents
  add column seal_purpose text check (seal_purpose in ('일반용', '자동차공매용', 'none'));

-- 3. 관제가 아니면 불인정 사유·AI 풀림을 남길 수 없다 (다시 찍으면 새 사진 기준으로) (0026 정의 + 풀림)
create or replace function public.order_photos_reset() returns trigger
language plpgsql set search_path = public as $$
begin
  if not public.is_staff() then
    new.rejected_reason := null;
    new.ai_cleared_by := null;
    new.ai_cleared_at := null;
  end if;
  return new;
end $$;

-- 4. 풀리지 않은 AI 경고 사진도 빠진 것으로 (0026 정의 + 조건 하나)
create or replace function public.missing_photos(p_order_id uuid, p_phase text) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  v_out text[];
begin
  if auth.uid() is not null and not public.can_read_order(p_order_id) then
    raise exception 'FORBIDDEN';
  end if;
  select coalesce(array_agg(s order by ord), '{}') into v_out
  from unnest(array['front', 'back', 'left', 'right', 'dashboard', 'key']) with ordinality as t(s, ord)
  where not exists (
    select 1 from public.order_photos p
    join storage.objects so on so.bucket_id = 'order-photos' and so.name = p.path
    where p.order_id = p_order_id and p.phase = p_phase and p.slot = t.s and p.rejected_reason is null
      and (p.ai_warning is null or p.ai_cleared_at is not null)
  );
  return v_out;
end $$;

-- 5. 관제: AI 경고 풀기 (AI가 틀렸을 때 기사님이 현장에서 멈추지 않게)
create function public.clear_ai_warning(p_photo_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p public.order_photos;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  select * into p from public.order_photos where id = p_photo_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p.ai_warning is null or p.ai_cleared_at is not null then raise exception 'INVALID_TRANSITION'; end if;
  update public.order_photos set ai_cleared_by = auth.uid(), ai_cleared_at = now() where id = p_photo_id;
  insert into public.order_events(order_id, actor_id, type, data)
  values (p.order_id, auth.uid(), 'ai_clear', jsonb_build_object('phase', p.phase, 'slot', p.slot, 'warning', p.ai_warning));
end $$;
revoke execute on function public.clear_ai_warning(uuid) from public, anon;

-- 6. 관제판이 AI 경고 사진을 바로 알도록 실시간 발행 (RLS를 따름).
--    로그인 전(anon) 구독자 검사가 오류 나면 전달이 멈추니 규칙을 로그인한 사람에게만 (order_documents와 같게)
alter policy order_photos_select on public.order_photos to authenticated;
alter policy order_photos_write on public.order_photos to authenticated;
alter publication supabase_realtime add table public.order_photos;

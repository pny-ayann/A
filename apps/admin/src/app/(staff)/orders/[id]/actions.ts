'use server';
import { errorMessage, type OrderStatus } from '@takson/shared';
import { revalidatePath } from 'next/cache';
import { changedColumns, changedExtras, CONFLICT_LABEL, validateOrderEdit, type EditForm } from '@/lib/orders/actions';
import { getStaffProfile, serverClient } from '@/lib/supabase/server';

export type Result = { ok: boolean; message: string };
export type Candidate = {
  driver_id: string; name: string | null; phone: string | null;
  distance_km: number | null; active_count: number; conflicts: string[];
  /** 충전금 잔액 (마이너스면 배정 불가) */
  balance: number | null;
};

const LOGIN_NEEDED: Result = { ok: false, message: '로그인이 필요해요.' };

async function staff() {
  return (await getStaffProfile()) ? serverClient() : null;
}

function done(orderId: string, message: string): Result {
  revalidatePath(`/orders/${orderId}`);
  revalidatePath('/orders');
  return { ok: true, message };
}

/**
 * 상태·기사 말고 모든 항목 저장 (일반 update. 이력·감사 기록은 서버 트리거가 남긴다).
 * 바꾼 칸만 보내고, 화면을 연 뒤 다른 사람이 오더를 바꿨으면(updated_at이 다르면) 저장하지 않는다.
 */
export async function saveOrder(orderId: string, initial: EditForm, form: EditForm, loadedUpdatedAt: string): Promise<Result & { updatedAt?: string }> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED;
  const problem = validateOrderEdit(form);
  if (problem) return { ok: false, message: problem };
  const changes = changedColumns(initial, form);
  const extras = changedExtras(initial, form);
  const hasColumns = Object.keys(changes).length > 0;
  if (!hasColumns && !extras.waypoints && !extras.missionIds) return { ok: false, message: '바뀐 내용이 없어요.' };
  let updatedAt = loadedUpdatedAt;
  if (hasColumns) {
    const { data, error } = await supabase.from('orders').update(changes)
      .eq('id', orderId).eq('updated_at', loadedUpdatedAt).select('updated_at');
    if (error) return { ok: false, message: errorMessage(error.message) };
    if (!data?.length) return { ok: false, message: '화면을 연 뒤 다른 사람이 이 오더를 바꿨어요. 새로고침해서 최신 내용을 보고 다시 고쳐 주세요.' };
    updatedAt = data[0]!.updated_at as string;
  }
  if (extras.waypoints || extras.missionIds) {
    // 경유지·미션은 서버 함수 하나로 한꺼번에 바꾼다 (중간에 실패하면 아무것도 안 바뀜)
    const { error } = await supabase.rpc('staff_set_order_extras', {
      p_order_id: orderId, p_waypoints: extras.waypoints, p_mission_ids: extras.missionIds,
    });
    if (error) return { ok: false, message: `경유지·미션을 저장하지 못했어요. ${errorMessage(error.message)}` };
  }
  return { ...done(orderId, '저장했어요.'), updatedAt };
}

export async function loadCandidates(orderId: string): Promise<{ ok: true; list: Candidate[] } | { ok: false; message: string }> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED as { ok: false; message: string };
  const { data, error } = await supabase.rpc('staff_driver_candidates', { p_order_id: orderId });
  if (error) return { ok: false, message: errorMessage(error.message) };
  const list = (data ?? []) as Omit<Candidate, 'balance'>[];
  const balances = await Promise.all(list.map(c => supabase.rpc('wallet_summary', { p_driver: c.driver_id })
    .then(r => (((r.data ?? []) as { balance: number }[])[0]?.balance ?? null))));
  return { ok: true, list: list.map((c, i) => ({ ...c, balance: balances[i] ?? null })) };
}

export async function assignDriver(orderId: string, driverId: string): Promise<Result> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED;
  const { data, error } = await supabase.rpc('staff_assign', { p_order_id: orderId, p_driver_id: driverId });
  if (error) return { ok: false, message: errorMessage(error.message) };
  const warnings = ((data ?? []) as string[]).map(w => CONFLICT_LABEL[w] ?? w);
  return done(orderId, warnings.length ? `배차했어요. (주의: ${warnings.join(', ')})` : '배차했어요.');
}

export async function unassignOrder(orderId: string, reason: string): Promise<Result> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED;
  if (!reason.trim()) return { ok: false, message: errorMessage('REASON_REQUIRED') };
  const { error } = await supabase.rpc('staff_unassign', { p_order_id: orderId, p_reason: reason.trim() });
  if (error) return { ok: false, message: errorMessage(error.message) };
  return done(orderId, '기사에게서 회수했어요. 다시 접수 상태예요.');
}

export async function setOrderStatus(orderId: string, status: OrderStatus, reason: string): Promise<Result> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED;
  const { error } = await supabase.rpc('staff_set_status', {
    p_order_id: orderId, p_status: status, p_reason: reason.trim() || null,
  });
  if (error) return { ok: false, message: errorMessage(error.message) };
  return done(orderId, '상태를 바꿨어요.');
}

/** 서류 인정/불인정 (불인정이면 이유 필수, 기사에게 알림) */
export async function reviewDocument(orderId: string, docId: string, ok: boolean, reason: string, takenAt: string): Promise<Result> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED;
  // takenAt: 화면에 보인 서류. 그 사이 기사님이 다시 찍었으면 서버가 DOC_CHANGED로 거절
  const { error } = await supabase.rpc('review_document', { p_doc_id: docId, p_ok: ok, p_reason: reason.trim() || null, p_taken_at: takenAt });
  if (error) return { ok: false, message: errorMessage(error.message) };
  return done(orderId, ok ? '인정했어요.' : '불인정했어요. 기사님께 알렸어요.');
}

/** 차량 사진 불인정 (다시 찍을 수 있는 동안만) */
/** 휴대폰 AI 경고가 틀렸을 때 그 사진 칸을 통과시킨다 */
export async function clearAiWarning(orderId: string, photoId: string): Promise<Result> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED;
  const { error } = await supabase.rpc('clear_ai_warning', { p_photo_id: photoId });
  if (error) return { ok: false, message: error.message.includes('INVALID_TRANSITION') ? '이미 풀렸거나 경고가 없는 사진이에요.' : errorMessage(error.message) };
  return done(orderId, 'AI 경고를 풀었어요.');
}

export async function rejectPhoto(orderId: string, photoId: string, reason: string): Promise<Result> {
  const supabase = await staff();
  if (!supabase) return LOGIN_NEEDED;
  const { error } = await supabase.rpc('reject_photo', { p_photo_id: photoId, p_reason: reason.trim() || null });
  if (error) return { ok: false, message: errorMessage(error.message) };
  return done(orderId, '불인정했어요. 기사님께 알렸어요.');
}

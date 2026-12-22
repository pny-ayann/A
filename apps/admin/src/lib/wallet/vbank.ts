'use server';
import { errorMessage } from '@takson/shared';
import { revalidatePath } from 'next/cache';
import { NOT_ADMIN, requireAdmin, requireSettle, type ActionResult } from '@/lib/admin/guard';
import { parseWon } from './parse';

const text = (form: FormData, k: string) => String(form.get(k) ?? '').trim();
const fail = (m: string): ActionResult => ({ ok: false, message: errorMessage(m) });

/** 가상계좌 등록: owner = 'd:<기사id>' 또는 'c:<업체id>' (정산 등급) */
export async function addVirtualAccount(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireSettle();
  if (!ctx) return NOT_ADMIN;
  const [kind, id] = text(form, 'owner').split(':');
  const bank = text(form, 'bank');
  const no = text(form, 'account_no');
  if (!id || (kind !== 'd' && kind !== 'c')) return { ok: false, message: '기사나 업체를 골라 주세요.' };
  if (!bank || !no) return { ok: false, message: '은행과 계좌번호를 넣어 주세요.' };
  const { error } = await ctx.supabase.from('virtual_accounts').insert({
    account_no: no, bank, driver_id: kind === 'd' ? id : null, company_id: kind === 'c' ? id : null,
  });
  if (error) return fail(error.code === '23505' ? '이미 등록된 계좌번호예요.' : error.message);
  revalidatePath('/admin/vbank');
  return { ok: true, message: '계좌를 등록했어요.' };
}

export async function removeVirtualAccount(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireSettle();
  if (!ctx) return NOT_ADMIN;
  const { error } = await ctx.supabase.from('virtual_accounts').delete().eq('account_no', text(form, 'account_no'));
  if (error) return fail(error.message);
  revalidatePath('/admin/vbank');
  return { ok: true, message: '계좌를 지웠어요.' };
}

/** 시험용 가짜 입금 (실제 은행 연결 때 지운다) */
export async function fakeDeposit(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireSettle();
  if (!ctx) return NOT_ADMIN;
  const amount = parseWon(text(form, 'amount'));
  if (amount === null || amount < 1) return { ok: false, message: '금액을 1원 이상 숫자로 넣어 주세요.' };
  const { data, error } = await ctx.supabase.rpc('vbank_fake_deposit', {
    p_account: text(form, 'account_no'), p_amount: amount, p_depositor: text(form, 'depositor') || null,
  });
  if (error) return fail(error.message);
  revalidatePath('/admin/vbank');
  const r = (data as { result: string; note: string | null } | null)?.result;
  const msg = r === 'topup' ? '충전금에 반영했어요.' : r === 'company_paid' ? '정산 입금 체크를 했어요.' : '확인 필요로 남겼어요.';
  return { ok: true, message: `가짜 입금: ${msg}` };
}

/** 출금 자동 송금 설정 (관리자) */
export async function saveAutoPayout(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!ctx) return NOT_ADMIN;
  const limit = parseWon(text(form, 'limit'));
  const hours = Number(text(form, 'hours'));
  if (limit === null || limit < 0) return { ok: false, message: '하루 한도를 0원 이상으로 넣어 주세요.' };
  if (!Number.isInteger(hours) || hours < 0 || hours > 720) return { ok: false, message: '보류 시간은 0~720시간으로 넣어 주세요.' };
  const r = await ctx.supabase.from('settings').update({
    auto_payout_enabled: form.get('enabled') === 'on', auto_payout_daily_limit: limit, auto_payout_hold_hours: hours,
  }).eq('id', 1).select('id');
  if (r.error || !r.data?.length) return { ok: false, message: '저장하지 못했어요.' };
  revalidatePath('/admin/withdrawals');
  return { ok: true, message: '자동 송금 설정을 저장했어요.' };
}

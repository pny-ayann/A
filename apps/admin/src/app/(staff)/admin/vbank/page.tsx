import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/ActionForm';
import { inputCls } from '@/components/inputCls';
import { canSettle } from '@/lib/auth/gate';
import { getStaffProfile, serverClient } from '@/lib/supabase/server';
import { kst, won } from '@/lib/wallet/format';
import { addVirtualAccount, fakeDeposit, removeVirtualAccount } from '@/lib/wallet/vbank';

type Account = { account_no: string; bank: string; driver_id: string | null; company_id: string | null };
type Deposit = {
  id: string; tx_id: string; account_no: string; amount: number; depositor: string | null; deposited_at: string;
  result: 'topup' | 'company_paid' | 'needs_review'; note: string | null; company_month: string | null;
};
const RESULT = { topup: '충전금 반영', company_paid: '정산 입금 체크', needs_review: '확인 필요' } as const;

/** 가상계좌: 기사·업체 계좌 등록, 입금 기록, 시험용 가짜 입금 (정산 등급) */
export default async function VbankPage() {
  const me = await getStaffProfile();
  if (!canSettle(me?.staff_level)) redirect('/orders');
  const supabase = await serverClient();
  const [accs, deps, drivers, companies] = await Promise.all([
    supabase.from('virtual_accounts').select('account_no, bank, driver_id, company_id').order('created_at'),
    supabase.from('vbank_deposits').select('id, tx_id, account_no, amount, depositor, deposited_at, result, note, company_month')
      .order('created_at', { ascending: false }).limit(200),
    supabase.from('profiles').select('id, name, login_id').eq('role', 'driver').neq('driver_status', 'pending').order('name'),
    supabase.from('companies').select('id, name').order('name'),
  ]);
  const driverName = new Map((drivers.data ?? []).map(d => [d.id as string, (d.name as string | null) ?? (d.login_id as string)]));
  const companyName = new Map((companies.data ?? []).map(c => [c.id as string, c.name as string]));
  const accounts = (accs.data ?? []) as Account[];
  const ownerOf = (a: Account | undefined) =>
    !a ? '모르는 계좌' : a.driver_id ? `기사 ${driverName.get(a.driver_id) ?? ''}` : `업체 ${companyName.get(a.company_id!) ?? ''}`;
  const byNo = new Map(accounts.map(a => [a.account_no, a]));
  const deposits = (deps.data ?? []) as Deposit[];

  return (
    <div className="max-w-5xl space-y-6">
      <h1 className="text-xl font-black">가상계좌</h1>
      <p className="text-sm text-slate-600">
        기사 계좌로 들어온 돈은 충전금에 바로 더해지고, 업체 계좌로 들어온 돈은 가장 오래된 미입금 달 청구금액과 같으면 입금 체크돼요.
        다르면 &lsquo;확인 필요&rsquo;로 남아요. 지금은 은행과 연결 전이라 아래 가짜 입금으로만 시험할 수 있어요.
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-black">계좌 등록</h2>
        <ActionForm action={addVirtualAccount} submit="등록">
          <select name="owner" aria-label="기사 또는 업체" required className={inputCls} defaultValue="">
            <option value="" disabled>기사·업체 고르기</option>
            <optgroup label="기사">
              {[...driverName].map(([id, n]) => <option key={id} value={`d:${id}`}>{n}</option>)}
            </optgroup>
            <optgroup label="업체">
              {[...companyName].map(([id, n]) => <option key={id} value={`c:${id}`}>{n}</option>)}
            </optgroup>
          </select>
          <input name="bank" placeholder="은행" aria-label="은행" required className={`${inputCls} w-24`} />
          <input name="account_no" placeholder="가상계좌 번호" aria-label="가상계좌 번호" required className={`${inputCls} w-48`} />
        </ActionForm>
        {accounts.length === 0
          ? <p className="text-sm text-slate-500">아직 등록한 계좌가 없어요.</p>
          : (
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left"><th className="py-1">주인</th><th>은행</th><th>계좌번호</th><th /></tr></thead>
              <tbody>
                {accounts.map(a => (
                  <tr key={a.account_no} className="border-b">
                    <td className="py-1">{ownerOf(a)}</td><td>{a.bank}</td><td>{a.account_no}</td>
                    <td className="text-right">
                      <ActionForm action={removeVirtualAccount} submit="지우기">
                        <input type="hidden" name="account_no" value={a.account_no} />
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      <section className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3">
        <h2 className="text-lg font-black">가짜 입금 (시험용)</h2>
        <ActionForm action={fakeDeposit} submit="가짜 입금 보내기">
          <select name="account_no" aria-label="입금할 계좌" required className={inputCls} defaultValue="">
            <option value="" disabled>계좌 고르기</option>
            {accounts.map(a => <option key={a.account_no} value={a.account_no}>{ownerOf(a)} · {a.account_no}</option>)}
          </select>
          <input name="amount" placeholder="금액 (원)" aria-label="입금 금액" required className={`${inputCls} w-32 text-right`} />
          <input name="depositor" placeholder="입금자 (선택)" aria-label="입금자" className={`${inputCls} w-28`} />
        </ActionForm>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-black">입금 기록</h2>
        {deps.error && <p className="text-sm text-red-600">입금 기록을 불러오지 못했어요.</p>}
        {!deps.error && deposits.length === 0 && <p className="text-sm text-slate-500">아직 입금이 없어요.</p>}
        {deposits.length > 0 && (
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left"><th className="py-1">입금 시각</th><th>계좌 주인</th><th>입금자</th><th className="text-right">금액</th><th>처리</th></tr></thead>
            <tbody>
              {deposits.map(d => (
                <tr key={d.id} className="border-b">
                  <td className="py-1 whitespace-nowrap">{kst(d.deposited_at)}{d.tx_id.startsWith('TEST-') ? ' (시험)' : ''}</td>
                  <td>{ownerOf(byNo.get(d.account_no))}</td>
                  <td>{d.depositor ?? ''}</td>
                  <td className="text-right">{won(d.amount)}</td>
                  <td className={d.result === 'needs_review' ? 'text-red-600' : 'text-green-700'}>
                    {RESULT[d.result]}{d.company_month ? ` · ${d.company_month.slice(0, 7)}` : ''}{d.note ? ` · ${d.note}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

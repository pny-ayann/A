import { as, createWorld, expectError, seedOrder } from './helpers/db';

let w: Awaited<ReturnType<typeof createWorld>>;
beforeEach(async () => {
  w = await createWorld();
  await w.db.query(`update settings set settlement_start_at = '2026-01-01T00:00:00Z'`);
  await w.db.query(`insert into push_tokens(user_id, token) values ($1, 'T_d')`, [w.d]);
  await w.db.query(`insert into virtual_accounts(account_no, bank, driver_id) values ('V-D', '우리', $1)`, [w.d]);
  await w.db.query(`insert into virtual_accounts(account_no, bank, company_id) values ('V-A', '우리', $1)`, [w.A]);
});

type Dep = { result: string; note: string | null; company_month: string | null; amount: number };
// 서버(웹훅)가 부르는 함수: 테스트에선 postgres로 바로 부른다
const deposit = async (tx: string, acc: string, amount: number) =>
  (await w.db.query<Dep>(`select result, note, company_month::text, amount from vbank_apply($1, $2, $3, '입금자', now())`,
    [tx, acc, amount])).rows[0]!;
const topups = async () =>
  (await w.db.query<{ amount: number; kind: string; label: string }>(
    `select amount, kind, label from wallet_entries where driver_id = $1 and kind = 'topup'`, [w.d])).rows;
const pushes = async () =>
  (await w.db.query<{ body: { title: string; body: string }[] }>('select body from net.http_requests_log order by id')).rows.flatMap(r => r.body);
const paid = async () =>
  (await w.db.query<{ month: string; amount: number; checked_by: string | null }>(
    `select month::text, amount, checked_by from company_payments where company_id = $1 order by month`, [w.A])).rows;
const done = (fare: number, at: string) =>
  seedOrder(w.db, w.A, { status: 'completed', completed_at: at, payment_method: 'postpaid', fare });

test('기사 계좌 입금 → 충전금 + "얼마 충전됐어요" 푸시', async () => {
  expect(await deposit('t1', 'V-D', 50000)).toMatchObject({ result: 'topup' });
  expect(await topups()).toEqual([{ amount: 50000, kind: 'topup', label: '가상계좌 입금' }]);
  expect(await pushes()).toEqual([expect.objectContaining({ title: '충전 완료', body: '50,000원 충전됐어요' })]);
});

test('같은 알림이 두 번 와도 한 번만 반영', async () => {
  await deposit('t1', 'V-D', 50000);
  expect(await deposit('t1', 'V-D', 50000)).toMatchObject({ result: 'topup' });
  expect(await topups()).toHaveLength(1);
});

test('모르는 계좌는 반영 없이 확인 필요', async () => {
  expect(await deposit('t1', 'V-X', 50000)).toMatchObject({ result: 'needs_review', note: '등록 안 된 계좌' });
  expect(await topups()).toEqual([]);
});

test('업체: 가장 오래된 미체크 달 금액과 같으면 자동 체크', async () => {
  await done(100000, '2026-10-10T03:00:00Z'); // 10월 110,000
  await done(200000, '2026-11-10T03:00:00Z'); // 11월 220,000
  expect(await deposit('t1', 'V-A', 110000)).toMatchObject({ result: 'company_paid', company_month: '2026-10-01' });
  expect(await deposit('t2', 'V-A', 220000)).toMatchObject({ result: 'company_paid', company_month: '2026-11-01' });
  expect(await paid()).toEqual([
    { month: '2026-10-01', amount: 110000, checked_by: null },
    { month: '2026-11-01', amount: 220000, checked_by: null },
  ]);
});

test('업체: 금액이 다르면 체크하지 않고 확인 필요', async () => {
  await done(100000, '2026-10-10T03:00:00Z');
  expect(await deposit('t1', 'V-A', 50000)).toMatchObject({ result: 'needs_review', company_month: '2026-10-01' });
  expect(await paid()).toEqual([]);
});

test('업체: 이번 달은 보지 않는다', async () => {
  await done(100000, new Date().toISOString());
  expect(await deposit('t1', 'V-A', 110000)).toMatchObject({ result: 'needs_review', company_month: null });
});

test('가짜 입금은 정산 등급만, TEST- 번호', async () => {
  await expectError(as(w.db, w.op, tx => tx.query(`select vbank_fake_deposit('V-D', 1000, '시험')`)), 'FORBIDDEN');
  await as(w.db, w.admin, tx => tx.query(`select vbank_fake_deposit('V-D', 1000, '시험')`));
  const r = (await w.db.query<{ tx_id: string }>('select tx_id from vbank_deposits')).rows[0]!;
  expect(r.tx_id.startsWith('TEST-')).toBe(true);
  await expectError(as(w.db, w.admin, tx => tx.query(`select vbank_apply('x', 'V-D', 1, null, now())`)), 'permission denied');
});

test('계좌·입금 기록은 기사가 못 본다', async () => {
  await deposit('t1', 'V-D', 1000);
  const r = await as(w.db, w.d, tx => tx.query('select * from vbank_deposits'));
  expect(r.rows).toEqual([]);
});

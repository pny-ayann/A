import { as, createWorld, expectError } from './helpers/db';

let w: Awaited<ReturnType<typeof createWorld>>;
beforeEach(async () => {
  w = await createWorld();
  await w.db.query(`update settings set settlement_start_at = '2026-01-01T00:00:00Z', auto_payout_enabled = true`);
  await w.db.query(`insert into push_tokens(user_id, token) values ($1, 'T_d')`, [w.d]);
  await as(w.db, w.admin, tx => tx.query(`select admin_wallet_entry($1, 'topup', 3000000, null)`, [w.d]));
  // 계좌는 이틀 전에 등록한 것으로
  await w.db.query(`insert into bank_accounts(driver_id, bank, number, holder, updated_at) values ($1, '국민', '123', '김기사', now() - interval '2 days')`, [w.d]);
});

type Req = { id: string; status: string; method: string; memo: string | null; fail_reason: string | null; external_ref: string | null };
const request = async (amount: number) =>
  (await as(w.db, w.d, tx => tx.query<{ id: string }>('select request_withdrawal($1) as id', [amount]))).rows[0]!.id;
const claim = async (id: string) =>
  (await w.db.query<{ id: string | null }>('select (claim_auto_withdrawal($1)).id', [id])).rows[0]!.id;
const finish = (id: string, ok: boolean, ref: string | null, reason: string | null) =>
  w.db.query('select finish_auto_withdrawal($1, $2, $3, $4)', [id, ok, ref, reason]);
const row = async (id: string) =>
  (await w.db.query<Req>('select id, status, method, memo, fail_reason, external_ref from withdrawal_requests where id = $1', [id])).rows[0]!;
const balance = async () =>
  (await as(w.db, w.d, tx => tx.query<{ balance: number }>('select balance from wallet_summary($1)', [w.d]))).rows[0]!.balance;
const pushes = async () =>
  (await w.db.query<{ body: { title: string; body: string }[] }>('select body from net.http_requests_log order by id')).rows.flatMap(r => r.body);

test('조건을 통과하면 보내는 중 → 성공하면 완료 + "얼마 출금했어요"', async () => {
  const id = await request(50000);
  expect(await claim(id)).toBe(id);
  expect(await row(id)).toMatchObject({ status: 'sending', method: 'auto' });
  await finish(id, true, 'BANK-1', null);
  expect(await row(id)).toMatchObject({ status: 'paid', external_ref: 'BANK-1' });
  expect(await pushes()).toContainEqual(expect.objectContaining({ title: '출금 완료', body: '50,000원 출금했어요' }));
});

test('송금 실패 → 충전금 되돌림 + 실패 알림', async () => {
  const id = await request(50000);
  await claim(id);
  await finish(id, false, null, '계좌번호 오류');
  expect(await row(id)).toMatchObject({ status: 'rejected', fail_reason: '계좌번호 오류' });
  expect(await balance()).toBe(3000000);
  expect(await pushes()).toContainEqual(expect.objectContaining({ title: '출금 실패', body: '50,000원 출금 실패 · 계좌번호 오류' }));
});

test('두 번 잡을 수 없고, 보내는 중엔 관제가 처리 못 함', async () => {
  const id = await request(50000);
  await claim(id);
  expect(await claim(id)).toBeNull();
  await expectError(as(w.db, w.admin, tx => tx.query(`select process_withdrawal($1, 'paid', null)`, [id])), 'ALREADY_PROCESSED');
  await finish(id, true, 'R', null);
  await expectError(finish(id, true, 'R', null), 'NOT_SENDING');
});

test('자동 송금이 꺼져 있으면 관제 승인 대기', async () => {
  await w.db.query('update settings set auto_payout_enabled = false');
  const id = await request(50000);
  expect(await claim(id)).toBeNull();
  expect(await row(id)).toMatchObject({ status: 'requested', memo: '자동 송금 보류: 꺼짐' });
});

test('하루 한도를 넘으면 승인 대기', async () => {
  const a = await request(800000);
  expect(await claim(a)).toBe(a);
  const b = await request(300000);
  expect(await claim(b)).toBeNull();
  expect(await row(b)).toMatchObject({ status: 'requested', memo: '자동 송금 보류: 하루 한도' });
});

test('계좌를 바꾼 지 24시간 안이면 승인 대기', async () => {
  await as(w.db, w.d, tx => tx.query(`update bank_accounts set number = '999' where driver_id = $1`, [w.d]));
  const id = await request(50000);
  expect(await claim(id)).toBeNull();
  expect(await row(id)).toMatchObject({ memo: '자동 송금 보류: 계좌 변경 직후' });
});

test('관제 수동 처리 알림도 "얼마 출금했어요"', async () => {
  const id = await request(4000);
  await as(w.db, w.admin, tx => tx.query(`select process_withdrawal($1, 'paid', null)`, [id]));
  expect(await pushes()).toContainEqual(expect.objectContaining({ title: '출금 완료', body: '4,000원 출금했어요' }));
});

test('잡기·끝내기는 서버(service_role)만', async () => {
  const id = await request(50000);
  await expectError(as(w.db, w.d, tx => tx.query('select claim_auto_withdrawal($1)', [id])), 'permission denied');
  await expectError(as(w.db, w.admin, tx => tx.query('select finish_auto_withdrawal($1, true, null, null)', [id])), 'permission denied');
});

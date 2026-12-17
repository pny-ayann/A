import { as, createWorld, expectError, seedOrder } from './helpers/db';

// 정산 검토에서 미뤄 둔 것 (M1·M2) 막기 (0035)
let w: Awaited<ReturnType<typeof createWorld>>;
beforeEach(async () => {
  w = await createWorld();
  await w.db.query(`update settings set settlement_start_at = '2026-01-01T00:00:00Z'`);
});

const summary = async (driver: string, at: string) =>
  (await as(w.db, driver, tx => tx.query<{ balance: number; withdrawable: number }>(
    'select balance, withdrawable from wallet_summary($1, $2)', [driver, at]))).rows[0];
const complete = (o: string, at: string) =>
  w.db.query(`update orders set status = 'completed', completed_at = $2 where id = $1`, [o, at]);

test('M1: 한 오더의 마이너스 줄이 다른 오더의 묶인 돈을 먼저 풀지 않는다', async () => {
  await w.db.query(`insert into wallet_entries(driver_id, amount, kind, label, effective_at)
                    values ($1, 50000, 'opening', '시작', '2026-01-02')`, [w.d]);
  const a = await seedOrder(w.db, w.A, { status: 'driving', driver_id: w.d, fare: 30000, payment_method: 'postpaid' });
  const b = await seedOrder(w.db, w.A, { status: 'driving', driver_id: w.d, fare: 30000, payment_method: 'postpaid' });
  await complete(a, '2026-11-19T21:00:00+09:00');
  await complete(b, '2026-11-19T21:00:00+09:00');
  await w.db.query(`update orders set payment_method = 'cash' where id = $1`, [a]); // 후불 → 현금: 수수료 6,000원 빚
  // b의 24,000원은 다음 날 12시까지 묶여 있어야 한다 → 50,000 − 6,000 = 44,000만 출금 가능
  expect(await summary(w.d, '2026-11-20T11:00:00+09:00')).toEqual({ balance: 68000, withdrawable: 44000 });
  expect(await summary(w.d, '2026-11-20T12:00:00+09:00')).toEqual({ balance: 68000, withdrawable: 68000 });
});

test('M2: 관제는 완료 시각을 직접 못 바꾼다', async () => {
  const o = await seedOrder(w.db, w.A, { status: 'driving', driver_id: w.d, fare: 30000, payment_method: 'postpaid' });
  await complete(o, '2026-11-19T21:00:00+09:00');
  await expectError(as(w.db, w.admin, tx => tx.query(
    `update orders set completed_at = '2026-11-25T00:00:00Z' where id = $1`, [o])), 'FORBIDDEN');
});

test('M2: 관리자도 정산 시작 시각을 직접 못 바꾼다', async () => {
  await expectError(as(w.db, w.admin, tx => tx.query(
    'update settings set settlement_start_at = null where id = 1')), 'FORBIDDEN');
});

test('M2: 관리자는 다른 설정은 그대로 바꿀 수 있다', async () => {
  await as(w.db, w.admin, tx => tx.query('update settings set default_commission_rate = 25 where id = 1'));
  expect((await w.db.query<{ r: string }>('select default_commission_rate::text as r from settings')).rows[0]!.r).toBe('25.00');
});

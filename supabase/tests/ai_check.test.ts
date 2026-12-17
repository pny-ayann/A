import { as, createWorld, expectError, seedOrder, seedPhotos } from './helpers/db';

// 휴대폰 AI 경고 사진은 관제가 풀기 전엔 없는 사진 (0034)
let w: Awaited<ReturnType<typeof createWorld>>;
beforeEach(async () => { w = await createWorld(); });

const missing = async (o: string) =>
  (await w.db.query<{ m: string[] }>(`select missing_photos($1, 'pickup') m`, [o])).rows[0]!.m;
const frontId = async (o: string) =>
  (await w.db.query<{ id: string }>(`select id from order_photos where order_id=$1 and phase='pickup' and slot='front'`, [o])).rows[0]!.id;
const ready = async () => {
  const o = await seedOrder(w.db, w.A, { status: 'arrived_pickup', driver_id: w.d });
  await seedPhotos(w.db, o, 'pickup');
  await w.db.query(`update order_photos set ai_warning='car_cut' where order_id=$1 and slot='front'`, [o]);
  return o;
};
const clear = (user: string, id: string) => as(w.db, user, tx => tx.query('select clear_ai_warning($1)', [id]));

test('AI 경고 사진은 없는 사진으로 쳐서 운행 시작이 막힌다', async () => {
  const o = await ready();
  expect(await missing(o)).toEqual(['front']);
  await expectError(as(w.db, w.d, tx => tx.query('select advance_order($1)', [o])), 'PHOTOS_REQUIRED');
});

test('관제가 풀면 통과, 이력이 남는다', async () => {
  const o = await ready();
  await clear(w.op, await frontId(o));
  expect(await missing(o)).toEqual([]);
  const e = await w.db.query<{ data: unknown }>(`select data from order_events where order_id=$1 and type='ai_clear'`, [o]);
  expect(e.rows.map(x => x.data)).toEqual([{ phase: 'pickup', slot: 'front', warning: 'car_cut' }]);
});

test('기사가 다시 올리면 풀림 표시가 지워진다', async () => {
  const o = await ready();
  await clear(w.op, await frontId(o));
  await as(w.db, w.d, tx => tx.query(
    `insert into order_photos(order_id, phase, slot, path, ai_warning) values ($1, 'pickup', 'front', $2, 'car_cut')
     on conflict (order_id, phase, slot) do update set path = excluded.path, ai_warning = excluded.ai_warning`,
    [o, `${o}/pickup/front.jpg`]));
  const r = await w.db.query<{ at: string | null; by: string | null }>(
    `select ai_cleared_at at, ai_cleared_by by from order_photos where id=$1`, [await frontId(o)]);
  expect(r.rows[0]).toEqual({ at: null, by: null });
  expect(await missing(o)).toEqual(['front']);
});

test('기사는 스스로 풀 수 없다', async () => {
  const o = await ready();
  await as(w.db, w.d, tx => tx.query(`update order_photos set ai_cleared_at = now() where order_id=$1 and slot='front'`, [o]));
  expect(await missing(o)).toEqual(['front']);
  await expectError(clear(w.d, await frontId(o)), 'FORBIDDEN');
});

test('경고 없는 사진은 풀 것이 없다', async () => {
  const o = await ready();
  const back = (await w.db.query<{ id: string }>(`select id from order_photos where order_id=$1 and slot='back'`, [o])).rows[0]!.id;
  await expectError(clear(w.op, back), 'INVALID_TRANSITION');
});

test('이상한 값은 거절, 스캔 서류는 저장', async () => {
  const o = await ready();
  await expect(w.db.query(`update order_photos set ai_warning='blurry' where order_id=$1 and slot='back'`, [o])).rejects.toThrow();
  await expect(w.db.query(`insert into order_documents(order_id, slot, path, seal_purpose) values ($1, 'seal', 'x.jpg', '매도용')`, [o]))
    .rejects.toThrow();
  await w.db.query(`insert into order_documents(order_id, slot, path, source, seal_purpose) values ($1, 'registration', 'r.jpg', 'scanner', '일반용')`, [o]);
});

import { as, createWorld, expectError, seedCapital, seedOrder } from './helpers/db';

let w: Awaited<ReturnType<typeof createWorld>>;
beforeEach(async () => { w = await createWorld(); });

const addEx = async (company: string, seq: number, title: string) =>
  (await w.db.query<{ id: string }>('insert into company_examples(company_id, seq, title, path) values ($1, $2, $3, $4) returning id',
    [company, seq, title, `company-examples/${company}/${seq}.jpg`])).rows[0]!.id;
const required = async (order: string) =>
  (await w.db.query<{ s: string[] }>('select required_doc_slots($1) s', [order])).rows[0]!.s;

test('업체 서류 예시도 서류탁송의 필수 칸이 된다 (캐피탈 서류 다음, 순서대로)', async () => {
  const cap = await seedCapital(w.db);
  const b = await addEx(w.A, 2, '비사업용차량 확인서');
  const a = await addEx(w.A, 1, '개인정보 활용 동의서');
  await addEx(w.B, 1, '다른 업체 서류');
  const o = await seedOrder(w.db, w.A, { kind: 'docs', capital_company_id: cap.companyId, status: 'arrived_pickup', driver_id: w.d });
  expect(await required(o)).toEqual(['registration', 'seal', ...cap.exampleIds, a, b]);
  const l = await w.db.query<{ l: string }>('select doc_slot_label($1) l', [a]);
  expect(l.rows[0]!.l).toBe('개인정보 활용 동의서');
});

test('일반탁송에는 업체 서류 칸이 없다', async () => {
  await addEx(w.A, 1, '개인정보 활용 동의서');
  const o = await seedOrder(w.db, w.A, { kind: 'takson', status: 'arrived_pickup', driver_id: w.d });
  expect(await required(o)).toEqual([]);
});

test('업체 서류 예시는 관리자만 올리고, 기사는 읽기만 한다', async () => {
  const put = (user: string) => as(w.db, user, tx => tx.query(
    'insert into company_examples(company_id, seq, title, path) values ($1, 1, $2, $3)', [w.A, 'x', `company-examples/${w.A}/x.jpg`]));
  await expectError(put(w.d), 'row-level security');
  await put(w.admin);
  const r = await as(w.db, w.d, tx => tx.query('select title from company_examples'));
  expect(r.rows).toEqual([{ title: 'x' }]);
});

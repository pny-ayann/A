import { as, createWorld, expectError, seedCapital } from './helpers/db';

let w: Awaited<ReturnType<typeof createWorld>>;
beforeEach(async () => { w = await createWorld(); });

const add = (user: string, companyId: string) =>
  as(w.db, user, tx => tx.query('insert into capital_forms(company_id, seq, title, path) values ($1, 1, $2, $3)',
    [companyId, '양식1', `forms/${companyId}/1.jpg`]));

test('관리자만 빈 양식을 올리고, 기사는 읽기만 한다', async () => {
  const { companyId } = await seedCapital(w.db);
  await expectError(add(w.d, companyId), 'row-level security');
  await add(w.admin, companyId);
  const r = await as(w.db, w.d, tx => tx.query('select title from capital_forms where company_id=$1', [companyId]));
  expect(r.rows).toEqual([{ title: '양식1' }]);
});

test('회사를 지우면 빈 양식 줄도 지워진다', async () => {
  const { companyId } = await seedCapital(w.db);
  await add(w.admin, companyId);
  await w.db.query('delete from capital_companies where id=$1', [companyId]);
  expect((await w.db.query('select count(*)::int n from capital_forms')).rows[0]).toEqual({ n: 0 });
});

test('업체 빈 양식도 관리자만 올리고, 기사는 읽기만 한다', async () => {
  const put = (user: string) => as(w.db, user, tx => tx.query(
    'insert into company_forms(company_id, seq, title, path) values ($1, 1, $2, $3)', [w.A, '업체1', `company-forms/${w.A}/1.jpg`]));
  await expectError(put(w.d), 'row-level security');
  await put(w.admin);
  const r = await as(w.db, w.d, tx => tx.query('select title from company_forms where company_id=$1', [w.A]));
  expect(r.rows).toEqual([{ title: '업체1' }]);
});

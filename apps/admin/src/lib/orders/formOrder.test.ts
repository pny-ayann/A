import { renumberPlan } from './formOrder';

test('순서대로 1번부터 번호와 이름(양식N)을 다시 매기고, 바뀐 줄만 돌려준다', () => {
  const rows = [
    { id: 'a', seq: 1, title: '양식1' },
    { id: 'b', seq: 3, title: 'CamScanner 2023' },
    { id: 'c', seq: 7, title: '양식3' },
  ];
  expect(renumberPlan(rows)).toEqual([
    { id: 'b', seq: 2, title: '양식2' },
    { id: 'c', seq: 3, title: '양식3' },
  ]);
});

test('이미 맞으면 고칠 것이 없다', () => {
  expect(renumberPlan([{ id: 'a', seq: 1, title: '양식1' }])).toEqual([]);
});

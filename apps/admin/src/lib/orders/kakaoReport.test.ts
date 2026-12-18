import { describe, expect, it } from 'vitest';
import { buildReportText, shortArea } from './kakaoReport';

const base = { vehicle: '123하1234', finance: 'rent' as const, contactless: true, hasRegistration: true, hasSeal: false,
  sealType: '인감' as const, sealCount: null, area: '용인' };

describe('buildReportText', () => {
  it('사장님 예시: 렌트·비대면·등록증 있음·인감 없음', () => {
    expect(buildReportText(base)).toBe('[운행보고]\n★123하1234\n렌트차량\n비대면진행건\n인감 x\n\n입고지 : 용인');
  });
  it('할부·대면이면 그 줄을 넘어가고, 서류가 다 있으면 통수를 적는다', () => {
    expect(buildReportText({ ...base, finance: 'installment', contactless: false, hasSeal: true, sealCount: 2 }))
      .toBe('[운행보고]\n★123하1234\n인감2통\n\n입고지 : 용인');
  });
  it('리스·본인서명 1통', () => {
    expect(buildReportText({ ...base, finance: 'lease', contactless: false, hasSeal: true, sealType: '본인서명', sealCount: 1 }))
      .toBe('[운행보고]\n★123하1234\n리스차량\n본인서명1통\n\n입고지 : 용인');
  });
  it('등록증만 없으면 등록증 x 와 인감 통수', () => {
    expect(buildReportText({ ...base, contactless: false, hasRegistration: false, hasSeal: true, sealCount: 2 }))
      .toBe('[운행보고]\n★123하1234\n렌트차량\n등록증 x\n인감2통\n\n입고지 : 용인');
  });
  it('둘 다 없으면 등록증 / 인감 x', () => {
    expect(buildReportText({ ...base, contactless: false, hasRegistration: false }))
      .toBe('[운행보고]\n★123하1234\n렌트차량\n등록증 / 인감 x\n\n입고지 : 용인');
  });
});

describe('shortArea', () => {
  it.each([
    ['경기 용인시 처인구 김량장동 1', '용인'],
    ['경기도 가평군 가평읍 2', '가평'],
    ['대전 서구 둔산동 3', '대전'],
    ['대전광역시 서구 둔산로 4', '대전'],
    ['서울 강남구 역삼동 5', '서울'],
    ['서울특별시 강남구 테헤란로 6', '서울'],
    ['세종특별자치시 한누리대로 7', '세종'],
    ['제주특별자치도 서귀포시 중앙로 8', '서귀포'],
    ['충남 천안시 동남구 9', '천안'],
    ['', ''],
  ])('%s → %s', (addr, want) => expect(shortArea(addr)).toBe(want));
});

import { reportPaths } from './kakaoReport';

describe('reportPaths', () => {
  const p = (slot: string, path: string, rejected: string | null = null) => ({ phase: 'pickup', slot, path, rejected_reason: rejected });
  it('출발 차량 사진은 앞·뒤·왼쪽·오른쪽·계기판·차키 순서, 칸마다 반려 안 된 최신 한 장', () => {
    const photos = [p('back', 'b1'), p('front', 'f1'), p('front', 'f2'), p('key', 'k1'), p('left', 'l1', '흐림'),
      { phase: 'dropoff', slot: 'right', path: 'd1', rejected_reason: null }];
    expect(reportPaths(photos, []).car).toEqual(['f2', 'b1', 'k1']);
  });
  it('서류는 등록증, 인감 먼저, 불인정은 뺀다', () => {
    const docs = [{ slot: 'proxy', path: 'x', status: 'pending' }, { slot: 'seal', path: 's', status: 'approved' },
      { slot: 'registration', path: 'r', status: 'pending' }, { slot: 'other', path: 'o', status: 'rejected' }];
    expect(reportPaths([], docs).docs).toEqual(['r', 's', 'x']);
  });
});

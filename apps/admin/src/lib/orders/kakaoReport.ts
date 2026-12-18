/** 서류탁송 출발 운행보고(카톡 공유) 문구 */
export type Finance = 'rent' | 'lease' | 'installment';
export type SealType = '인감' | '본인서명';

export type ReportInput = {
  vehicle: string;
  finance: Finance;
  contactless: boolean;
  hasRegistration: boolean; // 기사가 올린 등록증 사진이 있는지
  hasSeal: boolean; // 기사가 올린 인감 사진이 있는지
  sealType: SealType;
  sealCount: number | null;
  area: string; // 입고지 (시·군 이름)
};

export function buildReportText(r: ReportInput): string {
  const lines = ['[운행보고]', `★${r.vehicle}`];
  if (r.finance === 'rent') lines.push('렌트차량');
  if (r.finance === 'lease') lines.push('리스차량');
  if (r.contactless) lines.push('비대면진행건');
  if (!r.hasRegistration && !r.hasSeal) lines.push('등록증 / 인감 x');
  else {
    if (!r.hasRegistration) lines.push('등록증 x');
    lines.push(r.hasSeal ? `${r.sealType}${r.sealCount ? `${r.sealCount}통` : ''}` : '인감 x');
  }
  lines.push('', `입고지 : ${r.area}`);
  return lines.join('\n');
}

// 첫 낱말이 특별시·광역시·특별자치시면 그 이름, 아니면(도) 다음 낱말의 시·군 이름
const METRO = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종'];

/** 주소 → 입고지 이름. 예: '경기 용인시 처인구 …' → '용인', '대전광역시 서구 …' → '대전' */
export function shortArea(address: string): string {
  const [first = '', second = ''] = address.trim().split(/\s+/);
  const metro = METRO.find(m => first.startsWith(m));
  if (metro) return metro;
  return second.replace(/(시|군)$/, '');
}

const CAR_ORDER = ['front', 'back', 'left', 'right', 'dashboard', 'key'];
const DOC_FIRST = ['registration', 'seal'];
const docRank = (slot: string) => (DOC_FIRST.includes(slot) ? DOC_FIRST.indexOf(slot) : DOC_FIRST.length);

/** 운행보고에 합칠 사진 경로: 출발 차량 사진(칸마다 반려 안 된 최신)과 불인정 아닌 서류. photos는 올린 순서 */
export function reportPaths(
  photos: { phase: string; slot: string; path: string; rejected_reason: string | null }[],
  docs: { slot: string; path: string; status: string }[],
) {
  const car = CAR_ORDER
    .map(slot => photos.filter(p => p.phase === 'pickup' && p.slot === slot && !p.rejected_reason).at(-1)?.path)
    .filter((x): x is string => !!x);
  const kept = docs.filter(d => d.status !== 'rejected').sort((a, b) => docRank(a.slot) - docRank(b.slot));
  return { car, docs: kept.map(d => d.path) };
}

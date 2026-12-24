'use client';
import { useEffect, useState } from 'react';
import { buildReportText, type Finance, type SealType } from '@/lib/orders/kakaoReport';
import { makeReportLinks } from '@/lib/orders/reportImages';

type KakaoSdk = {
  isInitialized(): boolean;
  init(key: string): void;
  Share: { sendDefault(o: object): void };
};
declare global { interface Window { Kakao?: KakaoSdk } }

let sdkLoading: Promise<KakaoSdk> | null = null;
function loadSdk(): Promise<KakaoSdk> {
  sdkLoading ??= new Promise((resolve, reject) => {
    if (window.Kakao) return resolve(window.Kakao);
    const s = document.createElement('script');
    s.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
    s.onload = () => (window.Kakao ? resolve(window.Kakao) : reject(new Error('sdk')));
    s.onerror = () => { sdkLoading = null; reject(new Error('sdk')); };
    document.head.appendChild(s);
  });
  return sdkLoading;
}

const radio = 'flex items-center gap-1 text-sm';
const FINANCE: [Finance, string][] = [['rent', '렌트'], ['lease', '리스'], ['installment', '할부']];

/** 서류탁송 출발 보고를 카톡 공유 창으로 보낸다. 직원이 단톡방을 고른다 */
export function KakaoReportPanel({ orderId, vehicle, initialArea, hasRegistration, hasSeal, sealCount, hasFront, missingPickup }: {
  orderId: string; vehicle: string; initialArea: string; hasRegistration: boolean; hasSeal: boolean; sealCount: number | null;
  hasFront: boolean; missingPickup: number;
}) {
  const [finance, setFinance] = useState<Finance>('installment');
  const [contactless, setContactless] = useState(false);
  const [sealType, setSealType] = useState<SealType>('인감');
  const [area, setArea] = useState(initialArea);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // 사진 합치는 동안 카톡 창이 막히지 않게 SDK는 미리 불러 둔다
  useEffect(() => { loadSdk().catch(() => {}); }, []);

  const text = buildReportText({ vehicle, finance, contactless, hasRegistration, hasSeal, sealType, sealCount, area });
  const blocked = missingPickup > 0 ? `출발 사진 ${missingPickup}장이 아직 없어요.` : !hasFront ? '정면 사진이 없어요.' : '';

  async function send() {
    setError('');
    setBusy(true);
    const key = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
    try {
      const links = await makeReportLinks(orderId);
      if (!links.ok) return setError(links.message);
      if (!key) throw new Error('key');
      const K = await loadSdk();
      if (!K.isInitialized()) K.init(key);
      const to = (url: string) => ({ webUrl: url, mobileWebUrl: url });
      K.Share.sendDefault({
        objectType: 'text',
        text,
        link: to(links.car),
        buttons: [{ title: '차량 사진', link: to(links.car) }, ...(links.docs ? [{ title: '서류 사진', link: to(links.docs) }] : [])],
      });
    } catch {
      setError('카카오 공유 창을 열지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded border bg-white p-3">
      <h2 className="mb-2 text-lg font-black">출발 보고 카톡 보내기</h2>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <fieldset className="flex gap-3">
          <legend className="sr-only">차량 구분</legend>
          {FINANCE.map(([v, label]) => (
            <label key={v} className={radio}>
              <input type="radio" name="finance" checked={finance === v} onChange={() => setFinance(v)} />{label}
            </label>
          ))}
        </fieldset>
        <label className={radio}>
          <input type="checkbox" checked={contactless} onChange={e => setContactless(e.target.checked)} />비대면 진행
        </label>
        <fieldset className="flex gap-3">
          <legend className="sr-only">인감 종류</legend>
          {(['인감', '본인서명'] as const).map(v => (
            <label key={v} className={radio}>
              <input type="radio" name="sealType" checked={sealType === v} onChange={() => setSealType(v)} />{v}
            </label>
          ))}
        </fieldset>
        <label className={radio}>
          입고지
          <input value={area} onChange={e => setArea(e.target.value)} className="w-28 rounded border px-2 py-1 text-sm" />
        </label>
      </div>
      <pre className="mt-3 whitespace-pre-wrap rounded bg-slate-50 p-3 text-sm">{text}</pre>
      <div className="mt-2 flex items-center gap-3">
        <button type="button" onClick={send} disabled={!!blocked || busy}
          className="rounded bg-[#FEE500] px-4 py-1.5 text-sm font-semibold text-black disabled:opacity-50">
          {busy ? '사진 합치는 중…' : '카톡으로 보내기'}
        </button>
        {blocked && <span className="text-sm text-red-600">{blocked}</span>}
        {error && <span role="alert" className="text-sm text-red-600">{error}</span>}
      </div>
    </section>
  );
}
